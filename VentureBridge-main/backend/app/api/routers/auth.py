import hashlib
import logging
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import JSONResponse
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import ACCESS_COOKIE, current_user
from app.core import rate_limit as rl
from app.core.config import settings
from app.core.errors import ApiError, error_body
from app.core.security import (
    create_access_token, hash_password, hash_token, new_refresh_token, verify_password,
)
from app.db.session import get_db
from app.models.token import PasswordResetToken, RefreshToken
from app.models.user import User
from app.schemas.auth import (
    ChangePasswordIn, ForgotPasswordIn, LoginIn, MeOut, RegisterIn, ResetPasswordIn, UpdateMeIn, UserOut,
)
from app.services.notify import create_notification
from app.services.profiles import has_profile
from app.services.reset import hash_reset_token, issue_reset_token

log = logging.getLogger("venturebridge.auth")
router = APIRouter(prefix="/auth", tags=["auth"])

REFRESH_COOKIE = "vb_refresh"
SESSION_COOKIE = "vb_session"
REFRESH_PATH = "/api/auth"


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _user_out(u: User) -> dict:
    return UserOut(id=u.id, email=u.email, full_name=u.full_name, role=u.role, is_demo=u.is_demo).model_dump(mode="json")


def _set_cookies(resp: Response, user: User, refresh: str, family_started_at: datetime) -> None:
    secure = settings.COOKIE_SECURE
    resp.set_cookie(
        ACCESS_COOKIE, create_access_token(user.id, user.role), max_age=settings.ACCESS_TOKEN_MINUTES * 60,
        httponly=True, samesite="lax", secure=secure, path="/",
    )
    family_end = family_started_at + timedelta(days=settings.REFRESH_FAMILY_MAX_DAYS)
    remaining = int((family_end - _now()).total_seconds())
    refresh_age = max(0, min(settings.REFRESH_TOKEN_DAYS * 86400, remaining))
    resp.set_cookie(
        REFRESH_COOKIE, refresh, max_age=refresh_age, httponly=True, samesite="lax", secure=secure, path=REFRESH_PATH,
    )
    resp.set_cookie(
        SESSION_COOKIE, user.role, max_age=settings.REFRESH_TOKEN_DAYS * 86400,
        httponly=False, samesite="lax", secure=secure, path="/",
    )


def _clear_cookies(resp: Response) -> None:
    secure = settings.COOKIE_SECURE
    resp.delete_cookie(ACCESS_COOKIE, path="/", secure=secure, httponly=True, samesite="lax")
    resp.delete_cookie(REFRESH_COOKIE, path=REFRESH_PATH, secure=secure, httponly=True, samesite="lax")
    resp.delete_cookie(SESSION_COOKIE, path="/", secure=secure, samesite="lax")


def _issue_refresh(db: Session, user: User, request: Request, family_id: uuid.UUID, family_started_at: datetime) -> tuple[str, RefreshToken]:
    raw = new_refresh_token()
    family_end = family_started_at + timedelta(days=settings.REFRESH_FAMILY_MAX_DAYS)
    expires = min(_now() + timedelta(days=settings.REFRESH_TOKEN_DAYS), family_end)
    row = RefreshToken(
        user_id=user.id, family_id=family_id, token_hash=hash_token(raw), expires_at=expires,
        family_started_at=family_started_at, user_agent=(request.headers.get("user-agent") or "")[:200] or None,
    )
    db.add(row)
    db.flush()
    return raw, row


def _login_response(db: Session, user: User, request: Request, status: int) -> JSONResponse:
    started = _now()
    raw, _ = _issue_refresh(db, user, request, uuid.uuid4(), started)
    db.commit()
    resp = JSONResponse(status_code=status, content={"user": _user_out(user)})
    _set_cookies(resp, user, raw, started)
    return resp


@router.post("/register", dependencies=[rl.ip_limit("register", 5, 60)])
def register(body: RegisterIn, request: Request, db: Session = Depends(get_db)):
    if db.scalar(select(User.id).where(User.email == body.email)) is not None:
        raise ApiError(409, "EMAIL_TAKEN", "An account with this email already exists.")
    user = User(email=body.email, password_hash=hash_password(body.password), full_name=body.full_name, role=body.role)
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise ApiError(409, "EMAIL_TAKEN", "An account with this email already exists.")
    return _login_response(db, user, request, 201)


LOGIN_FAIL_LIMIT = 5
LOGIN_FAIL_WINDOW = 15 * 60


@router.post("/login", dependencies=[rl.ip_limit("login", 10, 60)])
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    fail_key = f"login_fail:{rl.client_ip(request)}:{body.email}"
    if rl.limiter.count(fail_key, LOGIN_FAIL_WINDOW) >= LOGIN_FAIL_LIMIT:
        rl.raise_limited(60)
    user = db.scalar(select(User).where(User.email == body.email))
    ok = verify_password(body.password, user.password_hash if user else None)
    if not ok or user is None or not user.is_active:
        rl.limiter.add(fail_key)
        raise ApiError(401, "NOT_AUTHENTICATED", "Incorrect email or password.")
    rl.limiter.clear(fail_key)
    return _login_response(db, user, request, 200)


def _auth_fail(code: str, message: str) -> JSONResponse:
    resp = JSONResponse(status_code=401, content=error_body(code, message))
    _clear_cookies(resp)
    return resp


@router.post("/refresh")
def refresh(request: Request, db: Session = Depends(get_db)):
    raw = request.cookies.get(REFRESH_COOKIE)
    if not raw:
        return _auth_fail("NOT_AUTHENTICATED", "Please sign in to continue.")
    row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw)).with_for_update())
    now = _now()
    if row is None:
        return _auth_fail("NOT_AUTHENTICATED", "Please sign in to continue.")
    if row.revoked_at is not None:
        # Reuse detected: revoke the whole family and commit before responding,
        # because raising would roll the revocation back.
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.family_id == row.family_id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=now)
        )
        db.commit()
        log.warning("Refresh token reuse detected user_id=%s family_id=%s", row.user_id, row.family_id)
        return _auth_fail("TOKEN_REUSE", "Your session is no longer valid. Please sign in again.")
    family_end = row.family_started_at + timedelta(days=settings.REFRESH_FAMILY_MAX_DAYS)
    if row.expires_at <= now or family_end <= now:
        return _auth_fail("NOT_AUTHENTICATED", "Your session has expired. Please sign in again.")
    user = db.get(User, row.user_id)
    if user is None or not user.is_active:
        return _auth_fail("NOT_AUTHENTICATED", "Please sign in to continue.")
    new_raw, new_row = _issue_refresh(db, user, request, row.family_id, row.family_started_at)
    row.revoked_at = now
    row.replaced_by_id = new_row.id
    db.commit()
    resp = JSONResponse(status_code=200, content={"user": _user_out(user)})
    _set_cookies(resp, user, new_raw, row.family_started_at)
    return resp


@router.post("/logout", status_code=204)
def logout(request: Request, db: Session = Depends(get_db)):
    raw = request.cookies.get(REFRESH_COOKIE)
    if raw:
        row = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == hash_token(raw)))
        if row is not None:
            db.execute(
                update(RefreshToken)
                .where(RefreshToken.family_id == row.family_id, RefreshToken.revoked_at.is_(None))
                .values(revoked_at=_now())
            )
            db.commit()
    resp = Response(status_code=204)
    _clear_cookies(resp)
    return resp


def _me_out(db: Session, user: User) -> MeOut:
    return MeOut(
        id=user.id, email=user.email, full_name=user.full_name, role=user.role, is_demo=user.is_demo,
        has_profile=has_profile(db, user),
    )


@router.get("/me", response_model=MeOut)
def me(user: User = Depends(current_user), db: Session = Depends(get_db)):
    return _me_out(db, user)


@router.patch("/me", response_model=MeOut)
def update_me(body: UpdateMeIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.full_name = body.full_name
    db.commit()
    return _me_out(db, user)


# ---- password reset (design section 4) ----
RESET_ACCEPTED = {
    "status": "accepted",
    "delivery": "backend_log",
    "message": (
        "If an account exists for this email, a reset link was written to the backend log. No email is sent."
    ),
}
RESET_INVALID = "This reset link is invalid or has expired. Request a new one."


@router.post("/forgot-password", status_code=202, dependencies=[rl.ip_limit("forgot_ip", 5, 3600)])
def forgot_password(body: ForgotPasswordIn, db: Session = Depends(get_db)):
    # Outside development there is no delivery channel: fail closed before any DB access.
    if settings.APP_ENV != "development":
        raise ApiError(503, "NOT_CONFIGURED", "Password reset by email is not available on this server.")
    rl.check("forgot_email", hashlib.sha256(body.email.encode("utf-8")).hexdigest(), 3, 3600)
    user = db.scalar(select(User).where(User.email == body.email))
    if user is not None and user.is_active:
        issue_reset_token(db, user)
        db.commit()
    return RESET_ACCEPTED


@router.post("/reset-password", status_code=204, dependencies=[rl.ip_limit("reset_ip", 10, 3600)])
def reset_password(body: ResetPasswordIn, db: Session = Depends(get_db)):
    now = _now()
    row = db.scalar(
        select(PasswordResetToken).where(PasswordResetToken.token_hash == hash_reset_token(body.token)).with_for_update()
    )
    if row is None or row.used_at is not None or row.expires_at <= now:
        raise ApiError(400, "RESET_TOKEN_INVALID", RESET_INVALID)
    user = db.get(User, row.user_id)
    if user is None or not user.is_active:
        raise ApiError(400, "RESET_TOKEN_INVALID", RESET_INVALID)
    user.password_hash = hash_password(body.new_password)
    row.used_at = now
    db.execute(
        update(PasswordResetToken)
        .where(PasswordResetToken.user_id == user.id, PasswordResetToken.used_at.is_(None))
        .values(used_at=now)
    )
    _revoke_all_refresh(db, user.id, now)
    create_notification(
        db, user.id, "password_changed", "Password changed",
        "Your password was reset. If this was not you, sign in and change it again.", link="/settings",
    )
    db.commit()
    return Response(status_code=204)


@router.post("/change-password")
def change_password(
    body: ChangePasswordIn, request: Request, user: User = Depends(current_user), db: Session = Depends(get_db)
):
    rl.check("change_password", str(user.id), 5, 15 * 60)
    if not verify_password(body.current_password, user.password_hash):
        raise ApiError(400, "INVALID_CREDENTIALS", "Your current password is incorrect.")
    user.password_hash = hash_password(body.new_password)
    # Every other session ends; this browser gets a fresh refresh family and stays signed in.
    _revoke_all_refresh(db, user.id, _now())
    create_notification(
        db, user.id, "password_changed", "Password changed",
        "Your password was changed. If this was not you, reset it from the sign-in page.", link="/settings",
    )
    return _login_response(db, user, request, 200)


def _revoke_all_refresh(db: Session, user_id: uuid.UUID, now: datetime) -> None:
    db.execute(
        update(RefreshToken).where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None)).values(revoked_at=now)
    )
