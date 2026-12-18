from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.ai.llm_client import get_ai_status
from app.config import get_settings
from app.database.session import get_db
from app.models.models import PasswordResetOTP, User
from app.schemas.schemas import (
    ForgotPasswordRequest,
    OTPRequestResponse,
    PasswordChange,
    TokenResponse,
    UserLogin,
    UserRegister,
    UserResponse,
    UserUpdate,
    VerifyOTPResetRequest,
)
from app.services.auth_service import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.services.email_service import send_password_reset_otp_email

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_student(payload: UserRegister, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == normalized_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists.",
        )

    user = User(
        full_name=payload.full_name.strip(),
        email=normalized_email,
        hashed_password=hash_password(payload.password),
        field_of_study=(payload.field_of_study or "General Studies").strip(),
        target_exam=(payload.target_exam or "").strip(),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.email)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.post("/login", response_model=TokenResponse)
def login_student(payload: UserLogin, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    token = create_access_token(user.id, user.email)
    return TokenResponse(access_token=token, user=UserResponse.model_validate(user))


@router.get("/me", response_model=UserResponse)
def get_profile(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)


@router.put("/me", response_model=UserResponse)
def update_profile(
    payload: UserUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.field_of_study is not None:
        current_user.field_of_study = payload.field_of_study.strip()
    if payload.target_exam is not None:
        current_user.target_exam = payload.target_exam.strip()
    if payload.daily_study_goal_minutes is not None:
        current_user.daily_study_goal_minutes = payload.daily_study_goal_minutes

    db.commit()
    db.refresh(current_user)
    return UserResponse.model_validate(current_user)


@router.post("/change-password")
def change_password(
    payload: PasswordChange,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if not verify_password(payload.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    current_user.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"message": "Password updated successfully."}


def _hash_otp(email: str, otp: str) -> str:
    secret = get_settings().SECRET_KEY.encode("utf-8")
    msg = f"{email}:{otp}".encode("utf-8")
    return hmac.new(secret, msg, hashlib.sha256).hexdigest()


@router.post("/forgot-password/request-otp", response_model=OTPRequestResponse)
def request_password_reset_otp(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account found with that email address.",
        )

    # Invalidate any previously active OTPs for this account
    db.query(PasswordResetOTP).filter(
        PasswordResetOTP.user_id == user.id,
        PasswordResetOTP.is_used.is_(False),
    ).update({"is_used": True})

    otp_code = f"{secrets.randbelow(900000) + 100000}"
    expires_minutes = 10
    otp_record = PasswordResetOTP(
        user_id=user.id,
        email=normalized_email,
        otp_hash=_hash_otp(normalized_email, otp_code),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=expires_minutes),
        attempts=0,
        is_used=False,
    )
    db.add(otp_record)
    db.flush()

    delivery_mode, demo_otp = send_password_reset_otp_email(normalized_email, otp_code, expires_minutes)
    db.commit()

    message = (
        f"A 6-digit verification code has been sent to {normalized_email}."
        if delivery_mode == "smtp"
        else f"Local Demo OTP generated for {normalized_email} (no SMTP email server configured in .env)."
    )
    return OTPRequestResponse(
        message=message,
        delivery_mode=delivery_mode,
        expires_in_minutes=expires_minutes,
        demo_otp=demo_otp,
    )


@router.post("/forgot-password/verify-otp")
def verify_otp_and_reset_password(payload: VerifyOTPResetRequest, db: Session = Depends(get_db)):
    normalized_email = payload.email.strip().lower()
    user = db.query(User).filter(User.email == normalized_email).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No account found with that email address.",
        )

    otp_record = (
        db.query(PasswordResetOTP)
        .filter(
            PasswordResetOTP.user_id == user.id,
            PasswordResetOTP.is_used.is_(False),
        )
        .order_by(PasswordResetOTP.created_at.desc(), PasswordResetOTP.id.desc())
        .first()
    )
    if not otp_record:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active OTP found. Please request a new verification code.",
        )

    expires_at = otp_record.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if datetime.now(timezone.utc) > expires_at:
        otp_record.is_used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This OTP has expired. Please request a new verification code.",
        )

    max_attempts = 5
    if otp_record.attempts >= max_attempts:
        otp_record.is_used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Too many incorrect OTP attempts. Please request a new verification code.",
        )

    expected_hash = _hash_otp(normalized_email, payload.otp.strip())
    if not hmac.compare_digest(otp_record.otp_hash, expected_hash):
        otp_record.attempts = (otp_record.attempts or 0) + 1
        remaining = max(0, max_attempts - otp_record.attempts)
        if remaining == 0:
            otp_record.is_used = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Invalid OTP code. {remaining} attempt(s) remaining."
                if remaining > 0
                else "Too many incorrect attempts. Please request a new OTP."
            ),
        )

    otp_record.is_used = True
    user.hashed_password = hash_password(payload.new_password)
    db.commit()
    return {"message": "Password reset successfully. You can now sign in with your new password."}


@router.get("/ai-status")
def ai_status(current_user: User = Depends(get_current_user)):
    return get_ai_status()
