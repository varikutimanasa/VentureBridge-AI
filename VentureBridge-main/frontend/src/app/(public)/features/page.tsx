import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, Briefcase, Handshake, Lightbulb, Map } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { PageShell } from "@/components/marketing/page-shell";

export const metadata: Metadata = { title: "Features" };

const FEATURES = [
  {
    id: "ai-idea-validation",
    icon: Lightbulb,
    title: "AI Idea Validation",
    text: "Submit your idea through a four-step form and receive scores for problem clarity, solution feasibility, target market, competition, differentiation, business model, scalability and execution risks. You also get strengths, weaknesses, opportunities, risks, recommended improvements and next steps, plus a downloadable PDF report.",
    status: "Available now",
  },
  {
    id: "market-intelligence",
    icon: BarChart3,
    title: "Market Intelligence",
    text: "Structured market analysis that labels every item as founder-provided, an AI estimate, or missing information. Market size figures appear only when supporting assumptions exist. Also includes SWOT, competitor types, a marketing plan and an editable business plan.",
    status: "Available now",
  },
  {
    id: "investor-matching",
    icon: Briefcase,
    title: "Investor Matching",
    text: "Investors filter startups by industry, location, funding range, stage and business model. You decide what each investor can see. Match percentages compare your stated preferences with a startup's overview and are not a promise of funding.",
    status: "Available now",
  },
  {
    id: "expert-mentorship",
    icon: Handshake,
    title: "Expert Mentorship",
    text: "Send mentorship requests, schedule sessions and receive feedback. Mentors see only the startups that have an accepted mentorship with them.",
    status: "Available now",
  },
  {
    id: "startup-roadmap",
    icon: Map,
    title: "AI Startup Roadmap",
    text: "A personalised execution roadmap in eight stages, from idea validation to investor preparation. Each milestone has a target date, a task checklist and a status you update. Regenerating never overwrites a milestone you or your mentor have worked on. An accepted mentor can update the roadmap with you.",
    status: "Available now",
  },
];

const FAQ = [
  { q: "What do the AI scores mean?", a: "Each score is an AI judgment of how well one aspect of your idea is described and reasoned, using only what you entered. It is an estimate, not verified market data." },
  { q: "Do the scores predict whether my startup will succeed?", a: "No. A score shows how complete and coherent the idea looks on paper. Many other factors decide whether a startup succeeds, and the platform does not claim to predict them." },
  { q: "What is Demo mode?", a: "If the server has no live AI model configured, the platform uses a built-in template instead. Every result made that way, including the sample demo data, carries a visible Demo output banner and is an illustration only. Regenerating it while the live model is available replaces it with a real AI analysis." },
  { q: "Who can see my startup?", a: "Only you, unless you choose otherwise. A startup is private by default. If you make it discoverable, investors see an overview and only the sections you switch on, and never your email. Your name stays hidden from them until you accept a connection. A mentor sees it only after accepting your mentorship request." },
  { q: "How does password reset work in development?", a: "No email is sent. In development the reset link is written to the backend log, and the reset page says so. On a server where this is not configured, the page tells you that password reset is unavailable." },
  { q: "Is competitor data real?", a: "No. The competitor analysis describes types of competitors, not researched companies, and it carries no competitor figures. Any competitor research needs your own verification." },
];

export default function FeaturesPage() {
  return (
    <PageShell title="Features" intro="What VentureBridge AI does today, including an AI startup roadmap with milestones and task checklists.">
      <div className="space-y-6">
        {FEATURES.map(({ id, icon: Icon, title, text, status }) => (
          <section key={id} id={id} className="scroll-mt-24 rounded-2xl border border-line bg-white p-6 shadow-soft">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-softblue text-brand"><Icon className="h-5 w-5" aria-hidden /></span>
              <div>
                <h2 className="text-card-title">{title}</h2>
                <p className="text-xs font-semibold text-teal-text">{status}</p>
              </div>
            </div>
            <p className="mt-3 text-[15px] text-muted-onblue">{text}</p>
          </section>
        ))}
      </div>
      <section id="faq" className="scroll-mt-24">
        <h2 className="text-section mb-4">Frequently asked questions</h2>
        <Accordion type="single" collapsible className="rounded-2xl border border-line bg-white px-5">
          {FAQ.map((f, i) => (
            <AccordionItem key={f.q} value={`q${i}`}>
              <AccordionTrigger>{f.q}</AccordionTrigger>
              <AccordionContent>{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>
      <div className="flex gap-3">
        <Button asChild><Link href="/register">Get Started</Link></Button>
        <Button asChild variant="outline"><Link href="/methodology">Scoring methodology</Link></Button>
      </div>
    </PageShell>
  );
}
