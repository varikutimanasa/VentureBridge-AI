import uuid

from sqlalchemy import BigInteger, Boolean, CheckConstraint, ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdMixin, TimestampMixin

INDUSTRIES = (
    "agriculture", "fintech", "healthtech", "edtech", "ecommerce", "saas", "logistics",
    "cleantech", "food_beverage", "manufacturing", "consumer", "other",
)
BUSINESS_MODELS = ("b2b", "b2c", "b2b2c", "marketplace", "saas", "d2c", "other")
STAGES = ("idea", "prototype", "mvp", "early_revenue", "growth")
LAUNCH_TIMELINES = ("within_3_months", "3_to_6_months", "6_to_12_months", "over_12_months", "already_launched")
VISIBILITIES = ("private", "discoverable")
SECTION_KEYS = ("validation", "swot", "market", "competitors", "marketing", "business_plan", "cost")

# Fields whose change bumps input_version (staleness, design section 3).
VERSIONED_FIELDS = (
    "idea", "industry", "target_audience", "location", "business_model", "stage", "problem", "solution",
    "unique_value_proposition", "revenue_model", "budget_inr", "funding_needed_inr", "team_size",
    "available_resources", "launch_timeline", "evidence_notes",
)


def _in(col: str, values) -> str:
    return f"{col} IN (" + ",".join(f"'{v}'" for v in values) + ")"


class Startup(IdMixin, TimestampMixin, Base):
    """No relationship() to any model created after 0001; cascades rely on ON DELETE CASCADE."""

    __tablename__ = "startups"
    __table_args__ = (
        UniqueConstraint("owner_id", "name", name="uq_startups_owner_name"),
        Index("ix_startups_owner_id", "owner_id"),
        Index("ix_startups_visibility_industry", "visibility", "industry"),
        CheckConstraint("budget_inr BETWEEN 10000 AND 1000000000", name="ck_startups_budget"),
        CheckConstraint(
            "funding_needed_inr IS NULL OR funding_needed_inr BETWEEN 10000 AND 1000000000", name="ck_startups_funding"
        ),
        CheckConstraint("team_size BETWEEN 1 AND 10000", name="ck_startups_team_size"),
        CheckConstraint(_in("industry", INDUSTRIES), name="ck_startups_industry"),
        CheckConstraint(_in("business_model", BUSINESS_MODELS), name="ck_startups_business_model"),
        CheckConstraint(_in("stage", STAGES), name="ck_startups_stage"),
        CheckConstraint(_in("launch_timeline", LAUNCH_TIMELINES), name="ck_startups_launch_timeline"),
        CheckConstraint(_in("visibility", VISIBILITIES), name="ck_startups_visibility"),
    )

    owner_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    idea: Mapped[str] = mapped_column(String(2000), nullable=False)
    industry: Mapped[str] = mapped_column(String(30), nullable=False)
    target_audience: Mapped[str] = mapped_column(String(500), nullable=False)
    location: Mapped[str] = mapped_column(String(100), nullable=False)
    business_model: Mapped[str] = mapped_column(String(20), nullable=False)
    stage: Mapped[str] = mapped_column(String(20), nullable=False)
    problem: Mapped[str] = mapped_column(String(1000), nullable=False)
    solution: Mapped[str] = mapped_column(String(1000), nullable=False)
    unique_value_proposition: Mapped[str] = mapped_column(String(500), nullable=False)
    revenue_model: Mapped[str] = mapped_column(String(500), nullable=False)
    budget_inr: Mapped[int] = mapped_column(BigInteger, nullable=False)
    funding_needed_inr: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    team_size: Mapped[int] = mapped_column(Integer, nullable=False)
    available_resources: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    launch_timeline: Mapped[str] = mapped_column(String(20), nullable=False)
    evidence_notes: Mapped[str | None] = mapped_column(String(1500), nullable=True)
    visibility: Mapped[str] = mapped_column(String(20), default="private", server_default="private", nullable=False)
    shared_sections: Mapped[list] = mapped_column(JSONB, default=list, server_default="[]", nullable=False)
    input_version: Mapped[int] = mapped_column(Integer, default=1, server_default="1", nullable=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)
