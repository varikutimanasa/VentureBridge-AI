"""Phase 4 roadmap table (migration 0004_roadmap, design sections 3 and 8.8).

No relationship() to or from Startup; deletion relies on ON DELETE CASCADE.
"""

import uuid
from datetime import date, datetime

from sqlalchemy import CheckConstraint, Date, DateTime, ForeignKey, Index, SmallInteger, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdMixin, TimestampMixin
from app.models.startup import _in

STAGES = (
    "idea_validation", "customer_research", "market_research", "mvp_development",
    "product_testing", "marketing_launch", "customer_acquisition", "investor_preparation",
)
MILESTONE_STATUSES = ("todo", "in_progress", "done")


class StartupMilestone(IdMixin, TimestampMixin, Base):
    __tablename__ = "startup_milestones"
    __table_args__ = (
        UniqueConstraint("startup_id", "stage", name="uq_startup_milestones_stage"),
        CheckConstraint(_in("stage", STAGES), name="ck_startup_milestones_stage"),
        CheckConstraint(_in("status", MILESTONE_STATUSES), name="ck_startup_milestones_status"),
        CheckConstraint("position BETWEEN 0 AND 7", name="ck_startup_milestones_position"),
        Index("ix_startup_milestones_startup_position", "startup_id", "position"),
    )

    startup_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("startups.id", ondelete="CASCADE"), nullable=False)
    stage: Mapped[str] = mapped_column(String(30), nullable=False)
    position: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(String(500), nullable=True)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(12), default="todo", server_default="todo", nullable=False)
    tasks: Mapped[list] = mapped_column(JSONB, default=list, server_default=text("'[]'::jsonb"), nullable=False)
    is_mock: Mapped[bool] = mapped_column(default=False, server_default=text("false"), nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    updated_by_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
