export type Role = "entrepreneur" | "investor" | "mentor";

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: Role;
  is_demo: boolean;
  has_profile?: boolean;
}

export interface Health {
  status: string;
  db: boolean;
  ai_mode: "gemini" | "mock";
  password_reset: "backend_log" | "unavailable";
}

export interface ReportSummary {
  generated_at: string;
  is_mock: boolean;
  is_stale: boolean;
}

export interface Startup {
  id: string;
  name: string;
  idea: string;
  industry: string;
  target_audience: string;
  location: string;
  business_model: string;
  stage: string;
  problem: string;
  solution: string;
  unique_value_proposition: string;
  revenue_model: string;
  budget_inr: number;
  funding_needed_inr: number | null;
  team_size: number;
  available_resources: string | null;
  launch_timeline: string;
  evidence_notes: string | null;
  visibility: string;
  shared_sections: string[];
  input_version: number;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
}

export interface StartupDetail extends Startup {
  reports: Record<string, ReportSummary>;
}

export interface StartupListItem extends StartupDetail {
  overall_score: number | null;
}

export interface Paged<T> {
  items: T[];
  total: number;
}

export type ScoreKey =
  | "problem_clarity"
  | "solution_feasibility"
  | "target_market"
  | "competition"
  | "differentiation"
  | "business_model"
  | "scalability"
  | "execution_risk";

export interface CategoryScore {
  score: number;
  rationale: string;
  basis: "founder_provided" | "ai_assumption";
}

export interface ValidationContent {
  scores: Record<ScoreKey, CategoryScore>;
  strengths: string[];
  weaknesses: string[];
  opportunities: string[];
  risks: string[];
  recommended_improvements: string[];
  next_steps: string[];
  assumptions: string[];
  evidence_gaps: string[];
  narrative: string;
  overall: number;
  recommendation: string;
  evidence_level: "low" | "medium";
}

export interface Methodology {
  weights: Record<ScoreKey, number>;
  formula: string;
  note: string;
}

export interface ValidationReport {
  kind: "validation";
  content: ValidationContent;
  source: "gemini" | "mock";
  is_mock: boolean;
  model: string;
  generated_at: string;
  is_stale: boolean;
  overall_score: number;
  recommendation: string;
  evidence_level: "low" | "medium";
  methodology: Methodology | null;
}

// ---- Phase 2 report kinds (design 8.7) ----
export type ReportKind = "validation" | "swot" | "market" | "competitors" | "marketing" | "business_plan" | "cost";

export interface ReportBase<K extends ReportKind, C> {
  kind: K;
  content: C;
  source: "gemini" | "mock";
  is_mock: boolean;
  model: string;
  generated_at: string;
  is_stale: boolean;
}

export interface SwotPoint {
  point: string;
  detail: string;
}
export type Quadrant = "strengths" | "weaknesses" | "opportunities" | "threats";
export interface SwotContent extends Record<Quadrant, SwotPoint[]> {
  explanation: Record<Quadrant, string>;
}
export type SwotReport = ReportBase<"swot", SwotContent>;

export type ItemStatus = "founder_provided" | "ai_estimate" | "missing_information";
export interface MarketSizing {
  value_inr: number | null;
  basis: string | null;
  assumptions: string[];
  status: "ai_estimate" | "insufficient_information";
}
export interface MarketContent {
  target_market: string;
  customer_segments: { segment: string; description: string; status: ItemStatus }[];
  market_demand: { summary: string; level: "low" | "medium" | "high"; status: ItemStatus };
  industry_trends: { trend: string; status: ItemStatus }[];
  market_opportunities: string[];
  entry_barriers: string[];
  customer_pain_points: string[];
  growth_opportunities: string[];
  tam: MarketSizing;
  sam: MarketSizing;
  som: MarketSizing;
  missing_information: string[];
  disclaimer: string;
  sources: string[];
  sources_note: string;
}
export type MarketReport = ReportBase<"market", MarketContent>;

export interface Competitor {
  name_or_type: string;
  industry: string;
  target_audience: string;
  business_model: string;
  strengths: string[];
  weaknesses: string[];
  differentiation_opportunity: string;
  threat_level: "low" | "medium" | "high";
}
export interface CompetitorsContent {
  competitors: Competitor[];
  white_space: string[];
  verification_notice: string;
}
export type CompetitorsReport = ReportBase<"competitors", CompetitorsContent>;

export interface Strategy {
  summary: string;
  actions: string[];
}
export type StrategyKey =
  | "target_audience_strategy"
  | "brand_positioning"
  | "customer_acquisition"
  | "digital_marketing"
  | "social_media"
  | "content_marketing"
  | "growth_strategy";
export interface PlanTask {
  id: string;
  text: string;
}
export interface PlanWeek {
  week: number;
  day_range: string;
  theme: string;
  tasks: PlanTask[];
}
export interface MarketingContent extends Record<StrategyKey, Strategy> {
  pricing_strategy: { model: string; tiers: { name: string; price_inr: number; notes: string }[]; rationale: string };
  acquisition_channels: { channel: string; tactic: string; est_cac_inr: number | null }[];
  action_plan_30d: PlanWeek[];
}
export interface MarketingReport extends ReportBase<"marketing", MarketingContent> {
  completed_task_ids: string[];
}

export const PLAN_KEYS = [
  "executive_summary",
  "problem_statement",
  "proposed_solution",
  "market_opportunity",
  "target_customers",
  "competitor_analysis",
  "revenue_model",
  "marketing_strategy",
  "operational_plan",
  "financial_assumptions",
  "funding_requirements",
  "risk_analysis",
  "growth_roadmap",
] as const;
export type PlanKey = (typeof PLAN_KEYS)[number];
export interface BusinessPlanContent extends Record<PlanKey, string> {
  financial_projection: { period: "Y1" | "Y2" | "Y3"; revenue_inr: number; costs_inr: number }[];
}
export interface BusinessPlanReport extends ReportBase<"business_plan", BusinessPlanContent> {
  edited_sections: Partial<Record<PlanKey, string>>;
  edited_at: string | null;
}

export interface CostContent {
  line_items: { category: string; one_time_inr: number; monthly_inr: number; note: string }[];
  runway_months: number;
  total_one_time: number;
  monthly_run_rate: number;
  total_monthly_year1: number;
  total_year1: number;
  budget_inr: number;
  budget_gap_inr: number;
}
export type CostReport = ReportBase<"cost", CostContent>;

export interface ReportTypes {
  swot: SwotReport;
  market: MarketReport;
  competitors: CompetitorsReport;
  marketing: MarketingReport;
  business_plan: BusinessPlanReport;
  cost: CostReport;
}

export interface DashboardRecentIdea {
  id: string;
  name: string;
  industry: string;
  stage: string;
  is_demo: boolean;
  created_at: string;
  overall_score: number | null;
}

export interface DashboardRecommendation {
  startup_id: string;
  startup_name: string;
  source: "gemini" | "mock";
  is_mock: boolean;
  kind: "recommendation" | "next_step";
  text: string;
}

export interface EntrepreneurDashboard {
  role: "entrepreneur";
  available: true;
  metrics: {
    total_ideas: number;
    validated_ideas: number;
    investor_connections: number | null;
    mentorship_sessions: number | null;
  };
  recent_ideas: DashboardRecentIdea[];
  ai_recommendations: DashboardRecommendation[];
  /** Phase 4: roadmap progress per startup (design 5.1). */
  progress: RoadmapProgress[];
  upcoming_sessions: UpcomingSession[] | null;
  stale_count: number;
}

export interface UpcomingSession {
  id: string;
  mentorship_id: string;
  scheduled_at: string;
  duration_minutes: number;
  topic: string;
  startup_name: string | null;
  counterpart: Counterpart;
}

export interface InvestorDashboard {
  role: "investor";
  available: true;
  has_profile: boolean;
  has_preferences: boolean;
  startup_opportunities: number;
  saved_count: number;
  pending_requests: number;
  recent_connections: {
    id: string;
    startup_id: string;
    startup_name: string;
    industry: string;
    counterpart: Counterpart;
    accepted_at: string | null;
    startup_available: boolean;
  }[];
  top_matches: { startup_id: string; name: string; industry: string; stage: string; location: string; match_pct: number; is_demo: boolean }[];
  match_label: string;
}

export interface MentorDashboard {
  role: "mentor";
  available: true;
  has_profile: boolean;
  pending_requests: number;
  active_mentees: number;
  upcoming_sessions: UpcomingSession[];
  sessions_completed: number;
  roadmap_progress: RoadmapProgress[];
}

// ---- Phase 4: roadmap (design 8.7, 8.8) ----
export interface RoadmapProgress {
  startup_id: string;
  name: string;
  milestones_done: number;
  milestones_total: number;
}

export type RoadmapStage =
  | "idea_validation"
  | "customer_research"
  | "market_research"
  | "mvp_development"
  | "product_testing"
  | "marketing_launch"
  | "customer_acquisition"
  | "investor_preparation";

export type MilestoneStatus = "todo" | "in_progress" | "done";

export interface MilestoneTask {
  id: string;
  text: string;
  done: boolean;
}

export interface Milestone {
  id: string;
  stage: RoadmapStage;
  position: number;
  title: string;
  description: string | null;
  due_date: string | null;
  status: MilestoneStatus;
  tasks: MilestoneTask[];
  tasks_done: number;
  tasks_total: number;
  is_mock: boolean;
  completed_at: string | null;
  updated_at: string;
}

export interface Roadmap {
  startup_id: string;
  generated: boolean;
  is_mock: boolean;
  milestones: Milestone[];
  done_count: number;
  total: number;
  regeneration_preview: { replace: RoadmapStage[]; keep: RoadmapStage[] };
  role?: "owner" | "mentor";
  replaced?: RoadmapStage[];
  kept?: RoadmapStage[];
}

export type Dashboard = EntrepreneurDashboard | InvestorDashboard | MentorDashboard;

// ---- Phase 3: network ----
export interface Counterpart {
  id: string;
  full_name: string | null;
  role: Role;
}

export interface InvestorProfileData {
  exists: boolean;
  firm_name: string | null;
  bio: string | null;
  industries: string[];
  stages: string[];
  locations: string[];
  business_models: string[];
  ticket_min_inr: number | null;
  ticket_max_inr: number | null;
  risk_preference: "low" | "medium" | "high" | null;
}

export interface MentorProfileData {
  exists: boolean;
  headline: string;
  bio: string | null;
  specializations: string[];
  industries: string[];
  stages: string[];
  years_experience: number;
  availability: "open" | "limited" | "closed";
}

export interface InvestorCardData extends Omit<InvestorProfileData, "exists"> {
  id: string;
  full_name: string;
  match_pct: number | null;
  match_reasons: string[] | null;
}

export interface MentorCardData extends Omit<MentorProfileData, "exists"> {
  id: string;
  full_name: string;
  match_pct: number | null;
  match_label: string | null;
}

export interface StartupSummary {
  id: string;
  name: string;
  industry: string;
  stage: string;
  location: string;
  business_model: string;
  funding_needed_inr: number | null;
  budget_inr: number;
  is_demo: boolean;
}

export interface DiscoverItem extends StartupSummary {
  description: string;
  match_pct: number | null;
  match_reasons: string[] | null;
  is_saved: boolean;
  saved_at?: string;
}

export type RequestStatus = "pending" | "accepted" | "declined" | "withdrawn" | "ended";

export interface ConnectionItem {
  id: string;
  startup_id: string;
  initiated_by: "entrepreneur" | "investor";
  message: string;
  status: RequestStatus;
  last_activity_at: string;
  responded_at: string | null;
  counterpart: Counterpart;
  startup_name: string | null;
  investor_firm?: string | null;
  startup: StartupSummary | null;
  available?: boolean;
}

export interface MentorshipItem {
  id: string;
  startup_name: string;
  industry?: string;
  stage?: string;
  goal: string;
  status: RequestStatus;
  startup_id?: string | null;
  counterpart?: Counterpart;
  last_activity_at?: string;
  responded_at?: string | null;
  mentor_headline?: string | null;
}

export interface SessionItem {
  id: string;
  mentorship_id: string;
  scheduled_at: string;
  duration_minutes: number;
  topic: string;
  notes: string | null;
  status: "scheduled" | "completed" | "cancelled";
  startup_name: string | null;
  mentorship_status: RequestStatus;
  counterpart: Counterpart;
  viewer_role: "mentor" | "entrepreneur";
}

export interface FeedbackItem {
  id: string;
  startup_id: string;
  kind: "feedback" | "guidance";
  section: string | null;
  title: string;
  body: string;
  posted_at: string;
  mentor: Counterpart;
}

export interface SharedSection {
  kind: string;
  content: Record<string, unknown>;
  source: "gemini" | "mock";
  is_mock: boolean;
  generated_at: string;
  is_stale: boolean;
}

export interface SharedStartupData {
  id: string;
  name: string;
  idea: string;
  industry: string;
  target_audience: string;
  location: string;
  business_model: string;
  stage: string;
  problem: string;
  solution: string;
  unique_value_proposition: string;
  revenue_model: string;
  budget_inr: number;
  funding_needed_inr: number | null;
  team_size: number;
  launch_timeline: string;
  is_demo: boolean;
  shared_sections: string[];
  evidence_notes: string | null;
  owner_name: string | null;
  sections: Record<string, SharedSection>;
}

export interface ThreadItem {
  counterpart: Counterpart;
  last_message: { snippet: string; sent_at: string; mine: boolean } | null;
  unread_count: number;
  state: "open" | "read_only";
  can_send: boolean;
}

export interface MessageItem {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  sent_at: string;
  read_at: string | null;
  mine: boolean;
}

export interface ThreadDetail {
  counterpart: Counterpart;
  state: "open" | "read_only";
  can_send: boolean;
  items: MessageItem[];
}

export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface Draft {
  step: number;
  data: Record<string, string | number | null>;
  updated_at: string;
}

export interface EntrepreneurProfile {
  headline: string | null;
  bio: string | null;
  location: string | null;
  background: string | null;
  exists: boolean;
}
