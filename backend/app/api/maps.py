"""Maps, haversine distance, fare estimation, and route geometry API."""
from __future__ import annotations

import math
from typing import Any, Dict, List, Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.database import get_db
from app.db.models import Location, Service, Worker

router = APIRouter(prefix="/api/maps", tags=["Maps & Routing"])


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Compute great-circle distance in kilometers between two GPS points."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = (
        math.sin(dphi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
    )
    return round(2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a)), 2)


def generate_sandbox_waypoints(
    lat1: float, lng1: float, lat2: float, lng2: float, steps: int = 8, curve: float = 0.0
) -> List[Dict[str, float]]:
    """Generate deterministic road-like waypoints between two coordinates."""
    pts: List[Dict[str, float]] = []
    for i in range(steps + 1):
        t = i / steps
        # Gentle sinusoidal curve offset so alternate routes differ visibly
        offset = math.sin(t * math.pi) * curve
        pts.append(
            {
                "lat": round(lat1 + (lat2 - lat1) * t + offset, 6),
                "lng": round(lng1 + (lng2 - lng1) * t - offset * 0.7, 6),
            }
        )
    return pts


def compute_fare(service: Service, distance_km: float, duration_min: int) -> Dict[str, float]:
    raw = service.base_fare + distance_km * service.per_km_rate + duration_min * service.per_min_rate
    total = round(max(service.min_fare, raw), 2)
    commission = round(total * (service.commission_percent / 100.0), 2)
    worker_payout = round(total - commission, 2)
    return {
        "base_fare": round(service.base_fare, 2),
        "distance_charge": round(distance_km * service.per_km_rate, 2),
        "time_charge": round(duration_min * service.per_min_rate, 2),
        "total_fare": total,
        "platform_commission": commission,
        "worker_payout": worker_payout,
    }


def build_route_response(
    pickup_lat: float,
    pickup_lng: float,
    drop_lat: float,
    drop_lng: float,
    service_type: str = "bike",
    db: Optional[Session] = None,
) -> Dict[str, Any]:
    straight_km = max(0.4, haversine_km(pickup_lat, pickup_lng, drop_lat, drop_lng))
    # Approximate Hyderabad urban road factor
    road_km = round(straight_km * 1.28, 2)
    avg_speed_kmph = 26.0 if service_type in ("bike", "quick", "food") else 22.0
    eta_min = max(4, int(round((road_km / avg_speed_kmph) * 60.0)))

    primary_pts = generate_sandbox_waypoints(pickup_lat, pickup_lng, drop_lat, drop_lng, steps=10, curve=0.0025)
    alt_pts = generate_sandbox_waypoints(pickup_lat, pickup_lng, drop_lat, drop_lng, steps=10, curve=-0.0055)

    fare_info = None
    if db is not None:
        svc = db.query(Service).filter(Service.code == service_type).first()
        if svc:
            fare_info = compute_fare(svc, road_km, eta_min)

    return {
        "mode": "sandbox",
        "service_type": service_type,
        "distance_km": road_km,
        "straight_line_km": straight_km,
        "eta_min": eta_min,
        "traffic_level": "moderate (sandbox)",
        "primary_route": {
            "label": "Fastest Route (Sandbox)",
            "distance_km": road_km,
            "eta_min": eta_min,
            "waypoints": primary_pts,
        },
        "alternative_routes": [
            {
                "label": "Less Traffic Alternate (Sandbox)",
                "distance_km": round(road_km * 1.12, 2),
                "eta_min": eta_min + 4,
                "waypoints": alt_pts,
            }
        ],
        "fare": fare_info,
    }


class RouteRequest(BaseModel):
    pickup_lat: float = Field(..., ge=-90, le=90, allow_inf_nan=False)
    pickup_lng: float = Field(..., ge=-180, le=180, allow_inf_nan=False)
    drop_lat: float = Field(..., ge=-90, le=90, allow_inf_nan=False)
    drop_lng: float = Field(..., ge=-180, le=180, allow_inf_nan=False)
    service_type: str = "bike"


class EstimateRequest(BaseModel):
    service_type: str = "bike"
    pickup_lat: float = Field(..., ge=-90, le=90, allow_inf_nan=False)
    pickup_lng: float = Field(..., ge=-180, le=180, allow_inf_nan=False)
    drop_lat: float = Field(..., ge=-90, le=90, allow_inf_nan=False)
    drop_lng: float = Field(..., ge=-180, le=180, allow_inf_nan=False)
    pickup_address: Optional[str] = None
    drop_address: Optional[str] = None


def _sanitize_json_value(val: Any) -> Any:
    if isinstance(val, float) and not math.isfinite(val):
        return str(val)
    if isinstance(val, dict):
        return {k: _sanitize_json_value(v) for k, v in val.items()}
    if isinstance(val, list):
        return [_sanitize_json_value(v) for v in val]
    return val


async def _parse_json_model(request: Request, model_cls):
    try:
        raw = await request.json()
    except Exception:
        raise HTTPException(status_code=422, detail="Invalid JSON request body.")
    try:
        return model_cls.model_validate(raw)
    except ValidationError as exc:
        safe_errors = []
        for err in exc.errors():
            e = {k: _sanitize_json_value(v) for k, v in err.items() if k != "ctx"}
            if "ctx" in err and isinstance(err["ctx"], dict):
                e["ctx"] = {k: str(v) for k, v in err["ctx"].items()}
            safe_errors.append(e)
        raise HTTPException(status_code=422, detail=safe_errors)


async def get_route_request(request: Request) -> RouteRequest:
    return await _parse_json_model(request, RouteRequest)


async def get_estimate_request(request: Request) -> EstimateRequest:
    return await _parse_json_model(request, EstimateRequest)


@router.get("/locations")
def list_popular_locations(
    q: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(Location)
    if q:
        like = f"%{q.strip()}%"
        query = query.filter(
            (Location.name.ilike(like)) | (Location.area.ilike(like)) | (Location.landmark.ilike(like))
        )
    rows = query.order_by(Location.demand_score.desc()).limit(25).all()
    return [
        {
            "id": loc.id,
            "name": loc.name,
            "area": loc.area,
            "city": loc.city,
            "lat": loc.lat,
            "lng": loc.lng,
            "landmark": loc.landmark,
            "demand_score": loc.demand_score,
        }
        for loc in rows
    ]


@router.post("/route")
async def calculate_route(
    req: RouteRequest = Depends(get_route_request),
    db: Session = Depends(get_db),
):
    if settings.GOOGLE_MAPS_API_KEY:
        try:
            url = "https://maps.googleapis.com/maps/api/directions/json"
            params = {
                "origin": f"{req.pickup_lat},{req.pickup_lng}",
                "destination": f"{req.drop_lat},{req.drop_lng}",
                "alternatives": "true",
                "key": settings.GOOGLE_MAPS_API_KEY,
            }
            async with httpx.AsyncClient(timeout=6.0) as client:
                res = await client.get(url, params=params)
                data = res.json()
            if data.get("status") == "OK" and data.get("routes"):
                leg = data["routes"][0]["legs"][0]
                dist_km = round(leg["distance"]["value"] / 1000.0, 2)
                eta_min = max(1, int(round(leg["duration"]["value"] / 60.0)))
                svc = db.query(Service).filter(Service.code == req.service_type).first()
                fare_info = compute_fare(svc, dist_km, eta_min) if svc else None
                return {
                    "mode": "google_maps",
                    "service_type": req.service_type,
                    "distance_km": dist_km,
                    "eta_min": eta_min,
                    "traffic_level": "live",
                    "primary_route": {
                        "label": data["routes"][0].get("summary") or "Fastest Route",
                        "distance_km": dist_km,
                        "eta_min": eta_min,
                        "polyline": data["routes"][0]["overview_polyline"]["points"],
                        "waypoints": generate_sandbox_waypoints(
                            req.pickup_lat, req.pickup_lng, req.drop_lat, req.drop_lng, steps=8
                        ),
                    },
                    "alternative_routes": [],
                    "fare": fare_info,
                }
        except Exception:
            pass
    return build_route_response(
        req.pickup_lat, req.pickup_lng, req.drop_lat, req.drop_lng, req.service_type, db
    )


@router.get("/estimates")
def estimate_all_services(
    pickup_lat: float = Query(...),
    pickup_lng: float = Query(...),
    drop_lat: float = Query(...),
    drop_lng: float = Query(...),
    db: Session = Depends(get_db),
):
    straight_km = max(0.4, haversine_km(pickup_lat, pickup_lng, drop_lat, drop_lng))
    road_km = round(straight_km * 1.28, 2)
    services = db.query(Service).filter(Service.is_active.is_(True)).all()
    if not services:
        raise HTTPException(status_code=404, detail="No active services configured")
    results = []
    for svc in services:
        speed = 26.0 if svc.code in ("bike", "quick", "food") else 22.0
        eta = max(4, int(round((road_km / speed) * 60.0)))
        fare = compute_fare(svc, road_km, eta)
        results.append(
            {
                "service_code": svc.code,
                "name": svc.name,
                "category": svc.category,
                "icon": svc.icon,
                "description": svc.description,
                "distance_km": road_km,
                "eta_min": eta,
                "estimated_wait_min": svc.estimated_wait_min,
                **fare,
            }
        )
    return {
        "mode": "google_maps" if settings.GOOGLE_MAPS_API_KEY else "sandbox",
        "distance_km": road_km,
        "estimates": results,
    }


@router.post("/estimate")
async def estimate_single_route(
    req: EstimateRequest = Depends(get_estimate_request),
    db: Session = Depends(get_db),
):
    svc_code = (req.service_type or "bike").lower()
    straight_km = max(0.4, haversine_km(req.pickup_lat, req.pickup_lng, req.drop_lat, req.drop_lng))
    road_km = round(straight_km * 1.28, 2)
    avg_speed_kmph = 26.0 if svc_code in ("bike", "quick", "food") else 22.0
    duration_min = max(4, int(round((road_km / avg_speed_kmph) * 60.0)))
    mode = "sandbox"

    if settings.GOOGLE_MAPS_API_KEY:
        try:
            url = "https://maps.googleapis.com/maps/api/directions/json"
            params = {
                "origin": f"{req.pickup_lat},{req.pickup_lng}",
                "destination": f"{req.drop_lat},{req.drop_lng}",
                "alternatives": "true",
                "key": settings.GOOGLE_MAPS_API_KEY,
            }
            async with httpx.AsyncClient(timeout=6.0) as client:
                res = await client.get(url, params=params)
                data = res.json()
            if data.get("status") == "OK" and data.get("routes"):
                leg = data["routes"][0]["legs"][0]
                road_km = round(leg["distance"]["value"] / 1000.0, 2)
                duration_min = max(1, int(round(leg["duration"]["value"] / 60.0)))
                mode = "live"
        except Exception:
            pass

    svc = db.query(Service).filter(Service.code == svc_code).first()
    if svc:
        fare_info = compute_fare(svc, road_km, duration_min)
    else:
        base_f = 25.0
        dist_charge = round(road_km * 8.0, 2)
        time_charge = round(duration_min * 1.0, 2)
        total_f = round(max(29.0, base_f + dist_charge + time_charge), 2)
        comm = round(total_f * 0.15, 2)
        fare_info = {
            "base_fare": base_f,
            "distance_charge": dist_charge,
            "time_charge": time_charge,
            "total_fare": total_f,
            "platform_commission": comm,
            "worker_payout": round(total_f - comm, 2),
        }

    workers = (
        db.query(Worker)
        .filter(Worker.verification_status == "approved", Worker.is_online.is_(True))
        .all()
    )
    nearby_workers_count = sum(
        1
        for w in workers
        if not (w.service_categories or []) or svc_code in (w.service_categories or [])
    )

    primary_pts = generate_sandbox_waypoints(
        req.pickup_lat, req.pickup_lng, req.drop_lat, req.drop_lng, steps=10, curve=0.0025
    )
    alt_pts = generate_sandbox_waypoints(
        req.pickup_lat, req.pickup_lng, req.drop_lat, req.drop_lng, steps=10, curve=-0.0055
    )

    return {
        "distance_km": road_km,
        "duration_min": duration_min,
        "base_fare": fare_info["base_fare"],
        "distance_fare": round(fare_info["distance_charge"] + fare_info["time_charge"], 2),
        "total_fare": fare_info["total_fare"],
        "worker_earning": fare_info["worker_payout"],
        "platform_fee": fare_info["platform_commission"],
        "mode": mode,
        "polyline": primary_pts,
        "alternative_routes": [
            {
                "name": "Less Traffic Alternate",
                "distance_km": round(road_km * 1.12, 2),
                "duration_min": duration_min + 4,
                "traffic_level": "moderate",
                "polyline": alt_pts,
            }
        ],
        "nearby_workers_count": nearby_workers_count,
        "currency": "INR",
    }
