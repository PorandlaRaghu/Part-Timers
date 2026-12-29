"""WebSocket manager supporting tracking, worker, customer, and admin live channels."""
from __future__ import annotations

import logging
from collections import defaultdict
from typing import Any, Dict, List, Set

from fastapi import WebSocket

logger = logging.getLogger(__name__)


class ConnectionManager:
    """In-memory pub/sub manager for WorkOn AI real-time WebSocket channels."""

    def __init__(self) -> None:
        self.tracking_channels: Dict[int, Set[WebSocket]] = defaultdict(set)
        self.worker_channels: Dict[int, Set[WebSocket]] = defaultdict(set)
        self.customer_channels: Dict[int, Set[WebSocket]] = defaultdict(set)
        self.admin_connections: Set[WebSocket] = set()

    async def connect_tracking(self, booking_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        self.tracking_channels[booking_id].add(websocket)

    def disconnect_tracking(self, booking_id: int, websocket: WebSocket) -> None:
        self.tracking_channels[booking_id].discard(websocket)

    async def connect_worker(self, worker_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        self.worker_channels[worker_id].add(websocket)

    def disconnect_worker(self, worker_id: int, websocket: WebSocket) -> None:
        self.worker_channels[worker_id].discard(websocket)

    async def connect_customer(self, customer_id: int, websocket: WebSocket) -> None:
        await websocket.accept()
        self.customer_channels[customer_id].add(websocket)

    def disconnect_customer(self, customer_id: int, websocket: WebSocket) -> None:
        self.customer_channels[customer_id].discard(websocket)

    async def connect_admin(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.admin_connections.add(websocket)

    def disconnect_admin(self, websocket: WebSocket) -> None:
        self.admin_connections.discard(websocket)

    async def _broadcast_set(self, targets: Set[WebSocket], payload: Dict[str, Any]) -> None:
        stale: List[WebSocket] = []
        for ws in list(targets):
            try:
                await ws.send_json(payload)
            except Exception:
                stale.append(ws)
        for ws in stale:
            targets.discard(ws)

    async def broadcast_tracking(self, booking_id: int, payload: Dict[str, Any]) -> None:
        await self._broadcast_set(self.tracking_channels[booking_id], payload)

    async def notify_worker(self, worker_id: int, payload: Dict[str, Any]) -> None:
        await self._broadcast_set(self.worker_channels[worker_id], payload)

    async def notify_customer(self, customer_id: int, payload: Dict[str, Any]) -> None:
        await self._broadcast_set(self.customer_channels[customer_id], payload)

    async def broadcast_admin(self, payload: Dict[str, Any]) -> None:
        await self._broadcast_set(self.admin_connections, payload)

    async def broadcast_booking_event(
        self,
        booking_id: int,
        customer_id: int,
        worker_id: int | None,
        payload: Dict[str, Any],
    ) -> None:
        await self.broadcast_tracking(booking_id, payload)
        await self.notify_customer(customer_id, payload)
        if worker_id:
            await self.notify_worker(worker_id, payload)
        await self.broadcast_admin(payload)


ws_manager = ConnectionManager()
