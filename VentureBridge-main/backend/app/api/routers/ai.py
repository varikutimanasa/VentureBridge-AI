import threading
import time
import uuid

from fastapi import APIRouter, Depends, Query
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import get_owned_startup, require_role
from app.core import rate_limit as rl
from app.core.config import settings
from app.core.errors import ApiError, not_found
from app.db.base import utcnow
from app.db.session import SessionLocal, get_db
from app.models.reports import REPORT_MODELS
from app.models.startup import Startup
from app.models.user import User
from app.services.ai.postprocess import enrich
from app.services.ai.provider import StartupContext, get_provider
from app.services.startups import report_extra_columns, report_out

router = APIRouter(prefix="/startups/{startup_id}/ai", tags=["ai"])

_locks: set[uuid.UUID] = set()
_locks_guard = threading.Lock()


def check_kind(kind: str) -> str:
    """Only kinds available in the current phase exist; others are 404."""
    if kind not in REPORT_MODELS:
        raise not_found()
    return kind


def context_for(db: Session, s: Startup, kind: str = "validation") -> StartupContext:
    scores = None
    recommendation = None
    val_model = REPORT_MODELS.get("validation")
    if val_model is not None:
        val = db.query(val_model).filter(val_model.startup_id == s.id).one_or_none()
        if val is not None:
            scores = {k: v["score"] for k, v in val.content["scores"].items()}
            recommendation = val.recommendation
    cost_totals = None
    cost_model = REPORT_MODELS.get("cost")
    if cost_model is not None:
        cost = db.query(cost_model).filter(cost_model.startup_id == s.id).one_or_none()
        if cost is not None:
            c = cost.content
            cost_totals = {k: c[k] for k in ("total_one_time", "total_monthly_year1", "total_year1", "budget_gap_inr") if k in c}
    return StartupContext(
        name=s.name, idea=s.idea, industry=s.industry, target_audience=s.target_audience, location=s.location,
        business_model=s.business_model, stage=s.stage, problem=s.problem, solution=s.solution,
        unique_value_proposition=s.unique_value_proposition, revenue_model=s.revenue_model, budget_inr=s.budget_inr,
        funding_needed_inr=s.funding_needed_inr, team_size=s.team_size, available_resources=s.available_resources,
        launch_timeline=s.launch_timeline, evidence_notes=s.evidence_notes,
        validation_scores=scores, validation_recommendation=recommendation,
        cost_totals=cost_totals if kind == "business_plan" else None,
    )


@router.post("/{kind}")
def generate(
    startup_id: uuid.UUID,
    kind: str,
    confirm_overwrite: bool = Query(False),
    user: User = Depends(require_role("entrepreneur")),
    db: Session = Depends(get_db),
):
    check_kind(kind)  # unknown kinds are 404 and do not use the AI budget
    # (0) ownership first; regenerating a plan over edits needs explicit confirmation (no AI budget used)
    s = get_owned_startup(db, user, startup_id)
    if kind == "business_plan" and not confirm_overwrite:
        plan = db.query(REPORT_MODELS["business_plan"]).filter_by(startup_id=s.id).one_or_none()
        if plan is not None and plan.edited_sections:
            raise ApiError(409, "CONFLICT", "This plan has your edits. Regenerating replaces them. Confirm to continue.")
    rl.check("ai", str(user.id), settings.AI_RATE_LIMIT_PER_MIN, 60)
    deadline = time.monotonic() + settings.AI_TIMEOUT_SECONDS
    # (1) capture inputs
    ctx = context_for(db, s, kind)
    input_version = s.input_version
    budget, evidence = s.budget_inr, s.evidence_notes
    with _locks_guard:
        if startup_id in _locks:
            raise ApiError(409, "CONFLICT", "Generation is already in progress for this startup.")
        _locks.add(startup_id)
    try:
        # (2) release the pooled connection before the slow provider call
        db.commit()
        db.close()
        # (3) generate; nothing is stored unless validation passed
        provider = get_provider()
        result = provider.generate(kind, ctx, deadline)
        content = enrich(kind, result.model_dump(mode="json"), budget, evidence)
        extras = report_extra_columns(kind, content)
        # (4) persist in a fresh short-lived session, keyed on the owned startup id
        model = REPORT_MODELS[kind]
        now = utcnow()
        with SessionLocal() as db2:
            stmt = insert(model).values(
                id=uuid.uuid4(), startup_id=startup_id, content=content, input_version=input_version,
                is_mock=provider.is_mock, model=provider.name[:60], generated_at=now,
                created_at=now, updated_at=now, **extras,
            )
            update_cols = ["content", "input_version", "is_mock", "model", "generated_at", "updated_at", *extras]
            stmt = stmt.on_conflict_do_update(
                index_elements=["startup_id"], set_={c: getattr(stmt.excluded, c) for c in update_cols}
            )
            try:
                db2.execute(stmt)
                db2.commit()
            except IntegrityError:
                db2.rollback()
                raise not_found()  # startup deleted during generation
            row = db2.query(model).filter(model.startup_id == startup_id).one_or_none()
            s2 = db2.get(Startup, startup_id)
            if row is None or s2 is None:
                raise not_found()
            return report_out(kind, row, s2)
    finally:
        with _locks_guard:
            _locks.discard(startup_id)


@router.get("/{kind}")
def get_report(
    startup_id: uuid.UUID,
    kind: str,
    user: User = Depends(require_role("entrepreneur")),
    db: Session = Depends(get_db),
):
    check_kind(kind)
    s = get_owned_startup(db, user, startup_id)
    model = REPORT_MODELS[kind]
    row = db.query(model).filter(model.startup_id == s.id).one_or_none()
    if row is None:
        raise ApiError(409, "NOT_GENERATED", "This analysis has not been generated yet.")
    return report_out(kind, row, s)
