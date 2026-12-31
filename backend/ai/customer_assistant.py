"""Customer Assistant for Part-Timers.

Handles:
- Natural language queries in English, Telugu (script/Tenglish), Hindi (script/Hinglish)
- Voice transcript inputs
- Image understanding (food / product / parcel / pickup photo)
- Real DB-backed restaurant/product search, fare estimation, booking tracking
- Prepares booking drafts with explicit confirmation guardrails (`requires_confirmation: True`)
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.db.models import User
from ai.ai_router import route_chat
from ai.intent_recognition import recognize_intent
from ai.language_detection import detect_language, get_template
from ai.recommendation_engine import recommend_products
from ai.route_assistant import HYDERABAD_COORDS, haversine_km
from ai.tools import (
    calculate_booking_fare,
    create_booking_draft,
    execute_tool,
    get_booking_status,
    get_tools_for_role,
    search_nearby_restaurants,
    search_nearby_workers,
)


def _system_prompt(lang_name: str, is_romanized: bool) -> str:
    style = f"Romanized {lang_name}" if is_romanized else lang_name
    return (
        f"You are Part-Timers Assistant, a helpful multi-service booking assistant for Hyderabad (rides: bike/auto/car, "
        f"food delivery, quick essentials, groceries, parcel delivery). Reply concisely in {style}. "
        f"NEVER claim a booking is placed without explicit user confirmation; always prepare a draft first. "
        f"Be polite, clear, and practical."
    )


def _resolve_default_pickup(user_lat: Optional[float], user_lng: Optional[float]) -> str:
    if user_lat is not None and user_lng is not None:
        best_name: Optional[str] = None
        best_dist = float("inf")
        for name, (lat, lng) in HYDERABAD_COORDS.items():
            if name in ("hitec city", "airport", "railway station"):
                continue
            dist = haversine_km(user_lat, user_lng, lat, lng)
            if dist < best_dist:
                best_dist = dist
                best_name = name
        if best_name and best_dist <= 30.0:
            return best_name.title()
    return "Current Location"


def _customer_suggestions(lang_code: str, intent: str) -> List[str]:
    if lang_code == "te":
        return [
            "Hitech City nunchi Banjara Hills ki bike book cheyyi",
            "Naaku biryani kavali, nearby restaurants chupinchu",
            "Fresh groceries 15 mins lo kavali",
        ]
    if lang_code == "hi":
        return [
            "Mujhe Banjara Hills ke liye auto chahiye",
            "Madhapur ke paas biryani restaurants dikhao",
            "Quick parcel delivery book karo",
        ]
    if intent in ("book_ride", "parcel_delivery"):
        return [
            "Find biryani restaurants nearby",
            "Compare bike and auto fare to Airport",
            "Order quick groceries",
        ]
    return [
        "Book a bike to Hyderabad railway station",
        "Affordable veg food under 30 min",
        "Order milk and fresh fruits",
    ]


def _build_local_reply(
    intent_res,
    lang_res,
    tool_results: List[Dict[str, Any]],
) -> str:
    tpl = lang_res.template_key
    intent = intent_res.intent

    # Food search reply
    for tr in tool_results:
        if tr.get("tool") == "search_nearby_restaurants":
            rests = tr.get("restaurants") or []
            if not rests:
                return get_template(tpl, "no_results")
            lines = []
            for r in rests[:4]:
                veg_tag = " [Veg]" if r.get("is_pure_veg") else ""
                lines.append(
                    f"• {r['name']}{veg_tag} ({r['area']}) — ⭐ {r['rating']}, "
                    f"{r['delivery_time_min']} min, ₹{int(r['avg_price_for_two'])} for two"
                )
            header = {
                "te-Latn": "Mee daggara best restaurants ivi:",
                "te": "మీ సమీపంలోని ఉత్తమ రెస్టారెంట్లు:",
                "hi-Latn": "Aapke paas best restaurants yeh hain:",
                "hi": "आपके पास बेहतरीन रेस्टोरेंट:",
            }.get(tpl, "Here are top matching restaurants near you:")
            return header + "\n" + "\n".join(lines)

        if tr.get("tool") == "create_booking_draft":
            d = tr["draft"]
            header = get_template(tpl, "confirm_required")
            return (
                f"{header}\n"
                f"• Service: {d['service_name']}\n"
                f"• Route: {d['pickup_address']} → {d['drop_address']}\n"
                f"• Distance: {d['distance_km']} km (~{d['estimated_duration_min']} min)\n"
                f"• Estimated Fare: ₹{d['total_fare']} ({d['payment_method'].upper()})"
            )

        if tr.get("tool") == "calculate_booking_fare":
            return get_template(
                tpl,
                "fare_summary",
                service=tr.get("service_name", intent_res.service_type or "ride"),
                distance=tr.get("distance_km", 0),
                eta=tr.get("eta_min", 0),
                fare=tr.get("total_fare", 0),
            )

        if tr.get("tool") == "get_booking_status":
            if not tr.get("found"):
                return get_template(tpl, "no_results")
            return (
                f"Booking #{tr['booking_code']} ({tr['service_type'].title()}) is currently "
                f"**{tr['status'].replace('_', ' ').title()}**.\n"
                f"Route: {tr['pickup_address']} → {tr['drop_address']} | Fare: ₹{tr['total_fare']}"
            )

    if intent_res.missing_fields:
        return get_template(tpl, "missing_info", fields=", ".join(intent_res.missing_fields))

    if intent in ("grocery_order", "quick_delivery"):
        return {
            "te-Latn": "Fresh groceries & quick essentials available unnayi! Items list share cheyandi.",
            "hi-Latn": "Fresh groceries aur quick essentials available hain! Items batayein.",
        }.get(tpl, "I found quick essentials and groceries available for fast delivery. See the suggested items below.")

    return get_template(tpl, "greeting")


async def handle_customer_chat(
    db: Session,
    user: User,
    message: str,
    history: Optional[List[Dict[str, str]]] = None,
    preferred_language: Optional[str] = None,
    preferred_provider: Optional[str] = None,
    user_lat: Optional[float] = None,
    user_lng: Optional[float] = None,
) -> Dict[str, Any]:
    lang_res = detect_language(message, preferred_language=preferred_language or user.preferred_language)
    intent_res = recognize_intent(message, role="customer")

    tool_results: List[Dict[str, Any]] = []
    booking_draft: Optional[Dict[str, Any]] = None
    suggested_products: List[Dict[str, Any]] = []

    # 1. Execute deterministic authorized backend tools based on structured intent
    if intent_res.intent == "food_search":
        res = search_nearby_restaurants(
            db,
            query=intent_res.query,
            cuisine=intent_res.cuisine,
            budget=intent_res.budget,
            veg_only=intent_res.veg_only,
            max_delivery_min=intent_res.max_delivery_min,
            user_lat=user_lat,
            user_lng=user_lng,
            limit=5,
        )
        tool_results.append(res)
    elif intent_res.intent in ("grocery_order", "quick_delivery"):
        store_type = "grocery" if intent_res.intent == "grocery_order" else "quick"
        suggested_products = recommend_products(
            db,
            store_type=store_type,
            query=intent_res.query,
            budget=intent_res.budget,
            veg_only=intent_res.veg_only,
            limit=6,
        )
        tool_results.append({
            "tool": "recommend_products",
            "store_type": store_type,
            "count": len(suggested_products),
            "products": suggested_products,
        })
    elif intent_res.intent in ("book_ride", "parcel_delivery"):
        svc = intent_res.service_type or ("parcel" if intent_res.intent == "parcel_delivery" else "bike")
        resolved_pickup = intent_res.pickup
        if not resolved_pickup and intent_res.destination:
            resolved_pickup = _resolve_default_pickup(user_lat, user_lng)
            intent_res.pickup = resolved_pickup
            if "pickup" in intent_res.missing_fields:
                intent_res.missing_fields = [f for f in intent_res.missing_fields if f != "pickup"]
        nearby = search_nearby_workers(db, service_type=svc, area=resolved_pickup or intent_res.destination)
        tool_results.append(nearby)
        if resolved_pickup and intent_res.destination:
            draft_res = create_booking_draft(
                db,
                service_type=svc,
                pickup=resolved_pickup,
                destination=intent_res.destination,
            )
            tool_results.append(draft_res)
            booking_draft = draft_res["draft"]
    elif intent_res.intent == "fare_estimate":
        if intent_res.pickup and intent_res.destination:
            fare_res = calculate_booking_fare(
                db,
                service_type=intent_res.service_type or "bike",
                pickup=intent_res.pickup,
                destination=intent_res.destination,
            )
            tool_results.append(fare_res)
    elif intent_res.intent == "track_booking":
        import re
        m = re.search(r"WKN-[A-Z0-9]+", message.upper())
        status_res = get_booking_status(db, user=user, booking_code=m.group(0) if m else None)
        tool_results.append(status_res)

    # 2. Route through dual-provider LLM (Gemini / OpenAI) with fallback to local sandbox
    messages: List[Dict[str, Any]] = []
    if history:
        for h in history[-6:]:
            messages.append({"role": h.get("role", "user"), "content": h.get("content", "")})
    context_note = f"\n[Tool Data]: {tool_results}" if tool_results else ""
    messages.append({"role": "user", "content": f"{message}{context_note}"})

    llm_res = await route_chat(
        db=db,
        messages=messages,
        system_prompt=_system_prompt(lang_res.language_name, lang_res.is_romanized),
        tools=get_tools_for_role("customer"),
        user_id=user.id,
        role="customer",
        endpoint="customer/chat",
        language=lang_res.language_code,
        intent=intent_res.intent,
        preferred_provider=preferred_provider,
    )

    # Execute any extra tool calls returned by LLM (safely, without auto-confirming bookings)
    if llm_res.get("ok") and llm_res.get("tool_calls"):
        for tc in llm_res["tool_calls"][:2]:
            name = tc.get("name", "")
            args = tc.get("args") or {}
            if name == "confirm_customer_booking":
                continue  # Guardrail: LLM may NEVER confirm a booking autonomously
            extra = execute_tool(name, args, db=db, user=user)
            tool_results.append(extra)
            if name == "create_booking_draft" and extra.get("draft") and not booking_draft:
                booking_draft = extra["draft"]

    reply = llm_res.get("text") if llm_res.get("ok") and llm_res.get("text") else _build_local_reply(intent_res, lang_res, tool_results)
    if llm_res.get("used_sandbox"):
        reply = f"{reply}\n\n_{get_template(lang_res.template_key, 'sandbox_note')}_"

    if booking_draft is not None:
        booking_draft.setdefault("requires_confirmation", True)
        if "estimated_fare" not in booking_draft and "total_fare" in booking_draft:
            booking_draft["estimated_fare"] = booking_draft["total_fare"]

    restaurants: List[Dict[str, Any]] = []
    for tr in tool_results:
        if isinstance(tr, dict) and tr.get("tool") == "search_nearby_restaurants":
            restaurants = list(tr.get("restaurants") or [])
            break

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
        "restaurants": restaurants,
        "booking_draft": booking_draft,
        "requires_confirmation": bool(booking_draft),
        "suggested_products": suggested_products,
        "suggestions": _customer_suggestions(lang_res.language_code, intent_res.intent),
    }


async def analyze_customer_image(
    db: Session,
    user: User,
    image_base64: str,
    image_mime: str = "image/jpeg",
    prompt: str = "Identify this food, grocery product, parcel, or pickup location and suggest the best Part-Timers service.",
    preferred_provider: Optional[str] = None,
) -> Dict[str, Any]:
    """Analyze an uploaded image using Gemini Vision or OpenAI Vision, with sandbox fallback."""
    lang_res = detect_language(prompt, preferred_language=user.preferred_language)
    llm_res = await route_chat(
        db=db,
        messages=[{"role": "user", "content": prompt}],
        system_prompt=(
            "You are Part-Timers vision assistant. Identify whether the photo shows food, "
            "a grocery/retail item, a parcel/package, or a pickup landmark. Suggest the right "
            "Part-Timers service (food, grocery, quick, parcel, bike, auto, car)."
        ),
        image_base64=image_base64,
        image_mime=image_mime,
        user_id=user.id,
        role="customer",
        endpoint="customer/analyze-image",
        language=lang_res.language_code,
        intent="image_analysis",
        preferred_provider=preferred_provider,
    )

    if llm_res.get("ok") and llm_res.get("text"):
        return {
            "analysis": llm_res["text"],
            "provider": llm_res["provider"],
            "model": llm_res["model"],
            "used_sandbox": False,
            "detected_category": "vision_analyzed",
            "suggested_service": None,
        }

    # Intelligent sandbox response when no vision LLM key is configured
    low_prompt = prompt.lower()
    if any(k in low_prompt for k in ("food", "biryani", "dish", "meal", "menu")):
        cat, svc = "food", "food"
        msg = "Sandbox vision mode: Looks like a food-related request. I can search nearby restaurants or help you order similar dishes."
    elif any(k in low_prompt for k in ("parcel", "box", "package", "courier")):
        cat, svc = "parcel", "parcel"
        msg = "Sandbox vision mode: Looks like a parcel/package. I recommend our Parcel Delivery service for safe pickup and drop."
    elif any(k in low_prompt for k in ("grocery", "vegetable", "milk", "product", "medicine")):
        cat, svc = "product", "grocery"
        msg = "Sandbox vision mode: Looks like a grocery or retail product. I recommend Grocery or Quick Delivery."
    else:
        cat, svc = "general", "quick"
        msg = "Image received successfully! Configure GEMINI_API_KEY or OPENAI_API_KEY to enable live vision recognition. Meanwhile, you can choose Food, Grocery, Quick, or Parcel delivery."

    return {
        "analysis": msg,
        "provider": "sandbox",
        "model": "local-intelligent-sandbox",
        "used_sandbox": True,
        "detected_category": cat,
        "suggested_service": svc,
        "suggestions": [
            "Order Food nearby",
            "Book a Parcel pickup",
            "Order Quick Essentials",
        ],
    }
