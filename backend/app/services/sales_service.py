from datetime import date, datetime, timedelta, timezone
import logging
from typing import Any, Dict, List, Optional, Tuple

from .. import database as db
from ..models import (
    AssetCategory,
    HistoricalSaleContextResponse,
    SaleCreateRequest,
    SalesSummaryResponse,
    SaleTodayAnalysisResponse,
    SaleTransactionItem,
)
from ..seed import CATALOG_BY_SYMBOL
from . import market_service

logger = logging.getLogger(__name__)

TROY_OUNCE_IN_GRAMS = 31.1034768

# Official/estimated Türkiye annual TÜFE (CPI) rates (%) by calendar year
TR_ANNUAL_CPI_RATES: Dict[int, float] = {
    2015: 8.81,
    2016: 8.53,
    2017: 11.92,
    2018: 20.30,
    2019: 11.84,
    2020: 14.60,
    2021: 36.08,
    2022: 64.27,
    2023: 64.77,
    2024: 44.38,
    2025: 31.50,
    2026: 24.00,
}

# Fallback approximate year-mid/end USD/TRY & Gram Altın (TRY) for offline historical lookups
FALLBACK_USDTRY_BY_YEAR: Dict[int, float] = {
    2018: 4.82,
    2019: 5.68,
    2020: 7.01,
    2021: 8.89,
    2022: 16.57,
    2023: 23.78,
    2024: 32.85,
    2025: 38.50,
    2026: 46.00,
}

FALLBACK_GAUTRY_BY_YEAR: Dict[int, float] = {
    2018: 196.0,
    2019: 255.0,
    2020: 405.0,
    2021: 515.0,
    2022: 965.0,
    2023: 1510.0,
    2024: 2560.0,
    2025: 3750.0,
    2026: 5400.0,
}


def _parse_sold_datetime(raw: str) -> datetime:
    s = (raw or "").strip()
    if not s:
        return datetime.now(timezone.utc)
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except Exception:
        pass
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M", "%Y-%m-%dT%H:%M", "%Y-%m-%d"):
        try:
            return datetime.strptime(s, fmt).replace(tzinfo=timezone.utc)
        except Exception:
            continue
    return datetime.now(timezone.utc)


def compute_cpi_multiplier(
    sold_dt: datetime,
    now_dt: Optional[datetime] = None,
    custom_annual_inflation: Optional[float] = None,
) -> Tuple[float, float, float]:
    """Return (multiplier, cumulative_inflation_percent, effective_annual_rate_percent)."""
    now = now_dt or datetime.now(timezone.utc)
    if sold_dt.tzinfo is None:
        sold_dt = sold_dt.replace(tzinfo=timezone.utc)
    if now <= sold_dt:
        return 1.0, 0.0, 0.0

    total_days = max(0.0, (now - sold_dt).total_seconds() / 86400.0)
    years = total_days / 365.25
    if total_days < 0.5:
        return 1.0, 0.0, 0.0

    if custom_annual_inflation is not None:
        rate = max(-50.0, min(500.0, float(custom_annual_inflation)))
        mult = (1.0 + rate / 100.0) ** years
        return round(mult, 6), round((mult - 1.0) * 100.0, 2), round(rate, 2)

    # Integrate exact fractional calendar-year CPI from sold_dt to now
    mult = 1.0
    cursor = sold_dt.date()
    end_d = now.date()
    if end_d <= cursor:
        # Intraday sale: tiny fractional day inflation
        rate = TR_ANNUAL_CPI_RATES.get(cursor.year, 24.0)
        mult = (1.0 + rate / 100.0) ** years
        return round(mult, 6), round((mult - 1.0) * 100.0, 2), round(rate, 2)

    cur_year = cursor.year
    while cur_year <= end_d.year:
        y_start = date(cur_year, 1, 1)
        y_end = date(cur_year + 1, 1, 1)
        seg_start = max(cursor, y_start)
        seg_end = min(end_d, y_end)
        seg_days = (seg_end - seg_start).days
        if seg_days > 0:
            days_in_year = (y_end - y_start).days
            annual_rate = TR_ANNUAL_CPI_RATES.get(
                cur_year,
                TR_ANNUAL_CPI_RATES[max(TR_ANNUAL_CPI_RATES.keys())]
                if cur_year > max(TR_ANNUAL_CPI_RATES.keys())
                else 12.0,
            )
            mult *= (1.0 + annual_rate / 100.0) ** (seg_days / days_in_year)
        cur_year += 1

    cum_pct = (mult - 1.0) * 100.0
    eff_annual = ((mult ** (1.0 / years)) - 1.0) * 100.0 if years >= 0.05 else TR_ANNUAL_CPI_RATES.get(end_d.year, 24.0)
    return round(mult, 6), round(cum_pct, 2), round(eff_annual, 2)


def _fetch_yf_close_on_date(ticker_symbol: str, target_date: date) -> Optional[float]:
    try:
        import yfinance as yf

        start = (target_date - timedelta(days=7)).strftime("%Y-%m-%d")
        end = (target_date + timedelta(days=4)).strftime("%Y-%m-%d")
        hist = yf.Ticker(ticker_symbol).history(start=start, end=end, interval="1d", auto_adjust=False)
        if hist is None or hist.empty:
            return None

        # Pick closest trading day <= target_date, otherwise earliest available
        chosen = None
        for idx, row in hist.iterrows():
            val = market_service._safe_float(row.get("Close"))
            if val is None or val <= 0:
                continue
            d = idx.date() if hasattr(idx, "date") else target_date
            if d <= target_date:
                chosen = val
            elif chosen is None:
                chosen = val
                break
        return round(chosen, 4) if chosen else None
    except Exception as exc:
        logger.debug("Historical yfinance lookup failed for %s on %s: %s", ticker_symbol, target_date, exc)
        return None


def _fetch_tefas_close_on_date(fund_code: str, target_date: date) -> Optional[Tuple[float, str]]:
    try:
        from pytefas import Crawler as TefasCrawler

        start = (target_date - timedelta(days=8)).strftime("%Y-%m-%d")
        end = (target_date + timedelta(days=3)).strftime("%Y-%m-%d")
        df = TefasCrawler().fetch(start=start, end=end, kind="YAT", columns="info", fund_code=fund_code.upper())
        if df is None or df.empty:
            return None
        chosen_price = None
        chosen_name = ""
        for _, row in df.iterrows():
            p = market_service._safe_float(row.get("price"))
            if not p or p <= 0:
                continue
            raw_d = row.get("date")
            d = raw_d.date() if hasattr(raw_d, "date") else target_date
            nm = str(row.get("fund_name") or "").strip()
            if d <= target_date:
                chosen_price = p
                if nm:
                    chosen_name = nm
            elif chosen_price is None:
                chosen_price = p
                if nm:
                    chosen_name = nm
                break
        if chosen_price:
            return round(chosen_price, 6), chosen_name
    except Exception as exc:
        logger.debug("Historical TEFAS lookup failed for %s on %s: %s", fund_code, target_date, exc)
    return None


def get_historical_sale_context(
    date_str: str,
    symbol: Optional[str] = None,
    category: Optional[AssetCategory] = None,
) -> HistoricalSaleContextResponse:
    sold_dt = _parse_sold_datetime(date_str)
    target_d = sold_dt.date()
    today_d = datetime.now(timezone.utc).date()
    is_recent = abs((today_d - target_d).days) <= 2

    fx_live = market_service.get_fx_summary(force_refresh=False, cache_only=False)
    live_usd = fx_live.usd_try.price
    live_eur = fx_live.eur_try.price if fx_live.eur_try else round(live_usd * 1.06, 4)
    live_gau = fx_live.gram_gold_try.price

    source_notes: List[str] = []

    if is_recent:
        usd_try = live_usd
        eur_try = live_eur
        gram_gold = live_gau
        source_notes.append("Güncel piyasa kurları kullanıldı")
    else:
        hist_usd = _fetch_yf_close_on_date("USDTRY=X", target_d)
        hist_eur = _fetch_yf_close_on_date("EURTRY=X", target_d)
        hist_xau = _fetch_yf_close_on_date("GC=F", target_d) or _fetch_yf_close_on_date("XAUUSD=X", target_d)

        if hist_usd:
            usd_try = hist_usd
            source_notes.append(f"{target_d.strftime('%d.%m.%Y')} tarihsel USD/TRY verisi çekildi")
        else:
            usd_try = FALLBACK_USDTRY_BY_YEAR.get(target_d.year, live_usd)
            source_notes.append("Tarihsel kur için yıllık referans tahmini kullanıldı")

        eur_try = hist_eur if hist_eur else round(usd_try * 1.08, 4)
        if hist_xau and usd_try > 0:
            gram_gold = round((hist_xau / TROY_OUNCE_IN_GRAMS) * usd_try, 2)
        else:
            gram_gold = FALLBACK_GAUTRY_BY_YEAR.get(target_d.year, live_gau)

    asset_price: Optional[float] = None
    asset_name: Optional[str] = None
    currency = "TRY"

    if symbol and category:
        norm = market_service.normalize_symbol(symbol, category)
        currency = market_service.default_currency_for(norm, category)
        cat_info = CATALOG_BY_SYMBOL.get(norm)
        if cat_info:
            asset_name = cat_info["name"]

        if category == "CASH_GOLD":
            if norm == "GAU":
                asset_price = gram_gold
                asset_name = "Gram Altın (24 Ayar)"
            elif norm == "USD":
                asset_price = 1.0
                asset_name = "ABD Doları Nakit"
            elif norm == "EUR":
                asset_price = 1.0
                asset_name = "Euro Nakit"
            else:
                asset_price = 1.0
                asset_name = "Türk Lirası Nakit"
        elif is_recent:
            try:
                q = market_service.get_quote(norm, category, force_refresh=False)
                asset_price = q.price
                asset_name = q.name or asset_name
                currency = q.currency
            except Exception:
                pass
        else:
            if category == "TEFAS":
                tef = _fetch_tefas_close_on_date(norm, target_d)
                if tef:
                    asset_price, tef_name = tef
                    if tef_name:
                        asset_name = tef_name
            else:
                asset_price = _fetch_yf_close_on_date(norm, target_d)

    _, cum_inf, _ = compute_cpi_multiplier(sold_dt)
    return HistoricalSaleContextResponse(
        date=target_d.strftime("%Y-%m-%d"),
        usd_try=round(usd_try, 4),
        eur_try=round(eur_try, 4),
        gram_gold_try=round(gram_gold, 2),
        asset_price=asset_price,
        asset_name=asset_name,
        currency=currency,
        estimated_cumulative_inflation_percent=cum_inf,
        source_note=" • ".join(source_notes),
    )


def _row_to_sale_item(row: Dict[str, Any]) -> SaleTransactionItem:
    cat: AssetCategory = row["category"]
    return SaleTransactionItem(
        id=row["id"],
        portfolio_item_id=row.get("portfolio_item_id"),
        symbol=row["symbol"],
        display_symbol=market_service.display_symbol(row["symbol"], cat),
        name=row["name"],
        category=cat,
        quantity=float(row["quantity"]),
        buy_cost=float(row["buy_cost"]),
        sell_price=float(row["sell_price"]),
        currency=row["currency"],
        sold_at=row["sold_at"],
        usd_try_at_sale=float(row["usd_try_at_sale"]),
        eur_try_at_sale=float(row.get("eur_try_at_sale") or 0.0),
        gram_gold_at_sale=float(row.get("gram_gold_at_sale") or 0.0),
        total_proceeds_native=float(row["total_proceeds_native"]),
        total_cost_native=float(row["total_cost_native"]),
        realized_pnl_native=float(row["realized_pnl_native"]),
        total_proceeds_try=float(row["total_proceeds_try"]),
        total_proceeds_usd=float(row["total_proceeds_usd"]),
        realized_pnl_try=float(row["realized_pnl_try"]),
        realized_pnl_usd=float(row["realized_pnl_usd"]),
        realized_pnl_percent=float(row["realized_pnl_percent"]),
        source_type=row.get("source_type", "portfolio"),
        notes=row.get("notes"),
        created_at=row["created_at"],
    )


def record_sale(payload: SaleCreateRequest) -> SaleTransactionItem:
    """Sell from active portfolio (partial/full) OR log a past/historical sale."""
    holding = None
    source_type = "historical"

    if payload.portfolio_item_id is not None:
        holding = db.get_portfolio_item(payload.portfolio_item_id)
        if not holding:
            raise ValueError("Satılacak portföy kaydı bulunamadı.")
        avail_qty = float(holding["quantity"])
        if payload.quantity > avail_qty + 1e-6:
            raise ValueError(
                f"Portföydeki mevcut adetten ({avail_qty:g}) fazla satış yapılamaz."
            )
        source_type = "portfolio"
        category: AssetCategory = holding["category"]
        norm_symbol = holding["symbol"]
        name = (payload.name or "").strip() or holding["name"]
        currency = payload.currency or holding["currency"] or market_service.default_currency_for(norm_symbol, category)
        buy_cost = float(payload.buy_cost) if payload.buy_cost is not None else float(holding["avg_cost"])
    else:
        if not payload.symbol or not payload.category:
            raise ValueError("Geçmiş satış kaydı için sembol ve kategori zorunludur.")
        category = payload.category
        norm_symbol = market_service.normalize_symbol(payload.symbol, category)
        currency = payload.currency or market_service.default_currency_for(norm_symbol, category)
        name = (payload.name or "").strip()
        if not name:
            cat_entry = CATALOG_BY_SYMBOL.get(norm_symbol)
            if cat_entry:
                name = cat_entry["name"]
            else:
                val = market_service.validate_asset(norm_symbol, category)
                name = val.name or market_service.display_symbol(norm_symbol, category)
        buy_cost = float(payload.buy_cost) if payload.buy_cost is not None else 0.0

    # Resolve FX & Gram Gold at sale date if not explicitly supplied
    usd_try_sale = payload.usd_try_at_sale
    gram_gold_sale = payload.gram_gold_at_sale
    eur_try_sale = 0.0

    if not usd_try_sale or not gram_gold_sale:
        hist_ctx = get_historical_sale_context(payload.sold_at)
        if not usd_try_sale:
            usd_try_sale = hist_ctx.usd_try
        if not gram_gold_sale:
            gram_gold_sale = hist_ctx.gram_gold_try
        eur_try_sale = hist_ctx.eur_try
    else:
        eur_try_sale = round(usd_try_sale * 1.07, 4)

    usd_try_sale = float(usd_try_sale) if usd_try_sale and usd_try_sale > 0 else 35.40
    gram_gold_sale = float(gram_gold_sale) if gram_gold_sale and gram_gold_sale > 0 else 3045.0

    qty = float(payload.quantity)
    sell_price = float(payload.sell_price)

    total_proceeds_native = qty * sell_price
    total_cost_native = qty * buy_cost
    realized_pnl_native = total_proceeds_native - total_cost_native
    realized_pnl_pct = (
        (realized_pnl_native / total_cost_native) * 100.0
        if total_cost_native > 0
        else 0.0
    )

    if currency == "USD":
        fx_factor = usd_try_sale
    elif currency == "EUR":
        fx_factor = eur_try_sale or (usd_try_sale * 1.07)
    else:
        fx_factor = 1.0

    total_proceeds_try = total_proceeds_native * fx_factor
    total_proceeds_usd = total_proceeds_try / usd_try_sale
    realized_pnl_try = realized_pnl_native * fx_factor
    realized_pnl_usd = realized_pnl_try / usd_try_sale

    saved_sale = db.create_sale_transaction(
        {
            "portfolio_item_id": payload.portfolio_item_id,
            "symbol": norm_symbol,
            "name": name,
            "category": category,
            "quantity": qty,
            "buy_cost": buy_cost,
            "sell_price": sell_price,
            "currency": currency,
            "sold_at": payload.sold_at,
            "usd_try_at_sale": round(usd_try_sale, 4),
            "eur_try_at_sale": round(eur_try_sale, 4),
            "gram_gold_at_sale": round(gram_gold_sale, 2),
            "total_proceeds_native": round(total_proceeds_native, 2),
            "total_cost_native": round(total_cost_native, 2),
            "realized_pnl_native": round(realized_pnl_native, 2),
            "total_proceeds_try": round(total_proceeds_try, 2),
            "total_proceeds_usd": round(total_proceeds_usd, 2),
            "realized_pnl_try": round(realized_pnl_try, 2),
            "realized_pnl_usd": round(realized_pnl_usd, 2),
            "realized_pnl_percent": round(realized_pnl_pct, 2),
            "source_type": source_type,
            "notes": payload.notes,
        }
    )

    # Update or remove active portfolio holding when selling from portfolio
    if holding is not None:
        remaining = float(holding["quantity"]) - qty
        if remaining <= 1e-6:
            db.delete_portfolio_item(holding["id"])
        else:
            db.update_portfolio_item(holding["id"], {"quantity": round(remaining, 6)})

    db.log_user_activity(
        "sell_asset",
        symbol=norm_symbol,
        category=category,
        detail={"quantity": qty, "sell_price": sell_price, "pnl_try": round(realized_pnl_try, 2)},
    )
    return _row_to_sale_item(saved_sale)


def get_sales_summary() -> SalesSummaryResponse:
    rows = db.list_sales_transactions()
    items = [_row_to_sale_item(r) for r in rows]

    fx = market_service.get_fx_summary(force_refresh=False, cache_only=True)
    current_usd_try = fx.usd_try.price if fx.usd_try.price > 0 else 35.40
    now_dt = datetime.now(timezone.utc)

    total_proceeds_try = 0.0
    total_proceeds_usd = 0.0
    total_cost_try = 0.0
    total_pnl_try = 0.0
    total_pnl_usd = 0.0
    winning = 0
    losing = 0
    usd_adj_total_try = 0.0
    inf_adj_total_try = 0.0

    for it in items:
        total_proceeds_try += it.total_proceeds_try
        total_proceeds_usd += it.total_proceeds_usd
        cost_try = it.total_proceeds_try - it.realized_pnl_try
        total_cost_try += cost_try
        total_pnl_try += it.realized_pnl_try
        total_pnl_usd += it.realized_pnl_usd
        if it.realized_pnl_try >= 0:
            winning += 1
        else:
            losing += 1

        usd_adj_total_try += it.total_proceeds_usd * current_usd_try
        cpi_mult, _, _ = compute_cpi_multiplier(_parse_sold_datetime(it.sold_at), now_dt)
        inf_adj_total_try += it.total_proceeds_try * cpi_mult

    total_pnl_pct = (total_pnl_try / total_cost_try * 100.0) if total_cost_try > 0 else 0.0

    return SalesSummaryResponse(
        total_sales_count=len(items),
        total_proceeds_try=round(total_proceeds_try, 2),
        total_proceeds_usd=round(total_proceeds_usd, 2),
        total_cost_try=round(total_cost_try, 2),
        total_realized_pnl_try=round(total_pnl_try, 2),
        total_realized_pnl_usd=round(total_pnl_usd, 2),
        total_realized_pnl_percent=round(total_pnl_pct, 2),
        winning_count=winning,
        losing_count=losing,
        usd_adjusted_total_proceeds_try=round(usd_adj_total_try, 2),
        inflation_adjusted_total_proceeds_try=round(inf_adj_total_try, 2),
        items=items,
    )


def analyze_sale_today(
    sale_id: int,
    custom_annual_inflation: Optional[float] = None,
) -> SaleTodayAnalysisResponse:
    row = db.get_sale_transaction(sale_id)
    if not row:
        raise ValueError("Satış kaydı bulunamadı.")
    sale = _row_to_sale_item(row)

    fx = market_service.get_fx_summary(force_refresh=False, cache_only=False)
    cur_usd = fx.usd_try.price if fx.usd_try.price > 0 else sale.usd_try_at_sale
    cur_eur = fx.eur_try.price if (fx.eur_try and fx.eur_try.price > 0) else cur_usd * 1.07
    cur_gau = fx.gram_gold_try.price if fx.gram_gold_try.price > 0 else (sale.gram_gold_at_sale or 3045.0)

    sold_dt = _parse_sold_datetime(sale.sold_at)
    now_dt = datetime.now(timezone.utc)
    days_elapsed = max(0, int((now_dt - sold_dt).total_seconds() // 86400))
    years_elapsed = round(max(0.0, (now_dt - sold_dt).total_seconds() / (86400.0 * 365.25)), 2)

    # 1. USD-adjusted today's value
    usd_at_sale = sale.usd_try_at_sale if sale.usd_try_at_sale > 0 else cur_usd
    usd_chg_pct = round(((cur_usd - usd_at_sale) / usd_at_sale) * 100.0, 2) if usd_at_sale else 0.0
    usd_adj_proceeds_try = round(sale.total_proceeds_usd * cur_usd, 2)
    usd_adj_pnl_try = round(sale.realized_pnl_usd * cur_usd, 2)

    # 2. Inflation (TR CPI) purchasing power today
    cpi_mult, cum_inf_pct, eff_ann_inf = compute_cpi_multiplier(
        sold_dt, now_dt, custom_annual_inflation=custom_annual_inflation
    )
    inf_adj_proceeds_try = round(sale.total_proceeds_try * cpi_mult, 2)
    inf_adj_pnl_try = round(sale.realized_pnl_try * cpi_mult, 2)

    # 3. Gram Gold equivalent today
    gau_at_sale = sale.gram_gold_at_sale if sale.gram_gold_at_sale > 0 else FALLBACK_GAUTRY_BY_YEAR.get(sold_dt.year, cur_gau)
    gold_grams = round(sale.total_proceeds_try / gau_at_sale, 3) if gau_at_sale > 0 else 0.0
    gold_adj_proceeds_try = round(gold_grams * cur_gau, 2)
    gold_chg_pct = round(((cur_gau - gau_at_sale) / gau_at_sale) * 100.0, 2) if gau_at_sale > 0 else 0.0

    # 4. What-If: If held until today
    cur_asset_price: Optional[float] = None
    if_held_try: Optional[float] = None
    if_held_usd: Optional[float] = None
    if_held_diff_try: Optional[float] = None
    if_held_diff_pct: Optional[float] = None
    if_held_vs_usd_diff_try: Optional[float] = None

    try:
        quote = market_service.get_quote(sale.symbol, sale.category, force_refresh=False)
        cur_asset_price = quote.price
        fx_now = cur_usd if sale.currency == "USD" else (cur_eur if sale.currency == "EUR" else 1.0)
        if_held_try = round(sale.quantity * cur_asset_price * fx_now, 2)
        if_held_usd = round(if_held_try / cur_usd, 2)
        if_held_diff_try = round(if_held_try - sale.total_proceeds_try, 2)
        if_held_diff_pct = (
            round((if_held_diff_try / sale.total_proceeds_try) * 100.0, 2)
            if sale.total_proceeds_try > 0
            else 0.0
        )
        if_held_vs_usd_diff_try = round(if_held_try - usd_adj_proceeds_try, 2)
    except Exception:
        pass

    # Human-readable Turkish verdict
    if if_held_vs_usd_diff_try is not None:
        if if_held_vs_usd_diff_try < -sale.total_proceeds_try * 0.03:
            verdict_title = "Satış Zamanlaması Kârlı Görünüyor"
            verdict_summary = (
                f"Satış tutarınız o gün dolara çevrilseydi bugün ₺{usd_adj_proceeds_try:,.0f} olacaktı; "
                f"varlığı tutsaydınız bugünkü değeri ₺{if_held_try:,.0f} olacaktı. "
                f"Dolar bazlı kıyasta satış kararı ₺{abs(if_held_vs_usd_diff_try):,.0f} avantaj sağladı."
            )
        elif if_held_vs_usd_diff_try > sale.total_proceeds_try * 0.03:
            verdict_title = "Tutulsaydı Bugün Daha Değerliydi"
            verdict_summary = (
                f"O gün ₺{sale.total_proceeds_try:,.0f} tutarındaki satışınızın bugünkü enflasyon alım gücü ₺{inf_adj_proceeds_try:,.0f}, "
                f"dolar karşılığı ₺{usd_adj_proceeds_try:,.0f}. Satmasaydınız bugün ₺{if_held_try:,.0f} değerinde olacaktı "
                f"(dolar bazlı kıyasta +₺{if_held_vs_usd_diff_try:,.0f} fırsat farkı)."
            )
        else:
            verdict_title = "Dolar Bazında Dengeli Satış"
            verdict_summary = (
                f"Satışınızın bugünkü dolar karşılığı (₺{usd_adj_proceeds_try:,.0f}) ile varlığın bugünkü değeri "
                f"(₺{if_held_try:,.0f}) birbirine oldukça yakın seyrediyor."
            )
    else:
        verdict_title = "Bugünkü Alım Gücü Hesaplandı"
        verdict_summary = (
            f"Satış anındaki ₺{sale.total_proceeds_try:,.0f} tutar; bugünkü Dolar kuruyla ₺{usd_adj_proceeds_try:,.0f}, "
            f"TÜFE enflasyonuyla ₺{inf_adj_proceeds_try:,.0f} ve Gram Altın bazında ₺{gold_adj_proceeds_try:,.0f} karşılığına ulaşmaktadır."
        )

    return SaleTodayAnalysisResponse(
        sale=sale,
        days_elapsed=days_elapsed,
        years_elapsed=years_elapsed,
        current_usd_try=round(cur_usd, 4),
        current_gram_gold_try=round(cur_gau, 2),
        current_asset_price=cur_asset_price,
        usd_change_percent=usd_chg_pct,
        usd_adjusted_proceeds_try=usd_adj_proceeds_try,
        usd_adjusted_pnl_try=usd_adj_pnl_try,
        cpi_multiplier=cpi_mult,
        cumulative_inflation_percent=cum_inf_pct,
        effective_annual_inflation_percent=eff_ann_inf,
        used_custom_inflation=custom_annual_inflation is not None,
        inflation_adjusted_proceeds_try=inf_adj_proceeds_try,
        inflation_adjusted_pnl_try=inf_adj_pnl_try,
        gold_grams_at_sale=gold_grams,
        gold_adjusted_proceeds_try=gold_adj_proceeds_try,
        gold_change_percent=gold_chg_pct,
        if_held_today_try=if_held_try,
        if_held_today_usd=if_held_usd,
        if_held_diff_try=if_held_diff_try,
        if_held_diff_percent=if_held_diff_pct,
        if_held_vs_usd_diff_try=if_held_vs_usd_diff_try,
        verdict_title=verdict_title,
        verdict_summary=verdict_summary,
    )
