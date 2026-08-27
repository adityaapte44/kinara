"""
models/guest_usage.py — Per-IP counter for the unauthenticated demo limit.

Persisted in the database (rather than an in-memory dict) so the limit
survives process restarts and is shared correctly across multiple workers.
"""
from datetime import datetime

from sqlalchemy import DateTime, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from database import Base, utcnow


class GuestUsage(Base):
    __tablename__ = "guest_usage"

    ip: Mapped[str] = mapped_column(String(64), primary_key=True)
    count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=utcnow, onupdate=utcnow, nullable=False
    )
