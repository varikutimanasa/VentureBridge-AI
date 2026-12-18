"""Notification creation and own-row resolver (design sections 3 and 5)."""

import uuid

from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.core.errors import not_found
from app.db.base import utcnow
from app.models.notification import DEDUPE_PREDICATE, Notification
from app.models.user import User


def create_notification(
    db: Session,
    user_id: uuid.UUID,
    type_: str,
    title: str,
    body: str,
    link: str | None = None,
    dedupe_key: str | None = None,
    dedupe_once: bool = False,
) -> bool:
    """Insert a notification; returns False when the de-dup index suppressed it. Caller commits."""
    now = utcnow()
    stmt = insert(Notification).values(
        id=uuid.uuid4(), user_id=user_id, type=type_, title=title[:120], body=body[:300], link=link,
        dedupe_key=dedupe_key, dedupe_once=dedupe_once, created_at=now, updated_at=now,
    )
    stmt = stmt.on_conflict_do_nothing(index_elements=["user_id", "dedupe_key"], index_where=text(DEDUPE_PREDICATE))
    result = db.execute(stmt)
    return bool(result.rowcount)


def notification_for(db: Session, user: User, notification_id: uuid.UUID) -> Notification:
    n = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.user_id == user.id))
    if n is None:
        raise not_found()
    return n
