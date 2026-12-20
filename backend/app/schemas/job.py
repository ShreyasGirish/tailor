from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class JobAnalyzeRequest(BaseModel):
    """Input payload for pasting a job description text."""

    raw_description: str = Field(min_length=20, max_length=30000)
    title_override: str | None = Field(default=None, max_length=200)
    company_override: str | None = Field(default=None, max_length=200)
    location: str | None = Field(default=None, max_length=160)
    source_url: str | None = Field(default=None, max_length=500)


class JobAnalysisResult(BaseModel):
    """Strict structured output extracted from a Job Description (FR-04)."""

    job_title: str = Field(description="Role title stated in the job description.")
    company_name: str | None = Field(
        default=None,
        description="Hiring company name if explicitly stated, otherwise null.",
    )
    seniority_level: str | None = Field(
        default=None,
        description="Seniority level if stated (e.g. Intern, Fresher, Junior, Mid, Senior, Lead).",
    )
    responsibilities: list[str] = Field(default_factory=list)
    mandatory_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    education_requirements: list[str] = Field(default_factory=list)
    experience_requirements: list[str] = Field(default_factory=list)
    important_keywords: list[str] = Field(default_factory=list)
    likely_interview_topics: list[str] = Field(default_factory=list)


class TailoredBullet(BaseModel):
    """Single bullet point carrying exact source grounding for inline diffs."""

    source_id: str = Field(
        description="Exact ID of the verified Master Profile entry backing this bullet."
    )
    original_text: str = Field(
        description="Exact original bullet text from the verified Master Profile."
    )
    tailored_text: str = Field(
        description="Rewritten or tightened version preserving 100% factual accuracy."
    )
    matched_keywords: list[str] = Field(
        default_factory=list,
        description="JD keywords genuinely backed by this bullet.",
    )


class TailoredExperience(BaseModel):
    source_id: str
    company: str
    title: str
    location: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    is_current: bool = False
    bullets: list[TailoredBullet] = Field(default_factory=list)


class TailoredProject(BaseModel):
    source_id: str
    name: str
    role: str | None = None
    url: str | None = None
    technologies: list[str] = Field(default_factory=list)
    bullets: list[TailoredBullet] = Field(default_factory=list)


class TailoredEducation(BaseModel):
    source_id: str
    institution: str
    degree: str
    field_of_study: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    grade: str | None = None


class TailoredCertification(BaseModel):
    source_id: str
    name: str
    issuer: str | None = None
    issue_date: str | None = None


class TailoredAchievement(BaseModel):
    source_id: str
    title: str
    date: str | None = None
    description: str | None = None


class MissingGap(BaseModel):
    """JD requirement not backed by the verified Master Career Profile."""

    requirement: str
    category: Literal["mandatory_skill", "preferred_skill", "experience", "education", "keyword"]
    reason: str
    suggestion_for_user: str


class TailoredResumeDraft(BaseModel):
    """Strict zero-fabrication tailored resume draft (FR-05)."""

    full_name: str = ""
    headline: str = ""
    email: str | None = None
    phone: str | None = None
    location: str | None = None
    linkedin_url: str | None = None
    github_url: str | None = None
    portfolio_url: str | None = None
    summary: str = ""
    skills: list[str] = Field(
        default_factory=list,
        description="Reordered skills drawn strictly from verified Master Profile skills and project technologies.",
    )
    experience: list[TailoredExperience] = Field(default_factory=list)
    projects: list[TailoredProject] = Field(default_factory=list)
    education: list[TailoredEducation] = Field(default_factory=list)
    certifications: list[TailoredCertification] = Field(default_factory=list)
    achievements: list[TailoredAchievement] = Field(default_factory=list)
    missing_gaps: list[MissingGap] = Field(default_factory=list)


class ATSDimensionScore(BaseModel):
    """Transparent, evidence-cited score for a single ATS criterion (FR-06)."""

    name: str
    score: int = Field(ge=0, le=100)
    weight: int = Field(ge=0, le=100)
    explanation: str
    matched_evidence: list[str] = Field(default_factory=list)
    missing_evidence: list[str] = Field(default_factory=list)


class ATSAnalysisResult(BaseModel):
    """Deterministic, fully cited ATS compatibility report (FR-06)."""

    overall_score: int = Field(ge=0, le=100)
    keyword_coverage: ATSDimensionScore
    required_skill_match: ATSDimensionScore
    section_completeness: ATSDimensionScore
    parsing_structure: ATSDimensionScore
    formatting_risks: list[str] = Field(default_factory=list)
    missing_information: list[str] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)


class JobWithAnalysisResponse(BaseModel):
    id: str
    user_id: str
    company: str | None = None
    title: str
    location: str | None = None
    source_url: str | None = None
    raw_description: str
    analysis: JobAnalysisResult
    analysis_id: str | None = None
    created_at: datetime | None = None


class TailoredResumeResponse(BaseModel):
    id: str
    job_id: str
    title: str
    tailored_resume: TailoredResumeDraft
    ats_analysis: ATSAnalysisResult
    baseline_ats: ATSAnalysisResult | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None


class TailoredResumeUpdateRequest(BaseModel):
    """User edits saved on a tailored resume before exporting."""

    title: str | None = Field(default=None, max_length=200)
    tailored_resume: TailoredResumeDraft


class OutreachKitResponse(BaseModel):
    """Zero-fabrication LinkedIn DM and 3-paragraph cold email / cover note."""

    linkedin_dm: str = Field(description="Concise LinkedIn referral/recruiter DM under 300 characters.")
    cold_email_subject: str = Field(description="Clear, direct email subject line.")
    cold_email_body: str = Field(description="Short 3-paragraph cover note / cold email.")
