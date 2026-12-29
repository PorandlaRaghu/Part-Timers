"""Official Google Gemini API integration via REST (httpx).

Features:
- Configurable model via GEMINI_MODEL (default: gemini-2.0-flash)
- Function-calling / tool declarations
- Multimodal image understanding (base64 + mime type)
- Timeout, retry-safe error handling, and token usage reporting
- Never logs or leaks API keys
"""

from __future__ import annotations

import os
import time
import logging
from typing import Any, Dict, List, Optional

import httpx

logger = logging.getLogger("workon_ai.gemini")

DEFAULT_GEMINI_MODEL = "gemini-2.0-flash"
GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"

# Estimated pricing per 1M tokens (USD) for cost telemetry
_GEMINI_PRICING_PER_1M = {
    "gemini-2.0-flash": {"input": 0.10, "output": 0.40},
    "gemini-1.5-flash": {"input": 0.075, "output": 0.30},
    "gemini-1.5-pro": {"input": 1.25, "output": 5.00},
}


def get_api_key() -> Optional[str]:
    key = os.getenv("GEMINI_API_KEY", "").strip()
    return key if key else None


def get_model_name(override: Optional[str] = None) -> str:
    if override and override.strip():
        return override.strip()
    return os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL


def is_configured() -> bool:
    return bool(get_api_key())


def estimate_cost_usd(model: str, prompt_tokens: int, completion_tokens: int) -> float:
    rates = _GEMINI_PRICING_PER_1M.get(model, _GEMINI_PRICING_PER_1M[DEFAULT_GEMINI_MODEL])
    cost = (prompt_tokens / 1_000_000) * rates["input"] + (completion_tokens / 1_000_000) * rates["output"]
    return round(cost, 6)


def _convert_tools_to_gemini(tools: Optional[List[Dict[str, Any]]]) -> Optional[List[Dict[str, Any]]]:
    """Convert normalized JSON-schema tool definitions to Gemini functionDeclarations."""
    if not tools:
        return None
    declarations = []
    for t in tools:
        fn = t.get("function", t)
        declarations.append({
            "name": fn["name"],
            "description": fn.get("description", ""),
            "parameters": fn.get("parameters", {"type": "OBJECT", "properties": {}}),
        })
    return [{"functionDeclarations": declarations}]


def _build_contents(
    messages: List[Dict[str, Any]],
    image_base64: Optional[str] = None,
    image_mime: Optional[str] = None,
) -> List[Dict[str, Any]]:
    contents: List[Dict[str, Any]] = []
    for idx, msg in enumerate(messages):
        role = msg.get("role", "user")
        gemini_role = "model" if role == "assistant" else "user"
        parts: List[Dict[str, Any]] = []

        if msg.get("content"):
            parts.append({"text": str(msg["content"])})

        # Attach inline image to the last user message if provided
        if image_base64 and idx == len(messages) - 1 and role == "user":
            parts.append({
                "inline_data": {
                    "mime_type": image_mime or "image/jpeg",
                    "data": image_base64,
                }
            })

        if parts:
            contents.append({"role": gemini_role, "parts": parts})
    return contents


async def chat_completion(
    messages: List[Dict[str, Any]],
    system_prompt: Optional[str] = None,
    tools: Optional[List[Dict[str, Any]]] = None,
    image_base64: Optional[str] = None,
    image_mime: Optional[str] = None,
    model: Optional[str] = None,
    temperature: float = 0.3,
    max_tokens: int = 1024,
    timeout_seconds: float = 20.0,
) -> Dict[str, Any]:
    """Send a chat/vision/tool-calling request to Google Gemini API.

    Returns a normalized dict:
    {
        "ok": bool,
        "provider": "gemini",
        "model": str,
        "text": str,
        "tool_calls": [{"name": str, "args": dict}],
        "prompt_tokens": int,
        "completion_tokens": int,
        "total_tokens": int,
        "estimated_cost_usd": float,
        "latency_ms": int,
        "error": Optional[str],
    }
    """
    api_key = get_api_key()
    model_name = get_model_name(model)
    started = time.perf_counter()

    if not api_key:
        return {
            "ok": False,
            "provider": "gemini",
            "model": model_name,
            "text": "",
            "tool_calls": [],
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "total_tokens": 0,
            "estimated_cost_usd": 0.0,
            "latency_ms": 0,
            "error": "GEMINI_API_KEY is not configured",
        }

    url = f"{GEMINI_BASE_URL}/{model_name}:generateContent"
    payload: Dict[str, Any] = {
        "contents": _build_contents(messages, image_base64=image_base64, image_mime=image_mime),
        "generationConfig": {
            "temperature": temperature,
            "maxOutputTokens": max_tokens,
        },
    }
    if system_prompt:
        payload["systemInstruction"] = {"parts": [{"text": system_prompt}]}
    gemini_tools = _convert_tools_to_gemini(tools)
    if gemini_tools:
        payload["tools"] = gemini_tools

    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": api_key,
    }

    try:
        async with httpx.AsyncClient(timeout=timeout_seconds) as client:
            resp = await client.post(url, headers=headers, json=payload)
        latency_ms = int((time.perf_counter() - started) * 1000)

        if resp.status_code != 200:
            err_msg = f"Gemini HTTP {resp.status_code}"
            try:
                err_body = resp.json().get("error", {})
                if err_body.get("message"):
                    err_msg = f"{err_msg}: {str(err_body['message'])[:200]}"
            except Exception:
                pass
            logger.warning("Gemini request failed: %s", err_msg)
            return {
                "ok": False,
                "provider": "gemini",
                "model": model_name,
                "text": "",
                "tool_calls": [],
                "prompt_tokens": 0,
                "completion_tokens": 0,
                "total_tokens": 0,
                "estimated_cost_usd": 0.0,
                "latency_ms": latency_ms,
                "error": err_msg,
            }

        data = resp.json()
        candidates = data.get("candidates") or []
        text_parts: List[str] = []
        tool_calls: List[Dict[str, Any]] = []

        if candidates:
            content = candidates[0].get("content") or {}
            for part in content.get("parts") or []:
                if "text" in part and part["text"]:
                    text_parts.append(part["text"])
                if "functionCall" in part:
                    fc = part["functionCall"]
                    tool_calls.append({
                        "name": fc.get("name", ""),
                        "args": fc.get("args") or {},
                    })

        usage = data.get("usageMetadata") or {}
        prompt_tokens = int(usage.get("promptTokenCount") or 0)
        completion_tokens = int(usage.get("candidatesTokenCount") or 0)
        total_tokens = int(usage.get("totalTokenCount") or (prompt_tokens + completion_tokens))

        return {
            "ok": True,
            "provider": "gemini",
            "model": model_name,
            "text": "\n".join(text_parts).strip(),
            "tool_calls": tool_calls,
            "prompt_tokens": prompt_tokens,
            "completion_tokens": completion_tokens,
            "total_tokens": total_tokens,
            "estimated_cost_usd": estimate_cost_usd(model_name, prompt_tokens, completion_tokens),
            "latency_ms": latency_ms,
            "error": None,
        }
    except httpx.TimeoutException:
        latency_ms = int((time.perf_counter() - started) * 1000)
        return {
            "ok": False,
            "provider": "gemini",
            "model": model_name,
            "text": "",
            "tool_calls": [],
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "total_tokens": 0,
            "estimated_cost_usd": 0.0,
            "latency_ms": latency_ms,
            "error": "Gemini request timed out",
        }
    except Exception as exc:
        latency_ms = int((time.perf_counter() - started) * 1000)
        logger.warning("Gemini unexpected error: %s", type(exc).__name__)
        return {
            "ok": False,
            "provider": "gemini",
            "model": model_name,
            "text": "",
            "tool_calls": [],
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "total_tokens": 0,
            "estimated_cost_usd": 0.0,
            "latency_ms": latency_ms,
            "error": f"Gemini error: {type(exc).__name__}",
        }
