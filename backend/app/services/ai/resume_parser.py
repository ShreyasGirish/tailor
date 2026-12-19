from datetime import datetime

from app.schemas.resume import ParsedResumeDraft
from app.services.ai.base import AIProvider

RESUME_PARSER_SYSTEM_INSTRUCTION = """You are TAILOR's structured resume parser.

STRICT ZERO-FABRICATION RULES:
1. Extract ONLY facts explicitly present in the provided resume text.
2. NEVER invent, guess, embellish, or infer employers, job titles, dates, degrees, GPAs, metrics, URLs, or skills.
3. Preserve the factual meaning of every bullet point verbatim or faithfully cleaned of PDF/DOCX line-break artifacts.
4. For any field that is ambiguous, partially cut off, has unclear dates, lacks an obvious category, or may have been misread from multi-column formatting, record an entry in `uncertain_fields` with:
   - `field_path`: e.g. `experience[0].end_date`, `education[0].grade`, `personal.phone`
   - `extracted_value`: exact extracted string or null
   - `reason`: brief factual explanation of why the user should verify it
   - `confidence`: `"low"` or `"medium"`
5. Do NOT flag valid past or current dates up to today's current date as "in the future".
6. If a section is absent in the text, return an empty list `[]` or null.
7. Normalize skill categories strictly to: `technical`, `soft`, `tool`, or `language`.
"""


class ResumeParser:
    """Extracts structured career profile drafts from raw resume text via AIProvider."""

    def __init__(self, provider: AIProvider) -> None:
        self._provider = provider

    async def parse(self, raw_text: str) -> ParsedResumeDraft:
        today_str = datetime.now().strftime("%B %d, %Y")
        prompt = (
            f"Today's date is {today_str}. Dates on or before {today_str} are NOT in the future.\n"
            "Parse the following resume text into the exact JSON schema provided. "
            "Flag any uncertain, ambiguous, or incomplete fields in `uncertain_fields` "
            "so the candidate can review them before saving to their Master Career Profile.\n\n"
            "--- RESUME TEXT START ---\n"
            f"{raw_text}\n"
            "--- RESUME TEXT END ---"
        )
        return await self._provider.generate_structured(
            prompt=prompt,
            response_schema=ParsedResumeDraft,
            system_instruction=RESUME_PARSER_SYSTEM_INSTRUCTION,
            store=False,
        )
