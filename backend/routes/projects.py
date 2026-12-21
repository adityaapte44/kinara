"""
routes/projects.py — CRUD for saved animation projects.

All routes require authentication. Ownership is verified on every
per-project operation — never trust the client's claimed user ID.

Deletes are soft: the row is marked deleted=True, not removed.
"""
import json
import logging
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from limiter import limiter
from models.project import Project
from models.user import User
from routes.auth import get_current_user
from services.keyframe_schema import AnimationData

logger = logging.getLogger("kinara.projects")

router = APIRouter(prefix="/projects", tags=["projects"])


ProjectName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class ProjectCreate(BaseModel):
    name: ProjectName
    description: Optional[str] = Field("", max_length=500)
    keyframe_data: AnimationData


class ProjectUpdate(BaseModel):
    name: Optional[ProjectName] = None
    description: Optional[str] = Field(None, max_length=500)
    keyframe_data: Optional[AnimationData] = None


class ProjectSummary(BaseModel):
    id: str
    name: str
    description: Optional[str]
    created_at: str

    model_config = {"from_attributes": True}


def _assert_ownership(project: Optional[Project], user_id: str):
    if not project or project.deleted or project.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")


def _count_keyframes(project: Project) -> dict:
    """Totals for the project list, without sending all the keyframes."""
    try:
        objects = json.loads(project.keyframe_data or "{}").get("objects", [])
        return {
            "object_count": len(objects),
            "keyframe_count": sum(len(o["keyframes"]) for o in objects),
        }
    except (AttributeError, KeyError, TypeError, ValueError):  # saved before data was validated
        return {"object_count": 0, "keyframe_count": 0}


@router.get("")
@limiter.limit("60/minute")
async def list_projects(
    request: Request,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Project)
        .where(Project.user_id == user.id, Project.deleted == False)  # noqa: E712
        .order_by(Project.created_at.desc())
    )
    projects = result.scalars().all()
    return [
        {
            "id": p.id,
            "name": p.name,
            "description": p.description,
            "created_at": p.created_at.isoformat(),
            **_count_keyframes(p),
        }
        for p in projects
    ]


@router.post("", status_code=status.HTTP_201_CREATED)
@limiter.limit("60/minute")
async def create_project(
    request: Request,
    body: ProjectCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    project = Project(
        user_id=user.id,
        name=body.name,
        description=(body.description or "").strip(),
        keyframe_data=body.keyframe_data.model_dump_json(),
    )
    db.add(project)
    await db.commit()
    await db.refresh(project)
    return {
        "id": project.id,
        "name": project.name,
        "description": project.description,
        "created_at": project.created_at.isoformat(),
    }


@router.get("/{project_id}")
@limiter.limit("60/minute")
async def get_project(
    request: Request,
    project_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    _assert_ownership(project, user.id)
    return {
        "id": project.id,
        "name": project.name,
        "description": project.description,
        "keyframe_data": json.loads(project.keyframe_data) if project.keyframe_data else None,
        "created_at": project.created_at.isoformat(),
        "updated_at": project.updated_at.isoformat(),
    }


@router.put("/{project_id}")
@limiter.limit("60/minute")
async def update_project(
    request: Request,
    project_id: str,
    body: ProjectUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    _assert_ownership(project, user.id)

    if body.name is not None:
        project.name = body.name
    if body.description is not None:
        project.description = body.description.strip()
    if body.keyframe_data is not None:
        project.keyframe_data = body.keyframe_data.model_dump_json()

    await db.commit()
    await db.refresh(project)
    return {
        "id": project.id,
        "name": project.name,
        "description": project.description,
        "keyframe_data": json.loads(project.keyframe_data) if project.keyframe_data else None,
        "created_at": project.created_at.isoformat(),
        "updated_at": project.updated_at.isoformat(),
    }


@router.delete("/{project_id}")
@limiter.limit("60/minute")
async def delete_project(
    request: Request,
    project_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(select(Project).where(Project.id == project_id))
    project = result.scalar_one_or_none()
    _assert_ownership(project, user.id)
    project.deleted = True
    await db.commit()
    return {"message": "Project deleted"}
