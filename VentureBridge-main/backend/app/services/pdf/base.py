"""ReportLab report base (design section 11). Light header, disclaimer on every page."""

import io
import re
from datetime import datetime, timezone
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

AI_LABEL = "AI-generated estimate, not verified market data"
BRAND = colors.HexColor("#2563EB")
INK = colors.HexColor("#111827")
MUTED = colors.HexColor("#64748B")
LINE = colors.HexColor("#E2E8F0")
SURFACE = colors.HexColor("#F8FAFC")
SOFTBLUE = colors.HexColor("#EFF6FF")

_styles = getSampleStyleSheet()
H1 = ParagraphStyle("vbH1", parent=_styles["Heading1"], fontName="Helvetica-Bold", fontSize=18, textColor=INK, spaceAfter=4)
H2 = ParagraphStyle("vbH2", parent=_styles["Heading2"], fontName="Helvetica-Bold", fontSize=13, textColor=INK, spaceBefore=10, spaceAfter=4)
BODY = ParagraphStyle("vbBody", parent=_styles["BodyText"], fontName="Helvetica", fontSize=10, leading=14, textColor=INK, alignment=TA_LEFT)
SMALL = ParagraphStyle("vbSmall", parent=BODY, fontSize=8.5, leading=11, textColor=MUTED)
CELL = ParagraphStyle("vbCell", parent=BODY, fontSize=9, leading=12)
CELL_B = ParagraphStyle("vbCellB", parent=CELL, fontName="Helvetica-Bold")


def sanitize(text) -> str:
    """Replace the rupee sign, then any non-Latin-1 character, then escape markup."""
    s = "" if text is None else str(text)
    s = s.replace("\u20b9", "Rs ")
    s = "".join(ch if ord(ch) < 256 else "?" for ch in s)
    return escape(s)


def p(text, style=BODY) -> Paragraph:
    return Paragraph(sanitize(text), style)


def rs(amount: int | float) -> str:
    n = int(round(amount))
    neg = n < 0
    s = str(abs(n))
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        s = ",".join(groups) + "," + tail
    return ("-" if neg else "") + "Rs " + s


def table(rows: list[list], col_widths=None, header=True) -> Table:
    data = [[c if not isinstance(c, str) else p(c, CELL_B if (header and i == 0) else CELL) for c in r] for i, r in enumerate(rows)]
    t = Table(data, colWidths=col_widths, repeatRows=1 if header else 0)
    style = [
        ("GRID", (0, 0), (-1, -1), 0.5, LINE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]
    if header:
        style.append(("BACKGROUND", (0, 0), (-1, 0), SOFTBLUE))
    t.setStyle(TableStyle(style))
    return t


def slugify(name: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", (name or "").lower()).strip("-")
    return slug[:60] or "startup"


def build_report(title: str, startup_name: str, sections: list, is_mock: bool) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=26 * mm, bottomMargin=20 * mm,
        title=sanitize(f"{startup_name} - {title}"), author="VentureBridge AI",
    )
    generated = datetime.now(timezone.utc).strftime("%d %b %Y")

    def decorate(canvas, d):
        w, h = A4
        canvas.saveState()
        canvas.setFillColor(colors.white)
        canvas.rect(0, h - 18 * mm, w, 18 * mm, stroke=0, fill=1)
        canvas.setStrokeColor(BRAND)
        canvas.setLineWidth(2)
        canvas.line(18 * mm, h - 18 * mm, w - 18 * mm, h - 18 * mm)
        canvas.setFillColor(INK)
        canvas.setFont("Helvetica-Bold", 10)
        canvas.drawString(18 * mm, h - 12 * mm, "VentureBridge AI")
        canvas.setFillColor(MUTED)
        canvas.setFont("Helvetica", 8.5)
        canvas.drawRightString(w - 18 * mm, h - 12 * mm, AI_LABEL)
        canvas.setStrokeColor(LINE)
        canvas.setLineWidth(0.5)
        canvas.line(18 * mm, 14 * mm, w - 18 * mm, 14 * mm)
        canvas.drawString(18 * mm, 9 * mm, AI_LABEL + (" | Demo mode: mock AI output" if is_mock else ""))
        canvas.drawRightString(w - 18 * mm, 9 * mm, f"Page {d.page}")
        canvas.restoreState()

    story = [
        p(title, H1),
        p(f"{startup_name} | Generated {generated}", SMALL),
        Spacer(1, 4),
    ]
    if is_mock:
        story.append(p("Demo output: this report was generated from a built-in template, not the live AI model. Regenerate it in the app for a live analysis.", SMALL))
    story.append(p(AI_LABEL + ". Scores and figures are AI judgments from founder-provided information.", SMALL))
    story.append(Spacer(1, 8))
    story.extend(sections)
    doc.build(story, onFirstPage=decorate, onLaterPages=decorate)
    return buf.getvalue()
