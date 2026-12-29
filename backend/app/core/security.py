"""Password hashing, JWT access/refresh tokens, RBAC guards, and sandbox OTP."""
from __future__ import annotations

import base64
import hashlib
import hmac
import secrets
import time
from datetime import datetime, timedelta, timezone
from typing import Any, Callable, Dict, Optional

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.database import get_db

bearer_scheme = HTTPBearer(auto_error=False)

# In-memory OTP store for sandbox mode (phone -> {code, expires_at, role, attempts})
_OTP_STORE: Dict[str, Dict[str, Any]] = {}


def hash_password(password: str) -> str:
    """Hash a password using PBKDF2-HMAC-SHA256 with a random 16-byte salt."""
    iterations = 120_000
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    salt_b64 = base64.b64encode(salt).decode("ascii")
    hash_b64 = base64.b64encode(dk).decode("ascii")
    return f"pbkdf2_sha256${iterations}${salt_b64}${hash_b64}"


def verify_password(password: str, hashed: str) -> bool:
    """Constant-time password verification against a stored PBKDF2 hash."""
    if not hashed or not password:
        return False
    try:
        parts = hashed.split("$")
        if len(parts) != 4 or parts[0] != "pbkdf2_sha256":
            return False
        iterations = int(parts[1])
        salt = base64.b64decode(parts[2].encode("ascii"))
        expected = base64.b64decode(parts[3].encode("ascii"))
        candidate = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
        return hmac.compare_digest(candidate, expected)
    except (ValueError, TypeError):
        return False


def create_access_token(
    subject: str | int,
    role: str,
    extra_claims: Optional[Dict[str, Any]] = None,
    expires_minutes: Optional[int] = None,
) -> str:
    now = datetime.now(timezone.utc)
    expire = now + timedelta(minutes=expires_minutes or settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload: Dict[str, Any] = {
        "sub": str(subject),
        "role": role,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    if extra_claims:
        payload.update(extra_claims)
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def create_refresh_token(subject: str | int, role: str) -> str:
    now = datetime.now(timezone.utc)
    expire = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    payload: Dict[str, Any] = {
        "sub": str(subject),
        "role": role,
        "type": "refresh",
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    return jwt.encode(payload, settings.SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_token(token: str, expected_type: Optional[str] = "access") -> Dict[str, Any]:
    try:
        payload = jwt.decode(
            token, settings.SECRET_KEY, algorithms=[settings.JWT_ALGORITHM]
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token has expired",
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token",
        )
    if expected_type and payload.get("type") != expected_type:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Expected {expected_type} token",
        )
    return payload


def generate_otp(length: int = 4) -> str:
    """Generate a numeric OTP using cryptographically secure randomness."""
    return "".join(str(secrets.randbelow(10)) for _ in range(length))


def issue_sandbox_otp(phone: str, role: str = "customer", ttl_seconds: int = 300) -> str:
    """Store and return a 6-digit sandbox OTP for a phone number."""
    code = generate_otp(6)
    _OTP_STORE[f"{role}:{phone}"] = {
        "code": code,
        "expires_at": time.time() + ttl_seconds,
        "attempts": 0,
    }
    return code


def verify_sandbox_otp(phone: str, code: str, role: str = "customer") -> bool:
    """Verify a sandbox OTP. In sandbox mode, also accepts '123456' for demo convenience."""
    key = f"{role}:{phone}"
    record = _OTP_STORE.get(key)
    if record:
        if time.time() > record["expires_at"]:
            _OTP_STORE.pop(key, None)
            return False
        record["attempts"] += 1
        if record["attempts"] > 5:
            _OTP_STORE.pop(key, None)
            return False
        if hmac.compare_digest(record["code"], str(code).strip()):
            _OTP_STORE.pop(key, None)
            return True
    if settings.OTP_SANDBOX_MODE and str(code).strip() == "123456":
        return True
    return False


def mask_sensitive(value: Optional[str], visible_end: int = 4) -> Optional[str]:
    """Mask bank account / Aadhaar / ID numbers so full secrets are never exposed."""
    if not value:
        return None
    s = str(value).strip()
    if len(s) <= visible_end:
        return "*" * len(s)
    return "*" * (len(s) - visible_end) + s[-visible_end:]


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    """FastAPI dependency returning the authenticated User ORM instance."""
    from app.db.models import User

    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
        )
    payload = decode_token(credentials.credentials, expected_type="access")
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
        )
    user = db.query(User).filter(User.id == int(user_id)).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is suspended or inactive",
        )
    return user


def require_roles(*roles: str) -> Callable:
    """RBAC dependency guard ensuring the authenticated user holds one of the given roles."""

    def _checker(current_user=Depends(get_current_user)):
        if current_user.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access restricted. Required role: {', '.join(roles)}",
            )
        return current_user

    return _checker


require_customer = require_roles("customer")
require_worker = require_roles("worker")
require_admin = require_roles("admin")
