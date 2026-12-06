from concurrent.futures import ThreadPoolExecutor
import sqlite3
from typing import List, Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from .. import database as db
from ..models import (
    WatchlistCreate,
    WatchlistGroup,
    WatchlistGroupCreate,
    WatchlistGroupUpdate,
    WatchlistItemResponse,
)
from ..services import market_service

router = APIRouter(prefix="/api/watchlist", tags=["watchlist"])


class BulkDeleteWatchlistItemsRequest(BaseModel):
    symbols: List[str]


# ---- Watchlist Groups (Multiple Watchlists) ----

@router.get("/lists", response_model=List[WatchlistGroup])
def get_watchlist_groups():
    return [WatchlistGroup(**row) for row in db.list_watchlists()]


@router.post("/lists", response_model=WatchlistGroup)
def create_watchlist_group(payload: WatchlistGroupCreate):
    clean = payload.name.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="Liste adı boş olamaz.")
    try:
        created = db.create_watchlist(clean, payload.color)
        db.log_user_activity("create_watchlist", detail={"name": clean})
        return WatchlistGroup(**created)
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=400, detail="Bu isimde bir takip listesi zaten var.")


@router.put("/lists/{list_id}", response_model=WatchlistGroup)
def update_watchlist_group(list_id: int, payload: WatchlistGroupUpdate):
    existing = db.get_watchlist(list_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Takip listesi bulunamadı.")
    if payload.name is not None and not payload.name.strip():
        raise HTTPException(status_code=400, detail="Liste adı boş olamaz.")
    try:
        updated = db.update_watchlist(list_id, name=payload.name, color=payload.color)
        if not updated:
            raise HTTPException(status_code=404, detail="Takip listesi bulunamadı.")
        return WatchlistGroup(**updated)
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=400, detail="Bu isimde bir takip listesi zaten var.")


@router.delete("/lists/{list_id}")
def delete_watchlist_group(list_id: int):
    try:
        ok = db.delete_watchlist(list_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not ok:
        raise HTTPException(status_code=404, detail="Takip listesi bulunamadı.")
    return {"deleted": True, "id": list_id}


@router.delete("/lists/{list_id}/items")
def clear_watchlist_group_items(list_id: int):
    if not db.get_watchlist(list_id):
        raise HTTPException(status_code=404, detail="Takip listesi bulunamadı.")
    deleted_count = db.clear_watchlist_items(list_id)
    return {"cleared": True, "list_id": list_id, "deleted_count": deleted_count}


@router.post("/lists/{list_id}/bulk-delete")
def bulk_delete_watchlist_group_items(list_id: int, payload: BulkDeleteWatchlistItemsRequest):
    if not db.get_watchlist(list_id):
        raise HTTPException(status_code=404, detail="Takip listesi bulunamadı.")
    deleted_count = db.remove_watchlist_items_bulk(list_id, payload.symbols)
    return {"deleted": True, "list_id": list_id, "deleted_count": deleted_count}


@router.get("/memberships", response_model=List[int])
def get_symbol_memberships(symbol: str = Query(..., min_length=1)):
    return db.get_symbol_watchlist_ids(symbol)


# ---- Watchlist Items ----

@router.get("", response_model=List[WatchlistItemResponse])
def list_watchlist(
    list_id: Optional[int] = Query(None),
    refresh: bool = Query(False),
    cache_only: bool = Query(False),
):
    target_list_id = list_id if list_id is not None else db.get_default_watchlist_id()
    items = db.list_watchlist_items(list_id=target_list_id)
    if not items:
        return []

    def _enrich(item: dict) -> WatchlistItemResponse:
        sym = item["symbol"]
        cat = item["category"]
        try:
            q = market_service.get_quote(sym, cat, force_refresh=refresh, cache_only=cache_only)
            return WatchlistItemResponse(
                id=item["id"],
                list_id=item["list_id"],
                symbol=q.symbol,
                display_symbol=q.display_symbol,
                name=q.name or item["name"],
                category=cat,
                price=q.price,
                prev_close=q.prev_close,
                change_amount=q.change_amount,
                change_percent=q.change_percent,
                currency=q.currency,
                sparkline=q.sparkline,
                updated_at=q.updated_at,
                is_cached=q.is_cached,
            )
        except Exception:
            return WatchlistItemResponse(
                id=item["id"],
                list_id=item["list_id"],
                symbol=sym,
                display_symbol=market_service.display_symbol(sym, cat),
                name=item["name"],
                category=cat,
                price=0.0,
                prev_close=0.0,
                change_amount=0.0,
                change_percent=0.0,
                currency="USD" if cat == "US" else "TRY",
                sparkline=[],
                updated_at=item["created_at"],
                is_cached=True,
            )

    with ThreadPoolExecutor(max_workers=min(8, len(items))) as pool:
        return list(pool.map(_enrich, items))


@router.post("", response_model=WatchlistItemResponse)
def add_watchlist(payload: WatchlistCreate):
    target_list_id = payload.list_id if payload.list_id is not None else db.get_default_watchlist_id()
    if not db.get_watchlist(target_list_id):
        raise HTTPException(status_code=404, detail="Hedef takip listesi bulunamadı.")

    norm_sym = market_service.normalize_symbol(payload.symbol, payload.category)
    name = (payload.name or "").strip()
    validation = market_service.validate_asset(norm_sym, payload.category)
    if not name:
        name = validation.name or market_service.display_symbol(norm_sym, payload.category)

    created = db.add_watchlist_item(norm_sym, name, payload.category, list_id=target_list_id)
    db.log_user_activity("add_watchlist", symbol=norm_sym, category=payload.category, detail={"list_id": target_list_id})
    try:
        q = market_service.get_quote(norm_sym, payload.category, force_refresh=False)
        return WatchlistItemResponse(
            id=created["id"],
            list_id=created["list_id"],
            symbol=q.symbol,
            display_symbol=q.display_symbol,
            name=q.name or name,
            category=payload.category,
            price=q.price,
            prev_close=q.prev_close,
            change_amount=q.change_amount,
            change_percent=q.change_percent,
            currency=q.currency,
            sparkline=q.sparkline,
            updated_at=q.updated_at,
            is_cached=q.is_cached,
        )
    except Exception:
        return WatchlistItemResponse(
            id=created["id"],
            list_id=created["list_id"],
            symbol=norm_sym,
            display_symbol=market_service.display_symbol(norm_sym, payload.category),
            name=name,
            category=payload.category,
            price=validation.price or 0.0,
            prev_close=validation.price or 0.0,
            change_amount=0.0,
            change_percent=validation.change_percent,
            currency=validation.currency,
            sparkline=[],
            updated_at=db.utc_now_iso(),
            is_cached=True,
        )


@router.delete("/{symbol}")
def remove_watchlist(
    symbol: str,
    list_id: Optional[int] = Query(None),
):
    clean = symbol.strip().upper()
    ok = db.remove_watchlist_item_by_symbol(clean, list_id=list_id)
    if not ok and not clean.endswith(".IS"):
        ok = db.remove_watchlist_item_by_symbol(f"{clean}.IS", list_id=list_id)
    if not ok:
        raise HTTPException(status_code=404, detail="İzleme listesi kaydı bulunamadı.")
    return {"deleted": True, "symbol": clean, "list_id": list_id}
