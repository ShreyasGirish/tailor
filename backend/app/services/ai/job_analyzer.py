from app.schemas.job import JobAnalysisResult
from app.services.ai.base import AIProvider

JOB_ANALYZER_SYSTEM_INSTRUCTION = """You are TAILOR's structured Job Description Analyzer.

STRICT ACCURACY RULES:
1. Extract ONLY facts explicitly stated in the provided job description text.
2. NEVER invent company names, salaries, seniority labels, or requirements not present in the JD.
3. Separate mandatory/required skills from preferred/nice-to-have skills accurately.
4. Keep each list concise, deduplicated, and concrete (e.g. "Python", "FastAPI", "PostgreSQL", "Docker").
5. If company name or seniority level is absent, return null.
6. Derive `likely_interview_topics` directly from the JD's listed responsibilities and mandatory skills.
"""


class JobAnalyzer:
    """Extracts structured requirements and interview topics from a Job Description."""

    def __init__(self, provider: AIProvider) -> None:
        self._provider = provider

    async def analyze(self, raw_description: str) -> JobAnalysisResult:
        prompt = (
            "Analyze the following job description and populate every field of the JSON schema accurately.\n\n"
            "--- JOB DESCRIPTION START ---\n"
            f"{raw_description.strip()}\n"
            "--- JOB DESCRIPTION END ---"
        )
        return await self._provider.generate_structured(
            prompt=prompt,
            response_schema=JobAnalysisResult,
            system_instruction=JOB_ANALYZER_SYSTEM_INSTRUCTION,
            store=False,
        )
