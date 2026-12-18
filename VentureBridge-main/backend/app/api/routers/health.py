import logging

from fastapi import APIRouter, Request
from sqlalchemy import text

from app.core.config import settings
from app.core.rate_limit import client_ip
from app.db.session import engine
from app.services.ai.provider import ai_mode

log = logging.getLogger("venturebridge")
router = APIRouter(tags=["health"])


@router.get("/health")
def health(request: Request):
    db_ok = True
    try:
        with engine.connect() as conn:
            conn.execute(text("select 1"))
    except Exception:
        db_ok = False
    if settings.APP_ENV == "development":
        # Debug line used by the client-IP check in design section 16.
        log.info("health client_ip=%s peer=%s", client_ip(request), request.client.host if request.client else None)
    return {
        "status": "ok",
        "db": db_ok,
        "ai_mode": ai_mode(),
        "password_reset": "backend_log" if settings.APP_ENV == "development" else "unavailable",
    }
