import uuid
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.security import password_policy_error
from app.schemas.common import clean_text


def _check_password(v: str) -> str:
    err = password_policy_error(v)
    if err:
        raise ValueError(err)
    return v


def _check_full_name(v: str) -> str:
    v = clean_text(v.strip())
    if not 2 <= len(v) <= 80:
        raise ValueError("Name must be 2-80 characters.")
    return v


class _AuthBase(BaseModel):
    # Passwords are never stripped or cleaned, so global stripping is off here
    # and applied per field instead.
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)

    @field_validator("email", mode="before", check_fields=False)
    @classmethod
    def _email(cls, v):
        if isinstance(v, str):
            v = v.strip().lower()
            if len(v) > 254:
                raise ValueError("Email is too long.")
        return v


class RegisterIn(_AuthBase):
    email: EmailStr
    password: str = Field(max_length=128)
    full_name: str
    role: Literal["entrepreneur", "investor", "mentor"]

    @field_validator("password")
    @classmethod
    def _pw(cls, v: str) -> str:
        return _check_password(v)

    @field_validator("full_name")
    @classmethod
    def _name(cls, v: str) -> str:
        return _check_full_name(v)


class LoginIn(_AuthBase):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ForgotPasswordIn(_AuthBase):
    email: EmailStr


class ResetPasswordIn(_AuthBase):
    token: str = Field(min_length=20, max_length=100)
    new_password: str = Field(max_length=128)

    @field_validator("new_password")
    @classmethod
    def _pw(cls, v: str) -> str:
        return _check_password(v)


class ChangePasswordIn(_AuthBase):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(max_length=128)

    @field_validator("new_password")
    @classmethod
    def _pw(cls, v: str) -> str:
        return _check_password(v)


class UpdateMeIn(_AuthBase):
    full_name: str

    @field_validator("full_name")
    @classmethod
    def _name(cls, v: str) -> str:
        return _check_full_name(v)


class UserOut(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str
    role: str
    is_demo: bool


class MeOut(UserOut):
    has_profile: bool
