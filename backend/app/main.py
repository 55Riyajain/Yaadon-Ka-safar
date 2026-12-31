import logging
from contextlib import asynccontextmanager
from pathlib import Path
from typing import AsyncIterator

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response

from app.database import Base, engine
from app import models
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


logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

settings = get_settings()
PROJECT_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"
FRONTEND_INDEX = FRONTEND_DIST / "index.html"

API_ROUTERS = (
    auth.router,
    dashboard.router,
    family_routes.router,
    family_tree.router,
    memories.router,
    timeline.router,
    chat.router,
    ai_assistant.router,
    sarvam.router,
    heritage.router,
    gallery.router,
    photo_routes.photos_router,
    photo_routes.albums_router,
)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    logger.info("Starting Yaadon Ka Safar backend")
    try:
        # Importing app.models above registers all tables before initialization.
        Base.metadata.create_all(bind=engine)
        logger.info("Database tables initialized")
    except Exception:
        logger.exception("Database initialization failed")
        raise

    if FRONTEND_INDEX.is_file():
        logger.info("Frontend build found: %s", FRONTEND_INDEX)
    else:
        logger.error("Frontend build not found: %s", FRONTEND_INDEX)

    try:
        yield
    finally:
        engine.dispose()
        logger.info("Shutting down Yaadon Ka Safar backend")


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="Backend API for Yaadon Ka Safar - Family Memory Companion.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(Exception)
async def safe_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.exception(
        "Unexpected backend error on %s %s",
        request.method,
        request.url.path,
    )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An unexpected server error occurred."},
    )


@app.get("/health", tags=["Health"])
@app.get("/api/health", tags=["Health"])
def health_check() -> dict[str, object]:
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


for api_router in API_ROUTERS:
    app.include_router(api_router)


@app.api_route("/", methods=["GET", "HEAD"], include_in_schema=False)
async def serve_frontend() -> Response:
    if FRONTEND_INDEX.is_file():
        return FileResponse(FRONTEND_INDEX)
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={"detail": "Frontend build not found. Check the Render build command."},
    )


@app.api_route("/{full_path:path}", methods=["GET", "HEAD"], include_in_schema=False)
async def serve_frontend_routes(full_path: str) -> Response:
    if full_path == "favicon.ico" and not (FRONTEND_DIST / full_path).is_file():
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    if full_path == "api" or full_path.startswith("api/"):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="API endpoint not found",
        )

    frontend_root = FRONTEND_DIST.resolve()
    requested_file = (frontend_root / full_path).resolve()
    if not requested_file.is_relative_to(frontend_root):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="File not found",
        )

    if requested_file.is_file():
        return FileResponse(requested_file)
    if not Path(full_path).suffix and FRONTEND_INDEX.is_file():
        return FileResponse(FRONTEND_INDEX)
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Frontend page not found",
    )
