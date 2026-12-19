import io
import re
from dataclasses import dataclass
from pathlib import Path

from docx import Document
from pypdf import PdfReader

MAX_RESUME_BYTES = 10 * 1024 * 1024  # 10 MB

PDF_MIME = "application/pdf"
DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

ALLOWED_EXTENSIONS = {
    ".pdf": PDF_MIME,
    ".docx": DOCX_MIME,
}


class ResumeExtractionError(ValueError):
    """Raised when an uploaded resume file is unsupported, invalid, or unreadable."""


@dataclass(frozen=True)
class ExtractedResume:
    safe_filename: str
    mime_type: str
    text: str
    size_bytes: int


def sanitize_filename(filename: str) -> str:
    stem = Path(filename or "resume").name
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", stem).strip("._")
    return cleaned or "resume.pdf"


def detect_mime_type(filename: str, content_type: str | None) -> str:
    ext = Path(filename or "").suffix.lower()
    if ext in ALLOWED_EXTENSIONS:
        return ALLOWED_EXTENSIONS[ext]
    if content_type in {PDF_MIME, DOCX_MIME}:
        return content_type
    raise ResumeExtractionError("Only PDF (.pdf) and Word (.docx) resume files are supported.")


def extract_pdf_text(data: bytes) -> str:
    try:
        reader = PdfReader(io.BytesIO(data))
    except Exception as exc:
        raise ResumeExtractionError("Could not read PDF file. Ensure it is not corrupted or encrypted.") from exc

    pages: list[str] = []
    for page in reader.pages:
        page_text = page.extract_text() or ""
        if page_text.strip():
            pages.append(page_text.strip())
    return "\n\n".join(pages).strip()


def extract_docx_text(data: bytes) -> str:
    try:
        document = Document(io.BytesIO(data))
    except Exception as exc:
        raise ResumeExtractionError("Could not read DOCX file. Ensure it is a valid Word document.") from exc

    chunks: list[str] = []
    for paragraph in document.paragraphs:
        if paragraph.text.strip():
            chunks.append(paragraph.text.strip())

    for table in document.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if cells:
                chunks.append(" | ".join(cells))

    return "\n".join(chunks).strip()


def extract_resume_text(filename: str, content_type: str | None, data: bytes) -> ExtractedResume:
    if not data:
        raise ResumeExtractionError("Uploaded file is empty.")
    if len(data) > MAX_RESUME_BYTES:
        raise ResumeExtractionError("Resume file exceeds the 10 MB size limit.")

    mime_type = detect_mime_type(filename, content_type)
    safe_name = sanitize_filename(filename)

    if mime_type == PDF_MIME:
        text = extract_pdf_text(data)
    else:
        text = extract_docx_text(data)

    if len(text.strip()) < 20:
        raise ResumeExtractionError(
            "No readable text was found in this file. Upload a text-based PDF or DOCX (scanned image PDFs are not supported yet)."
        )

    return ExtractedResume(
        safe_filename=safe_name,
        mime_type=mime_type,
        text=text,
        size_bytes=len(data),
    )
