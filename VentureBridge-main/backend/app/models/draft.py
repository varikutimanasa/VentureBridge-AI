import uuid

from sqlalchemy import CheckConstraint, ForeignKey, SmallInteger
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, IdMixin, TimestampMixin


class StartupDraft(IdMixin, TimestampMixin, Base):
    """One autosaved idea-form draft per entrepreneur (design section 3)."""

    __tablename__ = "startup_drafts"
    __table_args__ = (CheckConstraint("step BETWEEN 1 AND 4", name="ck_startup_drafts_step"),)

    owner_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    step: Mapped[int] = mapped_column(SmallInteger, nullable=False)
    data: Mapped[dict] = mapped_column(JSONB, nullable=False)
