"""Script generation through the Anthropic Messages API, called only from the server.

A Claude Pro subscription does not include API usage. The deployed app needs its own
API key from the Anthropic Console, billed separately, set as ANTHROPIC_API_KEY.
"""
import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..deps import audit, verified_user
from ..models import AIUsage, User
from ..providers.base import http_client

router = APIRouter(prefix="/api/v1/ai", tags=["ai"])
API_URL = "https://api.anthropic.com/v1/messages"
LANG = {"en": "English", "si": "Sinhala", "ta": "Tamil"}


def month_start() -> datetime:
    n = datetime.now(timezone.utc)
    return n.replace(day=1, hour=0, minute=0, second=0, microsecond=0)


def used(db: Session, user_id: str | None = None) -> int:
    q = select(func.coalesce(func.sum(AIUsage.input_tokens + AIUsage.output_tokens), 0)).where(AIUsage.created_at >= month_start())
    if user_id:
        q = q.where(AIUsage.user_id == user_id)
    return int(db.scalar(q) or 0)


@router.get("/status")
def status(user: User = Depends(verified_user), db: Session = Depends(get_db)):
    return {"configured": bool(settings.anthropic_api_key), "model": settings.anthropic_model,
            "used_tokens_this_month": used(db, user.id), "monthly_limit": settings.ai_monthly_token_limit_per_user}


class ScriptIn(BaseModel):
    prompt: str = Field(min_length=3, max_length=1000)
    language: str = "en"
    duration: int = Field(60, ge=15, le=90)


@router.post("/script")
def script(body: ScriptIn, request: Request, user: User = Depends(verified_user), db: Session = Depends(get_db)):
    if not settings.anthropic_api_key:
        raise HTTPException(503, {"code": "ai_not_configured", "message": "Script generation is not configured on this server. The administrator must set ANTHROPIC_API_KEY. Nothing was generated."})
    if used(db, user.id) >= settings.ai_monthly_token_limit_per_user:
        raise HTTPException(429, {"code": "user_budget_reached", "message": "You reached this month's AI usage limit."})
    if used(db) >= settings.ai_monthly_token_limit_total:
        raise HTTPException(429, {"code": "service_budget_reached", "message": "The service reached this month's AI budget. Try again next month."})
    lang = LANG.get(body.language, "English")
    system = ("You write scripts for faceless YouTube Shorts. Only state facts you are confident are true; mark anything uncertain with [verify]. "
              "Reply with JSON only: {\"title\": str, \"scenes\": [{\"name\": str, \"seconds\": int, \"narration\": str, \"visual\": str}]}. "
              "Scene names: Hook, Fact 1..n, Ending. Seconds must add up to the requested duration.")
    payload = {"model": settings.anthropic_model, "max_tokens": settings.ai_max_output_tokens, "system": system,
               "messages": [{"role": "user", "content": f"Language: {lang}. Duration: {body.duration} seconds. Idea: {body.prompt}"}]}
    with http_client() as c:
        r = c.post(API_URL, json=payload, headers={"x-api-key": settings.anthropic_api_key, "anthropic-version": "2023-06-01"})
    if r.status_code != 200:
        audit(db, user.id, "ai.error", request, status=r.status_code)
        db.commit()
        raise HTTPException(502, {"code": "ai_upstream_error", "message": f"The AI provider returned an error ({r.status_code}). Nothing was generated."})
    data = r.json()
    u = data.get("usage", {})
    db.add(AIUsage(user_id=user.id, model=data.get("model", settings.anthropic_model), input_tokens=u.get("input_tokens", 0), output_tokens=u.get("output_tokens", 0)))
    db.commit()
    text = "".join(b.get("text", "") for b in data.get("content", []) if b.get("type") == "text").strip()
    text = text.removeprefix("```json").removeprefix("```").removesuffix("```").strip()
    try:
        out = json.loads(text)
        assert isinstance(out.get("scenes"), list) and out["scenes"]
    except Exception:
        raise HTTPException(502, {"code": "ai_bad_output", "message": "The AI reply was not a valid script. Try again."})
    return {"script": out, "usage": {"input_tokens": u.get("input_tokens", 0), "output_tokens": u.get("output_tokens", 0)}}
