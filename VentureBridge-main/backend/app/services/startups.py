import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.reports import REPORT_MODELS
from app.models.startup import Startup
from app.schemas.startup import ReportSummary, StartupOut


def like_escape(q: str) -> str:
    """Escape LIKE wildcards for use with ILIKE ... ESCAPE '\\' and a bound parameter."""
    return q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def reports_for(db: Session, startup_ids: list[uuid.UUID]) -> dict[uuid.UUID, dict[str, object]]:
    """{startup_id: {kind: report row}} for every kind available in the current phase."""
    res: dict[uuid.UUID, dict[str, object]] = {sid: {} for sid in startup_ids}
    if not startup_ids:
        return res
    for kind, model in REPORT_MODELS.items():
        for row in db.scalars(select(model).where(model.startup_id.in_(startup_ids))):
            res[row.startup_id][kind] = row
    return res


def summaries(s: Startup, reports: dict[str, object]) -> dict[str, ReportSummary]:
    return {
        kind: ReportSummary(generated_at=r.generated_at, is_mock=r.is_mock, is_stale=r.input_version != s.input_version)
        for kind, r in reports.items()
    }


def startup_out(s: Startup) -> dict:
    return StartupOut.model_validate(s, from_attributes=True).model_dump()


def report_out(kind: str, row, s: Startup) -> dict:
    """ReportOut (design section 8.2)."""
    out = {
        "kind": kind,
        "content": row.content,
        "source": "mock" if row.is_mock else "gemini",
        "is_mock": row.is_mock,
        "model": row.model,
        "generated_at": row.generated_at,
        "is_stale": row.input_version != s.input_version,
    }
    if kind == "validation":
        out["overall_score"] = row.overall_score
        out["recommendation"] = row.recommendation
        out["evidence_level"] = row.evidence_level
        out["methodology"] = row.content.get("methodology")
    elif kind == "marketing":
        out["completed_task_ids"] = list(row.completed_task_ids or [])
    elif kind == "business_plan":
        out["edited_sections"] = dict(row.edited_sections or {})
        out["edited_at"] = row.edited_at
    return out


def report_extra_columns(kind: str, content: dict) -> dict:
    """Typed columns stored next to the JSON content of a report."""
    if kind == "validation":
        return {
            "overall_score": content["overall"],
            "recommendation": content["recommendation"][:120],
            "evidence_level": content["evidence_level"],
        }
    if kind == "marketing":
        return {"completed_task_ids": []}  # regenerating resets completion marks
    if kind == "business_plan":
        return {"edited_sections": {}, "edited_at": None}  # a confirmed regeneration clears edits
    return {}


def effective_plan(content: dict, edited: dict | None) -> dict:
    """Business plan text as shown: edited_sections.get(key, content[key])."""
    from app.services.ai.schemas import PLAN_KEYS

    edited = edited or {}
    return {k: edited.get(k, content.get(k, "")) for k in PLAN_KEYS}
