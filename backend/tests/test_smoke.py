"""
tests/test_smoke.py — Backend smoke tests.

Uses pytest + httpx AsyncClient with an in-memory SQLite test database.
Claude API calls are mocked so tests never hit the real API.

Covers auth (register/login/refresh/logout, expired/malformed/unknown-user
tokens), generate (validation, guest demo limit, auto-save), and the
projects/export CRUD routes (ownership checks, all export formats).
"""
import importlib.util
import json
import os
import shutil
import subprocess
import sys
from datetime import timedelta

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

# Set environment variables BEFORE importing the app
os.environ.setdefault("SECRET_KEY", "test-secret-key-that-is-32-chars-long!!")
os.environ.setdefault("ANTHROPIC_API_KEY", "test-key")
os.environ.setdefault("ENV", "development")
os.environ.setdefault("ALLOWED_ORIGINS", "http://localhost:5173")
os.environ.setdefault("DATABASE_URL", "sqlite+aiosqlite:///:memory:")

import database  # noqa: E402

# Override the engine with an in-memory SQLite instance
TEST_DATABASE_URL = "sqlite+aiosqlite:///:memory:"
test_engine = create_async_engine(TEST_DATABASE_URL, connect_args={"check_same_thread": False})
TestSessionLocal = async_sessionmaker(bind=test_engine, expire_on_commit=False)

database.async_engine = test_engine
database.AsyncSessionLocal = TestSessionLocal

from database import Base, get_db  # noqa: E402
from main import app  # noqa: E402

MOCK_KEYFRAME_DATA = {
    "scene": "Test animation",
    "objects": [
        {
            "name": "ball",
            "keyframes": [
                {"frame": 0, "x": 0.0, "y": 0.0, "z": 0.0,
                 "rotation_x": 0.0, "rotation_y": 0.0, "rotation_z": 0.0,
                 "scale": 1.0, "opacity": 1.0, "easing": "ease_out"},
                {"frame": 24, "x": 0.0, "y": -5.0, "z": 0.0,
                 "rotation_x": 0.0, "rotation_y": 0.0, "rotation_z": 0.0,
                 "scale": 1.0, "opacity": 1.0, "easing": "bounce"},
            ],
        }
    ],
}


@pytest_asyncio.fixture(scope="function", autouse=True)
async def setup_db():
    """Create all tables before each test, drop after."""
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac


@pytest_asyncio.fixture
async def registered_user(client):
    """Register a test user and return their credentials + tokens."""
    payload = {"email": "test@example.com", "password": "Password1", "name": "Tester"}
    resp = await client.post("/api/auth/register", json=payload)
    assert resp.status_code == 200
    return {"email": "test@example.com", "password": "Password1", **resp.json()}


# ---------- Test cases ----------

@pytest.mark.asyncio
async def test_health(client):
    resp = await client.get("/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


@pytest.mark.asyncio
@pytest.mark.parametrize("method", ["GET", "POST", "PUT", "DELETE"])
async def test_cors_preflight_allows_project_methods(client, method):
    """The projects API uses all four methods (PUT for updates), so a browser
    on an allowed origin must be able to preflight each of them."""
    resp = await client.options(
        "/api/projects/some-id",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": method,
            "Access-Control-Request-Headers": "Authorization, Content-Type",
        },
    )
    assert resp.status_code == 200
    assert method in resp.headers["access-control-allow-methods"]
    assert resp.headers["access-control-allow-origin"] == "http://localhost:5173"


@pytest.mark.asyncio
async def test_register_valid(client):
    resp = await client.post(
        "/api/auth/register",
        json={"email": "alice@example.com", "password": "StrongPass1", "name": "Alice"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert "access_token" in data
    assert "refresh_token" in data


@pytest.mark.asyncio
async def test_register_weak_password(client):
    resp = await client.post(
        "/api/auth/register",
        json={"email": "bob@example.com", "password": "weak", "name": "Bob"},
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_register_duplicate_email(client, registered_user):
    resp = await client.post(
        "/api/auth/register",
        json={"email": registered_user["email"], "password": "Password1", "name": "Dup"},
    )
    assert resp.status_code == 409


@pytest.mark.asyncio
async def test_login_correct(client, registered_user):
    resp = await client.post(
        "/api/auth/login",
        json={"email": registered_user["email"], "password": registered_user["password"]},
    )
    assert resp.status_code == 200
    assert "access_token" in resp.json()


@pytest.mark.asyncio
async def test_login_wrong_password(client, registered_user):
    resp = await client.post(
        "/api/auth/login",
        json={"email": registered_user["email"], "password": "WrongPass1"},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_refresh_valid(client, registered_user):
    resp = await client.post(
        "/api/auth/refresh",
        json={"refresh_token": registered_user["refresh_token"]},
    )
    assert resp.status_code == 200
    assert "access_token" in resp.json()


@pytest.mark.asyncio
async def test_logout_valid(client, registered_user):
    resp = await client.post(
        "/api/auth/logout",
        json={"refresh_token": registered_user["refresh_token"]},
    )
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_refresh_invalid_token(client):
    resp = await client.post("/api/auth/refresh", json={"refresh_token": "not-a-real-token"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_refresh_revoked_token(client, registered_user):
    refresh = registered_user["refresh_token"]
    await client.post("/api/auth/logout", json={"refresh_token": refresh})

    resp = await client.post("/api/auth/refresh", json={"refresh_token": refresh})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_get_current_user_expired_token(client, registered_user):
    from jose import jwt

    expired = jwt.encode(
        {"sub": "some-user-id", "exp": database.utcnow() - timedelta(minutes=1)},
        os.environ["SECRET_KEY"],
        algorithm="HS256",
    )
    resp = await client.get("/api/projects", headers={"Authorization": f"Bearer {expired}"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_get_current_user_malformed_token(client):
    resp = await client.get("/api/projects", headers={"Authorization": "Bearer not.a.jwt"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_get_current_user_unknown_user(client, registered_user):
    """A well-formed, unexpired token whose subject no longer exists (e.g. the
    user row was removed) must be rejected, not treated as authenticated."""
    from jose import jwt

    ghost_token = jwt.encode(
        {"sub": "user-id-that-does-not-exist", "exp": database.utcnow() + timedelta(minutes=15)},
        os.environ["SECRET_KEY"],
        algorithm="HS256",
    )
    resp = await client.get("/api/projects", headers={"Authorization": f"Bearer {ghost_token}"})
    assert resp.status_code == 401


# ---------- password reset ----------

async def _request_reset_token(client, monkeypatch, email="test@example.com"):
    """Trigger forgot-password, capture the email that would have been sent,
    and pull the raw reset token out of the reset link."""
    import re

    captured = {}

    def fake_send_email(to, subject, text_body):
        captured["to"] = to
        captured["text_body"] = text_body

    monkeypatch.setattr("routes.auth.send_email", fake_send_email)

    resp = await client.post("/api/auth/forgot-password", json={"email": email})
    assert resp.status_code == 200
    match = re.search(r"token=(\S+)", captured["text_body"])
    assert match, "reset link not found in email body"
    return match.group(1)


@pytest.mark.asyncio
async def test_forgot_password_sends_email_for_known_user(client, registered_user, monkeypatch):
    sent = {}
    monkeypatch.setattr(
        "routes.auth.send_email",
        lambda to, subject, text_body: sent.update(to=to, text_body=text_body),
    )

    resp = await client.post("/api/auth/forgot-password", json={"email": "test@example.com"})
    assert resp.status_code == 200
    assert sent["to"] == "test@example.com"
    assert "reset-password?token=" in sent["text_body"]


@pytest.mark.asyncio
async def test_forgot_password_unknown_user_no_email_same_response(client, registered_user, monkeypatch):
    """Response must not reveal whether the email is registered."""
    called = []
    monkeypatch.setattr("routes.auth.send_email", lambda **kwargs: called.append(kwargs))

    known = await client.post("/api/auth/forgot-password", json={"email": "test@example.com"})
    unknown = await client.post("/api/auth/forgot-password", json={"email": "nobody@example.com"})

    assert known.status_code == 200
    assert unknown.status_code == 200
    assert known.json() == unknown.json()
    assert len(called) == 1  # only the known user triggered an email


@pytest.mark.asyncio
async def test_reset_password_full_flow(client, registered_user, monkeypatch):
    token = await _request_reset_token(client, monkeypatch)

    resp = await client.post(
        "/api/auth/reset-password",
        json={"token": token, "new_password": "NewPassword1"},
    )
    assert resp.status_code == 200

    old_login = await client.post(
        "/api/auth/login",
        json={"email": "test@example.com", "password": registered_user["password"]},
    )
    assert old_login.status_code == 401

    new_login = await client.post(
        "/api/auth/login",
        json={"email": "test@example.com", "password": "NewPassword1"},
    )
    assert new_login.status_code == 200


@pytest.mark.asyncio
async def test_reset_password_token_is_single_use(client, registered_user, monkeypatch):
    token = await _request_reset_token(client, monkeypatch)

    first = await client.post(
        "/api/auth/reset-password",
        json={"token": token, "new_password": "NewPassword1"},
    )
    assert first.status_code == 200

    second = await client.post(
        "/api/auth/reset-password",
        json={"token": token, "new_password": "AnotherPass2"},
    )
    assert second.status_code == 400


@pytest.mark.asyncio
async def test_reset_password_invalidates_existing_refresh_tokens(client, registered_user, monkeypatch):
    old_refresh = registered_user["refresh_token"]
    token = await _request_reset_token(client, monkeypatch)

    resp = await client.post(
        "/api/auth/reset-password",
        json={"token": token, "new_password": "NewPassword1"},
    )
    assert resp.status_code == 200

    refresh_resp = await client.post("/api/auth/refresh", json={"refresh_token": old_refresh})
    assert refresh_resp.status_code == 401


@pytest.mark.asyncio
async def test_reset_password_invalid_token(client):
    resp = await client.post(
        "/api/auth/reset-password",
        json={"token": "not-a-real-token", "new_password": "NewPassword1"},
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_reset_password_expired_token(client, registered_user, monkeypatch):
    import hashlib

    from models.password_reset_token import PasswordResetToken

    token = await _request_reset_token(client, monkeypatch)

    import database

    async with database.AsyncSessionLocal() as session:
        from sqlalchemy import update
        token_hash = hashlib.sha256(token.encode()).hexdigest()
        await session.execute(
            update(PasswordResetToken)
            .where(PasswordResetToken.token_hash == token_hash)
            .values(expires_at=database.utcnow() - timedelta(minutes=1))
        )
        await session.commit()

    resp = await client.post(
        "/api/auth/reset-password",
        json={"token": token, "new_password": "NewPassword1"},
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_reset_password_weak_password(client, registered_user, monkeypatch):
    token = await _request_reset_token(client, monkeypatch)

    resp = await client.post(
        "/api/auth/reset-password",
        json={"token": token, "new_password": "weak"},
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_generate_no_body(client):
    resp = await client.post("/api/generate")
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_generate_prompt_too_short(client):
    resp = await client.post("/api/generate", json={"prompt": "ab"})
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_generate_prompt_too_long(client):
    resp = await client.post("/api/generate", json={"prompt": "x" * 2001})
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_projects_no_auth(client):
    resp = await client.get("/api/projects")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_generate_guest_first_attempt(client, monkeypatch):
    """Guest first attempt should be allowed (mocking Claude)."""

    async def mock_generate_keyframes(prompt, refine=None, previous_data=None):
        return MOCK_KEYFRAME_DATA

    monkeypatch.setattr("routes.generate.generate_keyframes", mock_generate_keyframes)

    resp = await client.post("/api/generate", json={"prompt": "A ball drops"})
    assert resp.status_code == 200
    data = resp.json()
    assert "objects" in data


@pytest.mark.asyncio
async def test_generate_guest_limit_exceeded(client, monkeypatch):
    """Guest 3rd attempt should return 403 demo_limit_reached. The guest
    counter is persisted in the guest_usage table (per IP), so we drive it
    with real requests rather than poking internal state."""

    async def mock_generate_keyframes(prompt, refine=None, previous_data=None):
        return MOCK_KEYFRAME_DATA

    monkeypatch.setattr("routes.generate.generate_keyframes", mock_generate_keyframes)

    for _ in range(2):
        resp = await client.post("/api/generate", json={"prompt": "A ball drops"})
        assert resp.status_code == 200

    resp = await client.post("/api/generate", json={"prompt": "A ball drops"})
    assert resp.status_code == 403
    data = resp.json()
    assert data["detail"]["error"] == "demo_limit_reached"


@pytest.mark.asyncio
async def test_generate_authenticated_bypasses_guest_limit(client, registered_user, monkeypatch):
    """Authenticated users are never subject to the guest demo limit."""
    token = registered_user["access_token"]

    async def mock_generate_keyframes(prompt, refine=None, previous_data=None):
        return MOCK_KEYFRAME_DATA

    monkeypatch.setattr("routes.generate.generate_keyframes", mock_generate_keyframes)

    # Exhaust the guest limit as an unauthenticated caller first.
    for _ in range(2):
        resp = await client.post("/api/generate", json={"prompt": "A ball drops"})
        assert resp.status_code == 200
    blocked = await client.post("/api/generate", json={"prompt": "A ball drops"})
    assert blocked.status_code == 403

    # The same client, now authenticated, should still succeed.
    resp = await client.post(
        "/api/generate",
        json={"prompt": "A ball drops"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["saved"] is False


@pytest.mark.asyncio
async def test_generate_authenticated_autosave(client, registered_user, monkeypatch):
    """Authenticated + project_name provided should auto-save a new Project."""
    token = registered_user["access_token"]

    async def mock_generate_keyframes(prompt, refine=None, previous_data=None):
        return MOCK_KEYFRAME_DATA

    monkeypatch.setattr("routes.generate.generate_keyframes", mock_generate_keyframes)

    resp = await client.post(
        "/api/generate",
        json={"prompt": "A ball drops", "project_name": "Auto Saved"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["saved"] is True
    assert data["generation_id"]

    list_resp = await client.get("/api/projects", headers={"Authorization": f"Bearer {token}"})
    names = {p["name"] for p in list_resp.json()}
    assert "Auto Saved" in names


@pytest.mark.asyncio
async def test_generate_authenticated_no_project_name_not_saved(client, registered_user, monkeypatch):
    """Authenticated but no project_name: generation succeeds but nothing is saved."""
    token = registered_user["access_token"]

    async def mock_generate_keyframes(prompt, refine=None, previous_data=None):
        return MOCK_KEYFRAME_DATA

    monkeypatch.setattr("routes.generate.generate_keyframes", mock_generate_keyframes)

    resp = await client.post(
        "/api/generate",
        json={"prompt": "A ball drops"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert resp.json()["saved"] is False

    list_resp = await client.get("/api/projects", headers={"Authorization": f"Bearer {token}"})
    assert list_resp.json() == []


# ---------- projects: CRUD ----------

async def _create_project(client, token, name="My Animation"):
    resp = await client.post(
        "/api/projects",
        json={"name": name, "description": "", "keyframe_data": MOCK_KEYFRAME_DATA},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 201
    return resp.json()


async def _register_second_user(client):
    resp = await client.post(
        "/api/auth/register",
        json={"email": "other@example.com", "password": "Password1", "name": "Other"},
    )
    return resp.json()["access_token"]


@pytest.mark.asyncio
async def test_create_project(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token, name="A New Animation")
    assert project["name"] == "A New Animation"
    assert project["description"] == ""
    assert "id" in project
    assert "created_at" in project


@pytest.mark.asyncio
async def test_create_project_requires_auth(client):
    resp = await client.post(
        "/api/projects",
        json={"name": "X", "keyframe_data": MOCK_KEYFRAME_DATA},
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_create_project_missing_name(client, registered_user):
    token = registered_user["access_token"]
    resp = await client.post(
        "/api/projects",
        json={"keyframe_data": MOCK_KEYFRAME_DATA},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_list_projects(client, registered_user):
    token = registered_user["access_token"]
    await _create_project(client, token, name="First")
    await _create_project(client, token, name="Second")

    resp = await client.get("/api/projects", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    names = {p["name"] for p in resp.json()}
    assert names == {"First", "Second"}


@pytest.mark.asyncio
async def test_list_projects_excludes_other_users(client, registered_user):
    token = registered_user["access_token"]
    await _create_project(client, token, name="Mine")

    other_token = await _register_second_user(client)
    resp = await client.get("/api/projects", headers={"Authorization": f"Bearer {other_token}"})
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_get_project(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    resp = await client.get(f"/api/projects/{project['id']}", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["id"] == project["id"]
    assert data["keyframe_data"] == MOCK_KEYFRAME_DATA
    assert "updated_at" in data


@pytest.mark.asyncio
async def test_get_project_not_found(client, registered_user):
    token = registered_user["access_token"]
    resp = await client.get("/api/projects/does-not-exist", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_get_project_wrong_owner(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    other_token = await _register_second_user(client)
    resp = await client.get(f"/api/projects/{project['id']}", headers={"Authorization": f"Bearer {other_token}"})
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_delete_project(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    resp = await client.delete(f"/api/projects/{project['id']}", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200

    # Soft-deleted: no longer retrievable or listed
    get_resp = await client.get(f"/api/projects/{project['id']}", headers={"Authorization": f"Bearer {token}"})
    assert get_resp.status_code == 404
    list_resp = await client.get("/api/projects", headers={"Authorization": f"Bearer {token}"})
    assert list_resp.json() == []


@pytest.mark.asyncio
async def test_delete_project_wrong_owner(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    other_token = await _register_second_user(client)
    resp = await client.delete(f"/api/projects/{project['id']}", headers={"Authorization": f"Bearer {other_token}"})
    assert resp.status_code == 404

    # Untouched for the actual owner
    get_resp = await client.get(f"/api/projects/{project['id']}", headers={"Authorization": f"Bearer {token}"})
    assert get_resp.status_code == 200


@pytest.mark.asyncio
async def test_update_project(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    new_data = {"scene": "Updated scene", "objects": []}
    resp = await client.put(
        f"/api/projects/{project['id']}",
        json={"name": "Renamed", "keyframe_data": new_data},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    updated = resp.json()
    assert updated["id"] == project["id"]
    assert updated["name"] == "Renamed"
    assert updated["keyframe_data"] == new_data

    # Confirm it was updated in place, not duplicated
    list_resp = await client.get("/api/projects", headers={"Authorization": f"Bearer {token}"})
    assert len(list_resp.json()) == 1


@pytest.mark.asyncio
async def test_update_project_partial(client, registered_user):
    """Fields omitted from the body should be left unchanged."""
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    resp = await client.put(
        f"/api/projects/{project['id']}",
        json={"description": "New description"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    updated = resp.json()
    assert updated["name"] == project["name"]
    assert updated["description"] == "New description"
    assert updated["keyframe_data"] == MOCK_KEYFRAME_DATA


@pytest.mark.asyncio
async def test_update_project_requires_auth(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    resp = await client.put(f"/api/projects/{project['id']}", json={"name": "Hacked"})
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_update_project_wrong_owner(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    other_token = await _register_second_user(client)

    resp = await client.put(
        f"/api/projects/{project['id']}",
        json={"name": "Stolen"},
        headers={"Authorization": f"Bearer {other_token}"},
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_update_project_not_found(client, registered_user):
    token = registered_user["access_token"]
    resp = await client.put(
        "/api/projects/does-not-exist",
        json={"name": "Ghost"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 404


# ---------- export ----------

@pytest.mark.asyncio
async def test_export_json(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    resp = await client.get(
        f"/api/export/{project['id']}",
        params={"format": "json"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("application/json")
    assert "attachment" in resp.headers["content-disposition"]
    assert json.loads(resp.text) == MOCK_KEYFRAME_DATA


@pytest.mark.asyncio
async def test_export_csv(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    resp = await client.get(
        f"/api/export/{project['id']}",
        params={"format": "csv"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("text/csv")
    lines = resp.text.strip().splitlines()
    assert lines[0] == "object_name,frame,x,y,z,rotation_x,rotation_y,rotation_z,scale,opacity,easing"
    # One data row per keyframe across all objects (2 for "ball" in MOCK_KEYFRAME_DATA)
    assert len(lines) == 1 + len(MOCK_KEYFRAME_DATA["objects"][0]["keyframes"])


@pytest.mark.asyncio
async def test_export_blender(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    resp = await client.get(
        f"/api/export/{project['id']}",
        params={"format": "blender"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("text/x-python")
    assert "import bpy" in resp.text
    assert 'obj_name = "ball"' in resp.text



def test_blender_script_converts_y_up_to_z_up():
    """Kinara's y is vertical and z is depth; Blender's z is vertical."""
    from services.export_service import to_blender_script

    data = {"scene": "axes", "objects": [{"name": "ball", "keyframes": [
        {"frame": 0, "x": 1.0, "y": 2.0, "z": 3.0, "rotation_x": 10.0, "rotation_y": 20.0,
         "rotation_z": 30.0, "scale": 1.0, "opacity": 1.0, "easing": "linear"},
    ]}]}
    script = to_blender_script(data)
    assert "obj.location = (1.0, -3.0, 2.0)" in script
    assert "obj.rotation_euler = (radians(10.0), radians(-30.0), radians(20.0))" in script


# Blender interpolation/easing each Kinara easing should produce
BLENDER_EASING = {
    "linear": ("LINEAR", "AUTO"),
    "ease_in": ("SINE", "EASE_IN"),
    "ease_out": ("SINE", "EASE_OUT"),
    "ease_in_out": ("SINE", "EASE_IN_OUT"),
    "spring": ("ELASTIC", "EASE_OUT"),
    "bounce": ("BOUNCE", "EASE_OUT"),
}


def _blender_command(script_path):
    """Command that runs a script with Blender's Python, or None if there is
    no Blender here. Uses, in order: $BLENDER_PYTHON (a Python with the bpy
    module, e.g. `pip install bpy`), bpy importable from this Python, or a
    `blender` binary on PATH."""
    if os.getenv("BLENDER_PYTHON"):
        return [os.environ["BLENDER_PYTHON"], str(script_path)]
    if importlib.util.find_spec("bpy") is not None:
        return [sys.executable, str(script_path)]
    blender = shutil.which("blender")
    if blender:
        return [blender, "--background", "--factory-startup",
                "--python-exit-code", "1", "--python", str(script_path)]
    return None


def _run_blender_script(script, data, tmp_path):
    """Run an exported script in Blender, then check every keyframe it made."""
    expected = {
        obj["name"]: {kf["frame"]: BLENDER_EASING[kf["easing"]] for kf in obj["keyframes"]}
        for obj in data["objects"]
    }
    check = f"""

# ---- test epilogue: verify what the script created ----
EXPECTED = {expected!r}
for name, keys in EXPECTED.items():
    obj = bpy.data.objects[name]
    curves = kinara_fcurves(obj)
    assert len(curves) == 9, (name, len(curves))  # location, rotation, scale x 3
    for fc in curves:
        assert len(fc.keyframe_points) == len(keys), (name, fc.data_path)
        for kp in fc.keyframe_points:
            want = keys[int(kp.co[0])]
            got = (kp.interpolation, kp.easing)
            assert got == want, (name, fc.data_path, kp.co[0], got, want)
            assert kp.handle_left_type == kp.handle_right_type == "AUTO_CLAMPED"
print("KINARA_BLENDER_OK", bpy.app.version_string)
"""
    path = tmp_path / "kinara_export.py"
    path.write_text(script + check)
    cmd = _blender_command(path)
    if cmd is None:
        pytest.skip("Blender not available (set BLENDER_PYTHON or pip install bpy)")
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
    assert proc.returncode == 0 and "KINARA_BLENDER_OK" in proc.stdout, proc.stdout + proc.stderr


@pytest.mark.asyncio
async def test_export_blender_script_runs_in_blender(client, registered_user, tmp_path):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    resp = await client.get(
        f"/api/export/{project['id']}",
        params={"format": "blender"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 200
    _run_blender_script(resp.text, MOCK_KEYFRAME_DATA, tmp_path)


def test_blender_script_every_easing_runs_in_blender(tmp_path):
    from services.export_service import to_blender_script

    keyframe = {"x": 0.0, "y": 0.0, "z": 0.0, "rotation_x": 0.0, "rotation_y": 0.0,
                "rotation_z": 0.0, "scale": 1.0, "opacity": 1.0}
    data = {
        "scene": "every easing",
        "objects": [
            {"name": f"obj_{easing}", "keyframes": [
                {**keyframe, "frame": 0, "easing": easing},
                {**keyframe, "frame": 12, "y": 2.0, "rotation_z": 90.0, "scale": 1.5, "easing": easing},
                {**keyframe, "frame": 24, "easing": "linear"},
            ]}
            for easing in BLENDER_EASING
        ],
    }
    _run_blender_script(to_blender_script(data), data, tmp_path)


@pytest.mark.asyncio
async def test_export_default_format_is_json(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    resp = await client.get(f"/api/export/{project['id']}", headers={"Authorization": f"Bearer {token}"})
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("application/json")


@pytest.mark.asyncio
async def test_export_invalid_format(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    resp = await client.get(
        f"/api/export/{project['id']}",
        params={"format": "gif"},
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 400


@pytest.mark.asyncio
async def test_export_requires_auth(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    resp = await client.get(f"/api/export/{project['id']}")
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_export_not_found(client, registered_user):
    token = registered_user["access_token"]
    resp = await client.get(
        "/api/export/does-not-exist",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_export_wrong_owner(client, registered_user):
    token = registered_user["access_token"]
    project = await _create_project(client, token)

    other_token = await _register_second_user(client)
    resp = await client.get(
        f"/api/export/{project['id']}",
        headers={"Authorization": f"Bearer {other_token}"},
    )
    assert resp.status_code == 404


@pytest.mark.asyncio
async def test_export_no_keyframe_data(client, registered_user):
    token = registered_user["access_token"]
    resp = await client.post(
        "/api/projects",
        json={"name": "Empty", "keyframe_data": {}},
        headers={"Authorization": f"Bearer {token}"},
    )
    project = resp.json()

    # Clear keyframe_data directly via update (empty dict is still valid JSON, not falsy at the DB layer)
    import database
    from sqlalchemy import update

    from models.project import Project

    async with database.AsyncSessionLocal() as session:
        await session.execute(
            update(Project).where(Project.id == project["id"]).values(keyframe_data=None)
        )
        await session.commit()

    export_resp = await client.get(
        f"/api/export/{project['id']}",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert export_resp.status_code == 400
