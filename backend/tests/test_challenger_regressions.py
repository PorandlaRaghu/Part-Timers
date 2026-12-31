"""Challenger regression tests for boundary and validation bugs in workon_ai backend."""
from __future__ import annotations

import base64
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.main import app


@pytest.fixture()
def client() -> TestClient:
    return TestClient(app, raise_server_exceptions=False)


def _customer_headers(client: TestClient) -> dict[str, str]:
    res = client.post(
        "/api/auth/customer/login",
        json={"identifier": "rahul@workon.ai", "password": "Customer@123"},
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def test_maps_estimate_rejects_nan_and_infinity_without_500(client: TestClient) -> None:
    """NaN/Infinity coordinates in JSON must return 422 validation error, not 500 ValueError."""
    for bad_val in ("NaN", "Infinity", "-Infinity"):
        payload = (
            f'{{"service_type":"bike","pickup_lat":{bad_val},'
            f'"pickup_lng":78.3746,"drop_lat":17.4156,"drop_lng":78.4347}}'
        )
        res = client.post(
            "/api/maps/estimate",
            content=payload,
            headers={"Content-Type": "application/json"},
        )
        assert res.status_code == 422, f"Expected 422 for {bad_val}, got {res.status_code}: {res.text}"


@pytest.mark.parametrize(
    "coords",
    [
        {"pickup_lat": 95.0, "pickup_lng": 78.3, "drop_lat": 17.4, "drop_lng": 78.4},
        {"pickup_lat": -95.0, "pickup_lng": 78.3, "drop_lat": 17.4, "drop_lng": 78.4},
        {"pickup_lat": 17.4, "pickup_lng": 190.0, "drop_lat": 17.4, "drop_lng": 78.4},
        {"pickup_lat": 17.4, "pickup_lng": -190.0, "drop_lat": 17.4, "drop_lng": 78.4},
    ],
)
def test_maps_estimate_rejects_out_of_range_coordinates(
    client: TestClient, coords: dict[str, float]
) -> None:
    """Latitudes outside [-90, 90] and longitudes outside [-180, 180] must return 422."""
    res = client.post("/api/maps/estimate", json={"service_type": "bike", **coords})
    assert res.status_code == 422, f"Expected 422 for {coords}, got {res.status_code}: {res.text}"


def test_analyze_image_json_base64_enforces_6mb_limit(client: TestClient) -> None:
    """JSON image_base64 path must enforce the same 6 MB max size limit as multipart upload."""
    headers = _customer_headers(client)
    oversized_bytes = b"A" * (6 * 1024 * 1024 + 1024)
    oversized_b64 = base64.b64encode(oversized_bytes).decode("ascii")
    res = client.post(
        "/api/ai/customer/analyze-image",
        headers=headers,
        json={"image_base64": oversized_b64, "prompt": "Check parcel"},
    )
    assert res.status_code == 400, f"Expected 400 for >6MB base64 image, got {res.status_code}: {res.text}"
