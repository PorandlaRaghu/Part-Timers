"""Central dual-provider AI router for WorkOn AI.

Responsibilities:
- Selects Gemini or OpenAI based on `ai_settings` DB row or `AI_DEFAULT_PROVIDER` env var
- Automatic fallback to secondary provider on failure
- Clearly labeled local intelligent sandbox fallback when no live LLM key is configured
- Per-user rate limiting (sliding 60s window)
- Token/cost estimation & persistence in `ai_usage_logs`
- Safe redaction of API keys / secrets in logs and responses
"""

from __future__ import annotations

import os
import re
import time
import logging
from collections import defaultdict, deque
from typing import Any, Deque, Dict, List, Optional

from sqlalchemy.orm import Session

from app.db.models import AISetting, AIUsageLog
from ai import gemini_service, openai_service

logger = logging.getLogger("workon_ai.router")

# Sliding window timestamps per user_id (or "anon")
_RATE_BUCKETS: Dict[str, Deque[float]] = defaultdict(deque)

_SECRET_PATTERN = re.compile(r"(AIza[0-9A-Za-z_\-]{20,}|sk-[0-9A-Za-z_\-]{20,}|Bearer\s+[0-9A-Za-z._\-]{20,})")


def redact_secrets(text: Optional[str]) -> Optional[str]:
    if not text:
        return text
    return _SECRET_PATTERN.sub("[REDACTED]", str(text))


def get_or_create_ai_settings(db: Session) -> AISetting:
    row = db.query(AISetting).filter(AISetting.key == "global").first()
    if row:
        return row
    row = AISetting(
        key="global",
        gemini_enabled=True,
        openai_enabled=True,
        default_provider=os.getenv("AI_DEFAULT_PROVIDER", "gemini").strip().lower() or "gemini",
        fallback_provider=os.getenv("AI_FALLBACK_PROVIDER", "openai").strip().lower() or "openai",
        gemini_model=gemini_service.get_model_name(),
        openai_model=openai_service.get_model_name(),
        rate_limit_per_min=30,
        supported_languages=["en", "te", "hi"],
        allow_sandbox_fallback=True,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def check_rate_limit(user_key: str, limit_per_min: int) -> bool:
    """Return True if request is allowed, False if rate limit exceeded."""
    if limit_per_min <= 0:
        return True
    now = time.time()
    bucket = _RATE_BUCKETS[user_key]
    while bucket and (now - bucket[0]) > 60.0:
        bucket.popleft()
    if len(bucket) >= limit_per_min:
        return False
    bucket.append(now)
    return True


def _log_usage(
    db: Session,
    user_id: Optional[int],
    role: str,
    provider: str,
    model: str,
    endpoint: str,
    language: str,
    intent: Optional[str],
    prompt_tokens: int,
    completion_tokens: int,
    total_tokens: int,
    estimated_cost_usd: float,
    latency_ms: int,
    status: str,
    error_message: Optional[str] = None,
) -> None:
    try:
        log = AIUsageLog(
            user_id=user_id,
            role=role,
            provider=provider,
            model=model,
            endpoint=endpoint,
            language=language,
            intent=intent,
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
            total_tokens=total_tokens,
            estimated_cost_usd=estimated_cost_usd,
            latency_ms=latency_ms,
            status=status,
            error_message=redact_secrets(error_message)[:500] if error_message else None,
        )
        db.add(log)
        db.commit()
    except Exception as exc:
        db.rollback()
        logger.warning("Failed to record AI usage log: %s", type(exc).__name__)


def _select_provider_order(ai_cfg: AISetting, preferred: Optional[str] = None) -> List[str]:
    order: List[str] = []
    primary = (preferred or ai_cfg.default_provider or os.getenv("AI_DEFAULT_PROVIDER", "gemini")).lower()
    fallback = (ai_cfg.fallback_provider or os.getenv("AI_FALLBACK_PROVIDER", "openai")).lower()

    candidates = [primary, fallback, "gemini", "openai"]
    for p in candidates:
        if p in order:
            continue
        if p == "gemini" and ai_cfg.gemini_enabled and gemini_service.is_configured():
            order.append("gemini")
        elif p == "openai" and ai_cfg.openai_enabled and openai_service.is_configured():
            order.append("openai")
    return order


def get_provider_status(db: Session) -> Dict[str, Any]:
    """Return non-secret status of configured providers for admin panel / health checks."""
    cfg = get_or_create_ai_settings(db)
    return {
        "default_provider": cfg.default_provider,
        "fallback_provider": cfg.fallback_provider,
        "allow_sandbox_fallback": cfg.allow_sandbox_fallback,
        "rate_limit_per_min": cfg.rate_limit_per_min,
        "supported_languages": cfg.supported_languages,
        "gemini": {
            "enabled": cfg.gemini_enabled,
            "has_key": gemini_service.is_configured(),
            "model": cfg.gemini_model,
        },
        "openai": {
            "enabled": cfg.openai_enabled,
            "has_key": openai_service.is_configured(),
            "model": cfg.openai_model,
        },
    }


async def route_chat(
    db: Session,
    messages: List[Dict[str, Any]],
    system_prompt: Optional[str] = None,
    tools: Optional[List[Dict[str, Any]]] = None,
    image_base64: Optional[str] = None,
    image_mime: Optional[str] = None,
    user_id: Optional[int] = None,
    role: str = "customer",
    endpoint: str = "chat",
    language: str = "en",
    intent: Optional[str] = None,
    preferred_provider: Optional[str] = None,
    temperature: float = 0.3,
    max_tokens: int = 800,
) -> Dict[str, Any]:
    """Route a request through configured LLM providers with fallback & usage logging.

    If no live provider key is configured (or all enabled providers fail and sandbox fallback
    is allowed), returns `{"ok": False, "provider": "sandbox", "used_sandbox": True, ...}`
    so the calling role assistant renders its local intelligent DB-backed response.
    """
    cfg = get_or_create_ai_settings(db)
    rate_key = f"{role}:{user_id or 'anon'}"
    if not check_rate_limit(rate_key, cfg.rate_limit_per_min):
        _log_usage(
            db, user_id, role, "rate_limit", "none", endpoint, language, intent,
            0, 0, 0, 0.0, 0, "error", "Rate limit exceeded"
        )
        return {
            "ok": False,
            "provider": "none",
            "model": "none",
            "used_sandbox": False,
            "rate_limited": True,
            "text": "",
            "tool_calls": [],
            "error": f"Rate limit exceeded ({cfg.rate_limit_per_min} requests/min).",
        }

    provider_order = _select_provider_order(cfg, preferred=preferred_provider)
    errors: List[str] = []

    for idx, provider in enumerate(provider_order):
        if provider == "gemini":
            res = await gemini_service.chat_completion(
                messages=messages,
                system_prompt=system_prompt,
                tools=tools,
                image_base64=image_base64,
                image_mime=image_mime,
                model=cfg.gemini_model,
                temperature=temperature,
                max_tokens=max_tokens,
            )
        else:
            res = await openai_service.chat_completion(
                messages=messages,
                system_prompt=system_prompt,
                tools=tools,
                image_base64=image_base64,
                image_mime=image_mime,
                model=cfg.openai_model,
                temperature=temperature,
                max_tokens=max_tokens,
            )

        if res.get("ok"):
            status = "fallback" if idx > 0 else "ok"
            _log_usage(
                db, user_id, role, res["provider"], res["model"], endpoint, language, intent,
                res["prompt_tokens"], res["completion_tokens"], res["total_tokens"],
                res["estimated_cost_usd"], res["latency_ms"], status,
                ("; ".join(errors) if errors else None),
            )
            res["used_sandbox"] = False
            res["fallback_used"] = idx > 0
            return res

        err = redact_secrets(res.get("error") or "Provider failure") or "Provider failure"
        errors.append(f"{provider}: {err}")
        _log_usage(
            db, user_id, role, provider, res.get("model", provider), endpoint, language, intent,
            0, 0, 0, 0.0, int(res.get("latency_ms", 0)), "error", err,
        )

    # Fallback to local intelligent sandbox
    if cfg.allow_sandbox_fallback:
        _log_usage(
            db, user_id, role, "sandbox", "local-intelligent-sandbox", endpoint, language, intent,
            0, 0, 0, 0.0, 1, "fallback" if errors else "ok",
            ("; ".join(errors) if errors else "No live API key configured"),
        )
        return {
            "ok": False,
            "provider": "sandbox",
            "model": "local-intelligent-sandbox",
            "used_sandbox": True,
            "fallback_used": bool(errors),
            "text": "",
            "tool_calls": [],
            "error": "; ".join(errors) if errors else None,
        }

    return {
        "ok": False,
        "provider": "none",
        "model": "none",
        "used_sandbox": False,
        "text": "",
        "tool_calls": [],
        "error": "; ".join(errors) or "No AI providers enabled or configured.",
    }
