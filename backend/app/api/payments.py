"""Payments API: Razorpay sandbox order creation/verification, history, and payout requests."""
from __future__ import annotations

import hashlib
import hmac
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import get_current_user
from app.db.database import get_db
from app.db.models import Booking, Payment, User

router = APIRouter(prefix="/api/payments", tags=["Payments"])


class CreateOrderRequest(BaseModel):
    booking_id: Optional[int] = None
    amount: float = Field(..., gt=0)
    method: str = "upi"  # upi | card | wallet | cod
    payment_type: str = "booking"


class VerifyPaymentRequest(BaseModel):
    payment_id: int
    gateway_order_id: str
    gateway_payment_id: str
    gateway_signature: Optional[str] = None


@router.post("/create-order")
def create_payment_order(
    req: CreateOrderRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    is_live_razorpay = bool(settings.RAZORPAY_KEY_ID and settings.RAZORPAY_KEY_SECRET)
    order_id = f"order_sbx_{uuid.uuid4().hex[:12]}"
    payment = Payment(
        booking_id=req.booking_id,
        user_id=current_user.id,
        amount=round(req.amount, 2),
        currency="INR",
        method=req.method,
        payment_type=req.payment_type,
        status="pending" if req.method == "cod" else "created",
        gateway="razorpay_sandbox",
        gateway_order_id=order_id,
        note="Created via WorkOn AI payments service",
    )
    db.add(payment)
    db.commit()
    db.refresh(payment)
    return {
        "payment_id": payment.id,
        "order_id": order_id,
        "amount": payment.amount,
        "amount_paise": int(round(payment.amount * 100)),
        "currency": "INR",
        "method": payment.method,
        "mode": "sandbox" if not is_live_razorpay else "configured",
        "razorpay_key_id": settings.RAZORPAY_KEY_ID if is_live_razorpay else "rzp_test_sandbox",
    }


@router.post("/verify")
def verify_payment(
    req: VerifyPaymentRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    payment = (
        db.query(Payment)
        .filter(Payment.id == req.payment_id, Payment.user_id == current_user.id)
        .first()
    )
    if not payment:
        raise HTTPException(status_code=404, detail="Payment record not found")

    if settings.RAZORPAY_KEY_SECRET and req.gateway_signature:
        msg = f"{req.gateway_order_id}|{req.gateway_payment_id}".encode("utf-8")
        expected = hmac.new(
            settings.RAZORPAY_KEY_SECRET.encode("utf-8"), msg, hashlib.sha256
        ).hexdigest()
        if not hmac.compare_digest(expected, req.gateway_signature):
            payment.status = "failed"
            db.commit()
            raise HTTPException(status_code=400, detail="Payment signature verification failed")

    payment.gateway_payment_id = req.gateway_payment_id
    payment.status = "paid"

    if payment.booking_id:
        booking = db.query(Booking).filter(Booking.id == payment.booking_id).first()
        if booking:
            booking.payment_status = "paid"
            booking.payment_method = payment.method

    db.commit()
    return {
        "status": "paid",
        "payment_id": payment.id,
        "booking_id": payment.booking_id,
        "gateway_payment_id": payment.gateway_payment_id,
    }


@router.get("/history")
def payment_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Payment)
        .filter(Payment.user_id == current_user.id)
        .order_by(Payment.created_at.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": p.id,
            "booking_id": p.booking_id,
            "amount": p.amount,
            "currency": p.currency,
            "method": p.method,
            "payment_type": p.payment_type,
            "status": p.status,
            "gateway": p.gateway,
            "gateway_order_id": p.gateway_order_id,
            "gateway_payment_id": p.gateway_payment_id,
            "note": p.note,
            "created_at": p.created_at.isoformat() if p.created_at else None,
        }
        for p in rows
    ]
