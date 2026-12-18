"""Stored message threads (design section 5.2). Eligibility lives in services.sharing.thread_state."""

import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy import and_, case, func, or_, select, update
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.core import rate_limit as rl
from app.core.errors import ApiError, not_found
from app.db.base import utcnow
from app.db.session import get_db
from app.models.network import ConnectionRequest, MentorshipRequest, Message
from app.models.notification import Notification
from app.models.user import User
from app.schemas.message import MessageCreate, message_out, thread_out
from app.services.notify import create_notification
from app.services.sharing import thread_state

router = APIRouter(prefix="/messages", tags=["messages"])
THREAD_CAP = 100


def _counterparts(db: Session, me: uuid.UUID) -> set[uuid.UUID]:
    ids: set[uuid.UUID] = set()
    for inv, ent in db.execute(select(ConnectionRequest.investor_id, ConnectionRequest.entrepreneur_id).where(
            ConnectionRequest.status == "accepted", or_(ConnectionRequest.investor_id == me, ConnectionRequest.entrepreneur_id == me))):
        ids.add(ent if inv == me else inv)
    for men, ent in db.execute(select(MentorshipRequest.mentor_id, MentorshipRequest.entrepreneur_id).where(
            MentorshipRequest.status == "accepted", or_(MentorshipRequest.mentor_id == me, MentorshipRequest.entrepreneur_id == me))):
        ids.add(ent if men == me else men)
    other = case((Message.sender_id == me, Message.recipient_id), else_=Message.sender_id)
    ids.update(db.scalars(select(other).where(or_(Message.sender_id == me, Message.recipient_id == me)).distinct()))
    ids.discard(me)
    return ids


@router.get("/threads")
def list_threads(user: User = Depends(current_user), db: Session = Depends(get_db)):
    ids = _counterparts(db, user.id)
    if not ids:
        return {"items": [], "total": 0}
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_(ids), User.is_active.is_(True)))}
    other = case((Message.sender_id == user.id, Message.recipient_id), else_=Message.sender_id)
    last_by = {}
    for m in db.scalars(
        select(Message).where(or_(Message.sender_id == user.id, Message.recipient_id == user.id))
        .distinct(other).order_by(other, Message.created_at.desc())
    ):
        last_by[m.recipient_id if m.sender_id == user.id else m.sender_id] = m
    unread = {sid: n for sid, n in db.execute(
        select(Message.sender_id, func.count()).where(Message.recipient_id == user.id, Message.read_at.is_(None))
        .group_by(Message.sender_id))}
    items = []
    for uid, u in users.items():
        state = thread_state(db, user.id, uid)
        if state is None:
            continue
        items.append((last_by.get(uid), thread_out(u, last_by.get(uid), unread.get(uid, 0), state)))
    epoch = datetime.fromtimestamp(0, tz=utcnow().tzinfo)
    items.sort(key=lambda t: (t[0].created_at if t[0] else epoch), reverse=True)
    out = [t[1] for t in items][:THREAD_CAP]
    return {"items": out, "total": len(out)}


def _counterpart_user(db: Session, user_id: uuid.UUID, me: uuid.UUID) -> User:
    u = db.get(User, user_id) if user_id != me else None
    if u is None or not u.is_active:
        raise not_found()
    return u


@router.get("/threads/{user_id}")
def get_thread(
    user_id: uuid.UUID,
    limit: int = Query(50, ge=1, le=50),
    before: datetime | None = Query(None),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    other = _counterpart_user(db, user_id, user.id)
    state = thread_state(db, user.id, other.id)
    if state is None:
        raise not_found()
    pair = or_(
        and_(Message.sender_id == user.id, Message.recipient_id == other.id),
        and_(Message.sender_id == other.id, Message.recipient_id == user.id),
    )
    stmt = select(Message).where(pair)
    if before is not None:
        stmt = stmt.where(Message.created_at < before)
    rows = list(db.scalars(stmt.order_by(Message.created_at.desc(), Message.id).limit(limit)))
    rows.reverse()
    return {
        "counterpart": {"id": str(other.id), "full_name": other.full_name, "role": other.role},
        "state": state,
        "can_send": state == "open",
        "items": [message_out(m, user.id) for m in rows],
    }


@router.post("", status_code=201, dependencies=[rl.rate_limit("messages", 30, 60)])
def send_message(
    body: MessageCreate,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    other = _counterpart_user(db, body.recipient_id, user.id)
    state = thread_state(db, user.id, other.id)
    if state is None:
        raise not_found()
    if state == "read_only":
        raise ApiError(409, "CONFLICT", "This conversation has ended.")
    m = Message(sender_id=user.id, recipient_id=other.id, body=body.body)
    db.add(m)
    create_notification(
        db, other.id, "message_received", "New message", f"{user.full_name} sent you a message.",
        link="/messages", dedupe_key=f"msg:{user.id}", dedupe_once=False,
    )
    db.commit()
    return message_out(m, user.id)


@router.post("/threads/{user_id}/read")
def mark_read(user_id: uuid.UUID, user: User = Depends(current_user), db: Session = Depends(get_db)):
    other = _counterpart_user(db, user_id, user.id)
    if thread_state(db, user.id, other.id) is None:
        raise not_found()
    now = utcnow()
    res = db.execute(update(Message).where(
        Message.sender_id == other.id, Message.recipient_id == user.id, Message.read_at.is_(None)).values(read_at=now))
    db.execute(update(Notification).where(
        Notification.user_id == user.id, Notification.dedupe_key == f"msg:{other.id}", Notification.read_at.is_(None)
    ).values(read_at=now))
    db.commit()
    return {"updated": res.rowcount}


@router.get("/unread-count")
def unread_count(user: User = Depends(current_user), db: Session = Depends(get_db)):
    n = db.scalar(select(func.count()).select_from(Message).where(Message.recipient_id == user.id, Message.read_at.is_(None)))
    return {"count": n or 0}
