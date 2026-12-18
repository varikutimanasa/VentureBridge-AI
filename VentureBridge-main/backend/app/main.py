from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.csrf import BodyLimitMiddleware, CsrfMiddleware
from app.core.errors import install_error_handlers
from app.core.logging import configure_logging
from app.core.phase import PHASE


def create_app() -> FastAPI:
    configure_logging()
    app = FastAPI(
        title="VentureBridge AI API",
        version="1.0.0",
        docs_url="/api/docs" if settings.APP_ENV == "development" else None,
        openapi_url="/api/openapi.json" if settings.APP_ENV == "development" else None,
        redoc_url=None,
    )
    install_error_handlers(app)

    from app.api.routers import ai, auth, dashboard, drafts, health, notifications, profiles, reports, search, startups

    # Phase 1 routers. Phase 3 adds network, investor/mentor profiles and messages; Phase 4 adds roadmap.
    routers = [
        health.router, auth.router, startups.router, drafts.router, ai.router, reports.router,
        dashboard.router, search.router, notifications.router, profiles.router,
    ]
    if PHASE >= 2:
        from app.api.routers import strategy

        routers.append(strategy.router)
    if PHASE >= 3:
        from app.api.routers import investors, mentors, messages, network

        routers += [investors.router, mentors.router, network.router, messages.router]
    if PHASE >= 4:
        from app.api.routers import roadmap

        routers.append(roadmap.router)
    for r in routers:
        app.include_router(r, prefix="/api")

    # Middleware order: last added runs first. CORS outermost, then CSRF, then body limit.
    app.add_middleware(BodyLimitMiddleware)
    app.add_middleware(CsrfMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.FRONTEND_ORIGIN],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["Content-Type", "X-Requested-With"],
    )
    return app


app = create_app()
