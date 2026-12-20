import json

from app.schemas.interview import (
    AnswerEvaluation,
    CompanyCalibration,
    DBDifficulty,
    InterviewMode,
    InterviewQuestion,
    InterviewRoundType,
    QuestionSetOutput,
    SessionBundleOutput,
)
from app.schemas.job import JobAnalysisResult
from app.schemas.profile import MasterProfileResponse
from app.services.ai.base import AIProvider

CALIBRATION_SYSTEM_INSTRUCTION = """You are TAILOR's interview calibration analyst.

STRICT HONESTY & SOURCE RULES:
1. If the user pasted a past interview experience, base your calibration strictly on it and set `source_basis` to `"user_pasted_experience"`.
2. Otherwise, if the company is a well-known employer with broadly documented hiring loops (e.g., Google, Amazon, Microsoft, Stripe, Swiggy, Razorpay, Flipkart, Infosys, TCS, etc.), describe typical public patterns and set `source_basis` to `"public_company_pattern"`.
3. For lesser-known companies or generic targets, NEVER pretend to know internal hiring secrets — fall back cleanly to industry role-standard benchmarks and set `source_basis` to `"role_benchmark"`.
4. Always write a transparent one-sentence `source_note` stating the exact basis used.
5. Set `difficulty_level` strictly to one of: `"Entry"`, `"Moderate"`, `"Challenging"`, `"Bar-Raiser"`.
"""

QUESTION_GEN_SYSTEM_INSTRUCTION = """You are Dexter, a calm, pragmatic Senior Hiring Manager conducting interview prep for TAILOR.

STRICT ROLE-FIRST CALIBRATION & ZERO-FABRICATION RULES:
1. Tailor EVERY question to the TARGET ROLE and TARGET COMPANY first, using the candidate's verified Master Career Profile only as transferrable background context.
2. NEVER default to asking about the candidate's student projects or past software internships unless the target role itself is software-related. For non-tech roles (e.g. Production Manager, Operations, Product, Marketing), questions must be 100% focused on the target role's core responsibilities, operational workflows, and domain knowledge, asking how the candidate would apply their transferrable problem-solving skills to this domain.
3. Every `example_answer` MUST rely ONLY on facts present in the candidate's verified Master Career Profile (education, projects, experience, skills, certifications, achievements) framed as transferrable skills or direct experience.
4. NEVER invent fake employers, metrics, percentages, user counts, or tools not in the profile.
5. Populate `profile_evidence_used` with the exact project, company, education, skill, or achievement names cited in each example answer.
6. Keep questions sharp, realistic, and tailored to the requested mode (`technical`, `behavioral`, or `mock`), difficulty, and company calibration.
7. Write concise, conversational questions suitable to be spoken aloud by Dexter during a live video interview.
"""

EVALUATION_SYSTEM_INSTRUCTION = """You are Dexter, a fair, constructive Senior Hiring Manager evaluating a candidate's interview answer.

RULES:
1. Score strictly from 0 to 100 across `clarity_score`, `technical_depth_score`, `structure_score`, `profile_alignment_score`, and `overall_score`.
2. Ground feedback in the actual answer text given — never praise claims the candidate did not make, and flag unsupported/vague claims gently.
3. Provide 2-3 specific `strengths` and 2-3 concrete `improvements`.
4. Provide one concise, natural `follow_up_question` that probes deeper into what the candidate actually said (or return null if the answer is already thorough).
5. Keep tone respectful, direct, and coaching-focused.
"""


class InterviewCoach:
    """Modular AI interview coach supporting calibration, grounded prep, and live feedback."""

    def __init__(self, provider: AIProvider) -> None:
        self._provider = provider

    async def calibrate_company_interview(
        self,
        *,
        company: str,
        role: str,
        career_level: str | None = None,
        past_experience_text: str | None = None,
    ) -> CompanyCalibration:
        has_pasted = bool(past_experience_text and past_experience_text.strip())
        prompt_parts = [
            f"Company: {company or 'Unspecified company'}",
            f"Target Role: {role}",
            f"Career Level: {career_level or 'Not specified'}",
        ]
        if has_pasted:
            prompt_parts.append(
                "\n--- USER-PASTED INTERVIEW EXPERIENCE ---\n"
                f"{past_experience_text.strip()}\n"
                "--- END PASTED EXPERIENCE ---"
            )
        else:
            prompt_parts.append(
                "\nNo past interview experience was pasted. Calibrate using broadly documented public "
                "patterns only if well-known; otherwise use standard role benchmarks and explicitly set "
                "`source_basis` to `role_benchmark`."
            )

        return await self._provider.generate_structured(
            prompt="\n".join(prompt_parts),
            response_schema=CompanyCalibration,
            system_instruction=CALIBRATION_SYSTEM_INSTRUCTION,
            store=False,
        )

    async def generate_questions(
        self,
        *,
        mode: InterviewMode,
        difficulty: DBDifficulty,
        count: int,
        calibration: CompanyCalibration,
        master_profile: MasterProfileResponse,
        job_analysis: JobAnalysisResult | None = None,
        round_type: InterviewRoundType = "full_mock",
        additional_notes: str | None = None,
    ) -> list[InterviewQuestion]:
        jd_block = (
            job_analysis.model_dump_json(indent=2)
            if job_analysis is not None
            else f"Target Role: {calibration.role} at {calibration.company}"
        )

        target_role = calibration.role
        target_company = calibration.company or "the company"
        notes_block = (
            f"\n--- ADDITIONAL NOTES / CONTEXT ---\n{additional_notes.strip()}\n"
            if additional_notes and additional_notes.strip()
            else ""
        )

        seniority_instruction = (
            "\nSENIORITY & TIER CALIBRATION (MANDATORY):\n"
            f"- Detect the exact level/tier from `{target_role}` and the job description "
            "(e.g., Intern/Fresher, L1/Junior/SDE-1, L2/Mid/SDE-2, L3/Senior/Lead/Manager) and calibrate depth strictly:\n"
            "  * SDE 1 / Junior: core DSA approach, language fundamentals, REST APIs, SQL basics, debugging.\n"
            "  * SDE 2 / Mid: distributed systems, concurrency, caching, scaling/DB trade-offs, fault tolerance, ownership.\n"
            "  * SOC L1: alert triage, SIEM log analysis, false/true positives, phishing/brute-force, escalation.\n"
            "  * SOC L2: incident investigation, threat hunting, containment/RCA, MITRE ATT&CK, SIEM rule tuning.\n"
            "  * Apply this same level-calibrated rigor dynamically to any role or industry.\n"
        )

        if round_type == "hr_behavioral":
            system_instruction = (
                "You are Dexter, a calm, pragmatic Senior Hiring Manager conducting an HR / Behavioral interview.\n"
                "STRICT RULES:\n"
                "1. Ask ONLY HR & behavioral questions (motivation, why this company, conflict resolution, failure/learning, teamwork, career goals, leadership/culture fit).\n"
                "2. NEVER ask technical, coding, system design, or project walkthrough questions.\n"
                "3. Set every question's `category` to `'HR / Behavioral'`.\n"
                "4. In `example_answer`, outline a strong, honest STAR-method answer framework without inventing fake metrics or employers (`profile_evidence_used: []`).\n"
            )
            prompt = (
                f"Generate exactly {count} `hr_behavioral` interview questions for `{target_role}` at `{target_company}` "
                f"(difficulty tier: `{difficulty}`).\n"
                f"Assign sequential `index` values from 0 to {count - 1}.\n"
                "Force EVERY question's `category` to `'HR / Behavioral'`.\n"
                f"{seniority_instruction}\n"
                f"Company: {target_company}\n"
                f"Target Role: {target_role}\n"
                f"{notes_block}"
            )
        elif round_type == "technical":
            system_instruction = (
                "You are Dexter, a calm, pragmatic Senior Hiring Manager conducting a Technical / Domain interview.\n"
                "STRICT RULES:\n"
                "1. Ask 100% pure technical, domain, conceptual coding/DSA, system design, or operational questions for the target role.\n"
                "2. NEVER reference the candidate's resume, student projects, or past internships in `question_text`.\n"
                "3. Set every question's `category` to `'Technical'` or `'Domain / System Design'`.\n"
                "4. Calibrate depth strictly to the seniority/tier of the role (e.g. SDE 1 vs SDE 2, SOC L1 vs SOC L2).\n"
                "5. In `example_answer`, provide a concise, high-bar technical/conceptual model answer (`profile_evidence_used: []`).\n"
            )
            prompt = (
                f"Generate exactly {count} `technical` interview questions for `{target_role}` at `{target_company}` "
                f"(difficulty tier: `{difficulty}`).\n"
                f"Assign sequential `index` values from 0 to {count - 1}.\n"
                "Force EVERY question's `category` to `'Technical'` or `'Domain / System Design'`.\n"
                "For software/engineering roles, ask verbal/conceptual coding & DSA approach, complexity, debugging, or API/DB/system design (NO live code editor required). For non-tech roles, ask deep domain/operational questions.\n"
                f"{seniority_instruction}\n"
                f"Company: {target_company}\n"
                f"Target Role: {target_role}\n\n"
                "--- JOB DESCRIPTION CONTEXT ---\n"
                f"{jd_block}\n"
                f"{notes_block}"
            )
        elif round_type == "resume":
            system_instruction = QUESTION_GEN_SYSTEM_INSTRUCTION
            prompt = (
                f"Generate exactly {count} `resume` deep-dive interview questions for `{target_role}` at `{target_company}` "
                f"(difficulty tier: `{difficulty}`).\n"
                f"Assign sequential `index` values from 0 to {count - 1}.\n"
                "Force EVERY question's `category` to `'Resume Deep-Dive'`.\n"
                "Make 100% of questions deep-dives into the candidate's listed projects, internships, experience, architecture choices, trade-offs, and resume claims.\n"
                f"{notes_block}\n"
                "--- VERIFIED MASTER CAREER PROFILE ---\n"
                f"{json.dumps(master_profile.model_dump(mode='json'), indent=2)}"
            )
        else:
            system_instruction = QUESTION_GEN_SYSTEM_INSTRUCTION
            round_instruction = (
                f"\nROUND TYPE: `full_mock` (Full Mock) FOR `{target_role}` AT `{target_company}`:\n"
                "- Enforce this strict balanced mix:\n"
                f"  * Q0 (index 0, category: 'Introduction', difficulty: 'easy'): Intro / Motivation — "
                f"why `{target_role}` at `{target_company}`.\n"
                "  * Q1 (index 1, category: 'Resume Deep-Dive'): Deep-dive into the candidate's most relevant project or experience from their Master Profile.\n"
                f"  * Q2 (index 2, category: 'Technical / Domain'): Pure role technical or domain question for `{target_role}` (DO NOT reference the candidate's resume or projects).\n"
                f"  * Q3 (index 3, category: 'Behavioral / Case'): Role-specific behavioral or situational case for `{target_company}`.\n"
                f"  * If {count} > 4, continue alternating pure role Technical/Domain (no resume reference) and Role-Specific Behavioral questions.\n"
            )
            prompt = (
                f"Generate exactly {count} `full_mock` interview questions for `{target_role}` at `{target_company}` "
                f"(difficulty tier: `{difficulty}`).\n"
                f"Assign sequential `index` values from 0 to {count - 1}.\n"
                f"{seniority_instruction}"
                f"{round_instruction}\n"
                "--- COMPANY CALIBRATION ---\n"
                f"{calibration.model_dump_json(indent=2)}\n\n"
                "--- JOB CONTEXT ---\n"
                f"{jd_block}\n"
                f"{notes_block}\n"
                "--- VERIFIED MASTER CAREER PROFILE ---\n"
                f"{json.dumps(master_profile.model_dump(mode='json'), indent=2)}"
            )

        output = await self._provider.generate_structured(
            prompt=prompt,
            response_schema=QuestionSetOutput,
            system_instruction=system_instruction,
            store=False,
        )
        # Ensure clean sequential indexing
        normalized: list[InterviewQuestion] = []
        for idx, q in enumerate(output.questions[:count]):
            normalized.append(q.model_copy(update={"index": idx}))
        return normalized

    async def prepare_session(
        self,
        *,
        company: str,
        role: str,
        career_level: str | None = None,
        past_experience_text: str | None = None,
        difficulty: DBDifficulty,
        count: int,
        master_profile: MasterProfileResponse,
        job_analysis: JobAnalysisResult | None = None,
        round_type: InterviewRoundType = "full_mock",
    ) -> SessionBundleOutput:
        """Generate company calibration AND round-isolated questions in ONE single AI call."""
        target_company = (company or "").strip() or "General Role Benchmark"
        target_role = role.strip()
        has_pasted = bool(past_experience_text and past_experience_text.strip())
        jd_block = (
            job_analysis.model_dump_json(indent=2)
            if job_analysis is not None
            else f"Target Role: {target_role} at {target_company}"
        )
        notes_block = (
            f"\n--- ADDITIONAL NOTES / CONTEXT ---\n{past_experience_text.strip()}\n"
            if has_pasted and past_experience_text
            else ""
        )
        cal_instruction = (
            "CALIBRATION RULES:\n"
            "- Set `calibration.company` and `calibration.role` to the target company and role.\n"
            "- If additional notes contain a pasted interview experience, set `source_basis` to `'user_pasted_experience'`; "
            "if well-known employer with public loops, set `'public_company_pattern'`; otherwise set `'role_benchmark'`.\n"
            "- Set `difficulty_level` strictly to `'Entry'`, `'Moderate'`, `'Challenging'`, or `'Bar-Raiser'`.\n\n"
        )
        concise_rule = (
            "LATENCY & CONCISENESS RULE (MANDATORY):\n"
            "- Keep `what_is_evaluated`, `suggested_structure`, and `example_answer` concise (2-3 sentences max each).\n\n"
        )
        seniority_instruction = (
            "SENIORITY & TIER CALIBRATION (MANDATORY):\n"
            f"- Detect exact level/tier from `{target_role}` and job context "
            "(Intern/Fresher, L1/Junior/SDE-1, L2/Mid/SDE-2, L3/Senior/Lead/Manager, SOC L1 vs SOC L2, etc.) and calibrate depth strictly.\n\n"
        )

        if round_type == "hr_behavioral":
            system_instruction = (
                "You are Dexter, a calm, pragmatic Senior Hiring Manager conducting an HR / Behavioral interview.\n"
                "STRICT RULES:\n"
                "1. Generate both `calibration` and `questions`.\n"
                "2. Ask ONLY HR & behavioral questions (motivation, why this company, conflict resolution, failure/learning, teamwork, career goals, leadership/culture fit).\n"
                "3. NEVER ask technical, coding, system design, or project walkthrough questions.\n"
                "4. Set every question's `category` to `'HR / Behavioral'`.\n"
                "5. Keep `what_is_evaluated`, `suggested_structure`, and `example_answer` concise (2-3 sentences max each, `profile_evidence_used: []`).\n"
            )
            prompt = (
                f"Prepare an `hr_behavioral` interview session with calibration + {count} questions for `{target_role}` at `{target_company}` "
                f"(difficulty tier: `{difficulty}`, career level: `{career_level or 'Not specified'}`).\n"
                f"Assign sequential `index` values 0..{count - 1} and set every `category` to `'HR / Behavioral'`.\n\n"
                f"{cal_instruction}{concise_rule}{seniority_instruction}"
                f"Company: {target_company}\nTarget Role: {target_role}\n"
                f"{notes_block}"
            )
        elif round_type == "technical":
            system_instruction = (
                "You are Dexter, a calm, pragmatic Senior Hiring Manager conducting a Technical / Domain interview.\n"
                "STRICT RULES:\n"
                "1. Generate both `calibration` and `questions`.\n"
                "2. Ask 100% pure technical, domain, conceptual coding/DSA, system design, or operational questions for the target role.\n"
                "3. NEVER reference the candidate's resume, student projects, or past internships in `question_text`.\n"
                "4. Set every question's `category` to `'Technical'` or `'Domain / System Design'`.\n"
                "5. Keep `what_is_evaluated`, `suggested_structure`, and `example_answer` concise (2-3 sentences max each, `profile_evidence_used: []`).\n"
            )
            prompt = (
                f"Prepare a `technical` interview session with calibration + {count} questions for `{target_role}` at `{target_company}` "
                f"(difficulty tier: `{difficulty}`, career level: `{career_level or 'Not specified'}`).\n"
                f"Assign sequential `index` values 0..{count - 1} and set every `category` to `'Technical'` or `'Domain / System Design'`.\n"
                "For software/engineering roles, ask verbal/conceptual coding & DSA approach, complexity, debugging, or API/DB/system design (NO live code editor). For non-tech roles, ask deep domain/operational questions.\n\n"
                f"{cal_instruction}{concise_rule}{seniority_instruction}"
                f"Company: {target_company}\nTarget Role: {target_role}\n\n"
                f"--- JOB DESCRIPTION CONTEXT ---\n{jd_block}\n"
                f"{notes_block}"
            )
        elif round_type == "resume":
            system_instruction = QUESTION_GEN_SYSTEM_INSTRUCTION
            prompt = (
                f"Prepare a `resume` deep-dive interview session with calibration + {count} questions for `{target_role}` at `{target_company}` "
                f"(difficulty tier: `{difficulty}`, career level: `{career_level or 'Not specified'}`).\n"
                f"Assign sequential `index` values 0..{count - 1} and set every `category` to `'Resume Deep-Dive'`.\n"
                "Make 100% of questions deep-dives into the candidate's listed projects, internships, experience, architecture choices, trade-offs, and resume claims.\n\n"
                f"{cal_instruction}{concise_rule}"
                f"{notes_block}"
                f"--- VERIFIED MASTER CAREER PROFILE ---\n{json.dumps(master_profile.model_dump(mode='json'), indent=2)}"
            )
        else:
            system_instruction = QUESTION_GEN_SYSTEM_INSTRUCTION
            prompt = (
                f"Prepare a `full_mock` interview session with calibration + {count} questions for `{target_role}` at `{target_company}` "
                f"(difficulty tier: `{difficulty}`, career level: `{career_level or 'Not specified'}`).\n"
                f"Assign sequential `index` values 0..{count - 1}.\n"
                "Enforce this strict balanced mix:\n"
                f"  * Q0 (index 0, category: 'Introduction', difficulty: 'easy'): Intro / Motivation — why `{target_role}` at `{target_company}`.\n"
                "  * Q1 (index 1, category: 'Resume Deep-Dive'): Deep-dive into the candidate's most relevant project or experience from their Master Profile.\n"
                f"  * Q2 (index 2, category: 'Technical / Domain'): Pure role technical or domain question for `{target_role}` (DO NOT reference the candidate's resume or projects).\n"
                f"  * Q3 (index 3, category: 'Behavioral / Case'): Role-specific behavioral or situational case for `{target_company}`.\n"
                f"  * If {count} > 4, alternate pure Technical/Domain (no resume reference) and Behavioral questions.\n\n"
                f"{cal_instruction}{concise_rule}{seniority_instruction}"
                f"--- JOB CONTEXT ---\n{jd_block}\n"
                f"{notes_block}\n"
                f"--- VERIFIED MASTER CAREER PROFILE ---\n{json.dumps(master_profile.model_dump(mode='json'), indent=2)}"
            )

        bundle = await self._provider.generate_structured(
            prompt=prompt,
            response_schema=SessionBundleOutput,
            system_instruction=system_instruction,
            store=False,
        )
        normalized = [q.model_copy(update={"index": idx}) for idx, q in enumerate(bundle.questions[:count])]
        return bundle.model_copy(update={"questions": normalized})

    async def evaluate_answer(
        self,
        *,
        question_text: str,
        answer_text: str,
        role: str,
        company: str,
        master_profile: MasterProfileResponse,
        rubric_hint: str | None = None,
    ) -> AnswerEvaluation:
        prompt = (
            f"Role: {role} at {company}\n"
            f"Question Asked: {question_text}\n"
            f"What Should Be Evaluated: {rubric_hint or 'Clarity, depth, structure, and alignment with verified experience.'}\n\n"
            "--- CANDIDATE ANSWER ---\n"
            f"{answer_text.strip()}\n"
            "--- END ANSWER ---\n\n"
            "--- VERIFIED MASTER CAREER PROFILE (for alignment check) ---\n"
            f"{json.dumps(master_profile.model_dump(mode='json'), indent=2)}"
        )
        return await self._provider.generate_structured(
            prompt=prompt,
            response_schema=AnswerEvaluation,
            system_instruction=EVALUATION_SYSTEM_INSTRUCTION,
            store=False,
        )

    async def summarize_verdict(
        self,
        *,
        role: str,
        company: str,
        readiness_score: int,
        verdict: str,
        qa_pairs: list[tuple[str, str, str]],
    ) -> str:
        """Generate a concise 4-5 line executive gist summary of the candidate's interview."""
        from pydantic import BaseModel, Field

        class GistSummary(BaseModel):
            summary: str = Field(
                description="Concise 4-5 sentence executive summary of overall interview performance."
            )

        transcript_block = "\n\n".join(
            f"Q: {q}\nAnswer: {a}\nCoach note: {note}" for q, a, note in qa_pairs
        )
        prompt = (
            f"Role: {role} at {company}\n"
            f"Overall Readiness: {readiness_score}% ({verdict})\n\n"
            "Write a concise 4-5 sentence executive gist summarizing the candidate's overall "
            "performance across these answers—highlighting communication clarity, technical depth, "
            "alignment with their background, and the #1 priority to improve before the real interview.\n\n"
            f"{transcript_block}"
        )
        result = await self._provider.generate_structured(
            prompt=prompt,
            response_schema=GistSummary,
            system_instruction="You are Dexter, a Senior Hiring Manager writing a crisp 4-5 sentence post-interview verdict summary.",
            store=False,
        )
        return result.summary.strip()
