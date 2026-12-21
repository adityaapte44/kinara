"""
tests/test_regressions.py — Bugs found by running the app, kept fixed.

Unlike test_smoke.py, the generation tests here stub the Anthropic client
rather than generate_keyframes(), so the code around the API call runs too.
"""
import ast
import asyncio
import json
from types import SimpleNamespace

import pytest

from tests.test_smoke import MOCK_KEYFRAME_DATA, client, registered_user, setup_db  # noqa: F401

ORIGIN = {"Origin": "http://localhost:5173"}


def _auth(user):
    return {"Authorization": f"Bearer {user['access_token']}"}


# ---------- AI generation ----------

def _reply(text, stop_reason="end_turn", thinking=False):
    content = [SimpleNamespace(type="thinking", thinking="")] if thinking else []
    content.append(SimpleNamespace(type="text", text=text))
    return SimpleNamespace(
        content=content, stop_reason=stop_reason, usage=SimpleNamespace(input_tokens=1, output_tokens=1)
    )


@pytest.fixture
def claude(monkeypatch):
    """Stub the Anthropic client; put replies (or exceptions) in claude.replies."""
    from services import claude_service

    stub = SimpleNamespace(replies=[], calls=[])

    async def create(**kwargs):
        stub.calls.append(kwargs)
        reply = stub.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply

    monkeypatch.setenv("ANTHROPIC_API_KEY", "test-key")
    monkeypatch.setattr(
        claude_service, "_client", SimpleNamespace(messages=SimpleNamespace(create=create))
    )
    return stub


GOOD = json.dumps(MOCK_KEYFRAME_DATA)


@pytest.mark.asyncio
async def test_generate_reads_text_after_a_thinking_block(client, claude):
    claude.replies = [_reply(GOOD, thinking=True)]
    resp = await client.post("/api/generate", json={"prompt": "a ball"})
    assert resp.status_code == 200
    assert resp.json()["objects"][0]["name"] == "ball"


@pytest.mark.asyncio
@pytest.mark.parametrize("bad", ["not json", "[]", "null", '{"foo": 1}', '{"objects": "ball"}',
                                 '{"objects": [{"name": "ball"}]}',
                                 '{"objects": [{"name": "b", "keyframes": [{"x": NaN}]}]}'])
async def test_generate_retries_then_reports_unusable_reply(client, claude, bad):
    claude.replies = [_reply(bad), _reply(GOOD)]
    assert (await client.post("/api/generate", json={"prompt": "a ball"})).status_code == 200

    claude.replies = [_reply(bad), _reply(bad)]
    resp = await client.post("/api/generate", json={"prompt": "a ball"}, headers=ORIGIN)
    assert resp.status_code == 502
    assert isinstance(resp.json()["detail"], str)


@pytest.mark.asyncio
async def test_generate_truncated_reply_is_not_retried(client, claude):
    claude.replies = [_reply(GOOD[:50], stop_reason="max_tokens")]
    resp = await client.post("/api/generate", json={"prompt": "a ball"})
    assert resp.status_code == 502
    assert "too long" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_generate_has_an_overall_time_limit(client, claude, monkeypatch):
    from services import claude_service

    async def hang(messages):
        await asyncio.sleep(30)

    monkeypatch.setattr(claude_service, "_call_claude", hang)
    monkeypatch.setattr(claude_service, "GENERATION_TIMEOUT", 0.05)
    assert (await client.post("/api/generate", json={"prompt": "a ball"})).status_code == 504


@pytest.mark.asyncio
async def test_failed_generation_does_not_use_up_the_demo(client, claude):
    claude.replies = [RuntimeError("API down")] * 3 + [_reply(GOOD)] * 2
    codes = [(await client.post("/api/generate", json={"prompt": "a ball"})).status_code for _ in range(6)]
    assert codes == [503, 503, 503, 200, 200, 403]


@pytest.mark.asyncio
async def test_generate_rejects_expired_token_instead_of_using_the_demo(client, claude):
    resp = await client.post(
        "/api/generate", json={"prompt": "a ball"}, headers={"Authorization": "Bearer expired"}
    )
    assert resp.status_code == 401


@pytest.mark.asyncio
async def test_parallel_guests_cannot_pass_the_limit(tmp_path):
    # Needs real separate connections, so a file rather than the in-memory database
    from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

    from database import Base
    from routes.generate import _claim_guest_generation

    engine = create_async_engine(f"sqlite+aiosqlite:///{tmp_path}/race.db")
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    sessions = async_sessionmaker(engine)

    async def claim():
        async with sessions() as db:
            return await _claim_guest_generation("1.2.3.4", db)

    results = await asyncio.gather(*(claim() for _ in range(8)))
    await engine.dispose()
    assert sorted(results) == [False] * 6 + [True] * 2


# ---------- Exports ----------

def _one_object(name="ball", **keyframe):
    return {"scene": "s", "objects": [{"name": name, "keyframes": [{"frame": 0, **keyframe}]}]}


@pytest.mark.parametrize("name", ['x\\"; __import__("os").system("true") #', "a\nimport os", "C:\\Users",
                                  "ball\\", 'say "hi"', "日本語", "a\u2028b"])
def test_blender_script_keeps_names_as_data(name):
    from services.export_service import to_blender_script

    tree = ast.parse(to_blender_script(_one_object(name)))
    names = [n.value.value for n in tree.body
             if isinstance(n, ast.Assign) and getattr(n.targets[0], "id", "") == "obj_name"]
    assert names == [name]
    assert not any(isinstance(n, ast.Name) and n.id == "__import__" for n in ast.walk(tree))


def test_blender_script_rejects_code_in_number_fields():
    from services.export_service import to_blender_script

    for field in ("x", "rotation_y", "scale", "frame"):
        with pytest.raises(ValueError):
            to_blender_script(_one_object(**{field: "__import__('os')"}))


def test_blender_script_keeps_same_named_objects_apart():
    from services.export_service import to_blender_script

    obj = _one_object()["objects"][0]
    script = to_blender_script({"scene": "", "objects": [obj, obj]})
    assert 'obj_name = "ball"' in script and 'obj_name = "ball_2"' in script


def test_csv_neutralises_formulas():
    from services.export_service import to_csv

    row = to_csv(_one_object("=1+1", x=-5.0)).splitlines()[1]
    assert row.startswith("'=1+1,0,-5.0")


@pytest.mark.asyncio
async def test_export_project_with_non_latin_name(client, registered_user):
    created = await client.post(
        "/api/projects", json={"name": "日本語", "keyframe_data": MOCK_KEYFRAME_DATA}, headers=_auth(registered_user)
    )
    resp = await client.get(f"/api/export/{created.json()['id']}", headers=_auth(registered_user))
    assert resp.status_code == 200


# ---------- Projects ----------

@pytest.mark.asyncio
async def test_project_list_has_counts(client, registered_user):
    await client.post(
        "/api/projects", json={"name": "P", "keyframe_data": MOCK_KEYFRAME_DATA}, headers=_auth(registered_user)
    )
    project = (await client.get("/api/projects", headers=_auth(registered_user))).json()[0]
    assert (project["object_count"], project["keyframe_count"]) == (1, 2)


@pytest.mark.asyncio
@pytest.mark.parametrize("body", [
    '{"name": "   ", "keyframe_data": {}}',
    '{"name": "P", "keyframe_data": {"objects": [{"name": "b", "keyframes": [{"x": NaN}]}]}}',
])
async def test_create_project_rejects_bad_input(client, registered_user, body):
    resp = await client.post(
        "/api/projects", content=body, headers={**_auth(registered_user), "Content-Type": "application/json"}
    )
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_oversized_request_is_rejected(client, registered_user):
    resp = await client.post(
        "/api/projects", content=b" " * 2_000_001, headers={**_auth(registered_user), **ORIGIN}
    )
    assert resp.status_code == 413
    assert resp.headers["access-control-allow-origin"] == ORIGIN["Origin"]


# ---------- Auth ----------

@pytest.mark.asyncio
@pytest.mark.parametrize("field,value", [
    ("password", "Aa1" + "x" * 70), ("password", None), ("password", 12345678), ("name", None), ("name", ["a"]),
])
async def test_register_bad_input_is_422(client, field, value):
    body = {"email": "a@example.com", "password": "Password1", "name": "A", field: value}
    resp = await client.post("/api/auth/register", json=body)
    assert resp.status_code == 422
    assert "input" not in resp.json()["detail"][0]


@pytest.mark.asyncio
async def test_email_is_case_insensitive(client):
    body = {"email": "John.Doe@Example.com", "password": "Password1", "name": "J"}
    assert (await client.post("/api/auth/register", json=body)).status_code == 200
    body["email"] = "john.doe@example.com"
    assert (await client.post("/api/auth/register", json=body)).status_code == 409
    assert (await client.post("/api/auth/login", json=body)).status_code == 200


@pytest.mark.asyncio
async def test_login_finds_accounts_stored_with_capitals(client, registered_user):
    import database
    from sqlalchemy import update

    from models.user import User

    async with database.AsyncSessionLocal() as session:
        await session.execute(update(User).values(email="Test@Example.com"))
        await session.commit()
    resp = await client.post("/api/auth/login", json={"email": "test@example.com", "password": "Password1"})
    assert resp.status_code == 200


@pytest.mark.asyncio
async def test_reset_uses_up_every_outstanding_link(client, registered_user, monkeypatch):
    sent = []
    monkeypatch.setattr("routes.auth.send_email", lambda **kw: sent.append(kw["text_body"]))
    for _ in range(2):
        await client.post("/api/auth/forgot-password", json={"email": registered_user["email"]})
    tokens = [body.split("token=")[1].split()[0] for body in sent]
    codes = [
        (await client.post("/api/auth/reset-password", json={"token": t, "new_password": "NewPassword1"})).status_code
        for t in tokens
    ]
    assert codes == [200, 400]


def test_reset_link_is_not_logged_in_production(monkeypatch, caplog):
    from services.email_service import send_email

    monkeypatch.delenv("SMTP_HOST", raising=False)
    monkeypatch.setenv("ENV", "production")
    send_email("a@example.com", "Reset", "token=secret")
    assert "secret" not in caplog.text


# ---------- Client IP ----------

def _request(host, **headers):
    from starlette.requests import Request

    raw = [(k.replace("_", "-").encode(), v.encode()) for k, v in headers.items()]
    return Request({"type": "http", "headers": raw, "client": (host, 1)})


def test_client_ip(monkeypatch):
    from limiter import client_ip

    monkeypatch.delenv("RENDER", raising=False)
    assert client_ip(_request("10.0.0.7", cf_connecting_ip="1.2.3.4")) == "10.0.0.7"

    monkeypatch.setenv("RENDER", "true")
    assert client_ip(_request("6.6.6.6", cf_connecting_ip="1.2.3.4")) == "1.2.3.4"
    assert client_ip(_request("6.6.6.6")) == "6.6.6.6"
    # Every address in an IPv6 /64 counts as the same visitor
    a, b = (client_ip(_request("x", cf_connecting_ip=f"2001:db8:0:1::{n}")) for n in (1, 2))
    assert a == b
    assert len(client_ip(_request("x" * 200))) <= 64


@pytest.mark.asyncio
async def test_guest_limit_ignores_spoofed_addresses_on_render(client, claude, monkeypatch):
    monkeypatch.setenv("RENDER", "true")
    claude.replies = [_reply(GOOD)] * 3
    codes = [
        (await client.post("/api/generate", json={"prompt": "a ball"}, headers={
            "CF-Connecting-IP": "1.2.3.4", "X-Forwarded-For": f"9.9.9.{n}",
        })).status_code
        for n in range(3)
    ]
    assert codes == [200, 200, 403]


# ---------- Errors ----------

@pytest.mark.asyncio
async def test_unexpected_errors_reach_the_browser(client, monkeypatch):
    """Without CORS headers the browser hides the response from the app."""
    async def broken(**kwargs):
        raise RuntimeError("boom")

    monkeypatch.setattr("routes.generate.generate_keyframes", broken)
    resp = await client.post("/api/generate", json={"prompt": "a ball"}, headers=ORIGIN)
    assert resp.status_code == 500
    assert resp.headers["access-control-allow-origin"] == ORIGIN["Origin"]
