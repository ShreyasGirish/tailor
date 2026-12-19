from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status

from app.core.auth import AuthenticatedUser, get_current_user
from app.core.config import Settings, get_settings
from app.schemas.job import (
    JobAnalysisResult,
    JobAnalyzeRequest,
    JobWithAnalysisResponse,
)
from app.services.ai import AIProviderError, JobAnalyzer, get_ai_provider
from app.services.resume_extractor import ResumeExtractionError, extract_resume_text
from app.services.supabase_client import SupabaseClient

router = APIRouter(prefix="/api/v1/jobs", tags=["jobs"])


def _client(user: AuthenticatedUser, settings: Settings) -> SupabaseClient:
    return SupabaseClient(settings=settings, access_token=user.access_token)


def _pack_requirements(analysis: JobAnalysisResult) -> list[str]:
    packed: list[str] = []
    for item in analysis.education_requirements:
        packed.append(f"Education: {item}")
    for item in analysis.experience_requirements:
        packed.append(f"Experience: {item}")
    return packed


def _unpack_analysis(job_row: dict[str, Any], analysis_row: dict[str, Any]) -> JobAnalysisResult:
    reqs: list[str] = list(analysis_row.get("requirements") or [])
    edu = [r[len("Education:") :].strip() for r in reqs if r.startswith("Education:")]
    exp = [r[len("Experience:") :].strip() for r in reqs if r.startswith("Experience:")]
    other_reqs = [
        r for r in reqs if not r.startswith("Education:") and not r.startswith("Experience:")
    ]
    return JobAnalysisResult(
        job_title=str(job_row.get("title") or "Untitled Role"),
        company_name=job_row.get("company"),
        seniority_level=analysis_row.get("seniority"),
        responsibilities=list(analysis_row.get("responsibilities") or []),
        mandatory_skills=list(analysis_row.get("mandatory_skills") or []),
        preferred_skills=list(analysis_row.get("preferred_skills") or []),
        education_requirements=edu,
        experience_requirements=[*exp, *other_reqs],
        important_keywords=list(analysis_row.get("keywords") or []),
        likely_interview_topics=list(analysis_row.get("interview_topics") or []),
    )


async def _analyze_and_persist(
    *,
    raw_description: str,
    title_override: str | None,
    company_override: str | None,
    location: str | None,
    source_url: str | None,
    user: AuthenticatedUser,
    settings: Settings,
) -> JobWithAnalysisResponse:
    provider = get_ai_provider(settings)
    analyzer = JobAnalyzer(provider)
    try:
        analysis = await analyzer.analyze(raw_description)
    except AIProviderError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to analyze job description: {exc}",
        ) from exc

    job_title = (title_override or "").strip() or analysis.job_title.strip() or "Untitled Role"
    company = (company_override or "").strip() or analysis.company_name
    analysis = analysis.model_copy(update={"job_title": job_title, "company_name": company})

    db = _client(user, settings)
    job_rows = await db.insert(
        "jobs",
        {
            "user_id": user.id,
            "company": company,
            "title": job_title,
            "location": location,
            "source_url": source_url,
            "raw_description": raw_description,
        },
    )
    job_row = job_rows[0]

    analysis_rows = await db.insert(
        "job_analyses",
        {
            "user_id": user.id,
            "job_id": job_row["id"],
            "seniority": analysis.seniority_level,
            "responsibilities": analysis.responsibilities,
            "mandatory_skills": analysis.mandatory_skills,
            "preferred_skills": analysis.preferred_skills,
            "requirements": _pack_requirements(analysis),
            "keywords": analysis.important_keywords,
            "interview_topics": analysis.likely_interview_topics,
        },
    )
    analysis_row = analysis_rows[0]

    return JobWithAnalysisResponse(
        id=str(job_row["id"]),
        user_id=str(job_row["user_id"]),
        company=job_row.get("company"),
        title=str(job_row["title"]),
        location=job_row.get("location"),
        source_url=job_row.get("source_url"),
        raw_description=str(job_row["raw_description"]),
        analysis=analysis,
        analysis_id=str(analysis_row["id"]),
        created_at=job_row.get("created_at"),
    )


@router.post("/analyze", response_model=JobWithAnalysisResponse, status_code=status.HTTP_201_CREATED)
async def analyze_job_text(
    payload: JobAnalyzeRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> JobWithAnalysisResponse:
    return await _analyze_and_persist(
        raw_description=payload.raw_description,
        title_override=payload.title_override,
        company_override=payload.company_override,
        location=payload.location,
        source_url=payload.source_url,
        user=user,
        settings=settings,
    )


@router.post("/analyze-file", response_model=JobWithAnalysisResponse, status_code=status.HTTP_201_CREATED)
async def analyze_job_file(
    file: UploadFile = File(...),
    title_override: str | None = Form(default=None),
    company_override: str | None = Form(default=None),
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> JobWithAnalysisResponse:
    raw_bytes = await file.read()
    try:
        extracted = extract_resume_text(
            filename=file.filename or "job-description.pdf",
            content_type=file.content_type,
            data=raw_bytes,
        )
    except ResumeExtractionError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return await _analyze_and_persist(
        raw_description=extracted.text,
        title_override=title_override,
        company_override=company_override,
        location=None,
        source_url=None,
        user=user,
        settings=settings,
    )


@router.get("", response_model=list[JobWithAnalysisResponse])
async def list_jobs(
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> list[JobWithAnalysisResponse]:
    db = _client(user, settings)
    job_rows = await db.select(
        "jobs",
        params={"user_id": f"eq.{user.id}", "order": "created_at.desc", "limit": "20"},
    )
    if not job_rows:
        return []

    analysis_rows = await db.select(
        "job_analyses",
        params={"user_id": f"eq.{user.id}", "order": "created_at.desc"},
    )
    by_job_id: dict[str, dict[str, Any]] = {}
    for row in analysis_rows:
        jid = str(row.get("job_id"))
        by_job_id.setdefault(jid, row)

    results: list[JobWithAnalysisResponse] = []
    for job_row in job_rows:
        jid = str(job_row["id"])
        arow = by_job_id.get(jid)
        if not arow:
            continue
        results.append(
            JobWithAnalysisResponse(
                id=jid,
                user_id=str(job_row["user_id"]),
                company=job_row.get("company"),
                title=str(job_row["title"]),
                location=job_row.get("location"),
                source_url=job_row.get("source_url"),
                raw_description=str(job_row["raw_description"]),
                analysis=_unpack_analysis(job_row, arow),
                analysis_id=str(arow["id"]),
                created_at=job_row.get("created_at"),
            )
        )
    return results


@router.get("/{job_id}", response_model=JobWithAnalysisResponse)
async def get_job(
    job_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> JobWithAnalysisResponse:
    db = _client(user, settings)
    jobs = await db.select(
        "jobs",
        params={"id": f"eq.{job_id}", "user_id": f"eq.{user.id}", "limit": "1"},
    )
    if not jobs:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")
    analyses = await db.select(
        "job_analyses",
        params={"job_id": f"eq.{job_id}", "user_id": f"eq.{user.id}", "limit": "1"},
    )
    if not analyses:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job analysis not found.")

    job_row = jobs[0]
    arow = analyses[0]
    return JobWithAnalysisResponse(
        id=str(job_row["id"]),
        user_id=str(job_row["user_id"]),
        company=job_row.get("company"),
        title=str(job_row["title"]),
        location=job_row.get("location"),
        source_url=job_row.get("source_url"),
        raw_description=str(job_row["raw_description"]),
        analysis=_unpack_analysis(job_row, arow),
        analysis_id=str(arow["id"]),
        created_at=job_row.get("created_at"),
    )
