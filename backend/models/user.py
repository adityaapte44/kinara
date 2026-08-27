"""
models/user.py — User ORM model and Pydantic response schema.
hashed_password is NEVER included in any API response.
"""
import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr
from sqlalchemy import DateTime, String
from sqlalchemy.orm import Mapped, mapped_column

from database import Base, utcnow


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, nullable=False)


class UserResponse(BaseModel):
    id: str
    email: EmailStr
    name: str
    created_at: datetime

    model_config = {"from_attributes": True}
