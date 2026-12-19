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
    """Google Gemini implementation of AIProvider using the google-genai SDK.

    Uses the Interactions API with strict JSON schema output and `store=False`
    by default so candidate data is not retained server-side without consent.
    """

    def __init__(
        self,
        api_key: str | None = None,
        default_model: str = "gemini-4-hydrogen",
    ) -> None:
        self._api_key = api_key.strip() if api_key else None
        self._default_model = default_model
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

        request_kwargs: dict[str, Any] = {
            "model": model or self._default_model,
            "input": prompt,
            "store": store,
            "response_format": {
                "type": "text",
                "mime_type": "application/json",
                "schema": response_schema.model_json_schema(),
            },
        }
        if system_instruction:
            request_kwargs["system_instruction"] = system_instruction

        interaction = await asyncio.to_thread(client.interactions.create, **request_kwargs)
        output_text = getattr(interaction, "output_text", None)
        if not output_text:
            raise AIProviderError("Gemini returned an empty response for structured output.")

        return response_schema.model_validate_json(output_text)
