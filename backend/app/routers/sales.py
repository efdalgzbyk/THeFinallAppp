from typing import List, Optional

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from .. import database as db
from ..models import (
    AssetCategory,
    HistoricalSaleContextResponse,
    SaleCreateRequest,
    SalesSummaryResponse,
    SaleTodayAnalysisResponse,
    SaleTransactionItem,
)
from ..services import sales_service

router = APIRouter(prefix="/api/sales", tags=["sales"])


class BulkDeleteSalesRequest(BaseModel):
    ids: List[int]


@router.get("", response_model=SalesSummaryResponse)
def list_sales():
    return sales_service.get_sales_summary()


@router.get("/historical-context", response_model=HistoricalSaleContextResponse)
def get_historical_context(
    date: str = Query(..., min_length=10),
    symbol: Optional[str] = Query(None),
    category: Optional[AssetCategory] = Query(None),
):
    return sales_service.get_historical_sale_context(
        date_str=date,
        symbol=symbol,
        category=category,
    )


@router.post("", response_model=SaleTransactionItem)
def create_sale(payload: SaleCreateRequest):
    try:
        return sales_service.record_sale(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/{sale_id}/today-value", response_model=SaleTodayAnalysisResponse)
def get_sale_today_analysis(
    sale_id: int,
    custom_inflation: Optional[float] = Query(None, ge=-50, le=500),
):
    try:
        return sales_service.analyze_sale_today(
            sale_id=sale_id,
            custom_annual_inflation=custom_inflation,
        )
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@router.delete("")
def clear_all_sales():
    deleted = db.clear_all_sales_transactions()
    return {"cleared": True, "deleted_count": deleted}


@router.post("/bulk-delete")
def bulk_delete_sales(payload: BulkDeleteSalesRequest):
    deleted = db.delete_sales_transactions_bulk(payload.ids)
    return {"deleted": True, "deleted_count": deleted}


@router.delete("/{sale_id}")
def delete_sale(sale_id: int):
    ok = db.delete_sale_transaction(sale_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Satış kaydı bulunamadı.")
    return {"deleted": True, "id": sale_id}
