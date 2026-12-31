"""Admin Analytics Assistant for Part-Timers.

Strictly enforces admin RBAC and answers operational questions using aggregated
SQLAlchemy queries WITHOUT exposing personal PII.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.db.models import User
from ai.ai_router import route_chat
from ai.intent_recognition import recognize_intent
from ai.language_detection import detect_language, get_template
from ai.tools import get_admin_analytics, get_tools_for_role


def _format_local_admin_reply(query: str, data: Dict[str, Any]) -> str:
    low = query.lower()
    w = data.get("workers", {})
    b = data.get("bookings", {})
    d = data.get("demand", {})
    inc = data.get("incentives", {})
    c = data.get("complaints", {})

    if "online" in low and "worker" in low:
        return (
            f"Currently **{w.get('online_approved', 0)} approved worker(s)** are online "
            f"(out of {w.get('total', 0)} total registered workers; "
            f"{w.get('pending_verifications', 0)} pending verification)."
        )
    if "pending" in low or "verif" in low:
        return (
            f"There are **{w.get('pending_verifications', 0)} worker(s)** pending verification "
            f"and **{w.get('pending_documents', 0)} document(s)** awaiting review."
        )
    if "incentive" in low or "paid" in low:
        return f"Total credited incentives paid: **₹{inc.get('total_incentives_paid_inr', 0)}**."
    if "demand" in low or "area" in low or "hotspot" in low:
        top = d.get("top_areas") or []
        area_lines = ", ".join(f"{x['area']} ({x['bookings']})" for x in top[:4]) or "No bookings yet"
        return f"Highest demand area: **{d.get('highest_demand_area', 'N/A')}**.\nTop areas: {area_lines}."
    if "complaint" in low or "ticket" in low:
        by_cat = c.get("by_category") or {}
        cat_str = ", ".join(f"{k}: {v}" for k, v in by_cat.items()) or "None"
        return (
            f"Complaints summary: **{c.get('open_or_in_progress', 0)} open/in-progress**, "
            f"**{c.get('resolved_or_closed', 0)} resolved/closed**.\nBy category: {cat_str}."
        )
    if "week" in low or "completed" in low or "booking" in low or "revenue" in low:
        return (
            f"Bookings summary:\n"
            f"• Completed today: **{b.get('completed_today', 0)}**\n"
            f"• Completed this week: **{b.get('completed_this_week', 0)}**\n"
            f"• Active now: **{b.get('active_now', 0)}**\n"
            f"• Gross completed revenue: **₹{b.get('gross_completed_revenue_inr', 0)}**"
        )

    return (
        f"Platform Snapshot (No PII):\n"
        f"• Online workers: {w.get('online_approved', 0)} / {w.get('total', 0)} (Pending verification: {w.get('pending_verifications', 0)})\n"
        f"• Bookings: {b.get('active_now', 0)} active | {b.get('completed_today', 0)} today | {b.get('completed_this_week', 0)} this week\n"
        f"• Revenue (completed): ₹{b.get('gross_completed_revenue_inr', 0)} | Incentives paid: ₹{inc.get('total_incentives_paid_inr', 0)}\n"
        f"• Highest demand area: {d.get('highest_demand_area', 'N/A')}\n"
        f"• Open complaints: {c.get('open_or_in_progress', 0)}"
    )


async def handle_admin_chat(
    db: Session,
    user: User,
    message: str,
    history: Optional[List[Dict[str, str]]] = None,
    preferred_provider: Optional[str] = None,
) -> Dict[str, Any]:
    if user.role != "admin":
        return {
            "reply": get_template("en", "permission_denied"),
            "provider": "policy_guard",
            "model": "rbac",
            "used_sandbox": False,
            "error": "admin_role_required",
            "analytics": None,
        }

    lang_res = detect_language(message)
    intent_res = recognize_intent(message, role="admin")
    analytics = get_admin_analytics(db, user=user, metric="overview")

    messages: List[Dict[str, Any]] = []
    if history:
        for h in history[-4:]:
            messages.append({"role": h.get("role", "user"), "content": h.get("content", "")})
    messages.append({
        "role": "user",
        "content": f"{message}\n[Aggregated Admin Data (No PII)]: {analytics}",
    })

    llm_res = await route_chat(
        db=db,
        messages=messages,
        system_prompt=(
            "You are Part-Timers Admin Analytics Assistant. Answer strictly using the provided "
            "aggregated metrics. Be crisp, executive, and accurate. Never reveal or fabricate PII."
        ),
        tools=get_tools_for_role("admin"),
        user_id=user.id,
        role="admin",
        endpoint="admin/chat",
        language=lang_res.language_code,
        intent=intent_res.intent,
        preferred_provider=preferred_provider,
    )

    reply = (
        llm_res.get("text")
        if llm_res.get("ok") and llm_res.get("text")
        else _format_local_admin_reply(message, analytics)
    )
    if llm_res.get("used_sandbox"):
        reply = f"{reply}\n\n_{get_template(lang_res.template_key, 'sandbox_note')}_"

    return {
        "reply": reply,
        "provider": llm_res.get("provider", "sandbox"),
        "model": llm_res.get("model", "local-intelligent-sandbox"),
        "used_sandbox": bool(llm_res.get("used_sandbox", True)),
        "language": lang_res.to_dict(),
        "intent": intent_res.to_dict(),
        "analytics": analytics,
        "tool_calls": [{"tool": "get_admin_analytics", "metric": "overview"}],
        "suggestions": [
            "How many workers are online today?",
            "Which area has highest demand?",
            "Pending worker verification requests",
        ],
    }
