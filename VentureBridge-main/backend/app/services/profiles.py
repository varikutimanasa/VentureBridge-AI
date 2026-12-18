from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.profile import EntrepreneurProfile, InvestorProfile, MentorProfile
from app.models.user import User


def has_profile(db: Session, user: User) -> bool:
    """A profile row exists for the user's role."""
    model = {"entrepreneur": EntrepreneurProfile, "investor": InvestorProfile, "mentor": MentorProfile}.get(user.role)
    if model is None:
        return False
    return db.scalar(select(model.id).where(model.user_id == user.id)) is not None
