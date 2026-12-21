"""
routes/export.py — File download endpoints for saved projects.

GET /api/export/{project_id}?format=json
GET /api/export/{project_id}?format=csv
GET /api/export/{project_id}?format=blender

All routes require authentication and verify project ownership.
"""
import json
import logging
import re

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import Response
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from limiter import limiter
from models.project import Project
from models.user import User
from routes.auth import get_current_user
from services.export_service import to_blender_script, to_csv, to_json
from services.keyframe_schema import normalize_animation

logger = logging.getLogger("kinara.export")

router = APIRouter(prefix="/export", tags=["export"])

VALID_FORMATS = {"json", "csv", "blender"}


def _safe_filename(name: str) -> str:
    """Strip unsafe characters for use in Content-Disposition headers
    (which must be latin-1, so non-ASCII letters go too)."""
    return re.sub(r"[^\w\-.]", "_", name, flags=re.ASCII)[:50]


@router.get("/{project_id}")
@limiter.limit("20/minute")
async def export_project(
    request: Request,
    project_id: str,
    format: str = "json",
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if format not in VALID_FORMATS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid format. Must be one of: {', '.join(VALID_FORMATS)}",
        )

    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()

    if not project or project.deleted or project.user_id != user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")

    if not project.keyframe_data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Project has no keyframe data")

    try:
        data = normalize_animation(json.loads(project.keyframe_data))
    except ValueError:
        # Rows saved before keyframe data was validated on the way in
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Project keyframe data is not valid")
    safe_name = _safe_filename(project.name)

    if format == "json":
        content = to_json(data)
        media_type = "application/json"
        filename = f"kinara_{safe_name}.json"
    elif format == "csv":
        content = to_csv(data)
        media_type = "text/csv"
        filename = f"kinara_{safe_name}.csv"
    else:  # blender
        content = to_blender_script(data)
        media_type = "text/x-python"
        filename = f"kinara_{safe_name}.py"

    return Response(
        content=content,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
