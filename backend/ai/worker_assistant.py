"""Partner Assistant for Part-Timers.

Answers partner questions about:
- Nearby orders / delivery jobs matching their categories
- Earnings (today, weekly, total, wallet)
- Incentives ("how many more orders for ₹200 bonus", weekend multipliers)
- Route optimization & demand areas
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.db.models import User
from ai.ai_router import route_chat
from ai.intent_recognition import recognize_intent
from ai.language_detection import detect_language, get_template
from ai.tools import (
    get_nearby_delivery_jobs,
    get_tools_for_role,
    get_worker_earnings,
    get_worker_incentives,
    recommend_delivery_route,
)


def _system_prompt(lang_name: str, is_romanized: bool) -> str:
    style = f"Romanized {lang_name}" if is_romanized else lang_name
    return (
        f"You are Part-Timers Partner Assistant for delivery and ride workers in Hyderabad. "
        f"Reply concisely and encouragingly in {style}. Only use the real DB tool data provided; "
        f"never invent earnings, orders, or incentive amounts."
    )


def _build_local_worker_reply(intent: str, tpl: str, tool_results: List[Dict[str, Any]]) -> str:
    for tr in tool_results:
        if tr.get("tool") == "get_worker_incentives":
            if tr.get("error"):
                return tr["error"]
            completed = tr.get("completed_today", 0)
            nxt = tr.get("next_slab")
            mult = tr.get("active_weekend_multiplier", 1.0)
            if nxt:
                msg = (
                    f"You have completed **{completed} order(s)** today. Complete **{nxt['orders_remaining']} more** "
                    f"to unlock the **₹{int(nxt['bonus_amount'])} bonus** ({nxt['title']})!"
                )
            else:
                msg = f"Awesome work! You have completed **{completed} orders** today and unlocked the top daily slab!"
            if mult > 1.0:
                msg += f"\nToday's weekend multiplier is active: **{mult}x earnings**."
            return msg

        if tr.get("tool") == "get_worker_earnings":
            if tr.get("error"):
                return tr["error"]
            return (
                f"Here is your earnings summary:\n"
                f"• Today: ₹{tr['today_earnings']} ({tr['completed_today']} orders)\n"
                f"• Last 7 days: ₹{tr['weekly_earnings']}\n"
                f"• Total lifetime: ₹{tr['total_earnings']}\n"
                f"• Wallet balance: ₹{tr['wallet_balance']}"
            )

        if tr.get("tool") == "get_nearby_delivery_jobs":
            if tr.get("error"):
                return tr["error"]
            jobs = tr.get("jobs") or []
            if not jobs:
                return "No open orders matching your categories right now. Stay online — high-demand areas include Madhapur, Gachibowli, and Hitech City."
            lines = [
                f"• #{j['booking_code']} ({j['service_type'].title()}) — {j['pickup_address']} → {j['drop_address']} "
                f"({j['pickup_distance_km']} km away, est. payout ₹{j['estimated_payout']})"
                for j in jobs[:4]
            ]
            return "Top nearby orders for you:\n" + "\n".join(lines)

        if tr.get("tool") == "recommend_delivery_route":
            return (
                f"Optimized route ({tr['total_distance_km']} km, ~{tr['total_eta_min']} min) — "
                f"traffic: {tr['traffic_level']}."
            )

    return get_template(tpl, "worker_greeting")


async def handle_worker_chat(
    db: Session,
    user: User,
    message: str,
    history: Optional[List[Dict[str, str]]] = None,
    preferred_language: Optional[str] = None,
    preferred_provider: Optional[str] = None,
) -> Dict[str, Any]:
    lang_res = detect_language(message, preferred_language=preferred_language or user.preferred_language)
    intent_res = recognize_intent(message, role="worker")
    tool_results: List[Dict[str, Any]] = []

    if intent_res.intent == "worker_incentives":
        tool_results.append(get_worker_incentives(db, user))
    elif intent_res.intent == "worker_earnings":
        tool_results.append(get_worker_earnings(db, user))
    elif intent_res.intent == "worker_jobs":
        tool_results.append(get_nearby_delivery_jobs(db, user, limit=5))
    elif intent_res.intent == "route_advice":
        origin = intent_res.pickup or "Madhapur"
        stops = [intent_res.destination] if intent_res.destination else ["Hitech City", "Gachibowli"]
        tool_results.append(recommend_delivery_route(origin=origin, stops=stops, vehicle_type="bike"))
    else:
        # Helpful default snapshot for workers
        tool_results.append(get_worker_earnings(db, user))
        tool_results.append(get_worker_incentives(db, user))

    messages: List[Dict[str, Any]] = []
    if history:
        for h in history[-6:]:
            messages.append({"role": h.get("role", "user"), "content": h.get("content", "")})
    messages.append({"role": "user", "content": f"{message}\n[Tool Data]: {tool_results}"})

    llm_res = await route_chat(
        db=db,
        messages=messages,
        system_prompt=_system_prompt(lang_res.language_name, lang_res.is_romanized),
        tools=get_tools_for_role("worker"),
        user_id=user.id,
        role="worker",
        endpoint="worker/chat",
        language=lang_res.language_code,
        intent=intent_res.intent,
        preferred_provider=preferred_provider,
    )

    reply = (
        llm_res.get("text")
        if llm_res.get("ok") and llm_res.get("text")
        else _build_local_worker_reply(intent_res.intent, lang_res.template_key, tool_results)
    )
    if llm_res.get("used_sandbox"):
        reply = f"{reply}\n\n_{get_template(lang_res.template_key, 'sandbox_note')}_"

    tool_calls = [
        {"tool": tr["tool"], **{k: v for k, v in tr.items() if k != "tool"}}
        for tr in tool_results
        if isinstance(tr, dict) and tr.get("tool")
    ]

    return {
        "reply": reply,
        "provider": llm_res.get("provider", "sandbox"),
        "model": llm_res.get("model", "local-intelligent-sandbox"),
        "used_sandbox": bool(llm_res.get("used_sandbox", True)),
        "language": lang_res.to_dict(),
        "intent": intent_res.to_dict(),
        "tool_results": tool_results,
        "tool_calls": tool_calls,
        "suggestions": [
            "Which nearby order should I accept?",
            "How many more orders for my ₹200 bonus?",
            "Show my earnings today",
        ],
    }
