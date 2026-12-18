import { z } from "zod";

export const INDUSTRIES = [
  ["agriculture", "Agriculture"],
  ["fintech", "Fintech"],
  ["healthtech", "Healthtech"],
  ["edtech", "Edtech"],
  ["ecommerce", "E-commerce"],
  ["saas", "SaaS"],
  ["logistics", "Logistics"],
  ["cleantech", "Cleantech"],
  ["food_beverage", "Food and beverage"],
  ["manufacturing", "Manufacturing"],
  ["consumer", "Consumer"],
  ["other", "Other"],
] as const;

export const BUSINESS_MODELS = [
  ["b2b", "B2B"],
  ["b2c", "B2C"],
  ["b2b2c", "B2B2C"],
  ["marketplace", "Marketplace"],
  ["saas", "SaaS"],
  ["d2c", "Direct to consumer"],
  ["other", "Other"],
] as const;

export const STAGES = [
  ["idea", "Idea"],
  ["prototype", "Prototype"],
  ["mvp", "MVP"],
  ["early_revenue", "Early revenue"],
  ["growth", "Growth"],
] as const;

export const TIMELINES = [
  ["within_3_months", "Within 3 months"],
  ["3_to_6_months", "3 to 6 months"],
  ["6_to_12_months", "6 to 12 months"],
  ["over_12_months", "Over 12 months"],
  ["already_launched", "Already launched"],
] as const;

export function labelOf(list: readonly (readonly [string, string])[], value: string | null | undefined): string {
  return list.find(([v]) => v === value)?.[1] ?? value ?? "";
}

const industry = z.enum(INDUSTRIES.map((i) => i[0]) as [string, ...string[]], { errorMap: () => ({ message: "Choose an industry." }) });
const stage = z.enum(STAGES.map((i) => i[0]) as [string, ...string[]], { errorMap: () => ({ message: "Choose a stage." }) });
const model = z.enum(BUSINESS_MODELS.map((i) => i[0]) as [string, ...string[]], { errorMap: () => ({ message: "Choose a business model." }) });
const timeline = z.enum(TIMELINES.map((i) => i[0]) as [string, ...string[]], { errorMap: () => ({ message: "Choose a timeline." }) });

const text = (min: number, max: number, label: string) =>
  z.string().trim().min(min, `${label} needs at least ${min} characters.`).max(max, `${label} can have at most ${max} characters.`);

export const step1Schema = z.object({
  name: text(2, 80, "Startup name"),
  industry,
  idea: text(30, 2000, "Description"),
  location: text(2, 100, "Target location"),
  stage,
});

export const step2Schema = z.object({
  target_audience: text(10, 500, "Target customers"),
  problem: text(20, 1000, "Problem"),
  solution: text(20, 1000, "Solution"),
  unique_value_proposition: text(10, 500, "Value proposition"),
  revenue_model: text(10, 500, "Revenue model"),
  business_model: model,
});

const money = (label: string) =>
  z
    .number({ required_error: `${label} is required.`, invalid_type_error: `${label} is required.` })
    .int("Use whole rupees.")
    .min(10_000, "Minimum is Rs 10,000.")
    .max(1_000_000_000, "Maximum is Rs 100 crore.");

export const step3Schema = z.object({
  budget_inr: money("Budget"),
  funding_needed_inr: money("Funding").nullable().optional(),
  team_size: z
    .number({ required_error: "Team size is required.", invalid_type_error: "Team size is required." })
    .int("Use a whole number.")
    .min(1, "At least 1.")
    .max(10_000, "At most 10,000."),
  available_resources: z.string().trim().max(1000, "At most 1000 characters.").optional(),
  launch_timeline: timeline,
  evidence_notes: z.string().trim().max(1500, "At most 1500 characters.").optional(),
});

export const startupSchema = step1Schema.merge(step2Schema).merge(step3Schema);
export type StartupValues = z.infer<typeof startupSchema>;

export const STEP_FIELDS: Record<1 | 2 | 3, (keyof StartupValues)[]> = {
  1: ["name", "industry", "idea", "location", "stage"],
  2: ["target_audience", "problem", "solution", "unique_value_proposition", "revenue_model", "business_model"],
  3: ["budget_inr", "funding_needed_inr", "team_size", "available_resources", "launch_timeline", "evidence_notes"],
};

export const profileSchema = z.object({
  headline: z.string().trim().max(100, "At most 100 characters.").optional(),
  bio: z.string().trim().max(600, "At most 600 characters.").optional(),
  location: z.string().trim().max(100, "At most 100 characters.").optional(),
  background: z.string().trim().max(500, "At most 500 characters.").optional(),
});
export type ProfileValues = z.infer<typeof profileSchema>;
