"""Idempotent demo seed (design section 14). Runs only when APP_ENV=development.

Usage: python -m app.seed   (from backend/)
Every insert is a look-up on its idempotence key, then insert or skip, so a second run changes nothing.
All seeded users and startups are flagged is_demo and the reports are mock output.
"""

import sys

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.phase import PHASE
from app.core.security import hash_password
from app.db.base import utcnow
from app.db.session import SessionLocal
from app.models.profile import EntrepreneurProfile
from app.models.reports import REPORT_MODELS
from app.models.startup import Startup
from app.models.user import User
from app.services.ai.mock import MockProvider
from app.services.ai.postprocess import enrich
from app.services.ai.provider import StartupContext
from app.services.notify import create_notification
from app.services.startups import report_extra_columns

DEFAULT_DEMO_PASSWORD = "Demo@12345678"
DOMAIN = "demo.venturebridge.ai"

USERS = [
    ("founder", "entrepreneur", "Demo Founder"),
    ("investor", "investor", "Demo Investor"),
    ("mentor", "mentor", "Demo Mentor"),
]

STARTUPS = [
    {
        "name": "FreshFarm",
        "location": "Hyderabad",
        "industry": "agriculture",
        "budget_inr": 500_000,
        "stage": "mvp",
        "business_model": "b2b2c",
        "idea": "A farm-to-retail platform that connects smallholder farmers with neighbourhood stores and households for fresher produce and fairer prices.",
        "target_audience": "Smallholder farmers, neighbourhood grocery stores and urban households that buy fresh produce weekly.",
        "problem": "Farmers lose a large share of their margin to intermediaries and stores receive produce that is days old.",
        "solution": "A mobile ordering app and local collection points that move produce from farm to store within one day.",
        "unique_value_proposition": "Same-day produce from named farms with transparent pricing for both sides.",
        "revenue_model": "A small commission on each order plus a monthly subscription for stores.",
        "funding_needed_inr": 1_500_000,
        "team_size": 4,
        "launch_timeline": "already_launched",
        "available_resources": "A collection point on a partner farm and two delivery bikes.",
        "evidence_notes": "Pilot with 12 stores over six weeks. Stores reordered weekly and farmers reported faster payment.",
    },
    {
        "name": "MediTrack Rural",
        "location": "Bengaluru",
        "industry": "healthtech",
        "budget_inr": 1_200_000,
        "stage": "prototype",
        "business_model": "b2b",
        "idea": "A simple record and follow-up tracker that helps rural primary health centres monitor patients with long-term conditions.",
        "target_audience": "Primary health centres and community health workers in rural districts.",
        "problem": "Patients with long-term conditions miss follow-up visits because centres track them on paper.",
        "solution": "An offline-first mobile app with reminders and a shared patient list for each centre.",
        "unique_value_proposition": "Works without a stable connection and needs under an hour of training.",
        "revenue_model": "An annual licence per health centre with a training and support fee.",
        "funding_needed_inr": 3_000_000,
        "team_size": 5,
        "launch_timeline": "6_to_12_months",
        "available_resources": "A clinical adviser and a prototype tested in one centre.",
        "evidence_notes": None,
    },
    {
        "name": "LearnLoop",
        "location": "Pune",
        "industry": "edtech",
        "budget_inr": 800_000,
        "stage": "idea",
        "business_model": "b2c",
        "idea": "A peer-learning app where school students form small study groups and get short, guided practice sessions in their own language.",
        "target_audience": "School students in grades 8 to 10 and their parents in tier-2 cities.",
        "problem": "Students in smaller cities have little access to affordable practice and feedback outside class.",
        "solution": "Small study groups with weekly guided sessions and short quizzes in the student's language.",
        "unique_value_proposition": "Learning with friends in your own language at a low monthly price.",
        "revenue_model": "A monthly subscription paid by parents with a free tier for one group.",
        "funding_needed_inr": None,
        "team_size": 2,
        "launch_timeline": "3_to_6_months",
        "available_resources": None,
        "evidence_notes": None,
    },
]


def seed_core(db: Session) -> None:
    password = settings.SEED_DEMO_PASSWORD or DEFAULT_DEMO_PASSWORD
    users: dict[str, User] = {}
    for prefix, role, full_name in USERS:
        email = f"{prefix}@{DOMAIN}"
        u = db.scalar(select(User).where(User.email == email))
        if u is None:
            u = User(email=email, password_hash=hash_password(password), full_name=full_name, role=role, is_demo=True)
            db.add(u)
            db.flush()
        users[prefix] = u
    founder = users["founder"]

    # entrepreneur profile, key: user_id
    if db.scalar(select(EntrepreneurProfile.id).where(EntrepreneurProfile.user_id == founder.id)) is None:
        db.add(EntrepreneurProfile(
            user_id=founder.id,
            headline="Example profile: first-time founder building in India",
            bio="Demo data. This profile is an example created by the seed script.",
            location="Hyderabad",
            background="Example background: operations and community building.",
        ))

    provider = MockProvider()
    val_model = REPORT_MODELS["validation"]
    for spec in STARTUPS:
        s = db.scalar(select(Startup).where(Startup.owner_id == founder.id, Startup.name == spec["name"]))
        if s is None:
            s = Startup(owner_id=founder.id, is_demo=True, visibility="private", shared_sections=[], **spec)
            db.add(s)
            db.flush()
        # validation report, key: startup_id
        if db.scalar(select(val_model.id).where(val_model.startup_id == s.id)) is None:
            ctx = StartupContext(
                name=s.name, idea=s.idea, industry=s.industry, target_audience=s.target_audience, location=s.location,
                business_model=s.business_model, stage=s.stage, problem=s.problem, solution=s.solution,
                unique_value_proposition=s.unique_value_proposition, revenue_model=s.revenue_model,
                budget_inr=s.budget_inr, team_size=s.team_size, launch_timeline=s.launch_timeline,
                funding_needed_inr=s.funding_needed_inr, available_resources=s.available_resources,
                evidence_notes=s.evidence_notes,
            )
            content = enrich("validation", provider.generate("validation", ctx).model_dump(mode="json"), s.budget_inr, s.evidence_notes)
            now = utcnow()
            db.add(val_model(
                startup_id=s.id, content=content, input_version=s.input_version, is_mock=True, model="mock",
                generated_at=now, **report_extra_columns("validation", content),
            ))

    # welcome notification, key: (user_id, 'seed:welcome'), created once for ever
    create_notification(
        db, founder.id, "welcome",
        "Welcome to VentureBridge AI (demo)",
        "Demo data: this account was created by the seed script. Explore the example startups and reports.",
        link="/entrepreneur/dashboard", dedupe_key="seed:welcome", dedupe_once=True,
    )


STRATEGY_KINDS = ("swot", "market", "competitors", "marketing", "cost", "business_plan")  # cost before plan (design 8.7)


def seed_strategy(db: Session) -> None:
    """The six Phase 2 report kinds for each demo startup. Key per table: startup_id (design 14)."""
    from app.api.routers.ai import context_for

    founder = db.scalar(select(User).where(User.email == f"founder@{DOMAIN}"))
    if founder is None:
        return
    provider = MockProvider()
    for spec in STARTUPS:
        s = db.scalar(select(Startup).where(Startup.owner_id == founder.id, Startup.name == spec["name"]))
        if s is None:
            continue
        for kind in STRATEGY_KINDS:
            model = REPORT_MODELS[kind]
            if db.scalar(select(model.id).where(model.startup_id == s.id)) is not None:
                continue
            db.flush()  # the business plan context reads the cost row inserted just before
            ctx = context_for(db, s, kind)
            content = enrich(kind, provider.generate(kind, ctx).model_dump(mode="json"), s.budget_inr, s.evidence_notes)
            db.add(model(
                startup_id=s.id, content=content, input_version=s.input_version, is_mock=True, model="mock",
                generated_at=utcnow(), **report_extra_columns(kind, content),
            ))
    db.flush()


SHARING = {  # demo startups made discoverable with some shared sections
    "FreshFarm": ["validation", "swot", "market"],
    "MediTrack Rural": ["validation", "swot"],
    "LearnLoop": ["validation"],
}


def seed_network(db: Session) -> None:
    """Phase 3 demo data. Every insert is a look-up on its design-14 key; times are relative to first creation only."""
    from datetime import timedelta

    from app.models.network import (
        ConnectionRequest, InvestorMatch, MentorFeedback, MentorshipRequest, MentorshipSession, Message, SavedStartup,
    )
    from app.models.profile import InvestorProfile, MentorProfile
    from app.services.matching import investor_match

    users = {p: db.scalar(select(User).where(User.email == f"{p}@{DOMAIN}")) for p, _, _ in USERS}
    founder, investor, mentor = users["founder"], users["investor"], users["mentor"]
    if None in (founder, investor, mentor):
        return
    startups = {
        spec["name"]: db.scalar(select(Startup).where(Startup.owner_id == founder.id, Startup.name == spec["name"]))
        for spec in STARTUPS
    }
    if any(s is None for s in startups.values()):
        return

    # investor and mentor profiles, key: user_id
    inv = db.scalar(select(InvestorProfile).where(InvestorProfile.user_id == investor.id))
    if inv is None:
        inv = InvestorProfile(
            user_id=investor.id, firm_name="Example Ventures (demo)",
            bio="Demo data. An example investor profile created by the seed script.",
            industries=["agriculture", "healthtech", "edtech"], stages=["prototype", "mvp"],
            locations=["Hyderabad", "Bengaluru"], business_models=["b2b", "b2b2c"],
            ticket_min_inr=500_000, ticket_max_inr=5_000_000, risk_preference="medium",
        )
        db.add(inv)
    if db.scalar(select(MentorProfile.id).where(MentorProfile.user_id == mentor.id)) is None:
        db.add(MentorProfile(
            user_id=mentor.id, headline="Example profile: operations and go-to-market mentor",
            bio="Demo data. An example mentor profile created by the seed script.",
            specializations=["operations", "marketing", "sales"], industries=["agriculture", "healthtech"],
            stages=["idea", "prototype", "mvp"], years_experience=12, availability="open",
        ))
    db.flush()

    # sharing settings (only while a demo startup is still untouched)
    for name, sections in SHARING.items():
        s = startups[name]
        if s.visibility == "private" and not s.shared_sections:
            s.visibility = "discoverable"
            s.shared_sections = sections
    db.flush()

    # match snapshots, key: (investor_id, startup_id)
    now = utcnow()
    for s in startups.values():
        res = investor_match(inv, s)
        if res is None or db.scalar(select(InvestorMatch.id).where(
                InvestorMatch.investor_id == investor.id, InvestorMatch.startup_id == s.id)) is not None:
            continue
        db.add(InvestorMatch(investor_id=investor.id, startup_id=s.id, match_pct=res.match_pct,
                             breakdown=res.breakdown, computed_at=now))

    # saved startup, key: (investor_id, startup_id)
    fresh = startups["FreshFarm"]
    if db.scalar(select(SavedStartup.id).where(SavedStartup.investor_id == investor.id, SavedStartup.startup_id == fresh.id)) is None:
        db.add(SavedStartup(investor_id=investor.id, startup_id=fresh.id))

    # connections, key: (startup_id, investor_id): FreshFarm accepted, MediTrack Rural pending
    def connection(name: str, status: str, initiated_by: str, message: str):
        s = startups[name]
        c = db.scalar(select(ConnectionRequest).where(ConnectionRequest.startup_id == s.id, ConnectionRequest.investor_id == investor.id))
        if c is None:
            c = ConnectionRequest(
                startup_id=s.id, entrepreneur_id=founder.id, investor_id=investor.id, initiated_by=initiated_by,
                message=message, status=status, responded_at=now if status == "accepted" else None,
            )
            db.add(c)
        return c

    connection("FreshFarm", "accepted", "investor", "Demo data: we like your pilot results and would like to talk.")
    connection("MediTrack Rural", "pending", "entrepreneur", "Demo data: sharing our prototype progress for your review.")

    # mentorship, key: (startup_id, mentor_id)
    m = db.scalar(select(MentorshipRequest).where(MentorshipRequest.startup_id == fresh.id, MentorshipRequest.mentor_id == mentor.id))
    if m is None:
        m = MentorshipRequest(
            startup_id=fresh.id, entrepreneur_id=founder.id, mentor_id=mentor.id,
            goal="Demo data: plan the next step for scaling collection points.", status="accepted", responded_at=now,
        )
        db.add(m)
        db.flush()
    # sessions, key: (mentorship_id, topic); times relative to first creation only
    for topic, delta, status, notes in (
        ("Demo session: pricing review", timedelta(days=-7), "completed", "Demo notes: agreed to test two price points."),
        ("Demo session: store onboarding plan", timedelta(days=3), "scheduled", None),
    ):
        if db.scalar(select(MentorshipSession.id).where(MentorshipSession.mentorship_id == m.id, MentorshipSession.topic == topic)) is None:
            db.add(MentorshipSession(
                mentorship_id=m.id, scheduled_at=now + delta, duration_minutes=45, topic=topic, notes=notes,
                status=status, created_by_id=mentor.id,
            ))

    # feedback, key: (startup_id, mentor_id, title)
    title = "Demo feedback: tighten the pilot metrics"
    if db.scalar(select(MentorFeedback.id).where(
            MentorFeedback.startup_id == fresh.id, MentorFeedback.mentor_id == mentor.id, MentorFeedback.title == title)) is None:
        db.add(MentorFeedback(
            startup_id=fresh.id, mentor_id=mentor.id, kind="feedback", section="validation", title=title,
            body="Demo data. Track reorder rate and delivery time per store so the next review has numbers to discuss.",
        ))

    # messages: skip when any message already exists between the demo pair
    def thread(a: User, b: User, lines: list[tuple[User, str]]) -> None:
        exists = db.scalar(select(Message.id).where(
            ((Message.sender_id == a.id) & (Message.recipient_id == b.id)) | ((Message.sender_id == b.id) & (Message.recipient_id == a.id))
        ).limit(1))
        if exists is not None:
            return
        for i, (sender, body) in enumerate(lines):
            recipient = b if sender.id == a.id else a
            at = now - timedelta(minutes=30 - 10 * i)
            db.add(Message(sender_id=sender.id, recipient_id=recipient.id, body=body, created_at=at, updated_at=at,
                           read_at=at if i < len(lines) - 1 else None))

    thread(investor, founder, [
        (investor, "Demo data: thanks for connecting. Could you share your latest order numbers?"),
        (founder, "Demo data: happy to. We averaged a few repeat orders per store each week during the pilot."),
        (investor, "Demo data: great, let's set up a call next week."),
    ])
    thread(mentor, founder, [
        (mentor, "Demo data: welcome aboard. Please send the store list before our next session."),
        (founder, "Demo data: will do, sharing it tomorrow."),
    ])

    # notifications, key: (user_id, 'seed:<name>'), created once for ever
    create_notification(db, investor.id, "connection_requested", "Connection request (demo)",
                        "Demo data: a founder asked to connect about MediTrack Rural.",
                        link="/investor/connections", dedupe_key="seed:connection-request", dedupe_once=True)
    create_notification(db, founder.id, "mentorship_accepted", "Mentorship accepted (demo)",
                        "Demo data: your mentorship request for FreshFarm was accepted.",
                        link="/entrepreneur/mentors", dedupe_key="seed:mentorship-accepted", dedupe_once=True)
    create_notification(db, founder.id, "connection_accepted", "Connection accepted (demo)",
                        "Demo data: an investor accepted your connection about FreshFarm.",
                        link="/messages", dedupe_key="seed:connection-accepted", dedupe_once=True)
    db.flush()


def seed_roadmap(db: Session) -> None:
    """Mock roadmap for each demo startup. Key: (startup_id, stage). FreshFarm gets two milestones already done."""
    from datetime import timedelta

    from app.api.routers.ai import context_for
    from app.models.milestone import StartupMilestone

    founder = db.scalar(select(User).where(User.email == f"founder@{DOMAIN}"))
    if founder is None:
        return
    provider = MockProvider()
    today = utcnow().date()
    for spec in STARTUPS:
        s = db.scalar(select(Startup).where(Startup.owner_id == founder.id, Startup.name == spec["name"]))
        if s is None:
            continue
        for pos, st in enumerate(provider.generate("roadmap", context_for(db, s, "roadmap")).stages):
            if db.scalar(select(StartupMilestone.id).where(StartupMilestone.startup_id == s.id, StartupMilestone.stage == st.stage)) is not None:
                continue
            done = s.name == "FreshFarm" and pos < 2
            db.add(StartupMilestone(
                startup_id=s.id, stage=st.stage, position=pos, title=st.title, description=st.description,
                due_date=today + timedelta(days=st.target_offset_days), status="done" if done else "todo",
                tasks=[{"id": f"t{n}", "text": t, "done": done} for n, t in enumerate(st.tasks, 1)],
                is_mock=True, completed_at=utcnow() if done else None,
            ))
    db.flush()


def main() -> int:
    if settings.APP_ENV != "development":
        print("Seed skipped: APP_ENV is not 'development'.")
        return 1
    with SessionLocal() as db:
        seed_core(db)
        db.commit()
        if PHASE >= 2:
            seed_strategy(db)
            db.commit()
        if PHASE >= 3:
            seed_network(db)
            db.commit()
        if PHASE >= 4:
            seed_roadmap(db)
            db.commit()
    pw_note = "the SEED_DEMO_PASSWORD value" if settings.SEED_DEMO_PASSWORD else DEFAULT_DEMO_PASSWORD
    print(f"Seed complete (phase {PHASE}). Demo users use password: {pw_note}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
