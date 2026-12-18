"""Deterministic mock AI provider (design section 8.10).

Seeded with sha256(startup fields + kind). Never names real companies and never
states market statistics: competitors are described by type only.
"""

import hashlib
import json
import random

from pydantic import BaseModel

from app.services.ai.provider import StartupContext
from app.services.ai.schemas import SCHEMAS

INDUSTRY = {
    "agriculture": {
        "label": "agritech",
        "customers": "smallholder farmers, farmer producer organisations and urban households buying fresh produce",
        "competitors": ["established regional produce distributors", "funded farm-to-retail platforms", "local mandi commission agents"],
        "trends": ["growing use of digital payments in rural areas", "demand for traceable, fresher produce in cities"],
        "channels": "messaging-app community groups and farmer producer organisation partnerships",
        "risk": "post-harvest losses and price volatility",
    },
    "fintech": {
        "label": "fintech",
        "customers": "salaried first-time investors, small merchants and gig workers",
        "competitors": ["large UPI-led payment apps", "digital arms of incumbent banks", "niche lending apps"],
        "trends": ["steady growth in UPI usage", "tighter rules for digital lending"],
        "channels": "referral programs and personal-finance content",
        "risk": "regulatory change and credit risk",
    },
    "healthtech": {
        "label": "healthtech",
        "customers": "primary health centres, chronic-care patients in tier-2 towns, pharmacies and diagnostic labs",
        "competitors": ["large e-pharmacy platforms", "hospital-chain telemedicine services", "government health programs"],
        "trends": ["wider acceptance of teleconsultation", "digital health ID adoption"],
        "channels": "community health worker partnerships and clinic onboarding",
        "risk": "clinical liability and slow institutional sales",
    },
    "edtech": {
        "label": "edtech",
        "customers": "school students in tier-2 cities, parents seeking affordable tutoring and private schools",
        "competitors": ["large test-prep platforms", "local coaching centres", "free video-learning channels"],
        "trends": ["hybrid learning in schools", "demand for vernacular content"],
        "channels": "school partnerships and parent messaging-app groups",
        "risk": "high churn and price sensitivity",
    },
}
GENERIC = {
    "label": "early-stage",
    "customers": "urban early adopters, small businesses and tier-2 city consumers",
    "competitors": ["established category incumbents", "funded digital-first startups", "unorganised local providers"],
    "trends": ["rapid smartphone and UPI adoption", "rising consumption in tier-2 and tier-3 cities"],
    "channels": "performance marketing, partnerships and community-led growth",
    "risk": "slow customer adoption",
}


class MockProvider:
    name = "mock"
    is_mock = True

    def generate(self, kind: str, ctx: StartupContext, deadline: float | None = None) -> BaseModel:
        fields = {k: v for k, v in ctx.prompt_dict().items() if not k.startswith("validation_")}
        seed = hashlib.sha256((json.dumps(fields, sort_keys=True) + kind).encode()).hexdigest()
        rng = random.Random(int(seed[:16], 16))
        t = INDUSTRY.get(ctx.industry, GENERIC)
        data = getattr(self, f"_{kind}")(ctx, rng, t)
        return SCHEMAS[kind].model_validate(data)

    def _validation(self, ctx: StartupContext, rng: random.Random, t: dict) -> dict:
        has_evidence = bool(ctx.evidence_notes and len(ctx.evidence_notes.strip()) >= 40)
        stage = ctx.stage.replace("_", " ")

        def cat(rationale: str, founder: bool = False) -> dict:
            return {
                "score": round(rng.uniform(4.5, 8.5), 1),
                "rationale": rationale,
                "basis": "founder_provided" if founder else "ai_assumption",
            }

        return {
            "scores": {
                "problem_clarity": cat("The problem statement is specific and describes who is affected.", True),
                "solution_feasibility": cat(f"A budget of Rs {ctx.budget_inr:,} at the {stage} stage can fund a focused pilot.", True),
                "target_market": cat(f"Demand from {t['customers']} looks plausible in {ctx.location}, but it is not yet measured.", has_evidence),
                "competition": cat(f"Competition comes from {t['competitors'][0]} and {t['competitors'][2]}; the space looks partly fragmented."),
                "differentiation": cat("The stated value proposition is a reasonable starting point; proof that customers prefer it is still missing."),
                "business_model": cat(f"The {ctx.business_model.upper()} revenue approach is plausible; unit economics are not yet shown.", True),
                "scalability": cat("The model could be repeated in similar cities if unit economics hold."),
                "execution_risk": cat(f"Main execution risks are {t['risk']} and the limited team size.", True),
            },
            "strengths": [
                "The problem and the target customers are described clearly.",
                f"A focused starting market in {ctx.location}.",
                "A lean budget that forces disciplined spending.",
            ],
            "weaknesses": [
                "Demand has not yet been tested with paying customers.",
                "The team is small, so execution depends on a few people.",
                "No existing audience or distribution is described.",
            ],
            "opportunities": [
                f"Trend: {t['trends'][0]}.",
                f"Trend: {t['trends'][1]}.",
                "Repeating the model in nearby cities after the first pilot.",
            ],
            "risks": [
                f"Exposure to {t['risk']}.",
                f"Competitors such as {t['competitors'][1]} could copy the offering.",
                "Customers may switch for small price differences.",
            ],
            "recommended_improvements": [
                "Interview at least 20 target customers and record willingness to pay.",
                "Write down unit costs and a simple break-even estimate.",
                "Sharpen the value proposition into one sentence customers can repeat.",
            ],
            "next_steps": [
                "Run a small paid pilot to measure conversion and retention.",
                f"Test one acquisition channel: {t['channels']}.",
                "Review the results after four weeks and decide whether to scale or adjust.",
            ],
            "assumptions": [
                f"Target customers ({t['customers']}) will pay for a better experience.",
                "Customer acquisition stays affordable at the planned scale.",
                f"The team can manage {t['risk']}.",
            ],
            "evidence_gaps": [
                "No customer interviews or pilot results are provided.",
                "No unit-cost data from suppliers or partners.",
                "No evidence yet on repeat purchases or retention.",
            ],
            "narrative": (
                f"{ctx.name} addresses a clear need in {ctx.location}. Most scores rest on assumptions rather than "
                "measured evidence, so treat them as a starting point. Prioritise customer interviews and a small "
                "paid pilot before committing the full budget. This is demo output from the mock provider."
            ),
        }

    # ---- Phase 2 kinds. Templates are generic by industry: no company names, no market statistics. ----

    def _swot(self, ctx: StartupContext, rng: random.Random, t: dict) -> dict:
        return {
            "strengths": [
                {"point": "Clear problem focus", "detail": f"The problem is stated specifically for {t['customers']}."},
                {"point": "Lean starting budget", "detail": f"A budget of {_inr(ctx.budget_inr)} encourages disciplined, step-by-step spending."},
                {"point": "Defined value proposition", "detail": "The offer is described in terms customers can compare with alternatives."},
            ],
            "weaknesses": [
                {"point": "Demand not yet proven", "detail": "No paying-customer results are provided, so demand is an assumption."},
                {"point": "Small team", "detail": f"A team of {ctx.team_size} limits how many channels can be tested at once."},
                {"point": "Limited distribution", "detail": "No existing audience or partner network is described."},
            ],
            "opportunities": [
                {"point": "Favourable trend", "detail": f"{t['trends'][0].capitalize()}."},
                {"point": "Second trend", "detail": f"{t['trends'][1].capitalize()}."},
                {"point": "Nearby cities", "detail": f"After the first pilot in {ctx.location}, similar cities could be tested."},
            ],
            "threats": [
                {"point": "Established alternatives", "detail": f"Customers may stay with {t['competitors'][0]}."},
                {"point": "Fast followers", "detail": f"{t['competitors'][1].capitalize()} could copy a simple offer."},
                {"point": "Sector risk", "detail": f"Exposure to {t['risk']}."},
            ],
            "explanation": {
                "strengths": "Strengths come from how clearly the founder describes the problem and offer. They are not yet backed by customer data.",
                "weaknesses": "Weaknesses are mostly gaps in evidence and capacity. Closing them is cheaper than fixing them after launch.",
                "opportunities": "Opportunities reflect general direction in the sector, as an AI assumption, not measured demand.",
                "threats": "Threats describe types of competitors and sector risks. Verify them with customer and market research.",
            },
        }

    def _market(self, ctx: StartupContext, rng: random.Random, t: dict) -> dict:
        known = rng.random() >= 0.35  # some seeds leave the sizing empty so the empty state is reachable
        assumptions_note = "Illustrative arithmetic from stated assumptions, not a measured market size."
        if known:
            customers = rng.choice([40_000, 75_000, 120_000, 250_000])
            spend = rng.choice([1_200, 2_400, 3_600, 6_000])
            tam = customers * spend
            sam = int(tam * rng.choice([0.2, 0.3, 0.4]))
            som = int(sam * rng.choice([0.03, 0.05, 0.08]))
            common = [
                f"About {customers:,} potential customers in the reachable area (assumption).",
                f"Yearly spend of {_inr(spend)} per customer (assumption).",
            ]
            tam_o = {"value_inr": tam, "basis": f"Potential customers x yearly spend per customer. {assumptions_note}",
                     "assumptions": common, "status": "ai_estimate"}
            sam_o = {"value_inr": sam, "basis": f"The share of that market reachable from {ctx.location} with the planned channels.",
                     "assumptions": ["Only part of the market is reachable in the first two years (assumption)."], "status": "ai_estimate"}
            som_o = {"value_inr": som, "basis": "A small share of the reachable market that a team of this size could serve.",
                     "assumptions": ["Capture is limited by team size and budget (assumption)."], "status": "ai_estimate"}
            missing = ["Measured customer counts for the target area.", "Willingness to pay from customer interviews."]
        else:
            empty = {"value_inr": None, "basis": None, "assumptions": [], "status": "insufficient_information"}
            tam_o, sam_o, som_o = dict(empty), dict(empty), dict(empty)
            missing = [
                "Number of target customers in the reachable area.",
                "Yearly spend per customer.",
                "Share of customers reachable with the planned channels.",
            ]
        return {
            "target_market": f"{t['customers'].capitalize()} in and around {ctx.location}.",
            "customer_segments": [
                {"segment": "Early adopters", "description": f"{t['customers'].split(',')[0].capitalize()} who feel the problem most and will try a new offer.", "status": "ai_estimate"},
                {"segment": "Founder-described core customers", "description": ctx.target_audience[:300], "status": "founder_provided"},
                {"segment": "Later followers", "description": "Customers who adopt after seeing peers use the offer.", "status": "ai_estimate"},
            ],
            "market_demand": {
                "summary": "Demand looks plausible for the stated problem, but it has not been measured with paying customers.",
                "level": rng.choice(["medium", "medium", "high"]),
                "status": "ai_estimate",
            },
            "industry_trends": [
                {"trend": t["trends"][0].capitalize(), "status": "ai_estimate"},
                {"trend": t["trends"][1].capitalize(), "status": "ai_estimate"},
                {"trend": "Customers compare offers on price and convenience.", "status": "ai_estimate"},
            ],
            "market_opportunities": [
                f"Serve {t['customers'].split(',')[0]} with a simpler, more transparent offer.",
                f"Partner for distribution through {t['channels']}.",
                "Expand to nearby cities after proving the model in one.",
            ],
            "entry_barriers": [
                "Building trust with first customers.",
                f"Competition from {t['competitors'][0]}.",
                f"Managing {t['risk']}.",
            ],
            "customer_pain_points": [
                ctx.problem[:300],
                "Existing options are inconsistent or costly.",
                "Little transparency on quality or price.",
            ],
            "growth_opportunities": [
                "Referrals from satisfied early customers.",
                f"Channel partnerships: {t['channels']}.",
                "Adjacent products for the same customers.",
            ],
            "tam": tam_o,
            "sam": sam_o,
            "som": som_o,
            "missing_information": missing,
        }

    def _competitors(self, ctx: StartupContext, rng: random.Random, t: dict) -> dict:
        levels = ["high", "medium", "medium", "low"]
        comps = []
        for i, c in enumerate(t["competitors"]):
            comps.append({
                "name_or_type": c.capitalize(),
                "industry": f"{t['label']} and adjacent sectors",
                "target_audience": f"Overlaps with {t['customers'].split(',')[0]}.",
                "business_model": rng.choice(["Commission or fee on each transaction", "Subscription or licence", "Direct sales with local agents"]),
                "strengths": ["Existing customer relationships.", "Known name and established processes."],
                "weaknesses": ["Slower to adapt to new customer needs.", "Limited transparency for customers."],
                "differentiation_opportunity": "Compete on the stated value proposition and make the benefit easy to see and test.",
                "threat_level": levels[(i + rng.randrange(2)) % len(levels)],
            })
        comps.append({
            "name_or_type": "Do-it-yourself or manual workarounds",
            "industry": "Informal alternatives",
            "target_audience": "Customers who solve the problem themselves today.",
            "business_model": "No direct charge; customers spend time and effort instead.",
            "strengths": ["No switching cost."],
            "weaknesses": ["Time-consuming and inconsistent results."],
            "differentiation_opportunity": "Make the new offer clearly easier than the manual way.",
            "threat_level": "medium",
        })
        return {
            "competitors": comps,
            "white_space": [
                "Transparent, simple offers for customers underserved by large players.",
                "Local service quality in the home city that larger players do not match.",
                "Bundled support or training that incumbents treat as an extra.",
            ],
        }

    def _marketing(self, ctx: StartupContext, rng: random.Random, t: dict) -> dict:
        def strat(summary: str, *actions: str) -> dict:
            return {"summary": summary, "actions": list(actions)}

        base = max(199, int(ctx.budget_inr / 2000) // 100 * 100 or 199)
        return {
            "target_audience_strategy": strat(
                f"Focus first on {t['customers'].split(',')[0]} in {ctx.location}.",
                "Write one-paragraph profiles of the two most likely early customers.",
                "Interview ten people from each profile before spending on ads.",
            ),
            "brand_positioning": strat(
                "Position around the single clearest benefit in the value proposition.",
                f"Use this core message: {ctx.unique_value_proposition[:140].rstrip('.')}.",
                "Keep the tone simple and local; avoid claims that cannot be shown.",
            ),
            "customer_acquisition": strat(
                f"Start with {t['channels']}.",
                "Offer a small pilot to the first 10 customers in exchange for feedback.",
                "Track where every customer came from.",
            ),
            "digital_marketing": strat(
                "Use low-cost, measurable digital tests before scaling.",
                "Set up a simple landing page with one call to action.",
                "Run small paid tests on one channel and compare results weekly.",
            ),
            "social_media": strat(
                "Show real progress and customer stories on one or two platforms.",
                "Post three times a week: tip, customer story, behind the scenes.",
                "Reply to every comment within a day.",
            ),
            "content_marketing": strat(
                "Publish short guides that answer the questions customers already ask.",
                "Write four short articles or videos on the main problem.",
                "Reuse each piece in messages and community groups.",
            ),
            "growth_strategy": strat(
                "Grow through referrals and partnerships once the first pilot works.",
                "Add a simple referral reward after the third repeat order.",
                "Review retention before opening a second city.",
            ),
            "pricing_strategy": {
                "model": f"Start simple, aligned with the stated revenue approach: {ctx.revenue_model[:150].rstrip('.')}.",
                "tiers": [
                    {"name": "Starter", "price_inr": base, "notes": "Entry offer for pilot customers (illustrative)."},
                    {"name": "Standard", "price_inr": base * 2, "notes": "Main plan with full support (illustrative)."},
                    {"name": "Plus", "price_inr": base * 4, "notes": "For heavier or business use (illustrative)."},
                ],
                "rationale": "Prices are illustrative placeholders. Test willingness to pay with customers before fixing them.",
            },
            "acquisition_channels": [
                {"channel": "Community groups", "tactic": t["channels"].capitalize() + ".", "est_cac_inr": None},
                {"channel": "Referrals", "tactic": "Reward customers who bring a friend or colleague.", "est_cac_inr": None},
                {"channel": "Small paid tests", "tactic": "Run a weekly capped test on one platform.", "est_cac_inr": rng.choice([150, 250, 400])},
            ],
            "action_plan_30d": [
                {"week": 1, "day_range": "Days 1-7", "theme": "Research and set-up", "tasks": [
                    "Interview five target customers about the problem.",
                    "Write the one-sentence value proposition.",
                    "Set up a simple landing page and a tracking sheet.",
                ]},
                {"week": 2, "day_range": "Days 8-14", "theme": "First outreach", "tasks": [
                    "Contact 20 potential customers through the first channel.",
                    "Offer a pilot to the first five who respond.",
                    "Post the first three social updates.",
                ]},
                {"week": 3, "day_range": "Days 15-21", "theme": "Pilot and learn", "tasks": [
                    "Run the pilot with at least five customers.",
                    "Collect feedback after each use.",
                    "Publish one short guide based on questions asked.",
                ]},
                {"week": 4, "day_range": "Days 22-30", "theme": "Review and decide", "tasks": [
                    "Compare results across channels.",
                    "Decide which channel to continue and which to stop.",
                    "Plan the next 30 days with updated targets.",
                ]},
            ],
        }

    def _roadmap(self, ctx: StartupContext, rng: random.Random, t: dict) -> dict:
        stage = ctx.stage
        fast = 0.8 if stage in ("mvp", "launched", "growth") else 1.0  # later-stage startups move a little faster
        plan = [
            ("idea_validation", "Validate the idea", 21,
             "Confirm the problem is real and worth paying to solve before building more.",
             ["Write the problem and value proposition in one paragraph.", "Run the validation analysis and list the weakest categories.",
              "Pick the three riskiest assumptions to test first."]),
            ("customer_research", "Talk to target customers", 45,
             f"Learn how {t['customers'].split(',')[0]} deal with the problem today.",
             ["Interview 10 to 20 target customers.", "Record willingness to pay and current workarounds.",
              "Summarise the top three pain points."]),
            ("market_research", "Understand the market", 70,
             "Map alternatives, pricing norms and the first reachable segment.",
             ["List competitor types and what customers like about each.", "Choose the first customer segment and city.",
              "Draft assumptions for market size and check them with customers."]),
            ("mvp_development", "Build the first version", 130,
             "Ship the smallest product that tests the core promise.",
             ["Define the three must-have features.", "Build or assemble the first version.", "Set up simple usage tracking.",
              "Agree a cost cap for the first version."]),
            ("product_testing", "Test with real users", 170,
             "Put the first version in front of real users and fix what blocks them.",
             ["Recruit five to ten pilot users.", "Collect feedback after every use.", "Fix the top three issues and retest."]),
            ("marketing_launch", "Launch to the first segment", 210,
             f"Start with {t['channels']}.",
             ["Prepare a landing page and launch message.", "Run the first outreach round.", "Track where every sign-up comes from."]),
            ("customer_acquisition", "Grow paying customers", 290,
             "Repeat the channel that works and measure the cost of each new customer.",
             ["Double down on the best channel.", "Set a target for paying customers.", "Review retention and repeat use every month."]),
            ("investor_preparation", "Prepare for funding talks", 360,
             "Gather evidence and materials so conversations with investors are specific.",
             ["Collect pilot results and customer quotes.", "Update the business plan and cost estimate.", "List the questions investors are likely to ask."]),
        ]
        return {"stages": [
            {"stage": key, "title": title, "description": desc, "target_offset_days": max(1, int(days * fast)), "tasks": tasks}
            for key, title, days, desc, tasks in plan
        ]}

    def _cost(self, ctx: StartupContext, rng: random.Random, t: dict) -> dict:
        b = ctx.budget_inr

        def r(x: float) -> int:
            return int(round(x / 1000.0) * 1000)

        items = [
            {"category": "Product build and set-up", "one_time_inr": r(b * 0.30), "monthly_inr": 0, "note": "Prototype, tools and initial set-up (illustrative)."},
            {"category": "Team and contractors", "one_time_inr": 0, "monthly_inr": r(b * 0.04), "note": "Part-time help and contractors (illustrative)."},
            {"category": "Marketing and customer acquisition", "one_time_inr": r(b * 0.05), "monthly_inr": r(b * 0.02), "note": "Pilot offers and small paid tests (illustrative)."},
            {"category": "Operations and logistics", "one_time_inr": r(b * 0.05), "monthly_inr": r(b * 0.025), "note": f"Running costs tied to {t['risk']} (illustrative)."},
            {"category": "Software and hosting", "one_time_inr": 0, "monthly_inr": r(b * 0.005), "note": "Subscriptions and cloud services (illustrative)."},
            {"category": "Legal, registration and compliance", "one_time_inr": r(b * 0.03), "monthly_inr": 0, "note": "Incorporation and basic compliance (illustrative)."},
            {"category": "Contingency", "one_time_inr": r(b * 0.05), "monthly_inr": 0, "note": "Buffer for unplanned costs (illustrative)."},
        ]
        monthly = sum(i["monthly_inr"] for i in items)
        one_time = sum(i["one_time_inr"] for i in items)
        runway = max(0, min(120, int((b - one_time) / monthly))) if monthly else 12
        return {"line_items": items, "runway_months": runway}

    def _business_plan(self, ctx: StartupContext, rng: random.Random, t: dict) -> dict:
        ct = ctx.cost_totals
        if ct:
            gap = ct["budget_gap_inr"]
            gap_text = (
                f"The estimate is {_inr(gap)} above the stated budget, so the gap needs funding or scope cuts."
                if gap > 0 else f"The estimate fits within the stated budget with {_inr(-gap)} of headroom."
            )
            fin = (
                f"Based on the cost estimate: one-time costs {_inr(ct['total_one_time'])}, recurring costs "
                f"{_inr(ct['total_monthly_year1'])} over twelve months, first-year total {_inr(ct['total_year1'])}. {gap_text} "
                "All figures are illustrative estimates."
            )
            fund = (
                f"Stated budget: {_inr(ctx.budget_inr)}. "
                + (f"Funding sought: {_inr(ctx.funding_needed_inr)}. " if ctx.funding_needed_inr else "No external funding amount was stated. ")
                + gap_text
            )
        else:
            fin = (
                f"Costs are assumed to stay within the stated budget of {_inr(ctx.budget_inr)} in the first year. "
                "No cost estimate has been generated yet, so these assumptions are not itemised. All figures are illustrative."
            )
            fund = (
                f"Stated budget: {_inr(ctx.budget_inr)}. "
                + (f"Funding sought: {_inr(ctx.funding_needed_inr)}. " if ctx.funding_needed_inr else "No external funding amount was stated. ")
                + "Generate a cost estimate to see how the budget is used."
            )
        y1 = max(100_000, int(ctx.budget_inr * rng.choice([0.4, 0.6, 0.8])))
        c1 = int(ctx.budget_inr * rng.choice([0.9, 1.0, 1.1]))
        return {
            "executive_summary": f"{ctx.name} is a {ctx.stage.replace('_', ' ')}-stage {t['label']} venture in {ctx.location}. {ctx.idea[:600]} This plan is demo-quality AI output built from the founder's inputs and should be reviewed before use.",
            "problem_statement": ctx.problem,
            "proposed_solution": ctx.solution,
            "market_opportunity": f"Target customers are {t['customers']}. Demand is an AI assumption and has not been measured. Verify it through customer interviews and a small pilot.",
            "target_customers": ctx.target_audience,
            "competitor_analysis": f"Likely alternatives are {', '.join(t['competitors'])}. These are competitor types, not researched companies. Differentiation: {ctx.unique_value_proposition}",
            "revenue_model": ctx.revenue_model,
            "marketing_strategy": f"Begin with {t['channels']}. Run a small pilot, track where customers come from, and keep the channels that convert.",
            "operational_plan": f"A team of {ctx.team_size} runs the pilot in {ctx.location}. Resources: {ctx.available_resources or 'not yet specified'}. Launch timeline: {ctx.launch_timeline.replace('_', ' ')}.",
            "financial_assumptions": fin,
            "funding_requirements": fund,
            "risk_analysis": f"Main risks: {t['risk']}, slow customer adoption and dependence on a small team. Reduce them with a staged pilot and early customer feedback.",
            "growth_roadmap": "Months 1-3: validate demand with a pilot. Months 4-6: refine the offer and one channel. Months 7-12: expand to nearby areas if retention and unit costs hold.",
            "financial_projection": [
                {"period": "Y1", "revenue_inr": y1, "costs_inr": c1},
                {"period": "Y2", "revenue_inr": y1 * 2, "costs_inr": int(c1 * 1.4)},
                {"period": "Y3", "revenue_inr": y1 * 4, "costs_inr": int(c1 * 2.0)},
            ],
        }


def _inr(n: int | float) -> str:
    """Indian digit grouping with the Rs prefix (the mock never uses the rupee glyph)."""
    s = str(int(round(n)))
    neg = s.startswith("-")
    s = s.lstrip("-")
    if len(s) > 3:
        head, tail = s[:-3], s[-3:]
        groups = []
        while len(head) > 2:
            groups.insert(0, head[-2:])
            head = head[:-2]
        if head:
            groups.insert(0, head)
        s = ",".join(groups) + "," + tail
    return ("-" if neg else "") + "Rs " + s
