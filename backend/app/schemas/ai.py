from pydantic import BaseModel, Field


class GapFlag(BaseModel):
    """Explicit gap surfaced when a job requirement lacks verified profile evidence."""

    requirement: str = Field(description="Job requirement not supported by the Master Profile.")
    category: str = Field(description="Requirement category (skill, experience, degree, tool).")
    prompt_to_user: str = Field(
        description="Concrete question asking the user to supply verified evidence if applicable."
    )


class ProviderMetadata(BaseModel):
    """Metadata describing the AI provider that produced a structured output."""

    provider: str
    model: str
    stored: bool = False
