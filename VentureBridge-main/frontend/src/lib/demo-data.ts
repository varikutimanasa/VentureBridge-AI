/**
 * Illustrative figures for the public landing page only. Every use must be labelled "Demo data"
 * (DemoBadge). Nothing here is a live result and no real company appears in it.
 */
export const DEMO_PREVIEW = {
  score: 84,
  marketOpportunity: "High",
  feasibility: "Strong",
  investorReadiness: 72,
  growth: [
    { m: "Jan", v: 12 },
    { m: "Feb", v: 18 },
    { m: "Mar", v: 17 },
    { m: "Apr", v: 26 },
    { m: "May", v: 33 },
    { m: "Jun", v: 41 },
    { m: "Jul", v: 52 },
  ],
  swot: {
    strengths: "Clear problem, focused first customer segment",
    weaknesses: "Small founding team, limited funding runway",
    opportunities: "Growing demand in underserved regions",
    threats: "Established players can copy features",
  },
  recommendation: "Run 20 customer interviews before building more features.",
  scores: [
    { label: "Problem clarity", score: 8.5 },
    { label: "Solution feasibility", score: 7.5 },
    { label: "Target market", score: 8.0 },
    { label: "Competition", score: 6.5 },
    { label: "Differentiation", score: 7.0 },
    { label: "Business model", score: 7.5 },
    { label: "Scalability", score: 8.0 },
    { label: "Execution risk", score: 6.0 },
  ],
};

export const DEMO_MENTORS = [
  {
    name: "Asha Verma",
    expertise: "Go-to-market and sales",
    years: 14,
    industry: "SaaS and fintech",
    bio: "Example profile. Helps early teams find their first ten paying customers and build a repeatable sales motion.",
  },
  {
    name: "Rohit Nair",
    expertise: "Product and technology",
    years: 11,
    industry: "Healthtech and edtech",
    bio: "Example profile. Guides founders from prototype to a tested MVP and a sensible technical roadmap.",
  },
  {
    name: "Meera Iyer",
    expertise: "Fundraising and finance",
    years: 17,
    industry: "Agriculture and consumer",
    bio: "Example profile. Supports founders preparing financial models, investor decks and first funding conversations.",
  },
];

export const DEMO_INVESTOR_VIEW = {
  rows: [
    { name: "Sample Startup A", industry: "Agritech", stage: "MVP", ask: "Rs 5,00,000" },
    { name: "Sample Startup B", industry: "Healthtech", stage: "Prototype", ask: "Rs 12,00,000" },
    { name: "Sample Startup C", industry: "Edtech", stage: "Idea", ask: "Rs 8,00,000" },
  ],
};
