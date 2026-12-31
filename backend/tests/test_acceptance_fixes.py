"""Black-box acceptance and regression tests for Part-Timers fixes (R1, R2, R3)."""
from __future__ import annotations

import base64
import re
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.db.database import SessionLocal, init_db
from app.db.models import Notification, PlatformSetting, Restaurant, User, Worker, WorkerDocument
from app.db.seed import seed_database
from app.main import app

STANDALONE_AI_RE = re.compile(r"\bAI\b")
DEMO_SUFFIX_RE = re.compile(r"\(demo\)", re.IGNORECASE)
RAVI_RE = re.compile(r"\bravi\b", re.IGNORECASE)

# Minimal valid 1x1 PNG for image upload tests
TINY_PNG_BYTES = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII="
)


@pytest.fixture(scope="module")
def client():
    init_db()
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    with TestClient(app) as c:
        yield c


def _login(client: TestClient, path: str, identifier: str, password: str) -> dict:
    r = client.post(path, json={"identifier": identifier, "password": password})
    assert r.status_code == 200, f"Login failed at {path}: {r.text}"
    return r.json()


def _auth_header(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def _assert_no_standalone_ai(text: str, context: str) -> None:
    assert not STANDALONE_AI_RE.search(text or ""), f"Unexpected standalone 'AI' in {context}: {text!r}"


# ---------------------------------------------------------------------------
# R1: Maps Fare Estimate Endpoint Contract
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("service_type", ["bike", "auto", "car", "food", "parcel"])
def test_maps_estimate_returns_valid_fare_for_services(client: TestClient, service_type: str):
    res = client.post(
        "/api/maps/estimate",
        json={
            "service_type": service_type,
            "pickup_lat": 17.4486,
            "pickup_lng": 78.3746,
            "drop_lat": 17.4344,
            "drop_lng": 78.5013,
            "pickup_address": "Hitech City Metro",
            "drop_address": "Secunderabad Railway Station",
        },
    )
    assert res.status_code == 200, f"POST /api/maps/estimate failed for {service_type}: {res.text}"
    body = res.json()
    assert body["distance_km"] > 0
    assert body["duration_min"] >= 1
    assert body["base_fare"] >= 0
    assert body["distance_fare"] >= 0
    assert body["total_fare"] > 0
    assert body["worker_earning"] > 0
    assert body["platform_fee"] >= 0
    assert body["mode"] in ("sandbox", "google_maps")
    assert body["currency"] == "INR"
    assert isinstance(body["polyline"], list) and len(body["polyline"]) >= 2
    assert isinstance(body["alternative_routes"], list)
    assert isinstance(body["nearby_workers_count"], int) and body["nearby_workers_count"] >= 0


def test_maps_estimate_same_point_handles_minimum_distance(client: TestClient):
    res = client.post(
        "/api/maps/estimate",
        json={
            "service_type": "bike",
            "pickup_lat": 17.4486,
            "pickup_lng": 78.3746,
            "drop_lat": 17.4486,
            "drop_lng": 78.3746,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["distance_km"] > 0
    assert body["total_fare"] > 0


# ---------------------------------------------------------------------------
# R2: Assistant Chat (RBAC, Language Keys, Pickup Fallback, Image Upload, Zero AI)
# ---------------------------------------------------------------------------


def test_ai_endpoints_preserve_rbac(client: TestClient):
    assert client.post("/api/ai/customer/chat", json={"message": "hi"}).status_code in (401, 403)
    assert client.post("/api/ai/worker/chat", json={"message": "hi"}).status_code in (401, 403)
    assert client.post("/api/ai/admin/chat", json={"message": "hi"}).status_code in (401, 403)
    assert client.post("/api/ai/customer/analyze-image").status_code in (401, 403)


@pytest.mark.parametrize(
    "payload,expected_lang",
    [
        (
            {
                "message": "Book a bike to Hyderabad railway station",
                "language": "en",
                "lat": 17.4486,
                "lng": 78.3746,
            },
            "en",
        ),
        (
            {
                "message": "Mujhe Banjara Hills ke liye auto chahiye",
                "preferred_language": "hi",
                "lat": 17.4401,
                "lng": 78.3489,
            },
            "hi",
        ),
        (
            {
                "message": "Send a parcel to Madhapur Mindspace",
                "language": "te",
                "lat": 17.4344,
                "lng": 78.5013,
            },
            "te",
        ),
    ],
)
def test_customer_chat_language_and_lat_lng_pickup_fallback(
    client: TestClient, payload: dict, expected_lang: str
):
    cust = _login(client, "/api/auth/customer/login", "rahul@workon.ai", "Customer@123")
    res = client.post("/api/ai/customer/chat", json=payload, headers=_auth_header(cust["access_token"]))
    assert res.status_code == 200, res.text
    body = res.json()

    assert body.get("reply")
    _assert_no_standalone_ai(body["reply"], f"customer_chat reply ({expected_lang})")
    for sug in body.get("suggestions") or []:
        _assert_no_standalone_ai(str(sug), "customer_chat suggestion")

    draft = body.get("booking_draft")
    assert draft is not None, f"Expected booking_draft when lat/lng supplied: {body}"
    assert draft.get("requires_confirmation") is True
    assert draft.get("pickup_address"), "Expected resolved pickup_address from user_lat/user_lng"
    assert draft.get("drop_address")
    assert (draft.get("estimated_fare") or 0) > 0
    assert isinstance(body.get("tool_calls"), list)
    assert isinstance(body.get("tool_results"), list)


def test_customer_chat_food_search_clean_restaurant_names(client: TestClient):
    cust = _login(client, "/api/auth/customer/login", "rahul@workon.ai", "Customer@123")
    res = client.post(
        "/api/ai/customer/chat",
        json={
            "message": "Naaku biryani kavali, nearby restaurants chupinchu",
            "language": "te",
            "lat": 17.4486,
            "lng": 78.3746,
        },
        headers=_auth_header(cust["access_token"]),
    )
    assert res.status_code == 200, res.text
    body = res.json()
    _assert_no_standalone_ai(body.get("reply", ""), "food search reply")
    assert not DEMO_SUFFIX_RE.search(body.get("reply", "")), f"Found (Demo) in reply: {body['reply']}"

    restaurants = body.get("restaurants") or []
    assert len(restaurants) >= 1, f"Expected restaurants in response: {body}"
    for r in restaurants:
        assert not DEMO_SUFFIX_RE.search(r.get("name", "")), f"Found (Demo) in restaurant: {r}"


@pytest.mark.parametrize("lang_payload", [{"language": "en"}, {"language": "te"}, {"language": "hi"}])
def test_customer_chat_greetings_no_standalone_ai(client: TestClient, lang_payload: dict):
    cust = _login(client, "/api/auth/customer/login", "rahul@workon.ai", "Customer@123")
    res = client.post(
        "/api/ai/customer/chat",
        json={"message": "hello", **lang_payload},
        headers=_auth_header(cust["access_token"]),
    )
    assert res.status_code == 200
    body = res.json()
    _assert_no_standalone_ai(body.get("reply", ""), f"greeting ({lang_payload})")


@pytest.mark.parametrize("field_name", ["file", "image"])
def test_analyze_image_accepts_file_and_image_fields(client: TestClient, field_name: str):
    cust = _login(client, "/api/auth/customer/login", "rahul@workon.ai", "Customer@123")
    res = client.post(
        "/api/ai/customer/analyze-image",
        files={field_name: ("biryani.png", TINY_PNG_BYTES, "image/png")},
        data={"prompt": "Identify this food item"},
        headers=_auth_header(cust["access_token"]),
    )
    assert res.status_code == 200, f"Multipart field '{field_name}' failed: {res.text}"
    body = res.json()
    reply_text = body.get("analysis") or body.get("reply") or ""
    assert reply_text
    _assert_no_standalone_ai(reply_text, f"analyze-image ({field_name})")


def test_analyze_image_rejects_missing_payload(client: TestClient):
    cust = _login(client, "/api/auth/customer/login", "rahul@workon.ai", "Customer@123")
    res = client.post(
        "/api/ai/customer/analyze-image",
        data={"prompt": "Nothing attached"},
        headers=_auth_header(cust["access_token"]),
    )
    assert res.status_code == 400


def test_worker_and_admin_chat_no_standalone_ai(client: TestClient):
    wrk = _login(client, "/api/auth/worker/login", "raghu@workon.ai", "Worker@123")
    w_res = client.post(
        "/api/ai/worker/chat",
        json={"message": "hello", "language": "en"},
        headers=_auth_header(wrk["access_token"]),
    )
    assert w_res.status_code == 200, w_res.text
    _assert_no_standalone_ai(w_res.json().get("reply", ""), "worker_chat greeting")

    adm = _login(client, "/api/auth/admin/login", "admin@workon.ai", "Admin@12345")
    a_res = client.post(
        "/api/ai/admin/chat",
        json={"message": "hello", "language": "en"},
        headers=_auth_header(adm["access_token"]),
    )
    assert a_res.status_code == 200, a_res.text
    _assert_no_standalone_ai(a_res.json().get("reply", ""), "admin_chat greeting")


def test_confirm_draft_booking_notes_no_standalone_ai(client: TestClient):
    cust = _login(client, "/api/auth/customer/login", "rahul@workon.ai", "Customer@123")
    c_hdr = _auth_header(cust["access_token"])
    res = client.post(
        "/api/ai/customer/confirm-draft",
        json={
            "service_type": "bike",
            "pickup_address": "Hitech City Metro, Hyderabad",
            "drop_address": "Madhapur Mindspace, Hyderabad",
            "payment_method": "upi",
            "confirmed": True,
        },
        headers=c_hdr,
    )
    assert res.status_code == 200, res.text
    data = res.json()
    booking_id = data.get("booking_id") or data.get("id")
    assert booking_id

    b_res = client.get(f"/api/bookings/{booking_id}", headers=c_hdr)
    assert b_res.status_code == 200
    notes = b_res.json().get("notes") or ""
    _assert_no_standalone_ai(notes, "confirmed booking notes")

    # Tidy up created booking
    client.post(f"/api/bookings/{booking_id}/cancel", json={"reason": "test cleanup"}, headers=c_hdr)


# ---------------------------------------------------------------------------
# R3: Restaurant Names & Verified Partner Cleanup (API + DB)
# ---------------------------------------------------------------------------


def test_catalog_restaurants_have_no_demo_suffix(client: TestClient):
    res = client.get("/api/catalog/restaurants")
    assert res.status_code == 200
    rows = res.json()
    assert len(rows) >= 4
    for r in rows:
        assert not DEMO_SUFFIX_RE.search(r.get("name", "")), f"Restaurant contains (Demo): {r}"
        assert not DEMO_SUFFIX_RE.search(r.get("address", "")), f"Restaurant address contains (Demo): {r}"


def test_verified_partner_is_raghu_and_no_ravi_remains(client: TestClient):
    # Old ravi@workon.ai must no longer authenticate
    old_login = client.post(
        "/api/auth/worker/login",
        json={"identifier": "ravi@workon.ai", "password": "Worker@123"},
    )
    assert old_login.status_code != 200, "Legacy ravi@workon.ai account should not exist after re-seed"

    # Raghu authenticates and profile reflects Raghu
    wrk = _login(client, "/api/auth/worker/login", "raghu@workon.ai", "Worker@123")
    prof = client.get("/api/worker/profile", headers=_auth_header(wrk["access_token"]))
    assert prof.status_code == 200, prof.text
    p = prof.json()
    assert p["full_name"] == "Raghu"
    assert p["email"] == "raghu@workon.ai"
    assert p["verification_status"] == "approved"
    assert not RAVI_RE.search(str(p))

    # Admin worker listing has Raghu and zero Ravi
    adm = _login(client, "/api/auth/admin/login", "admin@workon.ai", "Admin@12345")
    workers_res = client.get("/api/admin/workers", headers=_auth_header(adm["access_token"]))
    assert workers_res.status_code == 200
    workers = workers_res.json()
    assert any(w["full_name"] == "Raghu" and w["email"] == "raghu@workon.ai" for w in workers)
    for w in workers:
        assert not RAVI_RE.search(w.get("full_name", "")), f"Found Ravi in worker: {w}"
        assert not RAVI_RE.search(w.get("email", "")), f"Found ravi in worker email: {w}"


def test_notifications_and_settings_clean(client: TestClient):
    for path, ident, pwd in [
        ("/api/auth/customer/login", "rahul@workon.ai", "Customer@123"),
        ("/api/auth/worker/login", "raghu@workon.ai", "Worker@123"),
        ("/api/auth/admin/login", "admin@workon.ai", "Admin@12345"),
    ]:
        tok = _login(client, path, ident, pwd)["access_token"]
        n_res = client.get("/api/notifications", headers=_auth_header(tok))
        assert n_res.status_code == 200
        for item in n_res.json().get("items", []):
            _assert_no_standalone_ai(item.get("title", ""), f"notification title ({ident})")
            _assert_no_standalone_ai(item.get("message", ""), f"notification message ({ident})")
            assert not DEMO_SUFFIX_RE.search(item.get("title", "") + " " + item.get("message", ""))
            assert not RAVI_RE.search(item.get("title", "") + " " + item.get("message", ""))

    adm_tok = _login(client, "/api/auth/admin/login", "admin@workon.ai", "Admin@12345")["access_token"]
    s_res = client.get("/api/admin/settings", headers=_auth_header(adm_tok))
    assert s_res.status_code == 200
    for s in s_res.json():
        if s.get("key") == "platform_name":
            _assert_no_standalone_ai(s.get("value", ""), "platform_name setting")


def test_database_records_cleaned_and_reseeded():
    db = SessionLocal()
    try:
        restaurants = db.query(Restaurant).all()
        assert len(restaurants) >= 4
        for r in restaurants:
            assert not DEMO_SUFFIX_RE.search(r.name), f"DB Restaurant.name still has (Demo): {r.name}"

        users = db.query(User).all()
        for u in users:
            assert not RAVI_RE.search(u.full_name), f"DB User.full_name still has Ravi: {u.full_name}"
            assert not RAVI_RE.search(u.email), f"DB User.email still has ravi: {u.email}"

        raghu_user = db.query(User).filter(User.email == "raghu@workon.ai", User.role == "worker").first()
        assert raghu_user is not None and raghu_user.full_name == "Raghu"

        workers = db.query(Worker).all()
        for w in workers:
            assert not RAVI_RE.search(w.bank_account_holder or "")
            assert not RAVI_RE.search(w.upi_id or "")

        docs = db.query(WorkerDocument).all()
        for d in docs:
            assert not RAVI_RE.search(d.file_name or "")
            assert not RAVI_RE.search(d.file_path or "")

        notifs = db.query(Notification).all()
        for n in notifs:
            _assert_no_standalone_ai(n.title, "DB Notification.title")
            _assert_no_standalone_ai(n.message, "DB Notification.message")
            assert not DEMO_SUFFIX_RE.search(n.title + " " + n.message)
            assert not RAVI_RE.search(n.title + " " + n.message)

        platform_name = db.query(PlatformSetting).filter(PlatformSetting.key == "platform_name").first()
        if platform_name:
            _assert_no_standalone_ai(platform_name.value, "DB PlatformSetting.platform_name")
    finally:
        db.close()
