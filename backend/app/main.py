from datetime import datetime, timezone

from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.profile import router as profile_router
from app.api.resumes import router as resumes_router
from app.api.users import router as users_router
from app.core.config import Settings, get_settings
from app.schemas.health import HealthResponse
from app.services.supabase_client import SupabaseError


def create_app(settings: Settings | None = None) -> FastAPI:
    cfg = settings or get_settings()

    application = FastAPI(
        title="TAILOR API",
        version=cfg.app_version,
        description="Backend API for TAILOR career copilot.",
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=cfg.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.exception_handler(SupabaseError)
    async def handle_supabase_error(_request: Request, exc: SupabaseError) -> JSONResponse:
        status_code = exc.status_code if 400 <= exc.status_code < 600 else 502
        return JSONResponse(status_code=status_code, content={"detail": str(exc)})

    @application.get("/health", response_model=HealthResponse, tags=["system"])
    async def health(current_settings: Settings = Depends(get_settings)) -> HealthResponse:
        return HealthResponse(
            status="ok",
            service=current_settings.app_name,
            version=current_settings.app_version,
            environment=current_settings.environment,
            ai_provider=current_settings.ai_provider,
            ai_configured=current_settings.ai_configured,
            supabase_configured=current_settings.supabase_configured,
            timestamp=datetime.now(timezone.utc),
        )

    application.include_router(users_router)
    application.include_router(profile_router)
    application.include_router(resumes_router)

    return application


app = create_app()
