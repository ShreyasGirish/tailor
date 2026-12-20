from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

InterviewMode = Literal["technical", "behavioral", "mock"]
InterviewRoundType = Literal["full_mock", "resume", "hr_behavioral", "technical"]
InterviewDifficultyTier = Literal["Entry", "Moderate", "Challenging", "Bar-Raiser"]
DBDifficulty = Literal["easy", "medium", "hard"]
SessionStatus = Literal["active", "completed", "archived"]
CalibrationSource = Literal[
    "user_pasted_experience",
    "public_company_pattern",
    "role_benchmark",
]


class CompanyCalibration(BaseModel):
    """Company & role interview calibration without fragile scraping."""

    company: str
    role: str
    difficulty_level: InterviewDifficultyTier = "Moderate"
    typical_rounds: list[str] = Field(default_factory=list)
    focus_areas: list[str] = Field(default_factory=list)
    interview_style: str = ""
    source_basis: CalibrationSource = "role_benchmark"
    source_note: str = Field(
        description="Transparent note stating whether calibration used pasted user experience, well-known company patterns, or general role benchmarks."
    )


class InterviewQuestion(BaseModel):
    """Single interview question grounded strictly in the candidate's verified profile."""

    index: int = Field(ge=0)
    category: str = Field(description="e.g. Technical, System Design, Behavioral, Project Deep-Dive")
    difficulty: DBDifficulty = "medium"
    question_text: str
    what_is_evaluated: str = Field(
        description="Concrete rubric items the interviewer looks for."
    )
    suggested_structure: str = Field(
        description="Recommended framing such as STAR, Problem-Approach-Tradeoffs, or Context-Action-Result."
    )
    example_answer: str = Field(
        description="Example answer referencing ONLY verified Master Career Profile facts (zero fabrication)."
    )
    profile_evidence_used: list[str] = Field(
        default_factory=list,
        description="Exact profile project, role, or skill names cited by the example answer.",
    )


class QuestionSetOutput(BaseModel):
    """Container schema for structured question generation."""

    questions: list[InterviewQuestion] = Field(default_factory=list)


class SessionBundleOutput(BaseModel):
    """Combined calibration + question set returned in a single AI call."""

    calibration: CompanyCalibration
    questions: list[InterviewQuestion] = Field(default_factory=list)


class AnswerEvaluation(BaseModel):
    """Structured feedback produced after a candidate answers a question."""

    overall_score: int = Field(ge=0, le=100)
    clarity_score: int = Field(ge=0, le=100)
    technical_depth_score: int = Field(ge=0, le=100)
    structure_score: int = Field(ge=0, le=100)
    profile_alignment_score: int = Field(ge=0, le=100)
    summary_feedback: str
    strengths: list[str] = Field(default_factory=list)
    improvements: list[str] = Field(default_factory=list)
    follow_up_question: str | None = Field(
        default=None,
        description="Realistic interviewer follow-up question probing deeper into the candidate's answer.",
    )


class CreateInterviewSessionRequest(BaseModel):
    job_id: str | None = None
    company: str | None = Field(default=None, max_length=200)
    role: str | None = Field(default=None, max_length=200)
    career_level: str | None = Field(default=None, max_length=80)
    mode: InterviewMode = "mock"
    round_type: InterviewRoundType = "full_mock"
    difficulty: DBDifficulty = "medium"
    question_count: int = Field(default=4, ge=1, le=8)
    past_experience_text: str | None = Field(default=None, max_length=12000)


class SubmitAnswerRequest(BaseModel):
    question_index: int = Field(ge=0)
    question_text: str = Field(min_length=1, max_length=3000)
    answer_text: str = Field(min_length=1, max_length=10000)


class UpdateInterviewSessionRequest(BaseModel):
    status: SessionStatus


class InterviewAnswerRecord(BaseModel):
    id: str
    session_id: str
    question_index: int
    question_text: str
    answer_text: str
    feedback: AnswerEvaluation | None = None
    created_at: datetime | None = None


VerdictTier = Literal[
    "Strong Hire",
    "Lean Hire",
    "Borderline / Needs Practice",
    "Not Ready Yet",
]


class InterviewVerdict(BaseModel):
    """Final readiness verdict computed across all answered questions."""

    verdict: VerdictTier
    readiness_score: int = Field(ge=0, le=100)
    answered_count: int = Field(ge=0)
    total_questions: int = Field(ge=0)
    clarity_avg: int = Field(ge=0, le=100)
    technical_depth_avg: int = Field(ge=0, le=100)
    structure_avg: int = Field(ge=0, le=100)
    profile_alignment_avg: int = Field(ge=0, le=100)
    top_strengths: list[str] = Field(default_factory=list)
    key_gaps: list[str] = Field(default_factory=list)
    summary: str


class InterviewSessionResponse(BaseModel):
    id: str
    user_id: str
    job_id: str | None = None
    mode: InterviewMode
    round_type: InterviewRoundType = "full_mock"
    difficulty: DBDifficulty
    title: str
    status: SessionStatus
    calibration: CompanyCalibration
    questions: list[InterviewQuestion] = Field(default_factory=list)
    answers: list[InterviewAnswerRecord] = Field(default_factory=list)
    verdict: InterviewVerdict | None = None
    created_at: datetime | None = None
    updated_at: datetime | None = None
