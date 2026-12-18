"""Password reset tokens (design section 4). Only sha256(token) is stored."""

import logging
import secrets
from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import hash_token
from app.models.token import PasswordResetToken
from app.models.user import User

reset_log = logging.getLogger("venturebridge.reset")


def hash_reset_token(token: str) -> str:
    return hash_token(token)


def reset_link(token: str) -> str:
    # The token is in the URL fragment so it never reaches server logs or referrers.
    return f"{settings.FRONTEND_ORIGIN.rstrip('/')}/reset-password#token={token}"


def issue_reset_token(db: Session, user: User) -> str:
    """Create a fresh token for the user, retire older ones, and log the link (development only)."""
    now = datetime.now(timezone.utc)
    db.execute(delete(PasswordResetToken).where(PasswordResetToken.user_id == user.id, PasswordResetToken.expires_at <= now))
    db.execute(
        update(PasswordResetToken)
        .where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))
        .values(used_at=now)
    )
    token = secrets.token_urlsafe(32)
    db.add(PasswordResetToken(
        user_id=user.id, token_hash=hash_reset_token(token), expires_at=now + timedelta(minutes=settings.RESET_TOKEN_MINUTES),
    ))
    db.flush()
    if settings.APP_ENV == "development":
        reset_log.info("PASSWORD RESET LINK for %s: %s", user.email, reset_link(token))
    return token
