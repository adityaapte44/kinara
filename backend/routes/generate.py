"""
routes/generate.py — POST /api/generate

Supports both authenticated users and unauthenticated guests (demo mode).

Demo mode:
  - Guests get 2 free generations (tracked per IP in the guest_usage table,
    so the limit survives restarts and is shared across worker processes)
  - On the 3rd attempt, returns 403 with demo_limit_reached error code
  - Authenticated users bypass the demo limit entirely

Auto-save:
  - If user is authenticated AND project_name is provided, the result
    is automatically saved as a new Project in the database.
"""
import json
import logging
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from limiter import client_ip, limiter
from models.guest_usage import GuestUsage
from models.project import Project
from models.user import User
from routes.auth import get_current_user
from services.claude_service import generate_keyframes
from services.keyframe_schema import AnimationData

logger = logging.getLogger("kinara.generate")

router = APIRouter(tags=["generate"])

GUEST_LIMIT = 2
MAX_PREVIOUS_DATA_CHARS = 100_000  # it's sent to Claude, so size is cost


class GenerateRequest(BaseModel):
    prompt: str = Field(..., min_length=3, max_length=2000)
    refine: Optional[str] = Field(None, max_length=500)
    previous_data: Optional[AnimationData] = None
    project_name: Optional[str] = Field(None, max_length=100)

    @field_validator("prompt", mode="before")
    @classmethod
    def strip_prompt(cls, v):
        return v.strip() if isinstance(v, str) else v

    @field_validator("previous_data")
    @classmethod
    def limit_previous_data(cls, v):
        if v and len(v.model_dump_json()) > MAX_PREVIOUS_DATA_CHARS:
            raise ValueError("This animation is too large to refine")
        return v

    @field_validator("project_name", mode="before")
    @classmethod
    def strip_project_name(cls, v):
        return v.strip() if isinstance(v, str) else v


async def _claim_guest_generation(ip: str, db: AsyncSession) -> bool:
    """Count one generation for this IP, or return False if none are left.
    The check and the increment are one statement, so parallel requests
    can't slip past the limit."""
    claim = (
        update(GuestUsage)
        .where(GuestUsage.ip == ip, GuestUsage.count < GUEST_LIMIT)
        .values(count=GuestUsage.count + 1)
    )
    claimed = (await db.execute(claim)).rowcount > 0
    if not claimed:
        try:
            db.add(GuestUsage(ip=ip, count=1))
            await db.commit()
            return True
        except IntegrityError:  # the IP has a row: at the limit, or just added by a parallel request
            await db.rollback()
            claimed = (await db.execute(claim)).rowcount > 0
    await db.commit()
    return claimed


async def _refund_guest_generation(ip: str, db: AsyncSession) -> None:
    await db.execute(
        update(GuestUsage).where(GuestUsage.ip == ip, GuestUsage.count > 0).values(count=GuestUsage.count - 1)
    )
    await db.commit()


@router.post("/generate")
@limiter.limit("10/minute")
async def generate(
    request: Request,
    body: GenerateRequest,
    db: AsyncSession = Depends(get_db),
):
    ip = client_ip(request)

    # No token means guest. A bad or expired one is a 401, so the client renews
    # it instead of a signed-in user silently using up the guest limit.
    user: Optional[User] = None
    if request.headers.get("Authorization", "").startswith("Bearer "):
        user = await get_current_user(request, db)

    # Demo mode enforcement for guests
    if user is None:
        if not await _claim_guest_generation(ip, db):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "error": "demo_limit_reached",
                    "message": "Sign up free to continue using Kinara",
                },
            )

    user_id = user.id if user else "guest"
    logger.info("Generate called by user=%s, prompt_len=%d", user_id, len(body.prompt))

    try:
        data = await generate_keyframes(
            prompt=body.prompt,
            refine=body.refine,
            previous_data=body.previous_data.model_dump() if body.previous_data else None,
        )
    except Exception:
        if user is None:
            await _refund_guest_generation(ip, db)
        raise

    generation_id = str(uuid.uuid4())
    saved = False

    # Auto-save if authenticated and project_name provided
    if user and body.project_name:
        project = Project(
            user_id=user.id,
            name=body.project_name,
            description="",
            keyframe_data=json.dumps(data),
        )
        db.add(project)
        await db.commit()
        await db.refresh(project)
        generation_id = project.id
        saved = True

    return {
        "scene": data.get("scene", ""),
        "objects": data.get("objects", []),
        "generation_id": generation_id,
        "saved": saved,
    }
