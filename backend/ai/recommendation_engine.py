"""Recommendation engine ranking restaurants, services, and worker jobs from DB rows."""

from __future__ import annotations

from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.db.models import Booking, MenuItem, Product, Restaurant, Service, Worker
from ai.route_assistant import haversine_km


def rank_restaurants(
    db: Session,
    query: Optional[str] = None,
    cuisine: Optional[str] = None,
    budget: Optional[float] = None,
    veg_only: bool = False,
    max_delivery_min: Optional[int] = None,
    user_lat: Optional[float] = None,
    user_lng: Optional[float] = None,
    limit: int = 5,
) -> List[Dict[str, Any]]:
    """Query and score open restaurants matching customer preferences."""
    rows = db.query(Restaurant).filter(Restaurant.is_open.is_(True)).all()
    if veg_only:
        rows = [r for r in rows if r.is_pure_veg]
    if max_delivery_min is not None:
        rows = [r for r in rows if r.delivery_time_min <= max_delivery_min]
    if budget is not None:
        # avg_price_for_two is for 2 people; allow generous filter for single-meal budget
        rows = [r for r in rows if (r.avg_price_for_two / 2.0) <= budget * 1.15 or r.avg_price_for_two <= budget]

    q_low = (query or "").strip().lower()
    c_low = (cuisine or "").strip().lower()
    keywords = [k for k in {c_low, *q_low.split()} if len(k) >= 3 and k not in {"the", "for", "and", "near", "nearby", "with", "under", "food", "restaurant", "restaurants", "chupinchu", "kavali", "naaku", "dikhao", "mujhe", "chahiye"}]

    scored: List[tuple[float, Dict[str, Any]]] = []
    for r in rows:
        score = r.rating * 18.0
        menu_items = db.query(MenuItem).filter(
            MenuItem.restaurant_id == r.id, MenuItem.is_available.is_(True)
        ).all()
        matching_items = []
        haystack = f"{r.name} {r.cuisine} {r.category} {r.area}".lower()

        if c_low and c_low in haystack:
            score += 35.0
        for kw in keywords:
            if kw in haystack:
                score += 12.0

        for item in menu_items:
            if veg_only and not item.is_veg:
                continue
            if budget is not None and item.price > budget:
                continue
            item_text = f"{item.name} {item.category} {item.description}".lower()
            if (c_low and c_low in item_text) or any(kw in item_text for kw in keywords):
                matching_items.append({
                    "id": item.id,
                    "name": item.name,
                    "price": item.price,
                    "is_veg": item.is_veg,
                    "rating": item.rating,
                    "is_bestseller": item.is_bestseller,
                })
                score += 6.0

        # Prefer fast delivery
        score += max(0.0, (45 - r.delivery_time_min) * 0.8)

        dist_km = None
        if user_lat is not None and user_lng is not None:
            dist_km = round(haversine_km(user_lat, user_lng, r.lat, r.lng), 2)
            score += max(0.0, (10.0 - dist_km) * 2.0)

        # If no specific keyword matched, still keep top-rated items as highlights
        if not matching_items:
            top_items = sorted(menu_items, key=lambda x: (x.is_bestseller, x.rating), reverse=True)[:3]
            matching_items = [
                {
                    "id": item.id,
                    "name": item.name,
                    "price": item.price,
                    "is_veg": item.is_veg,
                    "rating": item.rating,
                    "is_bestseller": item.is_bestseller,
                }
                for item in top_items
                if (not veg_only or item.is_veg) and (budget is None or item.price <= budget)
            ]

        scored.append((
            score,
            {
                "id": r.id,
                "name": r.name,
                "cuisine": r.cuisine,
                "category": r.category,
                "area": r.area,
                "rating": r.rating,
                "delivery_time_min": r.delivery_time_min,
                "avg_price_for_two": r.avg_price_for_two,
                "is_pure_veg": r.is_pure_veg,
                "offer_text": r.offer_text,
                "distance_km": dist_km,
                "lat": r.lat,
                "lng": r.lng,
                "recommended_items": matching_items[:3],
                "match_score": round(score, 1),
            },
        ))

    scored.sort(key=lambda x: x[0], reverse=True)
    return [item for _, item in scored[:limit]]


def recommend_products(
    db: Session,
    store_type: Optional[str] = None,
    query: Optional[str] = None,
    budget: Optional[float] = None,
    veg_only: bool = False,
    limit: int = 6,
) -> List[Dict[str, Any]]:
    """Rank available quick-commerce / grocery products."""
    q = db.query(Product).filter(Product.is_available.is_(True), Product.stock_qty > 0)
    if store_type in ("quick", "grocery"):
        q = q.filter(Product.store_type == store_type)
    if veg_only:
        q = q.filter(Product.is_veg.is_(True))
    if budget is not None:
        q = q.filter(Product.price <= budget)

    rows = q.all()
    q_low = (query or "").strip().lower()
    keywords = [k for k in q_low.split() if len(k) >= 3]

    scored: List[tuple[float, Dict[str, Any]]] = []
    for p in rows:
        hay = f"{p.name} {p.category} {p.description}".lower()
        score = 10.0 + max(0.0, (p.mrp - p.price) * 0.2)
        for kw in keywords:
            if kw in hay:
                score += 20.0
        scored.append((
            score,
            {
                "id": p.id,
                "name": p.name,
                "store_type": p.store_type,
                "category": p.category,
                "unit": p.unit,
                "price": p.price,
                "mrp": p.mrp,
                "delivery_time_min": p.delivery_time_min,
                "stock_qty": p.stock_qty,
            },
        ))
    scored.sort(key=lambda x: x[0], reverse=True)
    return [item for _, item in scored[:limit]]


def recommend_services(
    db: Session,
    passengers: Optional[int] = None,
    category: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Recommend active platform services tailored to passenger count or category."""
    q = db.query(Service).filter(Service.is_active.is_(True))
    if category in ("ride", "delivery"):
        q = q.filter(Service.category == category)
    rows = q.all()
    results = []
    for s in rows:
        if passengers and s.category == "ride":
            if passengers >= 4 and s.code == "bike":
                continue
        results.append({
            "code": s.code,
            "name": s.name,
            "category": s.category,
            "base_fare": s.base_fare,
            "per_km_rate": s.per_km_rate,
            "min_fare": s.min_fare,
            "estimated_wait_min": s.estimated_wait_min,
        })
    return results


def rank_worker_jobs(
    db: Session,
    worker: Worker,
    limit: int = 5,
) -> List[Dict[str, Any]]:
    """Rank open/pending bookings near a worker matching their service categories."""
    categories = set(worker.service_categories or [])
    bookings = (
        db.query(Booking)
        .filter(Booking.status.in_(["pending", "offered"]))
        .order_by(Booking.created_at.desc())
        .limit(50)
        .all()
    )
    w_lat = worker.current_lat or 17.4401
    w_lng = worker.current_lng or 78.3489

    scored: List[tuple[float, Dict[str, Any]]] = []
    for b in bookings:
        if categories and b.service_type not in categories:
            continue
        pickup_dist = round(haversine_km(w_lat, w_lng, b.pickup_lat, b.pickup_lng), 2)
        est_payout = b.worker_payout if b.worker_payout > 0 else round(max(25.0, b.total_fare * 0.85), 2)
        # Higher payout & shorter pickup distance score higher
        score = est_payout * 1.2 - pickup_dist * 8.0
        scored.append((
            score,
            {
                "booking_id": b.id,
                "booking_code": b.booking_code,
                "service_type": b.service_type,
                "status": b.status,
                "pickup_address": b.pickup_address,
                "drop_address": b.drop_address,
                "pickup_distance_km": pickup_dist,
                "trip_distance_km": b.distance_km,
                "estimated_payout": round(est_payout, 2),
                "total_fare": b.total_fare,
                "payment_method": b.payment_method,
            },
        ))

    scored.sort(key=lambda x: x[0], reverse=True)
    return [item for _, item in scored[:limit]]
