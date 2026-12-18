import logging
import uuid

from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.api.deps import get_owned_startup, require_role
from app.api.routers.ai import check_kind
from app.core.errors import ApiError
from app.db.session import get_db
from app.models.reports import REPORT_MODELS
from app.models.user import User
from app.services.pdf.base import slugify
from app.services.pdf.builders import build_pdf

log = logging.getLogger("venturebridge")
router = APIRouter(prefix="/startups/{startup_id}/reports", tags=["reports"])


@router.get("/{kind}.pdf")
def report_pdf(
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
        raise ApiError(409, "NOT_GENERATED", "Generate this analysis before downloading the report.")
    try:
        extras = {
            "completed_task_ids": getattr(row, "completed_task_ids", None),
            "edited_sections": getattr(row, "edited_sections", None),
        }
        pdf = build_pdf(kind, s.name, row.content, row.is_mock, extras)
    except Exception:
        log.error("PDF build failed kind=%s startup_id=%s", kind, s.id, exc_info=True)
        raise ApiError(500, "INTERNAL", "Could not build the report. Please try again.")
    filename = f"{slugify(s.name)}-{kind.replace('_', '-')}.pdf"
    return Response(
        content=pdf, media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"', "Cache-Control": "no-store"},
    )
