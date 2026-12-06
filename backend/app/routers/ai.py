from typing import List

from fastapi import APIRouter, Query

from .. import database as db
from ..models import (
    AiBriefingReport,
    AiChatMessage,
    AiChatRequest,
    AiChatResponse,
    AiSettingsResponse,
    AiSettingsUpdate,
    AiTestResponse,
    InvestorProfileComputed,
    InvestorProfileUpdate,
    UserActivityCreate,
)
from ..services import ai_service

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.get("/settings", response_model=AiSettingsResponse)
def get_settings():
    return ai_service.get_ai_settings_response()


@router.put("/settings", response_model=AiSettingsResponse)
def update_settings(payload: AiSettingsUpdate):
    return ai_service.update_ai_settings(payload)


@router.post("/settings/test", response_model=AiTestResponse)
def test_settings():
    return ai_service.test_ai_connection()


@router.get("/ollama/models", response_model=List[str])
def get_ollama_models(base_url: str = Query("")):
    return ai_service.list_ollama_models(base_url)


@router.get("/profile", response_model=InvestorProfileComputed)
def get_profile():
    return ai_service.compute_investor_profile()


@router.put("/profile", response_model=InvestorProfileComputed)
def update_profile(payload: InvestorProfileUpdate):
    db.save_investor_profile(
        risk_tolerance=payload.risk_tolerance,
        horizon=payload.horizon,
        primary_goal=payload.primary_goal,
        preferred_markets=list(payload.preferred_markets),
        custom_notes=payload.custom_notes,
    )
    return ai_service.compute_investor_profile()


@router.post("/activity")
def track_activity(payload: UserActivityCreate):
    db.log_user_activity(
        event_type=payload.event_type,
        symbol=payload.symbol,
        category=payload.category,
        detail=payload.detail,
    )
    return {"ok": True}


@router.get("/briefing", response_model=AiBriefingReport)
def get_briefing():
    return ai_service.get_or_generate_briefing()


@router.post("/briefing/generate", response_model=AiBriefingReport)
def generate_briefing(refresh_market: bool = Query(False)):
    return ai_service.generate_briefing(force_refresh_market=refresh_market)


@router.get("/chat", response_model=List[AiChatMessage])
def get_chat_history():
    return ai_service.list_chat_history()


@router.post("/chat", response_model=AiChatResponse)
def post_chat_message(payload: AiChatRequest):
    return ai_service.send_chat_message(payload.message)


@router.delete("/chat")
def reset_chat_history():
    ai_service.clear_chat_history()
    return {"cleared": True}
