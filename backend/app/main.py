from datetime import datetime, timezone

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import Settings, get_settings
from app.schemas.health import HealthResponse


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

    @application.get("/health", response_model=HealthResponse, tags=["system"])
    async def health(current_settings: Settings = Depends(get_settings)) -> HealthResponse:
        return HealthResponse(
            status="ok",
            service=current_settings.app_name,
            version=current_settings.app_version,
            environment=current_settings.environment,
            ai_provider=current_settings.ai_provider,
            ai_configured=current_settings.ai_configured,
            timestamp=datetime.now(timezone.utc),
        )

    return application


app = create_app()
