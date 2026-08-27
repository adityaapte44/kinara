"""
database.py — SQLAlchemy async engine, session factory, declarative base, and
get_db() dependency for FastAPI routes.
"""
import os
from datetime import datetime, timezone

from dotenv import load_dotenv
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

load_dotenv()


def utcnow() -> datetime:
    """Naive UTC timestamp for DateTime columns/comparisons (the DateTime
    columns in this app are not timezone-aware, so this must stay naive too).
    Uses the non-deprecated datetime.now(timezone.utc) instead of the
    deprecated datetime.utcnow()."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


def normalize_db_url(url: str) -> str:
    """Managed Postgres providers (e.g. Render) hand back a bare
    "postgres://" or "postgresql://" connection string with no async driver
    specified, which SQLAlchemy's async engine cannot use as-is."""
    if url.startswith("postgres://"):
        return url.replace("postgres://", "postgresql+asyncpg://", 1)
    if url.startswith("postgresql://"):
        return url.replace("postgresql://", "postgresql+asyncpg://", 1)
    return url


DATABASE_URL = normalize_db_url(os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./kinara.db"))

# connect_args only needed for SQLite to allow multi-threaded access
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}

async_engine = create_async_engine(
    DATABASE_URL,
    echo=False,
    connect_args=connect_args,
)

AsyncSessionLocal = async_sessionmaker(
    bind=async_engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


class Base(DeclarativeBase):
    pass


async def get_db():
    """FastAPI dependency that yields an async DB session."""
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()
