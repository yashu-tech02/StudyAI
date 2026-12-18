import logging
import smtplib
from email.message import EmailMessage
from typing import Optional, Tuple

from fastapi import HTTPException, status

from app.config import get_settings

logger = logging.getLogger("studyai.email")


def is_smtp_configured() -> bool:
    settings = get_settings()
    return bool(
        settings.SMTP_HOST.strip()
        and settings.SMTP_USERNAME.strip()
        and settings.SMTP_PASSWORD.strip()
    )


def send_password_reset_otp_email(to_email: str, otp_code: str, expires_minutes: int = 10) -> Tuple[str, Optional[str]]:
    """
    Send a 6-digit password reset OTP email.
    Returns (delivery_mode, demo_otp):
      - ('smtp', None) when sent through a configured SMTP server.
      - ('demo', otp_code) when SMTP is not configured in .env.
    """
    settings = get_settings()
    if not is_smtp_configured():
        logger.info("Local Demo OTP for %s: %s (valid %d min)", to_email, otp_code, expires_minutes)
        return "demo", otp_code

    from_addr = settings.SMTP_FROM_EMAIL.strip() or settings.SMTP_USERNAME.strip()
    msg = EmailMessage()
    msg["Subject"] = "StudyAI — Your Password Reset Verification Code"
    msg["From"] = f"StudyAI <{from_addr}>"
    msg["To"] = to_email
    msg.set_content(
        f"Hello,\n\n"
        f"You requested a password reset for your StudyAI account ({to_email}).\n\n"
        f"Your 6-digit verification code (OTP) is: {otp_code}\n\n"
        f"This code expires in {expires_minutes} minutes. If you did not request this, you can safely ignore this email.\n\n"
        f"— StudyAI"
    )

    try:
        if settings.SMTP_USE_TLS:
            with smtplib.SMTP(settings.SMTP_HOST.strip(), settings.SMTP_PORT, timeout=15) as server:
                server.starttls()
                server.login(settings.SMTP_USERNAME.strip(), settings.SMTP_PASSWORD.strip())
                server.send_message(msg)
        else:
            with smtplib.SMTP_SSL(settings.SMTP_HOST.strip(), settings.SMTP_PORT, timeout=15) as server:
                server.login(settings.SMTP_USERNAME.strip(), settings.SMTP_PASSWORD.strip())
                server.send_message(msg)
        return "smtp", None
    except Exception as exc:
        logger.error("Failed to send OTP email to %s: %s", to_email, exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not send OTP email via SMTP ({exc}). Check your SMTP settings in .env.",
        )
