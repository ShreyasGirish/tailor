from abc import ABC, abstractmethod
from typing import TypeVar

from pydantic import BaseModel

SchemaT = TypeVar("SchemaT", bound=BaseModel)


class AIProviderError(RuntimeError):
    """Base error raised by AIProvider implementations."""


class AIProviderNotConfiguredError(AIProviderError):
    """Raised when an AI operation is invoked without required credentials."""


class AIProvider(ABC):
    """Abstract interface for all LLM calls in TAILOR.

    Domain services (ResumeParser, JobAnalyzer, ResumeTailor, ATSAnalyzer,
    InterviewCoach) depend strictly on this interface so providers can be
    swapped without changing business logic or API routes.
    """

    @property
    @abstractmethod
    def name(self) -> str:
        """Stable identifier for the provider (e.g., 'gemini')."""

    @property
    @abstractmethod
    def default_model(self) -> str:
        """Default model identifier used for structured generation."""

    @abstractmethod
    def is_configured(self) -> bool:
        """Return True when the provider has the credentials required to call its API."""

    @abstractmethod
    async def generate_structured(
        self,
        *,
        prompt: str,
        response_schema: type[SchemaT],
        system_instruction: str | None = None,
        model: str | None = None,
        store: bool = False,
    ) -> SchemaT:
        """Execute a generation request validated strictly against a Pydantic v2 schema.

        Args:
            prompt: User or task prompt content.
            response_schema: Pydantic BaseModel subclass defining the expected JSON schema.
            system_instruction: Optional grounding instruction (e.g., zero-fabrication rules).
            model: Optional model override.
            store: Whether the provider may persist the interaction. Defaults to False
                to uphold candidate resume and interview privacy.
        """
