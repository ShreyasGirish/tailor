from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """Liveness and configuration snapshot returned by GET /health."""

    status: Literal["ok", "degraded"] = Field(description="Process health status.")
    service: str = Field(description="Backend service identifier.")
    version: str = Field(description="Semantic API version.")
    environment: str = Field(description="Current runtime environment.")
    ai_provider: str = Field(description="Configured AI provider slug.")
    ai_configured: bool = Field(
        description="Whether required credentials for the active AI provider are set."
    )
    supabase_configured: bool = Field(
        default=False,
        description="Whether Supabase URL and anon key are configured.",
    )
    timestamp: datetime = Field(description="UTC timestamp of the health check.")
