from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

ApplicationStatus = Literal[
    "Saved",
    "Applied",
    "Assessment",
    "Interview",
    "Offer",
    "Rejected",
    "Withdrawn",
]


class InterviewRoundItem(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    date: str | None = Field(default=None, max_length=40)
    outcome: str | None = Field(default=None, max_length=80)
    notes: str | None = Field(default=None, max_length=1000)


class ApplicationCreate(BaseModel):
    company: str = Field(min_length=1, max_length=200)
    job_title: str = Field(min_length=1, max_length=200)
    job_id: str | None = None
    resume_id: str | None = None
    status: ApplicationStatus = "Saved"
    applied_date: date | None = None
    follow_up_date: date | None = None
    interview_rounds: list[InterviewRoundItem] = Field(default_factory=list)
    notes: str | None = Field(default=None, max_length=5000)


class ApplicationUpdate(BaseModel):
    company: str | None = Field(default=None, min_length=1, max_length=200)
    job_title: str | None = Field(default=None, min_length=1, max_length=200)
    job_id: str | None = None
    resume_id: str | None = None
    status: ApplicationStatus | None = None
    applied_date: date | None = None
    follow_up_date: date | None = None
    interview_rounds: list[InterviewRoundItem] | None = None
    notes: str | None = Field(default=None, max_length=5000)


class ApplicationRecord(BaseModel):
    id: str
    user_id: str
    job_id: str | None = None
    resume_id: str | None = None
    company: str
    job_title: str
    status: ApplicationStatus
    applied_date: date | None = None
    follow_up_date: date | None = None
    interview_rounds: list[InterviewRoundItem] = Field(default_factory=list)
    notes: str | None = None
    job_description_preview: str | None = None
    resume_title: str | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
