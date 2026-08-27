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
import os
import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from jose import jwt
from pydantic import BaseModel, Field, field_validator
from slowapi.util import get_remote_address
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from limiter import limiter
from models.guest_usage import GuestUsage
from models.project import Project
from models.user import User
from routes.auth import get_current_user
from services.claude_service import generate_keyframes

logger = logging.getLogger("kinara.generate")

router = APIRouter(tags=["generate"])

GUEST_LIMIT = 2


class GenerateRequest(BaseModel):
    prompt: str = Field(..., min_length=3, max_length=2000)
    refine: Optional[str] = Field(None, max_length=500)
    previous_data: Optional[dict] = None
    project_name: Optional[str] = Field(None, max_length=100)

    @field_validator("prompt", mode="before")
    @classmethod
    def strip_prompt(cls, v):
        return v.strip() if isinstance(v, str) else v

    @field_validator("project_name", mode="before")
    @classmethod
    def strip_project_name(cls, v):
        return v.strip() if isinstance(v, str) else v


def _get_optional_user(request: Request) -> Optional[User]:
    """Try to decode JWT from Authorization header; return None if absent/invalid."""
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    token = auth_header[7:]
    try:
        jwt.decode(token, os.environ["SECRET_KEY"], algorithms=["HS256"])
        return True  # Valid token exists; actual user fetched only if needed
    except Exception:
        return None


@router.post("/generate")
@limiter.limit("10/minute")
async def generate(
    request: Request,
    body: GenerateRequest,
    db: AsyncSession = Depends(get_db),
):
    ip = get_remote_address(request)

    # Try to get authenticated user (optional)
    auth_header = request.headers.get("Authorization", "")
    user: Optional[User] = None
    if auth_header.startswith("Bearer "):
        try:
            user = await get_current_user(request, db)
        except HTTPException:
            user = None

    # Demo mode enforcement for guests
    if user is None:
        result = await db.execute(select(GuestUsage).where(GuestUsage.ip == ip))
        usage = result.scalar_one_or_none()
        count = usage.count if usage else 0
        if count >= GUEST_LIMIT:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "error": "demo_limit_reached",
                    "message": "Sign up free to continue using Kinara",
                },
            )
        if usage:
            usage.count = count + 1
        else:
            db.add(GuestUsage(ip=ip, count=1))
        await db.commit()

    user_id = user.id if user else "guest"
    logger.info("Generate called by user=%s, prompt_len=%d", user_id, len(body.prompt))

    data = await generate_keyframes(
        prompt=body.prompt,
        refine=body.refine,
        previous_data=body.previous_data,
    )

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
