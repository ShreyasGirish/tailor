from datetime import datetime

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.core.config import Settings
from app.main import create_app
from app.schemas.health import HealthResponse
from app.services.ai import (
    AIProvider,
    AIProviderError,
    AIProviderNotConfiguredError,
    GeminiProvider,
    get_ai_provider,
)


class SampleOutput(BaseModel):
    summary: str


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app())


def test_health_returns_ok_and_valid_schema(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200

    payload = HealthResponse.model_validate(response.json())
    assert payload.status == "ok"
    assert payload.service == "tailor-api"
    assert payload.version == "0.1.0"
    assert payload.ai_provider == "gemini"
    assert isinstance(payload.ai_configured, bool)
    assert isinstance(payload.timestamp, datetime)


def test_health_cors_allows_local_frontend(client: TestClient) -> None:
    response = client.get("/health", headers={"Origin": "http://localhost:3000"})
    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:3000"


def test_gemini_provider_implements_abstract_interface() -> None:
    provider = GeminiProvider(api_key=None, default_model="gemini-4-hydrogen")
    assert isinstance(provider, AIProvider)
    assert provider.name == "gemini"
    assert provider.default_model == "gemini-4-hydrogen"
    assert provider.is_configured() is False


def test_factory_returns_gemini_provider_and_rejects_unknown() -> None:
    provider = get_ai_provider(Settings(ai_provider="gemini", gemini_api_key="test-key"))
    assert isinstance(provider, GeminiProvider)
    assert provider.is_configured() is True

    with pytest.raises(AIProviderError, match="Unsupported AI provider"):
        get_ai_provider(Settings(ai_provider="unknown"))


async def test_gemini_provider_raises_when_unconfigured() -> None:
    provider = GeminiProvider(api_key=None)
    with pytest.raises(AIProviderNotConfiguredError, match="GEMINI_API_KEY"):
        await provider.generate_structured(
            prompt="Summarize profile",
            response_schema=SampleOutput,
        )
