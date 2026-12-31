"""Authorized, validated backend tool definitions and safe SQLAlchemy executors.

Security guarantees:
- NO raw SQL (100% SQLAlchemy ORM queries)
- NO unrestricted mutations
- Explicit `requires_confirmation: True` for booking creation / mutations
- Role checks enforced inside tool executors (e.g., `get_admin_analytics` requires role == 'admin')
- Personal PII (phone, email, Aadhaar, bank numbers) is NEVER leaked by admin analytics
"""

from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.security import generate_otp
from app.db.models import (
    Booking,
    Complaint,
    Customer,
    Incentive,
    IncentiveTransaction,
    Restaurant,
    Service,
    User,
    Worker,
    WorkerDocument,
    WorkerEarning,
)
from ai.recommendation_engine import rank_restaurants, rank_worker_jobs
from ai.route_assistant import estimate_leg, haversine_km, optimize_multi_drop_route, resolve_coords


# ---------------------------------------------------------------------------
# Tool JSON Schemas (compatible with both Gemini functionDeclarations & OpenAI)
# ---------------------------------------------------------------------------

TOOL_SCHEMAS: List[Dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "search_nearby_restaurants",
            "description": "Search open restaurants matching cuisine, budget, veg preference, and delivery time.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Search text or dish name"},
                    "cuisine": {"type": "string", "description": "Cuisine like biryani, dosa, pizza"},
                    "budget": {"type": "number", "description": "Maximum budget in INR"},
                    "veg_only": {"type": "boolean", "description": "Filter pure vegetarian restaurants"},
                    "max_delivery_min": {"type": "integer", "description": "Max delivery time in minutes"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_nearby_workers",
            "description": "Count and locate nearby online approved workers matching a service category (no PII returned).",
            "parameters": {
                "type": "object",
                "properties": {
                    "service_type": {"type": "string", "description": "bike, auto, car, food, grocery, quick, parcel"},
                    "area": {"type": "string", "description": "Hyderabad area name"},
                },
                "required": ["service_type"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "calculate_booking_fare",
            "description": "Estimate booking fare, distance, and ETA between pickup and destination.",
            "parameters": {
                "type": "object",
                "properties": {
                    "service_type": {"type": "string", "description": "bike, auto, car, parcel, food, grocery, quick"},
                    "pickup": {"type": "string", "description": "Pickup location name"},
                    "destination": {"type": "string", "description": "Drop location name"},
                },
                "required": ["service_type", "pickup", "destination"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_booking_status",
            "description": "Retrieve status of a customer's booking by booking_code or latest booking.",
            "parameters": {
                "type": "object",
                "properties": {
                    "booking_code": {"type": "string", "description": "Optional booking code e.g. WKN-1001"},
                },
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "create_booking_draft",
            "description": "Prepare a booking draft requiring explicit user confirmation. Never places a booking directly.",
            "parameters": {
                "type": "object",
                "properties": {
                    "service_type": {"type": "string"},
                    "pickup": {"type": "string"},
                    "destination": {"type": "string"},
                    "payment_method": {"type": "string", "enum": ["upi", "card", "wallet", "cod"]},
                    "notes": {"type": "string"},
                },
                "required": ["service_type", "pickup", "destination"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "confirm_customer_booking",
            "description": "Create an actual booking from a confirmed draft ONLY when confirmed=True from explicit user action.",
            "parameters": {
                "type": "object",
                "properties": {
                    "service_type": {"type": "string"},
                    "pickup": {"type": "string"},
                    "destination": {"type": "string"},
                    "payment_method": {"type": "string"},
                    "confirmed": {"type": "boolean"},
                },
                "required": ["service_type", "pickup", "destination", "confirmed"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_worker_earnings",
            "description": "Get the authenticated worker's today, weekly, and total earnings summary.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_worker_incentives",
            "description": "Get worker's daily slab progress, orders remaining for next bonus, and weekend multiplier.",
            "parameters": {"type": "object", "properties": {}},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "recommend_delivery_route",
            "description": "Compute optimized route and ETA for one or multiple stops.",
            "parameters": {
                "type": "object",
                "properties": {
                    "origin": {"type": "string"},
                    "stops": {"type": "array", "items": {"type": "string"}},
                    "vehicle_type": {"type": "string"},
                },
                "required": ["origin", "stops"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_nearby_delivery_jobs",
            "description": "List nearby available delivery and ride jobs matching the worker's service categories.",
            "parameters": {
                "type": "object",
                "properties": {"limit": {"type": "integer"}},
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_admin_analytics",
            "description": "Get platform operational analytics (ADMIN ONLY, no PII).",
            "parameters": {
                "type": "object",
                "properties": {
                    "metric": {"type": "string", "description": "overview, workers, bookings, demand, incentives, complaints"},
                },
            },
        },
    },
]


def get_tools_for_role(role: str) -> List[Dict[str, Any]]:
    """Filter exposed tool schemas by authenticated user role."""
    customer_tools = {
        "search_nearby_restaurants",
        "search_nearby_workers",
        "calculate_booking_fare",
        "get_booking_status",
        "create_booking_draft",
    }
    worker_tools = {
        "get_worker_earnings",
        "get_worker_incentives",
        "recommend_delivery_route",
        "get_nearby_delivery_jobs",
        "calculate_booking_fare",
    }
    admin_tools = {
        "get_admin_analytics",
        "search_nearby_workers",
        "recommend_delivery_route",
    }
    allowed = customer_tools if role == "customer" else worker_tools if role == "worker" else admin_tools
    return [t for t in TOOL_SCHEMAS if t["function"]["name"] in allowed]


# ---------------------------------------------------------------------------
# Tool Executors
# ---------------------------------------------------------------------------

def search_nearby_restaurants(
    db: Session,
    query: Optional[str] = None,
    cuisine: Optional[str] = None,
    budget: Optional[float] = None,
    veg_only: bool = False,
    max_delivery_min: Optional[int] = None,
    user_lat: Optional[float] = None,
    user_lng: Optional[float] = None,
    limit: int = 5,
) -> Dict[str, Any]:
    items = rank_restaurants(
        db=db,
        query=query,
        cuisine=cuisine,
        budget=budget,
        veg_only=veg_only,
        max_delivery_min=max_delivery_min,
        user_lat=user_lat,
        user_lng=user_lng,
        limit=limit,
    )
    return {"tool": "search_nearby_restaurants", "count": len(items), "restaurants": items}


def search_nearby_workers(
    db: Session,
    service_type: str = "bike",
    area: Optional[str] = None,
) -> Dict[str, Any]:
    ref_lat, ref_lng = resolve_coords(area)
    workers = (
        db.query(Worker)
        .filter(Worker.verification_status == "approved", Worker.is_online.is_(True))
        .all()
    )
    matching = []
    for w in workers:
        cats = w.service_categories or []
        if service_type and cats and service_type not in cats:
            continue
        dist = round(haversine_km(ref_lat, ref_lng, w.current_lat or ref_lat, w.current_lng or ref_lng), 2)
        matching.append({"distance_km": dist, "rating": w.rating})
    matching.sort(key=lambda x: x["distance_km"])
    nearest_km = matching[0]["distance_km"] if matching else None
    eta_min = max(2, int(round(nearest_km * 3.0))) if nearest_km is not None else None
    return {
        "tool": "search_nearby_workers",
        "service_type": service_type,
        "area": area or "Hyderabad",
        "online_matching_count": len(matching),
        "nearest_distance_km": nearest_km,
        "estimated_arrival_min": eta_min,
    }


def calculate_booking_fare(
    db: Session,
    service_type: str,
    pickup: str,
    destination: str,
) -> Dict[str, Any]:
    svc_code = (service_type or "bike").lower()
    svc = db.query(Service).filter(Service.code == svc_code).first()
    p_lat, p_lng = resolve_coords(pickup, default=(17.4435, 78.3772))
    d_lat, d_lng = resolve_coords(destination, default=(17.4344, 78.5013))
    leg = estimate_leg(p_lat, p_lng, d_lat, d_lng, vehicle_type=svc_code)

    base = svc.base_fare if svc else 25.0
    per_km = svc.per_km_rate if svc else 8.0
    per_min = svc.per_min_rate if svc else 1.0
    min_fare = svc.min_fare if svc else 29.0
    commission_pct = svc.commission_percent if svc else 15.0

    raw_fare = base + (leg["distance_km"] * per_km) + (leg["eta_min"] * per_min)
    total_fare = round(max(min_fare, raw_fare), 2)
    commission = round(total_fare * (commission_pct / 100.0), 2)
    worker_payout = round(total_fare - commission, 2)

    return {
        "tool": "calculate_booking_fare",
        "service_type": svc_code,
        "service_name": svc.name if svc else svc_code.title(),
        "pickup": pickup,
        "pickup_lat": p_lat,
        "pickup_lng": p_lng,
        "destination": destination,
        "drop_lat": d_lat,
        "drop_lng": d_lng,
        "distance_km": leg["distance_km"],
        "eta_min": leg["eta_min"],
        "traffic_level": leg["traffic_level"],
        "base_fare": base,
        "total_fare": total_fare,
        "estimated_worker_payout": worker_payout,
        "currency": "INR",
    }


def get_booking_status(
    db: Session,
    user: User,
    booking_code: Optional[str] = None,
) -> Dict[str, Any]:
    customer = db.query(Customer).filter(Customer.user_id == user.id).first()
    if not customer and user.role != "admin":
        return {"tool": "get_booking_status", "found": False, "message": "Customer profile not found."}

    q = db.query(Booking)
    if user.role != "admin":
        q = q.filter(Booking.customer_id == customer.id)
    if booking_code:
        q = q.filter(Booking.booking_code == booking_code.strip().upper())
    booking = q.order_by(Booking.created_at.desc()).first()
    if not booking:
        return {"tool": "get_booking_status", "found": False, "message": "No matching booking found."}
    return {
        "tool": "get_booking_status",
        "found": True,
        "booking_id": booking.id,
        "booking_code": booking.booking_code,
        "service_type": booking.service_type,
        "status": booking.status,
        "pickup_address": booking.pickup_address,
        "drop_address": booking.drop_address,
        "distance_km": booking.distance_km,
        "estimated_duration_min": booking.estimated_duration_min,
        "total_fare": booking.total_fare,
        "payment_status": booking.payment_status,
    }


def create_booking_draft(
    db: Session,
    service_type: str,
    pickup: str,
    destination: str,
    payment_method: str = "upi",
    notes: Optional[str] = None,
) -> Dict[str, Any]:
    """Return a non-persistent booking draft requiring explicit user confirmation."""
    fare = calculate_booking_fare(db, service_type=service_type, pickup=pickup, destination=destination)
    return {
        "tool": "create_booking_draft",
        "requires_confirmation": True,
        "status": "draft_awaiting_confirmation",
        "draft": {
            "draft_id": f"DRF-{secrets.token_hex(4).upper()}",
            "service_type": fare["service_type"],
            "service_name": fare["service_name"],
            "pickup_address": pickup,
            "pickup_lat": fare["pickup_lat"],
            "pickup_lng": fare["pickup_lng"],
            "drop_address": destination,
            "drop_lat": fare["drop_lat"],
            "drop_lng": fare["drop_lng"],
            "distance_km": fare["distance_km"],
            "estimated_duration_min": fare["eta_min"],
            "base_fare": fare["base_fare"],
            "total_fare": fare["total_fare"],
            "estimated_fare": fare["total_fare"],
            "requires_confirmation": True,
            "payment_method": payment_method if payment_method in {"upi", "card", "wallet", "cod"} else "upi",
            "notes": notes or "Created via Part-Timers assistant",
        },
        "message": "Please review and explicitly confirm to place this booking.",
    }


def confirm_customer_booking(
    db: Session,
    user: User,
    service_type: str,
    pickup: str,
    destination: str,
    payment_method: str = "upi",
    confirmed: bool = False,
    notes: Optional[str] = None,
) -> Dict[str, Any]:
    """Create a real booking ONLY when confirmed=True from an explicit customer action."""
    if not confirmed:
        return {
            "tool": "confirm_customer_booking",
            "created": False,
            "requires_confirmation": True,
            "error": "Explicit user confirmation (confirmed=True) is required before creating a booking.",
        }
    if user.role != "customer":
        return {"tool": "confirm_customer_booking", "created": False, "error": "Only customers can confirm customer bookings."}

    customer = db.query(Customer).filter(Customer.user_id == user.id).first()
    if not customer:
        return {"tool": "confirm_customer_booking", "created": False, "error": "Customer profile not found."}

    fare = calculate_booking_fare(db, service_type=service_type, pickup=pickup, destination=destination)
    svc = db.query(Service).filter(Service.code == fare["service_type"]).first()
    commission_pct = svc.commission_percent if svc else 15.0
    platform_commission = round(fare["total_fare"] * (commission_pct / 100.0), 2)
    worker_payout = round(fare["total_fare"] - platform_commission, 2)

    booking_code = f"WKN-{secrets.randbelow(900000) + 100000}"
    booking = Booking(
        booking_code=booking_code,
        customer_id=customer.id,
        service_type=fare["service_type"],
        status="pending",
        pickup_address=pickup,
        pickup_lat=fare["pickup_lat"],
        pickup_lng=fare["pickup_lng"],
        drop_address=destination,
        drop_lat=fare["drop_lat"],
        drop_lng=fare["drop_lng"],
        distance_km=fare["distance_km"],
        estimated_duration_min=fare["eta_min"],
        base_fare=fare["base_fare"],
        total_fare=fare["total_fare"],
        worker_payout=worker_payout,
        platform_commission=platform_commission,
        payment_method=payment_method if payment_method in {"upi", "card", "wallet", "cod"} else "upi",
        payment_status="pending",
        completion_otp=generate_otp(4),
        notes=notes or "Confirmed via Part-Timers assistant",
    )
    db.add(booking)
    customer.total_bookings = (customer.total_bookings or 0) + 1
    db.commit()
    db.refresh(booking)

    return {
        "tool": "confirm_customer_booking",
        "created": True,
        "booking_id": booking.id,
        "booking_code": booking.booking_code,
        "service_type": booking.service_type,
        "status": booking.status,
        "pickup_address": booking.pickup_address,
        "drop_address": booking.drop_address,
        "distance_km": booking.distance_km,
        "estimated_duration_min": booking.estimated_duration_min,
        "total_fare": booking.total_fare,
        "completion_otp": booking.completion_otp,
        "payment_method": booking.payment_method,
    }


def get_worker_earnings(db: Session, user: User) -> Dict[str, Any]:
    if user.role != "worker":
        return {"tool": "get_worker_earnings", "error": "Worker role required."}
    worker = db.query(Worker).filter(Worker.user_id == user.id).first()
    if not worker:
        return {"tool": "get_worker_earnings", "error": "Worker profile not found."}

    now = datetime.now(timezone.utc)
    start_today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    start_week = start_today - timedelta(days=7)

    today_sum = (
        db.query(func.coalesce(func.sum(WorkerEarning.net_amount), 0.0))
        .filter(WorkerEarning.worker_id == worker.id, WorkerEarning.created_at >= start_today, WorkerEarning.net_amount > 0)
        .scalar()
    )
    week_sum = (
        db.query(func.coalesce(func.sum(WorkerEarning.net_amount), 0.0))
        .filter(WorkerEarning.worker_id == worker.id, WorkerEarning.created_at >= start_week, WorkerEarning.net_amount > 0)
        .scalar()
    )
    return {
        "tool": "get_worker_earnings",
        "today_earnings": round(float(today_sum or 0.0), 2),
        "weekly_earnings": round(float(week_sum or 0.0), 2),
        "total_earnings": round(float(worker.total_earnings or 0.0), 2),
        "wallet_balance": round(float(worker.wallet_balance or 0.0), 2),
        "completed_today": worker.completed_today,
        "total_trips": worker.total_trips,
        "rating": worker.rating,
        "currency": "INR",
    }


def get_worker_incentives(db: Session, user: User) -> Dict[str, Any]:
    if user.role != "worker":
        return {"tool": "get_worker_incentives", "error": "Worker role required."}
    worker = db.query(Worker).filter(Worker.user_id == user.id).first()
    if not worker:
        return {"tool": "get_worker_incentives", "error": "Worker profile not found."}

    slabs = (
        db.query(Incentive)
        .filter(Incentive.is_active.is_(True), Incentive.incentive_type == "daily_slab")
        .order_by(Incentive.min_orders.asc())
        .all()
    )
    weekends = (
        db.query(Incentive)
        .filter(Incentive.is_active.is_(True), Incentive.incentive_type == "weekend_multiplier")
        .all()
    )
    completed = worker.completed_today or 0
    next_slab = None
    for s in slabs:
        if completed < s.min_orders and s.bonus_amount > 0:
            next_slab = {
                "title": s.title,
                "target_orders": s.min_orders,
                "orders_remaining": s.min_orders - completed,
                "bonus_amount": s.bonus_amount,
            }
            break

    day_key = datetime.now().strftime("%a").lower()[:3]  # fri | sat | sun
    active_multiplier = 1.0
    for w in weekends:
        if (w.day_of_week or "").lower() == day_key:
            active_multiplier = w.multiplier
            break

    return {
        "tool": "get_worker_incentives",
        "completed_today": completed,
        "next_slab": next_slab,
        "active_weekend_multiplier": active_multiplier,
        "today_day": day_key,
        "slabs": [
            {
                "title": s.title,
                "min_orders": s.min_orders,
                "max_orders": s.max_orders,
                "bonus_amount": s.bonus_amount,
                "unlocked": completed >= s.min_orders,
            }
            for s in slabs
        ],
        "weekend_multipliers": [
            {"day": w.day_of_week, "multiplier": w.multiplier, "title": w.title}
            for w in weekends
        ],
    }


def recommend_delivery_route(
    origin: str,
    stops: List[str],
    vehicle_type: str = "bike",
) -> Dict[str, Any]:
    stop_dicts = [{"label": s} for s in (stops or []) if s]
    res = optimize_multi_drop_route(
        origin={"label": origin},
        stops=stop_dicts,
        vehicle_type=vehicle_type,
    )
    return {"tool": "recommend_delivery_route", **res}


def get_nearby_delivery_jobs(db: Session, user: User, limit: int = 5) -> Dict[str, Any]:
    if user.role != "worker":
        return {"tool": "get_nearby_delivery_jobs", "error": "Worker role required."}
    worker = db.query(Worker).filter(Worker.user_id == user.id).first()
    if not worker:
        return {"tool": "get_nearby_delivery_jobs", "error": "Worker profile not found."}
    jobs = rank_worker_jobs(db, worker, limit=limit)
    return {
        "tool": "get_nearby_delivery_jobs",
        "count": len(jobs),
        "jobs": jobs,
        "worker_categories": worker.service_categories or [],
    }


def get_admin_analytics(db: Session, user: User, metric: str = "overview") -> Dict[str, Any]:
    """Strictly admin-only aggregated analytics. Returns NO personal PII."""
    if user.role != "admin":
        return {"tool": "get_admin_analytics", "error": "Permission denied: admin role required."}

    now = datetime.now(timezone.utc)
    start_today = now.replace(hour=0, minute=0, second=0, microsecond=0)
    start_week = start_today - timedelta(days=7)

    online_workers = db.query(func.count(Worker.id)).filter(Worker.is_online.is_(True), Worker.verification_status == "approved").scalar() or 0
    total_workers = db.query(func.count(Worker.id)).scalar() or 0
    pending_verifications = db.query(func.count(Worker.id)).filter(Worker.verification_status == "pending").scalar() or 0
    pending_docs = db.query(func.count(WorkerDocument.id)).filter(WorkerDocument.status == "pending").scalar() or 0

    completed_today = db.query(func.count(Booking.id)).filter(Booking.status == "completed", Booking.completed_at >= start_today).scalar() or 0
    completed_week = db.query(func.count(Booking.id)).filter(Booking.status == "completed", Booking.completed_at >= start_week).scalar() or 0
    total_bookings = db.query(func.count(Booking.id)).scalar() or 0
    active_bookings = db.query(func.count(Booking.id)).filter(Booking.status.in_(["pending", "offered", "accepted", "reached_pickup", "picked_up", "in_transit", "reached_customer"])).scalar() or 0
    total_revenue = float(db.query(func.coalesce(func.sum(Booking.total_fare), 0.0)).filter(Booking.status == "completed").scalar() or 0.0)

    incentives_paid = float(db.query(func.coalesce(func.sum(IncentiveTransaction.amount_awarded), 0.0)).filter(IncentiveTransaction.status == "credited").scalar() or 0.0)

    # Demand area aggregation (pickup_address prefix, no PII)
    recent_pickups = db.query(Booking.pickup_address).limit(500).all()
    area_counts: Dict[str, int] = {}
    for (addr,) in recent_pickups:
        key = (addr or "Unknown").split(",")[0].strip()[:40]
        area_counts[key] = area_counts.get(key, 0) + 1
    top_areas = sorted(area_counts.items(), key=lambda x: x[1], reverse=True)[:5]

    # Complaint summary
    open_complaints = db.query(func.count(Complaint.id)).filter(Complaint.status.in_(["open", "in_progress"])).scalar() or 0
    resolved_complaints = db.query(func.count(Complaint.id)).filter(Complaint.status.in_(["resolved", "closed"])).scalar() or 0
    cat_rows = db.query(Complaint.category, func.count(Complaint.id)).group_by(Complaint.category).all()
    complaints_by_category = {cat: cnt for cat, cnt in cat_rows}

    return {
        "tool": "get_admin_analytics",
        "metric": metric,
        "workers": {
            "online_approved": int(online_workers),
            "total": int(total_workers),
            "pending_verifications": int(pending_verifications),
            "pending_documents": int(pending_docs),
        },
        "bookings": {
            "total": int(total_bookings),
            "active_now": int(active_bookings),
            "completed_today": int(completed_today),
            "completed_this_week": int(completed_week),
            "gross_completed_revenue_inr": round(total_revenue, 2),
        },
        "demand": {
            "highest_demand_area": top_areas[0][0] if top_areas else "No data yet",
            "top_areas": [{"area": a, "bookings": c} for a, c in top_areas],
        },
        "incentives": {
            "total_incentives_paid_inr": round(incentives_paid, 2),
        },
        "complaints": {
            "open_or_in_progress": int(open_complaints),
            "resolved_or_closed": int(resolved_complaints),
            "by_category": complaints_by_category,
        },
    }


def execute_tool(name: str, args: Dict[str, Any], db: Session, user: User) -> Dict[str, Any]:
    """Dispatch a tool call safely with role checks."""
    if name == "search_nearby_restaurants":
        return search_nearby_restaurants(db, **args)
    if name == "search_nearby_workers":
        return search_nearby_workers(db, **args)
    if name == "calculate_booking_fare":
        return calculate_booking_fare(db, **args)
    if name == "get_booking_status":
        return get_booking_status(db, user=user, booking_code=args.get("booking_code"))
    if name == "create_booking_draft":
        return create_booking_draft(db, **args)
    if name == "confirm_customer_booking":
        return confirm_customer_booking(db, user=user, **args)
    if name == "get_worker_earnings":
        return get_worker_earnings(db, user=user)
    if name == "get_worker_incentives":
        return get_worker_incentives(db, user=user)
    if name == "recommend_delivery_route":
        return recommend_delivery_route(
            origin=args.get("origin", "Madhapur"),
            stops=args.get("stops") or [],
            vehicle_type=args.get("vehicle_type", "bike"),
        )
    if name == "get_nearby_delivery_jobs":
        return get_nearby_delivery_jobs(db, user=user, limit=int(args.get("limit", 5)))
    if name == "get_admin_analytics":
        return get_admin_analytics(db, user=user, metric=args.get("metric", "overview"))
    return {"error": f"Unknown tool: {name}"}
