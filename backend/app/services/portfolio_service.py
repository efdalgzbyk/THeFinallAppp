from concurrent.futures import ThreadPoolExecutor
from typing import Dict, List, Tuple

from .. import database as db
from ..models import (
    AllocationSlice,
    AssetCategory,
    PortfolioItemValuation,
    PortfolioSummary,
    QuoteResponse,
)
from . import market_service

ALLOCATION_META: Dict[AssetCategory, Tuple[str, str]] = {
    "BIST": ("BIST Hisseleri", "#10B981"),
    "US": ("ABD Hisseleri", "#38BDF8"),
    "TEFAS": ("TEFAS Fonları", "#A78BFA"),
    "CASH_GOLD": ("Altın / Döviz / Nakit", "#F59E0B"),
}


def _to_try_factor(currency: str, usd_try: float, eur_try: float) -> float:
    if currency == "USD":
        return usd_try
    if currency == "EUR":
        return eur_try
    return 1.0


def build_portfolio_summary(force_refresh: bool = False, cache_only: bool = False) -> PortfolioSummary:
    fx = market_service.get_fx_summary(force_refresh=force_refresh, cache_only=cache_only)
    usd_try = fx.usd_try.price if fx.usd_try.price > 0 else 35.40
    eur_try = fx.eur_try.price if (fx.eur_try and fx.eur_try.price > 0) else usd_try * 1.06
    gram_gold_try = fx.gram_gold_try.price

    raw_items = db.list_portfolio_items()
    unique_keys = list({(item["symbol"], item["category"]) for item in raw_items})

    quotes: Dict[Tuple[str, str], QuoteResponse] = {}

    def _fetch(sym_cat: Tuple[str, str]) -> Tuple[Tuple[str, str], QuoteResponse | None]:
        sym, cat = sym_cat
        try:
            return sym_cat, market_service.get_quote(sym, cat, force_refresh=force_refresh, cache_only=cache_only)  # type: ignore[arg-type]
        except Exception:
            return sym_cat, None

    if unique_keys:
        with ThreadPoolExecutor(max_workers=min(8, len(unique_keys))) as pool:
            for key, quote in pool.map(_fetch, unique_keys):
                if quote:
                    quotes[key] = quote

    valuations: List[PortfolioItemValuation] = []
    totals_by_cat_try: Dict[AssetCategory, float] = {
        "BIST": 0.0,
        "US": 0.0,
        "TEFAS": 0.0,
        "CASH_GOLD": 0.0,
    }

    total_value_try = 0.0
    total_cost_try = 0.0
    total_daily_change_try = 0.0
    has_cached = fx.usd_try.is_cached or fx.gram_gold_try.is_cached
    latest_ts = fx.usd_try.updated_at

    for item in raw_items:
        sym = item["symbol"]
        cat: AssetCategory = item["category"]
        qty = float(item["quantity"])
        avg_cost = float(item["avg_cost"])
        currency = item["currency"] or market_service.default_currency_for(sym, cat)

        quote = quotes.get((sym, cat))
        if quote:
            cur_price = quote.price
            daily_chg_pct = quote.change_percent
            item_updated = quote.updated_at
            item_cached = quote.is_cached
            item_name = item["name"] or quote.name
        else:
            cur_price = avg_cost if avg_cost > 0 else 1.0
            daily_chg_pct = 0.0
            item_updated = item["updated_at"]
            item_cached = True
            item_name = item["name"]

        if item_cached:
            has_cached = True
        if item_updated > latest_ts:
            latest_ts = item_updated

        fx_factor = _to_try_factor(currency, usd_try, eur_try)

        cost_basis_native = qty * avg_cost
        current_value_native = qty * cur_price
        pnl_native = current_value_native - cost_basis_native

        cost_basis_try = cost_basis_native * fx_factor
        current_value_try = current_value_native * fx_factor
        current_value_usd = current_value_try / usd_try

        pnl_try = current_value_try - cost_basis_try
        pnl_usd = pnl_try / usd_try
        pnl_pct = ((current_value_native - cost_basis_native) / cost_basis_native * 100.0) if cost_basis_native > 0 else 0.0

        # Estimate daily change in TRY from daily change %
        prev_val_try = current_value_try / (1.0 + daily_chg_pct / 100.0) if daily_chg_pct != -100 else current_value_try
        daily_pnl_try = current_value_try - prev_val_try
        daily_pnl_usd = daily_pnl_try / usd_try

        total_value_try += current_value_try
        total_cost_try += cost_basis_try
        total_daily_change_try += daily_pnl_try
        totals_by_cat_try[cat] += current_value_try

        valuations.append(
            PortfolioItemValuation(
                id=item["id"],
                symbol=sym,
                display_symbol=market_service.display_symbol(sym, cat),
                name=item_name,
                category=cat,
                quantity=qty,
                avg_cost=avg_cost,
                currency=currency,
                current_price=cur_price,
                daily_change_percent=round(daily_chg_pct, 2),
                cost_basis_native=round(cost_basis_native, 2),
                current_value_native=round(current_value_native, 2),
                cost_basis_try=round(cost_basis_try, 2),
                current_value_try=round(current_value_try, 2),
                current_value_usd=round(current_value_usd, 2),
                profit_loss_native=round(pnl_native, 2),
                profit_loss_try=round(pnl_try, 2),
                profit_loss_usd=round(pnl_usd, 2),
                profit_loss_percent=round(pnl_pct, 2),
                daily_pnl_try=round(daily_pnl_try, 2),
                daily_pnl_usd=round(daily_pnl_usd, 2),
                updated_at=item_updated,
                is_cached=item_cached,
                notes=item.get("notes"),
            )
        )

    total_value_usd = total_value_try / usd_try
    total_cost_usd = total_cost_try / usd_try
    total_pnl_try = total_value_try - total_cost_try
    total_pnl_usd = total_pnl_try / usd_try
    total_pnl_pct = (total_pnl_try / total_cost_try * 100.0) if total_cost_try > 0 else 0.0

    prev_total_try = total_value_try - total_daily_change_try
    daily_chg_pct = (total_daily_change_try / prev_total_try * 100.0) if prev_total_try > 0 else 0.0

    allocation: List[AllocationSlice] = []
    for cat in ("BIST", "US", "TEFAS", "CASH_GOLD"):
        val_try = totals_by_cat_try[cat]
        label, color = ALLOCATION_META[cat]
        pct = (val_try / total_value_try * 100.0) if total_value_try > 0 else 0.0
        allocation.append(
            AllocationSlice(
                category=cat,
                label=label,
                value_try=round(val_try, 2),
                value_usd=round(val_try / usd_try, 2),
                percent=round(pct, 2),
                color=color,
            )
        )

    realized = db.get_realized_sales_totals()
    realized_pnl_try = round(realized["pnl_try"], 2)
    realized_pnl_usd = round(realized["pnl_usd"], 2)
    combined_pnl_try = round(total_pnl_try + realized_pnl_try, 2)
    combined_pnl_usd = round(total_pnl_usd + realized_pnl_usd, 2)

    return PortfolioSummary(
        total_value_try=round(total_value_try, 2),
        total_value_usd=round(total_value_usd, 2),
        total_cost_try=round(total_cost_try, 2),
        total_cost_usd=round(total_cost_usd, 2),
        total_pnl_try=round(total_pnl_try, 2),
        total_pnl_usd=round(total_pnl_usd, 2),
        total_pnl_percent=round(total_pnl_pct, 2),
        realized_pnl_try=realized_pnl_try,
        realized_pnl_usd=realized_pnl_usd,
        realized_sales_count=realized["count"],
        total_sales_proceeds_try=round(realized["proceeds_try"], 2),
        total_sales_proceeds_usd=round(realized["proceeds_usd"], 2),
        combined_pnl_try=combined_pnl_try,
        combined_pnl_usd=combined_pnl_usd,
        daily_change_try=round(total_daily_change_try, 2),
        daily_change_usd=round(total_daily_change_try / usd_try, 2),
        daily_change_percent=round(daily_chg_pct, 2),
        usd_try_rate=round(usd_try, 4),
        gram_gold_try=round(gram_gold_try, 2),
        allocation=allocation,
        items=valuations,
        last_updated=latest_ts,
        has_cached_prices=has_cached,
    )
