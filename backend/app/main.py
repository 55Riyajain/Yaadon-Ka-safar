from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.database import Base, engine
from app.models import ai_assistant as ai_models, family, gallery as gallery_models, memory, photos as photo_models, sarvam as sarvam_models, timeline as timeline_models, user  # noqa: F401 - register models
from app.routes import ai_assistant, auth, chat, dashboard, family as family_routes, family_tree, gallery, heritage, memories, photos as photo_routes, sarvam, timeline
from app.utils.config import get_settings

settings = get_settings()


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

