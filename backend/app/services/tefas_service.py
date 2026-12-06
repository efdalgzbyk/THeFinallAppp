from datetime import datetime, timedelta, timezone
import logging
from typing import Any, Dict, List, Optional, Tuple

import requests

from .. import database as db
from ..config import HISTORY_CACHE_TTL, HTTP_TIMEOUT, PRICE_CACHE_TTL, USER_AGENT
from ..models import HistoryPoint, HistoryRange, HistoryResponse, QuoteResponse
from ..seed import CATALOG_BY_SYMBOL

logger = logging.getLogger(__name__)

TEFAS_FUND_PAGE_URL = "https://www.tefas.gov.tr/FonAnaliz.aspx?FonKod={code}"


def _parse_tr_number(raw: Any) -> Optional[float]:
    if raw is None:
        return None
    if isinstance(raw, (int, float)):
        return float(raw)
    s = str(raw).strip().replace("%", "").replace("TL", "").replace("₺", "").strip()
    if not s:
        return None
    if "," in s and "." in s:
        s = s.replace(".", "").replace(",", ".")
    elif "," in s:
        s = s.replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


def _parse_date_value(raw: Any) -> Optional[datetime]:
    if raw is None:
        return None
    if hasattr(raw, "to_pydatetime"):
        dt = raw.to_pydatetime()
        return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt
    if isinstance(raw, datetime):
        return raw.replace(tzinfo=timezone.utc) if raw.tzinfo is None else raw
    s = str(raw).strip()[:10]
    for fmt in ("%Y-%m-%d", "%d.%m.%Y"):
        try:
            return datetime.strptime(s, fmt).replace(tzinfo=timezone.utc)
        except Exception:
            continue
    return None


def _fetch_tefas_records(fund_code: str, days: int = 20) -> List[Tuple[datetime, float, str]]:
    """Fetch TEFAS daily records using pytefas (supports updated TEFAS JSON API)."""
    from pytefas import Crawler as TefasCrawler

    code = fund_code.upper().strip()
    end_dt = datetime.now(timezone.utc)
    start_dt = end_dt - timedelta(days=days)

    crawler = TefasCrawler()
    df = crawler.fetch(
        start=start_dt.strftime("%Y-%m-%d"),
        end=end_dt.strftime("%Y-%m-%d"),
        kind="YAT",
        columns="info",
        fund_code=code,
    )

    if df is None or df.empty:
        # Try EMK (pension funds) if not found in YAT
        df = crawler.fetch(
            start=start_dt.strftime("%Y-%m-%d"),
            end=end_dt.strftime("%Y-%m-%d"),
            kind="EMK",
            columns="info",
            fund_code=code,
        )

    if df is None or df.empty:
        return []

    parsed: Dict[str, Tuple[datetime, float, str]] = {}
    for _, row in df.iterrows():
        dt = _parse_date_value(row.get("date"))
        price = _parse_tr_number(row.get("price"))
        title = str(row.get("fund_name") or "").strip()
        if dt and price is not None and price > 0:
            key = dt.strftime("%Y-%m-%d")
            parsed[key] = (dt, price, title)

    return [parsed[k] for k in sorted(parsed.keys())]


def _scrape_tefas_fund_page(fund_code: str) -> Optional[Dict[str, Any]]:
    """Secondary fallback HTML scraper for TEFAS FonAnaliz page."""
    from bs4 import BeautifulSoup

    code = fund_code.upper().strip()
    url = TEFAS_FUND_PAGE_URL.format(code=code)
    headers = {
        "User-Agent": USER_AGENT,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "tr-TR,tr;q=0.9,en;q=0.8",
    }
    resp = requests.get(url, headers=headers, timeout=HTTP_TIMEOUT)
    resp.raise_for_status()
    soup = BeautifulSoup(resp.text, "lxml")

    title_el = soup.select_one("#MainContent_FormViewMainIndicators_LabelFund")
    title = title_el.get_text(strip=True) if title_el else ""

    price: Optional[float] = None
    daily_return: Optional[float] = None

    for li in soup.select(".top-list li"):
        label = li.get_text(" ", strip=True)
        span = li.find("span")
        val = _parse_tr_number(span.get_text(strip=True)) if span else None
        if "Son Fiyat" in label and val is not None:
            price = val
        elif "Günlük Getiri" in label and val is not None:
            daily_return = val

    if price is None or price <= 0:
        return None

    return {
        "name": title or CATALOG_BY_SYMBOL.get(code, {}).get("name", f"{code} TEFAS Fonu"),
        "price": price,
        "daily_return": daily_return or 0.0,
    }


def get_tefas_quote(
    fund_code: str,
    force_refresh: bool = False,
    cache_only: bool = False,
) -> QuoteResponse:
    code = fund_code.upper().strip()
    cached = db.get_price_cache(code)

    if cached and (cache_only or (not force_refresh and db.parse_iso_age_seconds(cached["updated_at"]) < PRICE_CACHE_TTL)):
        is_stale = db.parse_iso_age_seconds(cached["updated_at"]) >= PRICE_CACHE_TTL
        return QuoteResponse(
            symbol=code,
            display_symbol=code,
            name=cached["name"],
            category="TEFAS",
            price=cached["price"],
            prev_close=cached["prev_close"],
            change_amount=cached["change_amount"],
            change_percent=cached["change_percent"],
            currency="TRY",
            sparkline=cached["sparkline"],
            updated_at=cached["updated_at"],
            is_cached=is_stale,
            market_note="TEFAS günlük fon fiyatı",
        )

    if cache_only:
        raise ValueError(f"Önbellekte TEFAS fonu yok: {code}")

    # 1. Primary: pytefas official JSON API
    try:
        records = _fetch_tefas_records(code, days=20)
        if records:
            latest_dt, latest_price, latest_title = records[-1]
            prev_price = records[-2][1] if len(records) >= 2 else latest_price
            chg_amt = round(latest_price - prev_price, 6)
            chg_pct = round(((latest_price - prev_price) / prev_price) * 100.0, 2) if prev_price else 0.0
            sparkline = [round(r[1], 6) for r in records[-7:]]
            name = (
                latest_title
                or (cached["name"] if cached else None)
                or CATALOG_BY_SYMBOL.get(code, {}).get("name")
                or f"{code} TEFAS Yatırım Fonu"
            )
            saved = db.upsert_price_cache(
                symbol=code,
                category="TEFAS",
                name=name,
                price=round(latest_price, 6),
                prev_close=round(prev_price, 6),
                change_amount=chg_amt,
                change_percent=chg_pct,
                currency="TRY",
                sparkline=sparkline,
                extra={"last_trade_date": latest_dt.strftime("%Y-%m-%d")},
            )
            return QuoteResponse(
                symbol=code,
                display_symbol=code,
                name=saved["name"],
                category="TEFAS",
                price=saved["price"],
                prev_close=saved["prev_close"],
                change_amount=saved["change_amount"],
                change_percent=saved["change_percent"],
                currency="TRY",
                sparkline=saved["sparkline"],
                updated_at=saved["updated_at"],
                is_cached=False,
                market_note="TEFAS güncel fiyat",
            )
    except Exception as exc:
        logger.warning("TEFAS pytefas error for %s: %s", code, exc)

    # 2. Secondary fallback: HTML scrape
    try:
        scraped = _scrape_tefas_fund_page(code)
        if scraped:
            price = round(scraped["price"], 6)
            chg_pct = round(scraped["daily_return"], 2)
            prev_close = round(price / (1.0 + chg_pct / 100.0), 6) if chg_pct != -100 else price
            chg_amt = round(price - prev_close, 6)
            sparkline = (cached["sparkline"][-6:] + [price]) if cached and cached["sparkline"] else [prev_close, price]
            saved = db.upsert_price_cache(
                symbol=code,
                category="TEFAS",
                name=scraped["name"],
                price=price,
                prev_close=prev_close,
                change_amount=chg_amt,
                change_percent=chg_pct,
                currency="TRY",
                sparkline=sparkline,
            )
            return QuoteResponse(
                symbol=code,
                display_symbol=code,
                name=saved["name"],
                category="TEFAS",
                price=saved["price"],
                prev_close=saved["prev_close"],
                change_amount=saved["change_amount"],
                change_percent=saved["change_percent"],
                currency="TRY",
                sparkline=saved["sparkline"],
                updated_at=saved["updated_at"],
                is_cached=False,
                market_note="TEFAS web yedeği",
            )
    except Exception as exc:
        logger.warning("TEFAS scrape fallback error for %s: %s", code, exc)

    # 3. Graceful SQLite Cache Fallback
    if cached:
        return QuoteResponse(
            symbol=code,
            display_symbol=code,
            name=cached["name"],
            category="TEFAS",
            price=cached["price"],
            prev_close=cached["prev_close"],
            change_amount=cached["change_amount"],
            change_percent=cached["change_percent"],
            currency="TRY",
            sparkline=cached["sparkline"],
            updated_at=cached["updated_at"],
            is_cached=True,
            market_note="Önbellekteki son TEFAS fiyatı",
        )

    raise ValueError(f"TEFAS fonu bulunamadı veya erişilemiyor: {code}")


def get_tefas_history(
    fund_code: str,
    range_key: HistoryRange = "1M",
    force_refresh: bool = False,
) -> HistoryResponse:
    code = fund_code.upper().strip()
    days_map = {
        "1D": 10,   # TEFAS publishes 1 price per business day; show last 5 trading days
        "1W": 14,
        "1M": 35,
        "6M": 185,
        "1Y": 370,
    }
    days = days_map.get(range_key, 35)
    cached_hist = db.get_history_cache(code, range_key)

    if cached_hist and not force_refresh:
        if db.parse_iso_age_seconds(cached_hist["updated_at"]) < HISTORY_CACHE_TTL:
            return _build_history_response(code, range_key, cached_hist["points"], cached_hist["updated_at"], False)

    try:
        records = _fetch_tefas_records(code, days=days)
        if records:
            if range_key == "1D" and len(records) > 5:
                records = records[-5:]
            elif range_key == "1W" and len(records) > 7:
                records = records[-7:]

            points = [
                {
                    "date": dt.strftime("%Y-%m-%d"),
                    "label": dt.strftime("%d %b" if range_key in ("1D", "1W", "1M") else "%d.%m.%y"),
                    "price": round(price, 6),
                }
                for dt, price, _ in records
            ]
            ts = db.utc_now_iso()
            db.upsert_history_cache(code, range_key, "TRY", points, updated_at=ts)
            return _build_history_response(code, range_key, points, ts, False)
    except Exception as exc:
        logger.warning("TEFAS history fetch failed for %s (%s): %s", code, range_key, exc)

    if cached_hist and cached_hist["points"]:
        return _build_history_response(code, range_key, cached_hist["points"], cached_hist["updated_at"], True)

    cached_price = db.get_price_cache(code)
    if cached_price and cached_price["sparkline"]:
        spark = cached_price["sparkline"]
        today = datetime.now(timezone.utc)
        points = []
        for idx, val in enumerate(spark):
            d = today - timedelta(days=len(spark) - 1 - idx)
            points.append(
                {
                    "date": d.strftime("%Y-%m-%d"),
                    "label": d.strftime("%d %b"),
                    "price": round(float(val), 6),
                }
            )
        return _build_history_response(code, range_key, points, cached_price["updated_at"], True)

    return _build_history_response(code, range_key, [], db.utc_now_iso(), True)


def _build_history_response(
    symbol: str,
    range_key: HistoryRange,
    raw_points: List[Dict[str, Any]],
    updated_at: str,
    is_cached: bool,
) -> HistoryResponse:
    pts = [HistoryPoint(**p) for p in raw_points]
    if pts:
        first_p = pts[0].price
        last_p = pts[-1].price
        chg_amt = round(last_p - first_p, 6)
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
        category="TEFAS",
        range_key=range_key,
        currency="TRY",
        points=pts,
        period_change_amount=chg_amt,
        period_change_percent=chg_pct,
        min_price=min_p,
        max_price=max_p,
        updated_at=updated_at,
        is_cached=is_cached,
    )
