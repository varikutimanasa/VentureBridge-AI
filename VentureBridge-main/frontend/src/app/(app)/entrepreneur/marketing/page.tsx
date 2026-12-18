"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageSkeleton } from "@/components/states";
import { ReportPage, ReportPanel } from "@/components/app/report-panel";
import { Timeline30 } from "@/components/app/timeline30";
import { formatInr } from "@/lib/utils";
import type { MarketingContent, StrategyKey } from "@/lib/types";

const STRATEGIES: { key: StrategyKey; title: string }[] = [
  { key: "target_audience_strategy", title: "Target audience strategy" },
  { key: "brand_positioning", title: "Brand positioning" },
  { key: "customer_acquisition", title: "Customer acquisition" },
  { key: "digital_marketing", title: "Digital marketing" },
  { key: "social_media", title: "Social media" },
  { key: "content_marketing", title: "Content marketing" },
  { key: "growth_strategy", title: "Growth strategy" },
];

function StrategyCards({ c }: { c: MarketingContent }) {
  const p = c.pricing_strategy;
  return (
    <section aria-labelledby="strategies-title">
      <h2 id="strategies-title" className="mb-3 text-lg font-bold">Marketing strategy</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {STRATEGIES.map(({ key, title }) => (
          <Card key={key}>
            <CardHeader className="pb-2"><CardTitle className="text-base">{title}</CardTitle></CardHeader>
            <CardContent>
              <p className="text-sm text-ink">{c[key].summary}</p>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted-onblue">{c[key].actions.map((a, i) => <li key={i}>{a}</li>)}</ul>
            </CardContent>
          </Card>
        ))}
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Pricing strategy</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-ink">{p.model}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {p.tiers.map((t, i) => (
                <li key={i} className="flex justify-between gap-2"><span><strong>{t.name}</strong> <span className="text-muted-onblue">{t.notes}</span></span><span className="font-semibold">{formatInr(t.price_inr)}</span></li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-muted-onblue">{p.rationale}</p>
          </CardContent>
        </Card>
      </div>
      <h3 className="mb-2 mt-6 text-base font-bold">Acquisition channels</h3>
      <div className="max-w-full overflow-x-auto rounded-2xl border border-line bg-white" tabIndex={0} role="region" aria-label="Acquisition channels, scrolls sideways">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="bg-softblue text-xs font-bold uppercase tracking-wide text-brand-dark">
            <tr><th scope="col" className="px-3 py-2">Channel</th><th scope="col" className="px-3 py-2">Tactic</th><th scope="col" className="px-3 py-2">Estimated cost per customer</th></tr>
          </thead>
          <tbody className="divide-y divide-line">
            {c.acquisition_channels.map((ch, i) => (
              <tr key={i}><th scope="row" className="px-3 py-2 font-semibold">{ch.channel}</th><td className="px-3 py-2">{ch.tactic}</td><td className="px-3 py-2">{ch.est_cac_inr === null ? "Not estimated" : formatInr(ch.est_cac_inr)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default function Page() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <ReportPage title="Marketing Strategies" description="Eight strategy areas and a four-week plan you can tick off.">
        {(startupId) => (
          <ReportPanel
            kind="marketing"
            startupId={startupId}
            generateLabel="Generate marketing strategy"
            intro="Generate eight strategy cards and a 30-day plan."
            downloadLabel="Download Report"
            pdfName="marketing-report.pdf"
            confirmRegenerate={(r) => (r.completed_task_ids.length > 0 ? "Regenerating creates a new 30-day plan and clears your completed-task marks." : null)}
          >
            {(report) => (
              <div className="space-y-8">
                <StrategyCards c={report.content} />
                <Timeline30 startupId={startupId} report={report} />
              </div>
            )}
          </ReportPanel>
        )}
      </ReportPage>
    </React.Suspense>
  );
}
