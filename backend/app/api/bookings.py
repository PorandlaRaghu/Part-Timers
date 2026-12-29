"""Bookings lifecycle API: create, auto-dispatch (30s offer), cancel, track, GPS ping."""
from __future__ import annotations

import secrets
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.maps import compute_fare, haversine_km
from app.core.config import settings
from app.core.security import generate_otp, get_current_user, require_customer
from app.db.database import get_db
from app.db.models import (
    Booking,
    BookingStatusHistory,
    Customer,
    LiveTracking,
    Notification,
    Service,
    User,
    Worker,
)
from app.ws.manager import ws_manager

router = APIRouter(prefix="/api/bookings", tags=["Bookings"])

VALID_SERVICE_TYPES = {
    "bike",
    "car",
    "auto",
    "food",
    "quick",
    "grocery",
    "parcel",
    "local_delivery",
}


class CreateBookingRequest(BaseModel):
    service_type: str
    pickup_address: str
    pickup_lat: float = 17.4486
    pickup_lng: float = 78.3908
    drop_address: str
    drop_lat: float = 17.4435
    drop_lng: float = 78.3772
    payment_method: str = "upi"
    items_total: float = 0.0
    items_summary: Optional[List[Dict[str, Any]]] = None
    restaurant_id: Optional[int] = None
    coupon_code: Optional[str] = None
    discount_amount: float = 0.0
    notes: Optional[str] = None


class CancelBookingRequest(BaseModel):
    reason: str = "Changed my mind"


class GpsPingRequest(BaseModel):
    lat: float
    lng: float
    heading: float = 0.0
    speed_kmph: float = 0.0


def serialize_booking(b: Booking, db: Session, include_otp: bool = True) -> Dict[str, Any]:
    cust = db.query(Customer).filter(Customer.id == b.customer_id).first()
    cust_user = db.query(User).filter(User.id == cust.user_id).first() if cust else None
    wrk = db.query(Worker).filter(Worker.id == b.worker_id).first() if b.worker_id else None
    wrk_user = db.query(User).filter(User.id == wrk.user_id).first() if wrk else None

    seconds_remaining = 0
    if b.status == "offered" and b.offer_expires_at:
        exp = b.offer_expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        seconds_remaining = max(0, int((exp - datetime.now(timezone.utc)).total_seconds()))

    data: Dict[str, Any] = {
        "id": b.id,
        "booking_code": b.booking_code,
        "customer_id": b.customer_id,
        "customer_name": cust_user.full_name if cust_user else None,
        "customer_phone": cust_user.phone if cust_user else None,
        "worker_id": b.worker_id,
        "worker_name": wrk_user.full_name if wrk_user else None,
        "worker_phone": wrk_user.phone if wrk_user else None,
        "worker_rating": wrk.rating if wrk else None,
        "worker_lat": wrk.current_lat if wrk else None,
        "worker_lng": wrk.current_lng if wrk else None,
        "offered_worker_id": b.offered_worker_id,
        "offer_expires_at": b.offer_expires_at.isoformat() if b.offer_expires_at else None,
        "offer_seconds_remaining": seconds_remaining,
        "service_type": b.service_type,
        "status": b.status,
        "pickup_address": b.pickup_address,
        "pickup_lat": b.pickup_lat,
        "pickup_lng": b.pickup_lng,
        "drop_address": b.drop_address,
        "drop_lat": b.drop_lat,
        "drop_lng": b.drop_lng,
        "distance_km": b.distance_km,
        "estimated_duration_min": b.estimated_duration_min,
        "base_fare": b.base_fare,
        "items_total": b.items_total,
        "delivery_fee": b.delivery_fee,
        "discount_amount": b.discount_amount,
        "total_fare": b.total_fare,
        "worker_payout": b.worker_payout,
        "platform_commission": b.platform_commission,
        "payment_method": b.payment_method,
        "payment_status": b.payment_status,
        "otp_verified": b.otp_verified,
        "items_summary": b.items_summary or [],
        "restaurant_id": b.restaurant_id,
        "coupon_code": b.coupon_code,
        "notes": b.notes,
        "cancellation_reason": b.cancellation_reason,
        "cancelled_by": b.cancelled_by,
        "created_at": b.created_at.isoformat() if b.created_at else None,
        "accepted_at": b.accepted_at.isoformat() if b.accepted_at else None,
        "completed_at": b.completed_at.isoformat() if b.completed_at else None,
    }
    if include_otp:
        data["completion_otp"] = b.completion_otp
    return data


def find_nearest_worker(
    db: Session,
    service_type: str,
    pickup_lat: float,
    pickup_lng: float,
    exclude_ids: Optional[List[int]] = None,
) -> Optional[Worker]:
    excluded = set(exclude_ids or [])
    candidates = (
        db.query(Worker)
        .filter(
            Worker.verification_status == "approved",
            Worker.is_online.is_(True),
            Worker.is_available.is_(True),
        )
        .all()
    )
    matched: List[tuple[float, Worker]] = []
    for w in candidates:
        if w.id in excluded:
            continue
        cats = w.service_categories or []
        if service_type not in cats:
            continue
        dist = haversine_km(
            w.current_lat if w.current_lat is not None else 17.4401,
            w.current_lng if w.current_lng is not None else 78.3489,
            pickup_lat,
            pickup_lng,
        )
        matched.append((dist, w))
    if not matched:
        return None
    matched.sort(key=lambda pair: pair[0])
    return matched[0][1]


async def dispatch_booking_to_next_worker(db: Session, booking: Booking) -> Optional[Worker]:
    rejected = list(booking.rejected_worker_ids or [])
    worker = find_nearest_worker(
        db, booking.service_type, booking.pickup_lat, booking.pickup_lng, exclude_ids=rejected
    )
    if not worker:
        booking.status = "pending"
        booking.offered_worker_id = None
        booking.offer_expires_at = None
        db.commit()
        return None

    timeout = settings.BOOKING_OFFER_TIMEOUT_SECONDS
    expires_at = datetime.now(timezone.utc) + timedelta(seconds=timeout)
    booking.status = "offered"
    booking.offered_worker_id = worker.id
    booking.offer_expires_at = expires_at
    db.add(
        BookingStatusHistory(
            booking_id=booking.id,
            status="offered",
            actor_role="system",
            note=f"Offered to worker #{worker.id} ({timeout}s timer)",
        )
    )
    db.add(
        Notification(
            user_id=worker.user_id,
            title=f"New {booking.service_type.upper()} Request!",
            message=f"{booking.pickup_address} -> {booking.drop_address} | Payout ₹{booking.worker_payout:.0f}",
            category="booking",
            meta={"booking_id": booking.id, "timeout_seconds": timeout},
        )
    )
    db.commit()
    db.refresh(booking)

    payload = {
        "event": "incoming_booking_offer",
        "timeout_seconds": timeout,
        "booking": serialize_booking(booking, db, include_otp=False),
    }
    await ws_manager.notify_worker(worker.id, payload)
    await ws_manager.broadcast_admin(
        {"event": "booking_offered", "booking_id": booking.id, "worker_id": worker.id}
    )
    return worker


async def create_booking_internal(
    db: Session,
    customer: Customer,
    customer_user: User,
    req: CreateBookingRequest,
) -> Dict[str, Any]:
    service_type = req.service_type.strip().lower()
    if service_type not in VALID_SERVICE_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid service_type. Must be one of: {', '.join(sorted(VALID_SERVICE_TYPES))}",
        )
    svc = db.query(Service).filter(Service.code == service_type, Service.is_active.is_(True)).first()
    if not svc:
        raise HTTPException(status_code=404, detail=f"Service '{service_type}' is not available")

    straight_km = max(0.4, haversine_km(req.pickup_lat, req.pickup_lng, req.drop_lat, req.drop_lng))
    road_km = round(straight_km * 1.28, 2)
    speed = 26.0 if service_type in ("bike", "quick", "food") else 22.0
    eta_min = max(4, int(round((road_km / speed) * 60.0)))
    fare = compute_fare(svc, road_km, eta_min)

    items_total = round(max(0.0, req.items_total), 2)
    discount = round(max(0.0, req.discount_amount), 2)
    delivery_fee = fare["total_fare"]
    total_fare = round(max(0.0, items_total + delivery_fee - discount), 2)
    worker_payout = fare["worker_payout"]
    commission = fare["platform_commission"]

    code = f"WO-{datetime.now(timezone.utc).year}-{secrets.randbelow(8999) + 1000}{secrets.randbelow(9)}"
    otp = generate_otp(4)

    booking = Booking(
        booking_code=code,
        customer_id=customer.id,
        service_type=service_type,
        status="pending",
        pickup_address=req.pickup_address.strip(),
        pickup_lat=req.pickup_lat,
        pickup_lng=req.pickup_lng,
        drop_address=req.drop_address.strip(),
        drop_lat=req.drop_lat,
        drop_lng=req.drop_lng,
        distance_km=road_km,
        estimated_duration_min=eta_min,
        base_fare=fare["base_fare"],
        items_total=items_total,
        delivery_fee=delivery_fee,
        discount_amount=discount,
        total_fare=total_fare,
        worker_payout=worker_payout,
        platform_commission=commission,
        payment_method=req.payment_method,
        payment_status="paid" if req.payment_method == "wallet" else "pending",
        completion_otp=otp,
        items_summary=req.items_summary or [],
        restaurant_id=req.restaurant_id,
        coupon_code=req.coupon_code,
        notes=req.notes,
        rejected_worker_ids=[],
    )

    if req.payment_method == "wallet":
        if customer.wallet_balance < total_fare:
            raise HTTPException(
                status_code=400, detail="Insufficient wallet balance for this booking"
            )
        customer.wallet_balance = round(customer.wallet_balance - total_fare, 2)

    customer.total_bookings += 1
    db.add(booking)
    db.flush()

    db.add(
        BookingStatusHistory(
            booking_id=booking.id,
            status="pending",
            actor_role="customer",
            actor_user_id=customer_user.id,
            note="Booking placed by customer",
            lat=req.pickup_lat,
            lng=req.pickup_lng,
        )
    )
    db.commit()
    db.refresh(booking)

    await dispatch_booking_to_next_worker(db, booking)
    return serialize_booking(booking, db, include_otp=True)


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_booking(
    req: CreateBookingRequest,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    customer = db.query(Customer).filter(Customer.user_id == current_user.id).first()
    if not customer:
        raise HTTPException(status_code=404, detail="Customer profile not found")
    return await create_booking_internal(db, customer, current_user, req)


@router.get("")
def list_my_bookings(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Booking)
    if current_user.role == "customer":
        c = db.query(Customer).filter(Customer.user_id == current_user.id).first()
        if not c:
            return []
        q = q.filter(Booking.customer_id == c.id)
    elif current_user.role == "worker":
        w = db.query(Worker).filter(Worker.user_id == current_user.id).first()
        if not w:
            return []
        q = q.filter((Booking.worker_id == w.id) | (Booking.offered_worker_id == w.id))
    # admin sees all
    if status_filter:
        q = q.filter(Booking.status == status_filter)
    rows = q.order_by(Booking.created_at.desc()).limit(100).all()
    include_otp = current_user.role in ("customer", "admin")
    return [serialize_booking(b, db, include_otp=include_otp) for b in rows]


@router.get("/{booking_id}")
def get_booking(
    booking_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    b = db.query(Booking).filter(Booking.id == booking_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    _check_booking_access(b, current_user, db)
    include_otp = current_user.role in ("customer", "admin")
    data = serialize_booking(b, db, include_otp=include_otp)
    history = (
        db.query(BookingStatusHistory)
        .filter(BookingStatusHistory.booking_id == b.id)
        .order_by(BookingStatusHistory.created_at.asc())
        .all()
    )
    data["history"] = [
        {
            "id": h.id,
            "status": h.status,
            "actor_role": h.actor_role,
            "note": h.note,
            "lat": h.lat,
            "lng": h.lng,
            "created_at": h.created_at.isoformat() if h.created_at else None,
        }
        for h in history
    ]
    return data


@router.get("/{booking_id}/track")
def track_booking(
    booking_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    b = db.query(Booking).filter(Booking.id == booking_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    _check_booking_access(b, current_user, db)
    points = (
        db.query(LiveTracking)
        .filter(LiveTracking.booking_id == b.id)
        .order_by(LiveTracking.recorded_at.desc())
        .limit(30)
        .all()
    )
    latest = points[0] if points else None
    worker = db.query(Worker).filter(Worker.id == b.worker_id).first() if b.worker_id else None
    return {
        "booking_id": b.id,
        "booking_code": b.booking_code,
        "status": b.status,
        "service_type": b.service_type,
        "pickup": {"address": b.pickup_address, "lat": b.pickup_lat, "lng": b.pickup_lng},
        "drop": {"address": b.drop_address, "lat": b.drop_lat, "lng": b.drop_lng},
        "worker_location": {
            "lat": latest.lat if latest else (worker.current_lat if worker else b.pickup_lat),
            "lng": latest.lng if latest else (worker.current_lng if worker else b.pickup_lng),
            "heading": latest.heading if latest else 0.0,
            "speed_kmph": latest.speed_kmph if latest else 0.0,
        },
        "trail": [
            {"lat": p.lat, "lng": p.lng, "recorded_at": p.recorded_at.isoformat()}
            for p in reversed(points)
        ],
    }


@router.post("/{booking_id}/location")
async def push_booking_gps(
    booking_id: int,
    req: GpsPingRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    b = db.query(Booking).filter(Booking.id == booking_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    if current_user.role != "worker":
        raise HTTPException(status_code=403, detail="Only assigned worker can push GPS coordinates")
    worker = db.query(Worker).filter(Worker.user_id == current_user.id).first()
    if not worker or b.worker_id != worker.id:
        raise HTTPException(status_code=403, detail="You are not assigned to this booking")

    worker.current_lat = req.lat
    worker.current_lng = req.lng
    worker.last_location_at = datetime.now(timezone.utc)

    point = LiveTracking(
        booking_id=b.id,
        worker_id=worker.id,
        lat=req.lat,
        lng=req.lng,
        heading=req.heading,
        speed_kmph=req.speed_kmph,
    )
    db.add(point)
    db.commit()

    payload = {
        "event": "location_update",
        "booking_id": b.id,
        "worker_id": worker.id,
        "lat": req.lat,
        "lng": req.lng,
        "heading": req.heading,
        "speed_kmph": req.speed_kmph,
    }
    await ws_manager.broadcast_booking_event(b.id, b.customer_id, worker.id, payload)
    return {"status": "ok", **payload}


@router.post("/{booking_id}/cancel")
async def cancel_booking(
    booking_id: int,
    req: CancelBookingRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    b = db.query(Booking).filter(Booking.id == booking_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    _check_booking_access(b, current_user, db)
    if b.status in ("completed", "cancelled"):
        raise HTTPException(status_code=400, detail=f"Cannot cancel a {b.status} booking")

    b.status = "cancelled"
    b.cancellation_reason = req.reason
    b.cancelled_by = current_user.role
    if b.worker_id:
        w = db.query(Worker).filter(Worker.id == b.worker_id).first()
        if w:
            w.is_available = True
    if b.payment_method == "wallet" and b.payment_status == "paid":
        c = db.query(Customer).filter(Customer.id == b.customer_id).first()
        if c:
            c.wallet_balance = round(c.wallet_balance + b.total_fare, 2)
        b.payment_status = "refunded"

    db.add(
        BookingStatusHistory(
            booking_id=b.id,
            status="cancelled",
            actor_role=current_user.role,
            actor_user_id=current_user.id,
            note=req.reason,
        )
    )
    db.commit()
    db.refresh(b)

    await ws_manager.broadcast_booking_event(
        b.id,
        b.customer_id,
        b.worker_id,
        {"event": "booking_status_changed", "booking_id": b.id, "status": "cancelled"},
    )
    return serialize_booking(b, db, include_otp=False)


def _check_booking_access(b: Booking, user: User, db: Session) -> None:
    if user.role == "admin":
        return
    if user.role == "customer":
        c = db.query(Customer).filter(Customer.user_id == user.id).first()
        if not c or b.customer_id != c.id:
            raise HTTPException(status_code=403, detail="Access denied to this booking")
        return
    if user.role == "worker":
        w = db.query(Worker).filter(Worker.user_id == user.id).first()
        if not w or (b.worker_id != w.id and b.offered_worker_id != w.id):
            raise HTTPException(status_code=403, detail="Access denied to this booking")
        return
    raise HTTPException(status_code=403, detail="Access denied")
