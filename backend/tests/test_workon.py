"""Comprehensive pytest suite for WorkOn AI backend core APIs."""
from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.db.database import Base, SessionLocal, engine, init_db
from app.db.seed import seed_database
from app.main import app


@pytest.fixture(scope="module")
def client():
    # Ensure a clean seeded database for module tests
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


def test_health_and_schema_tables(client: TestClient):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert "ai_providers" in body

    table_names = set(Base.metadata.tables.keys())
    expected = {
        "users",
        "customers",
        "workers",
        "worker_documents",
        "vehicles",
        "services",
        "bookings",
        "booking_status_history",
        "locations",
        "live_tracking",
        "restaurants",
        "menu_items",
        "products",
        "shopping_carts",
        "cart_items",
        "payments",
        "worker_earnings",
        "incentives",
        "incentive_transactions",
        "insurance_policies",
        "insurance_claims",
        "accident_reports",
        "notifications",
        "reviews",
        "complaints",
        "admin_users",
        "platform_settings",
        "ai_settings",
        "ai_usage_logs",
    }
    assert expected.issubset(table_names), f"Missing tables: {expected - table_names}"


def test_auth_rbac_isolation(client: TestClient):
    cust = _login(client, "/api/auth/customer/login", "rahul@workon.ai", "Customer@123")
    wrk = _login(client, "/api/auth/worker/login", "raghu@workon.ai", "Worker@123")
    adm = _login(client, "/api/auth/admin/login", "admin@workon.ai", "Admin@12345")

    assert cust["role"] == "customer"
    assert wrk["role"] == "worker"
    assert adm["role"] == "admin"

    # Cross-portal login blocked
    assert client.post("/api/auth/admin/login", json={"email": "rahul@workon.ai", "password": "Customer@123"}).status_code == 403
    assert client.post("/api/auth/worker/login", json={"email": "rahul@workon.ai", "password": "Customer@123"}).status_code == 403
    assert client.post("/api/auth/customer/login", json={"email": "raghu@workon.ai", "password": "Worker@123"}).status_code == 403

    # RBAC endpoint protection
    assert client.get("/api/admin/dashboard", headers=_auth_header(cust["access_token"])).status_code == 403
    assert client.get("/api/admin/dashboard", headers=_auth_header(wrk["access_token"])).status_code == 403
    assert client.get("/api/worker/earnings", headers=_auth_header(cust["access_token"])).status_code == 403
    assert client.get("/api/customer/dashboard", headers=_auth_header(wrk["access_token"])).status_code == 403

    admin_dash = client.get("/api/admin/dashboard", headers=_auth_header(adm["access_token"]))
    assert admin_dash.status_code == 200
    assert admin_dash.json()["kpis"]["total_workers"] >= 3

    # Sensitive data never leaked
    me_worker = client.get("/api/worker/profile", headers=_auth_header(wrk["access_token"]))
    assert me_worker.status_code == 200
    w_json = me_worker.json()
    assert "password_hash" not in w_json
    assert "bank_account_number" not in w_json
    assert w_json["bank_account_masked"].endswith("1234")


def test_pending_worker_cannot_go_online(client: TestClient):
    suresh = _login(client, "/api/auth/worker/login", "suresh@workon.ai", "Worker@123")
    r = client.post(
        "/api/worker/toggle-online",
        json={"is_online": True},
        headers=_auth_header(suresh["access_token"]),
    )
    assert r.status_code == 403


def test_customer_otp_sandbox(client: TestClient):
    send_res = client.post("/api/auth/customer/send-otp", json={"phone": "9876543210"})
    assert send_res.status_code == 200
    otp = send_res.json().get("sandbox_otp", "123456")
    verify_res = client.post(
        "/api/auth/customer/verify-otp",
        json={"phone": "9876543210", "otp": otp},
    )
    assert verify_res.status_code == 200
    assert verify_res.json()["role"] == "customer"


def test_maps_route_and_estimates(client: TestClient):
    r = client.post(
        "/api/maps/route",
        json={
            "pickup_lat": 17.4486,
            "pickup_lng": 78.3908,
            "drop_lat": 17.4435,
            "drop_lng": 78.3772,
            "service_type": "bike",
        },
    )
    assert r.status_code == 200
    data = r.json()
    assert data["mode"] in ("sandbox", "google_maps")
    assert data["distance_km"] > 0
    assert len(data["primary_route"]["waypoints"]) >= 2

    est = client.get(
        "/api/maps/estimates",
        params={"pickup_lat": 17.4486, "pickup_lng": 78.3908, "drop_lat": 17.4344, "drop_lng": 78.5013},
    )
    assert est.status_code == 200
    assert len(est.json()["estimates"]) == 8


def test_full_booking_lifecycle_with_30s_offer_and_otp(client: TestClient):
    cust = _login(client, "/api/auth/customer/login", "rahul@workon.ai", "Customer@123")
    wrk = _login(client, "/api/auth/worker/login", "raghu@workon.ai", "Worker@123")
    c_hdr = _auth_header(cust["access_token"])
    w_hdr = _auth_header(wrk["access_token"])

    # Ensure worker is online & available
    client.post("/api/worker/toggle-online", json={"is_online": True, "lat": 17.4465, "lng": 78.3845}, headers=w_hdr)

    # Create bike booking
    b_res = client.post(
        "/api/bookings",
        json={
            "service_type": "bike",
            "pickup_address": "Madhapur Metro Station, Hyderabad",
            "pickup_lat": 17.4486,
            "pickup_lng": 78.3908,
            "drop_address": "HITEC City Mindspace, Hyderabad",
            "drop_lat": 17.4435,
            "drop_lng": 78.3772,
            "payment_method": "upi",
        },
        headers=c_hdr,
    )
    assert b_res.status_code == 201, b_res.text
    booking = b_res.json()
    booking_id = booking["id"]
    otp = booking["completion_otp"]
    assert booking["status"] == "offered"
    assert booking["offer_seconds_remaining"] > 0

    # Worker sees incoming offer WITHOUT completion_otp leaked
    offers = client.get("/api/worker/offers", headers=w_hdr)
    assert offers.status_code == 200
    matched = [o for o in offers.json() if o["id"] == booking_id]
    assert len(matched) == 1
    assert "completion_otp" not in matched[0]

    # Accept booking
    acc = client.post(f"/api/worker/bookings/{booking_id}/accept", headers=w_hdr)
    assert acc.status_code == 200
    assert acc.json()["status"] == "accepted"

    # Step-by-step workflow
    for step, expected_status in [
        ("reached_pickup", "reached_pickup"),
        ("picked_up", "picked_up"),
        ("start_ride", "in_transit"),
        ("reached_customer", "reached_customer"),
    ]:
        sr = client.post(f"/api/worker/bookings/{booking_id}/step/{step}", json={}, headers=w_hdr)
        assert sr.status_code == 200
        assert sr.json()["status"] == expected_status

    # Live GPS ping
    gps = client.post(
        f"/api/bookings/{booking_id}/location",
        json={"lat": 17.4450, "lng": 78.3810, "heading": 120.0, "speed_kmph": 28.5},
        headers=w_hdr,
    )
    assert gps.status_code == 200

    # Wrong OTP must fail
    bad_done = client.post(f"/api/worker/bookings/{booking_id}/complete", json={"otp": "0000"}, headers=w_hdr)
    if otp != "0000":
        assert bad_done.status_code == 400

    # Valid OTP completes booking
    done = client.post(f"/api/worker/bookings/{booking_id}/complete", json={"otp": otp}, headers=w_hdr)
    assert done.status_code == 200, done.text
    assert done.json()["booking"]["status"] == "completed"
    assert done.json()["payout_credited"] > 0

    # Incentives endpoint returns slabs & weekend multipliers
    inc = client.get("/api/worker/incentives", headers=w_hdr)
    assert inc.status_code == 200
    inc_data = inc.json()
    assert len(inc_data["slabs"]) == 4
    assert len(inc_data["weekend_multipliers"]) == 3


def test_catalog_cart_coupon_and_checkout(client: TestClient):
    cust = _login(client, "/api/auth/customer/login", "rahul@workon.ai", "Customer@123")
    c_hdr = _auth_header(cust["access_token"])

    rests = client.get("/api/catalog/restaurants", params={"q": "Biryani"})
    assert rests.status_code == 200
    assert len(rests.json()) >= 1
    r_id = rests.json()[0]["id"]

    menu = client.get(f"/api/catalog/restaurants/{r_id}/menu")
    assert menu.status_code == 200
    item_id = menu.json()["items"][0]["id"]

    client.delete("/api/catalog/cart", headers=c_hdr)
    add = client.post(
        "/api/catalog/cart/items",
        json={"item_type": "menu_item", "item_id": item_id, "quantity": 1},
        headers=c_hdr,
    )
    assert add.status_code == 200
    assert add.json()["subtotal"] > 0

    cpn = client.post("/api/catalog/cart/coupon", json={"coupon_code": "WORKON50"}, headers=c_hdr)
    assert cpn.status_code == 200
    assert cpn.json()["discount_amount"] == 50.0

    chk = client.post(
        "/api/catalog/cart/checkout",
        json={"drop_address": "Madhapur Cyber Heights, Hyderabad", "payment_method": "upi"},
        headers=c_hdr,
    )
    assert chk.status_code == 200
    assert chk.json()["service_type"] == "food"


def test_payments_and_insurance_accident_report(client: TestClient):
    wrk = _login(client, "/api/auth/worker/login", "raghu@workon.ai", "Worker@123")
    adm = _login(client, "/api/auth/admin/login", "admin@workon.ai", "Admin@12345")
    w_hdr = _auth_header(wrk["access_token"])
    a_hdr = _auth_header(adm["access_token"])

    # Payments sandbox
    order = client.post("/api/payments/create-order", json={"amount": 150.0, "method": "upi"}, headers=w_hdr)
    assert order.status_code == 200
    o_data = order.json()
    assert "key_secret" not in o_data
    ver = client.post(
        "/api/payments/verify",
        json={
            "payment_id": o_data["payment_id"],
            "gateway_order_id": o_data["order_id"],
            "gateway_payment_id": "pay_test_123",
        },
        headers=w_hdr,
    )
    assert ver.status_code == 200
    assert ver.json()["status"] == "paid"

    # Insurance policies & SOS accident report
    pols = client.get("/api/insurance/policies", headers=w_hdr)
    assert pols.status_code == 200
    assert len(pols.json()) >= 1

    sos = client.post(
        "/api/insurance/accident-reports",
        data={
            "severity": "medium",
            "location_text": "Madhapur Main Road, Hyderabad",
            "description": "Minor skid while raining (demo test report).",
            "sos_triggered": "true",
        },
        headers=w_hdr,
    )
    assert sos.status_code == 201
    assert sos.json()["report_code"].startswith("SOS-")

    # Admin sees accident report in overview
    admin_ins = client.get("/api/admin/insurance", headers=a_hdr)
    assert admin_ins.status_code == 200
    assert len(admin_ins.json()["accident_reports"]) >= 1
