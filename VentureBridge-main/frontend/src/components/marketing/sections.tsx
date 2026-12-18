import Link from "next/link";
import { ArrowRight, BarChart3, Briefcase, Check, Compass, FileText, Handshake, Lightbulb, Rocket, Search, ShieldCheck, Sparkles, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FadeIn, HoverLift, Stagger, StaggerItem } from "@/components/motion";
import { DemoBadge, ScoreRing } from "@/components/ai";
import { DEMO_INVESTOR_VIEW, DEMO_PREVIEW } from "@/lib/demo-data";
import { MentorCards } from "@/components/marketing/mentor-samples";

function SectionHead({ id, title, sub }: { id?: string; title: string; sub?: string }) {
  return (
    <div className="mx-auto mb-10 max-w-3xl text-center">
      <h2 id={id} className="text-section text-ink">
        {title}
      </h2>
      {sub ? <p className="mt-3 text-[17px] text-muted-onblue">{sub}</p> : null}
    </div>
  );
}

const FEATURES = [
  { icon: Lightbulb, title: "AI Idea Validation", text: "Score your idea across eight categories and see exactly where it is strong and where it needs evidence.", href: "/features#ai-idea-validation" },
  { icon: BarChart3, title: "Market Intelligence", text: "Structured market analysis that separates verified data from AI estimates and missing information.", href: "/features#market-intelligence" },
  { icon: Briefcase, title: "Investor Matching", text: "Reach investors whose interests fit your startup, while you control what they can see.", href: "/features#investor-matching" },
  { icon: Handshake, title: "Expert Mentorship", text: "Request guidance from mentors who have built in your industry and stage.", href: "/features#expert-mentorship" },
];

export function FeatureCards() {
  return (
    <section id="features" className="scroll-mt-20 bg-white py-20">
      <div className="container">
        <SectionHead title="Everything You Need to Build a Successful Startup" />
        <Stagger className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text, href }) => (
            <StaggerItem key={title}>
              <HoverLift>
                <Card className="flex h-full flex-col p-6 transition-shadow hover:shadow-lift">
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-softblue text-brand">
                    <Icon className="h-6 w-6" aria-hidden />
                  </span>
                  <h3 className="text-card-title mt-4">{title}</h3>
                  <p className="mt-2 flex-1 text-sm text-muted-onblue">{text}</p>
                  <Link href={href} className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-brand hover:underline">
                    Learn More <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                </Card>
              </HoverLift>
            </StaggerItem>
          ))}
        </Stagger>
      </div>
    </section>
  );
}

const STEPS = [
  "Share Your Startup Idea",
  "Get AI-Powered Analysis",
  "Build Your Business Strategy",
  "Connect With Investors and Mentors",
];

export function HowItWorks() {
  return (
    <section id="how-it-works" className="scroll-mt-20 bg-surface py-20">
      <div className="container">
        <SectionHead title="From Idea to Execution in Four Simple Steps" />
        <ol className="grid gap-6 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <li key={s} className="relative flex gap-4 lg:flex-col">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-brand text-lg font-extrabold text-white shadow-soft">
                {i + 1}
              </span>
              {i < STEPS.length - 1 ? <span className="absolute left-[23px] top-12 h-[calc(100%+1.5rem)] w-px bg-line lg:left-14 lg:top-6 lg:h-px lg:w-[calc(100%-3rem)]" aria-hidden /> : null}
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-teal-text">Step {i + 1}</p>
                <h3 className="text-card-title mt-1">{s}</h3>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function AnalysisShowcase() {
  const d = DEMO_PREVIEW;
  return (
    <section id="ai-analysis" className="scroll-mt-20 bg-white py-20">
      <div className="container">
        <SectionHead title="See What an AI Analysis Looks Like" sub="A sample analysis with illustrative figures, shown so you know what to expect. It is not a real startup." />
        <FadeIn>
          <Card className="grid grid-cols-1 gap-8 p-6 lg:grid-cols-[auto_1fr] lg:p-8">
            <div className="flex flex-col items-center gap-3">
              <DemoBadge />
              <ScoreRing value={d.score} label="Demo score" />
              <p className="max-w-[14rem] text-center text-xs text-muted-onblue">Illustrative only. Real scores come from your own inputs.</p>
            </div>
            <div className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-2">
              <div>
                <h3 className="text-base font-bold">Category scores</h3>
                <ul className="mt-3 space-y-2.5">
                  {d.scores.map((s) => (
                    <li key={s.label}>
                      <div className="flex justify-between text-sm">
                        <span>{s.label}</span>
                        <span className="font-semibold">{s.score}/10</span>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-slate-100">
                        <div className="h-2 rounded-full bg-brand" style={{ width: `${s.score * 10}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="space-y-4">
                <div className="rounded-xl bg-softteal p-4">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-teal-text"><Search className="h-4 w-4" aria-hidden /> Competitor insight</h3>
                  <p className="mt-1 text-sm text-muted-onblue">Competitor research always needs your verification. The platform never invents competitors or their numbers.</p>
                </div>
                <div className="rounded-xl bg-softblue p-4">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-brand-dark"><BarChart3 className="h-4 w-4" aria-hidden /> Market analysis</h3>
                  <p className="mt-1 text-sm text-muted-onblue">Each market claim is marked as founder-provided, AI estimate, or missing information.</p>
                </div>
                <div className="rounded-xl bg-surface p-4">
                  <h3 className="flex items-center gap-2 text-sm font-bold"><Sparkles className="h-4 w-4 text-brand" aria-hidden /> Business recommendation</h3>
                  <p className="mt-1 text-sm text-muted-onblue">{d.recommendation}</p>
                </div>
              </div>
            </div>
          </Card>
        </FadeIn>
      </div>
    </section>
  );
}

const ENTREPRENEUR_POINTS = [
  "Validate ideas",
  "Research markets",
  "Understand competitors",
  "Generate business plans",
  "Build marketing strategies",
  "Discover investors",
  "Find mentors",
];

export function ForEntrepreneurs() {
  return (
    <section id="for-entrepreneurs" className="scroll-mt-20 bg-surface py-20">
      <div className="container grid grid-cols-1 items-center gap-10 lg:grid-cols-2">
        <FadeIn className="min-w-0">
          <h2 className="text-section">Built for Entrepreneurs</h2>
          <p className="mt-3 text-[17px] text-muted-onblue">One workspace to take an idea from a rough note to a tested plan.</p>
          <ul className="mt-6 grid gap-3 sm:grid-cols-2">
            {ENTREPRENEUR_POINTS.map((p) => (
              <li key={p} className="flex items-center gap-2 text-[15px] font-semibold">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-softteal text-teal-text">
                  <Check className="h-3.5 w-3.5" aria-hidden />
                </span>
                {p}
              </li>
            ))}
          </ul>
          <Button asChild size="lg" className="mt-8">
            <Link href="/register?role=entrepreneur">Start as an Entrepreneur</Link>
          </Button>
        </FadeIn>
        <FadeIn delay={0.1}>
          <Card className="p-6">
            <div className="mb-3 flex items-center gap-2">
              <Rocket className="h-5 w-5 text-brand" aria-hidden />
              <h3 className="font-bold">Your idea workflow</h3>
            </div>
            <ol className="space-y-3 text-sm text-muted-onblue">
              <li className="flex gap-2"><Target className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden /> Describe your idea in a guided four-step form with autosave.</li>
              <li className="flex gap-2"><Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden /> Get an AI validation with scores, strengths, risks and next steps.</li>
              <li className="flex gap-2"><FileText className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden /> Download the analysis as a PDF report.</li>
            </ol>
          </Card>
        </FadeIn>
      </div>
    </section>
  );
}

const INVESTOR_POINTS = [
  "Discover promising startups",
  "Filter opportunities",
  "Analyze startup profiles",
  "Evaluate investment risks",
  "Connect with founders",
];

export function ForInvestors() {
  return (
    <section id="for-investors" className="scroll-mt-20 bg-white py-20">
      <div className="container grid grid-cols-1 items-center gap-10 lg:grid-cols-2">
        <FadeIn className="order-2 min-w-0 lg:order-1">
          <Card className="p-6">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 font-bold"><Compass className="h-5 w-5 text-brand" aria-hidden /> Investor dashboard preview</h3>
              <DemoBadge />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="text-xs uppercase text-muted-onblue">
                  <tr>
                    <th className="pb-2 font-semibold">Startup</th>
                    <th className="pb-2 font-semibold">Industry</th>
                    <th className="pb-2 font-semibold">Stage</th>
                    <th className="pb-2 font-semibold">Funding ask</th>
                  </tr>
                </thead>
                <tbody>
                  {DEMO_INVESTOR_VIEW.rows.map((r) => (
                    <tr key={r.name} className="border-t border-line">
                      <td className="py-2.5 font-semibold">{r.name}</td>
                      <td>{r.industry}</td>
                      <td>{r.stage}</td>
                      <td>{r.ask}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-muted-onblue">Sample rows for illustration. Founders choose what investors can see.</p>
          </Card>
        </FadeIn>
        <FadeIn className="order-1 min-w-0 lg:order-2" delay={0.1}>
          <h2 className="text-section">For Investors</h2>
          <p className="mt-3 text-[17px] text-muted-onblue">Find startups that fit your interests. Match scores explain why a startup fits and are never a promise of returns.</p>
          <ul className="mt-6 space-y-3">
            {INVESTOR_POINTS.map((p) => (
              <li key={p} className="flex items-center gap-2 text-[15px] font-semibold">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-softblue text-brand">
                  <Check className="h-3.5 w-3.5" aria-hidden />
                </span>
                {p}
              </li>
            ))}
          </ul>
          <p className="mt-6 flex items-start gap-2 rounded-xl bg-surface p-3 text-sm text-muted-onblue">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-text" aria-hidden />
            Confidential startup details stay private until the founder shares them. Investors only see the sections a founder switches on.
          </p>
        </FadeIn>
      </div>
    </section>
  );
}

export function Mentorship() {
  return (
    <section id="mentorship" className="scroll-mt-20 bg-surface py-20">
      <div className="container">
        <SectionHead title="Learn From Founders Who Have Done It" sub="Mentors share expertise and review startup summaries you choose to share. These sample profiles are examples, not real people." />
        <MentorCards />
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="bg-gradient-to-b from-softblue to-white py-20">
      <div className="container text-center">
        <FadeIn>
          <h2 className="text-section mx-auto max-w-3xl">Your Next Big Idea Deserves a Better Beginning.</h2>
          <p className="mx-auto mt-4 max-w-xl text-[17px] text-muted-onblue">
            Start building your entrepreneurial journey with AI-powered insights and meaningful connections.
          </p>
          <Button asChild size="lg" className="mt-8">
            <Link href="/register">Start Your Journey</Link>
          </Button>
        </FadeIn>
      </div>
    </section>
  );
}
