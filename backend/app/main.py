"""Relais FastAPI app: /api routers, static SPA, startup (create_all + seed)."""
from __future__ import annotations

import importlib
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import db as dbmod
from .config import VERSION, get_settings
from .security import csrf_ok

log = logging.getLogger("relais")

# Routers mounted under /api. Modules that don't exist yet are skipped (owned by other workers).
ROUTER_MODULES = [
    "health", "auth", "spaces", "children", "cards", "consents", "context", "passes", "audit",
    # added by other workers:
    "guidance", "moments", "incidents", "tips", "oncall", "insights", "imports", "trips", "synthesis",
]

CSP = (
    "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; "
    "media-src 'self' https:; frame-src https://www.youtube-nocookie.com; connect-src 'self'; "
    "worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
)


def _include_routers(api: APIRouter) -> list[str]:
    mounted = []
    for name in ROUTER_MODULES:
        modname = f"app.routers.{name}"
        try:
            mod = importlib.import_module(modname)
        except ModuleNotFoundError as e:
            if e.name == modname:
                continue
            raise
        router = getattr(mod, "router", None)
        if router is not None:
            api.include_router(router)
            mounted.append(name)
    return mounted


def startup() -> None:
    from .demo import purge_stale_sandboxes
    from .models import Base  # noqa: F401  (registers tables)
    from .seed.loader import seed_all

    if dbmod.engine is None:
        dbmod.init_engine()
    dbmod.Base.metadata.create_all(dbmod.engine)
    with dbmod.SessionLocal() as db:
        seed_all(db, demo=get_settings().seed_demo)
        purged = purge_stale_sandboxes(db)
        if purged:
            log.info("purged %d stale demo sandboxes", purged)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    startup()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    logging.basicConfig(level=settings.log_level.upper())
    app = FastAPI(
        title="Relais API", version=VERSION, lifespan=lifespan,
        docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None,
    )

    # ---------------------------------------------------------------- errors
    @app.exception_handler(StarletteHTTPException)
    async def http_exc(_req: Request, exc: StarletteHTTPException):
        if isinstance(exc.detail, dict):
            body = exc.detail
        else:
            body = {"detail": exc.detail, "code": {404: "not_found", 405: "method_not_allowed"}.get(exc.status_code, "error")}
        return JSONResponse(body, status_code=exc.status_code, headers=getattr(exc, "headers", None))

    @app.exception_handler(RequestValidationError)
    async def validation_exc(_req: Request, exc: RequestValidationError):
        errors = [{"loc": list(e.get("loc", [])), "msg": e.get("msg")} for e in exc.errors()]
        first = errors[0] if errors else {"loc": [], "msg": "invalid"}
        return JSONResponse(
            {"detail": f"Champ invalide : {'.'.join(str(x) for x in first['loc'][1:])} ({first['msg']})",
             "code": "validation_error", "errors": errors},
            status_code=422,
        )

    # ---------------------------------------------------------------- middleware
    @app.middleware("http")
    async def guard(request: Request, call_next):
        if not csrf_ok(request):
            return JSONResponse({"detail": "En-tête X-Requested-With manquant.", "code": "csrf"}, status_code=403)
        response = await call_next(request)
        h = response.headers
        h.setdefault("X-Content-Type-Options", "nosniff")
        h.setdefault("Referrer-Policy", "same-origin")
        h.setdefault("Permissions-Policy", "camera=(), microphone=(self), geolocation=(self)")
        if not request.url.path.startswith("/api/docs"):
            h.setdefault("Content-Security-Policy", CSP)
        if request.url.path.startswith("/api/"):
            h.setdefault("Cache-Control", "no-store")
        return response

    # ---------------------------------------------------------------- API
    api = APIRouter(prefix="/api")
    app.state.routers = _include_routers(api)

    @api.api_route("/{rest:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"], include_in_schema=False)
    def api_not_found(rest: str):
        return JSONResponse({"detail": "Route inconnue.", "code": "not_found"}, status_code=404)

    app.include_router(api)

    # ---------------------------------------------------------------- SPA
    static_dir = Path(settings.static_dir)
    index = static_dir / "index.html"

    @app.api_route("/{full_path:path}", methods=["GET", "HEAD"], include_in_schema=False)
    def spa(full_path: str):
        if static_dir.is_dir():
            candidate = (static_dir / full_path).resolve()
            if full_path and candidate.is_file() and static_dir.resolve() in candidate.parents:
                headers = {}
                if full_path.startswith("assets/"):
                    headers["Cache-Control"] = "public, max-age=31536000, immutable"
                elif full_path in ("sw.js", "registerSW.js", "manifest.webmanifest") or full_path.startswith("workbox-"):
                    headers["Cache-Control"] = "no-cache"
                return FileResponse(candidate, headers=headers)
            if index.is_file() and not full_path.startswith("assets/"):
                return FileResponse(index, headers={"Cache-Control": "no-cache"})
        return JSONResponse({"detail": "Not found", "code": "not_found"}, status_code=404)

    return app


app = create_app()
