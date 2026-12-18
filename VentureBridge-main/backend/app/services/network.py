"""Phase 3 helpers: match snapshots and shared small queries (design sections 5 and 10)."""

import logging
import uuid

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.db.base import utcnow
from app.models.network import InvestorMatch, MentorshipRequest, MentorshipSession
from app.models.profile import InvestorProfile
from app.models.startup import Startup
from app.models.user import User
from app.services.matching import investor_match
from app.services.notify import create_notification

log = logging.getLogger("venturebridge")
SNAPSHOT_CAP = 500
MATCH_NOTIFY_MIN = 70


def _write_snapshot(db: Session, investor_id: uuid.UUID, startup: Startup, profile, previous: int | None) -> None:
    res = investor_match(profile, startup)
    if res is None:
        db.execute(delete(InvestorMatch).where(InvestorMatch.investor_id == investor_id, InvestorMatch.startup_id == startup.id))
        return
    now = utcnow()
    stmt = insert(InvestorMatch).values(
        id=uuid.uuid4(), investor_id=investor_id, startup_id=startup.id, match_pct=res.match_pct,
        breakdown=res.breakdown, computed_at=now, created_at=now, updated_at=now,
    )
    stmt = stmt.on_conflict_do_update(
        index_elements=["investor_id", "startup_id"],
        set_={"match_pct": stmt.excluded.match_pct, "breakdown": stmt.excluded.breakdown,
              "computed_at": stmt.excluded.computed_at, "updated_at": stmt.excluded.updated_at},
    )
    db.execute(stmt)
    created_or_rose = previous is None or previous < res.match_pct
    if res.match_pct >= MATCH_NOTIFY_MIN and created_or_rose:
        create_notification(
            db, investor_id, "startup_match", "New startup match",
            f"{startup.name} is a {res.match_pct}% match with your stated preferences.",
            link=f"/investor/discover/{startup.id}", dedupe_key=f"match:{startup.id}", dedupe_once=True,
        )


def refresh_matches_for_investor(db: Session, investor_id: uuid.UUID, profile) -> None:
    """Trigger 1: investor PATCH recomputes against up to 500 discoverable startups."""
    startups = list(db.scalars(
        select(Startup).where(Startup.visibility == "discoverable").order_by(Startup.created_at.desc(), Startup.id).limit(SNAPSHOT_CAP)
    ))
    if len(startups) == SNAPSHOT_CAP:
        log.warning("Match snapshot hit the %d-startup cap investor_id=%s", SNAPSHOT_CAP, investor_id)
    prev = {
        r.startup_id: r.match_pct
        for r in db.scalars(select(InvestorMatch).where(InvestorMatch.investor_id == investor_id))
    }
    for s in startups:
        _write_snapshot(db, investor_id, s, profile, prev.get(s.id))


def refresh_matches_for_startup(db: Session, startup: Startup) -> None:
    """Trigger 2: a startup becoming discoverable, or edited while discoverable, against up to 500 investors."""
    rows = list(db.execute(
        select(InvestorProfile, User.id)
        .join(User, User.id == InvestorProfile.user_id)
        .where(User.role == "investor", User.is_active.is_(True))
        .order_by(InvestorProfile.created_at.desc(), InvestorProfile.id)
        .limit(SNAPSHOT_CAP)
    ))
    if len(rows) == SNAPSHOT_CAP:
        log.warning("Match snapshot hit the %d-investor cap startup_id=%s", SNAPSHOT_CAP, startup.id)
    prev = {
        r.investor_id: r.match_pct
        for r in db.scalars(select(InvestorMatch).where(InvestorMatch.startup_id == startup.id))
    }
    for profile, investor_id in rows:
        _write_snapshot(db, investor_id, startup, profile, prev.get(investor_id))


def cancel_future_sessions(db: Session, mentorship: MentorshipRequest) -> int:
    now = utcnow()
    n = 0
    for s in db.scalars(select(MentorshipSession).where(
        MentorshipSession.mentorship_id == mentorship.id, MentorshipSession.status == "scheduled",
        MentorshipSession.scheduled_at > now,
    ).with_for_update()):
        s.status = "cancelled"
        n += 1
    return n
