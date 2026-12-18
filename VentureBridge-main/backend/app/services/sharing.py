"""Privacy enforcement (design section 7). The only place that builds shared startup views and resolves
connections, mentorships and sessions by id. Non-parties always get 404, never 403.
"""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict
from sqlalchemy import and_, exists, or_, select
from sqlalchemy.orm import Session

from app.core.errors import not_found
from app.core.phase import PHASE
from app.models.milestone import StartupMilestone
from app.models.network import ConnectionRequest, MentorshipRequest, MentorshipSession, Message
from app.models.startup import SECTION_KEYS, Startup
from app.models.user import User
from app.services.roadmap import milestone_out, milestones_for
from app.services.startups import reports_for


class SharedOutput(BaseModel):
    kind: str
    content: dict
    source: Literal["gemini", "mock"]
    is_mock: bool
    generated_at: datetime
    is_stale: bool


class SharedStartupView(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: uuid.UUID
    name: str
    idea: str
    industry: str
    target_audience: str
    location: str
    business_model: str
    stage: str
    problem: str
    solution: str
    unique_value_proposition: str
    revenue_model: str
    budget_inr: int
    funding_needed_inr: int | None
    team_size: int
    launch_timeline: str
    is_demo: bool
    shared_sections: list[str]
    evidence_notes: str | None = None
    owner_name: str | None = None
    sections: dict[str, SharedOutput]
    roadmap: list[dict] | None = None


def shared_output(kind: str, report, startup: Startup) -> SharedOutput:
    content = report.content
    if kind == "business_plan" and getattr(report, "edited_sections", None):
        content = {**content, **report.edited_sections}  # the edited text is what is shared
    return SharedOutput(
        kind=kind,
        content=content,
        source="mock" if report.is_mock else "gemini",
        is_mock=report.is_mock,
        generated_at=report.generated_at,
        is_stale=report.input_version != startup.input_version,
    )


def shows_owner_name(*, accepted_connection: bool = False, accepted_mentorship: bool = False, preview: bool = False) -> bool:
    """The owner name is shown only to an accepted investor connection or an accepted mentor, never in a preview."""
    if preview:
        return False
    return accepted_connection or accepted_mentorship


def redact(
    startup: Startup,
    outputs: dict[str, object],
    shared_sections: list[str],
    *,
    include_owner_name: bool,
    owner_name: str | None = None,
    roadmap: list[dict] | None = None,
) -> SharedStartupView:
    """Whitelist-build the view. Unshared sections are absent. Owner email and id are never included.

    available_resources is never included; evidence_notes only when validation is shared.
    """
    allowed = [s for s in SECTION_KEYS if s in set(shared_sections)]
    sections = {k: shared_output(k, r, startup) for k, r in outputs.items() if k in allowed}
    return SharedStartupView(
        id=startup.id,
        name=startup.name,
        idea=startup.idea,
        industry=startup.industry,
        target_audience=startup.target_audience,
        location=startup.location,
        business_model=startup.business_model,
        stage=startup.stage,
        problem=startup.problem,
        solution=startup.solution,
        unique_value_proposition=startup.unique_value_proposition,
        revenue_model=startup.revenue_model,
        budget_inr=startup.budget_inr,
        funding_needed_inr=startup.funding_needed_inr,
        team_size=startup.team_size,
        launch_timeline=startup.launch_timeline,
        is_demo=startup.is_demo,
        shared_sections=allowed,
        evidence_notes=startup.evidence_notes if "validation" in allowed else None,
        owner_name=owner_name if include_owner_name else None,
        sections=sections,
        roadmap=roadmap,
    )


def _owner_name(db: Session, startup: Startup) -> str | None:
    owner = db.get(User, startup.owner_id)
    return owner.full_name if owner else None


def preview_view(db: Session, startup: Startup) -> SharedStartupView:
    """Exactly what an investor with no accepted connection would see."""
    reps = reports_for(db, [startup.id])[startup.id]
    return redact(startup, reps, list(startup.shared_sections or []), include_owner_name=False)


def investor_view(db: Session, user: User, startup_id: uuid.UUID) -> SharedStartupView:
    s = db.scalar(select(Startup).where(Startup.id == startup_id, Startup.visibility == "discoverable"))
    if s is None:
        raise not_found()
    accepted = db.scalar(
        select(ConnectionRequest.id).where(
            ConnectionRequest.startup_id == s.id,
            ConnectionRequest.investor_id == user.id,
            ConnectionRequest.status == "accepted",
        )
    ) is not None
    reps = reports_for(db, [s.id])[s.id]
    show = shows_owner_name(accepted_connection=accepted)
    return redact(
        s, reps, list(s.shared_sections or []), include_owner_name=show,
        owner_name=_owner_name(db, s) if show else None,
    )


def accepted_mentorship(db: Session, mentor: User, startup_id: uuid.UUID) -> MentorshipRequest | None:
    return db.scalar(
        select(MentorshipRequest).where(
            MentorshipRequest.mentor_id == mentor.id,
            MentorshipRequest.startup_id == startup_id,
            MentorshipRequest.status == "accepted",
        )
    )


def mentor_view(db: Session, user: User, startup_id: uuid.UUID, roadmap: list[dict] | None = None) -> SharedStartupView:
    """Accepted mentors see the overview and shared sections even while the startup is private."""
    if accepted_mentorship(db, user, startup_id) is None:
        raise not_found()
    s = db.get(Startup, startup_id)
    if s is None:
        raise not_found()
    reps = reports_for(db, [s.id])[s.id]
    if roadmap is None and PHASE >= 4:
        roadmap = [milestone_out(m) for m in milestones_for(db, s.id)]  # accepted mentors see the roadmap
    return redact(
        s, reps, list(s.shared_sections or []),
        include_owner_name=shows_owner_name(accepted_mentorship=True), owner_name=_owner_name(db, s), roadmap=roadmap,
    )


def collaborator_access(db: Session, user: User, startup_id: uuid.UUID) -> tuple[Startup, Literal["owner", "mentor"]]:
    s = db.get(Startup, startup_id)
    if s is None:
        raise not_found()
    if s.owner_id == user.id:
        return s, "owner"
    if user.role == "mentor" and accepted_mentorship(db, user, startup_id) is not None:
        return s, "mentor"
    raise not_found()


def milestone_for(db: Session, user: User, milestone_id: uuid.UUID, for_update: bool = False) -> tuple[StartupMilestone, Startup]:
    """The owner or an accepted mentor of the startup may edit a milestone; everyone else gets 404."""
    q = (
        select(StartupMilestone, Startup)
        .join(Startup, Startup.id == StartupMilestone.startup_id)
        .where(StartupMilestone.id == milestone_id)
    )
    if for_update:
        q = q.with_for_update(of=StartupMilestone)
    row = db.execute(q).first()
    if row is None:
        raise not_found()
    m, s = row
    if s.owner_id != user.id and not (user.role == "mentor" and accepted_mentorship(db, user, s.id) is not None):
        raise not_found()
    return m, s


def connection_for(db: Session, user: User, connection_id: uuid.UUID, for_update: bool = False) -> ConnectionRequest:
    q = select(ConnectionRequest).where(
        ConnectionRequest.id == connection_id,
        or_(ConnectionRequest.investor_id == user.id, ConnectionRequest.entrepreneur_id == user.id),
    )
    if for_update:
        q = q.with_for_update()
    c = db.scalar(q)
    if c is None:
        raise not_found()
    return c


def mentorship_for(db: Session, user: User, mentorship_id: uuid.UUID, for_update: bool = False) -> MentorshipRequest:
    q = select(MentorshipRequest).where(
        MentorshipRequest.id == mentorship_id,
        or_(MentorshipRequest.mentor_id == user.id, MentorshipRequest.entrepreneur_id == user.id),
    )
    if for_update:
        q = q.with_for_update()
    m = db.scalar(q)
    if m is None:
        raise not_found()
    return m


def session_for(db: Session, user: User, session_id: uuid.UUID, for_update: bool = False) -> tuple[MentorshipSession, MentorshipRequest]:
    q = (
        select(MentorshipSession, MentorshipRequest)
        .join(MentorshipRequest, MentorshipRequest.id == MentorshipSession.mentorship_id)
        .where(
            MentorshipSession.id == session_id,
            or_(MentorshipRequest.mentor_id == user.id, MentorshipRequest.entrepreneur_id == user.id),
        )
    )
    if for_update:
        q = q.with_for_update(of=MentorshipSession)
    row = db.execute(q).first()
    if row is None:
        raise not_found()
    return row[0], row[1]


def thread_from_facts(has_accepted: bool, has_messages: bool) -> Literal["open", "read_only"] | None:
    """Truth table for message eligibility: history is the evidence, not the relationship row."""
    if has_accepted:
        return "open"
    if has_messages:
        return "read_only"
    return None


def thread_state(db: Session, a: uuid.UUID, b: uuid.UUID) -> Literal["open", "read_only"] | None:
    if a == b:
        return None
    conn = db.scalar(
        select(ConnectionRequest.id).where(
            ConnectionRequest.status == "accepted",
            or_(
                and_(ConnectionRequest.investor_id == a, ConnectionRequest.entrepreneur_id == b),
                and_(ConnectionRequest.investor_id == b, ConnectionRequest.entrepreneur_id == a),
            ),
        ).limit(1)
    )
    ment = None
    if conn is None:
        ment = db.scalar(
            select(MentorshipRequest.id).where(
                MentorshipRequest.status == "accepted",
                or_(
                    and_(MentorshipRequest.mentor_id == a, MentorshipRequest.entrepreneur_id == b),
                    and_(MentorshipRequest.mentor_id == b, MentorshipRequest.entrepreneur_id == a),
                ),
            ).limit(1)
        )
    has_accepted = conn is not None or ment is not None
    has_messages = False
    if not has_accepted:
        has_messages = bool(db.scalar(select(exists().where(and_(Message.sender_id == a, Message.recipient_id == b)))) or
                            db.scalar(select(exists().where(and_(Message.sender_id == b, Message.recipient_id == a)))))
    return thread_from_facts(has_accepted, has_messages)
