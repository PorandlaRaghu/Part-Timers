"""Official OpenAI Chat Completions API integration via REST (httpx).

Features:
- Configurable model via OPENAI_MODEL (default: gpt-4o-mini)
- Tool / function-calling support
- Vision / image understanding (base64 data URL)
- Timeout, safe error handling, and token usage reporting
- Never logs or leaks API keys
"""

from __future__ import annotations

import json
import os
import time
import logging
from typing import Any, Dict, List, Optional

import httpx

logger = logging.getLogger("workon_ai.openai")

DEFAULT_OPENAI_MODEL = "gpt-4o-mini"
OPENAI_CHAT_URL = "https://api.openai.com/v1/chat/completions"

# Estimated pricing per 1M tokens (USD) for cost telemetry
_OPENAI_PRICING_PER_1M = {
    "gpt-4o-mini": {"input": 0.15, "output": 0.60},
    "gpt-4o": {"input": 2.50, "output": 10.00},
    "gpt-4.1-mini": {"input": 0.40, "output": 1.60},
}


def get_api_key() -> Optional[str]:
    key = os.getenv("OPENAI_API_KEY", "").strip()
    return key if key else None


def get_model_name(override: Optional[str] = None) -> str:
    if override and override.strip():
        return override.strip()
    return os.getenv("OPENAI_MODEL", DEFAULT_OPENAI_MODEL).strip() or DEFAULT_OPENAI_MODEL


def is_configured() -> bool:
    return bool(get_api_key())


def estimate_cost_usd(model: str, prompt_tokens: int, completion_tokens: int) -> float:
    rates = _OPENAI_PRICING_PER_1M.get(model, _OPENAI_PRICING_PER_1M[DEFAULT_OPENAI_MODEL])
    cost = (prompt_tokens / 1_000_000) * rates["input"] + (completion_tokens / 1_000_000) * rates["output"]
    return round(cost, 6)


def _convert_tools_to_openai(tools: Optional[List[Dict[str, Any]]]) -> Optional[List[Dict[str, Any]]]:
    if not tools:
        return None
    converted = []
    for t in tools:
        if t.get("type") == "function" and "function" in t:
            converted.append(t)
        else:
            converted.append({"type": "function", "function": t})
    return converted


def _build_messages(
    messages: List[Dict[str, Any]],
    system_prompt: Optional[str] = None,
    image_base64: Optional[str] = None,
    image_mime: Optional[str] = None,
) -> List[Dict[str, Any]]:
    out: List[Dict[str, Any]] = []
    if system_prompt:
        out.append({"role": "system", "content": system_prompt})

    for idx, msg in enumerate(messages):
        role = msg.get("role", "user")
        content = str(msg.get("content", ""))
        if image_base64 and idx == len(messages) - 1 and role == "user":
            mime = image_mime or "image/jpeg"
            out.append({
                "role": "user",
                "content": [
                    {"type": "text", "text": content},
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:{mime};base64,{image_base64}"},
                    },
                ],
            })
        else:
            out.append({"role": role, "content": content})
    return out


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
    """Send a chat/vision/tool-calling request to OpenAI Chat Completions API.

    Returns the same normalized dict shape as gemini_service.chat_completion.
    """
    api_key = get_api_key()
    model_name = get_model_name(model)
    started = time.perf_counter()

    if not api_key:
        return {
            "ok": False,
            "provider": "openai",
            "model": model_name,
            "text": "",
            "tool_calls": [],
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "total_tokens": 0,
            "estimated_cost_usd": 0.0,
            "latency_ms": 0,
            "error": "OPENAI_API_KEY is not configured",
        }

    payload: Dict[str, Any] = {
        "model": model_name,
        "messages": _build_messages(
            messages,
            system_prompt=system_prompt,
            image_base64=image_base64,
            image_mime=image_mime,
        ),
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    openai_tools = _convert_tools_to_openai(tools)
    if openai_tools:
        payload["tools"] = openai_tools
        payload["tool_choice"] = "auto"

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}",
    }

    try:
        async with httpx.AsyncClient(timeout=timeout_seconds) as client:
            resp = await client.post(OPENAI_CHAT_URL, headers=headers, json=payload)
        latency_ms = int((time.perf_counter() - started) * 1000)

        if resp.status_code != 200:
            err_msg = f"OpenAI HTTP {resp.status_code}"
            try:
                err_body = resp.json().get("error", {})
                if err_body.get("message"):
                    err_msg = f"{err_msg}: {str(err_body['message'])[:200]}"
            except Exception:
                pass
            logger.warning("OpenAI request failed: %s", err_msg)
            return {
                "ok": False,
                "provider": "openai",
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
        choices = data.get("choices") or []
        text = ""
        tool_calls: List[Dict[str, Any]] = []

        if choices:
            message = choices[0].get("message") or {}
            text = (message.get("content") or "").strip()
            for tc in message.get("tool_calls") or []:
                fn = tc.get("function") or {}
                raw_args = fn.get("arguments") or "{}"
                try:
                    parsed_args = json.loads(raw_args) if isinstance(raw_args, str) else raw_args
                except Exception:
                    parsed_args = {}
                tool_calls.append({
                    "name": fn.get("name", ""),
                    "args": parsed_args if isinstance(parsed_args, dict) else {},
                })

        usage = data.get("usage") or {}
        prompt_tokens = int(usage.get("prompt_tokens") or 0)
        completion_tokens = int(usage.get("completion_tokens") or 0)
        total_tokens = int(usage.get("total_tokens") or (prompt_tokens + completion_tokens))

        return {
            "ok": True,
            "provider": "openai",
            "model": model_name,
            "text": text,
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
            "provider": "openai",
            "model": model_name,
            "text": "",
            "tool_calls": [],
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "total_tokens": 0,
            "estimated_cost_usd": 0.0,
            "latency_ms": latency_ms,
            "error": "OpenAI request timed out",
        }
    except Exception as exc:
        latency_ms = int((time.perf_counter() - started) * 1000)
        logger.warning("OpenAI unexpected error: %s", type(exc).__name__)
        return {
            "ok": False,
            "provider": "openai",
            "model": model_name,
            "text": "",
            "tool_calls": [],
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "total_tokens": 0,
            "estimated_cost_usd": 0.0,
            "latency_ms": latency_ms,
            "error": f"OpenAI error: {type(exc).__name__}",
        }
