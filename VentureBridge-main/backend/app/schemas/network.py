"""Phase 3 request bodies and whitelist output constructors (design sections 5 and 6).

Output constructors build dicts from explicit keys. None of them can emit email, password_hash,
created_at of a user, is_active or owner_id of a startup.
"""

import uuid
from typing import Annotated, Literal

from pydantic import AwareDatetime, Field, field_validator

from app.schemas.common import CleanStr, StrictModel

SECTION_KEYS = ("validation", "swot", "market", "competitors", "marketing", "business_plan", "cost")
SectionKey = Literal["validation", "swot", "market", "competitors", "marketing", "business_plan", "cost"]
Message500 = Annotated[CleanStr, Field(min_length=1, max_length=500)]


class ConnectionCreate(StrictModel):
    startup_id: uuid.UUID
    investor_id: uuid.UUID | None = None
    message: Message500


class ConnectionAction(StrictModel):
    action: Literal["accept", "decline", "withdraw", "end"]


class MentorshipCreate(StrictModel):
    startup_id: uuid.UUID
    mentor_id: uuid.UUID
    goal: Message500


class MentorshipAction(StrictModel):
    action: Literal["accept", "decline", "withdraw", "end"]


class SessionCreate(StrictModel):
    scheduled_at: AwareDatetime
    duration_minutes: Annotated[int, Field(ge=15, le=240)]
    topic: Annotated[CleanStr, Field(min_length=1, max_length=120)]

    @field_validator("duration_minutes")
    @classmethod
    def _multiple_of_five(cls, v: int) -> int:
        if v % 5:
            raise ValueError("Duration must be a multiple of 5 minutes.")
        return v


class SessionAction(StrictModel):
    action: Literal["cancel", "complete"]
    notes: Annotated[CleanStr, Field(max_length=1000)] | None = None


class FeedbackCreate(StrictModel):
    kind: Literal["feedback", "guidance"]
    section: SectionKey | None = None
    title: Annotated[CleanStr, Field(min_length=1, max_length=120)]
    body: Annotated[CleanStr, Field(min_length=1, max_length=2000)]


class SharingUpdate(StrictModel):
    visibility: Literal["private", "discoverable"]
    shared_sections: Annotated[list[SectionKey], Field(max_length=7)]

    @field_validator("shared_sections")
    @classmethod
    def _unique(cls, v: list[str]) -> list[str]:
        if len(set(v)) != len(v):
            raise ValueError("Sections must be unique.")
        return v


class SaveStartup(StrictModel):
    startup_id: uuid.UUID


# ---- output constructors ----

def counterpart(user, show_name: bool = True) -> dict:
    return {"id": str(user.id), "full_name": user.full_name if show_name else None, "role": user.role}


def startup_summary(s) -> dict:
    """Redacted overview used in investor-facing lists (overview fields only)."""
    return {
        "id": str(s.id), "name": s.name, "industry": s.industry, "stage": s.stage, "location": s.location,
        "business_model": s.business_model, "funding_needed_inr": s.funding_needed_inr, "budget_inr": s.budget_inr,
        "is_demo": s.is_demo,
    }


def connection_out(c, startup, other, viewer_role: str, investor_firm: str | None = None) -> dict:
    """ConnectionOut. `other` is the counterpart user. The name shows only once accepted or ended, except that
    an entrepreneur always sees the investor's professional firm label."""
    show = c.status in ("accepted", "ended")
    out = {
        "id": str(c.id), "startup_id": str(c.startup_id), "initiated_by": c.initiated_by, "message": c.message,
        "status": c.status, "last_activity_at": c.updated_at,
        "responded_at": c.responded_at, "counterpart": counterpart(other, show),
    }
    if viewer_role == "entrepreneur":
        out["startup_name"] = startup.name if startup is not None else None
        out["investor_firm"] = investor_firm
        out["startup"] = None
    else:
        available = startup is not None and startup.visibility == "discoverable"
        out["startup_name"] = startup.name if available else None
        out["startup"] = startup_summary(startup) if available else None
        out["available"] = available
    return out


def mentorship_out(m, startup, other, viewer_role: str, headline: str | None = None) -> dict:
    """MentorshipOut. A mentor sees the minimal payload unless the mentorship is accepted."""
    if viewer_role == "mentor":
        out = {
            "id": str(m.id), "startup_name": startup.name, "industry": startup.industry, "stage": startup.stage,
            "goal": m.goal, "status": m.status,
        }
        if m.status in ("accepted", "ended"):
            out.update({
                "startup_id": str(m.startup_id) if m.status == "accepted" else None,
                "counterpart": counterpart(other, True), "last_activity_at": m.updated_at, "responded_at": m.responded_at,
            })
        return out
    return {
        "id": str(m.id), "startup_id": str(m.startup_id), "startup_name": startup.name, "goal": m.goal,
        "status": m.status, "last_activity_at": m.updated_at, "responded_at": m.responded_at,
        "counterpart": counterpart(other, True), "mentor_headline": headline,
    }


def session_out(s, other, startup_name: str | None, mentorship_status: str, viewer_role: str) -> dict:
    return {
        "id": str(s.id), "mentorship_id": str(s.mentorship_id), "scheduled_at": s.scheduled_at,
        "duration_minutes": s.duration_minutes, "topic": s.topic,
        "notes": s.notes, "status": s.status, "startup_name": startup_name, "mentorship_status": mentorship_status,
        "counterpart": counterpart(other, True), "viewer_role": viewer_role,
    }


def feedback_out(f, mentor) -> dict:
    return {
        "id": str(f.id), "startup_id": str(f.startup_id), "kind": f.kind, "section": f.section, "title": f.title,
        "body": f.body, "posted_at": f.created_at, "mentor": counterpart(mentor, True),
    }

