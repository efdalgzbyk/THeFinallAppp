from datetime import datetime, timedelta, timezone
import logging
import math
from typing import Any, Dict, List, Optional

from .. import database as db
from ..config import FX_CACHE_TTL, HISTORY_CACHE_TTL, PRICE_CACHE_TTL
from ..models import (
    AssetCategory,
    AssetValidateResponse,
    FxRate,
    FxSummaryResponse,
    HistoryPoint,
    HistoryRange,
    HistoryResponse,
    QuoteResponse,
    SearchResultItem,
)
from ..seed import ASSET_CATALOG, CATALOG_BY_SYMBOL
from . import tefas_service

logger = logging.getLogger(__name__)

TROY_OUNCE_IN_GRAMS = 31.1034768


def _get_yf():
    import yfinance as yf
    return yf


def normalize_symbol(symbol: str, category: AssetCategory) -> str:
    clean = symbol.strip().upper().replace(" ", "")
    if category == "BIST":
        if not clean.endswith(".IS"):
            clean = f"{clean}.IS"
        return clean
    if category == "US":
        if clean.endswith(".IS"):
            clean = clean[:-3]
        return clean
    if category == "TEFAS":
        if clean.endswith(".IS"):
            clean = clean[:-3]
        return clean
    if category == "CASH_GOLD":
        aliases = {
            "ALTIN": "GAU",
            "GRAM": "GAU",
            "GRAMALTIN": "GAU",
            "GAUTRY": "GAU",
            "XAU": "GAU",
            "DOLAR": "USD",
            "USDTRY": "USD",
            "TL": "TRY",
            "NAKIT": "TRY",
            "EURO": "EUR",
            "EURTRY": "EUR",
        }
        return aliases.get(clean, clean)
    return clean


def display_symbol(symbol: str, category: AssetCategory) -> str:
    if category == "BIST" and symbol.upper().endswith(".IS"):
        return symbol.upper()[:-3]
    return symbol.upper()


def default_currency_for(symbol: str, category: AssetCategory) -> str:
    norm = normalize_symbol(symbol, category)
    if category == "US":
        return "USD"
    if category in ("BIST", "TEFAS"):
        return "TRY"
    if norm == "USD":
        return "USD"
    if norm == "EUR":
        return "EUR"
    return "TRY"


def _safe_float(val: Any) -> Optional[float]:
    try:
        f = float(val)
        if math.isnan(f) or math.isinf(f):
            return None
        return f
    except Exception:
        return None


def _fetch_yf_pair_price(ticker_symbol: str) -> Optional[tuple[float, float]]:
    """Return (last_price, daily_change_percent) for a Yahoo Finance symbol."""
    try:
        yf = _get_yf()
        hist = yf.Ticker(ticker_symbol).history(period="5d", interval="1d", auto_adjust=False)
        if hist is None or hist.empty:
            return None
        closes = [float(x) for x in hist["Close"].dropna().tolist() if float(x) > 0]
        if not closes:
            return None
        last_p = closes[-1]
        prev_p = closes[-2] if len(closes) >= 2 else last_p
        chg_pct = round(((last_p - prev_p) / prev_p) * 100.0, 2) if prev_p else 0.0
        return round(last_p, 4), chg_pct
    except Exception as exc:
        logger.warning("FX fetch failed for %s: %s", ticker_symbol, exc)
        return None


def get_fx_summary(force_refresh: bool = False, cache_only: bool = False) -> FxSummaryResponse:
    usd_cached = db.get_fx_cache("USDTRY")
    gau_cached = db.get_fx_cache("GAUTRY")
    eur_cached = db.get_fx_cache("EURTRY")
    xau_cached = db.get_fx_cache("XAUUSD")

    need_refresh = (not cache_only) and (force_refresh or not usd_cached or not gau_cached)
    if not cache_only and not need_refresh and usd_cached and gau_cached:
        if (
            db.parse_iso_age_seconds(usd_cached["updated_at"]) >= FX_CACHE_TTL
            or db.parse_iso_age_seconds(gau_cached["updated_at"]) >= FX_CACHE_TTL
        ):
            need_refresh = True

    usd_is_cached = cache_only and bool(usd_cached and db.parse_iso_age_seconds(usd_cached["updated_at"]) >= FX_CACHE_TTL)
    gau_is_cached = cache_only and bool(gau_cached and db.parse_iso_age_seconds(gau_cached["updated_at"]) >= FX_CACHE_TTL)
    eur_is_cached = False
    xau_is_cached = False

    if need_refresh:
        usd_live = _fetch_yf_pair_price("USDTRY=X")
        if usd_live:
            usd_cached = db.upsert_fx_cache("USDTRY", "Dolar / TL", usd_live[0], usd_live[1], "TRY")
        else:
            usd_is_cached = True

        eur_live = _fetch_yf_pair_price("EURTRY=X")
        if eur_live:
            eur_cached = db.upsert_fx_cache("EURTRY", "Euro / TL", eur_live[0], eur_live[1], "TRY")
        else:
            eur_is_cached = True

        xau_live = _fetch_yf_pair_price("GC=F") or _fetch_yf_pair_price("XAUUSD=X")
        if xau_live:
            xau_cached = db.upsert_fx_cache("XAUUSD", "Ons Altın", xau_live[0], xau_live[1], "USD")
        else:
            xau_is_cached = True

        if usd_cached and xau_cached and (usd_live or xau_live):
            gram_price = round((xau_cached["price"] / TROY_OUNCE_IN_GRAMS) * usd_cached["price"], 2)
            # Combine approx daily change of gold USD and USD/TRY
            u_chg = usd_cached["change_percent"] / 100.0
            g_chg = xau_cached["change_percent"] / 100.0
            gram_chg = round(((1.0 + u_chg) * (1.0 + g_chg) - 1.0) * 100.0, 2)
            gau_cached = db.upsert_fx_cache("GAUTRY", "Gram Altın", gram_price, gram_chg, "TRY")
        else:
            gau_is_cached = True

    # Ultimate safe defaults if DB somehow empty
    now = db.utc_now_iso()
    if not usd_cached:
        usd_cached = {"pair": "USDTRY", "label": "Dolar / TL", "price": 35.40, "change_percent": 0.0, "currency": "TRY", "updated_at": now}
        usd_is_cached = True
    if not gau_cached:
        gau_cached = {"pair": "GAUTRY", "label": "Gram Altın", "price": 3045.0, "change_percent": 0.0, "currency": "TRY", "updated_at": now}
        gau_is_cached = True

    return FxSummaryResponse(
        usd_try=FxRate(**usd_cached, is_cached=usd_is_cached),
        gram_gold_try=FxRate(**gau_cached, is_cached=gau_is_cached),
        eur_try=FxRate(**eur_cached, is_cached=eur_is_cached) if eur_cached else None,
        xau_usd=FxRate(**xau_cached, is_cached=xau_is_cached) if xau_cached else None,
    )


def get_quote(
    symbol: str,
    category: AssetCategory,
    force_refresh: bool = False,
    cache_only: bool = False,
) -> QuoteResponse:
    norm = normalize_symbol(symbol, category)

    if category == "TEFAS":
        return tefas_service.get_tefas_quote(norm, force_refresh=force_refresh, cache_only=cache_only)

    if category == "CASH_GOLD":
        fx = get_fx_summary(force_refresh=force_refresh, cache_only=cache_only)
        if norm == "GAU":
            price = fx.gram_gold_try.price
            chg_pct = fx.gram_gold_try.change_percent
            prev = round(price / (1.0 + chg_pct / 100.0), 2) if chg_pct != -100 else price
            return QuoteResponse(
                symbol="GAU",
                display_symbol="GAU",
                name="Gram Altın (24 Ayar)",
                category="CASH_GOLD",
                price=price,
                prev_close=prev,
                change_amount=round(price - prev, 2),
                change_percent=chg_pct,
                currency="TRY",
                sparkline=[prev, price],
                updated_at=fx.gram_gold_try.updated_at,
                is_cached=fx.gram_gold_try.is_cached,
            )
        if norm == "USD":
            return QuoteResponse(
                symbol="USD",
                display_symbol="USD",
                name="ABD Doları Nakit",
                category="CASH_GOLD",
                price=1.0,
                prev_close=1.0,
                change_amount=0.0,
                change_percent=fx.usd_try.change_percent,
                currency="USD",
                sparkline=[1.0, 1.0],
                updated_at=fx.usd_try.updated_at,
                is_cached=fx.usd_try.is_cached,
            )
        if norm == "EUR":
            eur_rate = fx.eur_try
            return QuoteResponse(
                symbol="EUR",
                display_symbol="EUR",
                name="Euro Nakit",
                category="CASH_GOLD",
                price=1.0,
                prev_close=1.0,
                change_amount=0.0,
                change_percent=eur_rate.change_percent if eur_rate else 0.0,
                currency="EUR",
                sparkline=[1.0, 1.0],
                updated_at=eur_rate.updated_at if eur_rate else fx.usd_try.updated_at,
                is_cached=eur_rate.is_cached if eur_rate else True,
            )
        return QuoteResponse(
            symbol="TRY",
            display_symbol="TRY",
            name="Türk Lirası Nakit",
            category="CASH_GOLD",
            price=1.0,
            prev_close=1.0,
            change_amount=0.0,
            change_percent=0.0,
            currency="TRY",
            sparkline=[1.0, 1.0],
            updated_at=db.utc_now_iso(),
            is_cached=False,
        )

    # BIST or US via yfinance
    cached = db.get_price_cache(norm)
    if cached and (cache_only or (not force_refresh and db.parse_iso_age_seconds(cached["updated_at"]) < PRICE_CACHE_TTL)):
        is_stale = db.parse_iso_age_seconds(cached["updated_at"]) >= PRICE_CACHE_TTL
        return QuoteResponse(
            symbol=norm,
            display_symbol=display_symbol(norm, category),
            name=cached["name"],
            category=category,
            price=cached["price"],
            prev_close=cached["prev_close"],
            change_amount=cached["change_amount"],
            change_percent=cached["change_percent"],
            currency=cached["currency"],
            sparkline=cached["sparkline"],
            updated_at=cached["updated_at"],
            is_cached=is_stale,
        )

    if cache_only:
        raise ValueError(f"Önbellekte fiyat yok: {norm}")

    try:
        yf = _get_yf()
        ticker = yf.Ticker(norm)
        hist = ticker.history(period="12d", interval="1d", auto_adjust=False)
        if hist is not None and not hist.empty:
            closes = [float(x) for x in hist["Close"].dropna().tolist() if float(x) > 0]
            if closes:
                last_price = round(closes[-1], 4)
                prev_close = round(closes[-2], 4) if len(closes) >= 2 else last_price

                # Check fast_info for more up-to-date intraday price if available
                try:
                    fi = ticker.fast_info
                    fi_last = _safe_float(fi.get("lastPrice") if hasattr(fi, "get") else getattr(fi, "last_price", None))
                    fi_prev = _safe_float(fi.get("previousClose") if hasattr(fi, "get") else getattr(fi, "previous_close", None))
                    if fi_last and fi_last > 0:
                        last_price = round(fi_last, 4)
                    if fi_prev and fi_prev > 0:
                        prev_close = round(fi_prev, 4)
                except Exception:
                    pass

                chg_amt = round(last_price - prev_close, 4)
                chg_pct = round(((last_price - prev_close) / prev_close) * 100.0, 2) if prev_close else 0.0
                sparkline = [round(c, 4) for c in closes[-7:]]
                if sparkline and abs(sparkline[-1] - last_price) > 1e-6:
                    sparkline[-1] = last_price

                catalog_entry = CATALOG_BY_SYMBOL.get(norm)
                name = (cached["name"] if cached else None) or (catalog_entry["name"] if catalog_entry else None)
                if not name:
                    try:
                        info = ticker.info or {}
                        name = info.get("shortName") or info.get("longName") or display_symbol(norm, category)
                    except Exception:
                        name = display_symbol(norm, category)

                currency = "TRY" if category == "BIST" else "USD"
                saved = db.upsert_price_cache(
                    symbol=norm,
                    category=category,
                    name=name,
                    price=last_price,
                    prev_close=prev_close,
                    change_amount=chg_amt,
                    change_percent=chg_pct,
                    currency=currency,
                    sparkline=sparkline,
                )
                return QuoteResponse(
                    symbol=norm,
                    display_symbol=display_symbol(norm, category),
                    name=saved["name"],
                    category=category,
                    price=saved["price"],
                    prev_close=saved["prev_close"],
                    change_amount=saved["change_amount"],
                    change_percent=saved["change_percent"],
                    currency=saved["currency"],
                    sparkline=saved["sparkline"],
                    updated_at=saved["updated_at"],
                    is_cached=False,
                )
    except Exception as exc:
        logger.warning("yfinance quote error for %s: %s", norm, exc)

    # Fallback to SQLite cache
    if cached:
        return QuoteResponse(
            symbol=norm,
            display_symbol=display_symbol(norm, category),
            name=cached["name"],
            category=category,
            price=cached["price"],
            prev_close=cached["prev_close"],
            change_amount=cached["change_amount"],
            change_percent=cached["change_percent"],
            currency=cached["currency"],
            sparkline=cached["sparkline"],
            updated_at=cached["updated_at"],
            is_cached=True,
            market_note="Önbellekteki son başarılı fiyat",
        )

    raise ValueError(f"Varlık fiyatı alınamadı: {norm}")


def get_history(
    symbol: str,
    category: AssetCategory,
    range_key: HistoryRange = "1M",
    force_refresh: bool = False,
) -> HistoryResponse:
    norm = normalize_symbol(symbol, category)

    if category == "TEFAS":
        return tefas_service.get_tefas_history(norm, range_key=range_key, force_refresh=force_refresh)

    currency = default_currency_for(norm, category)

    if category == "CASH_GOLD":
        if norm == "GAU":
            # Compute Gram Gold history using GC=F and USDTRY=X or fallback
            return _get_gram_gold_history(range_key, force_refresh)
        # Cash stays flat in native currency
        today = datetime.now(timezone.utc)
        pts = [
            HistoryPoint(
                date=(today - timedelta(days=6 - i)).strftime("%Y-%m-%d"),
                label=(today - timedelta(days=6 - i)).strftime("%d %b"),
                price=1.0,
            )
            for i in range(7)
        ]
        return HistoryResponse(
            symbol=norm,
            category=category,
            range_key=range_key,
            currency=currency,
            points=pts,
            period_change_amount=0.0,
            period_change_percent=0.0,
            min_price=1.0,
            max_price=1.0,
            updated_at=db.utc_now_iso(),
            is_cached=False,
        )

    cached_hist = db.get_history_cache(norm, range_key)
    if cached_hist and not force_refresh:
        if db.parse_iso_age_seconds(cached_hist["updated_at"]) < HISTORY_CACHE_TTL:
            return _build_yf_history_response(norm, category, range_key, currency, cached_hist["points"], cached_hist["updated_at"], False)

    range_params = {
        "1D": [("1d", "15m"), ("5d", "30m")],
        "1W": [("5d", "1h"), ("5d", "1d")],
        "1M": [("1mo", "1d")],
        "6M": [("6mo", "1d")],
        "1Y": [("1y", "1d")],
    }

    try:
        yf = _get_yf()
        ticker = yf.Ticker(norm)
        df = None
        used_intraday = False
        for period, interval in range_params.get(range_key, [("1mo", "1d")]):
            candidate = ticker.history(period=period, interval=interval, auto_adjust=False)
            if candidate is not None and not candidate.empty and len(candidate.dropna(subset=["Close"])) >= 2:
                df = candidate
                used_intraday = interval in ("15m", "30m", "1h")
                break

        if df is not None and not df.empty:
            points: List[Dict[str, Any]] = []
            for idx, row in df.iterrows():
                close_v = _safe_float(row.get("Close"))
                if close_v is None or close_v <= 0:
                    continue
                dt = idx.to_pydatetime() if hasattr(idx, "to_pydatetime") else datetime.now(timezone.utc)
                if range_key == "1D" and used_intraday:
                    label = dt.strftime("%H:%M")
                    date_str = dt.isoformat()
                elif range_key == "1W" and used_intraday:
                    label = dt.strftime("%d %b %H:%M")
                    date_str = dt.isoformat()
                elif range_key in ("6M", "1Y"):
                    label = dt.strftime("%d.%m.%y")
                    date_str = dt.strftime("%Y-%m-%d")
                else:
                    label = dt.strftime("%d %b")
                    date_str = dt.strftime("%Y-%m-%d")

                points.append(
                    {
                        "date": date_str,
                        "label": label,
                        "price": round(close_v, 4),
                        "open": _safe_float(row.get("Open")),
                        "high": _safe_float(row.get("High")),
                        "low": _safe_float(row.get("Low")),
                        "volume": _safe_float(row.get("Volume")),
                    }
                )

            if points:
                ts = db.utc_now_iso()
                db.upsert_history_cache(norm, range_key, currency, points, updated_at=ts)
                return _build_yf_history_response(norm, category, range_key, currency, points, ts, False)
    except Exception as exc:
        logger.warning("yfinance history failed for %s (%s): %s", norm, range_key, exc)

    if cached_hist and cached_hist["points"]:
        return _build_yf_history_response(norm, category, range_key, currency, cached_hist["points"], cached_hist["updated_at"], True)

    # Sparkline fallback from price_cache
    cached_price = db.get_price_cache(norm)
    if cached_price and cached_price["sparkline"]:
        today = datetime.now(timezone.utc)
        spark = cached_price["sparkline"]
        points = [
            {
                "date": (today - timedelta(days=len(spark) - 1 - i)).strftime("%Y-%m-%d"),
                "label": (today - timedelta(days=len(spark) - 1 - i)).strftime("%d %b"),
                "price": round(float(v), 4),
            }
            for i, v in enumerate(spark)
        ]
        return _build_yf_history_response(norm, category, range_key, currency, points, cached_price["updated_at"], True)

    return _build_yf_history_response(norm, category, range_key, currency, [], db.utc_now_iso(), True)


def _get_gram_gold_history(range_key: HistoryRange, force_refresh: bool) -> HistoryResponse:
    cached = db.get_history_cache("GAU", range_key)
    if cached and not force_refresh and db.parse_iso_age_seconds(cached["updated_at"]) < HISTORY_CACHE_TTL:
        return _build_yf_history_response("GAU", "CASH_GOLD", range_key, "TRY", cached["points"], cached["updated_at"], False)

    period_map = {"1D": "5d", "1W": "5d", "1M": "1mo", "6M": "6mo", "1Y": "1y"}
    period = period_map.get(range_key, "1mo")
    try:
        yf = _get_yf()
        gold = yf.Ticker("GC=F").history(period=period, interval="1d")
        usd = yf.Ticker("USDTRY=X").history(period=period, interval="1d")
        if gold is not None and not gold.empty and usd is not None and not usd.empty:
            gold_map = {idx.strftime("%Y-%m-%d"): float(r["Close"]) for idx, r in gold.iterrows() if _safe_float(r["Close"])}
            usd_map = {idx.strftime("%Y-%m-%d"): float(r["Close"]) for idx, r in usd.iterrows() if _safe_float(r["Close"])}
            common = sorted(set(gold_map.keys()) & set(usd_map.keys()))
            points = []
            for d in common:
                g_try = round((gold_map[d] / TROY_OUNCE_IN_GRAMS) * usd_map[d], 2)
                dt = datetime.strptime(d, "%Y-%m-%d")
                points.append({"date": d, "label": dt.strftime("%d %b"), "price": g_try})
            if points:
                ts = db.utc_now_iso()
                db.upsert_history_cache("GAU", range_key, "TRY", points, updated_at=ts)
                return _build_yf_history_response("GAU", "CASH_GOLD", range_key, "TRY", points, ts, False)
    except Exception as exc:
        logger.warning("Gram gold history failed: %s", exc)

    if cached and cached["points"]:
        return _build_yf_history_response("GAU", "CASH_GOLD", range_key, "TRY", cached["points"], cached["updated_at"], True)

    fx = get_fx_summary()
    today = datetime.now(timezone.utc)
    p = fx.gram_gold_try.price
    pts = [{"date": (today - timedelta(days=1 - i)).strftime("%Y-%m-%d"), "label": (today - timedelta(days=1 - i)).strftime("%d %b"), "price": p} for i in range(2)]
    return _build_yf_history_response("GAU", "CASH_GOLD", range_key, "TRY", pts, fx.gram_gold_try.updated_at, True)


def _build_yf_history_response(
    symbol: str,
    category: AssetCategory,
    range_key: HistoryRange,
    currency: str,
    raw_points: List[Dict[str, Any]],
    updated_at: str,
    is_cached: bool,
) -> HistoryResponse:
    pts = [HistoryPoint(**p) for p in raw_points]
    if pts:
        first_p = pts[0].price
        last_p = pts[-1].price
        chg_amt = round(last_p - first_p, 4)
        chg_pct = round(((last_p - first_p) / first_p) * 100.0, 2) if first_p else 0.0
        prices = [p.price for p in pts]
        min_p, max_p = min(prices), max(prices)
    else:
        chg_amt = 0.0
        chg_pct = 0.0
        min_p = 0.0
        max_p = 0.0

    return HistoryResponse(
        symbol=symbol,
        category=category,
        range_key=range_key,
        currency=currency,
        points=pts,
        period_change_amount=chg_amt,
        period_change_percent=chg_pct,
        min_price=min_p,
        max_price=max_p,
        updated_at=updated_at,
        is_cached=is_cached,
    )


def validate_asset(symbol: str, category: AssetCategory) -> AssetValidateResponse:
    norm = normalize_symbol(symbol, category)
    disp = display_symbol(norm, category)
    try:
        quote = get_quote(norm, category, force_refresh=True)
        return AssetValidateResponse(
            valid=True,
            symbol=quote.symbol,
            display_symbol=quote.display_symbol,
            name=quote.name,
            category=category,
            price=quote.price,
            currency=quote.currency,
            change_percent=quote.change_percent,
            is_cached=quote.is_cached,
            message="Varlık doğrulandı" if not quote.is_cached else "Önbellek verisi ile doğrulandı",
        )
    except Exception as exc:
        catalog = CATALOG_BY_SYMBOL.get(norm)
        if catalog:
            return AssetValidateResponse(
                valid=True,
                symbol=norm,
                display_symbol=disp,
                name=catalog["name"],
                category=category,
                price=None,
                currency=catalog["currency"],
                change_percent=0.0,
                is_cached=True,
                message="Canlı fiyat alınamadı, katalog bilgisi kullanıldı",
            )
        return AssetValidateResponse(
            valid=False,
            symbol=norm,
            display_symbol=disp,
            name=disp,
            category=category,
            price=None,
            currency=default_currency_for(norm, category),
            change_percent=0.0,
            is_cached=False,
            message=f"Sembol doğrulanamadı ({exc}). Manuel olarak yine de ekleyebilirsiniz.",
        )


def search_assets(query: str) -> List[SearchResultItem]:
    q = query.strip().lower()
    seen: Dict[str, SearchResultItem] = {}

    # Combine catalog + watchlist + portfolio items
    sources: List[Dict[str, Any]] = list(ASSET_CATALOG)
    for w in db.list_watchlist_items():
        sources.append({"symbol": w["symbol"], "name": w["name"], "category": w["category"], "currency": "USD" if w["category"] == "US" else "TRY"})
    for p in db.list_portfolio_items():
        sources.append({"symbol": p["symbol"], "name": p["name"], "category": p["category"], "currency": p["currency"]})

    for item in sources:
        sym = item["symbol"]
        if sym in seen:
            continue
        disp = display_symbol(sym, item["category"])
        if not q or q in sym.lower() or q in disp.lower() or q in item["name"].lower():
            seen[sym] = SearchResultItem(
                symbol=sym,
                display_symbol=disp,
                name=item["name"],
                category=item["category"],
                currency=item["currency"],
            )

    results = list(seen.values())
    if q:
        # Prioritize exact symbol prefix matches
        results.sort(
            key=lambda x: (
                0 if x.display_symbol.lower() == q or x.symbol.lower() == q else
                1 if x.display_symbol.lower().startswith(q) else
                2 if q in x.display_symbol.lower() else 3,
                x.display_symbol,
            )
        )
    return results[:15]
