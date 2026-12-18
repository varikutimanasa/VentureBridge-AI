import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max, `At most ${max} characters.`).optional();

export const investorProfileSchema = z.object({
  firm_name: optionalText(80),
  bio: optionalText(600),
});
export type InvestorProfileValues = z.infer<typeof investorProfileSchema>;

const ticket = z.number({ invalid_type_error: "Enter a number." }).int("Use whole rupees.").max(10_000_000_000, "Maximum is Rs 1,000 crore.").nullable();

export const interestsSchema = z
  .object({
    industries: z.array(z.string()).max(12, "Choose at most 12."),
    stages: z.array(z.string()).max(5),
    business_models: z.array(z.string()).max(7),
    locations: z.array(z.string().min(2, "At least 2 characters.").max(60)).max(10, "At most 10 locations."),
    ticket_min_inr: ticket.refine((v) => v === null || v >= 0, "Minimum cannot be negative."),
    ticket_max_inr: ticket.refine((v) => v === null || v >= 1, "Maximum must be at least Rs 1."),
    risk_preference: z.enum(["low", "medium", "high"]).nullable(),
  })
  .refine((v) => v.ticket_min_inr === null || v.ticket_max_inr === null || v.ticket_max_inr >= v.ticket_min_inr, {
    path: ["ticket_max_inr"],
    message: "Maximum must be at least the minimum.",
  });
export type InterestsValues = z.infer<typeof interestsSchema>;

export const mentorProfileSchema = z.object({
  headline: z.string().trim().min(1, "A headline is required so entrepreneurs can find you.").max(100, "At most 100 characters."),
  bio: optionalText(800),
  specializations: z.array(z.string()).max(8),
  industries: z.array(z.string()).max(12),
  stages: z.array(z.string()).max(5),
  years_experience: z.number({ invalid_type_error: "Enter a number." }).int("Use a whole number.").min(0, "At least 0.").max(60, "At most 60."),
  availability: z.enum(["open", "limited", "closed"]),
});
export type MentorProfileValues = z.infer<typeof mentorProfileSchema>;

export const requestSchema = z.object({
  text: z.string().trim().min(1, "This field is required.").max(500, "At most 500 characters."),
});

export const messageSchema = z.string().trim().min(1).max(2000);

export const feedbackSchema = z.object({
  kind: z.enum(["feedback", "guidance"]),
  section: z.string(),
  title: z.string().trim().min(1, "A title is required.").max(120, "At most 120 characters."),
  body: z.string().trim().min(1, "Write some feedback.").max(2000, "At most 2000 characters."),
});
export type FeedbackValues = z.infer<typeof feedbackSchema>;

export const sessionSchema = z.object({
  when: z.string().min(1, "Choose a date and time."),
  duration_minutes: z
    .number({ invalid_type_error: "Enter a number." })
    .int("Use whole minutes.")
    .min(15, "At least 15 minutes.")
    .max(240, "At most 240 minutes.")
    .refine((n) => n % 5 === 0, "Use a multiple of 5."),
  topic: z.string().trim().min(1, "A topic is required.").max(120, "At most 120 characters."),
});
export type SessionValues = z.infer<typeof sessionSchema>;
