"""
tests/conftest.py — Shared pytest configuration.
"""
import pytest


@pytest.fixture(autouse=True)
def reset_rate_limiters():
    """The shared Limiter's in-memory storage persists across tests in the
    same pytest process (e.g. the 3/minute register limit would otherwise
    get exceeded by the 4th test that registers a user)."""
    from limiter import limiter

    limiter.reset()
