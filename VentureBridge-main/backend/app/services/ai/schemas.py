"""Pydantic output schemas for AI kinds (design section 8.7).

Phase 1: validation. Phase 2: swot, market, competitors, marketing, business_plan, cost.
"""

import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.reports import available_kinds
from app.services.scoring import quantize_1dp

S = Annotated[str, Field(min_length=1, max_length=600)]


def L(item, lo: int = 1, hi: int = 8):
    return Annotated[list[item], Field(min_length=lo, max_length=hi)]


class _M(BaseModel):
    model_config = ConfigDict(extra="forbid")


# ---- validation ----
class CategoryScore(_M):
    score: float = Field(ge=0, le=10)
    rationale: S
    basis: Literal["founder_provided", "ai_assumption"]

    @field_validator("score")
    @classmethod
    def _q(cls, v: float) -> float:
        return float(quantize_1dp(v))


class Scores(_M):
    problem_clarity: CategoryScore
    solution_feasibility: CategoryScore
    target_market: CategoryScore
    competition: CategoryScore
    differentiation: CategoryScore
    business_model: CategoryScore
    scalability: CategoryScore
    execution_risk: CategoryScore


class ValidationOut(_M):
    scores: Scores
    strengths: L(S, 3, 6)
    weaknesses: L(S, 3, 6)
    opportunities: L(S, 3, 6)
    risks: L(S, 3, 6)
    recommended_improvements: L(S, 3, 6)
    next_steps: L(S, 3, 6)
    assumptions: L(S)
    evidence_gaps: L(S)
    narrative: Annotated[str, Field(min_length=1, max_length=1500)]


T120 = Annotated[str, Field(min_length=1, max_length=120)]
T200 = Annotated[str, Field(min_length=1, max_length=200)]
T300 = Annotated[str, Field(min_length=1, max_length=300)]


# ---- swot ----
class SwotPoint(_M):
    point: T120
    detail: S


class SwotExplanation(_M):
    strengths: T300
    weaknesses: T300
    opportunities: T300
    threats: T300


class SwotOut(_M):
    strengths: L(SwotPoint, 3, 6)
    weaknesses: L(SwotPoint, 3, 6)
    opportunities: L(SwotPoint, 3, 6)
    threats: L(SwotPoint, 3, 6)
    explanation: SwotExplanation


# ---- market ----
ItemStatus = Literal["founder_provided", "ai_estimate", "missing_information"]


class Segment(_M):
    segment: S
    description: S
    status: ItemStatus


class Demand(_M):
    summary: S
    level: Literal["low", "medium", "high"]
    status: ItemStatus


class Trend(_M):
    trend: S
    status: ItemStatus


class Sizing(_M):
    value_inr: int | None = Field(default=None, ge=0, le=10**15)
    basis: S | None = None
    assumptions: Annotated[list[S], Field(max_length=4)] = []
    status: Literal["ai_estimate", "insufficient_information"]

    @model_validator(mode="after")
    def _consistent(self):
        if self.value_inr is None:
            if self.status != "insufficient_information":
                raise ValueError("a null value must have status insufficient_information")
        else:
            if not self.basis or not self.assumptions:
                raise ValueError("a figure needs a basis and at least one assumption")
            if self.status != "ai_estimate":
                raise ValueError("a figure must have status ai_estimate")
        return self


class MarketOut(_M):
    target_market: S
    customer_segments: L(Segment, 2, 6)
    market_demand: Demand
    industry_trends: L(Trend, 3, 6)
    market_opportunities: L(S, 3, 6)
    entry_barriers: L(S, 3, 6)
    customer_pain_points: L(S, 3, 6)
    growth_opportunities: L(S, 3, 6)
    tam: Sizing
    sam: Sizing
    som: Sizing
    missing_information: L(S, 0, 8)

    @model_validator(mode="after")
    def _funnel_order(self):
        vals = [x.value_inr for x in (self.tam, self.sam, self.som) if x.value_inr is not None]
        if len(vals) == 3 and not (vals[0] >= vals[1] >= vals[2]):
            raise ValueError("tam >= sam >= som must hold")
        if len(vals) == 2:
            if self.tam.value_inr is not None and self.sam.value_inr is not None and self.tam.value_inr < self.sam.value_inr:
                raise ValueError("tam >= sam must hold")
            if self.sam.value_inr is not None and self.som.value_inr is not None and self.sam.value_inr < self.som.value_inr:
                raise ValueError("sam >= som must hold")
        return self


# ---- competitors ----
_GUARD = re.compile(
    r"%|\u20b9|\$|\bRs\b|\bcrores?\b|\blakhs?\b|\bmillions?\b|\bbillions?\b|market\s+share|revenue\s+of|\busers\b",
    re.IGNORECASE,
)


def competitor_guard(value) -> str | None:
    """Return the first offending text in a competitor payload, else None (best-effort heuristic)."""
    if isinstance(value, str):
        m = _GUARD.search(value)
        return m.group(0) if m else None
    if isinstance(value, dict):
        for v in value.values():
            hit = competitor_guard(v)
            if hit:
                return hit
    if isinstance(value, list):
        for v in value:
            hit = competitor_guard(v)
            if hit:
                return hit
    return None


class Competitor(_M):
    name_or_type: T120
    industry: T120
    target_audience: S
    business_model: S
    strengths: L(S, 1, 4)
    weaknesses: L(S, 1, 4)
    differentiation_opportunity: S
    threat_level: Literal["low", "medium", "high"]


class CompetitorsOut(_M):
    competitors: L(Competitor, 3, 6)
    white_space: L(S, 1, 6)

    @model_validator(mode="after")
    def _no_unsupported_claims(self):
        hit = competitor_guard(self.model_dump())
        if hit:
            raise ValueError(f"competitor text must not contain figures or unsupported claims (found {hit!r})")
        return self


# ---- marketing ----
class Strategy(_M):
    summary: S
    actions: L(T200, 2, 6)


class Tier(_M):
    name: T120
    price_inr: int = Field(ge=0, le=10**9)
    notes: S


class Pricing(_M):
    model: S
    tiers: L(Tier, 1, 5)
    rationale: S


class Channel(_M):
    channel: T120
    tactic: S
    est_cac_inr: int | None = Field(default=None, ge=0, le=10**7)


class Week(_M):
    week: int = Field(ge=1, le=4)
    day_range: Annotated[str, Field(min_length=1, max_length=20)]
    theme: T120
    tasks: L(T200, 3, 6)


class MarketingOut(_M):
    target_audience_strategy: Strategy
    brand_positioning: Strategy
    customer_acquisition: Strategy
    digital_marketing: Strategy
    social_media: Strategy
    content_marketing: Strategy
    growth_strategy: Strategy
    pricing_strategy: Pricing
    acquisition_channels: L(Channel, 2, 6)
    action_plan_30d: L(Week, 4, 4)

    @model_validator(mode="after")
    def _weeks(self):
        if [w.week for w in self.action_plan_30d] != [1, 2, 3, 4]:
            raise ValueError("action_plan_30d must hold weeks 1 to 4 in order")
        return self


# ---- business plan ----
PLAN_KEYS = (
    "executive_summary", "problem_statement", "proposed_solution", "market_opportunity", "target_customers",
    "competitor_analysis", "revenue_model", "marketing_strategy", "operational_plan", "financial_assumptions",
    "funding_requirements", "risk_analysis", "growth_roadmap",
)
PlanText = Annotated[str, Field(min_length=1, max_length=1500)]


class Projection(_M):
    period: Literal["Y1", "Y2", "Y3"]
    revenue_inr: int = Field(ge=0, le=10**13)
    costs_inr: int = Field(ge=0, le=10**13)


class BusinessPlanOut(_M):
    executive_summary: PlanText
    problem_statement: PlanText
    proposed_solution: PlanText
    market_opportunity: PlanText
    target_customers: PlanText
    competitor_analysis: PlanText
    revenue_model: PlanText
    marketing_strategy: PlanText
    operational_plan: PlanText
    financial_assumptions: PlanText
    funding_requirements: PlanText
    risk_analysis: PlanText
    growth_roadmap: PlanText
    financial_projection: L(Projection, 3, 3)

    @model_validator(mode="after")
    def _periods(self):
        if [p.period for p in self.financial_projection] != ["Y1", "Y2", "Y3"]:
            raise ValueError("financial_projection must hold Y1, Y2, Y3 in order")
        return self


# ---- cost ----
class LineItem(_M):
    category: T120
    one_time_inr: int = Field(ge=0, le=10**10)
    monthly_inr: int = Field(ge=0, le=10**10)
    note: S


class CostOut(_M):
    line_items: L(LineItem, 4, 10)
    runway_months: int = Field(ge=0, le=120)


# ---- roadmap (Phase 4; stored in startup_milestones, not in a report table) ----
ROADMAP_STAGES = (
    "idea_validation", "customer_research", "market_research", "mvp_development",
    "product_testing", "marketing_launch", "customer_acquisition", "investor_preparation",
)


class RoadmapStage(_M):
    stage: Literal[
        "idea_validation", "customer_research", "market_research", "mvp_development",
        "product_testing", "marketing_launch", "customer_acquisition", "investor_preparation",
    ]
    title: T120
    description: Annotated[str, Field(min_length=1, max_length=500)]
    target_offset_days: int = Field(ge=1, le=730)
    tasks: L(T200, 3, 6)


class RoadmapOut(_M):
    stages: L(RoadmapStage, 8, 8)

    @model_validator(mode="after")
    def _order(self):
        if tuple(s.stage for s in self.stages) != ROADMAP_STAGES:
            raise ValueError("stages must hold the eight roadmap stages in the fixed order")
        days = [s.target_offset_days for s in self.stages]
        if any(b < a for a, b in zip(days, days[1:])):
            raise ValueError("target_offset_days must not decrease")
        return self


SCHEMAS: dict[str, type[BaseModel]] = {
    "roadmap": RoadmapOut,
    "validation": ValidationOut,
    "swot": SwotOut,
    "market": MarketOut,
    "competitors": CompetitorsOut,
    "marketing": MarketingOut,
    "business_plan": BusinessPlanOut,
    "cost": CostOut,
}

AI_KINDS = available_kinds()
