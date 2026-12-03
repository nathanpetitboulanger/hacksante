"""API routers.

To add one: create app/routers/<name>.py exposing `router = APIRouter(...)` (paths without the
/api prefix) and add "<name>" to ROUTER_MODULES in app/main.py. Modules that don't exist yet
are skipped at startup, so other workers can land routers independently.
"""
