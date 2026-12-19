import json

from app.schemas.interview import (
    AnswerEvaluation,
    CompanyCalibration,
    DBDifficulty,
    InterviewMode,
    InterviewQuestion,
    QuestionSetOutput,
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

STRICT ZERO-FABRICATION RULES:
1. Every `example_answer` MUST rely ONLY on facts present in the candidate's verified Master Career Profile (education, projects, experience, skills, certifications, achievements).
2. NEVER invent fake employers, metrics, percentages, user counts, or tools not in the profile.
3. If the candidate is a fresher with zero work experience, anchor answers in their real academic projects, coursework, hackathons, and certifications.
4. Populate `profile_evidence_used` with the exact project, company, skill, or achievement names cited in each example answer.
5. Keep questions sharp, realistic, and tailored to the requested mode (`technical`, `behavioral`, or `mock`), difficulty, and company calibration.
6. Write concise, conversational questions suitable to be spoken aloud by Dexter during a live video interview.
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
    ) -> list[InterviewQuestion]:
        jd_block = (
            job_analysis.model_dump_json(indent=2)
            if job_analysis is not None
            else f"Target Role: {calibration.role} at {calibration.company}"
        )

        arc_instruction = ""
        if mode == "mock":
            arc_instruction = (
                "\nMOCK INTERVIEW ARC (MANDATORY):\n"
                "- Question 0 (index 0) MUST be a warm-up self-introduction question "
                "(category: 'Introduction', difficulty: 'easy'), e.g. "
                "'Tell me about yourself and what drew you to this role.'\n"
                "- Remaining questions (index 1..N-1) MUST alternate or balance cleanly between "
                "Technical questions (grounded in the candidate's projects/skills and the JD) and "
                "Behavioral / HR questions (ownership, teamwork, handling challenges, why this company).\n"
            )

        prompt = (
            f"Generate exactly {count} realistic `{mode}` interview questions (difficulty tier: `{difficulty}`).\n"
            f"Assign sequential `index` values from 0 to {count - 1}.\n"
            f"{arc_instruction}\n"
            "--- COMPANY CALIBRATION ---\n"
            f"{calibration.model_dump_json(indent=2)}\n\n"
            "--- JOB CONTEXT ---\n"
            f"{jd_block}\n\n"
            "--- VERIFIED MASTER CAREER PROFILE ---\n"
            f"{json.dumps(master_profile.model_dump(mode='json'), indent=2)}"
        )

        output = await self._provider.generate_structured(
            prompt=prompt,
            response_schema=QuestionSetOutput,
            system_instruction=QUESTION_GEN_SYSTEM_INSTRUCTION,
            store=False,
        )
        # Ensure clean sequential indexing
        normalized: list[InterviewQuestion] = []
        for idx, q in enumerate(output.questions[:count]):
            normalized.append(q.model_copy(update={"index": idx}))
        return normalized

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
