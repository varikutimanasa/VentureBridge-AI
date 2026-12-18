from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import require_role
from app.db.session import get_db
from app.models.profile import EntrepreneurProfile
from app.models.user import User
from app.schemas.profile import EntrepreneurProfileOut, EntrepreneurProfilePatch

router = APIRouter(prefix="/entrepreneurs", tags=["profiles"])
Entrepreneur = Depends(require_role("entrepreneur"))


def _out(p: EntrepreneurProfile | None) -> EntrepreneurProfileOut:
    if p is None:
        return EntrepreneurProfileOut()
    return EntrepreneurProfileOut(
        headline=p.headline, bio=p.bio, location=p.location, background=p.background, exists=True
    )


@router.get("/me", response_model=EntrepreneurProfileOut)
def get_profile(user: User = Entrepreneur, db: Session = Depends(get_db)):
    return _out(db.scalar(select(EntrepreneurProfile).where(EntrepreneurProfile.user_id == user.id)))


@router.patch("/me", response_model=EntrepreneurProfileOut)
def patch_profile(body: EntrepreneurProfilePatch, user: User = Entrepreneur, db: Session = Depends(get_db)):
    p = db.scalar(select(EntrepreneurProfile).where(EntrepreneurProfile.user_id == user.id).with_for_update())
    if p is None:
        p = EntrepreneurProfile(user_id=user.id)
        db.add(p)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(p, k, v)
    db.commit()
    return _out(p)
