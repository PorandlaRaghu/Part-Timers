"""Insurance policies, claims, emergency SOS & accident reporting API."""
from __future__ import annotations

import secrets
import shutil
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import get_current_user
from app.db.database import get_db
from app.db.models import (
    AccidentReport,
    InsuranceClaim,
    InsurancePolicy,
    Notification,
    User,
)
from app.ws.manager import ws_manager

router = APIRouter(prefix="/api/insurance", tags=["Insurance & Safety"])


class CreateClaimRequest(BaseModel):
    policy_id: int
    booking_id: Optional[int] = None
    claim_type: str = "accident"  # medical | accident | vehicle | parcel_loss
    description: str = Field(..., min_length=5)
    claimed_amount: float = Field(..., gt=0)


@router.get("/policies")
def list_my_policies(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(InsurancePolicy)
        .filter(InsurancePolicy.user_id == current_user.id)
        .order_by(InsurancePolicy.created_at.desc())
        .all()
    )
    return [
        {
            "id": p.id,
            "policy_number": p.policy_number,
            "holder_type": p.holder_type,
            "provider_name": p.provider_name,
            "plan_name": p.plan_name,
            "coverage_amount": p.coverage_amount,
            "premium_amount": p.premium_amount,
            "status": p.status,
            "valid_from": p.valid_from,
            "valid_until": p.valid_until,
            "benefits": p.benefits or [],
            "disclaimer": "Demo/pending policy status — subject to licensed insurer verification in production.",
        }
        for p in rows
    ]


@router.get("/claims")
def list_my_claims(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(InsuranceClaim)
        .filter(InsuranceClaim.user_id == current_user.id)
        .order_by(InsuranceClaim.created_at.desc())
        .all()
    )
    return [
        {
            "id": c.id,
            "claim_code": c.claim_code,
            "policy_id": c.policy_id,
            "booking_id": c.booking_id,
            "claim_type": c.claim_type,
            "description": c.description,
            "claimed_amount": c.claimed_amount,
            "approved_amount": c.approved_amount,
            "status": c.status,
            "admin_note": c.admin_note,
            "created_at": c.created_at.isoformat() if c.created_at else None,
        }
        for c in rows
    ]


@router.post("/claims", status_code=status.HTTP_201_CREATED)
def create_claim(
    req: CreateClaimRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    policy = (
        db.query(InsurancePolicy)
        .filter(InsurancePolicy.id == req.policy_id, InsurancePolicy.user_id == current_user.id)
        .first()
    )
    if not policy:
        raise HTTPException(status_code=404, detail="Insurance policy not found")

    claim = InsuranceClaim(
        claim_code=f"CLM-{secrets.randbelow(89999) + 10000}",
        policy_id=policy.id,
        user_id=current_user.id,
        booking_id=req.booking_id,
        claim_type=req.claim_type,
        description=req.description,
        claimed_amount=round(req.claimed_amount, 2),
        status="submitted",
    )
    db.add(claim)
    db.commit()
    db.refresh(claim)
    return {
        "id": claim.id,
        "claim_code": claim.claim_code,
        "status": claim.status,
        "claimed_amount": claim.claimed_amount,
    }


@router.get("/accident-reports")
def list_my_accident_reports(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(AccidentReport)
        .filter(AccidentReport.reporter_user_id == current_user.id)
        .order_by(AccidentReport.created_at.desc())
        .all()
    )
    return [
        {
            "id": a.id,
            "report_code": a.report_code,
            "booking_id": a.booking_id,
            "severity": a.severity,
            "location_text": a.location_text,
            "lat": a.lat,
            "lng": a.lng,
            "description": a.description,
            "photo_path": a.photo_path,
            "sos_triggered": a.sos_triggered,
            "ambulance_needed": a.ambulance_needed,
            "police_notified": a.police_notified,
            "status": a.status,
            "admin_note": a.admin_note,
            "created_at": a.created_at.isoformat() if a.created_at else None,
        }
        for a in rows
    ]


@router.post("/accident-reports", status_code=status.HTTP_201_CREATED)
async def create_accident_report(
    severity: str = Form("high"),
    location_text: str = Form(...),
    description: str = Form(...),
    booking_id: Optional[int] = Form(default=None),
    lat: Optional[float] = Form(default=None),
    lng: Optional[float] = Form(default=None),
    sos_triggered: bool = Form(default=True),
    ambulance_needed: bool = Form(default=False),
    police_notified: bool = Form(default=False),
    photo: Optional[UploadFile] = File(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    photo_path = None
    if photo and photo.filename:
        safe_ext = photo.filename.split(".")[-1][:8].lower()
        if safe_ext not in ("jpg", "jpeg", "png", "webp"):
            raise HTTPException(status_code=400, detail="Unsupported photo file type")
        dest_name = f"accident_{uuid.uuid4().hex[:10]}.{safe_ext}"
        dest = settings.UPLOAD_DIR / "accidents" / dest_name
        with dest.open("wb") as out:
            shutil.copyfileobj(photo.file, out)
        photo_path = f"/uploads/accidents/{dest_name}"

    report = AccidentReport(
        report_code=f"SOS-{secrets.randbelow(89999) + 10000}",
        reporter_user_id=current_user.id,
        reporter_role=current_user.role,
        booking_id=booking_id,
        severity=severity,
        location_text=location_text,
        lat=lat,
        lng=lng,
        description=description,
        photo_path=photo_path,
        sos_triggered=sos_triggered,
        ambulance_needed=ambulance_needed,
        police_notified=police_notified,
        status="open",
    )
    db.add(report)
    db.flush()

    admins = db.query(User).filter(User.role == "admin").all()
    for admin in admins:
        db.add(
            Notification(
                user_id=admin.id,
                title=f"SOS Alert ({report.report_code})",
                message=f"{severity.upper()} incident reported at {location_text} by {current_user.full_name}.",
                category="safety",
                meta={"report_id": report.id, "booking_id": booking_id},
            )
        )
    db.commit()
    db.refresh(report)

    await ws_manager.broadcast_admin(
        {
            "event": "accident_sos_alert",
            "report_id": report.id,
            "report_code": report.report_code,
            "severity": report.severity,
            "location_text": report.location_text,
        }
    )
    return {
        "id": report.id,
        "report_code": report.report_code,
        "status": report.status,
        "sos_triggered": report.sos_triggered,
        "photo_path": report.photo_path,
    }
