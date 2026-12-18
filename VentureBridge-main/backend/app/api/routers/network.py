"""Sharing, connections, mentorships, sessions and feedback (design sections 5 and 7).

Routers never query Startup, ConnectionRequest, MentorshipRequest or MentorshipSession by a raw id:
they use owned/connection_for/mentorship_for/session_for/collaborator_access from services.sharing.
"""

import logging
import uuid
from datetime import timedelta, timezone

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import current_user, get_owned_startup, require_role
from app.core import rate_limit as rl
from app.core.errors import ApiError, not_found
from app.db.base import utcnow
from app.db.session import get_db
from app.models.network import (
    ConnectionRequest, MentorFeedback, MentorshipRequest, MentorshipSession,
)
from app.models.profile import InvestorProfile, MentorProfile
from app.models.startup import Startup
from app.models.user import User
from app.schemas.network import (
    ConnectionAction, ConnectionCreate, FeedbackCreate, MentorshipAction, MentorshipCreate, SessionAction,
    SessionCreate, SharingUpdate, connection_out, feedback_out, mentorship_out, session_out,
)
from app.services.network import cancel_future_sessions, refresh_matches_for_startup
from app.services.notify import create_notification
from app.services.sharing import (
    collaborator_access, connection_for, mentorship_for, preview_view, session_for,
)

log = logging.getLogger("venturebridge")
router = APIRouter(tags=["network"])
Entrepreneur = Depends(require_role("entrepreneur"))
Mentor = Depends(require_role("mentor"))
CREATE_LIMIT = (20, 3600)  # connection/mentorship/session creation per user per hour
STATUS_SET = {"pending", "accepted", "declined", "withdrawn", "ended"}


def _invalid(field: str, message: str) -> ApiError:
    return ApiError(422, "VALIDATION_ERROR", "Some fields are invalid.", details=[{"field": field, "message": message}])


def _users(db: Session, ids) -> dict[uuid.UUID, User]:
    ids = list(set(ids))
    if not ids:
        return {}
    return {u.id: u for u in db.scalars(select(User).where(User.id.in_(ids)))}


def _startups(db: Session, ids) -> dict[uuid.UUID, Startup]:
    ids = list(set(ids))
    if not ids:
        return {}
    return {s.id: s for s in db.scalars(select(Startup).where(Startup.id.in_(ids)))}


# ---- sharing ----

@router.put("/startups/{startup_id}/sharing")
def update_sharing(startup_id: uuid.UUID, body: SharingUpdate, user: User = Entrepreneur, db: Session = Depends(get_db)):
    s = get_owned_startup(db, user, startup_id, for_update=True)
    s.visibility = body.visibility
    s.shared_sections = list(dict.fromkeys(body.shared_sections))
    db.flush()
    if s.visibility == "discoverable":
        refresh_matches_for_startup(db, s)  # trigger 2, same transaction
    db.commit()
    return {"visibility": s.visibility, "shared_sections": list(s.shared_sections)}


@router.get("/startups/{startup_id}/sharing-preview")
def sharing_preview(startup_id: uuid.UUID, user: User = Entrepreneur, db: Session = Depends(get_db)):
    s = get_owned_startup(db, user, startup_id)
    return {
        "visibility": s.visibility,
        "visible_to_investors": s.visibility == "discoverable",
        "view": preview_view(db, s).model_dump(mode="json"),
    }


# ---- connections ----

def _conn_list_item(c: ConnectionRequest, role: str, users, startups, firms) -> dict:
    other = users[c.investor_id if role == "entrepreneur" else c.entrepreneur_id]
    return connection_out(c, startups.get(c.startup_id), other, role, firms.get(c.investor_id))


@router.post("/connections", status_code=201)
def create_connection(
    body: ConnectionCreate,
    user: User = Depends(require_role("entrepreneur", "investor")),
    db: Session = Depends(get_db),
):
    if user.role == "entrepreneur":
        if body.investor_id is None:
            raise _invalid("investor_id", "Choose an investor.")
        s = get_owned_startup(db, user, body.startup_id)
        if s.visibility != "discoverable":
            raise ApiError(409, "CONFLICT", "Make this startup discoverable before contacting investors.")
        inv = db.get(User, body.investor_id)
        if inv is None or inv.role != "investor" or not inv.is_active or db.scalar(
            select(InvestorProfile.id).where(InvestorProfile.user_id == inv.id)
        ) is None:
            raise not_found()
        investor_id, entrepreneur_id = inv.id, user.id
    else:
        if body.investor_id is not None:
            raise _invalid("investor_id", "Not allowed.")
        s = db.scalar(select(Startup).where(Startup.id == body.startup_id, Startup.visibility == "discoverable"))
        if s is None:
            raise not_found()
        investor_id, entrepreneur_id = user.id, s.owner_id

    existing = db.scalar(select(ConnectionRequest).where(
        ConnectionRequest.startup_id == s.id, ConnectionRequest.investor_id == investor_id).with_for_update())
    if existing is not None and existing.status in ("pending", "accepted"):
        raise ApiError(409, "CONFLICT", "A request for this startup already exists.")
    rl.check("network-create", str(user.id), *CREATE_LIMIT)
    now = utcnow()
    if existing is not None:  # re-request rule: reset to pending
        existing.status = "pending"
        existing.message = body.message
        existing.initiated_by = user.role
        existing.responded_at = None
        c = existing
    else:
        c = ConnectionRequest(
            startup_id=s.id, entrepreneur_id=entrepreneur_id, investor_id=investor_id, initiated_by=user.role,
            message=body.message, status="pending",
        )
        db.add(c)
    if user.role == "investor":
        create_notification(db, entrepreneur_id, "connection_requested", "New investor connection request",
                            f"An investor asked to connect about {s.name}.", link="/entrepreneur/investors")
    else:
        create_notification(db, investor_id, "connection_requested", "New connection request",
                            f"A founder asked to connect about {s.name}.", link="/investor/connections")
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ApiError(409, "CONFLICT", "A request for this startup already exists.")
    users = _users(db, [investor_id, entrepreneur_id])
    firms = _firms(db, [investor_id])
    return _conn_list_item(c, user.role, users, {s.id: s}, firms)


def _firms(db: Session, investor_ids) -> dict[uuid.UUID, str | None]:
    ids = list(set(investor_ids))
    if not ids:
        return {}
    return {uid: firm for uid, firm in db.execute(
        select(InvestorProfile.user_id, InvestorProfile.firm_name).where(InvestorProfile.user_id.in_(ids)))}


@router.get("/connections")
def list_connections(
    status: str | None = Query(None),
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    user: User = Depends(require_role("entrepreneur", "investor")),
    db: Session = Depends(get_db),
):
    if status is not None and status not in STATUS_SET:
        raise _invalid("status", "Unknown status.")
    col = ConnectionRequest.investor_id if user.role == "investor" else ConnectionRequest.entrepreneur_id
    cond = [col == user.id] + ([ConnectionRequest.status == status] if status else [])
    total = db.scalar(select(func.count()).select_from(ConnectionRequest).where(*cond)) or 0
    rows = list(db.scalars(
        select(ConnectionRequest).where(*cond).order_by(ConnectionRequest.updated_at.desc(), ConnectionRequest.id)
        .limit(limit).offset(offset)
    ))
    users = _users(db, [r.investor_id for r in rows] + [r.entrepreneur_id for r in rows])
    startups = _startups(db, [r.startup_id for r in rows])
    firms = _firms(db, [r.investor_id for r in rows])
    return {"items": [_conn_list_item(r, user.role, users, startups, firms) for r in rows], "total": total}


@router.patch("/connections/{connection_id}")
def act_on_connection(
    connection_id: uuid.UUID,
    body: ConnectionAction,
    user: User = Depends(require_role("entrepreneur", "investor")),
    db: Session = Depends(get_db),
):
    c = connection_for(db, user, connection_id, for_update=True)
    mine = "investor" if c.investor_id == user.id else "entrepreneur"
    initiator = c.initiated_by == mine
    a = body.action
    ok = (
        (a in ("accept", "decline") and c.status == "pending" and not initiator)
        or (a == "withdraw" and c.status == "pending" and initiator)
        or (a == "end" and c.status == "accepted")
    )
    if not ok:
        raise ApiError(409, "CONFLICT", "This action is not available for the request in its current state.")
    s = db.get(Startup, c.startup_id)
    sname = s.name if s is not None else "a startup"
    other_id = c.entrepreneur_id if mine == "investor" else c.investor_id
    other_link = "/entrepreneur/investors" if mine == "investor" else "/investor/connections"
    now = utcnow()
    if a == "accept":
        c.status, c.responded_at = "accepted", now
        create_notification(db, other_id, "connection_accepted", "Connection accepted",
                            f"Your connection request about {sname} was accepted. You can now send messages.",
                            link="/messages")
    elif a == "decline":
        c.status, c.responded_at = "declined", now
        create_notification(db, other_id, "connection_declined", "Connection declined",
                            f"Your connection request about {sname} was declined.", link=other_link)
    elif a == "withdraw":
        c.status, c.responded_at = "withdrawn", now  # no notification type exists for withdrawals
    else:
        c.status, c.responded_at = "ended", now
        create_notification(db, other_id, "connection_ended", "Connection ended",
                            f"The connection about {sname} was ended. Past messages stay readable.", link=other_link)
    db.commit()
    users = _users(db, [c.investor_id, c.entrepreneur_id])
    return _conn_list_item(c, user.role, users, {c.startup_id: s} if s else {}, _firms(db, [c.investor_id]))


# ---- mentorships ----

def _mship_item(m: MentorshipRequest, role: str, users, startups, headlines) -> dict:
    other = users[m.mentor_id if role == "entrepreneur" else m.entrepreneur_id]
    return mentorship_out(m, startups[m.startup_id], other, role, headlines.get(m.mentor_id))


def _headlines(db: Session, mentor_ids) -> dict[uuid.UUID, str]:
    ids = list(set(mentor_ids))
    if not ids:
        return {}
    return {uid: h for uid, h in db.execute(
        select(MentorProfile.user_id, MentorProfile.headline).where(MentorProfile.user_id.in_(ids)))}


@router.post("/mentorships", status_code=201)
def create_mentorship(body: MentorshipCreate, user: User = Entrepreneur, db: Session = Depends(get_db)):
    s = get_owned_startup(db, user, body.startup_id)
    mentor = db.get(User, body.mentor_id)
    prof = db.scalar(select(MentorProfile).where(MentorProfile.user_id == body.mentor_id)) if mentor else None
    if mentor is None or mentor.role != "mentor" or not mentor.is_active or prof is None or not prof.headline:
        raise not_found()
    if prof.availability == "closed":
        raise ApiError(409, "CONFLICT", "This mentor is not accepting new mentorship requests.")
    existing = db.scalar(select(MentorshipRequest).where(
        MentorshipRequest.startup_id == s.id, MentorshipRequest.mentor_id == mentor.id).with_for_update())
    if existing is not None and existing.status in ("pending", "accepted"):
        raise ApiError(409, "CONFLICT", "A mentorship request for this startup already exists.")
    rl.check("network-create", str(user.id), *CREATE_LIMIT)
    if existing is not None:
        existing.status, existing.goal, existing.responded_at = "pending", body.goal, None
        m = existing
    else:
        m = MentorshipRequest(startup_id=s.id, entrepreneur_id=user.id, mentor_id=mentor.id, goal=body.goal, status="pending")
        db.add(m)
    # Only the fields of the pending payload go into the notification.
    create_notification(db, mentor.id, "mentorship_requested", "New mentorship request",
                        f"A founder of {s.name} ({s.industry.replace('_', ' ')}, {s.stage.replace('_', ' ')}) asked for mentorship.",
                        link="/mentor/requests")
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ApiError(409, "CONFLICT", "A mentorship request for this startup already exists.")
    return _mship_item(m, "entrepreneur", {mentor.id: mentor, user.id: user}, {s.id: s}, {mentor.id: prof.headline})


@router.get("/mentorships")
def list_mentorships(
    status: str | None = Query(None),
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    user: User = Depends(require_role("entrepreneur", "mentor")),
    db: Session = Depends(get_db),
):
    if status is not None and status not in STATUS_SET:
        raise _invalid("status", "Unknown status.")
    col = MentorshipRequest.mentor_id if user.role == "mentor" else MentorshipRequest.entrepreneur_id
    cond = [col == user.id] + ([MentorshipRequest.status == status] if status else [])
    total = db.scalar(select(func.count()).select_from(MentorshipRequest).where(*cond)) or 0
    rows = list(db.scalars(
        select(MentorshipRequest).where(*cond).order_by(MentorshipRequest.updated_at.desc(), MentorshipRequest.id)
        .limit(limit).offset(offset)
    ))
    users = _users(db, [r.mentor_id for r in rows] + [r.entrepreneur_id for r in rows])
    startups = _startups(db, [r.startup_id for r in rows])
    heads = _headlines(db, [r.mentor_id for r in rows])
    return {"items": [_mship_item(r, user.role, users, startups, heads) for r in rows], "total": total}


@router.patch("/mentorships/{mentorship_id}")
def act_on_mentorship(
    mentorship_id: uuid.UUID,
    body: MentorshipAction,
    user: User = Depends(require_role("entrepreneur", "mentor")),
    db: Session = Depends(get_db),
):
    m = mentorship_for(db, user, mentorship_id, for_update=True)
    is_mentor = m.mentor_id == user.id
    a = body.action
    ok = (
        (a in ("accept", "decline") and is_mentor and m.status == "pending")
        or (a == "withdraw" and not is_mentor and m.status == "pending")
        or (a == "end" and m.status == "accepted")
    )
    if not ok:
        raise ApiError(409, "CONFLICT", "This action is not available for the request in its current state.")
    s = db.get(Startup, m.startup_id)
    sname = s.name if s is not None else "a startup"
    other_id = m.entrepreneur_id if is_mentor else m.mentor_id
    now = utcnow()
    if a == "accept":
        m.status, m.responded_at = "accepted", now
        create_notification(db, other_id, "mentorship_accepted", "Mentorship accepted",
                            f"Your mentorship request for {sname} was accepted.", link="/entrepreneur/mentors")
    elif a == "decline":
        m.status, m.responded_at = "declined", now
        create_notification(db, other_id, "mentorship_declined", "Mentorship declined",
                            f"Your mentorship request for {sname} was declined.", link="/entrepreneur/mentors")
    elif a == "withdraw":
        m.status, m.responded_at = "withdrawn", now  # no notification type exists for withdrawals
    else:
        m.status, m.responded_at = "ended", now
        cancelled = cancel_future_sessions(db, m)
        create_notification(
            db, other_id, "mentorship_ended", "Mentorship ended",
            f"The mentorship for {sname} was ended." + (f" {cancelled} upcoming session(s) were cancelled." if cancelled else ""),
            link="/mentor/requests" if not is_mentor else "/entrepreneur/mentors",
        )
    db.commit()
    users = _users(db, [m.mentor_id, m.entrepreneur_id])
    role = "mentor" if is_mentor else "entrepreneur"
    return _mship_item(m, role, users, {m.startup_id: s}, _headlines(db, [m.mentor_id]))


# ---- sessions ----

def _session_items(db: Session, user: User, rows) -> list[dict]:
    users = _users(db, [m.mentor_id for _, m in rows] + [m.entrepreneur_id for _, m in rows])
    startups = _startups(db, [m.startup_id for _, m in rows])
    out = []
    for s, m in rows:
        is_mentor = m.mentor_id == user.id
        other = users[m.entrepreneur_id if is_mentor else m.mentor_id]
        out.append(session_out(s, other, startups[m.startup_id].name, m.status, "mentor" if is_mentor else "entrepreneur"))
    return out


@router.get("/sessions")
def list_sessions(
    status: str | None = Query(None),
    upcoming: bool = Query(False),
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    user: User = Depends(require_role("entrepreneur", "mentor")),
    db: Session = Depends(get_db),
):
    if status is not None and status not in ("scheduled", "completed", "cancelled"):
        raise _invalid("status", "Unknown status.")
    party = MentorshipRequest.mentor_id if user.role == "mentor" else MentorshipRequest.entrepreneur_id
    cond = [party == user.id]
    if status:
        cond.append(MentorshipSession.status == status)
    if upcoming:
        cond += [MentorshipSession.status == "scheduled", MentorshipSession.scheduled_at >= utcnow()]
    base = select(MentorshipSession, MentorshipRequest).join(
        MentorshipRequest, MentorshipRequest.id == MentorshipSession.mentorship_id).where(*cond)
    total = db.scalar(select(func.count()).select_from(MentorshipSession).join(
        MentorshipRequest, MentorshipRequest.id == MentorshipSession.mentorship_id).where(*cond)) or 0
    order = MentorshipSession.scheduled_at.asc() if upcoming else MentorshipSession.scheduled_at.desc()
    rows = [(s, m) for s, m in db.execute(base.order_by(order, MentorshipSession.id).limit(limit).offset(offset))]
    return {"items": _session_items(db, user, rows), "total": total}


@router.post("/mentorships/{mentorship_id}/sessions", status_code=201)
def create_session(
    mentorship_id: uuid.UUID,
    body: SessionCreate,
    user: User = Depends(require_role("entrepreneur", "mentor")),
    db: Session = Depends(get_db),
):
    m = mentorship_for(db, user, mentorship_id)
    if m.status != "accepted":
        raise ApiError(409, "CONFLICT", "Sessions can only be scheduled for an accepted mentorship.")
    when = body.scheduled_at.astimezone(timezone.utc)
    now = utcnow()
    if when <= now:
        raise _invalid("scheduled_at", "Choose a time in the future.")
    if when > now + timedelta(days=365):
        raise _invalid("scheduled_at", "Choose a time within the next 365 days.")
    rl.check("session-create", str(user.id), *CREATE_LIMIT)
    s = MentorshipSession(
        mentorship_id=m.id, scheduled_at=when, duration_minutes=body.duration_minutes, topic=body.topic,
        status="scheduled", created_by_id=user.id,
    )
    db.add(s)
    other_id = m.entrepreneur_id if m.mentor_id == user.id else m.mentor_id
    create_notification(db, other_id, "session_scheduled", "Session scheduled",
                        f"A mentorship session was scheduled: {body.topic}.",
                        link="/mentor/sessions" if other_id == m.mentor_id else "/entrepreneur/mentors")
    db.commit()
    return _session_items(db, user, [(s, m)])[0]


@router.patch("/sessions/{session_id}")
def act_on_session(
    session_id: uuid.UUID,
    body: SessionAction,
    user: User = Depends(require_role("entrepreneur", "mentor")),
    db: Session = Depends(get_db),
):
    s, m = session_for(db, user, session_id, for_update=True)
    is_mentor = m.mentor_id == user.id
    other_id = m.entrepreneur_id if is_mentor else m.mentor_id
    if s.status != "scheduled":
        raise ApiError(409, "CONFLICT", "Only a scheduled session can be changed.")
    if body.action == "cancel":
        s.status = "cancelled"
        create_notification(db, other_id, "session_cancelled", "Session cancelled",
                            f"The session \"{s.topic}\" was cancelled.",
                            link="/mentor/sessions" if other_id == m.mentor_id else "/entrepreneur/mentors")
    else:
        if not is_mentor:
            raise ApiError(403, "FORBIDDEN_ROLE", "Only the mentor can mark a session complete.")
        if m.status != "accepted":
            raise ApiError(409, "CONFLICT", "The mentorship is no longer active.")
        if s.scheduled_at > utcnow():
            raise ApiError(409, "CONFLICT", "A session can be completed once its start time has passed.")
        s.status = "completed"
        if body.notes is not None:
            s.notes = body.notes or None
        create_notification(db, other_id, "session_completed", "Session completed",
                            f"The session \"{s.topic}\" was marked complete.", link="/entrepreneur/mentors")
    db.commit()
    return _session_items(db, user, [(s, m)])[0]


# ---- feedback ----

@router.get("/startups/{startup_id}/feedback")
def list_feedback(
    startup_id: uuid.UUID,
    limit: int = Query(50, ge=1, le=50),
    offset: int = Query(0, ge=0),
    user: User = Depends(require_role("entrepreneur", "mentor")),
    db: Session = Depends(get_db),
):
    s, who = collaborator_access(db, user, startup_id)
    cond = [MentorFeedback.startup_id == s.id]
    if who == "mentor":
        cond.append(MentorFeedback.mentor_id == user.id)  # a mentor sees only their own entries
    total = db.scalar(select(func.count()).select_from(MentorFeedback).where(*cond)) or 0
    rows = list(db.scalars(select(MentorFeedback).where(*cond).order_by(MentorFeedback.created_at.desc(), MentorFeedback.id)
                           .limit(limit).offset(offset)))
    users = _users(db, [r.mentor_id for r in rows])
    return {"items": [feedback_out(r, users[r.mentor_id]) for r in rows], "total": total, "role": who}


@router.post("/startups/{startup_id}/feedback", status_code=201)
def post_feedback(
    startup_id: uuid.UUID,
    body: FeedbackCreate,
    user: User = Depends(require_role("entrepreneur", "mentor")),
    db: Session = Depends(get_db),
):
    s, who = collaborator_access(db, user, startup_id)
    if who != "mentor":
        raise ApiError(403, "FORBIDDEN_ROLE", "Only an assigned mentor can post feedback.")
    rl.check("feedback-create", str(user.id), 30, 3600)
    f = MentorFeedback(startup_id=s.id, mentor_id=user.id, kind=body.kind, section=body.section, title=body.title, body=body.body)
    db.add(f)
    create_notification(db, s.owner_id, "feedback_received", "New mentor feedback",
                        f"Your mentor posted {body.kind} on {s.name}: {body.title}", link=f"/entrepreneur/startups/{s.id}?tab=feedback")
    db.commit()
    return feedback_out(f, user)
