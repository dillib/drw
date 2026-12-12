from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .config import FRONTEND_DIST, SEED_DEMO
from .db import init_db, session_scope
from .routers import access, activity, drws, meta, overview, tasks
from .seed import seed
from .services.recovery import recover_interrupted

APP_VERSION = "1.0.0"


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    if SEED_DEMO:
        with session_scope() as session:
            seed(session)
    with session_scope() as session:
        recover_interrupted(session)
    yield


app = FastAPI(
    title="DRW Platform",
    description="Drop-in Remote Workers — workforce API",
    version=APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

for module in (meta, overview, drws, tasks, access, activity):
    app.include_router(module.router)


@app.get("/api/health")
def health():
    return {"status": "ok", "version": APP_VERSION}


if (FRONTEND_DIST / "index.html").exists():
    assets = FRONTEND_DIST / "assets"
    if assets.exists():
        app.mount("/assets", StaticFiles(directory=assets), name="assets")

    dist_root = FRONTEND_DIST.resolve()

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        candidate = (dist_root / path).resolve()
        contained = candidate == dist_root or candidate.is_relative_to(dist_root)
        if path and contained and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(dist_root / "index.html")

else:

    @app.get("/", include_in_schema=False)
    def no_ui():
        return JSONResponse(
            {
                "message": "API is running. Build the console with `make build` or run the Vite dev server.",
                "docs": "/docs",
            }
        )
