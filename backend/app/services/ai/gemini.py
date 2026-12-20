import asyncio
from typing import Any, TypeVar

from pydantic import BaseModel

from app.services.ai.base import (
    AIProvider,
    AIProviderError,
    AIProviderNotConfiguredError,
)

SchemaT = TypeVar("SchemaT", bound=BaseModel)


class GeminiProvider(AIProvider):
    """Google Gemini implementation of AIProvider using the google-genai SDK."""

    def __init__(
        self,
        api_key: str | None = None,
        default_model: str = "gemini-4-hydrogen",
        groq_api_key: str | None = None,
    ) -> None:
        self._api_key = api_key.strip() if api_key else None
        self._default_model = default_model
        self._groq_api_key = groq_api_key.strip() if groq_api_key else None
        self._client: Any | None = None

    @property
    def name(self) -> str:
        return "gemini"

    @property
    def default_model(self) -> str:
        return self._default_model

    def is_configured(self) -> bool:
        return bool(self._api_key)

    def _get_client(self) -> Any:
        if not self.is_configured():
            raise AIProviderNotConfiguredError(
                "GEMINI_API_KEY is not set. Configure it in backend/.env before calling Gemini."
            )
        if self._client is None:
            from google import genai

            self._client = genai.Client(api_key=self._api_key)
        return self._client

    async def generate_structured(
        self,
        *,
        prompt: str,
        response_schema: type[SchemaT],
        system_instruction: str | None = None,
        model: str | None = None,
        store: bool = False,
    ) -> SchemaT:
        client = self._get_client()
        active_model = model or self._default_model

        request_kwargs: dict[str, Any] = {
            "model": active_model,
            "input": prompt,
            "store": store,
            "response_format": {
                "type": "text",
                "mime_type": "application/json",
                "schema": response_schema.model_json_schema(),
            },
        }
        if active_model.startswith("gemini-3") or active_model.startswith("gemini-4"):
            request_kwargs["generation_config"] = {"thinking_level": "minimal"}
        if system_instruction:
            request_kwargs["system_instruction"] = system_instruction

        interaction = await asyncio.to_thread(client.interactions.create, **request_kwargs)
        output_text = getattr(interaction, "output_text", None)
        if not output_text:
            raise AIProviderError("Gemini returned an empty response for structured output.")

        return response_schema.model_validate_json(output_text)

    async def transcribe_audio(
        self,
        *,
        audio_bytes: bytes,
        mime_type: str,
        prompt: str = "",
    ) -> str:
        _ = prompt
        import httpx

        from app.core.config import get_settings

        groq_key = self._groq_api_key or (get_settings().groq_api_key or "").strip()
        if not groq_key:
            raise AIProviderNotConfiguredError(
                "GROQ_API_KEY is not set. Configure it in backend/.env to enable voice transcription."
            )

        clean_mime = mime_type.split(";")[0].strip().lower() or "audio/webm"
        ext = "mp4" if "mp4" in clean_mime else "ogg" if "ogg" in clean_mime else "wav" if "wav" in clean_mime else "webm"

        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                "https://api.groq.com/openai/v1/audio/transcriptions",
                headers={"Authorization": f"Bearer {groq_key}"},
                files={"file": (f"answer.{ext}", audio_bytes, clean_mime)},
                data={"model": "whisper-large-v3-turbo", "language": "en"},
            )

        if resp.status_code >= 400:
            raise AIProviderError(f"Groq transcription failed ({resp.status_code}): {resp.text}")

        payload = resp.json()
        text = str(payload.get("text") or "").strip()
        if not text:
            raise ValueError("No speech detected in the recording.")
        return text
