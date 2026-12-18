import uuid
from datetime import datetime

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, String, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdMixin, TimestampMixin
from app.models.startup import _in

NOTIFICATION_TYPES = (
    "welcome", "password_changed", "connection_requested", "connection_accepted", "connection_declined", "connection_ended",
    "mentorship_requested", "mentorship_accepted", "mentorship_declined", "mentorship_ended",
    "session_scheduled", "session_cancelled", "session_completed", "message_received", "feedback_received",
    "startup_match",
)

# Rows inside this predicate block a new insert with the same (user_id, dedupe_key).
DEDUPE_PREDICATE = "dedupe_key IS NOT NULL AND (read_at IS NULL OR dedupe_once)"


def in_dedupe_index(dedupe_key: str | None, read_at, dedupe_once: bool) -> bool:
    """Python mirror of the partial unique index predicate (used by tests)."""
    return dedupe_key is not None and (read_at is None or bool(dedupe_once))


class Notification(IdMixin, TimestampMixin, Base):
    __tablename__ = "notifications"
    __table_args__ = (
        CheckConstraint(_in("type", NOTIFICATION_TYPES), name="ck_notifications_type"),
        CheckConstraint("link IS NULL OR (link LIKE '/%' AND link NOT LIKE '//%')", name="ck_notifications_link"),
        Index("ix_notifications_user_read_created", "user_id", "read_at", text("created_at DESC")),
        Index(
            "uq_notif_dedupe", "user_id", "dedupe_key", unique=True, postgresql_where=text(DEDUPE_PREDICATE)
        ),
    )

    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    type: Mapped[str] = mapped_column(String(30), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    body: Mapped[str] = mapped_column(String(300), nullable=False)
    link: Mapped[str | None] = mapped_column(String(200), nullable=True)
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    dedupe_key: Mapped[str | None] = mapped_column(String(80), nullable=True)
    dedupe_once: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false", nullable=False)
