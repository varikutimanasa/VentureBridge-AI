"""One PDF builder per AI kind. Input is the stored (enriched) content dict.

Phase 1 holds the validation builder only; later phases add their kinds.
"""

from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.platypus import ListFlowable, ListItem, Spacer, Table, TableStyle

from app.services.pdf.base import CELL, CELL_B, H2, LINE, SMALL, build_report, p, rs, table
from app.services.startups import effective_plan

CATEGORY_LABELS = {
    "problem_clarity": "Problem clarity",
    "solution_feasibility": "Solution feasibility",
    "target_market": "Target market",
    "competition": "Competition",
    "differentiation": "Differentiation",
    "business_model": "Business model",
    "scalability": "Scalability",
    "execution_risk": "Execution risk",
}
BASIS = {"founder_provided": "Founder-provided", "ai_assumption": "AI assumption"}
TITLES = {
    "validation": "Idea Validation Report",
    "swot": "SWOT Analysis Report",
    "market": "Market Analysis Report",
    "competitors": "Competitor Analysis Report",
    "marketing": "Marketing Strategy Report",
    "business_plan": "Business Plan",
    "cost": "Cost Estimate Report",
}


def bullets(items) -> ListFlowable:
    return ListFlowable([ListItem(p(i), leftIndent=10) for i in items], bulletType="bullet", start="-", leftIndent=10)


def _validation(c: dict) -> list:
    weights = (c.get("methodology") or {}).get("weights", {})
    rows = [["Category", "Weight", "Score /10", "Basis", "Rationale"]]
    for k, label in CATEGORY_LABELS.items():
        d = c["scores"][k]
        rows.append([label, f"{weights.get(k, '-')}%", f"{d['score']:.1f}", BASIS.get(d["basis"], d["basis"]), d["rationale"]])
    return [
        p(f"Overall score: {c.get('overall', '-')}/100", H2),
        p(c.get("recommendation", "")),
        Spacer(1, 6),
        table(rows, col_widths=[30 * mm, 15 * mm, 17 * mm, 28 * mm, None]),
        p("Methodology", H2),
        p(
            "Overall = sum of (weight x score) / 10, rounded half-up, with each score first rounded to one decimal. "
            f"Evidence level: {c.get('evidence_level', 'low')}."
        ),
        p("Scores are AI judgments from the information you entered. They are not verified market data and do not predict startup success."),
        p("Strengths", H2), bullets(c.get("strengths", [])),
        p("Weaknesses", H2), bullets(c.get("weaknesses", [])),
        p("Opportunities", H2), bullets(c.get("opportunities", [])),
        p("Risks", H2), bullets(c.get("risks", [])),
        p("Recommended improvements", H2), bullets(c.get("recommended_improvements", [])),
        p("Next steps", H2), bullets(c.get("next_steps", [])),
        p("AI assumptions", H2), bullets(c.get("assumptions", [])),
        p("Evidence gaps", H2), bullets(c.get("evidence_gaps", [])),
        p("Summary", H2), p(c.get("narrative", "")),
    ]


def _points(items) -> list[str]:
    return [f"{i['point']}: {i['detail']}" for i in items]


def _swot(c: dict, extras: dict) -> list:
    ex = c.get("explanation", {})
    quads = [("strengths", "Strengths"), ("weaknesses", "Weaknesses"), ("opportunities", "Opportunities"), ("threats", "Threats")]
    cells = []
    for key, label in quads:
        cells.append([p(label, H2), bullets(_points(c.get(key, []))), p(ex.get(key, ""), SMALL)])
    grid = Table([[cells[0], cells[1]], [cells[2], cells[3]]], colWidths=[87 * mm, 87 * mm])
    grid.setStyle(TableStyle([
        ("GRID", (0, 0), (-1, -1), 0.5, LINE), ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("BACKGROUND", (0, 0), (0, 0), colors.HexColor("#F0FDF4")), ("BACKGROUND", (1, 0), (1, 0), colors.HexColor("#FFFBEB")),
        ("BACKGROUND", (0, 1), (0, 1), colors.HexColor("#EFF6FF")), ("BACKGROUND", (1, 1), (1, 1), colors.HexColor("#FEF2F2")),
    ]))
    return [grid]


STATUS = {
    "founder_provided": "Founder-provided", "ai_estimate": "AI estimate", "missing_information": "Missing information",
    "insufficient_information": "Insufficient information",
}


def _sizing(label: str, d: dict) -> list:
    if d.get("value_inr") is None:
        return [p(f"{label}: Insufficient information", H2), p("No figure can be supported from the information provided.")]
    return [
        p(f"{label}: {rs(d['value_inr'])} ({STATUS.get(d['status'], d['status'])})", H2),
        p(d.get("basis") or ""),
        bullets(d.get("assumptions", [])),
    ]


def _market(c: dict, extras: dict) -> list:
    d = c.get("market_demand", {})
    out = [
        p(c.get("sources_note", ""), SMALL),
        p("Target market", H2), p(c.get("target_market", "")),
        p("Customer segments", H2),
        table([["Segment", "Description", "Status"]] + [[s["segment"], s["description"], STATUS.get(s["status"], s["status"])] for s in c.get("customer_segments", [])],
              col_widths=[38 * mm, None, 32 * mm]),
        p(f"Market demand: {d.get('level', '-')} ({STATUS.get(d.get('status', ''), '')})", H2), p(d.get("summary", "")),
        p("Industry trends", H2),
        bullets([f"{t['trend']} [{STATUS.get(t['status'], t['status'])}]" for t in c.get("industry_trends", [])]),
    ]
    for key, label in (("market_opportunities", "Market opportunities"), ("entry_barriers", "Entry barriers"),
                       ("customer_pain_points", "Customer pain points"), ("growth_opportunities", "Growth opportunities")):
        out += [p(label + " [AI estimate]", H2), bullets(c.get(key, []))]
    out += _sizing("TAM", c.get("tam", {})) + _sizing("SAM", c.get("sam", {})) + _sizing("SOM", c.get("som", {}))
    if c.get("missing_information"):
        out += [p("Missing information", H2), bullets(c["missing_information"])]
    out.append(p(c.get("disclaimer", ""), SMALL))
    return out


def _competitors(c: dict, extras: dict) -> list:
    rows = [["Type", "Industry", "Audience", "Model", "Strengths", "Weaknesses", "Opportunity", "Threat"]]
    for x in c.get("competitors", []):
        rows.append([
            x["name_or_type"], x["industry"], x["target_audience"], x["business_model"], "; ".join(x["strengths"]),
            "; ".join(x["weaknesses"]), x["differentiation_opportunity"], x["threat_level"],
        ])
    return [
        p(c.get("verification_notice", ""), H2),
        table(rows, col_widths=[24 * mm, 20 * mm, 22 * mm, 22 * mm, 24 * mm, 24 * mm, 26 * mm, 12 * mm]),
        p("White space", H2), bullets(c.get("white_space", [])),
    ]


STRATEGY_LABELS = (
    ("target_audience_strategy", "Target audience strategy"), ("brand_positioning", "Brand positioning"),
    ("customer_acquisition", "Customer acquisition"), ("digital_marketing", "Digital marketing"),
    ("social_media", "Social media"), ("content_marketing", "Content marketing"), ("growth_strategy", "Growth strategy"),
)


def _marketing(c: dict, extras: dict) -> list:
    done = set(extras.get("completed_task_ids") or [])
    out: list = []
    for key, label in STRATEGY_LABELS:
        s = c.get(key, {})
        out += [p(label, H2), p(s.get("summary", "")), bullets(s.get("actions", []))]
    pr = c.get("pricing_strategy", {})
    out += [
        p("Pricing strategy", H2), p(pr.get("model", "")),
        table([["Tier", "Price", "Notes"]] + [[t["name"], rs(t["price_inr"]), t["notes"]] for t in pr.get("tiers", [])], col_widths=[35 * mm, 30 * mm, None]),
        p(pr.get("rationale", "")),
        p("Acquisition channels", H2),
        table([["Channel", "Tactic", "Estimated CAC"]] + [[x["channel"], x["tactic"], rs(x["est_cac_inr"]) if x.get("est_cac_inr") is not None else "Not estimated"] for x in c.get("acquisition_channels", [])],
              col_widths=[35 * mm, None, 32 * mm]),
        p("30-day action plan", H2),
    ]
    total = marked = 0
    for w in c.get("action_plan_30d", []):
        out.append(p(f"Week {w['week']} ({w['day_range']}): {w['theme']}", CELL_B))
        for t in w["tasks"]:
            total += 1
            ok = t["id"] in done
            marked += 1 if ok else 0
            out.append(p(("[x] " if ok else "[ ] ") + t["text"], CELL))
        out.append(Spacer(1, 4))
    out.append(p(f"Completed {marked} of {total} tasks.", SMALL))
    return out


PLAN_LABELS = (
    ("executive_summary", "Executive summary"), ("problem_statement", "Problem statement"),
    ("proposed_solution", "Proposed solution"), ("market_opportunity", "Market opportunity"),
    ("target_customers", "Target customers"), ("competitor_analysis", "Competitor analysis"),
    ("revenue_model", "Revenue model"), ("marketing_strategy", "Marketing strategy"),
    ("operational_plan", "Operational plan"), ("financial_assumptions", "Financial assumptions"),
    ("funding_requirements", "Funding requirements"), ("risk_analysis", "Risk analysis"),
    ("growth_roadmap", "Growth roadmap"),
)


def _business_plan(c: dict, extras: dict) -> list:
    text = effective_plan(c, extras.get("edited_sections"))  # edited text wins over the AI text
    out: list = []
    if extras.get("edited_sections"):
        out.append(p("This plan includes sections edited by the founder.", SMALL))
    for key, label in PLAN_LABELS:
        out.append(p(label, H2))
        out += [p(line) for line in text[key].splitlines() if line.strip()]
    out += [
        p("Financial projection (estimate)", H2),
        table([["Period", "Revenue", "Costs"]] + [[x["period"], rs(x["revenue_inr"]), rs(x["costs_inr"])] for x in c.get("financial_projection", [])],
              col_widths=[30 * mm, 45 * mm, 45 * mm]),
    ]
    return out


def _cost(c: dict, extras: dict) -> list:
    rows = [["Category", "One-time", "Monthly", "Note"]]
    for i in c.get("line_items", []):
        rows.append([i["category"], rs(i["one_time_inr"]), rs(i["monthly_inr"]), i["note"]])
    gap = c.get("budget_gap_inr", 0)
    return [
        table(rows, col_widths=[45 * mm, 28 * mm, 28 * mm, None]),
        p("Totals", H2),
        table([
            ["Item", "Amount"],
            ["Total one-time", rs(c.get("total_one_time", 0))],
            ["Monthly run rate", rs(c.get("monthly_run_rate", 0))],
            ["Recurring cost over 12 months", rs(c.get("total_monthly_year1", 0))],
            ["First-year total", rs(c.get("total_year1", 0))],
            ["Stated budget", rs(c.get("budget_inr", 0))],
            ["Shortfall against budget" if gap > 0 else "Headroom against budget", rs(abs(gap))],
        ], col_widths=[80 * mm, 45 * mm]),
        p(f"Runway at the stated budget: about {c.get('runway_months', '-')} months. All figures are AI estimates.", SMALL),
    ]


BUILDERS = {
    "validation": lambda c, e: _validation(c),
    "swot": _swot, "market": _market, "competitors": _competitors,
    "marketing": _marketing, "business_plan": _business_plan, "cost": _cost,
}


def build_pdf(kind: str, startup_name: str, content: dict, is_mock: bool, extras: dict | None = None) -> bytes:
    """extras: completed_task_ids (marketing) or edited_sections (business_plan)."""
    return build_report(TITLES[kind], startup_name, BUILDERS[kind](content, extras or {}), is_mock)
