"""Cheap smoke tests (no database, no network)."""

import logging
import time
import uuid
from types import SimpleNamespace

import jwt
import pytest

from app.core import rate_limit
from app.core.config import settings
from app.db.url import normalize_database_url
from app.core.logging import LOGGER_NAME, configure_logging
from app.core.security import (
    TokenError, create_access_token, decode_access_token, hash_token, password_policy_error,
)
from app.models.notification import in_dedupe_index
from app.models.reports import REPORT_MODELS
from app.services import scoring
from app.services.ai.mock import MockProvider
from app.services.ai.postprocess import enrich
from app.services.ai.provider import StartupContext
from app.services.ai.schemas import ValidationOut
from app.services.pdf.builders import build_pdf
from app.services.reset import hash_reset_token


def _ctx(**kw) -> StartupContext:
    base = dict(
        name="FreshFarm", idea="A farm to store platform for fresh produce in Hyderabad.", industry="agriculture",
        target_audience="Neighbourhood grocery stores and households", location="Hyderabad", business_model="b2b2c",
        stage="mvp", problem="Farmers lose margin to intermediaries.", solution="Direct ordering app with same-day delivery.",
        unique_value_proposition="Same-day produce with transparent pricing.", revenue_model="Commission on each order.",
        budget_inr=500_000, team_size=4, launch_timeline="3_to_6_months",
    )
    base.update(kw)
    return StartupContext(**base)


def test_weights_sum_to_100():
    assert sum(scoring.WEIGHTS.values()) == 100
    assert list(scoring.WEIGHTS.values()) == [15, 15, 15, 15, 10, 10, 10, 10]
    assert len(scoring.DIMENSIONS) == 8


def test_normalize_database_url_for_render_postgres():
    assert normalize_database_url("postgres://user:pass@db:5432/app") == (
        "postgresql+psycopg://user:pass@db:5432/app"
    )
    assert normalize_database_url("postgresql://user:pass@db:5432/app") == (
        "postgresql+psycopg://user:pass@db:5432/app"
    )
    assert normalize_database_url("postgresql+psycopg://user:pass@db:5432/app") == (
        "postgresql+psycopg://user:pass@db:5432/app"
    )


def test_overall_rounds_half_up():
    # all 7.0 -> 70
    assert scoring.overall({d: 7.0 for d in scoring.DIMENSIONS}) == 70
    # all 10 -> 100, all 0 -> 0
    assert scoring.overall({d: 10 for d in scoring.DIMENSIONS}) == 100
    assert scoring.overall({d: 0 for d in scoring.DIMENSIONS}) == 0
    # 0.05 is quantized half-up to 0.1 for every category: sum(w)*0.1/10 = 1.0 -> 1
    assert scoring.overall({d: 0.05 for d in scoring.DIMENSIONS}) == 1
    # one category at 0.5 weight 15 -> 15*0.5/10 = 0.75 -> 1 (half-up), not banker's rounding
    s = {d: 0.0 for d in scoring.DIMENSIONS}
    s["problem_clarity"] = 0.5
    assert scoring.overall(s) == 1
    # 10*0.5/10 = 0.5 -> 1 for a weight-10 category (exactly half rounds up)
    s = {d: 0.0 for d in scoring.DIMENSIONS}
    s["competition"] = 0.5
    assert scoring.overall(s) == 1


def test_recommendation_bands():
    assert scoring.recommendation(100).startswith("Strong potential")
    assert scoring.recommendation(75).startswith("Strong potential")
    assert scoring.recommendation(74).startswith("Promising")
    assert scoring.recommendation(60).startswith("Promising")
    assert scoring.recommendation(59).startswith("Needs validation")
    assert scoring.recommendation(45).startswith("Needs validation")
    assert scoring.recommendation(44).startswith("High risk")
    assert scoring.recommendation(0).startswith("High risk")


def test_evidence_level_never_high():
    assert scoring.evidence_level(None) == "low"
    assert scoring.evidence_level("x" * 199) == "low"
    assert scoring.evidence_level("x" * 200) == "medium"


def _req(xff: str | None, host: str = "9.9.9.9"):
    headers = {} if xff is None else {"x-forwarded-for": xff}
    return SimpleNamespace(headers=headers, client=SimpleNamespace(host=host))


def test_client_ip(monkeypatch):
    monkeypatch.setattr(settings, "TRUSTED_PROXY", True)
    assert rate_limit.client_ip(_req("1.1.1.1, 2.2.2.2")) == "2.2.2.2"  # last entry, never the first
    assert rate_limit.client_ip(_req("3.3.3.3")) == "3.3.3.3"
    assert rate_limit.client_ip(_req(None)) == "9.9.9.9"  # missing header falls back
    assert rate_limit.client_ip(_req("")) == "9.9.9.9"
    monkeypatch.setattr(settings, "TRUSTED_PROXY", False)
    assert rate_limit.client_ip(_req("1.1.1.1, 2.2.2.2")) == "9.9.9.9"


def test_password_policy():
    assert password_policy_error("short1") is not None
    assert password_policy_error("allletterspassword") is not None
    assert password_policy_error("1234567890123") is not None
    assert password_policy_error("x" * 129 + "1") is not None
    assert password_policy_error("goodpass123") is None
    assert password_policy_error("  spaces kept 1 ") is None  # never stripped


def test_reset_token_hash_helper():
    h = hash_reset_token("some-token-value-1234567890")
    assert len(h) == 64 and all(c in "0123456789abcdef" for c in h)
    assert h == hash_token("some-token-value-1234567890")
    assert h != "some-token-value-1234567890"
    assert hash_reset_token("a-different-token-0987654321") != h


def _claims(**over):
    now = int(time.time())
    c = {"sub": str(uuid.uuid4()), "type": "access", "role": "entrepreneur", "iat": now, "exp": now + 600}
    c.update(over)
    return {k: v for k, v in c.items() if v is not None}


def test_jwt_decode_hardening():
    good = create_access_token(uuid.uuid4(), "entrepreneur")
    assert decode_access_token(good)["type"] == "access"
    key = settings.JWT_SECRET
    # alg=none and a different HMAC algorithm are rejected
    none_token = jwt.encode(_claims(), None, algorithm="none")
    with pytest.raises(TokenError):
        decode_access_token(none_token)
    hs512 = jwt.encode(_claims(), key, algorithm="HS512")
    with pytest.raises(TokenError):
        decode_access_token(hs512)
    # missing exp / sub / type, and the wrong type
    for missing in ("exp", "sub", "type"):
        c = _claims()
        c.pop(missing)
        with pytest.raises(TokenError):
            decode_access_token(jwt.encode(c, key, algorithm="HS256"))
    with pytest.raises(TokenError):
        decode_access_token(jwt.encode(_claims(type="refresh"), key, algorithm="HS256"))
    # expired maps to TOKEN_EXPIRED
    with pytest.raises(TokenError) as e:
        decode_access_token(jwt.encode(_claims(exp=int(time.time()) - 10), key, algorithm="HS256"))
    assert e.value.code == "TOKEN_EXPIRED"


def test_mock_provider_output_validates():
    out = MockProvider().generate("validation", _ctx())
    assert isinstance(out, ValidationOut)
    again = MockProvider().generate("validation", _ctx())
    assert out.model_dump() == again.model_dump()  # deterministic
    content = enrich("validation", out.model_dump(mode="json"), 500_000, None)
    assert 0 <= content["overall"] <= 100
    assert content["evidence_level"] == "low"
    assert content["methodology"]["weights"] == scoring.WEIGHTS
    for d in scoring.DIMENSIONS:
        assert 4.5 <= content["scores"][d]["score"] <= 8.5


def test_notification_dedupe_truth_table():
    # (dedupe_key, read, dedupe_once) -> row is inside the partial unique index
    unread, read = None, "2026-01-01T00:00:00Z"  # read_at value
    assert in_dedupe_index(None, unread, False) is False
    assert in_dedupe_index(None, read, True) is False
    assert in_dedupe_index("msg:1", unread, False) is True  # unread blocks a new one
    assert in_dedupe_index("msg:1", read, False) is False  # read: next message creates a new row
    assert in_dedupe_index("match:1", unread, True) is True
    assert in_dedupe_index("match:1", read, True) is True  # once: stays blocked after read
    assert in_dedupe_index("seed:welcome", read, True) is True


def test_configure_logging_is_idempotent():
    configure_logging()
    n = len(logging.getLogger(LOGGER_NAME).handlers)
    configure_logging()
    configure_logging()
    assert len(logging.getLogger(LOGGER_NAME).handlers) == n
    assert logging.getLogger(LOGGER_NAME).propagate is False


PHASE2_KINDS = ("swot", "market", "competitors", "marketing", "business_plan", "cost")


def _content(kind: str, ctx: StartupContext | None = None) -> dict:
    ctx = ctx or _ctx()
    out = MockProvider().generate(kind, ctx).model_dump(mode="json")
    return enrich(kind, out, ctx.budget_inr, None)


def test_report_registry_has_seven_kinds():
    assert set(REPORT_MODELS) == {"validation", *PHASE2_KINDS}


def test_mock_output_validates_for_all_seven_kinds():
    from app.services.ai.schemas import SCHEMAS

    for industry in ("agriculture", "fintech", "healthtech", "edtech", "other"):
        ctx = _ctx(industry=industry)
        for kind in ("validation", *PHASE2_KINDS):
            out = MockProvider().generate(kind, ctx)
            assert isinstance(out, SCHEMAS[kind])
            assert out.model_dump() == MockProvider().generate(kind, ctx).model_dump()  # deterministic


def test_enrich_adds_server_fields():
    m = _content("market")
    assert m["sources"] == [] and "No external sources were consulted" in m["sources_note"] and m["disclaimer"]
    assert "competitor types" in _content("competitors")["verification_notice"]
    plan = _content("marketing")["action_plan_30d"]
    assert [w["week"] for w in plan] == [1, 2, 3, 4]
    assert plan[0]["tasks"][0] == {"id": "w1t1", "text": plan[0]["tasks"][0]["text"]}
    c = _content("cost", _ctx(budget_inr=500_000))
    items = c["line_items"]
    assert c["total_one_time"] == sum(i["one_time_inr"] for i in items)
    assert c["total_monthly_year1"] == 12 * sum(i["monthly_inr"] for i in items)
    assert c["total_year1"] == c["total_one_time"] + c["total_monthly_year1"]
    assert c["budget_gap_inr"] == c["total_year1"] - 500_000


def test_market_sizing_validators():
    from pydantic import ValidationError

    from app.services.ai.schemas import MarketOut, Sizing

    base = MockProvider().generate("market", _ctx()).model_dump()
    good = {"value_inr": 100, "basis": "b", "assumptions": ["a"], "status": "ai_estimate"}
    with pytest.raises(ValidationError):
        Sizing.model_validate({**good, "basis": None})  # figure without basis
    with pytest.raises(ValidationError):
        Sizing.model_validate({**good, "assumptions": []})  # figure without assumption
    with pytest.raises(ValidationError):
        Sizing.model_validate({"value_inr": None, "status": "ai_estimate"})  # null must be insufficient_information
    Sizing.model_validate({"value_inr": None, "status": "insufficient_information"})
    tam = {**good, "value_inr": 10}
    sam = {**good, "value_inr": 50}
    som = {**good, "value_inr": 5}
    with pytest.raises(ValidationError):
        MarketOut.model_validate({**base, "tam": tam, "sam": sam, "som": som})  # tam < sam
    MarketOut.model_validate({**base, "tam": {**good, "value_inr": 50}, "sam": {**good, "value_inr": 10}, "som": som})


def test_mock_market_reaches_both_sizing_states():
    states = set()
    for i in range(40):
        m = MockProvider().generate("market", _ctx(name=f"Startup {i}"))
        states.add(m.tam.value_inr is None)
    assert states == {True, False}


def test_competitor_guard_rejects_figures_and_claims():
    from pydantic import ValidationError

    from app.services.ai.schemas import CompetitorsOut

    base = MockProvider().generate("competitors", _ctx()).model_dump()
    CompetitorsOut.model_validate(base)
    for bad in ("holds 40% of buyers", "charges Rs 500", "about \u20b9 5 crore", "has 2 million users", "high market share",
                "a revenue of note", "costs $5", "more users than rivals"):
        broken = {**base, "competitors": [{**base["competitors"][0], "weaknesses": [bad]}, *base["competitors"][1:]]}
        with pytest.raises(ValidationError):
            CompetitorsOut.model_validate(broken)


def test_mock_and_prompts_name_no_real_companies():
    import pathlib

    root = pathlib.Path(__file__).resolve().parents[1] / "app" / "services" / "ai"
    banned = ("whatsapp", "google", "amazon", "flipkart", "paytm", "phonepe", "byju", "swiggy", "zomato", "razorpay",
              "facebook", "instagram", "youtube", "microsoft", "unacademy", "practo", "meesho", "zerodha", "tata", "reliance")
    for name in ("mock.py", "prompts.py"):
        text = (root / name).read_text(encoding="utf-8").lower()
        for word in banned:
            assert word not in text, f"{word} found in {name}"


def test_business_plan_context_uses_cost_totals():
    totals = {"total_one_time": 100_000, "total_monthly_year1": 240_000, "total_year1": 340_000, "budget_gap_inr": -160_000}
    plan = MockProvider().generate("business_plan", _ctx(cost_totals=totals)).model_dump()
    assert "Rs 3,40,000" in plan["financial_assumptions"]
    assert "headroom" in plan["funding_requirements"]
    no_cost = MockProvider().generate("business_plan", _ctx()).model_dump()
    assert "No cost estimate" in no_cost["financial_assumptions"]


def test_six_phase2_pdf_builders_return_pdf():
    for kind in PHASE2_KINDS:
        pdf = build_pdf(kind, "Fresh \u20b9 Farm", _content(kind), True, {})
        assert pdf.startswith(b"%PDF") and len(pdf) > 1000, kind


def test_plan_pdf_uses_edited_text_and_marketing_marks():
    from app.services.startups import effective_plan

    plan = _content("business_plan")
    eff = effective_plan(plan, {"executive_summary": "Edited summary"})
    assert eff["executive_summary"] == "Edited summary" and eff["problem_statement"] == plan["problem_statement"]
    assert len(eff) == 13
    import pathlib
    import sys

    sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "scripts"))
    from pdf_text import extract_text

    edited = build_pdf("business_plan", "X", plan, True, {"edited_sections": {"executive_summary": "Edited summary"}})
    assert edited.startswith(b"%PDF")
    txt = extract_text(edited)
    assert "Edited summary" in txt and plan["executive_summary"][:30] not in txt
    assert plan["problem_statement"][:30] in extract_text(build_pdf("business_plan", "X", plan, True, {}))
    mk = _content("marketing")
    marks = extract_text(build_pdf("marketing", "X", mk, True, {"completed_task_ids": ["w1t1"]}))
    assert "[x] " in marks and "Completed 1 of 12 tasks" in marks


def test_ai_persist_after_startup_delete_returns_404(monkeypatch):
    """The startup is deleted while the (stubbed) provider runs; persisting must answer 404 and store nothing."""
    from fastapi.testclient import TestClient
    from sqlalchemy import select, text

    from app.api.routers import ai as ai_router
    from app.core.security import create_access_token, hash_password
    from app.db.session import SessionLocal
    from app.main import app
    from app.models.startup import Startup
    from app.models.user import User

    try:
        db = SessionLocal()
        db.execute(text("select 1"))
    except Exception:  # pragma: no cover - database not reachable
        pytest.skip("database not available")
    tag = uuid.uuid4().hex[:8]
    user = User(email=f"pytest.{tag}@example.com", password_hash=hash_password("Passw0rd-Test1"), full_name="Pytest User",
                role="entrepreneur", is_demo=False)
    db.add(user)
    db.flush()
    s = Startup(
        owner_id=user.id, name=f"Pytest Startup {tag}", idea="x" * 40, industry="agriculture", target_audience="y" * 20,
        location="Pune", business_model="b2c", stage="idea", problem="p" * 30, solution="s" * 30,
        unique_value_proposition="u" * 20, revenue_model="r" * 20, budget_inr=100_000, team_size=2,
        launch_timeline="3_to_6_months", visibility="private", shared_sections=[],
    )
    db.add(s)
    db.commit()
    sid, uid = s.id, user.id
    db.close()

    class Stub:
        name = "stub"
        is_mock = True

        def generate(self, kind, ctx, deadline):
            with SessionLocal() as d2:  # delete the startup mid-generation
                d2.delete(d2.get(Startup, sid))
                d2.commit()
            return MockProvider().generate(kind, ctx)

    monkeypatch.setattr(ai_router, "get_provider", lambda: Stub())
    monkeypatch.setattr(settings, "AI_RATE_LIMIT_PER_MIN", 1000)
    try:
        client = TestClient(app, raise_server_exceptions=False)
        client.cookies.set("vb_access", create_access_token(uid, "entrepreneur"))
        r = client.post(f"/api/startups/{sid}/ai/swot", headers={"X-Requested-With": "VentureBridge"})
        assert r.status_code == 404, r.text
        assert r.json()["error"]["code"] == "NOT_FOUND"
    finally:
        with SessionLocal() as d3:
            u = d3.get(User, uid)
            if u is not None:
                d3.delete(u)
                d3.commit()
            assert d3.scalar(select(Startup.id).where(Startup.id == sid)) is None


def test_validation_pdf_bytes():
    content = enrich("validation", MockProvider().generate("validation", _ctx()).model_dump(mode="json"), 500_000, None)
    pdf = build_pdf("validation", "Fresh \u20b9 Farm", content, True)
    assert pdf.startswith(b"%PDF")
    assert len(pdf) > 1000


# ---------------- Phase 3: sharing, matching, messaging, payload whitelists ----------------

def _startup(**kw):
    from datetime import datetime, timezone

    base = dict(
        id=uuid.uuid4(), owner_id=uuid.uuid4(), name="FreshFarm", idea="idea " * 10, industry="agriculture",
        target_audience="Stores", location="Hyderabad, Telangana", business_model="b2b2c", stage="mvp",
        problem="p" * 25, solution="s" * 25, unique_value_proposition="u" * 12, revenue_model="r" * 12,
        budget_inr=500_000, funding_needed_inr=1_500_000, team_size=4, launch_timeline="3_to_6_months",
        available_resources="Two delivery bikes", evidence_notes="Pilot with twelve stores", is_demo=True,
        input_version=1, visibility="discoverable", shared_sections=[],
        created_at=datetime(2026, 1, 1, tzinfo=timezone.utc),
    )
    base.update(kw)
    return SimpleNamespace(**base)


def _report(content=None, **kw):
    from datetime import datetime, timezone

    base = dict(content=content or {"overall": 70}, is_mock=True, generated_at=datetime(2026, 1, 2, tzinfo=timezone.utc),
                input_version=1, edited_sections={})
    base.update(kw)
    return SimpleNamespace(**base)


def test_redact_matrix_owner_name_and_whitelist():
    from app.services.sharing import redact, shows_owner_name

    # the four cases of the matrix
    assert shows_owner_name(preview=True, accepted_connection=True) is False  # preview never shows the name
    assert shows_owner_name() is False  # pending connection
    assert shows_owner_name(accepted_connection=True) is True
    assert shows_owner_name(accepted_mentorship=True) is True

    s = _startup()
    outs = {"validation": _report(), "swot": _report(), "market": _report()}
    for flag, expected in ((False, None), (True, "Asha Rao")):
        v = redact(s, outs, ["validation", "swot"], include_owner_name=flag, owner_name="Asha Rao")
        assert v.owner_name == expected
        assert set(v.sections) == {"validation", "swot"}  # market is not shared
        dumped = v.model_dump_json()
        for banned in ("email", "owner_id", "available_resources", "Two delivery bikes", "password"):
            assert banned not in dumped
        assert v.evidence_notes == "Pilot with twelve stores"
    # evidence notes only travel with the validation section
    assert redact(s, outs, ["swot"], include_owner_name=False).evidence_notes is None
    # nothing shared: overview only
    bare = redact(s, outs, [], include_owner_name=False)
    assert bare.sections == {} and bare.shared_sections == []
    # edited business plan text is what gets shared
    plan = _report(content={"executive_summary": "AI text", "other": 1}, edited_sections={"executive_summary": "Edited"})
    v = redact(s, {"business_plan": plan}, ["business_plan"], include_owner_name=False)
    assert v.sections["business_plan"].content["executive_summary"] == "Edited"
    # a private startup passed to redact by a mentor keeps overview + shared sections only
    assert redact(_startup(visibility="private"), outs, ["market"], include_owner_name=True, owner_name="A").sections.keys() == {"market"}


def _inv(**kw):
    base = dict(industries=[], stages=[], locations=[], business_models=[], ticket_min_inr=None, ticket_max_inr=None,
                risk_preference=None)
    base.update(kw)
    return SimpleNamespace(**base)


def test_investor_match_no_preferences_is_null_not_zero():
    from app.services.matching import INVESTOR_WEIGHTS, has_preferences, investor_match

    assert sum(INVESTOR_WEIGHTS.values()) == 100
    assert has_preferences(_inv()) is False
    assert investor_match(_inv(), _startup()) is None
    assert investor_match(None, _startup()) is None
    # any single preference makes a percentage appear, and an unrelated one yields 0 (not None)
    res = investor_match(_inv(industries=["fintech"]), _startup())
    assert res is not None and res.match_pct == 0 and res.match_reasons == []
    assert investor_match(_inv(risk_preference="low"), _startup(stage="idea")).match_pct == 0  # high vs low risk
    assert investor_match(_inv(risk_preference="low"), _startup(stage="mvp")).match_pct == 3  # 2.5 rounds half up
    assert has_preferences(_inv(ticket_min_inr=0)) is True


def test_investor_match_full_and_breakdown():
    from app.services.matching import investor_match

    inv = _inv(industries=["Agriculture"], stages=["mvp"], locations=["hyderabad"], business_models=["b2b2c"],
               ticket_min_inr=500_000, ticket_max_inr=5_000_000, risk_preference="medium")
    res = investor_match(inv, _startup())
    assert res.match_pct == 100
    assert set(res.breakdown) == {"industry", "stage", "funding", "location", "business_model", "risk"}
    assert len(res.match_reasons) == 6 and res.match_reasons[0].startswith("Industry matches your interests")
    assert investor_match(inv, _startup()).match_pct == res.match_pct  # deterministic


def test_investor_match_funding_edge_cases():
    from app.services.matching import investor_match

    # ticket_min = 0 behaves as 1 (no division by zero) and a need inside the range scores fully
    only_min0 = investor_match(_inv(ticket_min_inr=0, ticket_max_inr=2_000_000), _startup())
    assert only_min0.breakdown["funding"]["score"] == 1.0
    # one bound missing: min only, no upper limit
    assert investor_match(_inv(ticket_min_inr=1_000_000), _startup(funding_needed_inr=9_000_000)).breakdown["funding"]["score"] == 1.0
    below = investor_match(_inv(ticket_min_inr=10_000_000), _startup(funding_needed_inr=1_000_000))
    assert 0 <= below.breakdown["funding"]["score"] < 1
    # max only: lo = 1, need above max decays by log distance
    over = investor_match(_inv(ticket_max_inr=1_000_000), _startup(funding_needed_inr=10_000_000))
    assert over.breakdown["funding"]["score"] == 0.0
    near = investor_match(_inv(ticket_max_inr=1_000_000), _startup(funding_needed_inr=2_000_000))
    assert 0.6 < near.breakdown["funding"]["score"] < 0.75
    # both bounds null: factor is 0 even when another preference exists
    assert investor_match(_inv(industries=["agriculture"]), _startup()).breakdown["funding"]["score"] == 0
    # falls back to the budget when no funding need is given
    assert investor_match(_inv(ticket_min_inr=400_000, ticket_max_inr=600_000), _startup(funding_needed_inr=None)).breakdown["funding"]["score"] == 1.0


def test_investor_match_location_whole_token_and_stage_adjacency():
    from app.services.matching import investor_match

    def loc(investor_locs, startup_loc):
        return investor_match(_inv(locations=investor_locs), _startup(location=startup_loc)).breakdown["location"]["score"]

    assert loc(["Pune"], "Pune") == 1.0
    assert loc(["pune"], "Greater Pune, Maharashtra") == 1.0
    assert loc(["Pune"], "Punekar Nagar") == 0.0  # whole tokens only, no substring match
    assert loc(["Delhi"], "New Delhi") == 1.0
    assert loc(["New Delhi"], "Delhi") == 0.0
    assert loc(["Anywhere"], "Hyderabad") == 0.7
    assert loc(["pan-india", "Pune"], "Pune") == 1.0
    stage = lambda stages: investor_match(_inv(stages=stages), _startup(stage="mvp")).breakdown["stage"]["score"]  # noqa: E731
    assert stage(["mvp"]) == 1.0 and stage(["prototype"]) == 0.5 and stage(["early_revenue"]) == 0.5 and stage(["idea"]) == 0.0
    risk = lambda stage_, pref: investor_match(_inv(risk_preference=pref), _startup(stage=stage_)).breakdown["risk"]["score"]  # noqa: E731
    assert risk("idea", "high") == 1.0 and risk("idea", "medium") == 0.5 and risk("idea", "low") == 0.0
    assert risk("mvp", "medium") == 1.0 and risk("growth", "high") == 0.0


def test_mentor_match_and_tie_break():
    from app.services.matching import FUNCTION_MAP, MATCH_LABEL_MENTOR, TIE_ORDER, mentor_match, weakest_category

    assert MATCH_LABEL_MENTOR == "Fit with your startup's industry, stage and weakest area. This is not a prediction of mentoring success."
    even = {c: 6.0 for c in TIE_ORDER}
    assert weakest_category(even) == "problem_clarity"  # ties go in the documented order
    assert weakest_category({**even, "business_model": 3.0, "competition": 3.0}) == "business_model"
    assert weakest_category({**even, "execution_risk": 2.0}) == "execution_risk"
    assert weakest_category(None) is None and weakest_category({}) is None
    assert set(FUNCTION_MAP) == set(TIE_ORDER)
    mentor = SimpleNamespace(industries=["agriculture"], stages=["mvp"], specializations=["operations"])
    s = _startup()
    assert mentor_match(mentor, s, {**even, "scalability": 2.0}) == 100  # scalability -> operations
    assert mentor_match(mentor, s, {**even, "target_market": 2.0}) == 80  # marketing is not listed
    assert mentor_match(mentor, s, None) == 80  # no validation: function part is 0
    assert mentor_match(SimpleNamespace(industries=[], stages=[], specializations=[]), s, even) == 0


def test_thread_state_truth_table():
    from app.services.sharing import thread_from_facts

    assert thread_from_facts(True, False) == "open"  # accepted, no messages yet
    assert thread_from_facts(True, True) == "open"
    assert thread_from_facts(False, True) == "read_only"  # relationship ended, history remains
    # a re-request that resets an ended row to pending leaves no accepted row but the messages remain
    assert thread_from_facts(False, True) == "read_only"
    assert thread_from_facts(False, False) is None  # strangers


def test_directory_payloads_never_carry_user_level_keys():
    import json
    from datetime import datetime, timezone

    from app.schemas.message import message_out, thread_out
    from app.schemas.network import (
        connection_out, feedback_out, mentorship_out, session_out,
    )
    from app.schemas.profile import investor_card, mentor_card

    now = datetime(2026, 1, 1, tzinfo=timezone.utc)
    user = SimpleNamespace(id=uuid.uuid4(), full_name="Asha Rao", role="investor", email="a@example.com",
                           password_hash="x", created_at=now, is_active=True)
    other = SimpleNamespace(id=uuid.uuid4(), full_name="Ravi", role="entrepreneur", email="r@example.com",
                            password_hash="y", created_at=now, is_active=True)
    prof = SimpleNamespace(firm_name="Example Ventures", bio="b", industries=[], stages=[], locations=[], business_models=[],
                           ticket_min_inr=None, ticket_max_inr=None, risk_preference=None, headline="h",
                           specializations=[], years_experience=3, availability="open")
    st = _startup()
    conn = SimpleNamespace(id=uuid.uuid4(), startup_id=st.id, initiated_by="investor", message="hi", status="pending",
                           created_at=now, updated_at=now, responded_at=None)
    ment = SimpleNamespace(id=uuid.uuid4(), startup_id=st.id, goal="g", status="pending", created_at=now,
                           updated_at=now, responded_at=None)
    sess = SimpleNamespace(id=uuid.uuid4(), mentorship_id=ment.id, scheduled_at=now, duration_minutes=30, topic="t",
                           notes=None, status="scheduled")
    fb = SimpleNamespace(id=uuid.uuid4(), startup_id=st.id, kind="feedback", section=None, title="t", body="b", created_at=now)
    msg = SimpleNamespace(id=uuid.uuid4(), sender_id=user.id, recipient_id=other.id, body="hello", created_at=now, read_at=None)
    payloads = {
        "investor_card": investor_card(user, prof, 55, ["x"]),
        "mentor_card": mentor_card(user, prof, 40, "label"),
        "connection_entrepreneur": connection_out(conn, st, user, "entrepreneur", "Example Ventures"),
        "connection_investor": connection_out(conn, st, other, "investor"),
        "mentorship_pending_mentor": mentorship_out(ment, st, other, "mentor"),
        "mentorship_entrepreneur": mentorship_out(ment, st, user, "entrepreneur", "h"),
        "session": session_out(sess, other, st.name, "accepted", "mentor"),
        "feedback": feedback_out(fb, user),
        "message": message_out(msg, user.id),
        "thread": thread_out(other, msg, 2, "open"),
    }
    banned = {"email", "password_hash", "created_at", "is_active", "owner_id"}

    def keys(o):
        if isinstance(o, dict):
            for k, v in o.items():
                yield k
                yield from keys(v)
        elif isinstance(o, list):
            for v in o:
                yield from keys(v)

    for name, p in payloads.items():
        assert not (banned & set(keys(p))), name
        text = json.dumps(p, default=str)
        assert "a@example.com" not in text and "r@example.com" not in text, name
    # pending request: the counterpart name stays hidden until accepted or ended
    assert payloads["connection_investor"]["counterpart"]["full_name"] is None
    assert payloads["connection_entrepreneur"]["counterpart"] == {"id": str(user.id), "full_name": None, "role": "investor"}
    accepted = SimpleNamespace(**{**conn.__dict__, "status": "accepted"})
    assert connection_out(accepted, st, other, "investor")["counterpart"]["full_name"] == "Ravi"
    # the pending mentor payload is exactly the minimal whitelist
    assert set(payloads["mentorship_pending_mentor"]) == {"id", "startup_name", "industry", "stage", "goal", "status"}
    # a private startup hides the name and summary from the investor
    private = _startup(visibility="private")
    hidden = connection_out(conn, private, other, "investor")
    assert hidden["available"] is False and hidden["startup_name"] is None and hidden["startup"] is None


def test_session_and_profile_schemas_validate():
    from datetime import datetime, timezone

    from pydantic import ValidationError

    from app.schemas.network import SessionCreate, SharingUpdate
    from app.schemas.profile import InvestorPatch, MentorPatch

    ok = {"scheduled_at": "2030-01-01T10:00:00+05:30", "duration_minutes": 45, "topic": "Pricing"}
    assert SessionCreate.model_validate(ok).scheduled_at.astimezone(timezone.utc) == datetime(2030, 1, 1, 4, 30, tzinfo=timezone.utc)
    for bad in ({**ok, "scheduled_at": "2030-01-01T10:00:00"}, {**ok, "duration_minutes": 47}, {**ok, "duration_minutes": 10},
                {**ok, "duration_minutes": 245}, {**ok, "topic": ""}):
        with pytest.raises(ValidationError):
            SessionCreate.model_validate(bad)
    with pytest.raises(ValidationError):
        InvestorPatch.model_validate({})
    with pytest.raises(ValidationError):
        InvestorPatch.model_validate({"ticket_min_inr": 10, "ticket_max_inr": 5})
    assert InvestorPatch.model_validate({"ticket_min_inr": 0}).ticket_min_inr == 0
    assert InvestorPatch.model_validate({"locations": ["Pune", "pune", "Delhi"]}).locations == ["Pune", "Delhi"]
    with pytest.raises(ValidationError):
        InvestorPatch.model_validate({"ticket_max_inr": 0})
    with pytest.raises(ValidationError):
        MentorPatch.model_validate({"headline": ""})
    with pytest.raises(ValidationError):
        SharingUpdate.model_validate({"visibility": "discoverable", "shared_sections": ["swot", "swot"]})
    assert SharingUpdate.model_validate({"visibility": "private", "shared_sections": ["swot"]}).visibility == "private"


def test_roadmap_mock_is_valid_and_ordered():
    from app.services.ai.schemas import ROADMAP_STAGES, RoadmapOut

    for industry in ("agriculture", "fintech", "healthtech", "edtech", "other"):
        out = MockProvider().generate("roadmap", _ctx(industry=industry))
        assert isinstance(out, RoadmapOut)
        assert tuple(s.stage for s in out.stages) == ROADMAP_STAGES
        days = [s.target_offset_days for s in out.stages]
        assert days == sorted(days)
        assert all(3 <= len(s.tasks) <= 6 for s in out.stages)
        assert out.model_dump() == MockProvider().generate("roadmap", _ctx(industry=industry)).model_dump()


def test_roadmap_schema_rejects_bad_order_and_offsets():
    from pydantic import ValidationError

    from app.services.ai.schemas import RoadmapOut

    data = MockProvider().generate("roadmap", _ctx()).model_dump()
    swapped = {"stages": [data["stages"][1], data["stages"][0], *data["stages"][2:]]}
    with pytest.raises(ValidationError):
        RoadmapOut.model_validate(swapped)
    decreasing = {"stages": [dict(s) for s in data["stages"]]}
    decreasing["stages"][3]["target_offset_days"] = 1
    with pytest.raises(ValidationError):
        RoadmapOut.model_validate(decreasing)
    with pytest.raises(ValidationError):
        RoadmapOut.model_validate({"stages": data["stages"][:7]})


def test_untouched_milestone_rule():
    from app.services.roadmap import is_untouched, preview

    def m(stage, status="todo", done=False, by=None):
        return SimpleNamespace(stage=stage, status=status, tasks=[{"id": "t1", "text": "x", "done": done}], updated_by_id=by)

    assert is_untouched(m("idea_validation"))
    assert not is_untouched(m("idea_validation", status="in_progress"))
    assert not is_untouched(m("idea_validation", done=True))
    assert not is_untouched(m("idea_validation", by=uuid.uuid4()))
    p = preview([m("idea_validation", done=True), m("customer_research")])
    assert p["keep"] == ["idea_validation"]
    assert "idea_validation" not in p["replace"] and "customer_research" in p["replace"] and len(p["replace"]) == 7


def test_milestone_patch_validation():
    from pydantic import ValidationError

    from app.api.routers.roadmap import MilestonePatch

    with pytest.raises(ValidationError):
        MilestonePatch.model_validate({})
    with pytest.raises(ValidationError):
        MilestonePatch.model_validate({"status": "finished"})
    with pytest.raises(ValidationError):
        MilestonePatch.model_validate({"title": None})
    with pytest.raises(ValidationError):
        MilestonePatch.model_validate({"unknown": 1})
    dup = [{"id": "t1", "text": "a", "done": False}, {"id": "t1", "text": "b", "done": True}]
    with pytest.raises(ValidationError):
        MilestonePatch.model_validate({"tasks": dup})
    assert MilestonePatch.model_validate({"due_date": None}).due_date is None
