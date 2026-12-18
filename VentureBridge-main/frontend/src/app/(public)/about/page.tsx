import type { Metadata } from "next";
import { PageShell, Prose } from "@/components/marketing/page-shell";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return (
    <PageShell title="About VentureBridge AI" intro="Validate Your Vision. Build Your Future.">
      <Prose title="What it is">
        <p>VentureBridge AI is a startup ecosystem platform that connects entrepreneurs, investors and mentors. Entrepreneurs describe an idea and receive a structured AI validation, market and competitor analysis, a SWOT, a marketing plan and an editable business plan. Investors can discover the startups founders choose to share, and founders can request mentorship and book sessions. An AI startup roadmap turns the plan into eight milestones with task checklists.</p>
      </Prose>
      <Prose title="What is built today">
        <p>Accounts for the three roles, the entrepreneur dashboard, the four-step idea form with autosaved drafts, AI idea validation, SWOT, market analysis, competitor analysis, marketing strategy with a 30-day plan, an editable business plan and a cost estimate (each with a PDF report), notifications and settings. Investor and mentor workspaces cover profiles, startup discovery with compatibility percentages, sharing controls, connection and mentorship requests, sessions, mentor feedback and messages. The startup roadmap has eight stages with milestones, target dates and task checklists that the founder and an accepted mentor can update.</p>
      </Prose>
      <Prose title="How we treat AI output">
        <p>AI output is an estimate. Every AI screen says so, results produced from the built-in template instead of the live model are labelled as demo output, and sample figures on public pages are labelled as demo data.</p>
      </Prose>
    </PageShell>
  );
}
