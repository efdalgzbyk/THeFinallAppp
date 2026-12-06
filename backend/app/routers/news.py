from typing import Optional

from fastapi import APIRouter, Query

from .. import database as db
from ..models import ArticleDetailResponse, AssetCategory, NewsFeedResponse
from ..services import news_service

router = APIRouter(prefix="/api/news", tags=["news"])


@router.get("/feed", response_model=NewsFeedResponse)
def get_news_feed(
    symbol: str = Query(..., min_length=1),
    category: AssetCategory = Query("BIST"),
    name: Optional[str] = Query(None),
    refresh: bool = Query(False),
):
    return news_service.get_asset_news(symbol, category, name=name, force_refresh=refresh)


@router.get("/article", response_model=ArticleDetailResponse)
def get_article(
    url: str = Query(..., min_length=8),
    title: str = Query(""),
    source: str = Query(""),
    published_at: str = Query(""),
    summary: str = Query(""),
    symbol: str = Query(""),
):
    db.log_user_activity(
        "read_news",
        symbol=symbol or None,
        detail={"title": title[:120], "source": source},
    )
    return news_service.get_article_content(
        url=url,
        title=title,
        source=source,
        published_at=published_at,
        summary=summary,
    )
