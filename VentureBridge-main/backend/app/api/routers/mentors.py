"""Mentor profile, entrepreneur-facing mentor directory and the mentor's assigned startups (design section 5)."""

import logging
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_owned_startup, require_role
from app.core.errors import ApiError
from app.db.session import get_db
from app.models.network import MentorshipRequest
from app.models.profile import MentorProfile
from app.models.reports import ValidationReport
from app.models.startup import Startup
from app.models.user import User
from app.schemas.network import startup_summary
from app.schemas.profile import Function, MentorPatch, mentor_card, mentor_profile_out
from app.schemas.startup import Industry
from app.services.matching import MATCH_LABEL_MENTOR, mentor_match
from app.services.sharing import mentor_view

log = logging.getLogger("venturebridge")
router = APIRouter(tags=["mentors"])
Mentor = Depends(require_role("mentor"))
Entrepreneur = Depends(require_role("entrepreneur"))
LIST_CAP = 500


@router.get("/mentors/me")
def get_my_profile(user: User = Mentor, db: Session = Depends(get_db)):
    return mentor_profile_out(db.scalar(select(MentorProfile).where(MentorProfile.user_id == user.id)))


@router.patch("/mentors/me")
def patch_my_profile(body: MentorPatch, user: User = Mentor, db: Session = Depends(get_db)):
    p = db.scalar(select(MentorProfile).where(MentorProfile.user_id == user.id).with_for_update())
    if p is None:
        p = MentorProfile(user_id=user.id, headline="", specializations=[], industries=[], stages=[])
        db.add(p)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(p, k, v)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ApiError(409, "CONFLICT", "Your profile was updated at the same time. Please try again.")
    return mentor_profile_out(p)


def _validation_scores(db: Session, startup_id: uuid.UUID) -> dict | None:
    row = db.scalar(select(ValidationReport).where(ValidationReport.startup_id == startup_id))
    if row is None:
        return None
    return {k: v["score"] for k, v in row.content["scores"].items()}


@router.get("/mentors")
def list_mentors(
    startup_id: uuid.UUID | None = Query(None),
    specialization: Annotated[list[Function] | None, Query(max_length=12)] = None,
    industry: Annotated[list[Industry] | None, Query(max_length=12)] = None,
    include_closed: bool = Query(False),
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    user: User = Entrepreneur,
    db: Session = Depends(get_db),
):
    startup = get_owned_startup(db, user, startup_id) if startup_id is not None else None
    scores = _validation_scores(db, startup.id) if startup is not None else None
    stmt = (
        select(User, MentorProfile)
        .join(MentorProfile, MentorProfile.user_id == User.id)
        .where(User.role == "mentor", User.is_active.is_(True), MentorProfile.headline != "")
    )
    if not include_closed:
        stmt = stmt.where(MentorProfile.availability != "closed")
    if specialization:
        stmt = stmt.where(or_(*[MentorProfile.specializations.contains([s]) for s in specialization]))
    if industry:
        stmt = stmt.where(or_(*[MentorProfile.industries.contains([i]) for i in industry]))
    rows = list(db.execute(stmt.order_by(MentorProfile.created_at.desc(), MentorProfile.id).limit(LIST_CAP)))
    if len(rows) == LIST_CAP:
        log.warning("Mentor list hit the %d-row cap", LIST_CAP)
    items = []
    for u, p in rows:
        pct = mentor_match(p, startup, scores) if startup is not None else None
        card = mentor_card(u, p, pct, MATCH_LABEL_MENTOR if pct is not None else None)
        card["_ts"] = p.created_at.timestamp()
        items.append(card)
    items.sort(key=lambda c: (c["match_pct"] is None, -(c["match_pct"] or 0), -c["_ts"], c["id"]))
    for it in items:
        it.pop("_ts")
    return {"items": items[offset: offset + limit], "total": len(items), "match_label": MATCH_LABEL_MENTOR}


@router.get("/mentor/startups")
def list_assigned(
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    user: User = Mentor,
    db: Session = Depends(get_db),
):
    cond = (MentorshipRequest.mentor_id == user.id, MentorshipRequest.status == "accepted")
    total = db.scalar(select(func.count()).select_from(MentorshipRequest).where(*cond)) or 0
    rows = db.execute(
        select(MentorshipRequest, Startup)
        .join(Startup, Startup.id == MentorshipRequest.startup_id)
        .where(*cond)
        .order_by(MentorshipRequest.responded_at.desc().nulls_last(), MentorshipRequest.id)
        .limit(limit).offset(offset)
    )
    items = []
    for m, s in rows:
        d = startup_summary(s)
        d.update({"mentorship_id": str(m.id), "goal": m.goal, "accepted_at": m.responded_at, "shared_sections": list(s.shared_sections or [])})
        items.append(d)
    return {"items": items, "total": total}


@router.get("/mentor/startups/{startup_id}")
def assigned_detail(startup_id: uuid.UUID, user: User = Mentor, db: Session = Depends(get_db)):
    view = mentor_view(db, user, startup_id)
    m = db.scalar(select(MentorshipRequest).where(
        MentorshipRequest.mentor_id == user.id, MentorshipRequest.startup_id == startup_id,
        MentorshipRequest.status == "accepted"))
    return {"startup": view.model_dump(mode="json"), "mentorship_id": str(m.id), "goal": m.goal}
