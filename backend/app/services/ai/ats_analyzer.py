import re

from app.schemas.job import (
    ATSAnalysisResult,
    ATSDimensionScore,
    JobAnalysisResult,
    TailoredAchievement,
    TailoredBullet,
    TailoredCertification,
    TailoredEducation,
    TailoredExperience,
    TailoredProject,
    TailoredResumeDraft,
)
from app.schemas.profile import MasterProfileResponse


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text.lower()).strip()


def _stem_word(word: str) -> str:
    """Lightweight, safe English inflection stemming for ATS term matching."""
    if len(word) <= 3 or not word.isalpha():
        return word
    if word.endswith("ies") and len(word) > 4:
        return word[:-3] + "y"
    if word.endswith("ing") and len(word) > 5:
        return word[:-3]
    if word.endswith("ed") and len(word) > 4:
        return word[:-2]
    if word.endswith("es") and len(word) > 4:
        return word[:-2]
    if word.endswith("s") and not word.endswith("ss"):
        return word[:-1]
    return word


def _stemmed_tokens(text: str) -> list[str]:
    return [_stem_word(tok) for tok in re.findall(r"[a-z0-9]+", text.lower())]


def _contains_term(haystack: str, term: str) -> bool:
    needle = _normalize(term)
    if not needle:
        return False
    # Exact boundary check first (handles C++, C#, Node.js, Go, R, Java vs JavaScript)
    pattern = r"(?<![A-Za-z0-9])" + re.escape(needle) + r"(?![A-Za-z0-9])"
    if re.search(pattern, haystack) is not None:
        return True

    # For symbolic/very short tokens (e.g. C++, C#, Go, R), require exact boundary match only
    if len(needle) <= 2 or any(ch in needle for ch in "+#."):
        return False

    # Stemmed contiguous phrase check (e.g. "REST API" <-> "RESTful APIs", "database query" <-> "database queries")
    needle_stems = _stemmed_tokens(needle)
    if not needle_stems:
        return False
    hay_stems = _stemmed_tokens(haystack)
    n = len(needle_stems)
    for i in range(0, len(hay_stems) - n + 1):
        if hay_stems[i : i + n] == needle_stems:
            return True
    return False


def baseline_draft_from_master(master: MasterProfileResponse) -> TailoredResumeDraft:
    """Build an untailored baseline resume draft directly from the Master Profile."""
    p = master.profile
    skills: list[str] = [s.name for s in master.skills]
    seen_skills = {s.lower() for s in skills}
    for proj in master.projects:
        for tech in proj.technologies:
            if tech.lower() not in seen_skills:
                seen_skills.add(tech.lower())
                skills.append(tech)

    return TailoredResumeDraft(
        full_name=p.full_name or "",
        headline=p.headline or "",
        email=p.email,
        phone=p.phone,
        location=p.location,
        linkedin_url=p.linkedin_url,
        github_url=p.github_url,
        portfolio_url=p.portfolio_url,
        summary=p.summary or "",
        skills=skills,
        experience=[
            TailoredExperience(
                source_id=exp.id,
                company=exp.company,
                title=exp.title,
                location=exp.location,
                start_date=exp.start_date,
                end_date=exp.end_date,
                is_current=exp.is_current,
                bullets=[
                    TailoredBullet(source_id=exp.id, original_text=b, tailored_text=b)
                    for b in exp.bullets
                ],
            )
            for exp in master.experience
        ],
        projects=[
            TailoredProject(
                source_id=proj.id,
                name=proj.name,
                role=proj.role,
                url=proj.url,
                technologies=list(proj.technologies),
                bullets=[
                    TailoredBullet(source_id=proj.id, original_text=b, tailored_text=b)
                    for b in (proj.bullets or ([proj.description] if proj.description else []))
                ],
            )
            for proj in master.projects
        ],
        education=[
            TailoredEducation(
                source_id=edu.id,
                institution=edu.institution,
                degree=edu.degree,
                field_of_study=edu.field_of_study,
                start_date=edu.start_date,
                end_date=edu.end_date,
                grade=edu.grade,
            )
            for edu in master.education
        ],
        certifications=[
            TailoredCertification(
                source_id=cert.id,
                name=cert.name,
                issuer=cert.issuer,
                issue_date=cert.issue_date,
            )
            for cert in master.certifications
        ],
        achievements=[
            TailoredAchievement(
                source_id=ach.id,
                title=ach.title,
                date=ach.date,
                description=ach.description,
            )
            for ach in master.achievements
        ],
    )


def _flatten_resume_text(draft: TailoredResumeDraft) -> str:
    parts: list[str] = [
        draft.full_name,
        draft.headline,
        draft.summary,
        " ".join(draft.skills),
    ]
    for exp in draft.experience:
        parts.extend([exp.company, exp.title])
        parts.extend(b.tailored_text for b in exp.bullets)
    for proj in draft.projects:
        parts.extend([proj.name, proj.role or "", " ".join(proj.technologies)])
        parts.extend(b.tailored_text for b in proj.bullets)
    for edu in draft.education:
        parts.extend([edu.institution, edu.degree, edu.field_of_study or ""])
    for cert in draft.certifications:
        parts.extend([cert.name, cert.issuer or ""])
    for ach in draft.achievements:
        parts.extend([ach.title, ach.description or ""])
    return _normalize(" ".join(p for p in parts if p))


class ATSAnalyzer:
    """Deterministic, fully cited ATS compatibility analyzer (FR-06).

    Every score is computed strictly from observable matched vs. missing terms
    between the analyzed job description and the tailored resume text.
    """

    def analyze(
        self,
        *,
        job_analysis: JobAnalysisResult,
        tailored_resume: TailoredResumeDraft,
    ) -> ATSAnalysisResult:
        corpus = _flatten_resume_text(tailored_resume)

        # 1. Keyword Coverage (weight 35)
        keywords = list(dict.fromkeys(k.strip() for k in job_analysis.important_keywords if k.strip()))
        if keywords:
            matched_kw = [k for k in keywords if _contains_term(corpus, k)]
            missing_kw = [k for k in keywords if not _contains_term(corpus, k)]
            kw_score = round((len(matched_kw) / len(keywords)) * 100)
            kw_explanation = f"Matched {len(matched_kw)} of {len(keywords)} extracted job keywords in the tailored resume."
        else:
            matched_kw, missing_kw = [], []
            kw_score = 100
            kw_explanation = "No distinct keywords were extracted from the job description."

        keyword_dim = ATSDimensionScore(
            name="Keyword coverage",
            score=kw_score,
            weight=35,
            explanation=kw_explanation,
            matched_evidence=matched_kw,
            missing_evidence=missing_kw,
        )

        # 2. Required Skill Match (weight 40)
        mandatory = list(dict.fromkeys(s.strip() for s in job_analysis.mandatory_skills if s.strip()))
        if mandatory:
            matched_skills = [s for s in mandatory if _contains_term(corpus, s)]
            missing_skills = [s for s in mandatory if not _contains_term(corpus, s)]
            skill_score = round((len(matched_skills) / len(mandatory)) * 100)
            skill_explanation = f"Matched {len(matched_skills)} of {len(mandatory)} mandatory skills required by the role."
        else:
            matched_skills, missing_skills = [], []
            skill_score = 100
            skill_explanation = "No mandatory skills were listed explicitly in the job description."

        skill_dim = ATSDimensionScore(
            name="Required skill match",
            score=skill_score,
            weight=40,
            explanation=skill_explanation,
            matched_evidence=matched_skills,
            missing_evidence=missing_skills,
        )

        # 3. Section Completeness (weight 15)
        checks: list[tuple[str, bool]] = [
            ("Full name", bool(tailored_resume.full_name.strip())),
            ("Contact email", bool(tailored_resume.email and tailored_resume.email.strip())),
            ("Summary", bool(tailored_resume.summary.strip())),
            ("Skills", len(tailored_resume.skills) > 0),
            ("Experience or projects", len(tailored_resume.experience) > 0 or len(tailored_resume.projects) > 0),
            ("Education", len(tailored_resume.education) > 0),
        ]
        present_sections = [label for label, ok in checks if ok]
        absent_sections = [label for label, ok in checks if not ok]
        section_score = round((len(present_sections) / len(checks)) * 100)

        section_dim = ATSDimensionScore(
            name="Section completeness",
            score=section_score,
            weight=15,
            explanation=f"Contains {len(present_sections)} of {len(checks)} core resume sections expected by ATS parsers.",
            matched_evidence=present_sections,
            missing_evidence=absent_sections,
        )

        # 4. Parsing Structure (weight 10) — TAILOR exports are single-column safe
        structure_ok = ["Single-column plain text flow", "Standard section headings", "No tables or floating boxes"]
        structure_issues: list[str] = []
        if not tailored_resume.headline.strip():
            structure_issues.append("Target headline is empty")
        for exp in tailored_resume.experience:
            if not exp.start_date:
                structure_issues.append(f"Missing start date for {exp.company}")
        for edu in tailored_resume.education:
            if not edu.end_date:
                structure_issues.append(f"Missing graduation/end date for {edu.institution}")
        structure_score = max(40, 100 - len(structure_issues) * 15)

        structure_dim = ATSDimensionScore(
            name="Parsing structure",
            score=structure_score,
            weight=10,
            explanation="Evaluates date clarity and single-column ATS export structure.",
            matched_evidence=structure_ok,
            missing_evidence=structure_issues,
        )

        # Formatting risks & missing information
        formatting_risks: list[str] = []
        long_bullets = 0
        for exp in tailored_resume.experience:
            for b in exp.bullets:
                if len(b.tailored_text) > 220:
                    long_bullets += 1
        for proj in tailored_resume.projects:
            for b in proj.bullets:
                if len(b.tailored_text) > 220:
                    long_bullets += 1
        if long_bullets > 0:
            formatting_risks.append(
                f"{long_bullets} bullet point(s) exceed 220 characters; consider tightening to 1-2 lines for readability."
            )
        if not tailored_resume.phone:
            formatting_risks.append("Phone number is missing from header contact details.")
        if not tailored_resume.linkedin_url and not tailored_resume.github_url and not tailored_resume.portfolio_url:
            formatting_risks.append("No LinkedIn, GitHub, or portfolio link included.")

        missing_info: list[str] = []
        for s in missing_skills:
            missing_info.append(f"Missing mandatory skill evidence: {s}")
        for gap in tailored_resume.missing_gaps:
            msg = f"{gap.requirement}: {gap.reason}"
            if msg not in missing_info:
                missing_info.append(msg)
        for sec in absent_sections:
            missing_info.append(f"Missing recommended section: {sec}")

        overall = round(
            (
                keyword_dim.score * keyword_dim.weight
                + skill_dim.score * skill_dim.weight
                + section_dim.score * section_dim.weight
                + structure_dim.score * structure_dim.weight
            )
            / 100
        )

        notes: list[str] = []
        preferred = [s for s in job_analysis.preferred_skills if s.strip()]
        if preferred:
            matched_pref = [s for s in preferred if _contains_term(corpus, s)]
            notes.append(
                f"Preferred skills matched: {len(matched_pref)} of {len(preferred)}"
                + (f" ({', '.join(matched_pref)})" if matched_pref else "")
            )

        return ATSAnalysisResult(
            overall_score=overall,
            keyword_coverage=keyword_dim,
            required_skill_match=skill_dim,
            section_completeness=section_dim,
            parsing_structure=structure_dim,
            formatting_risks=formatting_risks,
            missing_information=missing_info,
            notes=notes,
        )
