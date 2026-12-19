import io
import re
from xml.sax.saxutils import escape

from docx import Document
from docx.shared import Inches, Pt, RGBColor
from reportlab.lib.colors import HexColor
from reportlab.lib.pagesizes import LETTER
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer

from app.schemas.job import TailoredResumeDraft

INK = RGBColor(0x1C, 0x19, 0x17)
MUTED = RGBColor(0x57, 0x53, 0x4E)


def safe_export_basename(name: str, fallback: str = "tailored-resume") -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "-", (name or "").strip()).strip("-._")
    return cleaned[:80] or fallback


def _contact_line(draft: TailoredResumeDraft) -> str:
    parts = [
        p.strip()
        for p in [
            draft.location,
            draft.email,
            draft.phone,
            draft.linkedin_url,
            draft.github_url,
            draft.portfolio_url,
        ]
        if p and p.strip()
    ]
    return " | ".join(parts)


def _date_range(start: str | None, end: str | None, is_current: bool = False) -> str:
    left = (start or "").strip()
    right = "Present" if is_current else (end or "").strip()
    if left and right:
        return f"{left} - {right}"
    return left or right


def export_resume_pdf(draft: TailoredResumeDraft) -> bytes:
    """Generate a single-column, ATS-safe PDF with zero tables, text boxes, or graphics."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=LETTER,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.6 * inch,
        title=f"{draft.full_name} Resume" if draft.full_name else "Resume",
    )

    base = getSampleStyleSheet()
    name_style = ParagraphStyle(
        "TailorName",
        parent=base["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=18,
        leading=22,
        textColor=HexColor("#1C1917"),
        spaceAfter=2,
    )
    headline_style = ParagraphStyle(
        "TailorHeadline",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=10.5,
        leading=13,
        textColor=HexColor("#57534E"),
        spaceAfter=3,
    )
    contact_style = ParagraphStyle(
        "TailorContact",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=11.5,
        textColor=HexColor("#57534E"),
        spaceAfter=8,
    )
    section_style = ParagraphStyle(
        "TailorSection",
        parent=base["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=10,
        leading=13,
        textColor=HexColor("#1C1917"),
        spaceBefore=10,
        spaceAfter=3,
    )
    item_title_style = ParagraphStyle(
        "TailorItemTitle",
        parent=base["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9.5,
        leading=12.5,
        textColor=HexColor("#1C1917"),
        spaceBefore=4,
        spaceAfter=1,
    )
    meta_style = ParagraphStyle(
        "TailorMeta",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=11.5,
        textColor=HexColor("#57534E"),
        spaceAfter=2,
    )
    body_style = ParagraphStyle(
        "TailorBody",
        parent=base["Normal"],
        fontName="Helvetica",
        fontSize=9.2,
        leading=12.8,
        textColor=HexColor("#1C1917"),
        spaceAfter=3,
    )
    bullet_style = ParagraphStyle(
        "TailorBullet",
        parent=body_style,
        leftIndent=12,
        firstLineIndent=-8,
        spaceAfter=2,
    )

    story: list = []

    if draft.full_name.strip():
        story.append(Paragraph(escape(draft.full_name.strip()), name_style))
    if draft.headline.strip():
        story.append(Paragraph(escape(draft.headline.strip()), headline_style))
    contact = _contact_line(draft)
    if contact:
        story.append(Paragraph(escape(contact), contact_style))

    def add_section(heading: str) -> None:
        story.append(Paragraph(escape(heading.upper()), section_style))
        story.append(HRFlowable(width="100%", thickness=0.75, color=HexColor("#1C1917"), spaceAfter=4))

    if draft.summary.strip():
        add_section("Summary")
        story.append(Paragraph(escape(draft.summary.strip()), body_style))

    if draft.skills:
        add_section("Skills")
        story.append(Paragraph(escape(", ".join(draft.skills)), body_style))

    if draft.experience:
        add_section("Experience")
        for exp in draft.experience:
            dates = _date_range(exp.start_date, exp.end_date, exp.is_current)
            title_line = f"{exp.title} — {exp.company}"
            story.append(Paragraph(escape(title_line), item_title_style))
            meta_parts = [p for p in [exp.location, dates] if p]
            if meta_parts:
                story.append(Paragraph(escape(" | ".join(meta_parts)), meta_style))
            for bullet in exp.bullets:
                text = bullet.tailored_text.strip()
                if text:
                    story.append(Paragraph(f"- {escape(text)}", bullet_style))

    if draft.projects:
        add_section("Projects")
        for proj in draft.projects:
            header = proj.name + (f" — {proj.role}" if proj.role else "")
            story.append(Paragraph(escape(header), item_title_style))
            meta_parts = [p for p in [", ".join(proj.technologies), proj.url] if p]
            if meta_parts:
                story.append(Paragraph(escape(" | ".join(meta_parts)), meta_style))
            for bullet in proj.bullets:
                text = bullet.tailored_text.strip()
                if text:
                    story.append(Paragraph(f"- {escape(text)}", bullet_style))

    if draft.education:
        add_section("Education")
        for edu in draft.education:
            degree_line = edu.degree + (f", {edu.field_of_study}" if edu.field_of_study else "")
            story.append(Paragraph(escape(degree_line), item_title_style))
            dates = _date_range(edu.start_date, edu.end_date)
            meta_parts = [p for p in [edu.institution, dates, f"Grade: {edu.grade}" if edu.grade else None] if p]
            if meta_parts:
                story.append(Paragraph(escape(" | ".join(meta_parts)), meta_style))

    if draft.certifications:
        add_section("Certifications")
        for cert in draft.certifications:
            parts = [p for p in [cert.name, cert.issuer, cert.issue_date] if p]
            story.append(Paragraph(f"- {escape(' | '.join(parts))}", bullet_style))

    if draft.achievements:
        add_section("Achievements")
        for ach in draft.achievements:
            text = ach.title
            if ach.description:
                text += f" — {ach.description}"
            if ach.date:
                text += f" ({ach.date})"
            story.append(Paragraph(f"- {escape(text)}", bullet_style))

    if not story:
        story.append(Paragraph("Resume draft is empty.", body_style))

    doc.build(story)
    return buffer.getvalue()


def export_resume_docx(draft: TailoredResumeDraft) -> bytes:
    """Generate a single-column, ATS-safe DOCX with zero tables or text boxes."""
    document = Document()

    for section in document.sections:
        section.top_margin = Inches(0.6)
        section.bottom_margin = Inches(0.6)
        section.left_margin = Inches(0.65)
        section.right_margin = Inches(0.65)

    normal = document.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(10)
    normal.font.color.rgb = INK

    if draft.full_name.strip():
        p = document.add_paragraph()
        p.paragraph_format.space_after = Pt(2)
        run = p.add_run(draft.full_name.strip())
        run.bold = True
        run.font.size = Pt(18)
        run.font.color.rgb = INK

    if draft.headline.strip():
        p = document.add_paragraph()
        p.paragraph_format.space_after = Pt(2)
        run = p.add_run(draft.headline.strip())
        run.font.size = Pt(11)
        run.font.color.rgb = MUTED

    contact = _contact_line(draft)
    if contact:
        p = document.add_paragraph()
        p.paragraph_format.space_after = Pt(8)
        run = p.add_run(contact)
        run.font.size = Pt(9)
        run.font.color.rgb = MUTED

    def add_section(heading: str) -> None:
        h = document.add_paragraph()
        h.paragraph_format.space_before = Pt(10)
        h.paragraph_format.space_after = Pt(4)
        run = h.add_run(heading.upper())
        run.bold = True
        run.font.size = Pt(10.5)
        run.font.color.rgb = INK

    if draft.summary.strip():
        add_section("Summary")
        p = document.add_paragraph(draft.summary.strip())
        p.paragraph_format.space_after = Pt(4)

    if draft.skills:
        add_section("Skills")
        p = document.add_paragraph(", ".join(draft.skills))
        p.paragraph_format.space_after = Pt(4)

    if draft.experience:
        add_section("Experience")
        for exp in draft.experience:
            title_p = document.add_paragraph()
            title_p.paragraph_format.space_before = Pt(4)
            title_p.paragraph_format.space_after = Pt(1)
            r = title_p.add_run(f"{exp.title} — {exp.company}")
            r.bold = True

            dates = _date_range(exp.start_date, exp.end_date, exp.is_current)
            meta_parts = [p for p in [exp.location, dates] if p]
            if meta_parts:
                meta_p = document.add_paragraph()
                meta_p.paragraph_format.space_after = Pt(2)
                mr = meta_p.add_run(" | ".join(meta_parts))
                mr.font.size = Pt(9)
                mr.font.color.rgb = MUTED

            for bullet in exp.bullets:
                text = bullet.tailored_text.strip()
                if text:
                    bp = document.add_paragraph(text, style="List Bullet")
                    bp.paragraph_format.space_after = Pt(1.5)

    if draft.projects:
        add_section("Projects")
        for proj in draft.projects:
            title_p = document.add_paragraph()
            title_p.paragraph_format.space_before = Pt(4)
            title_p.paragraph_format.space_after = Pt(1)
            header = proj.name + (f" — {proj.role}" if proj.role else "")
            r = title_p.add_run(header)
            r.bold = True

            meta_parts = [p for p in [", ".join(proj.technologies), proj.url] if p]
            if meta_parts:
                meta_p = document.add_paragraph()
                meta_p.paragraph_format.space_after = Pt(2)
                mr = meta_p.add_run(" | ".join(meta_parts))
                mr.font.size = Pt(9)
                mr.font.color.rgb = MUTED

            for bullet in proj.bullets:
                text = bullet.tailored_text.strip()
                if text:
                    bp = document.add_paragraph(text, style="List Bullet")
                    bp.paragraph_format.space_after = Pt(1.5)

    if draft.education:
        add_section("Education")
        for edu in draft.education:
            degree_p = document.add_paragraph()
            degree_p.paragraph_format.space_before = Pt(3)
            degree_p.paragraph_format.space_after = Pt(1)
            degree_line = edu.degree + (f", {edu.field_of_study}" if edu.field_of_study else "")
            r = degree_p.add_run(degree_line)
            r.bold = True

            dates = _date_range(edu.start_date, edu.end_date)
            meta_parts = [p for p in [edu.institution, dates, f"Grade: {edu.grade}" if edu.grade else None] if p]
            if meta_parts:
                meta_p = document.add_paragraph()
                meta_p.paragraph_format.space_after = Pt(2)
                mr = meta_p.add_run(" | ".join(meta_parts))
                mr.font.size = Pt(9)
                mr.font.color.rgb = MUTED

    if draft.certifications:
        add_section("Certifications")
        for cert in draft.certifications:
            parts = [p for p in [cert.name, cert.issuer, cert.issue_date] if p]
            document.add_paragraph(" | ".join(parts), style="List Bullet")

    if draft.achievements:
        add_section("Achievements")
        for ach in draft.achievements:
            text = ach.title
            if ach.description:
                text += f" — {ach.description}"
            if ach.date:
                text += f" ({ach.date})"
            document.add_paragraph(text, style="List Bullet")

    buf = io.BytesIO()
    document.save(buf)
    return buf.getvalue()
