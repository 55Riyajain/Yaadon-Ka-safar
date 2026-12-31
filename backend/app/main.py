import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware


def _allowed_origins() -> list[str]:
    configured_origins = os.getenv("ALLOWED_ORIGINS")
    if configured_origins is None:
        return ["http://localhost:5173", "http://127.0.0.1:5173"]

    origins = [
        origin.strip().rstrip("/")
        for origin in configured_origins.split(",")
        if origin.strip()
    ]
    if "*" in origins:
        raise ValueError("ALLOWED_ORIGINS must contain explicit origins, not '*'.")
    return origins


app = FastAPI(
    title="Yaadon Ka Safar API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.api_route("/", methods=["GET", "HEAD"], tags=["health"], include_in_schema=False)
async def root() -> dict[str, str]:
    return {
        "service": "Yaadon Ka Safar API",
        "status": "ok",
        "health": "/health",
    }


@app.get("/health", tags=["health"])
async def health_check() -> dict[str, str]:
    return {"status": "ok"}
