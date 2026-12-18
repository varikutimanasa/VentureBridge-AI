import uuid

from sqlalchemy import BigInteger, CheckConstraint, ForeignKey, SmallInteger, String
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdMixin, TimestampMixin

RISK_PREFERENCES = ("low", "medium", "high")
AVAILABILITIES = ("open", "limited", "closed")
FUNCTIONS = ("marketing", "sales", "operations", "technology", "product", "finance", "fundraising", "legal")


class EntrepreneurProfile(IdMixin, TimestampMixin, Base):
    __tablename__ = "entrepreneur_profiles"

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    headline: Mapped[str | None] = mapped_column(String(100), nullable=True)
    bio: Mapped[str | None] = mapped_column(String(600), nullable=True)
    location: Mapped[str | None] = mapped_column(String(100), nullable=True)
    background: Mapped[str | None] = mapped_column(String(500), nullable=True)


class InvestorProfile(IdMixin, TimestampMixin, Base):
    """Phase 3 (0003_network). Null ticket bounds mean "not set"."""

    __tablename__ = "investor_profiles"
    __table_args__ = (
        CheckConstraint("ticket_min_inr IS NULL OR ticket_min_inr >= 0", name="ck_investor_ticket_min"),
        CheckConstraint("ticket_max_inr IS NULL OR ticket_max_inr >= 1", name="ck_investor_ticket_max"),
        CheckConstraint(
            "ticket_max_inr IS NULL OR ticket_max_inr >= COALESCE(ticket_min_inr, 0)", name="ck_investor_ticket_order"
        ),
        CheckConstraint(
            "risk_preference IS NULL OR risk_preference IN ('low','medium','high')", name="ck_investor_risk"
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    firm_name: Mapped[str | None] = mapped_column(String(80), nullable=True)
    bio: Mapped[str | None] = mapped_column(String(600), nullable=True)
    industries: Mapped[list] = mapped_column(JSONB, default=list, server_default="[]", nullable=False)
    stages: Mapped[list] = mapped_column(JSONB, default=list, server_default="[]", nullable=False)
    locations: Mapped[list] = mapped_column(JSONB, default=list, server_default="[]", nullable=False)
    business_models: Mapped[list] = mapped_column(JSONB, default=list, server_default="[]", nullable=False)
    ticket_min_inr: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    ticket_max_inr: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    risk_preference: Mapped[str | None] = mapped_column(String(10), nullable=True)


class MentorProfile(IdMixin, TimestampMixin, Base):
    """Phase 3 (0003_network)."""

    __tablename__ = "mentor_profiles"
    __table_args__ = (
        CheckConstraint("years_experience BETWEEN 0 AND 60", name="ck_mentor_years"),
        CheckConstraint("availability IN ('open','limited','closed')", name="ck_mentor_availability"),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    headline: Mapped[str] = mapped_column(String(100), default="", server_default="", nullable=False)
    bio: Mapped[str | None] = mapped_column(String(800), nullable=True)
    specializations: Mapped[list] = mapped_column(JSONB, default=list, server_default="[]", nullable=False)
    industries: Mapped[list] = mapped_column(JSONB, default=list, server_default="[]", nullable=False)
    stages: Mapped[list] = mapped_column(JSONB, default=list, server_default="[]", nullable=False)
    years_experience: Mapped[int] = mapped_column(SmallInteger, default=0, server_default="0", nullable=False)
    availability: Mapped[str] = mapped_column(String(10), default="open", server_default="open", nullable=False)
