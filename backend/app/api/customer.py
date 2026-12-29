"""Customer API: profile, dashboard summary, wallet, reviews, and complaints."""
from __future__ import annotations

import secrets
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.api.bookings import serialize_booking
from app.core.security import require_customer
from app.db.database import get_db
from app.db.models import Booking, Complaint, Customer, Payment, Review, Service, User, Worker

router = APIRouter(prefix="/api/customer", tags=["Customer"])


class CustomerProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    default_city: Optional[str] = None
    preferred_language: Optional[str] = None
    saved_addresses: Optional[List[Dict[str, Any]]] = None


class WalletTopupRequest(BaseModel):
    amount: float = Field(..., gt=0, le=50000)


class ReviewCreateRequest(BaseModel):
    booking_id: int
    rating: int = Field(..., ge=1, le=5)
    comment: Optional[str] = None
    target_type: str = "worker"


class ComplaintCreateRequest(BaseModel):
    booking_id: Optional[int] = None
    category: str = "service"
    subject: str = Field(..., min_length=3, max_length=160)
    description: str = Field(..., min_length=5)
    priority: str = "medium"


def _get_customer(user: User, db: Session) -> Customer:
    c = db.query(Customer).filter(Customer.user_id == user.id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Customer profile not found")
    return c


@router.get("/profile")
def get_profile(
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    c = _get_customer(current_user, db)
    return {
        "id": c.id,
        "user_id": current_user.id,
        "full_name": current_user.full_name,
        "email": current_user.email,
        "phone": current_user.phone,
        "preferred_language": current_user.preferred_language,
        "wallet_balance": c.wallet_balance,
        "default_city": c.default_city,
        "saved_addresses": c.saved_addresses or [],
        "total_bookings": c.total_bookings,
        "rating": c.rating,
    }


@router.put("/profile")
def update_profile(
    req: CustomerProfileUpdate,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    c = _get_customer(current_user, db)
    if req.full_name is not None:
        current_user.full_name = req.full_name.strip()
    if req.preferred_language is not None:
        current_user.preferred_language = req.preferred_language
    if req.default_city is not None:
        c.default_city = req.default_city
    if req.saved_addresses is not None:
        c.saved_addresses = req.saved_addresses
    db.commit()
    return {"status": "updated"}


@router.get("/dashboard")
def get_dashboard(
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    c = _get_customer(current_user, db)
    bookings = (
        db.query(Booking)
        .filter(Booking.customer_id == c.id)
        .order_by(Booking.created_at.desc())
        .limit(10)
        .all()
    )
    active = [
        serialize_booking(b, db, include_otp=True)
        for b in bookings
        if b.status not in ("completed", "cancelled")
    ]
    services = db.query(Service).filter(Service.is_active.is_(True)).all()
    return {
        "wallet_balance": c.wallet_balance,
        "total_bookings": c.total_bookings,
        "active_bookings": active,
        "recent_bookings": [serialize_booking(b, db, include_otp=True) for b in bookings[:5]],
        "services": [
            {
                "id": s.id,
                "code": s.code,
                "name": s.name,
                "category": s.category,
                "description": s.description,
                "icon": s.icon,
                "base_fare": s.base_fare,
                "per_km_rate": s.per_km_rate,
                "min_fare": s.min_fare,
                "estimated_wait_min": s.estimated_wait_min,
            }
            for s in services
        ],
    }


@router.post("/wallet/topup")
def wallet_topup(
    req: WalletTopupRequest,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    c = _get_customer(current_user, db)
    c.wallet_balance = round(c.wallet_balance + req.amount, 2)
    db.add(
        Payment(
            user_id=current_user.id,
            amount=round(req.amount, 2),
            method="upi",
            payment_type="wallet_topup",
            status="paid",
            gateway="razorpay_sandbox",
            gateway_payment_id=f"topup_sbx_{secrets.token_hex(5)}",
            note="Sandbox wallet top-up",
        )
    )
    db.commit()
    return {"wallet_balance": c.wallet_balance, "added": req.amount, "mode": "sandbox"}


@router.post("/reviews", status_code=status.HTTP_201_CREATED)
def submit_review(
    req: ReviewCreateRequest,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    c = _get_customer(current_user, db)
    booking = (
        db.query(Booking)
        .filter(Booking.id == req.booking_id, Booking.customer_id == c.id)
        .first()
    )
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    target_user_id = None
    if booking.worker_id:
        w = db.query(Worker).filter(Worker.id == booking.worker_id).first()
        if w:
            target_user_id = w.user_id
    review = Review(
        booking_id=booking.id,
        reviewer_user_id=current_user.id,
        target_user_id=target_user_id,
        target_type=req.target_type,
        rating=req.rating,
        comment=req.comment,
    )
    db.add(review)
    db.commit()
    return {"id": review.id, "rating": review.rating, "status": "submitted"}


@router.get("/complaints")
def list_complaints(
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Complaint)
        .filter(Complaint.user_id == current_user.id)
        .order_by(Complaint.created_at.desc())
        .all()
    )
    return [
        {
            "id": r.id,
            "ticket_code": r.ticket_code,
            "booking_id": r.booking_id,
            "category": r.category,
            "subject": r.subject,
            "description": r.description,
            "priority": r.priority,
            "status": r.status,
            "resolution_note": r.resolution_note,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in rows
    ]


@router.post("/complaints", status_code=status.HTTP_201_CREATED)
def create_complaint(
    req: ComplaintCreateRequest,
    current_user: User = Depends(require_customer),
    db: Session = Depends(get_db),
):
    code = f"CMP-{secrets.randbelow(89999) + 10000}"
    cmp = Complaint(
        ticket_code=code,
        user_id=current_user.id,
        user_role="customer",
        booking_id=req.booking_id,
        category=req.category,
        subject=req.subject,
        description=req.description,
        priority=req.priority,
        status="open",
    )
    db.add(cmp)
    db.commit()
    db.refresh(cmp)
    return {"id": cmp.id, "ticket_code": cmp.ticket_code, "status": cmp.status}
