"""FastAPI router for Part-Timers dual-provider assistant engine.

Endpoints:
- POST /api/ai/customer/chat
- POST /api/ai/customer/analyze-image
- POST /api/ai/customer/confirm-draft
- POST /api/ai/worker/chat
- POST /api/ai/admin/chat
- POST /api/ai/route/optimize
- GET  /api/ai/admin/settings
- PUT  /api/ai/admin/settings
- GET  /api/ai/admin/usage
"""

from __future__ import annotations

import base64
import binascii
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import get_current_user, require_admin, require_customer, require_worker
from app.db.database import get_db
from app.db.models import AIUsageLog, User
from ai.admin_assistant import handle_admin_chat
from ai.ai_router import get_or_create_ai_settings, get_provider_status
from ai.customer_assistant import analyze_customer_image, handle_customer_chat
from ai.route_assistant import optimize_multi_drop_route
from ai.tools import confirm_customer_booking
from ai.worker_assistant import handle_worker_chat

router = APIRouter(prefix="/api/ai", tags=["Part-Timers Assistant Engine"])


# ---------------------------------------------------------------------------
# Request Schemas
# ---------------------------------------------------------------------------

class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    history: Optional[List[Dict[str, str]]] = None
    preferred_language: Optional[str] = None
    language: Optional[str] = None
    preferred_provider: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None


class ConfirmDraftRequest(BaseModel):
    service_type: str
    pickup_address: str
    drop_address: str
    payment_method: str = "upi"
    notes: Optional[str] = None
    confirmed: bool = False


class RoutePoint(BaseModel):
    id: Optional[str] = None
    label: Optional[str] = None
    address: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None


class RouteOptimizeRequest(BaseModel):
    origin: RoutePoint
    stops: List[RoutePoint] = Field(..., min_length=1)
    vehicle_type: str = "bike"


class AISettingsUpdateRequest(BaseModel):
    gemini_enabled: Optional[bool] = None
    openai_enabled: Optional[bool] = None
    default_provider: Optional[str] = None
    fallback_provider: Optional[str] = None
    gemini_model: Optional[str] = None
    openai_model: Optional[str] = None
    rate_limit_per_min: Optional[int] = Field(default=None, ge=1, le=500)
    supported_languages: Optional[List[str]] = None
    allow_sandbox_fallback: Optional[bool] = None


# ---------------------------------------------------------------------------
# Customer AI Endpoints
# ---------------------------------------------------------------------------

@router.post("/customer/chat")
async def customer_chat(
    payload: ChatRequest,
    user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    return await handle_customer_chat(
        db=db,
        user=user,
        message=payload.message,
        history=payload.history,
        preferred_language=payload.preferred_language or payload.language,
        preferred_provider=payload.preferred_provider,
        user_lat=payload.lat,
        user_lng=payload.lng,
    )


@router.post("/customer/analyze-image")
async def customer_analyze_image(
    request: Request,
    image: Optional[UploadFile] = File(default=None),
    file: Optional[UploadFile] = File(default=None),
    prompt: Optional[str] = Form(default=None),
    preferred_provider: Optional[str] = Form(default=None),
    user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    """Accepts either multipart/form-data (`image` or `file` upload) or JSON (`image_base64`, `image_mime`, `prompt`)."""
    content_type = request.headers.get("content-type", "")
    image_b64: Optional[str] = None
    image_mime = "image/jpeg"
    user_prompt = prompt or "Identify this food, product, parcel, or pickup location."
    provider = preferred_provider
    upload = image or file

    if "application/json" in content_type:
        body = await request.json()
        raw_b64 = body.get("image_base64") or ""
        if not isinstance(raw_b64, str):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid image_base64 payload.",
            )
        if "," in raw_b64 and raw_b64.startswith("data:"):
            header, raw_b64 = raw_b64.split(",", 1)
            if ":" in header and ";" in header:
                image_mime = header.split(":", 1)[1].split(";", 1)[0]
        image_b64 = raw_b64.strip()
        if len(image_b64) > 9 * 1024 * 1024:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Image too large (max 6 MB).",
            )
        if image_b64:
            try:
                decoded_bytes = base64.b64decode(image_b64, validate=True)
            except (binascii.Error, ValueError):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid base64 image payload.",
                )
            if len(decoded_bytes) > 6 * 1024 * 1024:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Image too large (max 6 MB).",
                )
        image_mime = body.get("image_mime") or image_mime
        user_prompt = body.get("prompt") or user_prompt
        provider = body.get("preferred_provider") or provider
    elif upload is not None:
        raw_bytes = await upload.read()
        if len(raw_bytes) > 6 * 1024 * 1024:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Image too large (max 6 MB).",
            )
        image_b64 = base64.b64encode(raw_bytes).decode("ascii")
        image_mime = upload.content_type or "image/jpeg"

    if not image_b64:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please provide an image file (multipart) or image_base64 (JSON).",
        )

    return await analyze_customer_image(
        db=db,
        user=user,
        image_base64=image_b64,
        image_mime=image_mime,
        prompt=user_prompt,
        preferred_provider=provider,
    )


@router.post("/customer/confirm-draft")
def customer_confirm_draft(
    payload: ConfirmDraftRequest,
    user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    if not payload.confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit confirmation (confirmed=true) is required to place the booking.",
        )
    result = confirm_customer_booking(
        db=db,
        user=user,
        service_type=payload.service_type,
        pickup=payload.pickup_address,
        destination=payload.drop_address,
        payment_method=payload.payment_method,
        confirmed=True,
        notes=payload.notes,
    )
    if not result.get("created"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=result.get("error", "Could not confirm booking."),
        )
    return result


# ---------------------------------------------------------------------------
# Worker AI Endpoint
# ---------------------------------------------------------------------------

@router.post("/worker/chat")
async def worker_chat(
    payload: ChatRequest,
    user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    return await handle_worker_chat(
        db=db,
        user=user,
        message=payload.message,
        history=payload.history,
        preferred_language=payload.preferred_language or payload.language,
        preferred_provider=payload.preferred_provider,
    )


# ---------------------------------------------------------------------------
# Route Optimization Endpoint (any authenticated user)
# ---------------------------------------------------------------------------

@router.post("/route/optimize")
def optimize_route(
    payload: RouteOptimizeRequest,
    user: User = Depends(get_current_user),
):
    return optimize_multi_drop_route(
        origin=payload.origin.model_dump(),
        stops=[s.model_dump() for s in payload.stops],
        vehicle_type=payload.vehicle_type,
    )


# ---------------------------------------------------------------------------
# Admin AI Endpoints (strictly admin RBAC)
# ---------------------------------------------------------------------------

@router.post("/admin/chat")
async def admin_chat(
    payload: ChatRequest,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return await handle_admin_chat(
        db=db,
        user=user,
        message=payload.message,
        history=payload.history,
        preferred_provider=payload.preferred_provider,
    )


@router.get("/admin/settings")
def get_admin_ai_settings(
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Returns AI provider configuration status. NEVER exposes raw API keys."""
    return get_provider_status(db)


@router.put("/admin/settings")
def update_admin_ai_settings(
    payload: AISettingsUpdateRequest,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    cfg = get_or_create_ai_settings(db)
    if payload.gemini_enabled is not None:
        cfg.gemini_enabled = payload.gemini_enabled
    if payload.openai_enabled is not None:
        cfg.openai_enabled = payload.openai_enabled
    if payload.default_provider in ("gemini", "openai"):
        cfg.default_provider = payload.default_provider
    if payload.fallback_provider in ("gemini", "openai"):
        cfg.fallback_provider = payload.fallback_provider
    if payload.gemini_model:
        cfg.gemini_model = payload.gemini_model.strip()[:60]
    if payload.openai_model:
        cfg.openai_model = payload.openai_model.strip()[:60]
    if payload.rate_limit_per_min is not None:
        cfg.rate_limit_per_min = payload.rate_limit_per_min
    if payload.supported_languages is not None:
        cfg.supported_languages = [str(l).lower()[:10] for l in payload.supported_languages]
    if payload.allow_sandbox_fallback is not None:
        cfg.allow_sandbox_fallback = payload.allow_sandbox_fallback
    db.commit()
    db.refresh(cfg)
    return get_provider_status(db)


@router.get("/admin/usage")
def get_admin_ai_usage(
    limit: int = 50,
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    total_requests = db.query(func.count(AIUsageLog.id)).scalar() or 0
    total_tokens = db.query(func.coalesce(func.sum(AIUsageLog.total_tokens), 0)).scalar() or 0
    total_cost = float(db.query(func.coalesce(func.sum(AIUsageLog.estimated_cost_usd), 0.0)).scalar() or 0.0)
    error_count = db.query(func.count(AIUsageLog.id)).filter(AIUsageLog.status == "error").scalar() or 0

    provider_rows = (
        db.query(
            AIUsageLog.provider,
            func.count(AIUsageLog.id),
            func.coalesce(func.sum(AIUsageLog.total_tokens), 0),
            func.coalesce(func.sum(AIUsageLog.estimated_cost_usd), 0.0),
        )
        .group_by(AIUsageLog.provider)
        .all()
    )
    by_provider = [
        {
            "provider": p,
            "requests": int(cnt),
            "total_tokens": int(tok),
            "estimated_cost_usd": round(float(cost), 6),
        }
        for p, cnt, tok, cost in provider_rows
    ]

    recent_logs = (
        db.query(AIUsageLog)
        .order_by(AIUsageLog.created_at.desc())
        .limit(min(max(limit, 1), 200))
        .all()
    )
    error_logs = (
        db.query(AIUsageLog)
        .filter(AIUsageLog.status == "error")
        .order_by(AIUsageLog.created_at.desc())
        .limit(20)
        .all()
    )

    return {
        "summary": {
            "total_requests": int(total_requests),
            "total_tokens": int(total_tokens),
            "estimated_cost_usd": round(total_cost, 6),
            "error_count": int(error_count),
        },
        "by_provider": by_provider,
        "recent_logs": [
            {
                "id": log.id,
                "role": log.role,
                "provider": log.provider,
                "model": log.model,
                "endpoint": log.endpoint,
                "language": log.language,
                "intent": log.intent,
                "total_tokens": log.total_tokens,
                "estimated_cost_usd": log.estimated_cost_usd,
                "latency_ms": log.latency_ms,
                "status": log.status,
                "created_at": log.created_at.isoformat() if log.created_at else None,
            }
            for log in recent_logs
        ],
        "error_logs": [
            {
                "id": log.id,
                "provider": log.provider,
                "endpoint": log.endpoint,
                "error_message": log.error_message,
                "created_at": log.created_at.isoformat() if log.created_at else None,
            }
            for log in error_logs
        ],
    }
