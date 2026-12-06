from typing import List, Literal, Optional
from pydantic import BaseModel, Field

AssetCategory = Literal["BIST", "US", "TEFAS", "CASH_GOLD"]
WatchlistCategory = Literal["BIST", "US", "TEFAS"]
CurrencyCode = Literal["TRY", "USD", "EUR"]
HistoryRange = Literal["1D", "1W", "1M", "6M", "1Y"]


class FxRate(BaseModel):
    pair: str
    label: str
    price: float
    change_percent: float = 0.0
    currency: str = "TRY"
    updated_at: str
    is_cached: bool = False


class FxSummaryResponse(BaseModel):
    usd_try: FxRate
    gram_gold_try: FxRate
    eur_try: Optional[FxRate] = None
    xau_usd: Optional[FxRate] = None


class QuoteResponse(BaseModel):
    symbol: str
    display_symbol: str
    name: str
    category: AssetCategory
    price: float
    prev_close: float
    change_amount: float
    change_percent: float
    currency: str
    sparkline: List[float] = Field(default_factory=list)
    updated_at: str
    is_cached: bool = False
    market_note: Optional[str] = None


class HistoryPoint(BaseModel):
    date: str
    label: str
    price: float
    open: Optional[float] = None
    high: Optional[float] = None
    low: Optional[float] = None
    volume: Optional[float] = None


class HistoryResponse(BaseModel):
    symbol: str
    category: AssetCategory
    range_key: HistoryRange
    currency: str
    points: List[HistoryPoint]
    period_change_amount: float
    period_change_percent: float
    min_price: float
    max_price: float
    updated_at: str
    is_cached: bool = False


class AssetValidateResponse(BaseModel):
    valid: bool
    symbol: str
    display_symbol: str
    name: str
    category: AssetCategory
    price: Optional[float] = None
    currency: str = "TRY"
    change_percent: float = 0.0
    is_cached: bool = False
    message: Optional[str] = None


class PortfolioCreate(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=24)
    name: Optional[str] = None
    category: AssetCategory
    quantity: float = Field(..., gt=0)
    avg_cost: float = Field(..., ge=0)
    currency: Optional[CurrencyCode] = None
    notes: Optional[str] = None


class PortfolioUpdate(BaseModel):
    symbol: Optional[str] = Field(None, min_length=1, max_length=24)
    name: Optional[str] = None
    category: Optional[AssetCategory] = None
    quantity: Optional[float] = Field(None, gt=0)
    avg_cost: Optional[float] = Field(None, ge=0)
    currency: Optional[CurrencyCode] = None
    notes: Optional[str] = None


class PortfolioItemValuation(BaseModel):
    id: int
    symbol: str
    display_symbol: str
    name: str
    category: AssetCategory
    quantity: float
    avg_cost: float
    currency: str
    current_price: float
    daily_change_percent: float
    cost_basis_native: float
    current_value_native: float
    cost_basis_try: float
    current_value_try: float
    current_value_usd: float
    profit_loss_native: float
    profit_loss_try: float
    profit_loss_usd: float
    profit_loss_percent: float
    daily_pnl_try: float
    daily_pnl_usd: float
    updated_at: str
    is_cached: bool = False
    notes: Optional[str] = None


class AllocationSlice(BaseModel):
    category: AssetCategory
    label: str
    value_try: float
    value_usd: float
    percent: float
    color: str


class PortfolioSummary(BaseModel):
    total_value_try: float
    total_value_usd: float
    total_cost_try: float
    total_cost_usd: float
    total_pnl_try: float
    total_pnl_usd: float
    total_pnl_percent: float
    daily_change_try: float
    daily_change_usd: float
    daily_change_percent: float
    usd_try_rate: float
    gram_gold_try: float
    allocation: List[AllocationSlice]
    items: List[PortfolioItemValuation]
    last_updated: str
    has_cached_prices: bool = False


class WatchlistGroup(BaseModel):
    id: int
    name: str
    color: str
    item_count: int = 0
    sort_order: int = 0
    created_at: str


class WatchlistGroupCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=40)
    color: str = Field("#10B981", min_length=4, max_length=16)


class WatchlistGroupUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=40)
    color: Optional[str] = Field(None, min_length=4, max_length=16)


class WatchlistCreate(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=24)
    name: Optional[str] = None
    category: WatchlistCategory
    list_id: Optional[int] = None


class WatchlistItemResponse(BaseModel):
    id: int
    list_id: int
    symbol: str
    display_symbol: str
    name: str
    category: WatchlistCategory
    price: float
    prev_close: float
    change_amount: float
    change_percent: float
    currency: str
    sparkline: List[float]
    updated_at: str
    is_cached: bool = False


class SearchResultItem(BaseModel):
    symbol: str
    display_symbol: str
    name: str
    category: AssetCategory
    currency: str


class NewsItem(BaseModel):
    id: str
    title: str
    source: str
    published_at: str
    published_label: str
    url: str
    summary: str = ""
    symbol: str


class NewsFeedResponse(BaseModel):
    symbol: str
    query: str
    items: List[NewsItem]
    updated_at: str
    is_cached: bool = False


class ArticleDetailResponse(BaseModel):
    url: str
    resolved_url: str
    title: str
    source: str
    published_at: str
    reading_time_min: int
    paragraphs: List[str]
    lead_image: Optional[str] = None
    extraction_ok: bool = True
    fallback_note: Optional[str] = None
