import os
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response


FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
FRONTEND_INDEX = FRONTEND_DIST / "index.html"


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
async def root() -> Response:
    if FRONTEND_INDEX.is_file():
        return FileResponse(FRONTEND_INDEX)
    return JSONResponse(
        {
            "service": "Yaadon Ka Safar API",
            "status": "ok",
            "health": "/health",
        }
    )


@app.get("/health", tags=["health"])
@app.get("/api/health", tags=["health"])
async def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
async def serve_frontend(path: str) -> Response:
    if not FRONTEND_DIST.is_dir():
        raise HTTPException(status_code=404, detail="Not Found")

    frontend_root = FRONTEND_DIST.resolve()
    requested_file = (frontend_root / path).resolve()
    if not requested_file.is_relative_to(frontend_root):
        raise HTTPException(status_code=404, detail="Not Found")
    if requested_file.is_file():
        return FileResponse(requested_file)
    if path == "favicon.ico":
        return Response(status_code=204)
    if path == "api" or path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Not Found")
    if not Path(path).suffix and FRONTEND_INDEX.is_file():
        return FileResponse(FRONTEND_INDEX)
    raise HTTPException(status_code=404, detail="Not Found")
