import type { Metadata } from "next";
import { PageShell, Prose } from "@/components/marketing/page-shell";

export const metadata: Metadata = { title: "Scoring methodology" };

const WEIGHTS: [string, number][] = [
  ["Problem clarity", 15],
  ["Solution feasibility", 15],
  ["Target market", 15],
  ["Business model", 15],
  ["Competition", 10],
  ["Differentiation", 10],
  ["Scalability", 10],
  ["Execution risks", 10],
];

export default function MethodologyPage() {
  return (
    <PageShell title="Scoring methodology" intro="How the Overall Validation Score is calculated, and what it does not mean.">
      <Prose title="Eight categories">
        <p>An AI model rates each category from 0 to 10 using only the information you entered. Each rating comes with a short rationale and a label: founder-provided when it rests on your facts, AI assumption when the model filled a gap.</p>
        <ul className="mt-2 grid gap-1 sm:grid-cols-2">
          {WEIGHTS.map(([k, w]) => (
            <li key={k} className="flex justify-between rounded-lg bg-surface px-3 py-1.5 text-ink"><span>{k}</span><span className="font-semibold">{w}%</span></li>
          ))}
        </ul>
        <p>For Competition, 10 means a very favourable competitive position. For Execution risks, 10 means low risk.</p>
      </Prose>
      <Prose title="The formula">
        <p>Each score is rounded to one decimal. The overall score is the sum of weight times score, divided by 10, rounded half-up to a whole number from 0 to 100. The server computes it, not the model.</p>
      </Prose>
      <Prose title="Recommendation bands">
        <p>75 or more: strong potential. 60 to 74: promising. 45 to 59: needs validation. Below 45: high risk. The evidence level is low unless you add substantial evidence notes, and it is never rated high.</p>
      </Prose>
      <Prose title="What the score is not">
        <p>It is not verified market data and it does not predict whether a startup will succeed. Treat it as a structured prompt for what to research next.</p>
      </Prose>
    </PageShell>
  );
}
