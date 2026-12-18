import uuid

from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError, not_found
from app.core.security import TokenError, decode_access_token
from app.db.session import get_db
from app.models.startup import Startup
from app.models.user import User

ACCESS_COOKIE = "vb_access"


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get(ACCESS_COOKIE)
    if not token:
        raise ApiError(401, "NOT_AUTHENTICATED", "Please sign in to continue.")
    try:
        claims = decode_access_token(token)
        uid = uuid.UUID(claims["sub"])
    except TokenError as e:
        raise ApiError(401, e.code, "Your session has expired." if e.code == "TOKEN_EXPIRED" else "Please sign in to continue.")
    except ValueError:
        raise ApiError(401, "NOT_AUTHENTICATED", "Please sign in to continue.")
    user = db.get(User, uid)
    if user is None or not user.is_active:
        raise ApiError(401, "NOT_AUTHENTICATED", "Please sign in to continue.")
    return user


def require_role(*roles: str):
    def dep(user: User = Depends(current_user)) -> User:
        if user.role not in roles:
            raise ApiError(403, "FORBIDDEN_ROLE", "You do not have access to this action.")
        return user

    return dep


def get_owned_startup(db: Session, user: User, startup_id: uuid.UUID, for_update: bool = False) -> Startup:
    q = select(Startup).where(Startup.id == startup_id, Startup.owner_id == user.id)
    if for_update:
        q = q.with_for_update()
    s = db.scalar(q)
    if s is None:
        raise not_found()
    return s


def owned_startup(
    startup_id: uuid.UUID,
    user: User = Depends(require_role("entrepreneur")),
    db: Session = Depends(get_db),
) -> Startup:
    return get_owned_startup(db, user, startup_id)
