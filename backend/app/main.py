from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles

from app.database import Base, engine
from app.models import ai_assistant as ai_models, family, gallery as gallery_models, memory, photos as photo_models, sarvam as sarvam_models, timeline as timeline_models, user
from app.routes import ai_assistant, auth, chat, dashboard, family as family_routes, family_tree, gallery, heritage, memories, photos as photo_routes, sarvam, timeline
from app.utils.config import get_settings

settings = get_settings()

# Project root: yaadon-ka-safar/
PROJECT_ROOT = Path(__file__).resolve().parents[2]
FRONTEND_DIST = PROJECT_ROOT / "frontend" / "dist"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="Backend API for Yaadon Ka Safar – Family Memory Companion.",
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
async def safe_exception_handler(_request: Request, _exc: Exception):
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "An unexpected server error occurred."},
    )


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


# Existing API routes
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


# Serve React frontend
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"

    if assets_dir.exists():
        app.mount(
            "/assets",
            StaticFiles(directory=str(assets_dir)),
            name="frontend-assets",
        )

    @app.get("/", include_in_schema=False)
    async def serve_frontend():
        return FileResponse(FRONTEND_DIST / "index.html")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_react_pages(full_path: str):
        # Never send the React page for unknown API endpoints.
        if full_path == "api" or full_path.startswith("api/"):
            return JSONResponse(
                status_code=404,
                content={"detail": "Not Found"},
            )

        requested_file = (FRONTEND_DIST / full_path).resolve()

        # Serve existing files such as favicon and other public assets.
        if (
            requested_file.is_relative_to(FRONTEND_DIST.resolve())
            and requested_file.is_file()
        ):
            return FileResponse(requested_file)

        # Missing asset files should return 404, not index.html.
        if Path(full_path).suffix:
            return JSONResponse(
                status_code=404,
                content={"detail": "File Not Found"},
            )

        # React Router fallback for frontend pages.
        return FileResponse(FRONTEND_DIST / "index.html")

else:
    @app.get("/", include_in_schema=False)
    async def frontend_not_built():
        return JSONResponse(
            status_code=503,
            content={"detail": "Frontend build folder not found."},
        )