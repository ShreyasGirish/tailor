import io
from typing import Any, TypeVar
from uuid import uuid4

import pytest
from docx import Document
from fastapi.testclient import TestClient
from pydantic import BaseModel
from pypdf import PdfReader

from app.core.auth import AuthenticatedUser, get_current_user
from app.main import create_app
from app.schemas.job import (
    JobAnalysisResult,
    MissingGap,
    TailoredBullet,
    TailoredEducation,
    TailoredExperience,
    TailoredProject,
    TailoredResumeDraft,
)
from app.schemas.profile import MasterProfileResponse
from app.services.ai import AIProvider, ATSAnalyzer, enforce_zero_fabrication
from app.services.resume_exporter import export_resume_docx, export_resume_pdf

SchemaT = TypeVar("SchemaT", bound=BaseModel)


class StubAIProvider(AIProvider):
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
        self.calls.append({"store": store, "schema": response_schema.__name__})
        obj = self._responses.pop(0)
        return response_schema.model_validate(obj.model_dump())


class Phase3InMemoryDB:
    def __init__(self, master: MasterProfileResponse, user_id: str) -> None:
        self.tables: dict[str, list[dict[str, Any]]] = {
            "career_profiles": [master.profile.model_dump(mode="json") | {"user_id": user_id}],
            "education": [r.model_dump(mode="json") for r in master.education],
            "experience": [r.model_dump(mode="json") for r in master.experience],
            "projects": [r.model_dump(mode="json") for r in master.projects],
            "skills": [r.model_dump(mode="json") for r in master.skills],
            "certifications": [r.model_dump(mode="json") for r in master.certifications],
            "achievements": [r.model_dump(mode="json") for r in master.achievements],
            "jobs": [],
            "job_analyses": [],
            "resumes": [],
        }

    def _matches(self, row: dict[str, Any], filters: dict[str, str]) -> bool:
        for key, expr in filters.items():
            if key in {"order", "limit"}:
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


def _sample_fresher_master(user_id: str) -> MasterProfileResponse:
    return MasterProfileResponse.model_validate(
        {
            "profile": {
                "user_id": user_id,
                "full_name": "Riya Sharma",
                "headline": "Computer Science Graduate",
                "email": "riya@example.com",
                "phone": "+91-9876543210",
                "location": "Bengaluru, India",
                "github_url": "https://github.com/riya-dev",
            },
            "education": [
                {
                    "id": "edu-1",
                    "user_id": user_id,
                    "institution": "NIT Surathkal",
                    "degree": "B.Tech",
                    "field_of_study": "Computer Science",
                    "start_date": "2021",
                    "end_date": "2025",
                    "grade": "8.9 CGPA",
                }
            ],
            "experience": [],
            "projects": [
                {
                    "id": "proj-1",
                    "user_id": user_id,
                    "name": "Campus Ledger API",
                    "role": "Backend Developer",
                    "technologies": ["Python", "FastAPI", "PostgreSQL"],
                    "bullets": [
                        "Built REST endpoints in FastAPI with PostgreSQL indexing for student expense tracking."
                    ],
                }
            ],
            "skills": [
                {"id": "sk-1", "user_id": user_id, "name": "Python", "category": "technical"},
                {"id": "sk-2", "user_id": user_id, "name": "FastAPI", "category": "technical"},
                {"id": "sk-3", "user_id": user_id, "name": "PostgreSQL", "category": "technical"},
                {"id": "sk-4", "user_id": user_id, "name": "Git", "category": "tool"},
            ],
            "certifications": [],
            "achievements": [],
        }
    )


def test_phase3_routes_require_auth() -> None:
    client = TestClient(create_app())
    assert client.get("/api/v1/jobs").status_code == 401
    assert client.post("/api/v1/jobs/analyze", json={"raw_description": "x" * 30}).status_code == 401
    assert client.post("/api/v1/jobs/123/tailor").status_code == 401
    assert client.post("/api/v1/resumes/123/export/pdf").status_code == 401
    assert client.post("/api/v1/resumes/123/export/docx").status_code == 401


def test_zero_fabrication_guardrail_strips_invented_employer_and_skill() -> None:
    user_id = "user-1"
    master = _sample_fresher_master(user_id)

    hallucinated_draft = TailoredResumeDraft(
        full_name="Riya Sharma",
        headline="Junior Backend Engineer",
        summary="CS graduate who built Python APIs.",
        skills=["Python", "FastAPI", "Kubernetes"],  # Kubernetes is NOT in master profile
        experience=[
            TailoredExperience(
                source_id="fake-exp-id",
                company="GhostCorp",
                title="Senior Architect",
                bullets=[
                    TailoredBullet(
                        source_id="fake-exp-id",
                        original_text="Fake work",
                        tailored_text="Scaled systems to 10M users.",
                    )
                ],
            )
        ],
        projects=[
            TailoredProject(
                source_id="proj-1",
                name="Campus Ledger API",
                technologies=["Python", "Kubernetes"],
                bullets=[
                    TailoredBullet(
                        source_id="proj-1",
                        original_text="Built REST endpoints in FastAPI with PostgreSQL indexing for student expense tracking.",
                        tailored_text="Developed FastAPI REST endpoints with PostgreSQL indexing for expense tracking.",
                    )
                ],
            )
        ],
        education=[
            TailoredEducation(
                source_id="edu-1",
                institution="NIT Surathkal",
                degree="B.Tech",
                field_of_study="Computer Science",
                end_date="2025",
            )
        ],
    )

    cleaned = enforce_zero_fabrication(hallucinated_draft, master)
    assert cleaned.experience == []
    assert "Kubernetes" not in cleaned.skills
    assert "Python" in cleaned.skills
    assert "FastAPI" in cleaned.skills
    assert "Kubernetes" not in cleaned.projects[0].technologies
    assert any(gap.requirement == "Kubernetes" for gap in cleaned.missing_gaps)


def test_ats_analyzer_provides_deterministic_cited_evidence() -> None:
    analysis = JobAnalysisResult(
        job_title="Junior Backend Engineer",
        company_name="Northwind Labs",
        seniority_level="Fresher",
        mandatory_skills=["Python", "FastAPI", "Kubernetes"],
        preferred_skills=["PostgreSQL", "Docker"],
        important_keywords=["Python", "FastAPI", "PostgreSQL", "Kubernetes"],
    )
    draft = TailoredResumeDraft(
        full_name="Riya Sharma",
        headline="Junior Backend Engineer",
        email="riya@example.com",
        summary="Computer Science graduate with FastAPI and PostgreSQL project experience.",
        skills=["Python", "FastAPI", "PostgreSQL"],
        projects=[
            TailoredProject(
                source_id="proj-1",
                name="Campus Ledger API",
                technologies=["Python", "FastAPI", "PostgreSQL"],
                bullets=[
                    TailoredBullet(
                        source_id="proj-1",
                        original_text="Built REST endpoints in FastAPI with PostgreSQL indexing for student expense tracking.",
                        tailored_text="Developed FastAPI REST APIs with PostgreSQL indexing for student expense tracking.",
                    )
                ],
            )
        ],
        education=[
            TailoredEducation(
                source_id="edu-1",
                institution="NIT Surathkal",
                degree="B.Tech",
                end_date="2025",
            )
        ],
    )

    ats = ATSAnalyzer().analyze(job_analysis=analysis, tailored_resume=draft)
    assert ats.keyword_coverage.score == 75
    assert "Python" in ats.keyword_coverage.matched_evidence
    assert "Kubernetes" in ats.keyword_coverage.missing_evidence
    assert ats.required_skill_match.score == 67
    assert "Kubernetes" in ats.required_skill_match.missing_evidence
    assert ats.section_completeness.score == 100
    assert ats.overall_score == round((75 * 35 + 67 * 40 + 100 * 15 + 100 * 10) / 100)


def test_pdf_and_docx_exports_are_valid_single_column_ats_safe() -> None:
    draft = TailoredResumeDraft(
        full_name="Riya Sharma",
        headline="Junior Backend Engineer",
        email="riya@example.com",
        location="Bengaluru",
        summary="B.Tech CS graduate focused on Python and FastAPI APIs.",
        skills=["Python", "FastAPI", "PostgreSQL"],
        projects=[
            TailoredProject(
                source_id="proj-1",
                name="Campus Ledger API",
                technologies=["Python", "FastAPI", "PostgreSQL"],
                bullets=[
                    TailoredBullet(
                        source_id="proj-1",
                        original_text="Built REST endpoints in FastAPI.",
                        tailored_text="Built REST endpoints in FastAPI with PostgreSQL indexing.",
                    )
                ],
            )
        ],
        education=[
            TailoredEducation(
                source_id="edu-1",
                institution="NIT Surathkal",
                degree="B.Tech",
                field_of_study="Computer Science",
                end_date="2025",
            )
        ],
    )

    pdf_bytes = export_resume_pdf(draft)
    assert pdf_bytes.startswith(b"%PDF-")
    reader = PdfReader(io.BytesIO(pdf_bytes))
    pdf_text = "\n".join(page.extract_text() or "" for page in reader.pages)
    assert "Riya Sharma" in pdf_text
    assert "Campus Ledger API" in pdf_text

    docx_bytes = export_resume_docx(draft)
    doc = Document(io.BytesIO(docx_bytes))
    assert len(doc.tables) == 0  # ATS-safe: no tables
    docx_text = "\n".join(p.text for p in doc.paragraphs)
    assert "Riya Sharma" in docx_text
    assert "FastAPI" in docx_text


def test_full_phase3_api_flow_analyze_tailor_edit_export(monkeypatch: pytest.MonkeyPatch) -> None:
    user_id = "22222222-2222-2222-2222-222222222222"
    fake_user = AuthenticatedUser(id=user_id, email="riya@example.com", access_token="fake-jwt")
    master = _sample_fresher_master(user_id)
    fake_db = Phase3InMemoryDB(master, user_id)

    jd_analysis = JobAnalysisResult(
        job_title="Junior Backend Engineer",
        company_name="Northwind Labs",
        seniority_level="Fresher",
        responsibilities=["Build Python APIs", "Optimize PostgreSQL queries"],
        mandatory_skills=["Python", "FastAPI", "Kubernetes"],
        preferred_skills=["Docker"],
        education_requirements=["B.Tech in CS or related field"],
        experience_requirements=["0-1 years or strong project portfolio"],
        important_keywords=["Python", "FastAPI", "PostgreSQL", "Kubernetes"],
        likely_interview_topics=["REST API design", "PostgreSQL indexing"],
    )
    tailored_response = TailoredResumeDraft(
        full_name="Riya Sharma",
        headline="Junior Backend Engineer",
        summary="CS graduate with FastAPI and PostgreSQL project experience.",
        skills=["Python", "FastAPI", "PostgreSQL", "Docker"],  # Docker unverified -> stripped
        projects=[
            TailoredProject(
                source_id="proj-1",
                name="Campus Ledger API",
                technologies=["Python", "FastAPI", "PostgreSQL"],
                bullets=[
                    TailoredBullet(
                        source_id="proj-1",
                        original_text="Built REST endpoints in FastAPI with PostgreSQL indexing for student expense tracking.",
                        tailored_text="Developed FastAPI REST endpoints with PostgreSQL indexing for expense tracking.",
                        matched_keywords=["FastAPI", "PostgreSQL"],
                    )
                ],
            )
        ],
        education=[
            TailoredEducation(
                source_id="edu-1",
                institution="NIT Surathkal",
                degree="B.Tech",
                field_of_study="Computer Science",
                end_date="2025",
            )
        ],
        missing_gaps=[
            MissingGap(
                requirement="Kubernetes",
                category="mandatory_skill",
                reason="Not present in Master Profile.",
                suggestion_for_user="Add any coursework or container deployment projects if applicable.",
            )
        ],
    )
    stub = StubAIProvider([jd_analysis, tailored_response])

    from app.api import jobs as jobs_api
    from app.api import tailor as tailor_api

    monkeypatch.setattr(jobs_api, "_client", lambda _u, _s: fake_db)
    monkeypatch.setattr(jobs_api, "get_ai_provider", lambda _s: stub)
    monkeypatch.setattr(tailor_api, "_client", lambda _u, _s: fake_db)
    monkeypatch.setattr(tailor_api, "get_ai_provider", lambda _s: stub)

    app = create_app()
    app.dependency_overrides[get_current_user] = lambda: fake_user
    client = TestClient(app)

    # 1. Analyze JD text
    analyze_resp = client.post(
        "/api/v1/jobs/analyze",
        json={"raw_description": "Junior Backend Engineer at Northwind Labs. Must know Python, FastAPI, PostgreSQL, and Kubernetes."},
    )
    assert analyze_resp.status_code == 201
    job_doc = analyze_resp.json()
    job_id = job_doc["id"]
    assert job_doc["title"] == "Junior Backend Engineer"
    assert job_doc["company"] == "Northwind Labs"

    # 2. Tailor resume for job
    tailor_resp = client.post(f"/api/v1/jobs/{job_id}/tailor")
    assert tailor_resp.status_code == 201
    tailored_doc = tailor_resp.json()
    resume_id = tailored_doc["id"]
    assert "Docker" not in tailored_doc["tailored_resume"]["skills"]  # zero-fabrication enforced
    assert tailored_doc["ats_analysis"]["required_skill_match"]["score"] == 67
    assert all(call["store"] is False for call in stub.calls)

    # 3. Edit tailored resume summary & re-score ATS
    edited_resume = tailored_doc["tailored_resume"]
    edited_resume["summary"] = "Computer Science graduate experienced with Python, FastAPI, and PostgreSQL."
    update_resp = client.put(
        f"/api/v1/resumes/{resume_id}/tailored",
        json={"tailored_resume": edited_resume},
    )
    assert update_resp.status_code == 200
    assert "Python" in update_resp.json()["ats_analysis"]["keyword_coverage"]["matched_evidence"]

    # 4. Export PDF & DOCX
    pdf_resp = client.post(f"/api/v1/resumes/{resume_id}/export/pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content.startswith(b"%PDF-")

    docx_resp = client.post(f"/api/v1/resumes/{resume_id}/export/docx")
    assert docx_resp.status_code == 200
    assert "wordprocessingml.document" in docx_resp.headers["content-type"]
    assert len(docx_resp.content) > 1000
