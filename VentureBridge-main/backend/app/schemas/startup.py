import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.common import CleanStr, StrictModel

Industry = Literal[
    "agriculture", "fintech", "healthtech", "edtech", "ecommerce", "saas", "logistics",
    "cleantech", "food_beverage", "manufacturing", "consumer", "other",
]
BusinessModel = Literal["b2b", "b2c", "b2b2c", "marketplace", "saas", "d2c", "other"]
Stage = Literal["idea", "prototype", "mvp", "early_revenue", "growth"]
LaunchTimeline = Literal["within_3_months", "3_to_6_months", "6_to_12_months", "over_12_months", "already_launched"]

Name = Annotated[CleanStr, Field(min_length=2, max_length=80)]
Idea = Annotated[CleanStr, Field(min_length=30, max_length=2000)]
Audience = Annotated[CleanStr, Field(min_length=10, max_length=500)]
Location = Annotated[CleanStr, Field(min_length=2, max_length=100)]
LongText = Annotated[CleanStr, Field(min_length=20, max_length=1000)]
ShortText = Annotated[CleanStr, Field(min_length=10, max_length=500)]
Budget = Annotated[int, Field(ge=10_000, le=1_000_000_000, strict=False)]
TeamSize = Annotated[int, Field(ge=1, le=10_000, strict=False)]
Resources = Annotated[CleanStr, Field(max_length=1000)]
Evidence = Annotated[CleanStr, Field(max_length=1500)]

OPTIONAL_TEXT = ("available_resources", "evidence_notes")
NULLABLE = ("funding_needed_inr", "available_resources", "evidence_notes")


class _Optionals(StrictModel):
    @field_validator(*OPTIONAL_TEXT, mode="before", check_fields=False)
    @classmethod
    def _blank_to_none(cls, v):
        if isinstance(v, str) and not v.strip():
            return None
        return v


class StartupCreate(_Optionals):
    name: Name
    idea: Idea
    industry: Industry
    target_audience: Audience
    location: Location
    business_model: BusinessModel
    stage: Stage
    problem: LongText
    solution: LongText
    unique_value_proposition: ShortText
    revenue_model: ShortText
    budget_inr: Budget
    funding_needed_inr: Budget | None = None
    team_size: TeamSize
    available_resources: Resources | None = None
    launch_timeline: LaunchTimeline
    evidence_notes: Evidence | None = None


class StartupUpdate(_Optionals):
    name: Name | None = None
    idea: Idea | None = None
    industry: Industry | None = None
    target_audience: Audience | None = None
    location: Location | None = None
    business_model: BusinessModel | None = None
    stage: Stage | None = None
    problem: LongText | None = None
    solution: LongText | None = None
    unique_value_proposition: ShortText | None = None
    revenue_model: ShortText | None = None
    budget_inr: Budget | None = None
    funding_needed_inr: Budget | None = None
    team_size: TeamSize | None = None
    available_resources: Resources | None = None
    launch_timeline: LaunchTimeline | None = None
    evidence_notes: Evidence | None = None

    @model_validator(mode="after")
    def _non_empty(self):
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        for f in self.model_fields_set:
            if f not in NULLABLE and getattr(self, f) is None:
                raise ValueError(f"{f} cannot be null.")
        return self


class ReportSummary(BaseModel):
    generated_at: datetime
    is_mock: bool
    is_stale: bool


class StartupOut(BaseModel):
    id: uuid.UUID
    name: str
    idea: str
    industry: str
    target_audience: str
    location: str
    business_model: str
    stage: str
    problem: str
    solution: str
    unique_value_proposition: str
    revenue_model: str
    budget_inr: int
    funding_needed_inr: int | None
    team_size: int
    available_resources: str | None
    launch_timeline: str
    evidence_notes: str | None
    visibility: str
    shared_sections: list[str]
    input_version: int
    is_demo: bool
    created_at: datetime
    updated_at: datetime


class StartupDetail(StartupOut):
    reports: dict[str, ReportSummary]


class StartupListItem(StartupOut):
    overall_score: int | None = None
    reports: dict[str, ReportSummary]
