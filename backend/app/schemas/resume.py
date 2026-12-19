from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.profile import (
    AchievementInput,
    CareerProfileBase,
    CertificationInput,
    EducationInput,
    ExperienceInput,
    ProjectInput,
    SkillInput,
)

ResumeStatus = Literal["uploading", "parsed", "pending_review", "approved", "failed"]


class UncertainField(BaseModel):
    """Flagged field requiring human review before saving to the Master Profile."""

    field_path: str = Field(
        description="Dot-path locating the uncertain field (e.g. 'experience[0].end_date')."
    )
    extracted_value: str | None = Field(
        default=None,
        description="Raw value extracted from the document, if any.",
    )
    reason: str = Field(
        description="Specific reason this field needs verification (e.g. ambiguous date, missing end date, unclear company)."
    )
    confidence: Literal["low", "medium"] = Field(
        description="Estimated parsing confidence requiring review."
    )


class ParsedResumeDraft(BaseModel):
    """Strict structured output returned by ResumeParser (zero-fabrication enforced)."""

    personal: CareerProfileBase = Field(default_factory=CareerProfileBase)
    education: list[EducationInput] = Field(default_factory=list)
    experience: list[ExperienceInput] = Field(default_factory=list)
    projects: list[ProjectInput] = Field(default_factory=list)
    skills: list[SkillInput] = Field(default_factory=list)
    certifications: list[CertificationInput] = Field(default_factory=list)
    achievements: list[AchievementInput] = Field(default_factory=list)
    uncertain_fields: list[UncertainField] = Field(
        default_factory=list,
        description="Every ambiguous, incomplete, or inferred field that the user must verify.",
    )


class ResumeRecord(BaseModel):
    id: str
    user_id: str
    kind: Literal["uploaded", "tailored"] = "uploaded"
    title: str
    file_name: str | None = None
    mime_type: str | None = None
    storage_path: str | None = None
    file_size_bytes: int | None = None
    parsed_data: ParsedResumeDraft | None = None
    uncertain_fields: list[UncertainField] = Field(default_factory=list)
    status: ResumeStatus = "pending_review"
    error_message: str | None = None
    approved_at: datetime | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ResumeApproveRequest(BaseModel):
    """User-reviewed and approved resume data committed to the Master Profile."""

    personal: CareerProfileBase | None = None
    education: list[EducationInput] = Field(default_factory=list)
    experience: list[ExperienceInput] = Field(default_factory=list)
    projects: list[ProjectInput] = Field(default_factory=list)
    skills: list[SkillInput] = Field(default_factory=list)
    certifications: list[CertificationInput] = Field(default_factory=list)
    achievements: list[AchievementInput] = Field(default_factory=list)


class ResumeApproveResponse(BaseModel):
    resume_id: str
    status: ResumeStatus
    saved_counts: dict[str, int]
