"""
main.py — FastAPI application entry point.

Responsibilities:
- Startup validation (SECRET_KEY, ANTHROPIC_API_KEY)
- CORS middleware using ALLOWED_ORIGINS env var
- Security headers middleware
- slowapi rate limiter
- All router includes under /api prefix
- Health check endpoint
- Unhandled errors as JSON (generic in prod, detailed in dev)
"""
import logging
import os
import traceback
from contextlib import asynccontextmanager

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from limiter import limiter

load_dotenv()

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("kinara")


@asynccontextmanager
async def lifespan(app: FastAPI):
    secret_key = os.getenv("SECRET_KEY", "")
    if len(secret_key) < 32:
        raise RuntimeError("SECRET_KEY must be at least 32 characters")
    if not os.getenv("ANTHROPIC_API_KEY"):
        raise RuntimeError("ANTHROPIC_API_KEY is required")
    logger.info("Kinara API started")
    yield
    logger.info("Kinara API shutting down")


app = FastAPI(title="Kinara API", lifespan=lifespan)

# ---------- Rate limiter ----------
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# ---------- Errors and body size ----------
MAX_BODY_BYTES = 2_000_000


# Middleware added first runs innermost. These responses have to pass through
# CORSMiddleware, or browsers report them as network errors.
@app.middleware("http")
async def handle_unexpected(request: Request, call_next):
    length = request.headers.get("content-length", "")
    if length.isdigit() and int(length) > MAX_BODY_BYTES:
        return JSONResponse(status_code=413, content={"detail": "Request is too large"})
    try:
        return await call_next(request)
    except Exception as exc:
        logger.error("Unhandled exception: %s\n%s", exc, traceback.format_exc())
        if os.getenv("ENV") == "production":
            return JSONResponse(status_code=500, content={"detail": "Internal server error"})
        return JSONResponse(
            status_code=500,
            content={"detail": str(exc), "traceback": traceback.format_exc()},
        )


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    # Leave out `input`: it echoes passwords back, and NaN in it can't be sent as JSON
    errors = [{k: e[k] for k in ("type", "loc", "msg")} for e in exc.errors()]
    return JSONResponse(status_code=422, content={"detail": jsonable_encoder(errors)})


# ---------- CORS ----------
raw_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173")
allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)

# ---------- Security headers ----------
from middleware.security_headers import SecurityHeadersMiddleware  # noqa: E402

app.add_middleware(SecurityHeadersMiddleware)

# ---------- Routers ----------
from routes.auth import router as auth_router  # noqa: E402
from routes.generate import router as generate_router  # noqa: E402
from routes.projects import router as projects_router  # noqa: E402
from routes.export import router as export_router  # noqa: E402

app.include_router(auth_router, prefix="/api")
app.include_router(generate_router, prefix="/api")
app.include_router(projects_router, prefix="/api")
app.include_router(export_router, prefix="/api")


# ---------- Health check ----------
@app.get("/health")
async def health():
    return {"status": "ok", "service": "kinara-api"}
