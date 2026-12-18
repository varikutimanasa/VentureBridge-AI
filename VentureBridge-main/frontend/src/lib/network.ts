import type { RequestStatus } from "@/lib/types";

export const MATCH_LABEL_INVESTOR = "Compatibility with your stated preferences. This is not a prediction of investment success.";
export const MATCH_LABEL_MENTOR = "Fit with your startup's industry, stage and weakest area. This is not a prediction of mentoring success.";

export const SECTION_OPTIONS = [
  ["validation", "AI idea validation", "Score, strengths, weaknesses and your evidence notes"],
  ["swot", "SWOT analysis", "Strengths, weaknesses, opportunities and threats"],
  ["market", "Market analysis", "Target market, demand and AI-estimated sizing"],
  ["competitors", "Competitor analysis", "Competitor types and white space (no real company claims)"],
  ["marketing", "Marketing strategy", "Strategy cards and the 30-day plan"],
  ["business_plan", "Business plan", "The 13 sections, using your edited text if you made edits"],
  ["cost", "Cost estimate", "One-time and monthly cost estimate"],
] as const;

export const OVERVIEW_FIELDS = [
  "Name",
  "Description",
  "Industry",
  "Target customers",
  "Location",
  "Business model",
  "Stage",
  "Budget",
  "Funding needed",
  "Problem",
  "Solution",
  "Unique value proposition",
  "Revenue model",
  "Team size",
  "Launch timeline",
] as const;

export const FUNCTIONS = [
  ["marketing", "Marketing"],
  ["sales", "Sales"],
  ["operations", "Operations"],
  ["technology", "Technology"],
  ["product", "Product"],
  ["finance", "Finance"],
  ["fundraising", "Fundraising"],
  ["legal", "Legal"],
] as const;

export const RISKS = [
  ["low", "Low"],
  ["medium", "Medium"],
  ["high", "High"],
] as const;

export const AVAILABILITY = [
  ["open", "Open to new mentees"],
  ["limited", "Limited availability"],
  ["closed", "Not accepting new mentees"],
] as const;

export const STATUS_LABEL: Record<RequestStatus, string> = {
  pending: "Pending",
  accepted: "Accepted",
  declined: "Declined",
  withdrawn: "Withdrawn",
  ended: "Ended",
};

export const STATUS_VARIANT: Record<RequestStatus, "default" | "teal" | "success" | "warning" | "danger" | "outline"> = {
  pending: "warning",
  accepted: "success",
  declined: "danger",
  withdrawn: "outline",
  ended: "outline",
};

/** Local time with the time zone abbreviation, for every session time shown to the viewer. */
export function formatSessionTime(iso: string): string {
  // Explicit fields only: Intl rejects dateStyle/timeStyle combined with timeZoneName.
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

/** Value for an <input type="datetime-local"> in the browser's zone, `minutesAhead` from now. */
export function localInputValue(minutesAhead = 60): string {
  const d = new Date(Date.now() + minutesAhead * 60_000);
  d.setSeconds(0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function localZoneName(): string {
  try {
    return new Intl.DateTimeFormat("en-IN", { timeZoneName: "short" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value ?? "local time";
  } catch {
    return "local time";
  }
}

export const net = {
  investorProfile: ["investor-profile"] as const,
  mentorProfile: ["mentor-profile"] as const,
  discover: (qs: string) => ["discover", qs] as const,
  discoverOne: (id: string) => ["discover-one", id] as const,
  saved: ["saved"] as const,
  connections: ["connections"] as const,
  mentorships: ["mentorships"] as const,
  sessions: ["sessions"] as const,
  threads: ["threads"] as const,
  thread: (id: string) => ["thread", id] as const,
  unread: ["messages-unread"] as const,
};
