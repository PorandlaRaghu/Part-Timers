"""Authentication API with strict separation for customer, worker, and admin."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.otp_delivery import deliver_otp
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    get_current_user,
    hash_password,
    issue_sandbox_otp,
    mask_sensitive,
    verify_password,
    verify_sandbox_otp,
)
from app.db.database import get_db
from app.db.models import AdminUser, Customer, InsurancePolicy, User, Worker

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


class CustomerRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=4, max_length=255)
    phone: Optional[str] = Field(default=None, min_length=8, max_length=20)
    mobile: Optional[str] = Field(default=None, min_length=8, max_length=20)
    password: str = Field(..., min_length=6)
    otp: Optional[str] = None
    preferred_language: str = "en"


class WorkerRegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=4, max_length=255)
    phone: Optional[str] = Field(default=None, min_length=8, max_length=20)
    mobile: Optional[str] = Field(default=None, min_length=8, max_length=20)
    password: str = Field(..., min_length=6)
    city: str = "Hyderabad"
    service_categories: List[str] = Field(default_factory=lambda: ["bike", "food", "parcel"])
    otp: Optional[str] = None
    preferred_language: str = "en"


class LoginRequest(BaseModel):
    identifier: Optional[str] = None  # email or phone
    email: Optional[str] = None
    phone: Optional[str] = None
    mobile: Optional[str] = None
    password: str


class OtpSendRequest(BaseModel):
    identifier: Optional[str] = None
    phone: Optional[str] = None
    mobile: Optional[str] = None
    email: Optional[str] = None


class OtpVerifyRequest(BaseModel):
    identifier: Optional[str] = None
    phone: Optional[str] = None
    mobile: Optional[str] = None
    email: Optional[str] = None
    otp: str = Field(..., min_length=4, max_length=6)


def _extract_contact(req: OtpSendRequest | OtpVerifyRequest) -> str:
    raw = (req.identifier or req.phone or req.mobile or req.email or "").strip()
    if not raw:
        raise HTTPException(status_code=400, detail="Email or mobile number is required")
    return raw.lower() if "@" in raw else raw


def _find_user_by_contact(contact: str, role: str, db: Session) -> Optional[User]:
    if "@" in contact:
        return db.query(User).filter(User.email == contact.lower(), User.role == role).first()
    return db.query(User).filter(User.phone == contact, User.role == role).first()


class RefreshRequest(BaseModel):
    refresh_token: str


def _serialize_user(user: User, db: Session) -> Dict[str, Any]:
    data: Dict[str, Any] = {
        "id": user.id,
        "email": user.email,
        "phone": user.phone,
        "full_name": user.full_name,
        "role": user.role,
        "avatar_url": user.avatar_url,
        "preferred_language": user.preferred_language,
        "is_active": user.is_active,
        "is_phone_verified": user.is_phone_verified,
    }
    if user.role == "customer":
        c = db.query(Customer).filter(Customer.user_id == user.id).first()
        if c:
            data["customer"] = {
                "id": c.id,
                "wallet_balance": c.wallet_balance,
                "default_city": c.default_city,
                "saved_addresses": c.saved_addresses or [],
                "total_bookings": c.total_bookings,
                "rating": c.rating,
            }
    elif user.role == "worker":
        w = db.query(Worker).filter(Worker.user_id == user.id).first()
        if w:
            data["worker"] = {
                "id": w.id,
                "city": w.city,
                "service_categories": w.service_categories or [],
                "verification_status": w.verification_status,
                "is_online": w.is_online,
                "is_available": w.is_available,
                "current_lat": w.current_lat,
                "current_lng": w.current_lng,
                "rating": w.rating,
                "total_trips": w.total_trips,
                "completed_today": w.completed_today,
                "wallet_balance": w.wallet_balance,
                "total_earnings": w.total_earnings,
                "bank_account_masked": mask_sensitive(w.bank_account_number),
                "aadhaar_last4": w.aadhaar_last4,
            }
    elif user.role == "admin":
        a = db.query(AdminUser).filter(AdminUser.user_id == user.id).first()
        if a:
            data["admin"] = {
                "id": a.id,
                "department": a.department,
                "permissions": a.permissions or ["all"],
                "is_super_admin": a.is_super_admin,
            }
    return data


def _build_token_response(user: User, db: Session) -> Dict[str, Any]:
    access_token = create_access_token(user.id, user.role)
    refresh_token = create_refresh_token(user.id, user.role)
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "role": user.role,
        "user": _serialize_user(user, db),
    }


def _authenticate(identifier: str, password: str, expected_role: str, db: Session) -> User:
    ident = identifier.strip().lower()
    user = (
        db.query(User)
        .filter((User.email == ident) | (User.phone == identifier.strip()))
        .first()
    )
    if not user or not verify_password(password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid credentials",
        )
    if user.role != expected_role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"This login portal is only for {expected_role} accounts",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended or inactive",
        )
    return user


# --- Customer Auth ---
@router.post("/customer/register", status_code=status.HTTP_201_CREATED)
def customer_register(req: CustomerRegisterRequest, db: Session = Depends(get_db)):
    email = req.email.strip().lower()
    phone = (req.phone or req.mobile or "").strip()
    if not phone:
        raise HTTPException(status_code=400, detail="Mobile number is required")
    if db.query(User).filter((User.email == email) | (User.phone == phone)).first():
        raise HTTPException(status_code=409, detail="Email or phone already registered")

    otp_verified = False
    if req.otp:
        if not (verify_sandbox_otp(phone, req.otp, role="customer") or verify_sandbox_otp(email, req.otp, role="customer")):
            raise HTTPException(status_code=400, detail="Invalid or expired OTP")
        otp_verified = True

    user = User(
        email=email,
        phone=phone,
        full_name=req.full_name.strip(),
        password_hash=hash_password(req.password),
        role="customer",
        preferred_language=req.preferred_language,
        is_active=True,
        is_phone_verified=otp_verified,
    )
    db.add(user)
    db.flush()

    customer = Customer(user_id=user.id, wallet_balance=500.0, default_city="Hyderabad", saved_addresses=[])
    db.add(customer)
    db.add(
        InsurancePolicy(
            policy_number=f"WO-INS-CUS-{user.id:04d}",
            user_id=user.id,
            holder_type="customer",
            provider_name="WorkOn Protect (Demo Sandbox)",
            plan_name="Ride & Parcel Transit Cover",
            coverage_amount=100000.0,
            status="pending_verification",
            benefits=["Per-ride transit protection (demo pending verification)"],
        )
    )
    db.commit()
    db.refresh(user)
    return _build_token_response(user, db)


@router.post("/customer/login")
def customer_login(req: LoginRequest, db: Session = Depends(get_db)):
    ident = req.identifier or req.email or req.phone or req.mobile
    if not ident:
        raise HTTPException(status_code=400, detail="Email or phone is required")
    user = _authenticate(ident, req.password, "customer", db)
    return _build_token_response(user, db)


@router.post("/customer/send-otp")
def customer_send_otp(req: OtpSendRequest):
    contact = _extract_contact(req)
    code = issue_sandbox_otp(contact, role="customer")
    delivery = deliver_otp(contact, code, role="customer")
    resp: Dict[str, Any] = {
        "sent": True,
        "identifier": contact,
        "phone": contact,
        "mode": delivery["mode"],
        "provider": delivery["provider"],
        "channel": delivery["channel"],
        "delivered_live": delivery["delivered"],
        "expires_in_seconds": 300,
    }
    if not delivery["delivered"]:
        resp["note"] = delivery.get("note", "Sandbox mode: SMS provider key not configured.")
        if settings.OTP_SANDBOX_MODE:
            resp["sandbox_otp"] = code
    return resp


@router.post("/customer/verify-otp")
def customer_verify_otp(req: OtpVerifyRequest, db: Session = Depends(get_db)):
    contact = _extract_contact(req)
    if not verify_sandbox_otp(contact, req.otp, role="customer"):
        raise HTTPException(status_code=400, detail="Invalid or expired OTP")
    user = _find_user_by_contact(contact, "customer", db)
    if not user:
        raise HTTPException(status_code=404, detail="No customer account found with this email or mobile")
    user.is_phone_verified = True
    db.commit()
    return _build_token_response(user, db)


# --- Worker Auth ---
@router.post("/worker/register", status_code=status.HTTP_201_CREATED)
def worker_register(req: WorkerRegisterRequest, db: Session = Depends(get_db)):
    email = req.email.strip().lower()
    phone = (req.phone or req.mobile or "").strip()
    if not phone:
        raise HTTPException(status_code=400, detail="Mobile number is required")
    if db.query(User).filter((User.email == email) | (User.phone == phone)).first():
        raise HTTPException(status_code=409, detail="Email or phone already registered")

    otp_verified = False
    if req.otp:
        if not (verify_sandbox_otp(phone, req.otp, role="worker") or verify_sandbox_otp(email, req.otp, role="worker")):
            raise HTTPException(status_code=400, detail="Invalid or expired OTP")
        otp_verified = True

    user = User(
        email=email,
        phone=phone,
        full_name=req.full_name.strip(),
        password_hash=hash_password(req.password),
        role="worker",
        preferred_language=req.preferred_language,
        is_active=True,
        is_phone_verified=otp_verified,
    )
    db.add(user)
    db.flush()

    worker = Worker(
        user_id=user.id,
        city=req.city,
        service_categories=req.service_categories or ["bike", "food", "parcel"],
        verification_status="pending",
        is_online=False,
        is_available=False,
    )
    db.add(worker)
    db.add(
        InsurancePolicy(
            policy_number=f"WO-INS-WRK-{user.id:04d}",
            user_id=user.id,
            holder_type="worker",
            provider_name="WorkOn Protect (Demo Sandbox)",
            plan_name="Partner Accident & Health Shield",
            coverage_amount=500000.0,
            status="pending_verification",
            benefits=["Activates after admin document verification (demo)"],
        )
    )
    db.commit()
    db.refresh(user)
    return _build_token_response(user, db)


@router.post("/worker/login")
def worker_login(req: LoginRequest, db: Session = Depends(get_db)):
    ident = req.identifier or req.email or req.phone or req.mobile
    if not ident:
        raise HTTPException(status_code=400, detail="Email or phone is required")
    user = _authenticate(ident, req.password, "worker", db)
    return _build_token_response(user, db)


@router.post("/worker/send-otp")
def worker_send_otp(req: OtpSendRequest):
    contact = _extract_contact(req)
    code = issue_sandbox_otp(contact, role="worker")
    delivery = deliver_otp(contact, code, role="worker")
    resp: Dict[str, Any] = {
        "sent": True,
        "identifier": contact,
        "phone": contact,
        "mode": delivery["mode"],
        "provider": delivery["provider"],
        "channel": delivery["channel"],
        "delivered_live": delivery["delivered"],
        "expires_in_seconds": 300,
    }
    if not delivery["delivered"]:
        resp["note"] = delivery.get("note", "Sandbox mode: SMS provider key not configured.")
        if settings.OTP_SANDBOX_MODE:
            resp["sandbox_otp"] = code
    return resp


@router.post("/worker/verify-otp")
def worker_verify_otp(req: OtpVerifyRequest, db: Session = Depends(get_db)):
    contact = _extract_contact(req)
    if not verify_sandbox_otp(contact, req.otp, role="worker"):
        raise HTTPException(status_code=400, detail="Invalid or expired OTP")
    user = _find_user_by_contact(contact, "worker", db)
    if not user:
        raise HTTPException(status_code=404, detail="No worker account found with this email or mobile")
    user.is_phone_verified = True
    db.commit()
    return _build_token_response(user, db)


# --- Admin Auth ---
@router.post("/admin/login")
def admin_login(req: LoginRequest, db: Session = Depends(get_db)):
    ident = req.identifier or req.email or req.phone
    if not ident:
        raise HTTPException(status_code=400, detail="Admin email is required")
    user = _authenticate(ident, req.password, "admin", db)
    admin_prof = db.query(AdminUser).filter(AdminUser.user_id == user.id).first()
    if admin_prof:
        admin_prof.last_login_at = datetime.now(timezone.utc)
        db.commit()
    return _build_token_response(user, db)


# --- Shared Token Endpoints ---
@router.post("/refresh")
def refresh_tokens(req: RefreshRequest, db: Session = Depends(get_db)):
    payload = decode_token(req.refresh_token, expected_type="refresh")
    user_id = payload.get("sub")
    user = db.query(User).filter(User.id == int(user_id)).first() if user_id else None
    if not user or not user.is_active:
        raise HTTPException(status_code=401, detail="Invalid refresh token")
    return _build_token_response(user, db)


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _serialize_user(current_user, db)
