"""SQLAlchemy engine and session management with PostgreSQL + SQLite fallback."""
from __future__ import annotations

import logging
from typing import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import DEFAULT_SQLITE_URL, settings

logger = logging.getLogger(__name__)


class Base(DeclarativeBase):
    """Shared declarative base for all WorkOn AI ORM models."""


def _build_engine(url: str):
    if url.startswith("sqlite"):
        eng = create_engine(
            url,
            connect_args={"check_same_thread": False},
            future=True,
        )

        @event.listens_for(eng, "connect")
        def _set_sqlite_pragma(dbapi_connection, connection_record):
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

        return eng
    return create_engine(url, pool_pre_ping=True, future=True)


def _init_engine():
    target_url = settings.DATABASE_URL
    try:
        eng = _build_engine(target_url)
        if not target_url.startswith("sqlite"):
            with eng.connect() as conn:
                conn.exec_driver_sql("SELECT 1")
        return eng, target_url
    except Exception as exc:
        logger.warning(
            "Could not connect to DATABASE_URL (%s); falling back to SQLite at %s",
            exc,
            DEFAULT_SQLITE_URL,
        )
        return _build_engine(DEFAULT_SQLITE_URL), DEFAULT_SQLITE_URL


engine, ACTIVE_DATABASE_URL = _init_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create all ORM tables."""
    from app.db import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
