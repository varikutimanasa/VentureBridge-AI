"""Phase 3 network tables (migration 0003_network, design section 3).

No relationship() to or from Startup; deletion relies on ON DELETE CASCADE.
"""

import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint, DateTime, ForeignKey, Index, Integer, SmallInteger, String, UniqueConstraint, text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdMixin, TimestampMixin, utcnow
from app.models.startup import SECTION_KEYS, _in

REQUEST_STATUSES = ("pending", "accepted", "declined", "withdrawn", "ended")
SESSION_STATUSES = ("scheduled", "completed", "cancelled")
FEEDBACK_KINDS = ("feedback", "guidance")


def _fk(table: str, ondelete: str = "CASCADE", nullable: bool = False):
    return mapped_column(UUID(as_uuid=True), ForeignKey(f"{table}.id", ondelete=ondelete), nullable=nullable)


class SavedStartup(IdMixin, TimestampMixin, Base):
    __tablename__ = "saved_startups"
    __table_args__ = (UniqueConstraint("investor_id", "startup_id", name="uq_saved_startups_pair"),)

    investor_id: Mapped[uuid.UUID] = _fk("users")
    startup_id: Mapped[uuid.UUID] = _fk("startups")


class InvestorMatch(IdMixin, TimestampMixin, Base):
    """Snapshot of the deterministic match. A null match is never stored."""

    __tablename__ = "investor_matches"
    __table_args__ = (
        UniqueConstraint("investor_id", "startup_id", name="uq_investor_matches_pair"),
        CheckConstraint("match_pct BETWEEN 0 AND 100", name="ck_investor_matches_pct"),
        Index("ix_investor_matches_investor_pct", "investor_id", text("match_pct DESC")),
    )

    investor_id: Mapped[uuid.UUID] = _fk("users")
    startup_id: Mapped[uuid.UUID] = _fk("startups")
    match_pct: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    breakdown: Mapped[dict] = mapped_column(JSONB, nullable=False)
    computed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class ConnectionRequest(IdMixin, TimestampMixin, Base):
    __tablename__ = "connection_requests"
    __table_args__ = (
        UniqueConstraint("startup_id", "investor_id", name="uq_connection_requests_pair"),
        CheckConstraint(_in("status", REQUEST_STATUSES), name="ck_connection_requests_status"),
        CheckConstraint("initiated_by IN ('entrepreneur','investor')", name="ck_connection_requests_initiator"),
        Index("ix_connection_requests_investor_status", "investor_id", "status"),
        Index("ix_connection_requests_entrepreneur_status", "entrepreneur_id", "status"),
    )

    startup_id: Mapped[uuid.UUID] = _fk("startups")
    entrepreneur_id: Mapped[uuid.UUID] = _fk("users")
    investor_id: Mapped[uuid.UUID] = _fk("users")
    initiated_by: Mapped[str] = mapped_column(String(15), nullable=False)
    message: Mapped[str] = mapped_column(String(500), nullable=False)
    status: Mapped[str] = mapped_column(String(10), default="pending", server_default="pending", nullable=False)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class MentorshipRequest(IdMixin, TimestampMixin, Base):
    __tablename__ = "mentorship_requests"
    __table_args__ = (
        UniqueConstraint("startup_id", "mentor_id", name="uq_mentorship_requests_pair"),
        CheckConstraint(_in("status", REQUEST_STATUSES), name="ck_mentorship_requests_status"),
        Index("ix_mentorship_requests_mentor_status", "mentor_id", "status"),
        Index("ix_mentorship_requests_entrepreneur_status", "entrepreneur_id", "status"),
    )

    startup_id: Mapped[uuid.UUID] = _fk("startups")
    entrepreneur_id: Mapped[uuid.UUID] = _fk("users")
    mentor_id: Mapped[uuid.UUID] = _fk("users")
    goal: Mapped[str] = mapped_column(String(500), nullable=False)
    status: Mapped[str] = mapped_column(String(10), default="pending", server_default="pending", nullable=False)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class MentorshipSession(IdMixin, TimestampMixin, Base):
    __tablename__ = "mentorship_sessions"
    __table_args__ = (
        CheckConstraint("duration_minutes BETWEEN 15 AND 240 AND duration_minutes % 5 = 0", name="ck_sessions_duration"),
        CheckConstraint(_in("status", SESSION_STATUSES), name="ck_sessions_status"),
        Index("ix_mentorship_sessions_mentorship_time", "mentorship_id", "scheduled_at"),
    )

    mentorship_id: Mapped[uuid.UUID] = _fk("mentorship_requests")
    scheduled_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    topic: Mapped[str] = mapped_column(String(120), nullable=False)
    notes: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    status: Mapped[str] = mapped_column(String(10), default="scheduled", server_default="scheduled", nullable=False)
    created_by_id: Mapped[uuid.UUID | None] = _fk("users", ondelete="SET NULL", nullable=True)


class MentorFeedback(IdMixin, TimestampMixin, Base):
    __tablename__ = "mentor_feedback"
    __table_args__ = (
        CheckConstraint(_in("kind", FEEDBACK_KINDS), name="ck_mentor_feedback_kind"),
        CheckConstraint(
            "section IS NULL OR " + _in("section", SECTION_KEYS), name="ck_mentor_feedback_section"
        ),
        Index("ix_mentor_feedback_startup", "startup_id"),
    )

    startup_id: Mapped[uuid.UUID] = _fk("startups")
    mentor_id: Mapped[uuid.UUID] = _fk("users")
    kind: Mapped[str] = mapped_column(String(10), nullable=False)
    section: Mapped[str | None] = mapped_column(String(20), nullable=True)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    body: Mapped[str] = mapped_column(String(2000), nullable=False)


class Message(IdMixin, TimestampMixin, Base):
    __tablename__ = "messages"
    __table_args__ = (
        CheckConstraint("sender_id <> recipient_id", name="ck_messages_parties"),
        CheckConstraint("char_length(body) BETWEEN 1 AND 2000", name="ck_messages_body"),
        Index("ix_messages_recipient_read", "recipient_id", "read_at"),
        Index("ix_messages_pair_created", "sender_id", "recipient_id", "created_at"),
    )

    sender_id: Mapped[uuid.UUID] = _fk("users")
    recipient_id: Mapped[uuid.UUID] = _fk("users")
    body: Mapped[str] = mapped_column(String(2000), nullable=False)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
