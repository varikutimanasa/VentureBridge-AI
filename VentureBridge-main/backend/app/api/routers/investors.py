"""Investor profile, entrepreneur-facing investor directory, startup discovery and saved startups (design section 5)."""

import logging
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_owned_startup, require_role
from app.core.errors import ApiError, not_found
from app.db.base import utcnow
from app.db.session import get_db
from app.models.network import ConnectionRequest, SavedStartup
from app.models.profile import InvestorProfile
from app.models.startup import Startup
from app.models.user import User
from app.schemas.network import SaveStartup, startup_summary
from app.schemas.profile import InvestorPatch, investor_card, investor_profile_out
from app.schemas.startup import BusinessModel, Industry, Stage
from app.services.matching import MATCH_LABEL_INVESTOR, has_preferences, investor_match
from app.services.network import refresh_matches_for_investor
from app.services.sharing import investor_view
from app.services.startups import like_escape

log = logging.getLogger("venturebridge")
router = APIRouter(tags=["investors"])
Investor = Depends(require_role("investor"))
Entrepreneur = Depends(require_role("entrepreneur"))
LIST_CAP = 500
MAX_TICKET = 10_000_000_000


def _page(rows: list, limit: int, offset: int) -> list:
    return rows[offset: offset + limit]


def _rank_key(item: dict):
    pct = item["match_pct"]
    return (pct is None, -(pct or 0), -item["_ts"], item["id"])


def _profile(db: Session, user: User) -> InvestorProfile | None:
    return db.scalar(select(InvestorProfile).where(InvestorProfile.user_id == user.id))


@router.get("/investors/me")
def get_my_profile(user: User = Investor, db: Session = Depends(get_db)):
    return investor_profile_out(_profile(db, user))


@router.patch("/investors/me")
def patch_my_profile(body: InvestorPatch, user: User = Investor, db: Session = Depends(get_db)):
    p = db.scalar(select(InvestorProfile).where(InvestorProfile.user_id == user.id).with_for_update())
    if p is None:
        p = InvestorProfile(user_id=user.id, industries=[], stages=[], locations=[], business_models=[])
        db.add(p)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(p, k, v)
    if p.ticket_max_inr is not None and p.ticket_min_inr is not None and p.ticket_max_inr < p.ticket_min_inr:
        db.rollback()
        raise ApiError(422, "VALIDATION_ERROR", "Some fields are invalid.",
                       details=[{"field": "ticket_max_inr", "message": "Maximum must be at least the minimum."}])
    try:
        db.flush()
        refresh_matches_for_investor(db, user.id, p)  # trigger 1, same transaction
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ApiError(409, "CONFLICT", "Your profile was updated at the same time. Please try again.")
    return investor_profile_out(p)


@router.get("/investors")
def list_investors(
    startup_id: uuid.UUID | None = Query(None),
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    user: User = Entrepreneur,
    db: Session = Depends(get_db),
):
    startup = get_owned_startup(db, user, startup_id) if startup_id is not None else None
    rows = list(db.execute(
        select(User, InvestorProfile)
        .join(InvestorProfile, InvestorProfile.user_id == User.id)
        .where(User.role == "investor", User.is_active.is_(True))
        .order_by(InvestorProfile.created_at.desc(), InvestorProfile.id)
        .limit(LIST_CAP)
    ))
    if len(rows) == LIST_CAP:
        log.warning("Investor list hit the %d-row cap", LIST_CAP)
    items = []
    for u, p in rows:
        res = investor_match(p, startup) if startup is not None else None
        card = investor_card(u, p, res.match_pct if res else None, res.match_reasons if res else None)
        card["_ts"] = p.created_at.timestamp()
        items.append(card)
    items.sort(key=_rank_key)
    for it in items:
        it.pop("_ts")
    return {"items": _page(items, limit, offset), "total": len(items), "match_label": MATCH_LABEL_INVESTOR}


# ---- discovery ----

def _discover_item(s: Startup, res, saved: bool) -> dict:
    d = startup_summary(s)
    d.update({
        "description": s.idea[:200], "match_pct": res.match_pct if res else None,
        "match_reasons": res.match_reasons if res else None, "is_saved": saved, "_ts": s.created_at.timestamp(),
    })
    return d


@router.get("/discover/startups")
def discover(
    industry: Annotated[list[Industry] | None, Query(max_length=12)] = None,
    stage: Annotated[list[Stage] | None, Query(max_length=12)] = None,
    business_model: Annotated[list[BusinessModel] | None, Query(max_length=12)] = None,
    location: str | None = Query(None, min_length=2, max_length=60),
    funding_min: int | None = Query(None, ge=0, le=MAX_TICKET),
    funding_max: int | None = Query(None, ge=0, le=MAX_TICKET),
    q: str | None = Query(None, max_length=100),
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    user: User = Investor,
    db: Session = Depends(get_db),
):
    if funding_min is not None and funding_max is not None and funding_max < funding_min:
        raise ApiError(422, "VALIDATION_ERROR", "Some fields are invalid.",
                       details=[{"field": "funding_max", "message": "Maximum must be at least the minimum."}])
    need = func.coalesce(Startup.funding_needed_inr, Startup.budget_inr)
    stmt = select(Startup).where(Startup.visibility == "discoverable")
    if industry:
        stmt = stmt.where(Startup.industry.in_(industry))
    if stage:
        stmt = stmt.where(Startup.stage.in_(stage))
    if business_model:
        stmt = stmt.where(Startup.business_model.in_(business_model))
    if location and location.strip():
        stmt = stmt.where(Startup.location.ilike(f"%{like_escape(location.strip())}%", escape="\\"))
    if funding_min is not None:
        stmt = stmt.where(need >= funding_min)
    if funding_max is not None:
        stmt = stmt.where(need <= funding_max)
    if q and q.strip():
        term = f"%{like_escape(q.strip())}%"
        stmt = stmt.where(Startup.name.ilike(term, escape="\\") | Startup.idea.ilike(term, escape="\\"))
    rows = list(db.scalars(stmt.order_by(Startup.created_at.desc(), Startup.id).limit(LIST_CAP)))
    if len(rows) == LIST_CAP:
        log.warning("Discover list hit the %d-row cap user_id=%s", LIST_CAP, user.id)
    profile = _profile(db, user)
    saved = set(db.scalars(select(SavedStartup.startup_id).where(SavedStartup.investor_id == user.id)))
    items = [_discover_item(s, investor_match(profile, s) if profile else None, s.id in saved) for s in rows]
    items.sort(key=_rank_key)
    page = _page(items, limit, offset)
    for it in page:
        it.pop("_ts")
    return {
        "items": page, "total": len(items), "match_label": MATCH_LABEL_INVESTOR,
        "has_preferences": profile is not None and has_preferences(profile),
    }


@router.get("/discover/startups/{startup_id}")
def discover_detail(startup_id: uuid.UUID, user: User = Investor, db: Session = Depends(get_db)):
    view = investor_view(db, user, startup_id)
    s = db.get(Startup, startup_id)
    profile = _profile(db, user)
    res = investor_match(profile, s) if profile else None
    conn = db.scalar(select(ConnectionRequest).where(
        ConnectionRequest.startup_id == startup_id, ConnectionRequest.investor_id == user.id))
    saved = db.scalar(select(SavedStartup.id).where(
        SavedStartup.investor_id == user.id, SavedStartup.startup_id == startup_id)) is not None
    return {
        "startup": view.model_dump(mode="json"),
        "match_pct": res.match_pct if res else None,
        "match_reasons": res.match_reasons if res else None,
        "match_label": MATCH_LABEL_INVESTOR,
        "is_saved": saved,
        "connection": {"id": str(conn.id), "status": conn.status, "initiated_by": conn.initiated_by} if conn else None,
    }


# ---- saved startups ----

@router.get("/saved-startups")
def list_saved(
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    user: User = Investor,
    db: Session = Depends(get_db),
):
    base = (
        select(Startup, SavedStartup.created_at)
        .join(SavedStartup, SavedStartup.startup_id == Startup.id)
        .where(SavedStartup.investor_id == user.id, Startup.visibility == "discoverable")
    )
    total = db.scalar(
        select(func.count()).select_from(SavedStartup)
        .join(Startup, SavedStartup.startup_id == Startup.id)
        .where(SavedStartup.investor_id == user.id, Startup.visibility == "discoverable")
    )
    profile = _profile(db, user)
    items = []
    for s, saved_at in db.execute(base.order_by(SavedStartup.created_at.desc(), Startup.id).limit(limit).offset(offset)):
        res = investor_match(profile, s) if profile else None
        d = startup_summary(s)
        d.update({
            "description": s.idea[:200], "match_pct": res.match_pct if res else None,
            "match_reasons": res.match_reasons if res else None, "is_saved": True, "saved_at": saved_at,
        })
        items.append(d)
    return {"items": items, "total": total or 0, "match_label": MATCH_LABEL_INVESTOR}


@router.post("/saved-startups")
def save_startup(body: SaveStartup, user: User = Investor, db: Session = Depends(get_db)):
    sid = body.startup_id
    s = db.scalar(select(Startup.id).where(Startup.id == sid, Startup.visibility == "discoverable"))
    if s is None:
        raise not_found()
    now = utcnow()
    db.execute(
        insert(SavedStartup).values(id=uuid.uuid4(), investor_id=user.id, startup_id=sid, created_at=now, updated_at=now)
        .on_conflict_do_nothing(index_elements=["investor_id", "startup_id"])
    )
    db.commit()
    return {"saved": True, "startup_id": str(sid)}


@router.delete("/saved-startups/{startup_id}", status_code=204)
def unsave_startup(startup_id: uuid.UUID, user: User = Investor, db: Session = Depends(get_db)):
    db.execute(delete(SavedStartup).where(SavedStartup.investor_id == user.id, SavedStartup.startup_id == startup_id))
    db.commit()
    return Response(status_code=204)
