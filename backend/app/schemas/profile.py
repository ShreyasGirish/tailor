from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

CareerLevel = Literal["Fresher", "Working Professional", "Career Switcher", "Experienced"]
SkillCategory = Literal["technical", "soft", "tool", "language"]
SkillProficiency = Literal["beginner", "intermediate", "advanced", "expert"]
ProfileSectionName = Literal[
    "education",
    "experience",
    "projects",
    "skills",
    "certifications",
    "achievements",
]


class UserMeResponse(BaseModel):
    id: str
    email: str
    full_name: str | None = None
    country: str | None = None
    language: str = "en"
    career_level: CareerLevel | None = None
    onboarding_completed: bool = False
    created_at: datetime | None = None
    updated_at: datetime | None = None


class OnboardingUpdate(BaseModel):
    full_name: str = Field(min_length=1, max_length=120)
    country: str = Field(min_length=2, max_length=80)
    language: str = Field(default="en", min_length=2, max_length=20)
    career_level: CareerLevel


class CareerProfileBase(BaseModel):
    full_name: str | None = Field(default=None, max_length=120)
    headline: str | None = Field(default=None, max_length=160)
    email: str | None = Field(default=None, max_length=160)
    phone: str | None = Field(default=None, max_length=60)
    location: str | None = Field(default=None, max_length=120)
    linkedin_url: str | None = Field(default=None, max_length=255)
    github_url: str | None = Field(default=None, max_length=255)
    portfolio_url: str | None = Field(default=None, max_length=255)
    summary: str | None = Field(default=None, max_length=2000)
    target_roles: list[str] = Field(default_factory=list)
    preferred_locations: list[str] = Field(default_factory=list)
    work_authorization: str | None = Field(default=None, max_length=120)
    availability: str | None = Field(default=None, max_length=120)


class CareerProfileUpdate(CareerProfileBase):
    pass


class CareerProfile(CareerProfileBase):
    id: str | None = None
    user_id: str | None = None
    updated_at: datetime | None = None


class EducationInput(BaseModel):
    institution: str = Field(min_length=1, max_length=200)
    degree: str = Field(min_length=1, max_length=200)
    field_of_study: str | None = Field(default=None, max_length=200)
    location: str | None = Field(default=None, max_length=120)
    start_date: str | None = Field(default=None, max_length=40)
    end_date: str | None = Field(default=None, max_length=40)
    is_current: bool = False
    grade: str | None = Field(default=None, max_length=60)
    highlights: list[str] = Field(default_factory=list)
    sort_order: int = 0


class EducationRecord(EducationInput):
    id: str
    user_id: str
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ExperienceInput(BaseModel):
    company: str = Field(min_length=1, max_length=200)
    title: str = Field(min_length=1, max_length=200)
    employment_type: str | None = Field(default=None, max_length=80)
    location: str | None = Field(default=None, max_length=120)
    start_date: str | None = Field(default=None, max_length=40)
    end_date: str | None = Field(default=None, max_length=40)
    is_current: bool = False
    bullets: list[str] = Field(default_factory=list)
    skills_used: list[str] = Field(default_factory=list)
    sort_order: int = 0


class ExperienceRecord(ExperienceInput):
    id: str
    user_id: str
    created_at: datetime | None = None
    updated_at: datetime | None = None


class ProjectInput(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    role: str | None = Field(default=None, max_length=160)
    description: str | None = Field(default=None, max_length=1500)
    url: str | None = Field(default=None, max_length=255)
    repo_url: str | None = Field(default=None, max_length=255)
    start_date: str | None = Field(default=None, max_length=40)
    end_date: str | None = Field(default=None, max_length=40)
    technologies: list[str] = Field(default_factory=list)
    bullets: list[str] = Field(default_factory=list)
    sort_order: int = 0


class ProjectRecord(ProjectInput):
    id: str
    user_id: str
    created_at: datetime | None = None
    updated_at: datetime | None = None


class SkillInput(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    category: SkillCategory = "technical"
    proficiency: SkillProficiency | None = None
    years_experience: float | None = Field(default=None, ge=0, le=60)


class SkillRecord(SkillInput):
    id: str
    user_id: str
    created_at: datetime | None = None
    updated_at: datetime | None = None


class CertificationInput(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    issuer: str | None = Field(default=None, max_length=200)
    issue_date: str | None = Field(default=None, max_length=40)
    expiry_date: str | None = Field(default=None, max_length=40)
    credential_id: str | None = Field(default=None, max_length=120)
    credential_url: str | None = Field(default=None, max_length=255)


class CertificationRecord(CertificationInput):
    id: str
    user_id: str
    created_at: datetime | None = None
    updated_at: datetime | None = None


class AchievementInput(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    issuer: str | None = Field(default=None, max_length=200)
    date: str | None = Field(default=None, max_length=40)
    description: str | None = Field(default=None, max_length=1500)


class AchievementRecord(AchievementInput):
    id: str
    user_id: str
    created_at: datetime | None = None
    updated_at: datetime | None = None


class MasterProfileResponse(BaseModel):
    profile: CareerProfile
    education: list[EducationRecord] = Field(default_factory=list)
    experience: list[ExperienceRecord] = Field(default_factory=list)
    projects: list[ProjectRecord] = Field(default_factory=list)
    skills: list[SkillRecord] = Field(default_factory=list)
    certifications: list[CertificationRecord] = Field(default_factory=list)
    achievements: list[AchievementRecord] = Field(default_factory=list)
