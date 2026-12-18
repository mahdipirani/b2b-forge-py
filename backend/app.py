"""B2B Extension Forge — FastAPI application.

Run with:
    python -m uvicorn backend.app:app --reload --port 8000
or:
    python backend/app.py
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.responses import (
    HTMLResponse,
    JSONResponse,
    StreamingResponse,
    FileResponse,
)
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

from .data import all_extensions_dict, CATEGORIES_FA, find_extension
from .builder import resolve_build_request, stream_build_events

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
BASE_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = BASE_DIR / "frontend"

# ---------------------------------------------------------------------------
# App
# ---------------------------------------------------------------------------
app = FastAPI(
    title="B2B Extension Forge",
    description="شبیه‌ساز ساخت اکستنشن فروشنده B2B (با الهام از علی‌بابا)",
    version="1.0.0",
)

# CORS — allow any origin so the front-end can be served from anywhere
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve static front-end assets (CSS / JS / images) under /static
if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")


# ---------------------------------------------------------------------------
# Routes — API
# ---------------------------------------------------------------------------
@app.get("/api/extensions")
async def get_extensions(req: Request):
    """List all extensions. Optional ?type=seller-extension|seller-panel filter."""
    type_filter = req.query_params.get("type", "all")
    items = all_extensions_dict()
    if type_filter != "all":
        items = [e for e in items if e["type"] == type_filter]
    return JSONResponse(
        {"extensions": items, "categories": CATEGORIES_FA}
    )


@app.get("/api/extensions/{ext_id}")
async def get_one_extension(ext_id: str):
    ext = find_extension(ext_id)
    if not ext:
        return JSONResponse({"error": "extension-not-found"}, status_code=404)
    return JSONResponse(ext.to_dict())


@app.post("/api/build")
async def build_extension(req: Request):
    """Stream NDJSON build events. Body: {id?: str, custom?: {name, description, type, permissions}}."""
    try:
        body = await req.json()
    except Exception:
        body = {}

    ext, is_custom = resolve_build_request(body)
    if not ext:
        return JSONResponse({"error": "extension-not-found"}, status_code=404)

    async def gen() -> AsyncIterator[bytes]:
        async for line in stream_build_events(ext, is_custom):
            yield line.encode("utf-8")

    return StreamingResponse(
        gen(),
        media_type="application/x-ndjson; charset=utf-8",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
        },
    )


# ---------------------------------------------------------------------------
# Routes — Front-end (HTML)
# ---------------------------------------------------------------------------
@app.get("/", response_class=HTMLResponse)
async def index():
    """Serve the main HTML page."""
    index_path = FRONTEND_DIR / "index.html"
    if not index_path.exists():
        return HTMLResponse(
            "<h1>frontend/index.html not found</h1>", status_code=404
        )
    return FileResponse(str(index_path), media_type="text/html; charset=utf-8")


@app.get("/healthz")
async def health():
    return {"status": "ok", "extensions_count": len(all_extensions_dict())}


# ---------------------------------------------------------------------------
# CLI entry point — `python -m backend.app` or `python backend/app.py`
#
# Defaults:
#   HOST  = 0.0.0.0    (all interfaces — accessible from internet)
#   PORT  = 8000
#   RELOAD = 1         (set RELOAD=0 in production)
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    import uvicorn

    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8000"))
    reload = os.environ.get("RELOAD", "1") == "1"

    print("=" * 60)
    print("  B2B Extension Forge (Python)")
    print(f"  → Local:   http://localhost:{port}")
    print(f"  → Network: http://0.0.0.0:{port}  (accessible from internet)")
    print(f"  → API:     /api/extensions, /api/build, /healthz")
    print(f"  → Reload:  {'on' if reload else 'off'}")
    print("=" * 60)
    print()
    print("  Tip: to expose publicly you can also use:")
    print("    uvicorn backend.app:app --host 0.0.0.0 --port 8000")
    print("    # or with SSL:")
    print("    # uvicorn backend.app:app --host 0.0.0.0 --port 8000 --ssl-keyfile key.pem --ssl-certfile cert.pem")
    print()

    uvicorn.run(
        "backend.app:app" if reload else app,
        host=host,
        port=port,
        reload=reload,
        log_level="info",
    )
