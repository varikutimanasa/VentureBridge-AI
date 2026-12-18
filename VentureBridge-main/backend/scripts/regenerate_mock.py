"""Replace stored mock (template) AI output with live Gemini output.

Run from the backend directory while GEMINI_API_KEY is set:

    .venv\\Scripts\\python.exe -m scripts.regenerate_mock            # all startups
    .venv\\Scripts\\python.exe -m scripts.regenerate_mock --dry-run  # list only

It calls the same generate functions as the API, acting as each startup's own
owner, so ownership checks, validation and post-processing are unchanged.
Kept on purpose:
- business plans with founder edits (regenerating would discard the edits);
- roadmap milestones a person has edited (status, tasks or fields via PATCH).
Mock milestones that nobody has edited are cleared and rebuilt.
"""

import argparse
import sys
import time

from sqlalchemy import select

from app.api.routers import ai as ai_router
from app.api.routers import roadmap as roadmap_router
from app.core.config import settings
from app.core.errors import ApiError
from app.db.session import SessionLocal
from app.models.milestone import StartupMilestone
from app.models.reports import REPORT_MODELS
from app.models.startup import Startup
from app.models.user import User
from app.services.ai.provider import ai_mode

# validation first (later kinds use its scores); cost before business_plan (the plan uses cost totals)
ORDER = ["validation", "cost", "swot", "market", "competitors", "marketing", "business_plan"]
PAUSE_S = 5
RETRIES = 3


def _call(fn, label: str) -> bool:
    for attempt in range(1, RETRIES + 1):
        try:
            fn()
            print(f"  OK    {label}", flush=True)
            return True
        except ApiError as e:
            retry = e.status in (429, 502, 504) and attempt < RETRIES
            print(f"  {'RETRY' if retry else 'FAIL '} {label}: {e.status} {e.code} {e.message}", flush=True)
            if not retry:
                return False
            time.sleep(30 if e.status == 429 else 10)
    return False


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--exclude-prefix", action="append", default=[], help="skip startups whose name starts with this")
    args = ap.parse_args()

    if ai_mode() != "gemini":
        print("GEMINI_API_KEY is not set for this process; nothing regenerated.")
        return 2
    print(f"Using model {settings.GEMINI_MODEL}", flush=True)

    with SessionLocal() as db:
        jobs: list[tuple] = []  # (startup_id, owner_id, startup_name, kind)
        skipped: list[str] = []
        for s in db.scalars(select(Startup).order_by(Startup.created_at)):
            if any(s.name.startswith(p) for p in args.exclude_prefix):
                continue
            for kind in ORDER:
                model = REPORT_MODELS.get(kind)
                if model is None:
                    continue
                row = db.scalar(select(model).where(model.startup_id == s.id))
                if row is None or not row.is_mock:
                    continue
                if kind == "business_plan" and row.edited_sections:
                    skipped.append(f"{s.name}/business_plan (has founder edits)")
                    continue
                jobs.append((s.id, s.owner_id, s.name, kind))
            ms = list(db.scalars(select(StartupMilestone).where(StartupMilestone.startup_id == s.id)))
            if any(m.is_mock for m in ms):
                edited = [m.stage for m in ms if m.is_mock and m.updated_by_id is not None]
                if edited:
                    skipped.append(f"{s.name}/roadmap stages edited by a person: {', '.join(edited)}")
                jobs.append((s.id, s.owner_id, s.name, "roadmap"))

    print(f"{len(jobs)} item(s) to regenerate.", flush=True)
    for j in jobs:
        print(f"  - {j[2]}/{j[3]}", flush=True)
    for line in skipped:
        print(f"  KEEP  {line}", flush=True)
    if args.dry_run or not jobs:
        return 0

    ok = fail = 0
    for startup_id, owner_id, name, kind in jobs:
        with SessionLocal() as db:
            owner = db.get(User, owner_id)
            if kind == "roadmap":
                # clear mock milestones nobody has touched so generation can rebuild them
                for m in db.scalars(select(StartupMilestone).where(
                    StartupMilestone.startup_id == startup_id,
                    StartupMilestone.is_mock.is_(True),
                    StartupMilestone.updated_by_id.is_(None),
                )):
                    db.delete(m)
                db.commit()
                fn = lambda: roadmap_router.generate(startup_id, user=owner, db=SessionLocal())  # noqa: E731
            else:
                fn = lambda: ai_router.generate(  # noqa: E731
                    startup_id, kind, confirm_overwrite=False, user=owner, db=SessionLocal()
                )
            db.expunge(owner)
        if _call(fn, f"{name}/{kind}"):
            ok += 1
        else:
            fail += 1
        time.sleep(PAUSE_S)

    print(f"Done: {ok} regenerated, {fail} failed, {len(skipped)} kept.", flush=True)
    return 0 if fail == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
