"""Phase 4 roadmap endpoints (design sections 5 and 8.8)."""

import re
import threading
import time
import uuid
from datetime import date, timedelta
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from pydantic import AfterValidator, Field, field_validator, model_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_owned_startup, require_role
from app.api.routers.ai import context_for
from app.core import rate_limit as rl
from app.core.config import settings
from app.core.errors import ApiError, not_found
from app.db.base import utcnow
from app.db.session import SessionLocal, get_db
from app.models.milestone import StartupMilestone
from app.models.user import User
from app.schemas.common import StrictModel, clean_text
from app.services.ai.provider import get_provider
from app.services.roadmap import is_untouched, milestone_out, roadmap_out
from app.services.sharing import collaborator_access, milestone_for

router = APIRouter(tags=["roadmap"])
Entrepreneur = Depends(require_role("entrepreneur"))
Authed = Depends(require_role("entrepreneur", "mentor"))

_locks: set[uuid.UUID] = set()
_locks_guard = threading.Lock()

_TASK_ID = re.compile(r"^[A-Za-z0-9_-]{1,20}$")


class TaskIn(StrictModel):
    id: str
    text: Annotated[str, Field(min_length=1, max_length=200), AfterValidator(clean_text)]
    done: bool

    @field_validator("id")
    @classmethod
    def _id(cls, v: str) -> str:
        if not _TASK_ID.match(v):
            raise ValueError("Task id must be 1-20 letters, digits, - or _.")
        return v


class MilestonePatch(StrictModel):
    title: Annotated[str, Field(min_length=1, max_length=120), AfterValidator(clean_text)] | None = None
    description: Annotated[str, Field(max_length=500), AfterValidator(clean_text)] | None = None
    due_date: date | None = None
    status: Literal["todo", "in_progress", "done"] | None = None
    tasks: Annotated[list[TaskIn], Field(max_length=12)] | None = None

    @model_validator(mode="after")
    def _checks(self):
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        for name in ("title", "status", "tasks"):
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"{name} cannot be null.")
        if self.tasks is not None and len({t.id for t in self.tasks}) != len(self.tasks):
            raise ValueError("Task ids must be unique.")
        return self


@router.post("/startups/{startup_id}/roadmap/generate")
def generate(startup_id: uuid.UUID, user: User = Entrepreneur, db: Session = Depends(get_db)):
    s = get_owned_startup(db, user, startup_id)
    rl.check("ai", str(user.id), settings.AI_RATE_LIMIT_PER_MIN, 60)
    deadline = time.monotonic() + settings.AI_TIMEOUT_SECONDS
    ctx = context_for(db, s, "roadmap")
    with _locks_guard:
        if startup_id in _locks:
            raise ApiError(409, "CONFLICT", "Generation is already in progress for this startup.")
        _locks.add(startup_id)
    try:
        db.commit()
        db.close()  # release the pooled connection before the slow provider call
        provider = get_provider()
        result = provider.generate("roadmap", ctx, deadline)
        today = utcnow().date()
        replaced: list[str] = []
        kept: list[str] = []
        with SessionLocal() as db2:
            # Re-check the untouched rule now, with the rows locked: an edit made while the model ran is kept.
            existing = {
                m.stage: m for m in db2.scalars(
                    select(StartupMilestone).where(StartupMilestone.startup_id == startup_id).with_for_update()
                )
            }
            try:
                for pos, st in enumerate(result.stages):
                    values = dict(
                        title=st.title, description=st.description, due_date=today + timedelta(days=st.target_offset_days),
                        tasks=[{"id": f"t{n}", "text": t, "done": False} for n, t in enumerate(st.tasks, 1)],
                        is_mock=provider.is_mock,
                    )
                    m = existing.get(st.stage)
                    if m is None:
                        db2.add(StartupMilestone(startup_id=startup_id, stage=st.stage, position=pos, status="todo", **values))
                        replaced.append(st.stage)
                    elif is_untouched(m):
                        for k, v in values.items():
                            setattr(m, k, v)
                        m.position = pos
                        replaced.append(st.stage)
                    else:
                        kept.append(st.stage)
                db2.commit()
            except IntegrityError:
                db2.rollback()
                raise not_found()  # startup deleted during generation
            out = roadmap_out(db2, startup_id)
        return {**out, "replaced": replaced, "kept": kept}
    finally:
        with _locks_guard:
            _locks.discard(startup_id)


@router.get("/startups/{startup_id}/roadmap")
def get_roadmap(startup_id: uuid.UUID, user: User = Authed, db: Session = Depends(get_db)):
    s, role = collaborator_access(db, user, startup_id)
    return {**roadmap_out(db, s.id), "role": role}


@router.patch("/milestones/{milestone_id}")
def patch_milestone(milestone_id: uuid.UUID, body: MilestonePatch, user: User = Authed, db: Session = Depends(get_db)):
    m, _ = milestone_for(db, user, milestone_id, for_update=True)
    data = body.model_dump(exclude_unset=True)
    previous = m.status
    for k, v in data.items():
        setattr(m, k, v)
    if m.status != previous:
        m.completed_at = utcnow() if m.status == "done" else None
    m.updated_by_id = user.id
    db.commit()
    db.refresh(m)
    return milestone_out(m)
