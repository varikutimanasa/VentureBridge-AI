import logging
import uuid

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_owned_startup, require_role
from app.core.errors import ApiError
from app.core.phase import PHASE
from app.db.session import get_db
from app.models.draft import StartupDraft
from app.models.startup import VERSIONED_FIELDS, Startup
from app.models.user import User
from app.schemas.startup import StartupCreate, StartupDetail, StartupListItem, StartupUpdate
from app.services.network import refresh_matches_for_startup
from app.services.startups import like_escape, reports_for, startup_out, summaries

log = logging.getLogger("venturebridge")
router = APIRouter(prefix="/startups", tags=["startups"])
Entrepreneur = Depends(require_role("entrepreneur"))
LIST_CAP = 500


def _detail(db: Session, s: Startup) -> StartupDetail:
    reps = reports_for(db, [s.id])[s.id]
    return StartupDetail(**startup_out(s), reports=summaries(s, reps))


def _dup() -> ApiError:
    return ApiError(409, "CONFLICT", "You already have a startup with this name.",
                    details=[{"field": "name", "message": "You already have a startup with this name."}])


@router.get("")
def list_startups(
    q: str | None = Query(None, max_length=100),
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    user: User = Entrepreneur,
    db: Session = Depends(get_db),
):
    stmt = select(Startup).where(Startup.owner_id == user.id)
    if q and q.strip():
        stmt = stmt.where(Startup.name.ilike(f"%{like_escape(q.strip())}%", escape="\\"))
    rows = list(db.scalars(stmt.order_by(Startup.created_at.desc(), Startup.id).limit(LIST_CAP)))
    if len(rows) == LIST_CAP:
        log.warning("Startup list hit the %d-row cap user_id=%s", LIST_CAP, user.id)
    page = rows[offset: offset + limit]
    reps = reports_for(db, [s.id for s in page])
    items = []
    for s in page:
        r = reps[s.id]
        val = r.get("validation")
        items.append(StartupListItem(
            **startup_out(s), reports=summaries(s, r), overall_score=(val.overall_score if val else None),
        ).model_dump(mode="json"))
    return {"items": items, "total": len(rows)}


@router.post("", status_code=201, response_model=StartupDetail)
def create_startup(body: StartupCreate, user: User = Entrepreneur, db: Session = Depends(get_db)):
    if db.scalar(select(func.count()).select_from(Startup).where(Startup.owner_id == user.id, Startup.name == body.name)):
        raise _dup()
    s = Startup(owner_id=user.id, **body.model_dump(), visibility="private", shared_sections=[])
    db.add(s)
    # The saved draft is deleted in the same transaction as the create.
    db.execute(delete(StartupDraft).where(StartupDraft.owner_id == user.id))
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _dup()
    return _detail(db, s)


@router.get("/{startup_id}", response_model=StartupDetail)
def get_startup(startup_id: uuid.UUID, user: User = Entrepreneur, db: Session = Depends(get_db)):
    return _detail(db, get_owned_startup(db, user, startup_id))


@router.patch("/{startup_id}", response_model=StartupDetail)
def update_startup(startup_id: uuid.UUID, body: StartupUpdate, user: User = Entrepreneur, db: Session = Depends(get_db)):
    s = get_owned_startup(db, user, startup_id, for_update=True)
    changes = body.model_dump(exclude_unset=True)
    bump = False
    for k, v in changes.items():
        if getattr(s, k) != v:
            if k in VERSIONED_FIELDS:
                bump = True
            setattr(s, k, v)
    if bump:
        s.input_version += 1
    try:
        if changes and s.visibility == "discoverable" and PHASE >= 3:
            db.flush()
            refresh_matches_for_startup(db, s)  # trigger 2: edited while discoverable, same transaction
        db.commit()
    except IntegrityError:
        db.rollback()
        raise _dup()
    return _detail(db, s)


@router.delete("/{startup_id}", status_code=204)
def delete_startup(startup_id: uuid.UUID, user: User = Entrepreneur, db: Session = Depends(get_db)):
    s = get_owned_startup(db, user, startup_id)
    db.delete(s)
    db.commit()
    return Response(status_code=204)
