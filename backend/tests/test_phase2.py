import io
from typing import Any, TypeVar
from uuid import uuid4

import pytest
from docx import Document
from fastapi.testclient import TestClient
from pydantic import BaseModel
from pypdf import PdfWriter
from pypdf.generic import (
    DecodedStreamObject,
    DictionaryObject,
    NameObject,
    NumberObject,
)

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.config import get_settings
from app.main import create_app
from app.schemas.resume import ParsedResumeDraft, UncertainField
from app.services.ai import AIProvider, ResumeParser
from app.services.resume_extractor import ResumeExtractionError, extract_resume_text

SchemaT = TypeVar("SchemaT", bound=BaseModel)


def make_sample_pdf(text: str) -> bytes:
    """Create a minimal valid text-based PDF in memory."""
    writer = PdfWriter()
    page = writer.add_blank_page(width=612, height=792)

    escaped = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    content = f"BT /F1 12 Tf 72 720 Td ({escaped}) Tj ET".encode("latin-1")

    stream = DecodedStreamObject()
    stream.set_data(content)
    font = DictionaryObject(
        {
            NameObject("/Type"): NameObject("/Font"),
            NameObject("/Subtype"): NameObject("/Type1"),
            NameObject("/BaseFont"): NameObject("/Helvetica"),
        }
    )
    resources = DictionaryObject(
        {
            NameObject("/Font"): DictionaryObject({NameObject("/F1"): writer._add_object(font)}),
        }
    )
    page[NameObject("/Resources")] = resources
    page[NameObject("/Contents")] = writer._add_object(stream)

    buf = io.BytesIO()
    writer.write(buf)
    return buf.getvalue()


def make_sample_docx(lines: list[str]) -> bytes:
    """Create a minimal valid DOCX file in memory."""
    doc = Document()
    for line in lines:
        doc.add_paragraph(line)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


class FakeAIProvider(AIProvider):
    def __init__(self, draft: ParsedResumeDraft) -> None:
        self.draft = draft
        self.last_store: bool | None = None
        self.last_system_instruction: str | None = None

    @property
    def name(self) -> str:
        return "fake"

    @property
    def default_model(self) -> str:
        return "fake-model"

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
        self.last_store = store
        self.last_system_instruction = system_instruction
        return response_schema.model_validate(self.draft.model_dump())


class InMemorySupabaseClient:
    """In-memory test double mimicking PostgREST + Storage RLS filtering."""

    def __init__(self) -> None:
        self.tables: dict[str, list[dict[str, Any]]] = {
            "users": [],
            "career_profiles": [],
            "education": [],
            "experience": [],
            "projects": [],
            "skills": [],
            "certifications": [],
            "achievements": [],
            "resumes": [],
        }
        self.storage: dict[str, bytes] = {}

    def _matches(self, row: dict[str, Any], filters: dict[str, str]) -> bool:
        for key, expr in filters.items():
            if key in {"order", "limit"}:
                continue
            if expr.startswith("eq."):
                expected = expr[3:]
                if str(row.get(key)) != expected:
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
        conflict_cols = [c.strip() for c in on_conflict.split(",")] if on_conflict else []
        results: list[dict[str, Any]] = []

        for item in items:
            row = dict(item)
            if upsert and conflict_cols:
                match = next(
                    (
                        existing
                        for existing in self.tables[table]
                        if all(existing.get(col) == row.get(col) for col in conflict_cols)
                    ),
                    None,
                )
                if match is not None:
                    match.update(row)
                    results.append(match.copy())
                    continue

            row.setdefault("id", str(uuid4()))
            self.tables[table].append(row)
            results.append(row.copy())
        return results

    async def update(
        self,
        table: str,
        payload: dict[str, Any],
        *,
        filters: dict[str, str],
    ) -> list[dict[str, Any]]:
        updated: list[dict[str, Any]] = []
        for row in self.tables[table]:
            if self._matches(row, filters):
                row.update(payload)
                updated.append(row.copy())
        return updated

    async def delete(self, table: str, *, filters: dict[str, str]) -> list[dict[str, Any]]:
        removed: list[dict[str, Any]] = []
        remaining: list[dict[str, Any]] = []
        for row in self.tables[table]:
            if self._matches(row, filters):
                removed.append(row.copy())
            else:
                remaining.append(row)
        self.tables[table] = remaining
        return removed

    async def upload_file(self, bucket: str, path: str, content: bytes, content_type: str) -> str:
        self.storage[f"{bucket}/{path}"] = content
        return path


def test_settings_loads_backend_env() -> None:
    get_settings.cache_clear()
    settings = get_settings()
    assert len(settings.gemini_model) > 0
    assert settings.ai_provider == "gemini"


def test_protected_routes_require_bearer_token() -> None:
    app = create_app()
    client = TestClient(app)

    assert client.get("/api/v1/me").status_code == 401
    assert client.get("/api/v1/profile").status_code == 401
    assert client.get("/api/v1/resumes").status_code == 401


def test_extract_pdf_and_docx_text() -> None:
    pdf_bytes = make_sample_pdf("Ada Lovelace Backend Engineer Python FastAPI PostgreSQL")
    extracted_pdf = extract_resume_text("ada_resume.pdf", "application/pdf", pdf_bytes)
    assert "Ada Lovelace" in extracted_pdf.text
    assert extracted_pdf.mime_type == "application/pdf"

    docx_bytes = make_sample_docx(
        ["Ada Lovelace", "Software Engineer at Analytical Engines", "Built Python APIs"]
    )
    extracted_docx = extract_resume_text(
        "ada_resume.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        docx_bytes,
    )
    assert "Analytical Engines" in extracted_docx.text

    with pytest.raises(ResumeExtractionError, match="PDF"):
        extract_resume_text("resume.txt", "text/plain", b"hello world resume text")


async def test_resume_parser_uses_zero_fabrication_and_store_false() -> None:
    draft = ParsedResumeDraft(
        personal={"full_name": "Ada Lovelace"},
        uncertain_fields=[
            UncertainField(
                field_path="experience[0].end_date",
                extracted_value=None,
                reason="End date is missing in source text.",
                confidence="low",
            )
        ],
    )
    provider = FakeAIProvider(draft)
    parser = ResumeParser(provider)
    result = await parser.parse("Ada Lovelace - Engineer")

    assert provider.last_store is False
    assert "ZERO-FABRICATION" in (provider.last_system_instruction or "")
    assert len(result.uncertain_fields) == 1
    assert result.uncertain_fields[0].field_path == "experience[0].end_date"


def test_upload_parse_verify_approve_end_to_end(monkeypatch: pytest.MonkeyPatch) -> None:
    fake_db = InMemorySupabaseClient()
    fake_user = AuthenticatedUser(
        id="11111111-1111-1111-1111-111111111111",
        email="ada@example.com",
        access_token="fake-jwt",
        full_name="Ada Lovelace",
    )
    parsed_draft = ParsedResumeDraft(
        personal={"full_name": "Ada Lovelace", "headline": "Software Engineer"},
        experience=[
            {
                "company": "Analytical Engines",
                "title": "Lead Engineer",
                "start_date": "2022-01",
                "end_date": None,
                "is_current": True,
                "bullets": ["Designed backend services in Python and FastAPI."],
            }
        ],
        education=[
            {
                "institution": "University of London",
                "degree": "BSc Mathematics",
                "end_date": "2021",
            }
        ],
        skills=[{"name": "Python", "category": "technical"}],
        uncertain_fields=[
            UncertainField(
                field_path="experience[0].end_date",
                extracted_value=None,
                reason="Resume says 'Present'; confirm if currently employed here.",
                confidence="medium",
            )
        ],
    )
    fake_provider = FakeAIProvider(parsed_draft)

    from app.api import profile as profile_api
    from app.api import resumes as resumes_api
    from app.api import users as users_api

    monkeypatch.setattr(users_api, "_client", lambda _u, _s: fake_db)
    monkeypatch.setattr(profile_api, "_client", lambda _u, _s: fake_db)
    monkeypatch.setattr(resumes_api, "_client", lambda _u, _s: fake_db)
    monkeypatch.setattr(resumes_api, "get_ai_provider", lambda _s: fake_provider)

    app = create_app()
    app.dependency_overrides[get_current_user] = lambda: fake_user
    client = TestClient(app)

    # 1. Onboarding (FR-01)
    onboarding_resp = client.put(
        "/api/v1/me/onboarding",
        json={
            "full_name": "Ada Lovelace",
            "country": "United Kingdom",
            "language": "en",
            "career_level": "Working Professional",
        },
    )
    assert onboarding_resp.status_code == 200
    assert onboarding_resp.json()["onboarding_completed"] is True
    assert onboarding_resp.json()["career_level"] == "Working Professional"

    # 2. Upload & parse resume (FR-03)
    docx_bytes = make_sample_docx(
        [
            "Ada Lovelace",
            "Software Engineer",
            "Analytical Engines — Lead Engineer (2022-01 to Present)",
            "Designed backend services in Python and FastAPI.",
        ]
    )
    upload_resp = client.post(
        "/api/v1/resumes/upload-and-parse",
        files={
            "file": (
                "ada_cv.docx",
                docx_bytes,
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert upload_resp.status_code == 201
    resume_doc = upload_resp.json()
    resume_id = resume_doc["id"]
    assert resume_doc["status"] == "pending_review"
    assert resume_doc["storage_path"].startswith(f"{fake_user.id}/")
    assert f"resumes/{resume_doc['storage_path']}" in fake_db.storage
    assert len(resume_doc["uncertain_fields"]) == 1

    # Profile tables must still be empty before human approval
    pre_approve = client.get("/api/v1/profile").json()
    assert pre_approve["experience"] == []
    assert pre_approve["skills"] == []

    # 3. User edits & approves draft
    approve_payload = {
        "personal": {"full_name": "Ada Lovelace", "headline": "Senior Software Engineer"},
        "experience": parsed_draft.model_dump()["experience"],
        "education": parsed_draft.model_dump()["education"],
        "projects": [],
        "skills": [{"name": "Python", "category": "technical"}, {"name": "FastAPI", "category": "technical"}],
        "certifications": [],
        "achievements": [],
    }
    approve_resp = client.post(f"/api/v1/resumes/{resume_id}/approve", json=approve_payload)
    assert approve_resp.status_code == 200
    assert approve_resp.json()["status"] == "approved"
    assert approve_resp.json()["saved_counts"]["experience"] == 1
    assert approve_resp.json()["saved_counts"]["skills"] == 2

    # 4. Verify saved Master Profile & CRUD update/delete (FR-02)
    profile_after = client.get("/api/v1/profile").json()
    assert profile_after["profile"]["headline"] == "Senior Software Engineer"
    assert len(profile_after["experience"]) == 1
    assert len(profile_after["skills"]) == 2

    exp_id = profile_after["experience"][0]["id"]
    update_exp = client.put(
        f"/api/v1/profile/experience/{exp_id}",
        json={
            "company": "Analytical Engines",
            "title": "Staff Engineer",
            "is_current": True,
            "bullets": ["Designed backend services in Python and FastAPI."],
        },
    )
    assert update_exp.status_code == 200
    assert update_exp.json()["title"] == "Staff Engineer"

    del_resp = client.delete(f"/api/v1/profile/experience/{exp_id}")
    assert del_resp.status_code == 204
    assert client.get("/api/v1/profile").json()["experience"] == []
