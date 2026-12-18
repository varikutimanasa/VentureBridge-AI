"""Roadmap helpers (design sections 8.7 and 8.8): milestone payloads, the untouched rule and progress counts."""

import uuid

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.milestone import STAGES, StartupMilestone

TOTAL = len(STAGES)


def is_untouched(m) -> bool:
    """A milestone the founder and mentors have not worked on: todo, no ticked task, never edited through PATCH."""
    return m.status == "todo" and not any(t.get("done") for t in (m.tasks or [])) and m.updated_by_id is None


def milestone_out(m: StartupMilestone) -> dict:
    tasks = list(m.tasks or [])
    return {
        "id": str(m.id), "stage": m.stage, "position": m.position, "title": m.title, "description": m.description,
        "due_date": m.due_date.isoformat() if m.due_date else None, "status": m.status, "tasks": tasks,
        "tasks_done": sum(1 for t in tasks if t.get("done")), "tasks_total": len(tasks), "is_mock": m.is_mock,
        "completed_at": m.completed_at, "updated_at": m.updated_at,
    }


def milestones_for(db: Session, startup_id: uuid.UUID) -> list[StartupMilestone]:
    return list(db.scalars(
        select(StartupMilestone).where(StartupMilestone.startup_id == startup_id).order_by(StartupMilestone.position)
    ))


def preview(rows: list[StartupMilestone]) -> dict:
    """Which stages a regeneration would replace and which it would keep."""
    keep = [m.stage for m in rows if not is_untouched(m)]
    return {"replace": [s for s in STAGES if s not in keep], "keep": keep}


def roadmap_out(db: Session, startup_id: uuid.UUID) -> dict:
    rows = milestones_for(db, startup_id)
    return {
        "startup_id": str(startup_id),
        "generated": bool(rows),
        "is_mock": any(m.is_mock for m in rows),
        "milestones": [milestone_out(m) for m in rows],
        "done_count": sum(1 for m in rows if m.status == "done"),
        "total": TOTAL,
        "regeneration_preview": preview(rows),
    }


def progress_for(db: Session, startup_ids: list[uuid.UUID]) -> dict[uuid.UUID, int]:
    """Done milestone count per startup (startups with none are absent)."""
    if not startup_ids:
        return {}
    rows = db.execute(
        select(StartupMilestone.startup_id, func.count())
        .where(StartupMilestone.startup_id.in_(startup_ids), StartupMilestone.status == "done")
        .group_by(StartupMilestone.startup_id)
    )
    return {sid: n for sid, n in rows}
