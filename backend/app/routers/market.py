from typing import List

from fastapi import APIRouter, HTTPException, Query

from ..models import (
    AssetCategory,
    AssetValidateResponse,
    FxSummaryResponse,
    HistoryRange,
    HistoryResponse,
    QuoteResponse,
    SearchResultItem,
)
from ..services import market_service

router = APIRouter(prefix="/api/market", tags=["market"])


@router.get("/fx", response_model=FxSummaryResponse)
def get_fx(refresh: bool = Query(False), cache_only: bool = Query(False)):
    return market_service.get_fx_summary(force_refresh=refresh, cache_only=cache_only)


@router.get("/quote", response_model=QuoteResponse)
def get_quote(
    symbol: str = Query(..., min_length=1),
    category: AssetCategory = Query("BIST"),
    refresh: bool = Query(False),
):
    try:
        return market_service.get_quote(symbol, category, force_refresh=refresh)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.get("/history", response_model=HistoryResponse)
def get_history(
    symbol: str = Query(..., min_length=1),
    category: AssetCategory = Query("BIST"),
    range: HistoryRange = Query("1M"),
    refresh: bool = Query(False),
):
    return market_service.get_history(symbol, category, range_key=range, force_refresh=refresh)


@router.get("/validate", response_model=AssetValidateResponse)
def validate_asset(
    symbol: str = Query(..., min_length=1),
    category: AssetCategory = Query("BIST"),
):
    return market_service.validate_asset(symbol, category)


@router.get("/search", response_model=List[SearchResultItem])
def search_assets(q: str = Query("")):
    return market_service.search_assets(q)
