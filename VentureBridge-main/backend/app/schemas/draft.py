import json
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import StrictModel, clean_text

DRAFT_MAX_BYTES = 16 * 1024

# Maximum lengths mirror the startup create fields; drafts have no minimums.
TEXT_MAX = {
    "name": 80, "idea": 2000, "target_audience": 500, "location": 100, "problem": 1000, "solution": 1000,
    "unique_value_proposition": 500, "revenue_model": 500, "available_resources": 1000, "evidence_notes": 1500,
}
ENUM_FIELDS = ("industry", "business_model", "stage", "launch_timeline")
INT_FIELDS = ("budget_inr", "funding_needed_inr", "team_size")
DRAFT_KEYS = frozenset(TEXT_MAX) | frozenset(ENUM_FIELDS) | frozenset(INT_FIELDS)


class DraftIn(StrictModel):
    step: int = Field(ge=1, le=4)
    data: dict[str, Any]

    @field_validator("data")
    @classmethod
    def _data(cls, data: dict[str, Any]) -> dict[str, Any]:
        unknown = sorted(set(data) - DRAFT_KEYS)
        if unknown:
            raise ValueError(f"Unknown draft field: {unknown[0]}")
        out: dict[str, Any] = {}
        for k, v in data.items():
            if v is None:
                out[k] = None
            elif k in TEXT_MAX or k in ENUM_FIELDS:
                limit = TEXT_MAX.get(k, 30)
                if not isinstance(v, str):
                    raise ValueError(f"{k} must be text.")
                v = clean_text(v)
                if len(v) > limit:
                    raise ValueError(f"{k} must be at most {limit} characters.")
                out[k] = v
            else:  # integer fields: an int, or text while the user is still typing
                if isinstance(v, bool) or not isinstance(v, (int, str)):
                    raise ValueError(f"{k} must be a number.")
                if isinstance(v, str):
                    v = clean_text(v)
                    if len(v) > 20:
                        raise ValueError(f"{k} is too long.")
                elif not 0 <= v <= 10**10:
                    raise ValueError(f"{k} is out of range.")
                out[k] = v
        if len(json.dumps(out, ensure_ascii=False).encode("utf-8")) > DRAFT_MAX_BYTES:
            raise ValueError("Draft is too large.")
        return out


class DraftOut(BaseModel):
    step: int
    data: dict[str, Any]
    updated_at: datetime


class DraftEnvelope(BaseModel):
    draft: DraftOut | None
