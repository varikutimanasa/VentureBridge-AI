from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.core.phase import PHASE
from app.db.base import utcnow
from app.db.session import get_db
from app.models.network import (
    ConnectionRequest, InvestorMatch, MentorshipRequest, MentorshipSession, SavedStartup,
)
from app.models.profile import InvestorProfile, MentorProfile
from app.models.reports import REPORT_MODELS
from app.models.startup import Startup
from app.models.user import User
from app.schemas.network import counterpart
from app.services.matching import MATCH_LABEL_INVESTOR, has_preferences
from app.services.roadmap import TOTAL, progress_for
from app.services.startups import reports_for

router = APIRouter(tags=["dashboard"])


def entrepreneur_dashboard(db: Session, user: User) -> dict:
    """Design section 5.1. Phase 3 and 4 values (connections, sessions) are null until their tables exist."""
    startups = list(db.scalars(
        select(Startup).where(Startup.owner_id == user.id).order_by(Startup.created_at.desc(), Startup.id).limit(500)
    ))
    reps = reports_for(db, [s.id for s in startups])
    available = len(REPORT_MODELS)
    done_by_startup = progress_for(db, [s.id for s in startups]) if PHASE >= 4 else {}
    stale = 0
    validated = 0
    progress = []
    latest = None  # (generated_at, startup, report)
    for s in startups:
        r = reps[s.id]
        stale += sum(1 for x in r.values() if x.input_version != s.input_version)
        if PHASE >= 4:  # "Roadmap progress"
            progress.append({
                "startup_id": str(s.id), "name": s.name, "milestones_done": done_by_startup.get(s.id, 0), "milestones_total": TOTAL,
            })
        else:  # "Report progress"
            progress.append({
                "startup_id": str(s.id), "name": s.name, "reports_generated": len(r), "reports_available": available,
            })
        val = r.get("validation")
        if val is not None:
            validated += 1
            if latest is None or val.generated_at > latest[0]:
                latest = (val.generated_at, s, val)

    recent = []
    for s in startups[:5]:
        val = reps[s.id].get("validation")
        recent.append({
            "id": str(s.id), "name": s.name, "industry": s.industry, "stage": s.stage, "is_demo": s.is_demo,
            "created_at": s.created_at, "overall_score": val.overall_score if val else None,
        })

    recommendations = []
    if latest is not None:
        _, s, val = latest
        base = {
            "startup_id": str(s.id), "startup_name": s.name,
            "source": "mock" if val.is_mock else "gemini", "is_mock": val.is_mock,
        }
        recommendations.append({**base, "kind": "recommendation", "text": val.recommendation})
        for step in (val.content.get("next_steps") or [])[:2]:
            recommendations.append({**base, "kind": "next_step", "text": step})

    return {
        "role": "entrepreneur",
        "available": True,
        "metrics": {
            "total_ideas": len(startups),
            "validated_ideas": validated,
            "investor_connections": db.scalar(
                select(func.count()).select_from(ConnectionRequest)
                .where(ConnectionRequest.entrepreneur_id == user.id, ConnectionRequest.status == "accepted")
            ) or 0,
            "mentorship_sessions": db.scalar(
                select(func.count()).select_from(MentorshipSession)
                .join(MentorshipRequest, MentorshipRequest.id == MentorshipSession.mentorship_id)
                .where(
                    MentorshipRequest.entrepreneur_id == user.id, MentorshipRequest.status.in_(("accepted", "ended")),
                    MentorshipSession.status == "completed",
                )
            ) or 0,
        },
        "recent_ideas": recent,
        "ai_recommendations": recommendations[:3],
        "progress": progress,
        "upcoming_sessions": upcoming_sessions(db, user, "entrepreneur"),
        "stale_count": stale,
    }


def upcoming_sessions(db: Session, user: User, role: str, limit: int = 5) -> list[dict]:
    """Next scheduled sessions on accepted mentorships (design 5.1). Counterpart is {id, full_name, role} only."""
    party = MentorshipRequest.mentor_id if role == "mentor" else MentorshipRequest.entrepreneur_id
    rows = list(db.execute(
        select(MentorshipSession, MentorshipRequest)
        .join(MentorshipRequest, MentorshipRequest.id == MentorshipSession.mentorship_id)
        .where(
            party == user.id, MentorshipRequest.status == "accepted", MentorshipSession.status == "scheduled",
            MentorshipSession.scheduled_at >= utcnow(),
        )
        .order_by(MentorshipSession.scheduled_at.asc(), MentorshipSession.id).limit(limit)
    ))
    other_ids = [m.entrepreneur_id if role == "mentor" else m.mentor_id for _, m in rows]
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_(other_ids)))} if other_ids else {}
    names = {s.id: s.name for s in db.scalars(select(Startup).where(Startup.id.in_([m.startup_id for _, m in rows])))} if rows else {}
    return [{
        "id": str(s.id), "mentorship_id": str(m.id), "scheduled_at": s.scheduled_at, "duration_minutes": s.duration_minutes,
        "topic": s.topic, "startup_name": names.get(m.startup_id),
        "counterpart": counterpart(users[m.entrepreneur_id if role == "mentor" else m.mentor_id]),
    } for s, m in rows]


def investor_dashboard(db: Session, user: User) -> dict:
    profile = db.scalar(select(InvestorProfile).where(InvestorProfile.user_id == user.id))
    prefs = profile is not None and has_preferences(profile)
    discoverable = Startup.visibility == "discoverable"
    if prefs:
        opportunities = db.scalar(
            select(func.count()).select_from(InvestorMatch).join(Startup, Startup.id == InvestorMatch.startup_id)
            .where(InvestorMatch.investor_id == user.id, InvestorMatch.match_pct >= 1, discoverable)
        ) or 0
    else:
        opportunities = db.scalar(select(func.count()).select_from(Startup).where(discoverable)) or 0
    saved = db.scalar(
        select(func.count()).select_from(SavedStartup).join(Startup, Startup.id == SavedStartup.startup_id)
        .where(SavedStartup.investor_id == user.id, discoverable)
    ) or 0
    pending = db.scalar(
        select(func.count()).select_from(ConnectionRequest)
        .where(ConnectionRequest.investor_id == user.id, ConnectionRequest.status == "pending",
               ConnectionRequest.initiated_by == "entrepreneur")
    ) or 0
    recent = []
    for c, s, owner in db.execute(
        select(ConnectionRequest, Startup, User)
        .join(Startup, Startup.id == ConnectionRequest.startup_id)
        .join(User, User.id == ConnectionRequest.entrepreneur_id)
        .where(ConnectionRequest.investor_id == user.id, ConnectionRequest.status == "accepted")
        .order_by(ConnectionRequest.responded_at.desc().nulls_last(), ConnectionRequest.id).limit(5)
    ):
        recent.append({
            "id": str(c.id), "startup_id": str(s.id), "startup_name": s.name, "industry": s.industry,
            "counterpart": counterpart(owner), "accepted_at": c.responded_at,
            "startup_available": s.visibility == "discoverable",
        })
    top = []
    for m, s in db.execute(
        select(InvestorMatch, Startup).join(Startup, Startup.id == InvestorMatch.startup_id)
        .where(InvestorMatch.investor_id == user.id, discoverable)
        .order_by(InvestorMatch.match_pct.desc(), Startup.created_at.desc(), Startup.id).limit(5)
    ):
        top.append({
            "startup_id": str(s.id), "name": s.name, "industry": s.industry, "stage": s.stage, "location": s.location,
            "match_pct": m.match_pct, "is_demo": s.is_demo,
        })
    return {
        "role": "investor", "available": True, "has_profile": profile is not None, "has_preferences": prefs,
        "startup_opportunities": opportunities, "saved_count": saved, "pending_requests": pending,
        "recent_connections": recent, "top_matches": top, "match_label": MATCH_LABEL_INVESTOR,
    }


def mentor_dashboard(db: Session, user: User) -> dict:
    profile = db.scalar(select(MentorProfile).where(MentorProfile.user_id == user.id))

    def count(*cond):
        return db.scalar(select(func.count()).select_from(MentorshipRequest).where(MentorshipRequest.mentor_id == user.id, *cond)) or 0

    completed = db.scalar(
        select(func.count()).select_from(MentorshipSession)
        .join(MentorshipRequest, MentorshipRequest.id == MentorshipSession.mentorship_id)
        .where(MentorshipRequest.mentor_id == user.id, MentorshipSession.status == "completed")
    ) or 0
    assigned = list(db.execute(
        select(Startup.id, Startup.name)
        .join(MentorshipRequest, MentorshipRequest.startup_id == Startup.id)
        .where(MentorshipRequest.mentor_id == user.id, MentorshipRequest.status == "accepted")
        .order_by(MentorshipRequest.responded_at.desc().nulls_last(), Startup.id).limit(50)
    ))
    done = progress_for(db, [sid for sid, _ in assigned])
    roadmap_progress = [
        {"startup_id": str(sid), "name": name, "milestones_done": done.get(sid, 0), "milestones_total": TOTAL}
        for sid, name in assigned
    ]
    return {
        "role": "mentor", "available": True, "has_profile": profile is not None and bool(profile.headline),
        "pending_requests": count(MentorshipRequest.status == "pending"),
        "active_mentees": count(MentorshipRequest.status == "accepted"),
        "upcoming_sessions": upcoming_sessions(db, user, "mentor"),
        "sessions_completed": completed,
        "roadmap_progress": roadmap_progress,
    }


@router.get("/dashboard")
def dashboard(user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.role == "entrepreneur":
        return entrepreneur_dashboard(db, user)
    if user.role == "investor":
        return investor_dashboard(db, user)
    return mentor_dashboard(db, user)
