"""WorkOn AI FastAPI Application Entrypoint."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api import (
    admin,
    auth,
    bookings,
    catalog,
    customer,
    insurance,
    maps,
    notifications,
    payments,
    worker,
)
from app.core.config import settings
from app.db.database import ACTIVE_DATABASE_URL, SessionLocal, init_db
from app.db.seed import seed_database
from app.ws.manager import ws_manager

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        seed_database(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Part-Timers API",
    description="AI-powered multi-service delivery & part-time job platform backend.",
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount uploaded files (accident photos etc.) safely
app.mount("/uploads", StaticFiles(directory=str(settings.UPLOAD_DIR)), name="uploads")

# Core API routers
app.include_router(auth.router)
app.include_router(customer.router)
app.include_router(worker.router)
app.include_router(bookings.router)
app.include_router(catalog.router)
app.include_router(payments.router)
app.include_router(insurance.router)
app.include_router(notifications.router)
app.include_router(maps.router)
app.include_router(admin.router)

# Dual-provider AI router (owned by backend-ai)
try:
    from app.api import ai_routes

    app.include_router(ai_routes.router)
except ImportError as exc:
    logger.warning("AI routes module not loaded yet: %s", exc)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "database_mode": "sqlite" if ACTIVE_DATABASE_URL.startswith("sqlite") else "postgresql",
        "maps_mode": "google_maps" if settings.GOOGLE_MAPS_API_KEY else "sandbox",
        "payments_mode": "razorpay_configured" if settings.RAZORPAY_KEY_ID else "sandbox",
        "ai_providers": {
            "gemini_configured": bool(settings.GEMINI_API_KEY),
            "openai_configured": bool(settings.OPENAI_API_KEY),
        },
    }


@app.websocket("/ws/tracking/{booking_id}")
async def ws_tracking(websocket: WebSocket, booking_id: int):
    await ws_manager.connect_tracking(booking_id, websocket)
    try:
        while True:
            msg = await websocket.receive_json()
            await ws_manager.broadcast_tracking(booking_id, msg)
    except WebSocketDisconnect:
        ws_manager.disconnect_tracking(booking_id, websocket)


@app.websocket("/ws/worker/{worker_id}")
async def ws_worker(websocket: WebSocket, worker_id: int):
    await ws_manager.connect_worker(worker_id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect_worker(worker_id, websocket)


@app.websocket("/ws/customer/{customer_id}")
async def ws_customer(websocket: WebSocket, customer_id: int):
    await ws_manager.connect_customer(customer_id, websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect_customer(customer_id, websocket)


@app.websocket("/ws/admin/live")
async def ws_admin(websocket: WebSocket):
    await ws_manager.connect_admin(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect_admin(websocket)
