from dataclasses import asdict, dataclass, field
from typing import Protocol

from pydantic import BaseModel

from app.core.config import settings


@dataclass(frozen=True)
class StartupContext:
    """Startup fields sent to the AI (everything except visibility and sharing). Never carries email or user id."""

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
    team_size: int
    launch_timeline: str
    funding_needed_inr: int | None = None
    available_resources: str | None = None
    evidence_notes: str | None = None
    # Later kinds only: stored validation scores and recommendation.
    validation_scores: dict | None = field(default=None)
    validation_recommendation: str | None = None
    # business_plan only: computed totals of a stored cost estimate (design 8.7), else omitted.
    cost_totals: dict | None = None

    def prompt_dict(self) -> dict:
        return {k: v for k, v in asdict(self).items() if v is not None}


class AIProvider(Protocol):
    name: str
    is_mock: bool

    def generate(self, kind: str, ctx: StartupContext, deadline: float) -> BaseModel: ...


def ai_mode() -> str:
    return "gemini" if settings.GEMINI_API_KEY.strip() else "mock"


def get_provider() -> AIProvider:
    if ai_mode() == "gemini":
        from app.services.ai.gemini import GeminiProvider

        return GeminiProvider()
    from app.services.ai.mock import MockProvider

    return MockProvider()
