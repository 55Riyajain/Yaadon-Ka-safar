from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.database import Base, engine
from app.models import family, memory, user  # noqa: F401 - register models
from app.routes import auth, chat, family as family_routes, memories, timeline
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
            "tts": settings.SARVAM_TTS_MODEL,
        },
    }


app.include_router(auth.router)
app.include_router(family_routes.router)
app.include_router(memories.router)
app.include_router(timeline.router)
app.include_router(chat.router)
