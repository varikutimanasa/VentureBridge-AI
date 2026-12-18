"""Phase 2 editing endpoints: marketing task completion and business plan edits (design section 5)."""

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import AfterValidator, Field, field_validator
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_owned_startup, require_role
from app.core.errors import ApiError, not_found
from app.db.base import utcnow
from app.db.session import get_db
from app.models.reports import REPORT_MODELS
from app.models.user import User
from app.schemas.common import StrictModel, clean_text
from app.services.ai.schemas import PLAN_KEYS
from app.services.startups import report_out

router = APIRouter(prefix="/startups/{startup_id}", tags=["strategy"])
Entrepreneur = Depends(require_role("entrepreneur"))

PlanEdit = Annotated[str, Field(min_length=1, max_length=4000), AfterValidator(clean_text)]


class TaskToggle(StrictModel):
    completed: bool


class PlanEdits(StrictModel):
    sections: dict[str, PlanEdit]

    @field_validator("sections")
    @classmethod
    def _keys(cls, v: dict) -> dict:
        if not v:
            raise ValueError("Provide at least one section to edit.")
        unknown = [k for k in v if k not in PLAN_KEYS]
        if unknown:
            raise ValueError(f"Unknown section: {unknown[0]}")
        return v


def _locked_row(db: Session, kind: str, startup_id: uuid.UUID):
    model = REPORT_MODELS[kind]
    row = db.scalar(select(model).where(model.startup_id == startup_id).with_for_update())
    if row is None:
        raise ApiError(409, "NOT_GENERATED", "This analysis has not been generated yet.")
    return row


@router.patch("/marketing/tasks/{task_id}")
def toggle_task(startup_id: uuid.UUID, task_id: str, body: TaskToggle, user: User = Entrepreneur, db: Session = Depends(get_db)):
    s = get_owned_startup(db, user, startup_id)
    row = _locked_row(db, "marketing", s.id)
    ids = [t["id"] for w in row.content.get("action_plan_30d", []) for t in w.get("tasks", [])]
    if task_id not in ids:
        raise not_found()
    done = [i for i in ids if i in set(row.completed_task_ids or [])]  # drops ids no longer in the plan
    if body.completed and task_id not in done:
        done.append(task_id)
    if not body.completed:
        done = [i for i in done if i != task_id]
    row.completed_task_ids = [i for i in ids if i in set(done)]  # plan order
    db.commit()
    db.refresh(row)
    return report_out("marketing", row, s)


@router.patch("/business-plan")
def edit_plan(startup_id: uuid.UUID, body: PlanEdits, user: User = Entrepreneur, db: Session = Depends(get_db)):
    s = get_owned_startup(db, user, startup_id)
    row = _locked_row(db, "business_plan", s.id)
    merged = dict(row.edited_sections or {})
    merged.update(body.sections)
    row.edited_sections = merged
    row.edited_at = utcnow()
    db.commit()
    db.refresh(row)
    return report_out("business_plan", row, s)


@router.delete("/business-plan/edits")
def discard_plan_edits(startup_id: uuid.UUID, user: User = Entrepreneur, db: Session = Depends(get_db)):
    s = get_owned_startup(db, user, startup_id)
    row = _locked_row(db, "business_plan", s.id)
    row.edited_sections = {}
    row.edited_at = None
    db.commit()
    db.refresh(row)
    return report_out("business_plan", row, s)
