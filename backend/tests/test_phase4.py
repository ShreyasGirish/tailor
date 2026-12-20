from typing import Any, TypeVar
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.core.auth import AuthenticatedUser, get_current_user
from app.main import create_app
from app.schemas.interview import (
    AnswerEvaluation,
    CompanyCalibration,
    InterviewQuestion,
    QuestionSetOutput,
    SessionBundleOutput,
)
from app.schemas.profile import MasterProfileResponse
from app.services.ai import AIProvider, InterviewCoach

SchemaT = TypeVar("SchemaT", bound=BaseModel)


class SequenceAIProvider(AIProvider):
    def __init__(self, responses: list[BaseModel]) -> None:
        self._responses = list(responses)
        self.calls: list[dict[str, Any]] = []

    @property
    def name(self) -> str:
        return "stub"

    @property
    def default_model(self) -> str:
        return "stub-model"

    def is_configured(self) -> bool:
        return True

    async def generate_structured(
        self,
        *,
        prompt: str,
        response_schema: type[SchemaT],
        system_instruction: str | None = None,
        model: str | None = None,
        store: bool = False,
    ) -> SchemaT:
        self.calls.append({"store": store, "schema": response_schema.__name__, "prompt": prompt})
        obj = self._responses.pop(0)
        return response_schema.model_validate(obj.model_dump())

    async def transcribe_audio(
        self,
        *,
        audio_bytes: bytes,
        mime_type: str = "audio/webm",
        model: str | None = None,
        store: bool = False,
    ) -> str:
        self.calls.append({"store": store, "schema": "transcribe_audio", "mime_type": mime_type, "size": len(audio_bytes)})
        return "I built a FastAPI backend with PostgreSQL indexing."


class Phase4InMemoryDB:
    def __init__(self, user_id: str) -> None:
        self.tables: dict[str, list[dict[str, Any]]] = {
            "career_profiles": [
                {
                    "user_id": user_id,
                    "full_name": "Aarav Mehta",
                    "headline": "CS Graduate",
                    "email": "aarav@example.com",
                }
            ],
            "education": [
                {
                    "id": "edu-1",
                    "user_id": user_id,
                    "institution": "RV College",
                    "degree": "B.Tech",
                    "field_of_study": "Computer Science",
                }
            ],
            "experience": [],
            "projects": [
                {
                    "id": "proj-1",
                    "user_id": user_id,
                    "name": "Campus Expense Tracker API",
                    "technologies": ["Python", "FastAPI", "PostgreSQL"],
                    "bullets": ["Built authenticated REST endpoints with PostgreSQL indexing."],
                }
            ],
            "skills": [
                {"id": "sk-1", "user_id": user_id, "name": "Python", "category": "technical"},
                {"id": "sk-2", "user_id": user_id, "name": "FastAPI", "category": "technical"},
            ],
            "certifications": [],
            "achievements": [],
            "jobs": [
                {
                    "id": "job-1",
                    "user_id": user_id,
                    "company": "Northwind Labs",
                    "title": "Junior Backend Engineer",
                    "raw_description": "Build FastAPI services with PostgreSQL.",
                }
            ],
            "job_analyses": [
                {
                    "id": "ja-1",
                    "user_id": user_id,
                    "job_id": "job-1",
                    "seniority": "Fresher",
                    "responsibilities": ["Build REST APIs"],
                    "mandatory_skills": ["Python", "FastAPI"],
                    "preferred_skills": [],
                    "requirements": [],
                    "keywords": ["Python", "FastAPI"],
                    "interview_topics": ["REST design"],
                }
            ],
            "resumes": [
                {
                    "id": "res-1",
                    "user_id": user_id,
                    "title": "Junior Backend Engineer — Northwind Labs",
                }
            ],
            "interview_sessions": [],
            "interview_answers": [],
            "applications": [],
        }

    def _matches(self, row: dict[str, Any], filters: dict[str, str]) -> bool:
        for key, expr in filters.items():
            if key in {"order", "limit", "select"}:
                continue
            if expr.startswith("eq."):
                if str(row.get(key)) != expr[3:]:
                    return False
        return True

    async def select(self, table: str, *, params: dict[str, str] | None = None) -> list[dict[str, Any]]:
        rows = [row.copy() for row in self.tables[table] if self._matches(row, params or {})]
        if params and "limit" in params:
            rows = rows[: int(params["limit"])]
        return rows

    async def insert(
        self,
        table: str,
        payload: dict[str, Any] | list[dict[str, Any]],
        *,
        on_conflict: str | None = None,
        upsert: bool = False,
    ) -> list[dict[str, Any]]:
        items = payload if isinstance(payload, list) else [payload]
        out: list[dict[str, Any]] = []
        for item in items:
            row = dict(item)
            row.setdefault("id", str(uuid4()))
            self.tables[table].append(row)
            out.append(row.copy())
        return out

    async def update(
        self,
        table: str,
        payload: dict[str, Any],
        *,
        filters: dict[str, str],
    ) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        for row in self.tables[table]:
            if self._matches(row, filters):
                row.update(payload)
                out.append(row.copy())
        return out

    async def delete(
        self,
        table: str,
        *,
        filters: dict[str, str],
    ) -> list[dict[str, Any]]:
        removed: list[dict[str, Any]] = []
        keep: list[dict[str, Any]] = []
        for row in self.tables[table]:
            if self._matches(row, filters):
                removed.append(row.copy())
            else:
                keep.append(row)
        self.tables[table] = keep
        return removed


def test_phase4_routes_require_auth() -> None:
    client = TestClient(create_app())
    assert client.get("/api/v1/interviews/sessions").status_code == 401
    assert client.post("/api/v1/interviews/sessions", json={"role": "Backend Engineer"}).status_code == 401
    assert client.get("/api/v1/applications").status_code == 401
    assert client.post("/api/v1/applications", json={"company": "Acme", "job_title": "Dev"}).status_code == 401


async def test_interview_coach_service_zero_retention_and_grounding() -> None:
    cal = CompanyCalibration(
        company="SmallCo",
        role="Backend Engineer",
        difficulty_level="Moderate",
        typical_rounds=["Phone screen", "Technical round"],
        focus_areas=["REST APIs", "SQL"],
        interview_style="Practical",
        source_basis="role_benchmark",
        source_note="Calibrated using standard role benchmarks.",
    )
    qset = QuestionSetOutput(
        questions=[
            InterviewQuestion(
                index=0,
                category="Technical",
                difficulty="medium",
                question_text="How did you design indexes in your Campus Expense Tracker API?",
                what_is_evaluated="Query analysis and tradeoff thinking",
                suggested_structure="Problem -> Approach -> Tradeoffs",
                example_answer="In my Campus Expense Tracker API, I added composite PostgreSQL indexes.",
                profile_evidence_used=["Campus Expense Tracker API"],
            )
        ]
    )
    ev = AnswerEvaluation(
        overall_score=84,
        clarity_score=88,
        technical_depth_score=80,
        structure_score=82,
        profile_alignment_score=86,
        summary_feedback="Clear project explanation with solid database intuition.",
        strengths=["Cited specific project"],
        improvements=["Mention query plan verification"],
        follow_up_question="How would you verify index usage with EXPLAIN ANALYZE?",
    )
    provider = SequenceAIProvider([cal, qset, ev])
    coach = InterviewCoach(provider)
    master = MasterProfileResponse.model_validate(
        {
            "profile": {"user_id": "u1", "full_name": "Aarav Mehta"},
            "education": [],
            "experience": [],
            "projects": [],
            "skills": [],
            "certifications": [],
            "achievements": [],
        }
    )

    c_out = await coach.calibrate_company_interview(company="SmallCo", role="Backend Engineer")
    assert c_out.source_basis == "role_benchmark"

    qs = await coach.generate_questions(
        mode="mock",
        difficulty="medium",
        count=1,
        calibration=c_out,
        master_profile=master,
    )
    assert len(qs) == 1 and qs[0].index == 0

    fb = await coach.evaluate_answer(
        question_text=qs[0].question_text,
        answer_text="I added composite indexes on user_id and created_at.",
        role="Backend Engineer",
        company="SmallCo",
        master_profile=master,
    )
    assert fb.overall_score == 84
    assert all(call["store"] is False for call in provider.calls)


def test_interview_and_applications_api_flow(monkeypatch: pytest.MonkeyPatch) -> None:
    user_id = "33333333-3333-3333-3333-333333333333"
    fake_user = AuthenticatedUser(id=user_id, email="aarav@example.com", access_token="fake-jwt")
    fake_db = Phase4InMemoryDB(user_id)

    cal = CompanyCalibration(
        company="Northwind Labs",
        role="Junior Backend Engineer",
        difficulty_level="Entry",
        typical_rounds=["Recruiter screen", "Project deep-dive", "Hiring manager chat"],
        focus_areas=["FastAPI", "PostgreSQL"],
        interview_style="Project-focused",
        source_basis="role_benchmark",
        source_note="Calibrated using role benchmarks for fresher backend roles.",
    )
    qset = QuestionSetOutput(
        questions=[
            InterviewQuestion(
                index=0,
                category="Technical",
                difficulty="easy",
                question_text="Walk me through your Campus Expense Tracker API.",
                what_is_evaluated="API design clarity",
                suggested_structure="Context -> Architecture -> Result",
                example_answer="I built authenticated FastAPI endpoints backed by PostgreSQL.",
                profile_evidence_used=["Campus Expense Tracker API"],
            )
        ]
    )
    ev = AnswerEvaluation(
        overall_score=86,
        clarity_score=90,
        technical_depth_score=82,
        structure_score=85,
        profile_alignment_score=88,
        summary_feedback="Strong, concise answer grounded in your real project.",
        strengths=["Clear explanation"],
        improvements=["Explain auth token handling"],
        follow_up_question="How did you protect endpoints from unauthorized access?",
    )
    bundle = SessionBundleOutput(calibration=cal, questions=qset.questions)
    stub = SequenceAIProvider([bundle, ev])

    from app.api import applications as apps_api
    from app.api import interviews as int_api

    monkeypatch.setattr(int_api, "_client", lambda _u, _s: fake_db)
    monkeypatch.setattr(int_api, "get_ai_provider", lambda _s: stub)
    monkeypatch.setattr(apps_api, "_client", lambda _u, _s: fake_db)

    app = create_app()
    app.dependency_overrides[get_current_user] = lambda: fake_user
    client = TestClient(app)

    # 1. Create interview session
    sess_resp = client.post(
        "/api/v1/interviews/sessions",
        json={"job_id": "job-1", "mode": "mock", "difficulty": "easy", "question_count": 1},
    )
    assert sess_resp.status_code == 201
    sess = sess_resp.json()
    session_id = sess["id"]
    assert sess["calibration"]["source_basis"] == "role_benchmark"
    assert len(sess["questions"]) == 1

    # 2. Submit answer & get evaluation
    ans_resp = client.post(
        f"/api/v1/interviews/sessions/{session_id}/answer",
        json={
            "question_index": 0,
            "question_text": sess["questions"][0]["question_text"],
            "answer_text": "I built FastAPI REST routes backed by PostgreSQL.",
        },
    )
    assert ans_resp.status_code == 201
    assert ans_resp.json()["feedback"]["overall_score"] == 86

    # 2b. Verify finish before any answer returns 400
    # (Create a second empty session or test finish after answer below)

    # 3. Finish session & compute Final Verdict
    finish_resp = client.post(f"/api/v1/interviews/sessions/{session_id}/finish")
    assert finish_resp.status_code == 200
    finished = finish_resp.json()
    assert finished["status"] == "completed"
    assert finished["verdict"]["verdict"] == "Strong Hire"
    assert finished["verdict"]["readiness_score"] == 86
    assert finished["verdict"]["answered_count"] == 1

    # 4. Applications CRUD
    create_app_resp = client.post(
        "/api/v1/applications",
        json={
            "company": "Northwind Labs",
            "job_title": "Junior Backend Engineer",
            "job_id": "job-1",
            "resume_id": "res-1",
            "status": "Saved",
            "notes": "Tailored resume ready.",
        },
    )
    assert create_app_resp.status_code == 201
    app_doc = create_app_resp.json()
    app_id = app_doc["id"]
    assert app_doc["resume_title"] == "Junior Backend Engineer — Northwind Labs"
    assert app_doc["job_description_preview"] is not None

    # Filter & search
    filtered = client.get("/api/v1/applications", params={"status": "Saved", "q": "northwind"})
    assert filtered.status_code == 200 and len(filtered.json()) == 1

    # Update status + rounds + follow-up
    upd = client.patch(
        f"/api/v1/applications/{app_id}",
        json={
            "status": "Interview",
            "follow_up_date": "2026-12-28",
            "interview_rounds": [{"name": "Technical screen", "outcome": "Scheduled"}],
        },
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "Interview"
    assert len(upd.json()["interview_rounds"]) == 1

    # Delete
    delete_resp = client.delete(f"/api/v1/applications/{app_id}")
    assert delete_resp.status_code == 204
    assert client.get("/api/v1/applications").json() == []


def test_transcribe_endpoint(monkeypatch: pytest.MonkeyPatch) -> None:
    user_id = "33333333-3333-3333-3333-333333333333"
    fake_user = AuthenticatedUser(id=user_id, email="aarav@example.com", access_token="fake-jwt")
    stub = SequenceAIProvider([])

    from app.api import interviews as int_api

    monkeypatch.setattr(int_api, "get_ai_provider", lambda _s: stub)

    app = create_app()
    app.dependency_overrides[get_current_user] = lambda: fake_user
    client = TestClient(app)

    # Empty / tiny (<1KB) clip rejected with 400
    tiny_resp = client.post(
        "/api/v1/interviews/transcribe",
        files={"file": ("tiny.webm", b"tiny", "audio/webm")},
    )
    assert tiny_resp.status_code == 400
    assert "No speech detected" in tiny_resp.json()["detail"]

    resp = client.post(
        "/api/v1/interviews/transcribe",
        files={"file": ("answer.webm", b"fake-webm-bytes" * 100, "audio/webm")},
    )
    assert resp.status_code == 200
    assert resp.json()["transcript"] == "I built a FastAPI backend with PostgreSQL indexing."
    assert stub.calls[-1]["store"] is False


async def test_resume_parser_injects_current_date() -> None:
    from datetime import datetime
    from app.schemas.resume import ParsedResumeDraft
    from app.services.ai.resume_parser import ResumeParser

    stub = SequenceAIProvider([ParsedResumeDraft()])
    parser = ResumeParser(stub)
    await parser.parse("Jane Doe\nSoftware Engineer\n2026 - Present")

    today_str = datetime.now().strftime("%B %d, %Y")
    assert today_str in stub.calls[0]["prompt"]


def test_get_master_profile_empty_user_resilience(monkeypatch: pytest.MonkeyPatch) -> None:
    user_id = "44444444-4444-4444-4444-444444444444"
    fake_user = AuthenticatedUser(id=user_id, email="newuser@example.com", access_token="fake-jwt")

    class BrokenDB:
        async def select(self, *_args: Any, **_kwargs: Any) -> list[dict[str, Any]]:
            raise RuntimeError("No row yet")

        async def upsert(self, *_args: Any, **_kwargs: Any) -> list[dict[str, Any]]:
            raise RuntimeError("FK missing")

    from app.api import profile as profile_api

    monkeypatch.setattr(profile_api, "_client", lambda _u, _s: BrokenDB())

    app = create_app()
    app.dependency_overrides[get_current_user] = lambda: fake_user
    client = TestClient(app)

    resp = client.get("/api/v1/profile")
    assert resp.status_code == 200
    data = resp.json()
    assert data["profile"]["user_id"] == user_id
    assert data["experience"] == []
    assert data["skills"] == []
