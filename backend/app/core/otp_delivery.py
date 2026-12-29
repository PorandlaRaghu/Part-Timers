"""Real-time SMS & Email OTP delivery service (Twilio, Fast2SMS, MSG91, SMTP).

Automatically uses a configured live provider when API credentials are set in
`.env`. When no live credentials are configured, it honestly reports `sandbox`
mode instead of pretending an SMS was sent.
"""
from __future__ import annotations

import base64
import json
import re
import smtplib
import urllib.error
import urllib.parse
import urllib.request
from email.message import EmailMessage
from typing import Any, Dict

from app.core.config import settings


def _normalize_indian_digits(phone: str) -> str:
    digits = re.sub(r"\D", "", phone)
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    return digits


def _normalize_e164(phone: str) -> str:
    cleaned = phone.strip()
    if cleaned.startswith("+"):
        return "+" + re.sub(r"\D", "", cleaned)
    digits = _normalize_indian_digits(cleaned)
    if len(digits) == 10:
        return f"+91{digits}"
    return f"+{re.sub(r'\\D', '', cleaned)}"


def send_sms_twilio(phone: str, message: str) -> Dict[str, Any]:
    sid = settings.TWILIO_ACCOUNT_SID
    token = settings.TWILIO_AUTH_TOKEN
    sender = settings.TWILIO_FROM_NUMBER
    if not (sid and token and sender):
        return {"delivered": False, "reason": "twilio_not_configured"}

    to_number = _normalize_e164(phone)
    url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json"
    body = urllib.parse.urlencode(
        {"From": sender, "To": to_number, "Body": message}
    ).encode("utf-8")
    auth = base64.b64encode(f"{sid}:{token}".encode("ascii")).decode("ascii")
    req = urllib.request.Request(
        url,
        data=body,
        headers={
            "Authorization": f"Basic {auth}",
            "Content-Type": "application/x-www-form-urlencoded",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
            return {
                "delivered": True,
                "provider": "twilio",
                "mode": "live",
                "channel": "sms",
                "recipient": to_number,
                "provider_message_id": payload.get("sid"),
            }
    except urllib.error.HTTPError as exc:
        return {"delivered": False, "provider": "twilio", "error": f"HTTP {exc.code}"}
    except Exception as exc:
        return {"delivered": False, "provider": "twilio", "error": str(exc)}


def send_sms_fast2sms(phone: str, otp_code: str) -> Dict[str, Any]:
    api_key = settings.FAST2SMS_API_KEY
    if not api_key:
        return {"delivered": False, "reason": "fast2sms_not_configured"}

    digits = _normalize_indian_digits(phone)
    if len(digits) != 10:
        return {"delivered": False, "provider": "fast2sms", "error": "Requires 10-digit Indian mobile"}

    params = urllib.parse.urlencode(
        {
            "authorization": api_key,
            "route": "otp",
            "variables_values": otp_code,
            "flash": "0",
            "numbers": digits,
        }
    )
    url = f"https://www.fast2sms.com/dev/bulkV2?{params}"
    req = urllib.request.Request(url, headers={"cache-control": "no-cache"}, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
            ok = bool(payload.get("return"))
            return {
                "delivered": ok,
                "provider": "fast2sms",
                "mode": "live" if ok else "sandbox",
                "channel": "sms",
                "recipient": f"+91{digits}",
                "provider_message_id": payload.get("request_id"),
            }
    except urllib.error.HTTPError as exc:
        return {"delivered": False, "provider": "fast2sms", "error": f"HTTP {exc.code}"}
    except Exception as exc:
        return {"delivered": False, "provider": "fast2sms", "error": str(exc)}


def send_sms_msg91(phone: str, otp_code: str) -> Dict[str, Any]:
    auth_key = settings.MSG91_AUTH_KEY
    template_id = settings.MSG91_TEMPLATE_ID
    if not (auth_key and template_id):
        return {"delivered": False, "reason": "msg91_not_configured"}

    digits = _normalize_indian_digits(phone)
    mobile_91 = f"91{digits}" if len(digits) == 10 else re.sub(r"\D", "", phone)
    url = f"https://control.msg91.com/api/v5/otp?template_id={urllib.parse.quote(template_id)}&mobile={mobile_91}&otp={otp_code}"
    req = urllib.request.Request(
        url,
        data=b"{}",
        headers={"authkey": auth_key, "Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
            ok = payload.get("type") == "success"
            return {
                "delivered": ok,
                "provider": "msg91",
                "mode": "live" if ok else "sandbox",
                "channel": "sms",
                "recipient": f"+{mobile_91}",
                "provider_message_id": payload.get("request_id"),
            }
    except urllib.error.HTTPError as exc:
        return {"delivered": False, "provider": "msg91", "error": f"HTTP {exc.code}"}
    except Exception as exc:
        return {"delivered": False, "provider": "msg91", "error": str(exc)}


def send_email_smtp(email: str, otp_code: str, role: str) -> Dict[str, Any]:
    if not (settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD):
        return {"delivered": False, "reason": "smtp_not_configured"}

    msg = EmailMessage()
    msg["Subject"] = f"Your Part-Timers OTP Code: {otp_code}"
    msg["From"] = settings.SMTP_FROM_EMAIL or settings.SMTP_USER
    msg["To"] = email
    msg.set_content(
        f"Hello,\n\nYour Part-Timers ({role}) verification OTP is: {otp_code}\n"
        f"This code expires in 5 minutes. Do not share it with anyone.\n\n— Part-Timers Team"
    )
    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=12) as server:
            server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return {
            "delivered": True,
            "provider": "smtp",
            "mode": "live",
            "channel": "email",
            "recipient": email,
        }
    except Exception as exc:
        return {"delivered": False, "provider": "smtp", "error": str(exc)}


def deliver_otp(contact: str, otp_code: str, role: str = "customer") -> Dict[str, Any]:
    """Send an OTP over live SMS or SMTP if configured, otherwise report sandbox mode."""
    message = (
        f"Your Part-Timers {role} OTP is {otp_code}. "
        f"Valid for 5 minutes. Do not share this code."
    )

    if "@" in contact:
        res = send_email_smtp(contact, otp_code, role)
        if res.get("delivered"):
            return res
        return {
            "delivered": False,
            "provider": "sandbox",
            "mode": "sandbox",
            "channel": "email",
            "recipient": contact,
            "note": "Configure SMTP_HOST, SMTP_USER, SMTP_PASSWORD in backend/.env for real email OTP delivery.",
        }

    preferred = (settings.OTP_PROVIDER or "auto").lower()
    providers = (
        [preferred]
        if preferred in ("twilio", "fast2sms", "msg91")
        else ["fast2sms", "twilio", "msg91"]
    )
    for name in providers:
        if name == "twilio":
            res = send_sms_twilio(contact, message)
        elif name == "fast2sms":
            res = send_sms_fast2sms(contact, otp_code)
        else:
            res = send_sms_msg91(contact, otp_code)
        if res.get("delivered"):
            return res

    return {
        "delivered": False,
        "provider": "sandbox",
        "mode": "sandbox",
        "channel": "sms",
        "recipient": contact,
        "note": (
            "Sandbox mode: configure FAST2SMS_API_KEY, TWILIO_* or MSG91_* in "
            "workon_ai/backend/.env and set OTP_SANDBOX_MODE=false to deliver real SMS OTPs."
        ),
    }
