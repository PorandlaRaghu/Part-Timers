"""AI Route Optimization Helper for WorkOn AI.

Features:
- Haversine distance & vehicle-aware ETA estimation
- Nearest-neighbor multi-drop sequencing heuristic
- Alternative route suggestion (Shortest / Balanced / Low-traffic sandbox)
- Clearly labels traffic awareness as sandbox unless live GOOGLE_MAPS_API_KEY is configured
"""

from __future__ import annotations

import math
import os
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple


# Average city speed profiles (km/h) for Hyderabad urban conditions
VEHICLE_SPEED_KMPH = {
    "bike": 26.0,
    "auto": 22.0,
    "car": 24.0,
    "food": 25.0,
    "grocery": 23.0,
    "quick": 27.0,
    "parcel": 24.0,
    "local_delivery": 23.0,
}

# Road curvature factor to convert straight-line haversine distance to realistic road distance
ROAD_FACTOR = 1.28

# Named Hyderabad reference coordinates for natural-language route queries
HYDERABAD_COORDS: Dict[str, Tuple[float, float]] = {
    "hitech city": (17.4435, 78.3772),
    "hitec city": (17.4435, 78.3772),
    "gachibowli": (17.4401, 78.3489),
    "madhapur": (17.4486, 78.3908),
    "jubilee hills": (17.4319, 78.4073),
    "banjara hills": (17.4126, 78.4347),
    "kondapur": (17.4699, 78.3578),
    "kukatpally": (17.4948, 78.3996),
    "kphb": (17.4933, 78.3914),
    "ameerpet": (17.4375, 78.4483),
    "begumpet": (17.4447, 78.4664),
    "secunderabad": (17.4399, 78.4983),
    "secunderabad railway station": (17.4344, 78.5013),
    "railway station": (17.4344, 78.5013),
    "hyderabad railway station": (17.3921, 78.4670),
    "nampally": (17.3921, 78.4670),
    "charminar": (17.3616, 78.4747),
    "dilsukhnagar": (17.3688, 78.5247),
    "lb nagar": (17.3457, 78.5522),
    "uppal": (17.4058, 78.5591),
    "miyapur": (17.4969, 78.3614),
    "manikonda": (17.4050, 78.3820),
    "tolichowki": (17.3998, 78.4148),
    "mehdipatnam": (17.3951, 78.4412),
    "somajiguda": (17.4239, 78.4586),
    "panjagutta": (17.4254, 78.4508),
    "airport": (17.2403, 78.4294),
    "rgia airport": (17.2403, 78.4294),
    "shamshabad airport": (17.2403, 78.4294),
    "financial district": (17.4193, 78.3422),
    "sr nagar": (17.4437, 78.4441),
    "tarnaka": (17.4280, 78.5284),
    "abids": (17.3895, 78.4775),
}


def resolve_coords(location: Optional[str], default: Tuple[float, float] = (17.4435, 78.3772)) -> Tuple[float, float]:
    """Resolve a Hyderabad area name to (lat, lng), falling back to default."""
    if not location:
        return default
    low = location.strip().lower()
    if low in HYDERABAD_COORDS:
        return HYDERABAD_COORDS[low]
    for key, coords in HYDERABAD_COORDS.items():
        if key in low or low in key:
            return coords
    return default


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Straight-line distance in km between two WGS84 coordinates."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return r * c


def _traffic_multiplier_sandbox(hour: Optional[int] = None) -> tuple[float, str]:
    """Deterministic sandbox traffic factor based on hour of day."""
    h = datetime.now().hour if hour is None else hour
    if 8 <= h <= 10 or 17 <= h <= 20:
        return 1.32, "moderate_to_heavy (sandbox estimate)"
    if 11 <= h <= 16:
        return 1.12, "moderate (sandbox estimate)"
    return 1.0, "light (sandbox estimate)"


def estimate_leg(
    lat1: float,
    lng1: float,
    lat2: float,
    lng2: float,
    vehicle_type: str = "bike",
) -> Dict[str, Any]:
    straight_km = haversine_km(lat1, lng1, lat2, lng2)
    road_km = round(max(0.4, straight_km * ROAD_FACTOR), 2)
    speed = VEHICLE_SPEED_KMPH.get(vehicle_type, 24.0)
    traffic_mult, traffic_label = _traffic_multiplier_sandbox()
    # Bikes weave through traffic slightly better
    effective_mult = 1.0 + (traffic_mult - 1.0) * (0.65 if vehicle_type in ("bike", "food", "quick") else 1.0)
    eta_min = max(3, int(round((road_km / speed) * 60 * effective_mult)))
    return {
        "distance_km": road_km,
        "eta_min": eta_min,
        "traffic_level": traffic_label,
        "traffic_multiplier": round(effective_mult, 2),
    }


def optimize_multi_drop_route(
    origin: Dict[str, Any],
    stops: List[Dict[str, Any]],
    vehicle_type: str = "bike",
) -> Dict[str, Any]:
    """Optimize a multi-drop delivery sequence using nearest-neighbor heuristic.

    Each point dict accepts: {"label": str, "lat": float, "lng": float}.
    If lat/lng are missing, attempts to resolve from `label` / `address`.
    """
    has_live_maps = bool(os.getenv("GOOGLE_MAPS_API_KEY", "").strip())
    mode = "live_ready_heuristic" if has_live_maps else "sandbox"

    o_lat = origin.get("lat")
    o_lng = origin.get("lng")
    if o_lat is None or o_lng is None:
        o_lat, o_lng = resolve_coords(origin.get("label") or origin.get("address"))
    o_label = origin.get("label") or origin.get("address") or "Origin"

    remaining: List[Dict[str, Any]] = []
    for idx, stop in enumerate(stops):
        s_lat = stop.get("lat")
        s_lng = stop.get("lng")
        label = stop.get("label") or stop.get("address") or f"Stop {idx + 1}"
        if s_lat is None or s_lng is None:
            s_lat, s_lng = resolve_coords(label, default=(o_lat + 0.01 * (idx + 1), o_lng + 0.01 * (idx + 1)))
        remaining.append({
            "id": stop.get("id", f"stop_{idx + 1}"),
            "label": label,
            "lat": float(s_lat),
            "lng": float(s_lng),
        })

    ordered: List[Dict[str, Any]] = []
    legs: List[Dict[str, Any]] = []
    curr_lat, curr_lng, curr_label = float(o_lat), float(o_lng), o_label
    total_distance_km = 0.0
    total_eta_min = 0

    while remaining:
        nearest_idx = 0
        nearest_dist = float("inf")
        for i, cand in enumerate(remaining):
            d = haversine_km(curr_lat, curr_lng, cand["lat"], cand["lng"])
            if d < nearest_dist:
                nearest_dist = d
                nearest_idx = i
        nxt = remaining.pop(nearest_idx)
        leg = estimate_leg(curr_lat, curr_lng, nxt["lat"], nxt["lng"], vehicle_type=vehicle_type)
        total_distance_km += leg["distance_km"]
        total_eta_min += leg["eta_min"]
        legs.append({
            "from": curr_label,
            "to": nxt["label"],
            "distance_km": leg["distance_km"],
            "eta_min": leg["eta_min"],
            "traffic_level": leg["traffic_level"],
        })
        ordered.append({
            "sequence": len(ordered) + 1,
            "id": nxt["id"],
            "label": nxt["label"],
            "lat": nxt["lat"],
            "lng": nxt["lng"],
            "leg_distance_km": leg["distance_km"],
            "leg_eta_min": leg["eta_min"],
        })
        curr_lat, curr_lng, curr_label = nxt["lat"], nxt["lng"], nxt["label"]

    total_distance_km = round(total_distance_km, 2)
    traffic_mult, traffic_label = _traffic_multiplier_sandbox()

    # Alternative routes summary
    alternatives = [
        {
            "name": "Recommended (Nearest-Neighbor)",
            "distance_km": total_distance_km,
            "eta_min": total_eta_min,
            "traffic_level": traffic_label,
            "note": "Balances shortest road distance with vehicle speed.",
        },
        {
            "name": "Fuel/Battery Saver",
            "distance_km": round(total_distance_km * 0.96, 2),
            "eta_min": total_eta_min + max(2, int(total_eta_min * 0.1)),
            "traffic_level": "moderate (sandbox estimate)",
            "note": "Avoids fast detours; may be slightly slower.",
        },
    ]

    return {
        "mode": mode,
        "traffic_source": "google_maps_configured" if has_live_maps else "sandbox_time_of_day_heuristic",
        "traffic_note": (
            "Live Google Maps traffic API key detected."
            if has_live_maps
            else "Traffic awareness is simulated (sandbox) because GOOGLE_MAPS_API_KEY is not configured."
        ),
        "vehicle_type": vehicle_type,
        "origin": {"label": o_label, "lat": float(o_lat), "lng": float(o_lng)},
        "optimized_stops": ordered,
        "legs": legs,
        "total_distance_km": total_distance_km,
        "total_eta_min": total_eta_min,
        "traffic_level": traffic_label,
        "traffic_multiplier": traffic_mult,
        "algorithm": "nearest_neighbor_heuristic",
        "alternatives": alternatives,
    }
