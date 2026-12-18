import hashlib
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

from app.core.config import settings

_ph = PasswordHasher()
# Precomputed so unknown-email logins cost the same as real ones.
DUMMY_HASH = _ph.hash("dummy-password-for-timing-1")

PASSWORD_MIN = 10
PASSWORD_MAX = 128


def password_policy_error(pw: str) -> str | None:
    if not isinstance(pw, str) or len(pw) < PASSWORD_MIN or len(pw) > PASSWORD_MAX:
        return f"Password must be {PASSWORD_MIN}-{PASSWORD_MAX} characters."
    if not re.search(r"[A-Za-z]", pw) or not re.search(r"\d", pw):
        return "Password must contain at least one letter and one digit."
    return None


def hash_password(pw: str) -> str:
    return _ph.hash(pw)


def verify_password(pw: str, hashed: str | None) -> bool:
    try:
        return _ph.verify(hashed or DUMMY_HASH, pw) and hashed is not None
    except (VerifyMismatchError, VerificationError, InvalidHashError):
        return False


def create_access_token(user_id: uuid.UUID, role: str) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "role": role,
        "type": "access",
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.ACCESS_TOKEN_MINUTES)).timestamp()),
        "jti": uuid.uuid4().hex,
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm="HS256")


class TokenError(Exception):
    def __init__(self, code: str):
        self.code = code


def decode_access_token(token: str, key: str | None = None) -> dict:
    try:
        claims = jwt.decode(
            token,
            key or settings.JWT_SECRET,
            algorithms=["HS256"],
            options={"require": ["exp", "sub", "type"]},
        )
    except jwt.ExpiredSignatureError as e:
        raise TokenError("TOKEN_EXPIRED") from e
    except jwt.PyJWTError as e:
        raise TokenError("NOT_AUTHENTICATED") from e
    if claims.get("type") != "access":
        raise TokenError("NOT_AUTHENTICATED")
    return claims


def new_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()
