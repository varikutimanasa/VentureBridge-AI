"""Deterministic matching (design section 10). Pure functions, no AI, no database.

Inputs are duck-typed: an investor profile has industries, stages, locations, business_models,
ticket_min_inr, ticket_max_inr and risk_preference; a startup has industry, stage, location,
business_model, funding_needed_inr and budget_inr; a mentor has industries, stages, specializations.
"""

import math
import re
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal

INVESTOR_WEIGHTS = {"industry": 30, "stage": 20, "funding": 25, "location": 10, "business_model": 10, "risk": 5}
STAGE_ORDER = ("idea", "prototype", "mvp", "early_revenue", "growth")
STAGE_RISK = {"idea": 2, "prototype": 2, "mvp": 1, "early_revenue": 1, "growth": 0}  # 2 = high
RISK_LEVEL = {"low": 0, "medium": 1, "high": 2}
ANYWHERE = {"anywhere", "pan-india", "pan india", "panindia"}

# Weakest validation category -> mentoring function (design 10).
FUNCTION_MAP = {
    "problem_clarity": "product",
    "solution_feasibility": "technology",
    "target_market": "marketing",
    "competition": "sales",
    "differentiation": "product",
    "business_model": "finance",
    "scalability": "operations",
    "execution_risk": "operations",
}
TIE_ORDER = (
    "problem_clarity", "solution_feasibility", "target_market", "business_model",
    "competition", "differentiation", "scalability", "execution_risk",
)
MATCH_LABEL_INVESTOR = "Compatibility with your stated preferences. This is not a prediction of investment success."
MATCH_LABEL_MENTOR = "Fit with your startup's industry, stage and weakest area. This is not a prediction of mentoring success."


def round_half_up(x: float) -> int:
    return int(Decimal(str(round(x, 6))).quantize(Decimal(1), rounding=ROUND_HALF_UP))


def _norm(v: str) -> str:
    return v.strip().lower()


def _in_list(value: str, items) -> bool:
    return _norm(value) in {_norm(i) for i in (items or [])}


def _tokens(text: str) -> list[str]:
    return [t for t in re.split(r"[^a-z0-9]+", text.lower()) if t]


def has_preferences(inv) -> bool:
    """False when every interest list is empty, both ticket bounds are null and no risk preference is set."""
    return bool(
        inv.industries or inv.stages or inv.locations or inv.business_models
        or inv.ticket_min_inr is not None or inv.ticket_max_inr is not None or inv.risk_preference is not None
    )


def _stage_score(stage: str, stages) -> float:
    if not stages:
        return 0.0
    if _in_list(stage, stages):
        return 1.0
    if stage not in STAGE_ORDER:
        return 0.0
    idx = STAGE_ORDER.index(stage)
    for s in stages:
        s = _norm(s)
        if s in STAGE_ORDER and abs(STAGE_ORDER.index(s) - idx) == 1:
            return 0.5
    return 0.0


def _funding_score(need: int, tmin: int | None, tmax: int | None) -> float:
    if tmin is None and tmax is None:
        return 0.0
    lo = max(tmin, 1) if tmin is not None else 1
    hi = tmax
    if need >= lo and (hi is None or need <= hi):
        return 1.0
    bounds = [lo] + ([hi] if hi is not None else [])
    dist = min(abs(math.log10(need / b)) for b in bounds)
    return max(0.0, 1.0 - dist)


def _location_score(location: str, locations) -> float:
    st = _tokens(location)
    best = 0.0
    for loc in locations or []:
        if _norm(loc) in ANYWHERE:
            best = max(best, 0.7)
            continue
        lt = _tokens(loc)
        if not lt:
            continue
        n = len(lt)
        if any(st[i:i + n] == lt for i in range(len(st) - n + 1)):
            best = 1.0
    return best


def _risk_score(stage: str, pref: str | None) -> float:
    if pref is None or pref not in RISK_LEVEL or stage not in STAGE_RISK:
        return 0.0
    d = abs(STAGE_RISK[stage] - RISK_LEVEL[pref])
    return {0: 1.0, 1: 0.5}.get(d, 0.0)


@dataclass
class MatchResult:
    match_pct: int
    breakdown: dict
    match_reasons: list[str] = field(default_factory=list)


def investor_match(inv, startup) -> MatchResult | None:
    """Investor match %, or None when the investor has no preferences."""
    if inv is None or not has_preferences(inv):
        return None
    need = startup.funding_needed_inr or startup.budget_inr
    scores = {
        "industry": 1.0 if _in_list(startup.industry, inv.industries) else 0.0,
        "stage": _stage_score(startup.stage, inv.stages),
        "funding": _funding_score(need, inv.ticket_min_inr, inv.ticket_max_inr),
        "location": _location_score(startup.location, inv.locations),
        "business_model": 1.0 if _in_list(startup.business_model, inv.business_models) else 0.0,
        "risk": _risk_score(startup.stage, inv.risk_preference),
    }
    total = sum(INVESTOR_WEIGHTS[k] * v for k, v in scores.items())
    pct = max(0, min(100, round_half_up(total)))
    breakdown = {
        k: {"weight": INVESTOR_WEIGHTS[k], "score": round(v, 3), "points": round(INVESTOR_WEIGHTS[k] * v, 2)}
        for k, v in scores.items()
    }
    label = lambda v: v.replace("_", " ")  # noqa: E731
    texts = {
        "industry": f"Industry matches your interests: {label(startup.industry)}",
        "stage": f"Stage fits your preference: {label(startup.stage)}"
        if scores["stage"] == 1.0 else f"Stage is next to your preferred stages: {label(startup.stage)}",
        "funding": "Funding need is within your ticket range"
        if scores["funding"] == 1.0 else "Funding need is close to your ticket range",
        "location": "Location matches your preferred locations",
        "business_model": f"Business model matches your interests: {startup.business_model.upper()}",
        "risk": "Stage risk matches your risk preference"
        if scores["risk"] == 1.0 else "Stage risk is close to your risk preference",
    }
    reasons = [texts[k] + "." for k in INVESTOR_WEIGHTS if scores[k] > 0]
    return MatchResult(pct, breakdown, reasons)


def weakest_category(scores: dict | None) -> str | None:
    """Lowest validation score; ties broken in TIE_ORDER. None without scores."""
    if not scores:
        return None
    best = None
    for cat in TIE_ORDER:
        if cat in scores and (best is None or scores[cat] < scores[best]):
            best = cat
    return best


def mentor_match(mentor, startup, validation_scores: dict | None = None) -> int:
    """Mentor recommendation % (industry 50, stage 30, weakest-area function 20)."""
    total = 0
    if _in_list(startup.industry, mentor.industries):
        total += 50
    if _in_list(startup.stage, mentor.stages):
        total += 30
    weakest = weakest_category(validation_scores)
    if weakest is not None and _in_list(FUNCTION_MAP[weakest], mentor.specializations):
        total += 20
    return total
