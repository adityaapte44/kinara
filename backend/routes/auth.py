"""
routes/auth.py — Authentication endpoints.

POST /api/auth/register         — create account, return tokens
POST /api/auth/login            — verify credentials, return tokens
POST /api/auth/refresh          — exchange refresh token for new access token
POST /api/auth/logout           — revoke refresh token
POST /api/auth/forgot-password  — email a reset link if the address exists
POST /api/auth/reset-password   — consume a reset token, set a new password

JWT:
  Access token:  HS256, expires 15 minutes
  Refresh token: random UUID, stored as SHA-256 hash, expires 7 days
  Reset token:   random UUID, stored as SHA-256 hash, expires 1 hour, single-use

bcrypt cost factor: 12
"""
import asyncio
import hashlib
import logging
import os
import re
import secrets
import uuid
from datetime import timedelta

import bcrypt as _bcrypt
from fastapi import APIRouter, Depends, HTTPException, Request, status
from jose import jwt
from pydantic import BaseModel, EmailStr, field_validator
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db, utcnow
from limiter import client_ip, limiter
from models.password_reset_token import PasswordResetToken
from models.refresh_token import RefreshToken
from models.user import User, UserResponse
from services.email_service import send_email

logger = logging.getLogger("kinara.auth")

router = APIRouter(prefix="/auth", tags=["auth"])

BCRYPT_ROUNDS = 12


def _hash_password(password: str) -> str:
    return _bcrypt.hashpw(password.encode(), _bcrypt.gensalt(rounds=BCRYPT_ROUNDS)).decode()


def _verify_password(password: str, hashed: str) -> bool:
    try:
        return _bcrypt.checkpw(password.encode(), hashed.encode())
    except Exception:
        return False


def _validate_password_strength(v: str) -> str:
    v = v.strip()
    if len(v) < 8:
        raise ValueError("Password must be at least 8 characters")
    if len(v) > 128:
        raise ValueError("Password must be at most 128 characters")
    if len(v.encode("utf-8", "replace")) > 72:  # bcrypt's limit; it rejects anything longer
        raise ValueError("Password is too long (at most 72 bytes)")
    if not re.search(r"[A-Z]", v):
        raise ValueError("Password must contain at least one uppercase letter")
    if not re.search(r"[a-z]", v):
        raise ValueError("Password must contain at least one lowercase letter")
    if not re.search(r"\d", v):
        raise ValueError("Password must contain at least one digit")
    return v


# Checked when the email is unknown, so both cases take equally long
_DUMMY_HASH = _hash_password("dummy")

ACCESS_TOKEN_EXPIRE_MINUTES = 15
REFRESH_TOKEN_EXPIRE_DAYS = 7
RESET_TOKEN_EXPIRE_MINUTES = 60


# ---------- helpers ----------

def _sha256(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _create_access_token(user_id: str) -> str:
    expire = utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    return jwt.encode(
        {"sub": user_id, "exp": expire},
        os.environ["SECRET_KEY"],
        algorithm="HS256",
    )


async def _find_user(email: str, db: AsyncSession) -> User | None:
    """Emails are stored lowercase; lower() also finds accounts from before that."""
    result = await db.execute(
        select(User).where(func.lower(User.email) == email).order_by(User.created_at)
    )
    return result.scalars().first()


async def _create_refresh_token(user_id: str, db: AsyncSession) -> str:
    raw = str(uuid.uuid4()) + secrets.token_hex(32)
    token_hash = _sha256(raw)
    expires_at = utcnow() + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    rt = RefreshToken(token_hash=token_hash, user_id=user_id, expires_at=expires_at)
    db.add(rt)
    await db.commit()
    return raw


def _token_response(access: str, refresh: str) -> dict:
    return {"access_token": access, "refresh_token": refresh, "token_type": "bearer"}


# ---------- get_current_user dependency ----------

async def get_current_user(request: Request, db: AsyncSession = Depends(get_db)) -> User:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not authenticated")
    token = auth_header[7:]
    try:
        payload = jwt.decode(token, os.environ["SECRET_KEY"], algorithms=["HS256"])
        user_id: str = payload.get("sub")
        if not user_id:
            raise ValueError("Missing sub")
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token")

    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found")
    return user


# ---------- schemas ----------

class RegisterRequest(BaseModel):
    email: EmailStr
    password: str
    name: str

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v):
        return v.strip().lower() if isinstance(v, str) else v

    @field_validator("name")
    @classmethod
    def validate_name(cls, v):
        v = v.strip()
        if len(v) < 1 or len(v) > 100:
            raise ValueError("Name must be 1-100 characters")
        if "<" in v or ">" in v:
            raise ValueError("Name contains invalid characters")
        return v

    @field_validator("password")
    @classmethod
    def validate_password(cls, v):
        return _validate_password_strength(v)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v):
        return v.strip().lower() if isinstance(v, str) else v

    @field_validator("password")
    @classmethod
    def strip_password(cls, v):
        return v.strip()


class RefreshRequest(BaseModel):
    refresh_token: str


class LogoutRequest(BaseModel):
    refresh_token: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v):
        return v.strip().lower() if isinstance(v, str) else v


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def validate_new_password(cls, v):
        return _validate_password_strength(v)


# ---------- endpoints ----------

@router.post("/register")
@limiter.limit("3/minute")
async def register(
    request: Request,
    body: RegisterRequest,
    db: AsyncSession = Depends(get_db),
):
    already_registered = HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")
    if await _find_user(body.email, db):
        raise already_registered

    hashed = await asyncio.to_thread(_hash_password, body.password)
    user = User(email=body.email, hashed_password=hashed, name=body.name)
    db.add(user)
    try:
        await db.flush()
    except IntegrityError:  # registered by another request in the meantime
        await db.rollback()
        raise already_registered

    access = _create_access_token(user.id)
    refresh = await _create_refresh_token(user.id, db)
    logger.info("New user registered: %s", body.email)
    return _token_response(access, refresh)


@router.post("/login")
@limiter.limit("5/minute")
async def login(
    request: Request,
    body: LoginRequest,
    db: AsyncSession = Depends(get_db),
):
    ip = client_ip(request)
    user = await _find_user(body.email, db)

    # Constant-time check: always verify even on missing user to prevent timing attacks
    candidate_hash = user.hashed_password if user else _DUMMY_HASH
    valid = await asyncio.to_thread(_verify_password, body.password, candidate_hash)

    if not user or not valid:
        logger.warning("Failed login for %s from %s", body.email, ip)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    access = _create_access_token(user.id)
    refresh = await _create_refresh_token(user.id, db)
    return _token_response(access, refresh)


@router.post("/refresh")
async def refresh_token(body: RefreshRequest, db: AsyncSession = Depends(get_db)):
    token_hash = _sha256(body.refresh_token)
    result = await db.execute(
        select(RefreshToken).where(RefreshToken.token_hash == token_hash)
    )
    rt = result.scalar_one_or_none()

    if not rt or rt.revoked or rt.expires_at < utcnow():
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired refresh token")

    access = _create_access_token(rt.user_id)
    return {"access_token": access, "token_type": "bearer"}


@router.post("/logout")
async def logout(body: LogoutRequest, db: AsyncSession = Depends(get_db)):
    token_hash = _sha256(body.refresh_token)
    result = await db.execute(
        select(RefreshToken).where(RefreshToken.token_hash == token_hash)
    )
    rt = result.scalar_one_or_none()
    if rt:
        rt.revoked = True
        await db.commit()
    return {"message": "Logged out"}


_FORGOT_PASSWORD_GENERIC_MESSAGE = "If an account exists for that email, a reset link has been sent."


@router.post("/forgot-password")
@limiter.limit("3/minute")
async def forgot_password(
    request: Request,
    body: ForgotPasswordRequest,
    db: AsyncSession = Depends(get_db),
):
    """Always returns the same generic message regardless of whether the
    email is registered, so this endpoint can't be used to enumerate
    accounts."""
    user = await _find_user(body.email, db)

    if user:
        raw = str(uuid.uuid4()) + secrets.token_hex(32)
        token_hash = _sha256(raw)
        expires_at = utcnow() + timedelta(minutes=RESET_TOKEN_EXPIRE_MINUTES)
        db.add(PasswordResetToken(token_hash=token_hash, user_id=user.id, expires_at=expires_at))
        await db.commit()

        frontend_url = os.environ.get("FRONTEND_URL", "http://localhost:5173").rstrip("/")
        reset_link = f"{frontend_url}/reset-password?token={raw}"
        try:
            await asyncio.to_thread(
                send_email,
                to=user.email,
                subject="Reset your Kinara password",
                text_body=(
                    f"Hi {user.name},\n\n"
                    f"Click the link below to reset your Kinara password. "
                    f"This link expires in {RESET_TOKEN_EXPIRE_MINUTES} minutes.\n\n"
                    f"{reset_link}\n\n"
                    "If you didn't request this, you can safely ignore this email."
                ),
            )
        except RuntimeError:
            # Don't leak delivery failures to the caller — already logged by email_service.
            pass

    return {"message": _FORGOT_PASSWORD_GENERIC_MESSAGE}


@router.post("/reset-password")
@limiter.limit("5/minute")
async def reset_password(
    request: Request,
    body: ResetPasswordRequest,
    db: AsyncSession = Depends(get_db),
):
    token_hash = _sha256(body.token)
    result = await db.execute(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash)
    )
    reset_token = result.scalar_one_or_none()

    if not reset_token or reset_token.used or reset_token.expires_at < utcnow():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token")

    user_result = await db.execute(select(User).where(User.id == reset_token.user_id))
    user = user_result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or expired reset token")

    user.hashed_password = await asyncio.to_thread(_hash_password, body.new_password)
    # Use up this link and any other outstanding ones
    await db.execute(
        update(PasswordResetToken).where(PasswordResetToken.user_id == user.id).values(used=True)
    )

    # Resetting the password invalidates every existing session.
    existing_refresh = await db.execute(
        select(RefreshToken).where(RefreshToken.user_id == user.id, RefreshToken.revoked == False)  # noqa: E712
    )
    for rt in existing_refresh.scalars().all():
        rt.revoked = True

    await db.commit()
    logger.info("Password reset for user %s", user.id)
    return {"message": "Password has been reset. Please log in again."}
