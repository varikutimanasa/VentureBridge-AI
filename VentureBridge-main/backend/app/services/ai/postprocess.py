"""Server-computed fields stored next to AI content (design sections 8 and 10)."""

from app.services import scoring

METHODOLOGY_NOTE = (
    "Scores are AI judgments from the information you entered. They are not verified market data "
    "and do not predict startup success."
)


MARKET_DISCLAIMER = "AI-generated estimate, not verified market data."
SOURCES_NOTE = "No external sources were consulted. Verify every figure before relying on it."
VERIFICATION_NOTICE = "Competitor research requires verification. These are competitor types, not researched companies."


def enrich(kind: str, content: dict, budget_inr: int, evidence_notes: str | None) -> dict:
    out = dict(content)
    if kind == "validation":
        scores = {d: out["scores"][d]["score"] for d in scoring.DIMENSIONS}
        overall = scoring.overall(scores)
        out["overall"] = overall
        out["recommendation"] = scoring.recommendation(overall)
        out["evidence_level"] = scoring.evidence_level(evidence_notes)
        out["methodology"] = {
            "weights": scoring.weights_public(),
            "formula": "overall = round_half_up(sum(weight x score) / 10), each score first rounded to 1 decimal",
            "note": METHODOLOGY_NOTE,
        }
    elif kind == "market":
        out["disclaimer"] = MARKET_DISCLAIMER
        out["sources"] = []
        out["sources_note"] = SOURCES_NOTE
    elif kind == "competitors":
        out["verification_notice"] = VERIFICATION_NOTICE
    elif kind == "marketing":
        weeks = []
        for w in out["action_plan_30d"]:
            weeks.append({**w, "tasks": [{"id": f"w{w['week']}t{n}", "text": t} for n, t in enumerate(w["tasks"], 1)]})
        out["action_plan_30d"] = weeks
    elif kind == "cost":
        out.update(cost_totals(out["line_items"], budget_inr))
    return out


def cost_totals(line_items: list[dict], budget_inr: int) -> dict:
    """Server-computed cost totals (design 8.7). total_monthly_year1 is twelve months of recurring cost."""
    one_time = sum(int(i["one_time_inr"]) for i in line_items)
    monthly = sum(int(i["monthly_inr"]) for i in line_items)
    monthly_year1 = monthly * 12
    total_year1 = one_time + monthly_year1
    return {
        "total_one_time": one_time,
        "monthly_run_rate": monthly,
        "total_monthly_year1": monthly_year1,
        "total_year1": total_year1,
        "budget_inr": budget_inr,
        "budget_gap_inr": total_year1 - budget_inr,  # positive = shortfall, negative = headroom
    }
