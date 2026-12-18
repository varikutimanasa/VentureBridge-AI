from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import current_user
from app.db.session import get_db
from app.models.network import MentorshipRequest
from app.models.startup import Startup
from app.models.user import User
from app.services.startups import like_escape

router = APIRouter(tags=["search"])
MAX_RESULTS = 8


@router.get("/search")
def search(q: str = Query("", max_length=100), user: User = Depends(current_user), db: Session = Depends(get_db)):
    """Role-scoped startup name matches: entrepreneur own, investor discoverable, mentor accepted mentorships."""
    term = q.strip()
    if not term:
        return {"startups": []}
    stmt = select(Startup).where(Startup.name.ilike(f"%{like_escape(term)}%", escape="\\"))
    if user.role == "entrepreneur":
        stmt = stmt.where(Startup.owner_id == user.id)
    elif user.role == "investor":
        stmt = stmt.where(Startup.visibility == "discoverable")
    else:
        stmt = stmt.where(Startup.id.in_(
            select(MentorshipRequest.startup_id).where(
                MentorshipRequest.mentor_id == user.id, MentorshipRequest.status == "accepted")
        ))
    rows = db.scalars(stmt.order_by(Startup.updated_at.desc(), Startup.id).limit(MAX_RESULTS))
    return {"startups": [{"id": str(s.id), "name": s.name, "industry": s.industry, "stage": s.stage} for s in rows]}
