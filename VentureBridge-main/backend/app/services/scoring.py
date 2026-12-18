"""Validation scoring (design section 10). Pure functions."""

from decimal import ROUND_HALF_UP, Decimal

# Integer weights, sum 100. Order is the display and tie-break order.
WEIGHTS: dict[str, int] = {
    "problem_clarity": 15,
    "solution_feasibility": 15,
    "target_market": 15,
    "business_model": 15,
    "competition": 10,
    "differentiation": 10,
    "scalability": 10,
    "execution_risk": 10,
}
DIMENSIONS = tuple(WEIGHTS)

BANDS = (
    (75, "Strong potential: proceed to build and test"),
    (60, "Promising: refine assumptions, then proceed"),
    (45, "Needs validation: gather customer evidence before investing"),
    (0, "High risk: reconsider scope or pivot"),
)

EVIDENCE_MEDIUM_MIN_CHARS = 200


def quantize_1dp(value: float | Decimal | str) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)


def round_half_up(value: Decimal | float) -> int:
    return int(Decimal(str(value)).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def overall(scores: dict[str, float]) -> int:
    """round_half_up(sum(weight_i * score_i / 10)) with each score first quantized to 1 dp."""
    total = sum((Decimal(WEIGHTS[d]) * quantize_1dp(scores[d]) for d in DIMENSIONS), Decimal("0"))
    return max(0, min(100, round_half_up(total / Decimal(10))))


def recommendation(score: int) -> str:
    for floor, text in BANDS:
        if score >= floor:
            return text
    return BANDS[-1][1]


def evidence_level(evidence_notes: str | None) -> str:
    """'low' when evidence notes are empty or under 200 characters, else 'medium'. Never 'high'."""
    if evidence_notes and len(evidence_notes.strip()) >= EVIDENCE_MEDIUM_MIN_CHARS:
        return "medium"
    return "low"


def weights_public() -> dict[str, int]:
    return dict(WEIGHTS)
