from typing import Annotated, Literal

from pydantic import BaseModel, Field, field_validator, model_validator

from app.schemas.common import CleanStr, StrictModel
from app.schemas.startup import BusinessModel, Industry, Stage

Function = Literal["marketing", "sales", "operations", "technology", "product", "finance", "fundraising", "legal"]
Risk = Literal["low", "medium", "high"]
Availability = Literal["open", "limited", "closed"]
MAX_TICKET = 10_000_000_000


def _dedupe(items: list) -> list:
    seen, out = set(), []
    for i in items:
        key = i.lower() if isinstance(i, str) else i
        if key not in seen:
            seen.add(key)
            out.append(i)
    return out


class EntrepreneurProfilePatch(StrictModel):
    headline: Annotated[CleanStr, Field(max_length=100)] | None = None
    bio: Annotated[CleanStr, Field(max_length=600)] | None = None
    location: Annotated[CleanStr, Field(max_length=100)] | None = None
    background: Annotated[CleanStr, Field(max_length=500)] | None = None

    @field_validator("headline", "bio", "location", "background", mode="before")
    @classmethod
    def _blank_to_none(cls, v):
        if isinstance(v, str) and not v.strip():
            return None
        return v

    @model_validator(mode="after")
    def _non_empty(self):
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        return self


class EntrepreneurProfileOut(BaseModel):
    headline: str | None = None
    bio: str | None = None
    location: str | None = None
    background: str | None = None
    exists: bool = False


# ---- Phase 3: investor and mentor profiles (design sections 5 and 6) ----

_Loc = Annotated[CleanStr, Field(min_length=2, max_length=60)]


class InvestorPatch(StrictModel):
    firm_name: Annotated[CleanStr, Field(max_length=80)] | None = None
    bio: Annotated[CleanStr, Field(max_length=600)] | None = None
    industries: Annotated[list[Industry], Field(max_length=12)] | None = None
    stages: Annotated[list[Stage], Field(max_length=5)] | None = None
    locations: Annotated[list[_Loc], Field(max_length=10)] | None = None
    business_models: Annotated[list[BusinessModel], Field(max_length=7)] | None = None
    ticket_min_inr: Annotated[int, Field(ge=0, le=MAX_TICKET)] | None = None
    ticket_max_inr: Annotated[int, Field(ge=1, le=MAX_TICKET)] | None = None
    risk_preference: Risk | None = None

    @field_validator("firm_name", "bio", mode="before")
    @classmethod
    def _blank_to_none(cls, v):
        if isinstance(v, str) and not v.strip():
            return None
        return v

    @field_validator("industries", "stages", "locations", "business_models")
    @classmethod
    def _unique(cls, v):
        return _dedupe(v) if v is not None else v

    @model_validator(mode="after")
    def _check(self):
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        for f in ("industries", "stages", "locations", "business_models"):
            if f in self.model_fields_set and getattr(self, f) is None:
                raise ValueError(f"{f} cannot be null.")
        if self.ticket_min_inr is not None and self.ticket_max_inr is not None and self.ticket_max_inr < self.ticket_min_inr:
            raise ValueError("ticket_max_inr must be at least ticket_min_inr.")
        return self


class MentorPatch(StrictModel):
    headline: Annotated[CleanStr, Field(min_length=1, max_length=100)] | None = None
    bio: Annotated[CleanStr, Field(max_length=800)] | None = None
    specializations: Annotated[list[Function], Field(max_length=8)] | None = None
    industries: Annotated[list[Industry], Field(max_length=12)] | None = None
    stages: Annotated[list[Stage], Field(max_length=5)] | None = None
    years_experience: Annotated[int, Field(ge=0, le=60)] | None = None
    availability: Availability | None = None

    @field_validator("bio", mode="before")
    @classmethod
    def _blank_to_none(cls, v):
        if isinstance(v, str) and not v.strip():
            return None
        return v

    @field_validator("specializations", "industries", "stages")
    @classmethod
    def _unique(cls, v):
        return _dedupe(v) if v is not None else v

    @model_validator(mode="after")
    def _check(self):
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update.")
        for f in ("headline", "specializations", "industries", "stages", "years_experience", "availability"):
            if f in self.model_fields_set and getattr(self, f) is None:
                raise ValueError(f"{f} cannot be null.")
        return self


def investor_profile_out(p, exists: bool = True) -> dict:
    """The investor's own profile."""
    if p is None:
        return {
            "exists": False, "firm_name": None, "bio": None, "industries": [], "stages": [], "locations": [],
            "business_models": [], "ticket_min_inr": None, "ticket_max_inr": None, "risk_preference": None,
        }
    return {
        "exists": exists, "firm_name": p.firm_name, "bio": p.bio, "industries": list(p.industries or []),
        "stages": list(p.stages or []), "locations": list(p.locations or []),
        "business_models": list(p.business_models or []), "ticket_min_inr": p.ticket_min_inr,
        "ticket_max_inr": p.ticket_max_inr, "risk_preference": p.risk_preference,
    }


def mentor_profile_out(p) -> dict:
    if p is None:
        return {
            "exists": False, "headline": "", "bio": None, "specializations": [], "industries": [], "stages": [],
            "years_experience": 0, "availability": "open",
        }
    return {
        "exists": True, "headline": p.headline, "bio": p.bio, "specializations": list(p.specializations or []),
        "industries": list(p.industries or []), "stages": list(p.stages or []),
        "years_experience": p.years_experience, "availability": p.availability,
    }


def investor_card(user, p, match_pct: int | None = None, match_reasons: list[str] | None = None) -> dict:
    """Directory payload for entrepreneurs: whitelist constructor (no email, no created_at, no user flags)."""
    return {
        "id": str(user.id), "full_name": user.full_name, "firm_name": p.firm_name, "bio": p.bio,
        "industries": list(p.industries or []), "stages": list(p.stages or []), "locations": list(p.locations or []),
        "business_models": list(p.business_models or []), "ticket_min_inr": p.ticket_min_inr,
        "ticket_max_inr": p.ticket_max_inr, "risk_preference": p.risk_preference,
        "match_pct": match_pct, "match_reasons": match_reasons,
    }


def mentor_card(user, p, match_pct: int | None = None, match_label: str | None = None) -> dict:
    return {
        "id": str(user.id), "full_name": user.full_name, "headline": p.headline, "bio": p.bio,
        "specializations": list(p.specializations or []), "industries": list(p.industries or []),
        "stages": list(p.stages or []), "years_experience": p.years_experience, "availability": p.availability,
        "match_pct": match_pct, "match_label": match_label,
    }
