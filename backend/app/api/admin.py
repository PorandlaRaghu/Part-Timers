"""Admin Command Center API — strictly protected by require_admin RBAC."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.api.bookings import serialize_booking
from app.core.security import mask_sensitive, require_admin
from app.db.database import get_db
from app.db.models import (
    AccidentReport,
    Booking,
    Complaint,
    Customer,
    Incentive,
    InsuranceClaim,
    InsurancePolicy,
    MenuItem,
    Notification,
    Payment,
    PlatformSetting,
    Product,
    Restaurant,
    Review,
    Service,
    User,
    Worker,
    WorkerDocument,
)

router = APIRouter(prefix="/api/admin", tags=["Admin Command Center"])


class WorkerStatusAction(BaseModel):
    action: str  # approve | reject | suspend
    note: Optional[str] = None


class DocumentReviewAction(BaseModel):
    status: str  # approved | rejected
    note: Optional[str] = None


class ServiceUpdateRequest(BaseModel):
    base_fare: Optional[float] = None
    per_km_rate: Optional[float] = None
    per_min_rate: Optional[float] = None
    min_fare: Optional[float] = None
    commission_percent: Optional[float] = None
    is_active: Optional[bool] = None


class RestaurantCreateRequest(BaseModel):
    name: str
    cuisine: str
    category: str = "Biryani"
    area: str = "Madhapur"
    address: str
    lat: float = 17.4472
    lng: float = 78.3890
    delivery_time_min: int = 25
    avg_price_for_two: float = 400.0
    is_pure_veg: bool = False


class ProductCreateRequest(BaseModel):
    sku: str
    name: str
    store_type: str = "grocery"
    category: str
    unit: str = "1 pc"
    price: float
    mrp: float
    stock_qty: int = 50
    delivery_time_min: int = 12


class IncentiveUpdateRequest(BaseModel):
    title: Optional[str] = None
    min_orders: Optional[int] = None
    max_orders: Optional[int] = None
    bonus_amount: Optional[float] = None
    multiplier: Optional[float] = None
    is_active: Optional[bool] = None


class ClaimUpdateRequest(BaseModel):
    status: str
    approved_amount: Optional[float] = None
    admin_note: Optional[str] = None


class AccidentUpdateRequest(BaseModel):
    status: str
    admin_note: Optional[str] = None


class ComplaintUpdateRequest(BaseModel):
    status: str
    resolution_note: Optional[str] = None


class PlatformSettingUpdate(BaseModel):
    key: str
    value: str


@router.get("/dashboard")
def admin_dashboard(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    total_customers = db.query(Customer).count()
    total_workers = db.query(Worker).count()
    verified_workers = db.query(Worker).filter(Worker.verification_status == "approved").count()
    pending_workers = db.query(Worker).filter(Worker.verification_status == "pending").count()
    online_workers = db.query(Worker).filter(Worker.is_online.is_(True)).count()

    total_bookings = db.query(Booking).count()
    active_bookings = (
        db.query(Booking)
        .filter(Booking.status.in_(["pending", "offered", "accepted", "reached_pickup", "picked_up", "in_transit", "reached_customer"]))
        .count()
    )
    completed_bookings = db.query(Booking).filter(Booking.status == "completed").count()
    cancelled_bookings = db.query(Booking).filter(Booking.status == "cancelled").count()

    total_revenue = db.query(func.coalesce(func.sum(Booking.total_fare), 0.0)).filter(Booking.status == "completed").scalar() or 0.0
    total_payouts = db.query(func.coalesce(func.sum(Booking.worker_payout), 0.0)).filter(Booking.status == "completed").scalar() or 0.0
    platform_commission = db.query(func.coalesce(func.sum(Booking.platform_commission), 0.0)).filter(Booking.status == "completed").scalar() or 0.0

    service_breakdown_rows = (
        db.query(Booking.service_type, func.count(Booking.id))
        .group_by(Booking.service_type)
        .all()
    )
    service_breakdown = [{"service": s, "count": c} for s, c in service_breakdown_rows]

    return {
        "kpis": {
            "total_customers": total_customers,
            "total_workers": total_workers,
            "verified_workers": verified_workers,
            "pending_workers": pending_workers,
            "online_workers": online_workers,
            "total_bookings": total_bookings,
            "active_bookings": active_bookings,
            "completed_bookings": completed_bookings,
            "cancelled_bookings": cancelled_bookings,
            "total_revenue": round(float(total_revenue), 2),
            "total_payouts": round(float(total_payouts), 2),
            "platform_commission": round(float(platform_commission), 2),
            "open_complaints": db.query(Complaint).filter(Complaint.status.in_(["open", "in_progress"])).count(),
            "open_accidents": db.query(AccidentReport).filter(AccidentReport.status != "resolved").count(),
            "pending_claims": db.query(InsuranceClaim).filter(InsuranceClaim.status.in_(["submitted", "under_review"])).count(),
            "total_policies": db.query(InsurancePolicy).count(),
        },
        "service_breakdown": service_breakdown,
    }


@router.get("/customers")
def list_customers(
    q: Optional[str] = Query(default=None),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = db.query(Customer, User).join(User, Customer.user_id == User.id)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter((User.full_name.ilike(like)) | (User.email.ilike(like)) | (User.phone.ilike(like)))
    rows = query.order_by(Customer.created_at.desc()).all()
    return [
        {
            "id": c.id,
            "user_id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "phone": u.phone,
            "wallet_balance": c.wallet_balance,
            "default_city": c.default_city,
            "total_bookings": c.total_bookings,
            "rating": c.rating,
            "is_active": u.is_active,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        }
        for c, u in rows
    ]


@router.post("/customers/{user_id}/toggle-active")
def toggle_customer_active(
    user_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    u = db.query(User).filter(User.id == user_id, User.role == "customer").first()
    if not u:
        raise HTTPException(status_code=404, detail="Customer not found")
    u.is_active = not u.is_active
    db.commit()
    return {"user_id": u.id, "is_active": u.is_active}


@router.get("/workers")
def list_workers(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = db.query(Worker, User).join(User, Worker.user_id == User.id)
    if status_filter:
        query = query.filter(Worker.verification_status == status_filter)
    rows = query.order_by(Worker.created_at.desc()).all()
    result = []
    for w, u in rows:
        docs = db.query(WorkerDocument).filter(WorkerDocument.worker_id == w.id).all()
        result.append(
            {
                "id": w.id,
                "user_id": u.id,
                "full_name": u.full_name,
                "email": u.email,
                "phone": u.phone,
                "city": w.city,
                "service_categories": w.service_categories or [],
                "verification_status": w.verification_status,
                "verification_note": w.verification_note,
                "is_online": w.is_online,
                "is_available": w.is_available,
                "is_active": u.is_active,
                "current_lat": w.current_lat,
                "current_lng": w.current_lng,
                "rating": w.rating,
                "total_trips": w.total_trips,
                "completed_today": w.completed_today,
                "wallet_balance": w.wallet_balance,
                "total_earnings": w.total_earnings,
                "bank_account_masked": mask_sensitive(w.bank_account_number),
                "aadhaar_last4": w.aadhaar_last4,
                "documents": [
                    {
                        "id": d.id,
                        "doc_type": d.doc_type,
                        "doc_number_masked": d.doc_number_masked,
                        "file_name": d.file_name,
                        "status": d.status,
                        "reviewer_note": d.reviewer_note,
                    }
                    for d in docs
                ],
            }
        )
    return result


@router.post("/workers/{worker_id}/verify")
def verify_worker(
    worker_id: int,
    req: WorkerStatusAction,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    w = db.query(Worker).filter(Worker.id == worker_id).first()
    if not w:
        raise HTTPException(status_code=404, detail="Worker not found")
    action_map = {"approve": "approved", "reject": "rejected", "suspend": "suspended"}
    if req.action not in action_map:
        raise HTTPException(status_code=400, detail="action must be approve, reject, or suspend")
    w.verification_status = action_map[req.action]
    w.verification_note = req.note
    if req.action in ("reject", "suspend"):
        w.is_online = False
        w.is_available = False
    db.add(
        Notification(
            user_id=w.user_id,
            title=f"Verification Update: {w.verification_status.upper()}",
            message=req.note or f"Your partner account status is now {w.verification_status}.",
            category="system",
        )
    )
    db.commit()
    return {"worker_id": w.id, "verification_status": w.verification_status}


@router.post("/documents/{doc_id}/review")
def review_document(
    doc_id: int,
    req: DocumentReviewAction,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    doc = db.query(WorkerDocument).filter(WorkerDocument.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    if req.status not in ("approved", "rejected"):
        raise HTTPException(status_code=400, detail="status must be approved or rejected")
    doc.status = req.status
    doc.reviewer_note = req.note
    doc.reviewed_by_user_id = admin.id
    doc.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    return {"id": doc.id, "status": doc.status}


@router.get("/bookings")
def admin_list_bookings(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    service_type: Optional[str] = Query(default=None),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(Booking)
    if status_filter:
        q = q.filter(Booking.status == status_filter)
    if service_type:
        q = q.filter(Booking.service_type == service_type)
    rows = q.order_by(Booking.created_at.desc()).limit(100).all()
    return [serialize_booking(b, db, include_otp=False) for b in rows]


@router.get("/services")
def admin_list_services(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(Service).all()
    return [
        {
            "id": s.id,
            "code": s.code,
            "name": s.name,
            "category": s.category,
            "base_fare": s.base_fare,
            "per_km_rate": s.per_km_rate,
            "per_min_rate": s.per_min_rate,
            "min_fare": s.min_fare,
            "commission_percent": s.commission_percent,
            "is_active": s.is_active,
        }
        for s in rows
    ]


@router.put("/services/{service_id}")
def admin_update_service(
    service_id: int,
    req: ServiceUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    s = db.query(Service).filter(Service.id == service_id).first()
    if not s:
        raise HTTPException(status_code=404, detail="Service not found")
    for field in ("base_fare", "per_km_rate", "per_min_rate", "min_fare", "commission_percent", "is_active"):
        val = getattr(req, field)
        if val is not None:
            setattr(s, field, val)
    db.commit()
    return {"id": s.id, "code": s.code, "base_fare": s.base_fare, "per_km_rate": s.per_km_rate, "is_active": s.is_active}


@router.post("/restaurants")
def admin_create_restaurant(
    req: RestaurantCreateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    r = Restaurant(**req.model_dump())
    db.add(r)
    db.commit()
    db.refresh(r)
    return {"id": r.id, "name": r.name}


@router.post("/products")
def admin_create_product(
    req: ProductCreateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    p = Product(**req.model_dump())
    db.add(p)
    db.commit()
    db.refresh(p)
    return {"id": p.id, "name": p.name, "sku": p.sku}


@router.get("/incentives")
def admin_list_incentives(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(Incentive).order_by(Incentive.incentive_type.asc(), Incentive.min_orders.asc()).all()
    return [
        {
            "id": i.id,
            "code": i.code,
            "title": i.title,
            "incentive_type": i.incentive_type,
            "min_orders": i.min_orders,
            "max_orders": i.max_orders,
            "bonus_amount": i.bonus_amount,
            "multiplier": i.multiplier,
            "day_of_week": i.day_of_week,
            "is_active": i.is_active,
        }
        for i in rows
    ]


@router.put("/incentives/{incentive_id}")
def admin_update_incentive(
    incentive_id: int,
    req: IncentiveUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    inc = db.query(Incentive).filter(Incentive.id == incentive_id).first()
    if not inc:
        raise HTTPException(status_code=404, detail="Incentive not found")
    for field in ("title", "min_orders", "max_orders", "bonus_amount", "multiplier", "is_active"):
        val = getattr(req, field)
        if val is not None:
            setattr(inc, field, val)
    db.commit()
    return {"id": inc.id, "title": inc.title, "bonus_amount": inc.bonus_amount, "multiplier": inc.multiplier}


@router.get("/insurance")
def admin_insurance_overview(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    policies = db.query(InsurancePolicy).all()
    claims = db.query(InsuranceClaim).order_by(InsuranceClaim.created_at.desc()).all()
    accidents = db.query(AccidentReport).order_by(AccidentReport.created_at.desc()).all()
    return {
        "policies": [
            {
                "id": p.id,
                "policy_number": p.policy_number,
                "holder_type": p.holder_type,
                "plan_name": p.plan_name,
                "coverage_amount": p.coverage_amount,
                "status": p.status,
            }
            for p in policies
        ],
        "claims": [
            {
                "id": c.id,
                "claim_code": c.claim_code,
                "claim_type": c.claim_type,
                "claimed_amount": c.claimed_amount,
                "approved_amount": c.approved_amount,
                "status": c.status,
                "description": c.description,
                "admin_note": c.admin_note,
            }
            for c in claims
        ],
        "accident_reports": [
            {
                "id": a.id,
                "report_code": a.report_code,
                "severity": a.severity,
                "location_text": a.location_text,
                "description": a.description,
                "photo_path": a.photo_path,
                "sos_triggered": a.sos_triggered,
                "status": a.status,
                "admin_note": a.admin_note,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in accidents
        ],
    }


@router.put("/insurance/claims/{claim_id}")
def admin_update_claim(
    claim_id: int,
    req: ClaimUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    c = db.query(InsuranceClaim).filter(InsuranceClaim.id == claim_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Claim not found")
    c.status = req.status
    if req.approved_amount is not None:
        c.approved_amount = req.approved_amount
    if req.admin_note is not None:
        c.admin_note = req.admin_note
    db.commit()
    return {"id": c.id, "status": c.status}


@router.put("/insurance/accidents/{report_id}")
def admin_update_accident(
    report_id: int,
    req: AccidentUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    a = db.query(AccidentReport).filter(AccidentReport.id == report_id).first()
    if not a:
        raise HTTPException(status_code=404, detail="Accident report not found")
    a.status = req.status
    if req.admin_note is not None:
        a.admin_note = req.admin_note
    db.commit()
    return {"id": a.id, "status": a.status}


@router.get("/payments")
def admin_list_payments(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(Payment).order_by(Payment.created_at.desc()).limit(100).all()
    return [
        {
            "id": p.id,
            "booking_id": p.booking_id,
            "user_id": p.user_id,
            "amount": p.amount,
            "method": p.method,
            "payment_type": p.payment_type,
            "status": p.status,
            "gateway": p.gateway,
            "gateway_payment_id": p.gateway_payment_id,
            "created_at": p.created_at.isoformat() if p.created_at else None,
        }
        for p in rows
    ]


@router.post("/payments/{payment_id}/refund")
def admin_refund_payment(
    payment_id: int,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    p = db.query(Payment).filter(Payment.id == payment_id).first()
    if not p:
        raise HTTPException(status_code=404, detail="Payment not found")
    p.status = "refunded"
    db.commit()
    return {"id": p.id, "status": "refunded"}


@router.get("/complaints")
def admin_list_complaints(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(Complaint).order_by(Complaint.created_at.desc()).all()
    reviews = db.query(Review).order_by(Review.created_at.desc()).limit(50).all()
    return {
        "complaints": [
            {
                "id": c.id,
                "ticket_code": c.ticket_code,
                "user_role": c.user_role,
                "booking_id": c.booking_id,
                "category": c.category,
                "subject": c.subject,
                "description": c.description,
                "priority": c.priority,
                "status": c.status,
                "resolution_note": c.resolution_note,
                "created_at": c.created_at.isoformat() if c.created_at else None,
            }
            for c in rows
        ],
        "reviews": [
            {
                "id": r.id,
                "booking_id": r.booking_id,
                "target_type": r.target_type,
                "rating": r.rating,
                "comment": r.comment,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in reviews
        ],
    }


@router.put("/complaints/{complaint_id}")
def admin_update_complaint(
    complaint_id: int,
    req: ComplaintUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    c = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Complaint not found")
    c.status = req.status
    if req.resolution_note is not None:
        c.resolution_note = req.resolution_note
    db.commit()
    return {"id": c.id, "status": c.status}


@router.get("/settings")
def admin_get_settings(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    rows = db.query(PlatformSetting).all()
    return [{"key": s.key, "value": s.value, "description": s.description} for s in rows]


@router.put("/settings")
def admin_update_setting(
    req: PlatformSettingUpdate,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    s = db.query(PlatformSetting).filter(PlatformSetting.key == req.key).first()
    if s:
        s.value = req.value
    else:
        s = PlatformSetting(key=req.key, value=req.value, description="")
        db.add(s)
    db.commit()
    return {"key": s.key, "value": s.value}
