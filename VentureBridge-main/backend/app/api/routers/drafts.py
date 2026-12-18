from fastapi import APIRouter, Depends, Response
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.core import rate_limit as rl
from app.db.base import utcnow
from app.db.session import get_db
from app.models.draft import StartupDraft
from app.models.user import User
from app.schemas.draft import DraftEnvelope, DraftIn, DraftOut

router = APIRouter(prefix="/startup-drafts", tags=["drafts"])
Entrepreneur = Depends(require_role("entrepreneur"))


def _out(d: StartupDraft) -> DraftOut:
    return DraftOut(step=d.step, data=d.data, updated_at=d.updated_at)


@router.get("/current", response_model=DraftEnvelope)
def get_draft(user: User = Entrepreneur, db: Session = Depends(get_db)):
    d = db.scalar(select(StartupDraft).where(StartupDraft.owner_id == user.id))
    return DraftEnvelope(draft=_out(d) if d else None)


@router.put("/current", response_model=DraftEnvelope, dependencies=[rl.rate_limit("draft_put", 60, 60, key="user")])
def put_draft(body: DraftIn, user: User = Entrepreneur, db: Session = Depends(get_db)):
    now = utcnow()
    stmt = insert(StartupDraft).values(
        owner_id=user.id, step=body.step, data=body.data, created_at=now, updated_at=now,
    )
    stmt = stmt.on_conflict_do_update(
        index_elements=["owner_id"],
        set_={"step": stmt.excluded.step, "data": stmt.excluded.data, "updated_at": stmt.excluded.updated_at},
    )
    db.execute(stmt)
    db.commit()
    d = db.scalar(select(StartupDraft).where(StartupDraft.owner_id == user.id))
    return DraftEnvelope(draft=_out(d))


@router.delete("/current", status_code=204)
def delete_draft(user: User = Entrepreneur, db: Session = Depends(get_db)):
    db.execute(delete(StartupDraft).where(StartupDraft.owner_id == user.id))
    db.commit()
    return Response(status_code=204)
