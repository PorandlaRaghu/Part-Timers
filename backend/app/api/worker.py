"""Worker partner API: profile, online toggle, 30s offers, OTP workflow, earnings & incentives."""
from __future__ import annotations

import shutil
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.bookings import dispatch_booking_to_next_worker, serialize_booking
from app.core.config import settings
from app.core.security import mask_sensitive, require_worker
from app.db.database import get_db
from app.db.models import (
    Booking,
    BookingStatusHistory,
    Incentive,
    IncentiveTransaction,
    Notification,
    Payment,
    User,
    Vehicle,
    Worker,
    WorkerDocument,
    WorkerEarning,
)
from app.ws.manager import ws_manager

router = APIRouter(prefix="/api/worker", tags=["Worker Partner"])

ALLOWED_WORKFLOW_STEPS = {
    "reached_pickup": "reached_pickup",
    "picked_up": "picked_up",
    "start_ride": "in_transit",
    "in_transit": "in_transit",
    "reached_customer": "reached_customer",
}


class OnlineToggleRequest(BaseModel):
    is_online: bool
    lat: Optional[float] = None
    lng: Optional[float] = None


class WorkerCategoriesRequest(BaseModel):
    service_categories: List[str]


class WorkerProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = None
    city: Optional[str] = None
    bank_account_holder: Optional[str] = None
    bank_account_number: Optional[str] = None
    bank_ifsc: Optional[str] = None
    upi_id: Optional[str] = None
    emergency_contact: Optional[str] = None
    preferred_language: Optional[str] = None


class StepTransitionRequest(BaseModel):
    note: Optional[str] = None
    lat: Optional[float] = None
    lng: Optional[float] = None


class CompleteOtpRequest(BaseModel):
    otp: str


class PayoutRequest(BaseModel):
    amount: float
    method: str = "upi"  # upi | bank


def _get_worker(user: User, db: Session) -> Worker:
    w = db.query(Worker).filter(Worker.user_id == user.id).first()
    if not w:
        raise HTTPException(status_code=404, detail="Worker profile not found")
    return w


def calculate_incentive_status(worker: Worker, db: Session, now: Optional[datetime] = None) -> Dict[str, Any]:
    """Compute live daily slab progress and weekend multiplier for a worker."""
    now = now or datetime.now(timezone.utc)
    today_str = now.strftime("%Y-%m-%d")
    dow = now.strftime("%a").lower()[:3]  # mon, tue, wed, thu, fri, sat, sun

    slabs = (
        db.query(Incentive)
        .filter(Incentive.incentive_type == "daily_slab", Incentive.is_active.is_(True))
        .order_by(Incentive.min_orders.asc())
        .all()
    )
    weekend_rules = (
        db.query(Incentive)
        .filter(Incentive.incentive_type == "weekend_multiplier", Incentive.is_active.is_(True))
        .all()
    )

    active_multiplier = 1.0
    active_multiplier_label = "Standard 1.0x"
    for r in weekend_rules:
        if r.day_of_week and r.day_of_week.lower()[:3] == dow:
            active_multiplier = r.multiplier
            active_multiplier_label = f"{r.title} ({r.multiplier}x)"

    completed = worker.completed_today
    current_slab = None
    next_slab = None
    for s in slabs:
        if completed >= s.min_orders and (s.max_orders is None or completed <= s.max_orders):
            current_slab = s
        elif completed < s.min_orders and next_slab is None:
            next_slab = s

    orders_to_next = (next_slab.min_orders - completed) if next_slab else 0
    return {
        "date": today_str,
        "day_of_week": dow,
        "completed_today": completed,
        "active_multiplier": active_multiplier,
        "active_multiplier_label": active_multiplier_label,
        "current_slab": {
            "code": current_slab.code,
            "title": current_slab.title,
            "bonus_amount": current_slab.bonus_amount,
            "min_orders": current_slab.min_orders,
        }
        if current_slab
        else None,
        "next_slab": {
            "code": next_slab.code,
            "title": next_slab.title,
            "bonus_amount": next_slab.bonus_amount,
            "min_orders": next_slab.min_orders,
            "orders_remaining": orders_to_next,
        }
        if next_slab
        else None,
        "slabs": [
            {
                "id": s.id,
                "code": s.code,
                "title": s.title,
                "min_orders": s.min_orders,
                "max_orders": s.max_orders,
                "bonus_amount": s.bonus_amount,
                "achieved": completed >= s.min_orders,
            }
            for s in slabs
        ],
        "weekend_multipliers": [
            {
                "id": r.id,
                "code": r.code,
                "title": r.title,
                "day_of_week": r.day_of_week,
                "multiplier": r.multiplier,
                "active_today": bool(r.day_of_week and r.day_of_week.lower()[:3] == dow),
            }
            for r in weekend_rules
        ],
    }


def _award_daily_incentives_if_eligible(worker: Worker, db: Session) -> List[Dict[str, Any]]:
    now = datetime.now(timezone.utc)
    today_str = now.strftime("%Y-%m-%d")
    dow = now.strftime("%a").lower()[:3]
    awarded: List[Dict[str, Any]] = []

    mult = 1.0
    wk_rule = (
        db.query(Incentive)
        .filter(
            Incentive.incentive_type == "weekend_multiplier",
            Incentive.day_of_week == dow,
            Incentive.is_active.is_(True),
        )
        .first()
    )
    if wk_rule:
        mult = wk_rule.multiplier

    slabs = (
        db.query(Incentive)
        .filter(Incentive.incentive_type == "daily_slab", Incentive.is_active.is_(True))
        .order_by(Incentive.min_orders.asc())
        .all()
    )
    for slab in slabs:
        if worker.completed_today >= slab.min_orders:
            existing = (
                db.query(IncentiveTransaction)
                .filter(
                    IncentiveTransaction.worker_id == worker.id,
                    IncentiveTransaction.incentive_id == slab.id,
                    IncentiveTransaction.period_date == today_str,
                )
                .first()
            )
            if not existing:
                bonus = round(slab.bonus_amount * mult, 2)
                db.add(
                    IncentiveTransaction(
                        worker_id=worker.id,
                        incentive_id=slab.id,
                        period_date=today_str,
                        orders_count=worker.completed_today,
                        amount_awarded=bonus,
                        status="credited",
                    )
                )
                db.add(
                    WorkerEarning(
                        worker_id=worker.id,
                        earning_type="incentive",
                        gross_amount=bonus,
                        commission_deducted=0.0,
                        net_amount=bonus,
                        description=f"{slab.title} ({mult}x multiplier)" if mult > 1 else slab.title,
                    )
                )
                worker.wallet_balance = round(worker.wallet_balance + bonus, 2)
                worker.total_earnings = round(worker.total_earnings + bonus, 2)
                awarded.append({"title": slab.title, "amount": bonus, "multiplier": mult})
    return awarded


@router.get("/profile")
def get_worker_profile(
    current_user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    w = _get_worker(current_user, db)
    docs = db.query(WorkerDocument).filter(WorkerDocument.worker_id == w.id).all()
    vehicles = db.query(Vehicle).filter(Vehicle.worker_id == w.id).all()
    return {
        "id": w.id,
        "user_id": current_user.id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "phone": current_user.phone,
        "city": w.city,
        "service_categories": w.service_categories or [],
        "verification_status": w.verification_status,
        "verification_note": w.verification_note,
        "is_online": w.is_online,
        "is_available": w.is_available,
        "current_lat": w.current_lat,
        "current_lng": w.current_lng,
        "rating": w.rating,
        "total_trips": w.total_trips,
        "completed_today": w.completed_today,
        "acceptance_rate": w.acceptance_rate,
        "wallet_balance": w.wallet_balance,
        "total_earnings": w.total_earnings,
        "bank_account_holder": w.bank_account_holder,
        "bank_account_masked": mask_sensitive(w.bank_account_number),
        "bank_ifsc": w.bank_ifsc,
        "upi_id": w.upi_id,
        "aadhaar_last4": w.aadhaar_last4,
        "emergency_contact": w.emergency_contact,
        "documents": [
            {
                "id": d.id,
                "doc_type": d.doc_type,
                "doc_number_masked": d.doc_number_masked,
                "file_name": d.file_name,
                "status": d.status,
                "reviewer_note": d.reviewer_note,
                "uploaded_at": d.uploaded_at.isoformat() if d.uploaded_at else None,
            }
            for d in docs
        ],
        "vehicles": [
            {
                "id": v.id,
                "vehicle_type": v.vehicle_type,
                "make_model": v.make_model,
                "registration_number": v.registration_number,
                "color": v.color,
                "is_verified": v.is_verified,
            }
            for v in vehicles
        ],
    }


@router.put("/profile")
def update_worker_profile(
    req: WorkerProfileUpdateRequest,
    current_user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    w = _get_worker(current_user, db)
    if req.full_name is not None:
        current_user.full_name = req.full_name.strip()
    if req.preferred_language is not None:
        current_user.preferred_language = req.preferred_language
    for field in ("city", "bank_account_holder", "bank_account_number", "bank_ifsc", "upi_id", "emergency_contact"):
        val = getattr(req, field)
        if val is not None:
            setattr(w, field, val)
    db.commit()
    return {"status": "updated", "bank_account_masked": mask_sensitive(w.bank_account_number)}


@router.put("/categories")
def update_categories(
    req: WorkerCategoriesRequest,
    current_user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    w = _get_worker(current_user, db)
    w.service_categories = list(dict.fromkeys([c.strip().lower() for c in req.service_categories if c.strip()]))
    db.commit()
    return {"service_categories": w.service_categories}


@router.post("/documents")
async def upload_document(
    doc_type: str = Form(...),
    doc_number: str = Form(default=""),
    file: UploadFile = File(...),
    current_user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    w = _get_worker(current_user, db)
    safe_ext = (file.filename or "doc.pdf").split(".")[-1][:8].lower()
    if safe_ext not in ("pdf", "jpg", "jpeg", "png", "webp"):
        raise HTTPException(status_code=400, detail="Unsupported document file type")
    dest_name = f"worker_{w.id}_{doc_type}_{uuid.uuid4().hex[:8]}.{safe_ext}"
    dest_path = settings.UPLOAD_DIR / "documents" / dest_name
    with dest_path.open("wb") as out:
        shutil.copyfileobj(file.file, out)

    masked = mask_sensitive(doc_number, 4) if doc_number else None
    if doc_type.lower() == "aadhaar" and doc_number:
        w.aadhaar_last4 = doc_number.strip()[-4:]

    doc = WorkerDocument(
        worker_id=w.id,
        doc_type=doc_type.lower(),
        doc_number_masked=masked,
        file_path=str(dest_path),
        file_name=file.filename or dest_name,
        status="pending",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return {
        "id": doc.id,
        "doc_type": doc.doc_type,
        "doc_number_masked": doc.doc_number_masked,
        "status": doc.status,
        "file_name": doc.file_name,
    }


@router.post("/toggle-online")
async def toggle_online(
    req: OnlineToggleRequest,
    current_user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    w = _get_worker(current_user, db)
    if req.is_online and w.verification_status != "approved":
        raise HTTPException(
            status_code=403,
            detail=f"Cannot go online while verification status is '{w.verification_status}'",
        )
    w.is_online = req.is_online
    w.is_available = req.is_online
    if req.lat is not None and req.lng is not None:
        w.current_lat = req.lat
        w.current_lng = req.lng
        w.last_location_at = datetime.now(timezone.utc)
    db.commit()
    await ws_manager.broadcast_admin(
        {"event": "worker_status_changed", "worker_id": w.id, "is_online": w.is_online}
    )
    return {"worker_id": w.id, "is_online": w.is_online, "is_available": w.is_available}


@router.get("/offers")
def get_incoming_offers(
    current_user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    w = _get_worker(current_user, db)
    now = datetime.now(timezone.utc)
    offers = (
        db.query(Booking)
        .filter(Booking.offered_worker_id == w.id, Booking.status == "offered")
        .order_by(Booking.created_at.desc())
        .all()
    )
    active = []
    for b in offers:
        exp = b.offer_expires_at
        if exp and exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp and exp < now:
            b.status = "pending"
            b.offered_worker_id = None
            b.offer_expires_at = None
            db.commit()
            continue
        active.append(serialize_booking(b, db, include_otp=False))
    return active


@router.get("/active-booking")
def get_active_booking(
    current_user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    w = _get_worker(current_user, db)
    b = (
        db.query(Booking)
        .filter(
            Booking.worker_id == w.id,
            Booking.status.in_(["accepted", "reached_pickup", "picked_up", "in_transit", "reached_customer"]),
        )
        .order_by(Booking.accepted_at.desc())
        .first()
    )
    return serialize_booking(b, db, include_otp=False) if b else None


@router.post("/bookings/{booking_id}/accept")
async def accept_booking(
    booking_id: int,
    current_user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    w = _get_worker(current_user, db)
    if w.verification_status != "approved":
        raise HTTPException(status_code=403, detail="Only approved workers can accept bookings")
    b = db.query(Booking).filter(Booking.id == booking_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    if b.status not in ("offered", "pending"):
        raise HTTPException(status_code=400, detail=f"Booking is already {b.status}")
    if b.status == "offered" and b.offered_worker_id not in (None, w.id):
        raise HTTPException(status_code=403, detail="This offer is assigned to another worker")
    if b.offer_expires_at:
        exp = b.offer_expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp < datetime.now(timezone.utc):
            raise HTTPException(status_code=400, detail="Offer has expired (30s timeout)")

    b.worker_id = w.id
    b.offered_worker_id = None
    b.offer_expires_at = None
    b.status = "accepted"
    b.accepted_at = datetime.now(timezone.utc)
    w.is_available = False
    db.add(
        BookingStatusHistory(
            booking_id=b.id,
            status="accepted",
            actor_role="worker",
            actor_user_id=current_user.id,
            note="Partner accepted booking",
        )
    )
    db.commit()
    db.refresh(b)

    data = serialize_booking(b, db, include_otp=False)
    await ws_manager.broadcast_booking_event(
        b.id, b.customer_id, w.id, {"event": "booking_status_changed", "booking": data}
    )
    return data


@router.post("/bookings/{booking_id}/reject")
async def reject_booking(
    booking_id: int,
    current_user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    w = _get_worker(current_user, db)
    b = db.query(Booking).filter(Booking.id == booking_id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Booking not found")
    rejected = list(b.rejected_worker_ids or [])
    if w.id not in rejected:
        rejected.append(w.id)
    b.rejected_worker_ids = rejected
    b.offered_worker_id = None
    b.offer_expires_at = None
    b.status = "pending"
    db.commit()
    await dispatch_booking_to_next_worker(db, b)
    return {"status": "rejected", "booking_id": b.id}


@router.post("/bookings/{booking_id}/step/{step}")
async def transition_booking_step(
    booking_id: int,
    step: str,
    req: StepTransitionRequest = StepTransitionRequest(),
    current_user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    if step not in ALLOWED_WORKFLOW_STEPS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid step. Allowed: {', '.join(sorted(ALLOWED_WORKFLOW_STEPS.keys()))}",
        )
    w = _get_worker(current_user, db)
    b = db.query(Booking).filter(Booking.id == booking_id, Booking.worker_id == w.id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Assigned booking not found")
    if b.status in ("completed", "cancelled"):
        raise HTTPException(status_code=400, detail=f"Booking is already {b.status}")

    next_status = ALLOWED_WORKFLOW_STEPS[step]
    b.status = next_status
    if req.lat is not None and req.lng is not None:
        w.current_lat = req.lat
        w.current_lng = req.lng
    db.add(
        BookingStatusHistory(
            booking_id=b.id,
            status=next_status,
            actor_role="worker",
            actor_user_id=current_user.id,
            note=req.note or f"Marked {next_status}",
            lat=req.lat,
            lng=req.lng,
        )
    )
    db.commit()
    db.refresh(b)

    data = serialize_booking(b, db, include_otp=False)
    await ws_manager.broadcast_booking_event(
        b.id, b.customer_id, w.id, {"event": "booking_status_changed", "booking": data}
    )
    return data


@router.post("/bookings/{booking_id}/complete")
async def complete_booking_with_otp(
    booking_id: int,
    req: CompleteOtpRequest,
    current_user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    w = _get_worker(current_user, db)
    b = db.query(Booking).filter(Booking.id == booking_id, Booking.worker_id == w.id).first()
    if not b:
        raise HTTPException(status_code=404, detail="Assigned booking not found")
    if b.status in ("completed", "cancelled"):
        raise HTTPException(status_code=400, detail=f"Booking is already {b.status}")
    if str(req.otp).strip() != str(b.completion_otp).strip():
        raise HTTPException(status_code=400, detail="Invalid completion OTP")

    now = datetime.now(timezone.utc)
    b.status = "completed"
    b.otp_verified = True
    b.completed_at = now
    b.payment_status = "paid"

    w.is_available = True
    w.total_trips += 1
    w.completed_today += 1
    w.wallet_balance = round(w.wallet_balance + b.worker_payout, 2)
    w.total_earnings = round(w.total_earnings + b.worker_payout, 2)

    db.add(
        WorkerEarning(
            worker_id=w.id,
            booking_id=b.id,
            earning_type="trip",
            gross_amount=round(b.worker_payout + b.platform_commission, 2),
            commission_deducted=b.platform_commission,
            net_amount=b.worker_payout,
            description=f"{b.service_type.title()} order {b.booking_code}",
        )
    )
    db.add(
        BookingStatusHistory(
            booking_id=b.id,
            status="completed",
            actor_role="worker",
            actor_user_id=current_user.id,
            note="Completed with verified customer OTP",
        )
    )

    awarded_incentives = _award_daily_incentives_if_eligible(w, db)
    for inc in awarded_incentives:
        db.add(
            Notification(
                user_id=current_user.id,
                title=f"Bonus Unlocked: ₹{inc['amount']:.0f}!",
                message=f"Congrats! You unlocked {inc['title']}.",
                category="incentive",
            )
        )

    db.commit()
    db.refresh(b)

    data = serialize_booking(b, db, include_otp=False)
    await ws_manager.broadcast_booking_event(
        b.id, b.customer_id, w.id, {"event": "booking_status_changed", "booking": data}
    )
    return {
        "booking": data,
        "payout_credited": b.worker_payout,
        "awarded_incentives": awarded_incentives,
        "wallet_balance": w.wallet_balance,
    }


@router.get("/earnings")
def get_worker_earnings(
    current_user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    w = _get_worker(current_user, db)
    rows = (
        db.query(WorkerEarning)
        .filter(WorkerEarning.worker_id == w.id)
        .order_by(WorkerEarning.created_at.desc())
        .limit(100)
        .all()
    )
    trip_sum = sum(r.net_amount for r in rows if r.earning_type == "trip")
    incentive_sum = sum(r.net_amount for r in rows if r.earning_type in ("incentive", "weekend_bonus"))
    return {
        "wallet_balance": w.wallet_balance,
        "total_earnings": w.total_earnings,
        "trip_earnings": round(trip_sum, 2),
        "incentive_earnings": round(incentive_sum, 2),
        "completed_today": w.completed_today,
        "total_trips": w.total_trips,
        "transactions": [
            {
                "id": r.id,
                "booking_id": r.booking_id,
                "earning_type": r.earning_type,
                "gross_amount": r.gross_amount,
                "commission_deducted": r.commission_deducted,
                "net_amount": r.net_amount,
                "description": r.description,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }


@router.get("/incentives")
def get_worker_incentives(
    current_user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    w = _get_worker(current_user, db)
    return calculate_incentive_status(w, db)


@router.post("/payouts")
def request_payout(
    req: PayoutRequest,
    current_user: User = Depends(require_worker),
    db: Session = Depends(get_db),
):
    w = _get_worker(current_user, db)
    if req.amount <= 0:
        raise HTTPException(status_code=400, detail="Payout amount must be positive")
    if req.amount > w.wallet_balance:
        raise HTTPException(status_code=400, detail="Insufficient wallet balance")

    w.wallet_balance = round(w.wallet_balance - req.amount, 2)
    payment = Payment(
        user_id=current_user.id,
        amount=round(req.amount, 2),
        method=req.method,
        payment_type="payout",
        status="paid",
        gateway="razorpay_sandbox",
        gateway_payment_id=f"pout_sbx_{uuid.uuid4().hex[:10]}",
        note=f"Sandbox withdrawal via {req.method}",
    )
    db.add(payment)
    db.add(
        WorkerEarning(
            worker_id=w.id,
            earning_type="payout",
            gross_amount=-round(req.amount, 2),
            commission_deducted=0.0,
            net_amount=-round(req.amount, 2),
            description=f"Withdrawal to {req.method.upper()} (sandbox)",
        )
    )
    db.commit()
    return {
        "status": "processed_sandbox",
        "amount": req.amount,
        "wallet_balance": w.wallet_balance,
        "reference_id": payment.gateway_payment_id,
    }
