from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.config import Settings, get_settings
from app.schemas.resume import (
    ResumeApproveRequest,
    ResumeApproveResponse,
    ResumeRecord,
)
from app.services.ai import AIProviderError, ResumeParser, get_ai_provider
from app.services.resume_extractor import ResumeExtractionError, extract_resume_text
from app.services.supabase_client import SupabaseClient

router = APIRouter(prefix="/api/v1/resumes", tags=["resumes"])

RESUMES_BUCKET = "resumes"


def _client(user: AuthenticatedUser, settings: Settings) -> SupabaseClient:
    return SupabaseClient(settings=settings, access_token=user.access_token)


@router.get("", response_model=list[ResumeRecord])
async def list_resumes(
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> list[ResumeRecord]:
    db = _client(user, settings)
    rows = await db.select(
        "resumes",
        params={"user_id": f"eq.{user.id}", "order": "created_at.desc"},
    )
    return [ResumeRecord.model_validate(row) for row in rows]


@router.get("/{resume_id}", response_model=ResumeRecord)
async def get_resume(
    resume_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> ResumeRecord:
    db = _client(user, settings)
    rows = await db.select(
        "resumes",
        params={"id": f"eq.{resume_id}", "user_id": f"eq.{user.id}", "limit": "1"},
    )
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")
    return ResumeRecord.model_validate(rows[0])


@router.post("/upload-and-parse", response_model=ResumeRecord, status_code=status.HTTP_201_CREATED)
async def upload_and_parse_resume(
    file: UploadFile = File(...),
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> ResumeRecord:
    raw_bytes = await file.read()

    try:
        extracted = extract_resume_text(
            filename=file.filename or "resume.pdf",
            content_type=file.content_type,
            data=raw_bytes,
        )
    except ResumeExtractionError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    db = _client(user, settings)
    resume_id = str(uuid4())
    storage_path = f"{user.id}/{resume_id}-{extracted.safe_filename}"

    # 1. Upload original file to private Supabase Storage bucket (RLS scoped by user_id folder)
    await db.upload_file(RESUMES_BUCKET, storage_path, raw_bytes, extracted.mime_type)

    # 2. Parse text into strict Pydantic schema with uncertain-field flags via AIProvider
    provider = get_ai_provider(settings)
    parser = ResumeParser(provider)
    try:
        parsed_draft = await parser.parse(extracted.text)
    except AIProviderError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to parse resume structure: {exc}",
        ) from exc

    # 3. Persist pending_review draft for human-in-the-loop verification
    inserted = await db.insert(
        "resumes",
        {
            "id": resume_id,
            "user_id": user.id,
            "kind": "uploaded",
            "title": extracted.safe_filename,
            "file_name": extracted.safe_filename,
            "mime_type": extracted.mime_type,
            "storage_path": storage_path,
            "file_size_bytes": extracted.size_bytes,
            "raw_text": extracted.text,
            "parsed_data": parsed_draft.model_dump(),
            "uncertain_fields": [item.model_dump() for item in parsed_draft.uncertain_fields],
            "status": "pending_review",
        },
    )
    return ResumeRecord.model_validate(inserted[0])


@router.post("/{resume_id}/approve", response_model=ResumeApproveResponse)
async def approve_resume_draft(
    resume_id: str,
    payload: ResumeApproveRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> ResumeApproveResponse:
    db = _client(user, settings)
    existing = await db.select(
        "resumes",
        params={"id": f"eq.{resume_id}", "user_id": f"eq.{user.id}", "limit": "1"},
    )
    if not existing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume draft not found.")

    saved_counts: dict[str, int] = {}

    if payload.personal is not None:
        personal_data = payload.personal.model_dump(exclude_none=True)
        if personal_data:
            personal_data["user_id"] = user.id
            await db.insert(
                "career_profiles",
                personal_data,
                upsert=True,
                on_conflict="user_id",
            )
            saved_counts["personal"] = 1

    section_lists = [
        ("education", payload.education),
        ("experience", payload.experience),
        ("projects", payload.projects),
        ("certifications", payload.certifications),
        ("achievements", payload.achievements),
    ]
    for table, items in section_lists:
        if not items:
            saved_counts[table] = 0
            continue
        rows_to_insert = [{**item.model_dump(), "user_id": user.id} for item in items]
        await db.insert(table, rows_to_insert)
        saved_counts[table] = len(rows_to_insert)

    if payload.skills:
        skill_rows = [{**skill.model_dump(), "user_id": user.id} for skill in payload.skills]
        await db.insert(
            "skills",
            skill_rows,
            upsert=True,
            on_conflict="user_id,name,category",
        )
        saved_counts["skills"] = len(skill_rows)
    else:
        saved_counts["skills"] = 0

    await db.update(
        "resumes",
        {
            "status": "approved",
            "approved_at": datetime.now(timezone.utc).isoformat(),
            "parsed_data": payload.model_dump(),
        },
        filters={"id": f"eq.{resume_id}", "user_id": f"eq.{user.id}"},
    )

    return ResumeApproveResponse(
        resume_id=resume_id,
        status="approved",
        saved_counts=saved_counts,
    )
