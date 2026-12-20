from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.api.jobs import _unpack_analysis
from app.core.auth import AuthenticatedUser, get_current_user
from app.core.config import Settings, get_settings
from app.schemas.job import (
    ATSAnalysisResult,
    OutreachKitResponse,
    TailoredResumeDraft,
    TailoredResumeResponse,
    TailoredResumeUpdateRequest,
)
from app.schemas.profile import MasterProfileResponse
from app.services.ai import (
    AIProviderError,
    ATSAnalyzer,
    ResumeTailor,
    get_ai_provider,
)
from app.services.ai.ats_analyzer import baseline_draft_from_master
from app.services.resume_exporter import (
    export_resume_docx,
    export_resume_pdf,
    safe_export_basename,
)
from app.services.supabase_client import SupabaseClient

router = APIRouter(prefix="/api/v1", tags=["tailor"])


def _client(user: AuthenticatedUser, settings: Settings) -> SupabaseClient:
    return SupabaseClient(settings=settings, access_token=user.access_token)


async def _load_master_profile(db: SupabaseClient, user: AuthenticatedUser) -> MasterProfileResponse:
    profiles = await db.select("career_profiles", params={"user_id": f"eq.{user.id}", "limit": "1"})
    profile_row = profiles[0] if profiles else {"user_id": user.id, "email": user.email, "full_name": user.full_name}

    education = await db.select("education", params={"user_id": f"eq.{user.id}", "order": "sort_order.asc,created_at.desc"})
    experience = await db.select("experience", params={"user_id": f"eq.{user.id}", "order": "sort_order.asc,created_at.desc"})
    projects = await db.select("projects", params={"user_id": f"eq.{user.id}", "order": "sort_order.asc,created_at.desc"})
    skills = await db.select("skills", params={"user_id": f"eq.{user.id}", "order": "category.asc,name.asc"})
    certifications = await db.select("certifications", params={"user_id": f"eq.{user.id}", "order": "created_at.desc"})
    achievements = await db.select("achievements", params={"user_id": f"eq.{user.id}", "order": "created_at.desc"})

    return MasterProfileResponse.model_validate(
        {
            "profile": profile_row,
            "education": education,
            "experience": experience,
            "projects": projects,
            "skills": skills,
            "certifications": certifications,
            "achievements": achievements,
        }
    )


def _is_profile_empty(master: MasterProfileResponse) -> bool:
    return not (
        master.education
        or master.experience
        or master.projects
        or master.skills
        or master.certifications
        or master.achievements
    )


def _extract_tailored_bundle(resume_row: dict[str, Any]) -> tuple[str, TailoredResumeDraft, ATSAnalysisResult | None]:
    parsed = resume_row.get("parsed_data") or {}
    if isinstance(parsed, dict) and "tailored_resume" in parsed:
        job_id = str(parsed.get("job_id") or "")
        draft = TailoredResumeDraft.model_validate(parsed["tailored_resume"])
        ats_raw = parsed.get("ats_analysis")
        ats = ATSAnalysisResult.model_validate(ats_raw) if ats_raw else None
        return job_id, draft, ats
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="This resume record is not a tailored resume version.",
    )


@router.post("/jobs/{job_id}/tailor", response_model=TailoredResumeResponse, status_code=status.HTTP_201_CREATED)
async def tailor_resume_for_job(
    job_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> TailoredResumeResponse:
    db = _client(user, settings)

    jobs = await db.select("jobs", params={"id": f"eq.{job_id}", "user_id": f"eq.{user.id}", "limit": "1"})
    if not jobs:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")
    analyses = await db.select("job_analyses", params={"job_id": f"eq.{job_id}", "user_id": f"eq.{user.id}", "limit": "1"})
    if not analyses:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job analysis not found.")

    job_row = jobs[0]
    analysis_row = analyses[0]
    job_analysis = _unpack_analysis(job_row, analysis_row)

    master = await _load_master_profile(db, user)
    if _is_profile_empty(master):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your Master Career Profile is empty. Add your education, projects, experience, or skills in Profile before tailoring.",
        )

    provider = get_ai_provider(settings)
    tailor = ResumeTailor(provider)
    try:
        tailored_draft = await tailor.tailor(master_profile=master, job_analysis=job_analysis)
    except AIProviderError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to tailor resume: {exc}",
        ) from exc

    ats_analyzer = ATSAnalyzer()
    baseline_ats = ats_analyzer.analyze(
        job_analysis=job_analysis,
        tailored_resume=baseline_draft_from_master(master),
    )
    ats_result = ats_analyzer.analyze(job_analysis=job_analysis, tailored_resume=tailored_draft)
    title = f"{job_row.get('title', 'Role')}" + (f" — {job_row['company']}" if job_row.get("company") else "")

    inserted = await db.insert(
        "resumes",
        {
            "user_id": user.id,
            "kind": "tailored",
            "title": title,
            "status": "approved",
            "parsed_data": {
                "job_id": job_id,
                "tailored_resume": tailored_draft.model_dump(),
                "ats_analysis": ats_result.model_dump(),
                "baseline_ats": baseline_ats.model_dump(),
            },
        },
    )
    saved = inserted[0]

    await db.update(
        "job_analyses",
        {
            "ats_analysis": ats_result.model_dump(),
            "missing_requirements": [g.model_dump() for g in tailored_draft.missing_gaps],
        },
        filters={"id": f"eq.{analysis_row['id']}", "user_id": f"eq.{user.id}"},
    )

    return TailoredResumeResponse(
        id=str(saved["id"]),
        job_id=job_id,
        title=str(saved["title"]),
        tailored_resume=tailored_draft,
        ats_analysis=ats_result,
        baseline_ats=baseline_ats,
        created_at=saved.get("created_at"),
        updated_at=saved.get("updated_at"),
    )


@router.get("/jobs/{job_id}/tailored", response_model=list[TailoredResumeResponse])
async def list_tailored_for_job(
    job_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> list[TailoredResumeResponse]:
    db = _client(user, settings)
    rows = await db.select(
        "resumes",
        params={"user_id": f"eq.{user.id}", "kind": "eq.tailored", "order": "updated_at.desc"},
    )
    out: list[TailoredResumeResponse] = []
    for row in rows:
        parsed = row.get("parsed_data")
        if not isinstance(parsed, dict) or str(parsed.get("job_id")) != job_id:
            continue
        draft = TailoredResumeDraft.model_validate(parsed["tailored_resume"])
        ats = ATSAnalysisResult.model_validate(parsed["ats_analysis"])
        baseline_raw = parsed.get("baseline_ats")
        baseline = ATSAnalysisResult.model_validate(baseline_raw) if baseline_raw else None
        out.append(
            TailoredResumeResponse(
                id=str(row["id"]),
                job_id=job_id,
                title=str(row["title"]),
                tailored_resume=draft,
                ats_analysis=ats,
                baseline_ats=baseline,
                created_at=row.get("created_at"),
                updated_at=row.get("updated_at"),
            )
        )
    return out


@router.get("/resumes/{resume_id}/ats", response_model=ATSAnalysisResult)
async def get_resume_ats(
    resume_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> ATSAnalysisResult:
    db = _client(user, settings)
    rows = await db.select("resumes", params={"id": f"eq.{resume_id}", "user_id": f"eq.{user.id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")
    job_id, draft, existing_ats = _extract_tailored_bundle(rows[0])

    if job_id:
        jobs = await db.select("jobs", params={"id": f"eq.{job_id}", "user_id": f"eq.{user.id}", "limit": "1"})
        analyses = await db.select("job_analyses", params={"job_id": f"eq.{job_id}", "user_id": f"eq.{user.id}", "limit": "1"})
        if jobs and analyses:
            job_analysis = _unpack_analysis(jobs[0], analyses[0])
            return ATSAnalyzer().analyze(job_analysis=job_analysis, tailored_resume=draft)

    if existing_ats is not None:
        return existing_ats
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ATS analysis not available for this resume.")


@router.put("/resumes/{resume_id}/tailored", response_model=TailoredResumeResponse)
async def update_tailored_resume(
    resume_id: str,
    payload: TailoredResumeUpdateRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> TailoredResumeResponse:
    db = _client(user, settings)
    rows = await db.select("resumes", params={"id": f"eq.{resume_id}", "user_id": f"eq.{user.id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tailored resume not found.")
    row = rows[0]
    job_id, _old_draft, old_ats = _extract_tailored_bundle(row)

    new_ats = old_ats
    jobs = await db.select("jobs", params={"id": f"eq.{job_id}", "user_id": f"eq.{user.id}", "limit": "1"})
    analyses = await db.select("job_analyses", params={"job_id": f"eq.{job_id}", "user_id": f"eq.{user.id}", "limit": "1"})
    if jobs and analyses:
        job_analysis = _unpack_analysis(jobs[0], analyses[0])
        new_ats = ATSAnalyzer().analyze(job_analysis=job_analysis, tailored_resume=payload.tailored_resume)
        await db.update(
            "job_analyses",
            {"ats_analysis": new_ats.model_dump()},
            filters={"id": f"eq.{analyses[0]['id']}", "user_id": f"eq.{user.id}"},
        )

    assert new_ats is not None
    existing_parsed = row.get("parsed_data") if isinstance(row.get("parsed_data"), dict) else {}
    existing_baseline_raw = existing_parsed.get("baseline_ats")
    existing_baseline = (
        ATSAnalysisResult.model_validate(existing_baseline_raw) if existing_baseline_raw else None
    )
    updated_title = (payload.title or "").strip() or str(row["title"])
    updated_parsed: dict[str, Any] = {
        "job_id": job_id,
        "tailored_resume": payload.tailored_resume.model_dump(),
        "ats_analysis": new_ats.model_dump(),
    }
    if existing_baseline is not None:
        updated_parsed["baseline_ats"] = existing_baseline.model_dump()

    updated_rows = await db.update(
        "resumes",
        {
            "title": updated_title,
            "parsed_data": updated_parsed,
        },
        filters={"id": f"eq.{resume_id}", "user_id": f"eq.{user.id}"},
    )
    saved = updated_rows[0]
    return TailoredResumeResponse(
        id=str(saved["id"]),
        job_id=job_id,
        title=str(saved["title"]),
        tailored_resume=payload.tailored_resume,
        ats_analysis=new_ats,
        baseline_ats=existing_baseline,
        created_at=saved.get("created_at"),
        updated_at=saved.get("updated_at"),
    )


@router.post("/tailor/{tailored_resume_id}/outreach", response_model=OutreachKitResponse)
async def generate_outreach_kit(
    tailored_resume_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> OutreachKitResponse:
    db = _client(user, settings)
    rows = await db.select(
        "resumes",
        params={"id": f"eq.{tailored_resume_id}", "user_id": f"eq.{user.id}", "limit": "1"},
    )
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tailored resume not found.")
    job_id, draft, _ats = _extract_tailored_bundle(rows[0])

    job_analysis = None
    role_title = str(rows[0].get("title") or draft.headline or "Target Role")
    company_name: str | None = None
    if job_id:
        jobs = await db.select("jobs", params={"id": f"eq.{job_id}", "user_id": f"eq.{user.id}", "limit": "1"})
        analyses = await db.select("job_analyses", params={"job_id": f"eq.{job_id}", "user_id": f"eq.{user.id}", "limit": "1"})
        if jobs:
            role_title = str(jobs[0].get("title") or role_title)
            company_name = jobs[0].get("company")
        if jobs and analyses:
            job_analysis = _unpack_analysis(jobs[0], analyses[0])

    master = await _load_master_profile(db, user)
    provider = get_ai_provider(settings)
    tailor = ResumeTailor(provider)
    try:
        return await tailor.generate_outreach(
            master_profile=master,
            tailored_resume=draft,
            job_analysis=job_analysis,
            role_title=role_title,
            company_name=company_name,
        )
    except AIProviderError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to generate outreach kit: {exc}",
        ) from exc


@router.post("/resumes/{resume_id}/export/pdf")
async def export_tailored_pdf(
    resume_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> Response:
    db = _client(user, settings)
    rows = await db.select("resumes", params={"id": f"eq.{resume_id}", "user_id": f"eq.{user.id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tailored resume not found.")
    _job_id, draft, _ats = _extract_tailored_bundle(rows[0])

    pdf_bytes = export_resume_pdf(draft)
    filename = f"{safe_export_basename(str(rows[0].get('title') or draft.full_name))}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.post("/resumes/{resume_id}/export/docx")
async def export_tailored_docx(
    resume_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> Response:
    db = _client(user, settings)
    rows = await db.select("resumes", params={"id": f"eq.{resume_id}", "user_id": f"eq.{user.id}", "limit": "1"})
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tailored resume not found.")
    _job_id, draft, _ats = _extract_tailored_bundle(rows[0])

    docx_bytes = export_resume_docx(draft)
    filename = f"{safe_export_basename(str(rows[0].get('title') or draft.full_name))}.docx"
    return Response(
        content=docx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
