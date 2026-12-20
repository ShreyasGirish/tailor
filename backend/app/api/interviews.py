from typing import Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status

from app.api.jobs import _unpack_analysis
from app.api.tailor import _load_master_profile
from app.core.auth import AuthenticatedUser, get_current_user
from app.core.config import Settings, get_settings
from app.schemas.interview import (
    AnswerEvaluation,
    CompanyCalibration,
    CreateInterviewSessionRequest,
    InterviewAnswerRecord,
    InterviewQuestion,
    InterviewRoundType,
    InterviewSessionResponse,
    InterviewVerdict,
    SubmitAnswerRequest,
    UpdateInterviewSessionRequest,
    VerdictTier,
)
from app.schemas.job import JobAnalysisResult
from app.services.ai import AIProviderError, InterviewCoach, get_ai_provider
from app.services.supabase_client import SupabaseClient

router = APIRouter(prefix="/api/v1/interviews", tags=["interviews"])


def _client(user: AuthenticatedUser, settings: Settings) -> SupabaseClient:
    return SupabaseClient(settings=settings, access_token=user.access_token)


def _unpack_session_bundle(
    row: dict[str, Any],
) -> tuple[CompanyCalibration, list[InterviewQuestion], InterviewVerdict | None, InterviewRoundType]:
    raw = row.get("questions")
    if isinstance(raw, dict):
        cal_raw = raw.get("calibration")
        items_raw = raw.get("items") or []
        verdict_raw = raw.get("verdict")
        round_raw = raw.get("round_type") or "full_mock"
    else:
        cal_raw = None
        items_raw = raw if isinstance(raw, list) else []
        verdict_raw = None
        round_raw = "full_mock"

    if round_raw not in ("full_mock", "resume", "hr_behavioral", "technical"):
        round_raw = "full_mock"

    if isinstance(cal_raw, dict):
        calibration = CompanyCalibration.model_validate(cal_raw)
    else:
        calibration = CompanyCalibration(
            company="Target Company",
            role=str(row.get("title") or "Target Role"),
            source_basis="role_benchmark",
            source_note="Calibrated from standard role benchmarks.",
        )

    questions = [InterviewQuestion.model_validate(item) for item in items_raw]
    verdict = InterviewVerdict.model_validate(verdict_raw) if isinstance(verdict_raw, dict) else None
    return calibration, questions, verdict, round_raw


def _format_answer_row(row: dict[str, Any]) -> InterviewAnswerRecord:
    fb_raw = row.get("feedback")
    feedback = AnswerEvaluation.model_validate(fb_raw) if isinstance(fb_raw, dict) else None
    return InterviewAnswerRecord(
        id=str(row["id"]),
        session_id=str(row["session_id"]),
        question_index=int(row["question_index"]),
        question_text=str(row["question_text"]),
        answer_text=str(row["answer_text"]),
        feedback=feedback,
        created_at=row.get("created_at"),
    )


def _format_session(row: dict[str, Any], answer_rows: list[dict[str, Any]]) -> InterviewSessionResponse:
    calibration, questions, verdict, round_type = _unpack_session_bundle(row)
    return InterviewSessionResponse(
        id=str(row["id"]),
        user_id=str(row["user_id"]),
        job_id=str(row["job_id"]) if row.get("job_id") else None,
        mode=row["mode"],
        round_type=round_type,
        difficulty=row["difficulty"],
        title=str(row["title"]),
        status=row["status"],
        calibration=calibration,
        questions=questions,
        answers=[_format_answer_row(a) for a in answer_rows],
        verdict=verdict,
        created_at=row.get("created_at"),
        updated_at=row.get("updated_at"),
    )


@router.post("/sessions", response_model=InterviewSessionResponse, status_code=status.HTTP_201_CREATED)
async def create_interview_session(
    payload: CreateInterviewSessionRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> InterviewSessionResponse:
    db = _client(user, settings)
    job_analysis: JobAnalysisResult | None = None
    company = (payload.company or "").strip()
    role = (payload.role or "").strip()

    if payload.job_id:
        jobs = await db.select("jobs", params={"id": f"eq.{payload.job_id}", "user_id": f"eq.{user.id}", "limit": "1"})
        analyses = await db.select(
            "job_analyses", params={"job_id": f"eq.{payload.job_id}", "user_id": f"eq.{user.id}", "limit": "1"}
        )
        if not jobs or not analyses:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Selected job not found.")
        job_analysis = _unpack_analysis(jobs[0], analyses[0])
        if not role:
            role = job_analysis.job_title
        if not company:
            company = job_analysis.company_name or ""

    if not role:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Select an analyzed job or enter a target role.",
        )
    company_label = company or "General Role Benchmark"

    master = await _load_master_profile(db, user)
    provider = get_ai_provider(settings)
    coach = InterviewCoach(provider)

    try:
        bundle = await coach.prepare_session(
            company=company_label,
            role=role,
            career_level=payload.career_level,
            past_experience_text=payload.past_experience_text,
            difficulty=payload.difficulty,
            count=payload.question_count,
            master_profile=master,
            job_analysis=job_analysis,
            round_type=payload.round_type,
        )
        calibration = bundle.calibration
        questions = bundle.questions
    except AIProviderError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to prepare interview session: {exc}",
        ) from exc

    round_label = {
        "full_mock": "Full Mock",
        "resume": "Resume Prep",
        "hr_behavioral": "HR / Behavioral",
        "technical": "Technical / Domain",
    }[payload.round_type]
    title = f"{role} — {company_label} ({round_label})"

    inserted = await db.insert(
        "interview_sessions",
        {
            "user_id": user.id,
            "job_id": payload.job_id,
            "mode": payload.mode,
            "difficulty": payload.difficulty,
            "title": title,
            "questions": {
                "round_type": payload.round_type,
                "calibration": calibration.model_dump(),
                "items": [q.model_dump() for q in questions],
            },
            "status": "active",
        },
    )
    return _format_session(inserted[0], [])


@router.get("/sessions", response_model=list[InterviewSessionResponse])
async def list_interview_sessions(
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> list[InterviewSessionResponse]:
    db = _client(user, settings)
    sessions = await db.select(
        "interview_sessions",
        params={"user_id": f"eq.{user.id}", "order": "created_at.desc", "limit": "20"},
    )
    if not sessions:
        return []
    answers = await db.select(
        "interview_answers",
        params={"user_id": f"eq.{user.id}", "order": "created_at.asc"},
    )
    by_session: dict[str, list[dict[str, Any]]] = {}
    for ans in answers:
        sid = str(ans.get("session_id"))
        by_session.setdefault(sid, []).append(ans)
    return [_format_session(row, by_session.get(str(row["id"]), [])) for row in sessions]


@router.get("/sessions/{session_id}", response_model=InterviewSessionResponse)
async def get_interview_session(
    session_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> InterviewSessionResponse:
    db = _client(user, settings)
    rows = await db.select(
        "interview_sessions",
        params={"id": f"eq.{session_id}", "user_id": f"eq.{user.id}", "limit": "1"},
    )
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview session not found.")
    answers = await db.select(
        "interview_answers",
        params={"session_id": f"eq.{session_id}", "user_id": f"eq.{user.id}", "order": "created_at.asc"},
    )
    return _format_session(rows[0], answers)


@router.post("/sessions/{session_id}/answer", response_model=InterviewAnswerRecord, status_code=status.HTTP_201_CREATED)
async def submit_interview_answer(
    session_id: str,
    payload: SubmitAnswerRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> InterviewAnswerRecord:
    db = _client(user, settings)
    rows = await db.select(
        "interview_sessions",
        params={"id": f"eq.{session_id}", "user_id": f"eq.{user.id}", "limit": "1"},
    )
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview session not found.")

    calibration, questions, _verdict, _round_type = _unpack_session_bundle(rows[0])
    rubric_hint = None
    for q in questions:
        if q.index == payload.question_index:
            rubric_hint = q.what_is_evaluated
            break

    master = await _load_master_profile(db, user)
    provider = get_ai_provider(settings)
    coach = InterviewCoach(provider)

    try:
        feedback = await coach.evaluate_answer(
            question_text=payload.question_text,
            answer_text=payload.answer_text,
            role=calibration.role,
            company=calibration.company,
            master_profile=master,
            rubric_hint=rubric_hint,
        )
    except AIProviderError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to evaluate answer: {exc}",
        ) from exc

    inserted = await db.insert(
        "interview_answers",
        {
            "user_id": user.id,
            "session_id": session_id,
            "question_index": payload.question_index,
            "question_text": payload.question_text,
            "answer_text": payload.answer_text,
            "feedback": feedback.model_dump(),
        },
    )
    return _format_answer_row(inserted[0])


@router.patch("/sessions/{session_id}", response_model=InterviewSessionResponse)
async def update_interview_session_status(
    session_id: str,
    payload: UpdateInterviewSessionRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> InterviewSessionResponse:
    db = _client(user, settings)
    updated = await db.update(
        "interview_sessions",
        {"status": payload.status},
        filters={"id": f"eq.{session_id}", "user_id": f"eq.{user.id}"},
    )
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview session not found.")
    answers = await db.select(
        "interview_answers",
        params={"session_id": f"eq.{session_id}", "user_id": f"eq.{user.id}", "order": "created_at.asc"},
    )
    return _format_session(updated[0], answers)


def _compute_verdict(
    *,
    questions: list[InterviewQuestion],
    answers: list[InterviewAnswerRecord],
) -> InterviewVerdict:
    scored = [a.feedback for a in answers if a.feedback is not None]
    if not scored:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Submit at least one answer before finishing the interview.",
        )

    n = len(scored)
    clarity_avg = round(sum(f.clarity_score for f in scored) / n)
    depth_avg = round(sum(f.technical_depth_score for f in scored) / n)
    structure_avg = round(sum(f.structure_score for f in scored) / n)
    align_avg = round(sum(f.profile_alignment_score for f in scored) / n)
    readiness = round((clarity_avg + depth_avg + structure_avg + align_avg) / 4)

    verdict: VerdictTier
    if readiness >= 82:
        verdict = "Strong Hire"
        summary = "Your answers were clear, well-structured, and strongly backed by your Master Profile."
    elif readiness >= 68:
        verdict = "Lean Hire"
        summary = "Solid performance across most areas; tightening specific technical depth will raise your confidence."
    elif readiness >= 50:
        verdict = "Borderline / Needs Practice"
        summary = "Foundational concepts are present, but answers need clearer structure and concrete project examples."
    else:
        verdict = "Not Ready Yet"
        summary = "Answers were too brief or lacked concrete evidence from your profile. Practice expanding with STAR and implementation details."

    seen_s: set[str] = set()
    top_strengths: list[str] = []
    seen_g: set[str] = set()
    key_gaps: list[str] = []

    for fb in scored:
        for s in fb.strengths:
            norm = s.strip()
            if norm and norm.lower() not in seen_s:
                seen_s.add(norm.lower())
                top_strengths.append(norm)
        for imp in fb.improvements:
            norm = imp.strip()
            if norm and norm.lower() not in seen_g:
                seen_g.add(norm.lower())
                key_gaps.append(norm)

    return InterviewVerdict(
        verdict=verdict,
        readiness_score=readiness,
        answered_count=len(answers),
        total_questions=len(questions),
        clarity_avg=clarity_avg,
        technical_depth_avg=depth_avg,
        structure_avg=structure_avg,
        profile_alignment_avg=align_avg,
        top_strengths=top_strengths[:4],
        key_gaps=key_gaps[:4],
        summary=summary,
    )


@router.post("/transcribe")
async def transcribe_interview_audio(
    file: UploadFile = File(...),
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> dict[str, str]:
    """Fallback audio transcription for browsers that block Web Speech API (e.g. Brave)."""
    _ = user  # Auth enforced by dependency
    audio_bytes = await file.read()
    if not audio_bytes or len(audio_bytes) < 1000:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No speech detected. Check your microphone input and try again.",
        )
    if len(audio_bytes) > 15 * 1024 * 1024:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Audio clip exceeds 15 MB limit.")

    provider = get_ai_provider(settings)
    try:
        transcript = await provider.transcribe_audio(
            audio_bytes=audio_bytes,
            mime_type=file.content_type or "audio/webm",
        )
    except AIProviderError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Audio transcription failed: {exc}",
        ) from exc

    clean_transcript = transcript.strip()
    if not clean_transcript or "[NO_SPEECH]" in clean_transcript.upper():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No speech detected. Check your microphone input and try again.",
        )
    return {"transcript": clean_transcript}


@router.post("/sessions/{session_id}/finish", response_model=InterviewSessionResponse)
async def finish_interview_session(
    session_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    settings: Settings = Depends(get_settings),
) -> InterviewSessionResponse:
    db = _client(user, settings)
    rows = await db.select(
        "interview_sessions",
        params={"id": f"eq.{session_id}", "user_id": f"eq.{user.id}", "limit": "1"},
    )
    if not rows:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Interview session not found.")

    answer_rows = await db.select(
        "interview_answers",
        params={"session_id": f"eq.{session_id}", "user_id": f"eq.{user.id}", "order": "created_at.asc"},
    )
    if not answer_rows:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Submit at least one answer before finishing the interview.",
        )

    calibration, questions, _old_verdict, round_type = _unpack_session_bundle(rows[0])
    formatted_answers = [_format_answer_row(a) for a in answer_rows]
    verdict = _compute_verdict(questions=questions, answers=formatted_answers)

    # Generate concise 4-5 line executive gist summary via InterviewCoach (with clean fallback)
    try:
        provider = get_ai_provider(settings)
        coach = InterviewCoach(provider)
        qa_pairs = [
            (
                a.question_text,
                a.answer_text,
                a.feedback.summary_feedback if a.feedback else "",
            )
            for a in formatted_answers
        ]
        gist = await coach.summarize_verdict(
            role=calibration.role,
            company=calibration.company,
            readiness_score=verdict.readiness_score,
            verdict=verdict.verdict,
            qa_pairs=qa_pairs,
        )
        if gist:
            verdict = verdict.model_copy(update={"summary": gist})
    except Exception:
        pass

    updated = await db.update(
        "interview_sessions",
        {
            "status": "completed",
            "questions": {
                "round_type": round_type,
                "calibration": calibration.model_dump(),
                "items": [q.model_dump() for q in questions],
                "verdict": verdict.model_dump(),
            },
        },
        filters={"id": f"eq.{session_id}", "user_id": f"eq.{user.id}"},
    )
    return _format_session(updated[0], answer_rows)
