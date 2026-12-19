from app.core.config import Settings, get_settings
from app.services.ai.base import AIProvider, AIProviderError
from app.services.ai.gemini import GeminiProvider


def get_ai_provider(settings: Settings | None = None) -> AIProvider:
    """Instantiate the configured AIProvider implementation."""

    cfg = settings or get_settings()
    if cfg.ai_provider == "gemini":
        return GeminiProvider(
            api_key=cfg.gemini_api_key,
            default_model=cfg.gemini_model,
            groq_api_key=cfg.groq_api_key,
        )
    raise AIProviderError(f"Unsupported AI provider configured: {cfg.ai_provider!r}")
