# Kinara

**Describe motion. Get keyframes.**

Kinara is an AI animation assistant: describe a motion sequence in plain language and get back structured keyframe data (position, rotation, scale, opacity, easing) that you can scrub through on a timeline and export for use in Blender, After Effects, or any other standard animation pipeline.

---

## Status

This is a working prototype, not a finished product. The core generate → preview loop works end-to-end. Saving a project and exporting it currently does **not** work through the UI — see [Known Issues](#known-issues) below before you demo this to anyone.

---

## What Actually Works

Verified by running the app locally (backend test suite + manual click-through), not just reading the code:

- **Prompt → keyframes.** Type a plain-language motion description, get back a structured JSON object (`scene` + per-object keyframe arrays) from Claude. If no `ANTHROPIC_API_KEY` is configured, the backend transparently falls back to deterministic mock keyframe data instead of failing, so the full flow is demoable without live API credentials.
- **Timeline + playback.** Generated keyframes render on a scrubbable 2D timeline (canvas-based) with play/pause/loop and per-frame value interpolation shown live in the properties panel. This is a numeric data viewer, not a rendered 3D/visual preview of the animation itself.
- **Auth.** Register/login/logout, JWT access tokens (15 min) + refresh tokens (7 days, hashed), bcrypt password hashing, rate limiting, account-enumeration-safe forgot-password endpoint — all covered by the backend test suite (54 tests, all passing).
- **Guest demo mode.** Unauthenticated visitors get 2 free generations (tracked server-side per IP), then are prompted to sign up.
- **Export formats (backend-verified, not reachable from the UI right now — see below):** pretty-printed JSON, per-keyframe CSV, and a runnable Blender Python script that recreates the animation with correct interpolation/easing.

## Known Issues

Found by actually clicking through the app, not just reading code:

- **Saving a project from the Editor is broken.** Clicking "Save project" always fails with "Failed to save project." The frontend sends `keyframe_data` as a JSON *string*; the backend's `POST /api/projects` schema requires a raw object and rejects it (HTTP 422). Root cause: [Editor.jsx](frontend/src/pages/Editor.jsx) double-encodes the payload before calling [client.js](frontend/src/api/client.js).
- **Export is effectively unreachable through the UI as a result.** The Export tab requires a saved project ID, and since saving is currently broken, there's no way to actually download a JSON/CSV/Blender file from the running app today — even though all three export formats work correctly on the backend.
- **Password reset has no UI.** The backend's forgot-password / reset-password endpoints are fully implemented and tested, but there's no "Forgot password?" link anywhere in the Login/Register screens, and the reset link itself points at `/reset-password`, a route that doesn't exist in the frontend router (visiting it renders a blank page).
- **Auto-save-on-generate is dead code.** The backend supports saving a project automatically as part of a generate call (via a `project_name` field), but the frontend never sends that field, so this path is never exercised in practice.
- Without a real `ANTHROPIC_API_KEY`, every prompt returns the same two mock objects ("ball" + "camera") — clearly labeled `"Mock: ..."` in the scene name, so it's not misleading, but it means every generation looks identical in demo mode.

---

## Tech Stack

- **Frontend**: React + Vite + Tailwind CSS + Zustand + React Router v6
- **Backend**: FastAPI (Python, fully async) + SQLAlchemy + Alembic
- **AI**: Anthropic Claude API
- **Auth**: JWT access tokens (15 min) + refresh tokens (7 days, SHA-256 hashed)
- **Database**: SQLite (dev) → PostgreSQL (prod)

---

## Quick Start

```bash
git clone https://github.com/youruser/kinara.git
cd kinara
cp backend/.env.example backend/.env   # fill in your keys
make install
make migrate
make dev
```

Open `http://localhost:5173` in your browser. `ANTHROPIC_API_KEY` can be left as the placeholder value in `.env.example` — the backend will use mock keyframe data automatically.

---

## Environment Variables

| Name | Required | Description |
|---|---|---|
| `SECRET_KEY` | Yes | JWT signing key — min 32 chars. Generate: `openssl rand -hex 32` |
| `ANTHROPIC_API_KEY` | Yes (set, doesn't need to be real) | Anthropic API key from console.anthropic.com. Leave as `REPLACE_ME` to run in mock mode. |
| `ENV` | Yes | `development` or `production` |
| `ALLOWED_ORIGINS` | Yes | Comma-separated frontend origins (no trailing slash) |
| `DATABASE_URL` | Yes | SQLAlchemy async URL. Default: `sqlite+aiosqlite:///./kinara.db` |
| `FRONTEND_URL` | No | Used to build the link inside password-reset emails. Default: `http://localhost:5173` |
| `SMTP_HOST` | No | SMTP server for password-reset emails. If unset, emails are logged instead of sent (dev fallback) |
| `SMTP_PORT` | No | Default: `587` |
| `SMTP_USER` / `SMTP_PASSWORD` | No | SMTP auth credentials |
| `SMTP_FROM` | No | From address for outbound email |
| `SMTP_USE_TLS` | No | Default: `true` |

---

## Deploy

**Backend → Render:**
1. Connect your repo to Render
2. Use the included `render.yaml` — it auto-configures build/start commands
3. Set `ANTHROPIC_API_KEY`, `ALLOWED_ORIGINS`, `DATABASE_URL` in Render environment

**Frontend → Vercel:**
1. Import the `frontend/` folder (or root with `frontend` as publish directory)
2. Set `VITE_API_URL` to your Render backend URL
3. `vercel.json` handles SPA routing automatically

---

## Development

Built with AI-assisted development ([Claude Code](https://claude.com/claude-code)), with a human directing architecture, requirements, and scope throughout. The "Known Issues" section above was produced the same way this project was built: by actually running the app and finding what breaks, not just reading the source.
