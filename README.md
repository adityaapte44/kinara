# Kinara

**Describe motion. Get keyframes.**

Kinara is an AI-powered animation assistant for professionals. Describe a motion sequence in plain language and receive structured keyframe data ready for Blender, After Effects, or any standard animation pipeline.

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

Open `http://localhost:5173` in your browser.

---

## Environment Variables

| Name | Required | Description |
|---|---|---|
| `SECRET_KEY` | Yes | JWT signing key — min 32 chars. Generate: `openssl rand -hex 32` |
| `ANTHROPIC_API_KEY` | Yes | Anthropic API key from console.anthropic.com |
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

## Export Formats

| Format | Description |
|---|---|
| **JSON** | Full keyframe data object, pretty-printed |
| **CSV** | One row per keyframe across all objects; easy to import into spreadsheets |
| **Blender (.py)** | Complete Python script — run in Blender's Scripting workspace. Creates animated objects from your keyframe data. Requires Blender 3.0+ |

---

## Tech Stack

- **Frontend**: React + Vite + Tailwind CSS + Zustand + React Router v6
- **Backend**: FastAPI (Python, fully async) + SQLAlchemy + Alembic
- **AI**: Anthropic Claude API (`claude-sonnet-4-20250514`)
- **Auth**: JWT access tokens (15 min) + refresh tokens (7 days, SHA-256 hashed)
- **Database**: SQLite (dev) → PostgreSQL (prod)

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
