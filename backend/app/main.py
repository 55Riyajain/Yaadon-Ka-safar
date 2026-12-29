import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.database import Base, engine
from app.models import (
    ai_assistant as ai_models,
    family,
    gallery as gallery_models,
    memory,
    photos as photo_models,
    sarvam as sarvam_models,
    timeline as timeline_models,
    user,
)
from app.routes import (
    ai_assistant,
    auth,
    chat,
    dashboard,
    family as family_routes,
    family_tree,
    gallery,
    heritage,
    memories,
    photos as photo_routes,
    sarvam,
    timeline,
)
from app.utils.config import get_settings


# Logging configuration
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

settings = get_settings()

# Project paths
PROJECT_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"
FRONTEND_INDEX = FRONTEND_DIST / "index.html"


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info("Starting Yaadon Ka Safar backend")

    try:
        Base.metadata.create_all(bind=engine)
        logger.info("Database tables initialized")
    except Exception:
        logger.exception("Database initialization failed")
        raise

    if not FRONTEND_INDEX.exists():
        logger.error("Frontend build not found: %s", FRONTEND_INDEX)
    else:
        logger.info("Frontend build found: %s", FRONTEND_INDEX)

    yield

    logger.info("Shutting down Yaadon Ka Safar backend")


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="Backend API for Yaadon Ka Safar - Family Memory Companion.",
    lifespan=lifespan,
)


# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


# Error handler
@app.exception_handler(Exception)
async def safe_exception_handler(request: Request, exc: Exception):
    logger.exception(
        "Unexpected backend error on %s %s",
        request.method,
        request.url.path,
    )

    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An unexpected server error occurred."},
    )


# Health check
@app.get("/api/health", tags=["Health"])
def health_check():
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "models": {
            "stt": settings.SARVAM_STT_MODEL,
            "llm": settings.SARVAM_LLM_MODEL,
            "llm_conversations": settings.SARVAM_LLM_CONVERSATIONS_MODEL,
            "prism": settings.SARVAM_PRISM_MODEL,
            "translate": settings.SARVAM_TRANSLATE_MODEL,
            "translate_formal": settings.SARVAM_FORMAL_TRANSLATE_MODEL,
            "tts": settings.SARVAM_TTS_MODEL,
        },
    }


# API routes
app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(family_routes.router)
app.include_router(family_tree.router)
app.include_router(memories.router)
app.include_router(timeline.router)
app.include_router(chat.router)
app.include_router(ai_assistant.router)
app.include_router(sarvam.router)
app.include_router(heritage.router)
app.include_router(gallery.router)
app.include_router(photo_routes.photos_router)
app.include_router(photo_routes.albums_router)


# Serve frontend assets
ASSETS_DIR = FRONTEND_DIST / "assets"

if ASSETS_DIR.is_dir():
    app.mount(
        "/assets",
        StaticFiles(directory=str(ASSETS_DIR)),
        name="assets",
    )


# Frontend homepage
@app.get("/", include_in_schema=False)
async def serve_frontend():
    if FRONTEND_INDEX.is_file():
        return FileResponse(str(FRONTEND_INDEX))

    return JSONResponse(
        status_code=503,
        content={"detail": "Frontend build not found. Check the Render build command."},
    )


# Serve frontend files and React routes
@app.get("/{full_path:path}", include_in_schema=False)
async def serve_frontend_routes(full_path: str):
    # Do not redirect missing API routes to the frontend
    if full_path.startswith("api/"):
        return JSONResponse(
            status_code=404,
            content={"detail": "API endpoint not found"},
        )

    # Check for an actual file inside frontend/dist
    requested_file = (FRONTEND_DIST / full_path).resolve()

    try:
        requested_file.relative_to(FRONTEND_DIST.resolve())
    except ValueError:
        return JSONResponse(
            status_code=404,
            content={"detail": "File not found"},
        )

    if requested_file.is_file():
        return FileResponse(str(requested_file))

    # React single-page application fallback
    if FRONTEND_INDEX.is_file():
        return FileResponse(str(FRONTEND_INDEX))

    return JSONResponse(
        status_code=404,
        content={"detail": "Frontend page not found"},
    )