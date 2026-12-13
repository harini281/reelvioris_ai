import logging
import os
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import HTTPException
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from . import legal
from .config import settings
from .db import Base, SessionLocal, engine
from .routers import account, ai, auth, connections, legal_routes, projects, publishing, renders
from .security import safe_equal

log = logging.getLogger("reelforge")
UNSAFE = {"POST", "PUT", "PATCH", "DELETE"}
CSP = ("default-src 'self'; script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; "
       "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; "
       "img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'")


def create_app() -> FastAPI:
    @asynccontextmanager
    async def lifespan(_app):
        from . import migrate
        from .render import jobs
        migrate.upgrade()
        jobs.recover_after_restart()
        with SessionLocal() as db:
            legal.sync_documents(db)
        for p in settings.validate():
            if settings.is_production:
                raise RuntimeError(p)
            log.warning("Configuration: %s", p)
        yield

    app = FastAPI(title="REELFORGE AI API", docs_url=None if settings.is_production else "/api/docs", redoc_url=None, lifespan=lifespan)

    @app.middleware("http")
    async def csrf_and_headers(request: Request, call_next):
        if request.method in UNSAFE and request.url.path.startswith("/api/"):
            cookie, header = request.cookies.get(settings.csrf_cookie), request.headers.get("x-csrf-token")
            if not cookie or not header or not safe_equal(cookie, header):
                return JSONResponse({"detail": {"code": "csrf_failed", "message": "Security check failed. Reload the page and try again."}}, 403)
        resp = await call_next(request)
        resp.headers.update({"X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin",
                             "Permissions-Policy": "camera=(), microphone=(), geolocation=()", "Content-Security-Policy": CSP})
        if request.url.path.startswith("/api/"):
            resp.headers["Cache-Control"] = "no-store"
        elif request.url.path.startswith("/assets/"):
            resp.headers["Cache-Control"] = "public, max-age=604800"
        if settings.is_production:
            resp.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        return resp

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException):
        d = exc.detail if isinstance(exc.detail, dict) else {"code": "error", "message": str(exc.detail)}
        return JSONResponse(jsonable_encoder({"detail": d}), exc.status_code)

    @app.get("/api/v1/health")
    def health():
        return {"service": "reelforge-api", "ok": True}

    for r in (auth, legal_routes, connections, publishing, projects, renders, account, ai):
        app.include_router(r.router)

    assets = os.path.join(settings.web_dir, "assets")
    if os.path.isdir(assets):
        app.mount("/assets", StaticFiles(directory=assets, html=False), name="assets")

    @app.get("/")
    def index():
        return FileResponse(os.path.join(settings.web_dir, "index.html"), headers={"Cache-Control": "no-cache"})

    return app


app = create_app()
