import json
import re

from app.schemas.job import (
    JobAnalysisResult,
    MissingGap,
    OutreachKitResponse,
    TailoredResumeDraft,
)
from app.schemas.profile import MasterProfileResponse
from app.services.ai.base import AIProvider

RESUME_TAILOR_SYSTEM_INSTRUCTION = """You are TAILOR's zero-fabrication Resume Tailoring Engine.

NON-NEGOTIABLE ZERO-FABRICATION RULES:
1. The candidate's verified Master Career Profile is the ONLY source of truth.
2. NEVER invent, infer, embellish, or fabricate employers, job titles, institutions, degrees, dates, metrics, percentages, certifications, projects, or skills.
3. Copy EVERY `source_id` EXACTLY from the corresponding Master Profile entry's `id`.
4. Copy `original_text` EXACTLY verbatim from the source entry's bullet text (or description if no bullet list existed).
5. ACTIVELY REWRITE `tailored_text` for every bullet so it is measurably sharper, starts with a strong action verb, reorders clauses to lead with impact, and aligns phrasing with the JD's terminology (e.g., backend APIs, RESTful services, database queries, indexing, testing, debugging) when already true of `original_text`. Do NOT simply copy `original_text` verbatim into `tailored_text` — always refine the wording while never adding unverified numbers, tools, or responsibilities.
6. The `skills` list may ONLY contain skills present in the Master Profile's `skills` or `projects[].technologies` / `experience[].skills_used`, ordered by relevance to the JD.
7. Every mandatory or preferred JD requirement NOT backed by the Master Profile MUST appear in `missing_gaps` with `requirement`, `category`, `reason`, and `suggestion_for_user` (never added to the resume).
8. Write a concise, factual `summary` (2-3 sentences max) tailored to the target role and grounded strictly in the Master Profile. If the candidate is a fresher with zero work experience, lead with verified education, projects, and skills cleanly without fabricating experience.
"""


def _normalize_term(value: str) -> str:
    return " ".join(value.strip().lower().split())


def _normalize_bullet_key(value: str) -> str:
    return re.sub(r"[^a-z0-9\s]", "", value.lower()).strip()


def enforce_zero_fabrication(
    draft: TailoredResumeDraft,
    master: MasterProfileResponse,
) -> TailoredResumeDraft:
    """Deterministic post-validation guardrail ensuring zero invented employers, skills, or IDs.

    Even if an upstream LLM slips, any employer, institution, project, certification,
    achievement, or skill absent from the verified Master Profile is stripped and
    never silently included in the tailored resume.
    """
    valid_exp_by_id = {row.id: row for row in master.experience}
    valid_proj_by_id = {row.id: row for row in master.projects}
    valid_edu_by_id = {row.id: row for row in master.education}
    valid_cert_by_id = {row.id: row for row in master.certifications}
    valid_ach_by_id = {row.id: row for row in master.achievements}

    allowed_skills: dict[str, str] = {}
    for s in master.skills:
        allowed_skills[_normalize_term(s.name)] = s.name
    for p in master.projects:
        for tech in p.technologies:
            allowed_skills.setdefault(_normalize_term(tech), tech)
    for e in master.experience:
        for tech in e.skills_used:
            allowed_skills.setdefault(_normalize_term(tech), tech)

    clean_exp = []
    for item in draft.experience:
        src = valid_exp_by_id.get(item.source_id)
        if src is None:
            continue
        clean_bullets = []
        allowed_originals = {_normalize_term(b): b for b in src.bullets}
        allowed_relaxed = {_normalize_bullet_key(b): b for b in src.bullets}
        for idx, bullet in enumerate(item.bullets):
            orig_key = _normalize_term(bullet.original_text)
            matched_orig = allowed_originals.get(orig_key) or allowed_relaxed.get(
                _normalize_bullet_key(bullet.original_text)
            )
            if matched_orig is None and src.bullets:
                if idx < len(src.bullets):
                    matched_orig = src.bullets[idx]
                else:
                    continue
            clean_bullets.append(
                bullet.model_copy(
                    update={
                        "source_id": src.id,
                        "original_text": matched_orig or bullet.original_text,
                    }
                )
            )
        clean_exp.append(
            item.model_copy(
                update={
                    "source_id": src.id,
                    "company": src.company,
                    "title": src.title,
                    "location": src.location,
                    "start_date": src.start_date,
                    "end_date": src.end_date,
                    "is_current": src.is_current,
                    "bullets": clean_bullets,
                }
            )
        )

    clean_proj = []
    for item in draft.projects:
        src = valid_proj_by_id.get(item.source_id)
        if src is None:
            continue
        valid_techs = [
            allowed_skills[_normalize_term(t)]
            for t in item.technologies
            if _normalize_term(t) in allowed_skills
        ] or list(src.technologies)
        clean_bullets = []
        source_bullets = list(src.bullets) if src.bullets else ([src.description] if src.description else [])
        allowed_originals = {_normalize_term(b): b for b in source_bullets}
        allowed_relaxed = {_normalize_bullet_key(b): b for b in source_bullets}
        for idx, bullet in enumerate(item.bullets):
            matched_orig = allowed_originals.get(_normalize_term(bullet.original_text)) or allowed_relaxed.get(
                _normalize_bullet_key(bullet.original_text)
            )
            if matched_orig is None and source_bullets:
                if idx < len(source_bullets):
                    matched_orig = source_bullets[idx]
                else:
                    continue
            clean_bullets.append(
                bullet.model_copy(
                    update={
                        "source_id": src.id,
                        "original_text": matched_orig or bullet.original_text,
                    }
                )
            )
        clean_proj.append(
            item.model_copy(
                update={
                    "source_id": src.id,
                    "name": src.name,
                    "role": src.role,
                    "url": src.url,
                    "technologies": valid_techs,
                    "bullets": clean_bullets,
                }
            )
        )

    clean_edu = []
    for item in draft.education:
        src = valid_edu_by_id.get(item.source_id)
        if src is None:
            continue
        clean_edu.append(
            item.model_copy(
                update={
                    "source_id": src.id,
                    "institution": src.institution,
                    "degree": src.degree,
                    "field_of_study": src.field_of_study,
                    "start_date": src.start_date,
                    "end_date": src.end_date,
                    "grade": src.grade,
                }
            )
        )

    clean_certs = []
    for item in draft.certifications:
        src = valid_cert_by_id.get(item.source_id)
        if src is None:
            continue
        clean_certs.append(
            item.model_copy(
                update={
                    "source_id": src.id,
                    "name": src.name,
                    "issuer": src.issuer,
                    "issue_date": src.issue_date,
                }
            )
        )

    clean_ach = []
    for item in draft.achievements:
        src = valid_ach_by_id.get(item.source_id)
        if src is None:
            continue
        clean_ach.append(
            item.model_copy(
                update={
                    "source_id": src.id,
                    "title": src.title,
                    "date": src.date,
                    "description": src.description,
                }
            )
        )

    # Filter skills strictly against verified profile skills/technologies (preserving order)
    seen_skills: set[str] = set()
    clean_skills: list[str] = []
    for raw_skill in draft.skills:
        norm = _normalize_term(raw_skill)
        if norm in allowed_skills and norm not in seen_skills:
            seen_skills.add(norm)
            clean_skills.append(allowed_skills[norm])

    # Track any dropped unverified skill as a missing gap note if not already listed
    existing_gap_terms = {_normalize_term(g.requirement) for g in draft.missing_gaps}
    extra_gaps: list[MissingGap] = []
    for raw_skill in draft.skills:
        norm = _normalize_term(raw_skill)
        if norm and norm not in allowed_skills and norm not in existing_gap_terms:
            existing_gap_terms.add(norm)
            extra_gaps.append(
                MissingGap(
                    requirement=raw_skill,
                    category="mandatory_skill",
                    reason="Removed automatically because it is not listed in your verified Master Profile.",
                    suggestion_for_user=f"Add {raw_skill} to your Master Profile if you genuinely have experience with it.",
                )
            )

    profile = master.profile
    return draft.model_copy(
        update={
            "full_name": profile.full_name or draft.full_name,
            "email": profile.email,
            "phone": profile.phone,
            "location": profile.location,
            "linkedin_url": profile.linkedin_url,
            "github_url": profile.github_url,
            "portfolio_url": profile.portfolio_url,
            "skills": clean_skills,
            "experience": clean_exp,
            "projects": clean_proj,
            "education": clean_edu,
            "certifications": clean_certs,
            "achievements": clean_ach,
            "missing_gaps": [*draft.missing_gaps, *extra_gaps],
        }
    )


class ResumeTailor:
    """Generates zero-fabrication, source-cited tailored resumes against a JD."""

    def __init__(self, provider: AIProvider) -> None:
        self._provider = provider

    async def tailor(
        self,
        *,
        master_profile: MasterProfileResponse,
        job_analysis: JobAnalysisResult,
    ) -> TailoredResumeDraft:
        prompt = (
            "Tailor the candidate's verified Master Career Profile for the analyzed job description below. "
            "Actively rewrite each `tailored_text` bullet to lead with strong action verbs and mirror "
            "relevant JD terminology (such as backend APIs, RESTful services, database queries, testing, "
            "or debugging) whenever already true of `original_text` — do NOT return `tailored_text` "
            "identical to `original_text`. Keep `source_id` and `original_text` exact, never invent "
            "employers/metrics/skills, and list every unverified JD requirement in `missing_gaps`.\n\n"
            "--- ANALYZED JOB DESCRIPTION (JSON) ---\n"
            f"{job_analysis.model_dump_json(indent=2)}\n\n"
            "--- VERIFIED MASTER CAREER PROFILE (JSON) ---\n"
            f"{json.dumps(master_profile.model_dump(mode='json'), indent=2)}"
        )

        raw_draft = await self._provider.generate_structured(
            prompt=prompt,
            response_schema=TailoredResumeDraft,
            system_instruction=RESUME_TAILOR_SYSTEM_INSTRUCTION,
            store=False,
        )
        return enforce_zero_fabrication(raw_draft, master_profile)

    async def generate_outreach(
        self,
        *,
        master_profile: MasterProfileResponse,
        tailored_resume: TailoredResumeDraft,
        job_analysis: JobAnalysisResult | None,
        role_title: str,
        company_name: str | None,
    ) -> OutreachKitResponse:
        system_instruction = (
            "You write concise, high-signal job outreach messages for TAILOR.\n"
            "STRICT ZERO-FABRICATION RULES:\n"
            "1. Reference ONLY skills, projects, or experience present in the candidate's verified Master Profile and tailored resume.\n"
            "2. NEVER invent metrics, employers, years of experience, or tools.\n"
            "3. `linkedin_dm` MUST be strictly under 300 characters (aim for 220-280 chars), mentioning 1-2 real matched skills/projects and a polite ask.\n"
            "4. `cold_email_subject` must be clear and professional.\n"
            "5. `cold_email_body` must be exactly 3 short paragraphs: (1) role & concise fit hook, (2) 1-2 verified project/skill highlights, (3) polite call to action.\n"
        )
        jd_context = (
            job_analysis.model_dump_json(indent=2)
            if job_analysis is not None
            else f"Role: {role_title}, Company: {company_name or 'Hiring Team'}"
        )
        prompt = (
            f"Target Role: {role_title}\n"
            f"Target Company: {company_name or 'Hiring Team'}\n\n"
            "--- JOB ANALYSIS ---\n"
            f"{jd_context}\n\n"
            "--- TAILORED RESUME SUMMARY & SKILLS ---\n"
            f"Name: {tailored_resume.full_name or master_profile.profile.full_name}\n"
            f"Headline: {tailored_resume.headline}\n"
            f"Skills: {', '.join(tailored_resume.skills[:12])}\n"
            f"Experience: {json.dumps([e.model_dump() for e in tailored_resume.experience[:2]])}\n"
            f"Projects: {json.dumps([p.model_dump() for p in tailored_resume.projects[:2]])}\n"
        )
        out = await self._provider.generate_structured(
            prompt=prompt,
            response_schema=OutreachKitResponse,
            system_instruction=system_instruction,
            store=False,
        )
        dm = out.linkedin_dm.strip()
        if len(dm) >= 300:
            dm = dm[:296].rstrip() + "..."
        return out.model_copy(update={"linkedin_dm": dm})
