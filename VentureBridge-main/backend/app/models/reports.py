"""One table per report kind (design section 3 and 8.2).

REPORT_MODELS only holds kinds whose migration is within PHASE, so no code
queries a table before its migration exists. Phase 2 adds the other kinds.
"""

import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Integer, SmallInteger, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.phase import PHASE
from app.db.base import Base, IdMixin, TimestampMixin, utcnow


class ReportMixin(IdMixin, TimestampMixin):
    """Standard report columns shared by every report table."""

    startup_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("startups.id", ondelete="CASCADE"), nullable=False
    )
    content: Mapped[dict] = mapped_column(JSONB, nullable=False)
    input_version: Mapped[int] = mapped_column(Integer, nullable=False)
    is_mock: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    model: Mapped[str] = mapped_column(String(60), nullable=False)
    generated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class ValidationReport(ReportMixin, Base):
    __tablename__ = "validation_reports"
    __table_args__ = (
        UniqueConstraint("startup_id", name="uq_validation_reports_startup"),
        CheckConstraint("overall_score BETWEEN 0 AND 100", name="ck_validation_reports_score"),
        CheckConstraint("evidence_level IN ('low','medium')", name="ck_validation_reports_evidence"),
    )

    overall_score: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    recommendation: Mapped[str] = mapped_column(String(120), nullable=False)
    evidence_level: Mapped[str] = mapped_column(String(10), nullable=False)


class SwotReport(ReportMixin, Base):
    __tablename__ = "swot_reports"
    __table_args__ = (UniqueConstraint("startup_id", name="uq_swot_reports_startup"),)


class MarketAnalysisReport(ReportMixin, Base):
    __tablename__ = "market_analysis_reports"
    __table_args__ = (UniqueConstraint("startup_id", name="uq_market_analysis_reports_startup"),)


class CompetitorAnalysis(ReportMixin, Base):
    __tablename__ = "competitor_analyses"
    __table_args__ = (UniqueConstraint("startup_id", name="uq_competitor_analyses_startup"),)


class MarketingStrategy(ReportMixin, Base):
    __tablename__ = "marketing_strategies"
    __table_args__ = (UniqueConstraint("startup_id", name="uq_marketing_strategies_startup"),)

    completed_task_ids: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")


class BusinessPlan(ReportMixin, Base):
    __tablename__ = "business_plans"
    __table_args__ = (UniqueConstraint("startup_id", name="uq_business_plans_startup"),)

    edited_sections: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    edited_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class CostEstimate(ReportMixin, Base):
    __tablename__ = "cost_estimates"
    __table_args__ = (UniqueConstraint("startup_id", name="uq_cost_estimates_startup"),)


_ALL: dict[str, type] = {
    "validation": ValidationReport,
    "swot": SwotReport,
    "market": MarketAnalysisReport,
    "competitors": CompetitorAnalysis,
    "marketing": MarketingStrategy,
    "business_plan": BusinessPlan,
    "cost": CostEstimate,
}
# Phases 3 and 4 add no report tables beyond Phase 2, so lookups clamp to the highest key.
_KINDS_BY_PHASE: dict[int, tuple[str, ...]] = {
    1: ("validation",),
    2: ("validation", "swot", "market", "competitors", "marketing", "business_plan", "cost"),
}


def available_kinds(phase: int = PHASE) -> tuple[str, ...]:
    return _KINDS_BY_PHASE[max(1, min(phase, max(_KINDS_BY_PHASE)))]


REPORT_MODELS: dict[str, type] = {k: _ALL[k] for k in available_kinds() if k in _ALL}
