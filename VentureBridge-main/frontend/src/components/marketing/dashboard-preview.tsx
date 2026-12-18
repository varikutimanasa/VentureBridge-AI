"use client";

import { Lightbulb, TrendingUp } from "lucide-react";
import { DemoBadge, ScoreRing } from "@/components/ai";
import { MiniGrowth } from "@/components/charts";
import { DEMO_PREVIEW } from "@/lib/demo-data";
import { cn } from "@/lib/utils";

function Metric({ label, value, tone }: { label: string; value: string; tone: "blue" | "teal" | "slate" }) {
  const tones = {
    blue: "bg-softblue text-brand-dark",
    teal: "bg-softteal text-teal-text",
    slate: "bg-surface text-ink",
  } as const;
  return (
    <div className={cn("rounded-xl p-3", tones[tone])}>
      <p className="text-xs font-semibold text-muted-onblue">{label}</p>
      <p className="mt-0.5 text-base font-extrabold">{value}</p>
    </div>
  );
}

/** Hero preview. Every figure comes from lib/demo-data and is labelled as demo data. */
export function DashboardPreview() {
  const d = DEMO_PREVIEW;
  return (
    <div className="relative mx-auto w-full max-w-xl" aria-label="Dashboard preview with demo data">
      <div className="rounded-3xl border border-line bg-white p-5 shadow-lift">
        <div className="mb-4 flex items-center justify-between gap-2">
          <p className="text-sm font-bold">Startup Validation Score</p>
          <DemoBadge />
        </div>
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <ScoreRing value={d.score} size={150} label="Demo score" />
          <div className="grid w-full flex-1 grid-cols-1 gap-2 sm:grid-cols-1">
            <Metric label="Market Opportunity" value={d.marketOpportunity} tone="blue" />
            <Metric label="Business Feasibility" value={d.feasibility} tone="teal" />
            <Metric label="Investor Readiness" value={`${d.investorReadiness}%`} tone="slate" />
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-line p-3">
            <p className="flex items-center gap-1.5 text-xs font-bold text-teal-text">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden /> Growth trend
            </p>
            <MiniGrowth data={d.growth} />
          </div>
          <div className="rounded-xl border border-line p-3">
            <p className="text-xs font-bold text-ink">SWOT preview</p>
            <ul className="mt-1.5 space-y-1 text-xs text-muted-onblue">
              <li><span className="font-bold text-success-text">S</span> {d.swot.strengths}</li>
              <li><span className="font-bold text-amber-700">W</span> {d.swot.weaknesses}</li>
              <li><span className="font-bold text-brand-dark">O</span> {d.swot.opportunities}</li>
              <li><span className="font-bold text-red-700">T</span> {d.swot.threats}</li>
            </ul>
          </div>
        </div>
        <div className="mt-3 flex items-start gap-2 rounded-xl bg-softblue p-3 text-sm">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
          <p className="text-muted-onblue">
            <span className="font-bold text-ink">AI recommendation (demo): </span>
            {d.recommendation}
          </p>
        </div>
      </div>
      <div className="absolute -left-3 top-10 hidden rounded-xl border border-line bg-white px-3 py-2 shadow-lift md:block">
        <p className="text-[11px] font-semibold text-muted-onblue">Market fit</p>
        <p className="text-sm font-extrabold text-teal-text">+12 pts</p>
        <DemoBadge className="mt-1" />
      </div>
      <div className="absolute -right-3 bottom-16 hidden rounded-xl border border-line bg-white px-3 py-2 shadow-lift md:block">
        <p className="text-[11px] font-semibold text-muted-onblue">Next step</p>
        <p className="text-sm font-extrabold">Customer interviews</p>
        <DemoBadge className="mt-1" />
      </div>
    </div>
  );
}
