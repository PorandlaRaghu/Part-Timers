"""Structured intent recognition and slot extraction for WorkOn AI.

Extracts:
- intent: book_ride, food_search, grocery_order, quick_delivery, parcel_delivery,
  track_booking, fare_estimate, worker_jobs, worker_earnings, worker_incentives,
  route_advice, admin_analytics, support
- service_type: bike, car, auto, food, grocery, quick, parcel, local_delivery
- pickup, destination
- query, cuisine, budget, passengers, max_delivery_min, veg_only
- missing_fields
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field, asdict
from typing import Optional, List, Dict, Any


VALID_INTENTS = {
    "book_ride",
    "food_search",
    "grocery_order",
    "quick_delivery",
    "parcel_delivery",
    "track_booking",
    "fare_estimate",
    "worker_jobs",
    "worker_earnings",
    "worker_incentives",
    "route_advice",
    "admin_analytics",
    "support",
}

VALID_SERVICES = {
    "bike",
    "car",
    "auto",
    "food",
    "grocery",
    "quick",
    "parcel",
    "local_delivery",
}

# Known Hyderabad landmarks/areas for accurate slot extraction in demo/production
HYDERABAD_LOCATIONS = [
    "secunderabad railway station",
    "hyderabad railway station",
    "kacheguda railway station",
    "railway station",
    "rgia airport",
    "shamshabad airport",
    "airport",
    "hitech city",
    "hitec city",
    "gachibowli",
    "madhapur",
    "jubilee hills",
    "banjara hills",
    "kondapur",
    "kukatpally",
    "kphb",
    "ameerpet",
    "begumpet",
    "charminar",
    "dilsukhnagar",
    "lb nagar",
    "uppal",
    "miyapur",
    "manikonda",
    "tolichowki",
    "mehdipatnam",
    "somajiguda",
    "panjagutta",
    "secunderabad",
    "nampally",
    "abids",
    "tarnaka",
    "habsiguda",
    "kompally",
    "attapur",
    "malakpet",
    "moosapet",
    "erragadda",
    "sr nagar",
    "financial district",
    "kokapet",
    "narsingi",
    "office",
    "home",
]

FOOD_CUISINES = [
    "biryani", "dosa", "idli", "tiffin", "south indian", "north indian",
    "chinese", "pizza", "burger", "shawarma", "haleem", "pulao",
    "mandi", "curry", "meals", "thali", "parotta", "noodles", "momos",
    "cake", "dessert", "ice cream", "coffee", "tea", "juice", "sandwich",
    "kebab", "tikka", "paneer", "chicken", "mutton", "fish", "egg", "veg",
]


@dataclass
class IntentResult:
    intent: str
    confidence: float
    service_type: Optional[str] = None
    pickup: Optional[str] = None
    destination: Optional[str] = None
    query: Optional[str] = None
    cuisine: Optional[str] = None
    budget: Optional[float] = None
    passengers: Optional[int] = None
    max_delivery_min: Optional[int] = None
    veg_only: bool = False
    missing_fields: List[str] = field(default_factory=list)
    raw_text: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def _extract_budget(text: str) -> Optional[float]:
    patterns = [
        r"(?:under|below|within|max|less than|upto|up to|budget|rs\.?|inr|₹)\s*(\d{2,5})",
        r"(\d{2,5})\s*(?:rs|rupees|inr|lopu|lo|ke andar|andar|₹)",
    ]
    for pat in patterns:
        m = re.search(pat, text, re.IGNORECASE)
        if m:
            try:
                val = float(m.group(1))
                if 10 <= val <= 50000:
                    return val
            except ValueError:
                pass
    return None


def _extract_delivery_minutes(text: str) -> Optional[int]:
    m = re.search(r"(?:under|within|in|<|less than)?\s*(\d{1,3})\s*(?:min|mins|minutes|నిమిష|मिनट)", text, re.IGNORECASE)
    if m:
        val = int(m.group(1))
        if 5 <= val <= 180:
            return val
    return None


def _extract_passengers(text: str) -> Optional[int]:
    m = re.search(r"(\d+)\s*(?:people|persons|passengers|members|riders|log|mandi|जना|लोग)", text, re.IGNORECASE)
    if m:
        val = int(m.group(1))
        if 1 <= val <= 8:
            return val
    return None


def _extract_locations(text: str) -> tuple[Optional[str], Optional[str]]:
    low = text.lower()
    pickup = None
    destination = None

    # Pattern 1: "from X to Y"
    m_from_to = re.search(r"\bfrom\s+([a-zA-Z0-9 ,.-]{2,40}?)\s+to\s+([a-zA-Z0-9 ,.-]{2,40}?)(?:\s+(?:by|on|in|for|under|with|please|now|urgent)|[?.!,]|$)", low)
    if m_from_to:
        pickup = m_from_to.group(1).strip(" ,.")
        destination = m_from_to.group(2).strip(" ,.")
        return pickup.title(), destination.title()

    # Pattern 2: Telugu/Hindi "X nunchi Y ki" / "X se Y tak"
    m_indic = re.search(r"([a-zA-Z0-9 ]{2,35}?)\s+(?:nunchi|se)\s+([a-zA-Z0-9 ]{2,35}?)\s+(?:ki|tak|ke liye|vellali|jana|jaana)", low)
    if m_indic:
        pickup = m_indic.group(1).strip(" ,.")
        destination = m_indic.group(2).strip(" ,.")
        return pickup.title(), destination.title()

    # Pattern 3: known Hyderabad landmarks ordered by appearance
    found: List[tuple[int, str]] = []
    remaining = low
    for loc in sorted(HYDERABAD_LOCATIONS, key=len, reverse=True):
        idx = remaining.find(loc)
        if idx != -1:
            found.append((idx, loc))
            remaining = remaining[:idx] + (" " * len(loc)) + remaining[idx + len(loc):]
    found.sort(key=lambda x: x[0])

    if len(found) >= 2:
        pickup = found[0][1].title()
        destination = found[1][1].title()
    elif len(found) == 1:
        loc_name = found[0][1].title()
        if any(k in low for k in ("from ", "pickup ", "nunchi", "se ")):
            pickup = loc_name
        else:
            destination = loc_name

    # Pattern 4: generic "to <place>" / "<place> ke liye"
    if not destination:
        m_to = re.search(r"\bto\s+([a-zA-Z0-9 ]{3,35}?)(?:\s+(?:by|on|in|for|under|with|please|now|at)|[?.!,]|$)", low)
        if m_to:
            cand = m_to.group(1).strip(" ,.")
            if cand not in {"me", "order", "book", "deliver", "send", "eat", "get", "go"}:
                destination = cand.title()
        else:
            m_hi = re.search(r"\b([a-zA-Z0-9 ]{3,30}?)\s+(?:ke liye|ki vellali|vellali|jaana|jana)\b", low)
            if m_hi:
                cand = re.sub(r"^(mujhe|naaku|naku|bike|auto|car|ride|cab)\s+", "", m_hi.group(1).strip())
                if cand and cand not in {"ride", "bike", "car", "auto", "chahiye", "kavali"}:
                    destination = cand.title()

    return pickup, destination


def _extract_cuisine(text: str) -> Optional[str]:
    low = text.lower()
    for c in FOOD_CUISINES:
        if c in low:
            return c
    if "బిర్యానీ" in text or "बिरयानी" in text:
        return "biryani"
    if "దోస" in text or "डोसा" in text:
        return "dosa"
    if "టిఫిన్" in text:
        return "tiffin"
    return None


def _detect_service_type(low: str, text: str) -> Optional[str]:
    if any(k in low for k in ("bike", "two wheeler", "scooter", "moto", "motorcycle")) or "బైక్" in text or "बाइक" in text:
        return "bike"
    if any(k in low for k in ("auto", "rickshaw", "tuk")) or "ఆటో" in text or "ऑटो" in text:
        return "auto"
    if any(k in low for k in ("car", "cab", "taxi", "sedan", "suv")) or "కార్" in text or "कार" in text or "कैब" in text:
        return "car"
    if any(k in low for k in ("parcel", "courier", "package", "box", "document")) or "పార్సెల్" in text or "पार्सल" in text:
        return "parcel"
    if any(k in low for k in ("grocery", "groceries", "vegetables", "veggies", "milk", "rice", "atta", "dal", "fruits", "kirana")) or "కిరాణా" in text or "सब्जी" in text:
        return "grocery"
    if any(k in low for k in ("quick", "medicine", "pharmacy", "urgent", "10 min", "15 min", "instant", "blink", "essentials")):
        return "quick"
    if any(k in low for k in ("food", "restaurant", "restaurants", "biryani", "eat", "lunch", "dinner", "breakfast", "hungry", "tiffin", "menu", "dosa", "pizza", "burger")) or "బిర్యానీ" in text or "ఆహారం" in text or "खाना" in text or "बिरयानी" in text:
        return "food"
    if any(k in low for k in ("local delivery", "pickup and drop", "pick up and drop", "send items")):
        return "local_delivery"
    return None


def recognize_intent(text: str, role: str = "customer") -> IntentResult:
    """Parse natural language text (EN/TE/HI/Tenglish/Hinglish) into a structured IntentResult."""
    raw = (text or "").strip()
    low = raw.lower()

    service_type = _detect_service_type(low, raw)
    pickup, destination = _extract_locations(raw)
    budget = _extract_budget(raw)
    max_delivery_min = _extract_delivery_minutes(raw)
    passengers = _extract_passengers(raw)
    cuisine = _extract_cuisine(raw)
    veg_only = bool(re.search(r"\b(veg|vegetarian|pure veg|శాకాహారి|शाकाहारी)\b", low))

    intent = "support"
    confidence = 0.55

    # Role-prioritized checks
    if role == "admin" and any(k in low for k in (
        "online", "worker", "workers", "booking", "bookings", "demand", "area",
        "incentive", "incentives", "paid", "verification", "verifications",
        "pending", "complaint", "complaints", "revenue", "summary", "analytics",
        "report", "today", "week", "month", "completed", "stats", "metric", "kpi",
    )):
        intent = "admin_analytics"
        confidence = 0.92
    elif any(k in low for k in (
        "incentive", "bonus", "slab", "target", "how many more orders",
        "extra money", "weekend bonus", "₹200", "200 bonus", "350 bonus", "500 bonus",
    )):
        intent = "worker_incentives"
        confidence = 0.92
    elif any(k in low for k in (
        "earning", "earnings", "earned", "income", "payout", "wallet", "kamai",
        "sampaadana", "my balance", "how much did i make", "today's income",
    )):
        intent = "worker_earnings"
        confidence = 0.90
    elif any(k in low for k in (
        "route", "shortest", "fastest", "traffic", "best path", "optimize",
        "multi-drop", "sequence", "way to", "navigate", "eta",
    )):
        intent = "route_advice"
        confidence = 0.88
    elif role == "worker" and any(k in low for k in (
        "nearby order", "nearby orders", "nearby job", "nearby jobs", "orders near",
        "available job", "available order", "demand area", "hotspot", "where should i wait",
        "accept", "deliver", "orders",
    )):
        intent = "worker_jobs"
        confidence = 0.90
    elif any(k in low for k in (
        "track", "status", "where is my", "where's my", "booking id", "my order",
        "my ride", "live location", "eta of my", "driver location",
    )):
        intent = "track_booking"
        confidence = 0.88
    elif any(k in low for k in (
        "fare", "price", "cost", "how much", "estimate", "charge", "rate",
        "entha", "kitna", "కిరాయి", "किराया",
    )) and service_type in {"bike", "car", "auto", "parcel", "local_delivery", None}:
        intent = "fare_estimate"
        confidence = 0.86
    elif service_type == "parcel" or any(k in low for k in ("parcel", "courier", "send package", "send document")):
        intent = "parcel_delivery"
        confidence = 0.88
        service_type = service_type or "parcel"
    elif service_type == "grocery" or any(k in low for k in ("grocery", "groceries", "vegetables", "kirana")):
        intent = "grocery_order"
        confidence = 0.88
        service_type = service_type or "grocery"
    elif service_type == "quick" or any(k in low for k in ("quick delivery", "essentials", "medicine", "urgent item")):
        intent = "quick_delivery"
        confidence = 0.86
        service_type = service_type or "quick"
    elif service_type == "food" or cuisine is not None or any(k in low for k in ("restaurant", "restaurants", "food", "hungry", "menu", "order food")):
        intent = "food_search"
        confidence = 0.90
        service_type = service_type or "food"
    elif service_type in {"bike", "car", "auto"} or any(k in low for k in ("book", "ride", "cab", "pick me up", "chahiye", "kavali", "vellali", "jaana")):
        intent = "book_ride"
        confidence = 0.88
        service_type = service_type or ("car" if (passengers and passengers >= 4) else "bike")
    elif any(k in low for k in ("online workers", "completed bookings", "pending verification", "complaint summary", "highest demand")):
        intent = "admin_analytics"
        confidence = 0.85
    elif any(k in low for k in ("nearby orders", "demand area", "which orders")):
        intent = "worker_jobs"
        confidence = 0.80

    # Determine missing required fields for actionable intents
    missing: List[str] = []
    if intent in {"book_ride", "parcel_delivery", "fare_estimate"}:
        if not pickup:
            missing.append("pickup")
        if not destination:
            missing.append("destination")
        if not service_type:
            missing.append("service_type")

    query = cuisine or raw[:120]

    return IntentResult(
        intent=intent,
        confidence=round(confidence, 2),
        service_type=service_type,
        pickup=pickup,
        destination=destination,
        query=query,
        cuisine=cuisine,
        budget=budget,
        passengers=passengers,
        max_delivery_min=max_delivery_min,
        veg_only=veg_only,
        missing_fields=missing,
        raw_text=raw,
    )
