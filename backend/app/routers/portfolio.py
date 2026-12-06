from typing import List

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from .. import database as db
from ..models import PortfolioCreate, PortfolioSummary, PortfolioUpdate
from ..services import market_service, portfolio_service

router = APIRouter(prefix="/api/portfolio", tags=["portfolio"])


class BulkDeletePortfolioRequest(BaseModel):
    ids: List[int]


@router.get("/summary", response_model=PortfolioSummary)
def get_portfolio_summary(refresh: bool = Query(False), cache_only: bool = Query(False)):
    return portfolio_service.build_portfolio_summary(force_refresh=refresh, cache_only=cache_only)


@router.post("")
def create_portfolio_item(payload: PortfolioCreate):
    norm_symbol = market_service.normalize_symbol(payload.symbol, payload.category)
    currency = payload.currency or market_service.default_currency_for(norm_symbol, payload.category)
    name = (payload.name or "").strip()

    if not name:
        validation = market_service.validate_asset(norm_symbol, payload.category)
        name = validation.name or market_service.display_symbol(norm_symbol, payload.category)

    created = db.create_portfolio_item(
        symbol=norm_symbol,
        name=name,
        category=payload.category,
        quantity=payload.quantity,
        avg_cost=payload.avg_cost,
        currency=currency,
        notes=payload.notes,
    )
    db.log_user_activity("add_portfolio", symbol=norm_symbol, category=payload.category, detail={"name": name})
    return created


@router.put("/{item_id}")
def update_portfolio_item(item_id: int, payload: PortfolioUpdate):
    existing = db.get_portfolio_item(item_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Portföy kaydı bulunamadı.")

    target_cat = payload.category or existing["category"]
    raw_sym = payload.symbol or existing["symbol"]
    norm_symbol = market_service.normalize_symbol(raw_sym, target_cat)
    currency = payload.currency or existing["currency"] or market_service.default_currency_for(norm_symbol, target_cat)

    update_fields = {
        "symbol": norm_symbol,
        "category": target_cat,
        "name": payload.name.strip() if payload.name is not None else existing["name"],
        "quantity": payload.quantity if payload.quantity is not None else existing["quantity"],
        "avg_cost": payload.avg_cost if payload.avg_cost is not None else existing["avg_cost"],
        "currency": currency,
        "notes": payload.notes if payload.notes is not None else existing["notes"],
    }
    updated = db.update_portfolio_item(item_id, update_fields)
    return updated


@router.delete("")
def clear_portfolio():
    deleted_count = db.clear_all_portfolio_items()
    return {"cleared": True, "deleted_count": deleted_count}


@router.post("/bulk-delete")
def bulk_delete_portfolio(payload: BulkDeletePortfolioRequest):
    deleted_count = db.delete_portfolio_items_bulk(payload.ids)
    return {"deleted": True, "deleted_count": deleted_count}


@router.delete("/{item_id}")
def delete_portfolio_item(item_id: int):
    ok = db.delete_portfolio_item(item_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Portföy kaydı bulunamadı.")
    return {"deleted": True, "id": item_id}
