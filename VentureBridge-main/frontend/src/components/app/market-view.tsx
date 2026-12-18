"use client";

import * as React from "react";
import { HelpCircle, Info, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AiDisclaimer, DataStatusChip } from "@/components/ai";
import { MarketFunnel } from "@/components/charts";
import { cn, formatInr } from "@/lib/utils";
import type { ItemStatus, MarketContent, MarketSizing } from "@/lib/types";

type Filter = "all" | ItemStatus;
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "founder_provided", label: "Founder-provided" },
  { key: "ai_estimate", label: "AI estimate" },
  { key: "missing_information", label: "Missing information" },
];

const LEVEL = { low: 1, medium: 2, high: 3 } as const;

function SizingCard({ label, long, s }: { label: string; long: string; s: MarketSizing }) {
  const missing = s.value_inr === null;
  return (
    <Card className={cn("p-4", missing && "border-dashed bg-surface")}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-muted-onblue">{long}</p>
          <p className="text-xl font-extrabold text-ink">{label}</p>
        </div>
        <DataStatusChip status={missing ? "missing_information" : "ai_estimate"} />
      </div>
      {missing ? (
        <div className="mt-3 flex items-start gap-2 text-sm text-muted-onblue">
          <HelpCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p><strong>Insufficient information.</strong> No figure is shown because the inputs do not support one.</p>
        </div>
      ) : (
        <>
          <p className="mt-2 text-2xl font-extrabold text-brand-dark">{formatInr(s.value_inr)}</p>
          <p className="mt-1 text-sm text-ink">{s.basis}</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted-onblue">
            {s.assumptions.map((a, i) => <li key={i}>Assumption: {a}</li>)}
          </ul>
        </>
      )}
    </Card>
  );
}

function ListCard({ title, items, show }: { title: string; items: string[]; show: boolean }) {
  if (!show) return null;
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          {title} <DataStatusChip status="ai_estimate" />
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="list-disc space-y-1.5 pl-5 text-sm">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
      </CardContent>
    </Card>
  );
}

export function MarketView({ content: c }: { content: MarketContent }) {
  const [filter, setFilter] = React.useState<Filter>("all");
  const match = (s: ItemStatus) => filter === "all" || filter === s;
  const segments = c.customer_segments.filter((x) => match(x.status));
  const trends = c.industry_trends.filter((x) => match(x.status));
  const showDemand = match(c.market_demand.status);
  // Plain text lists are AI estimates by definition.
  const showLists = match("ai_estimate");
  const showMissing = match("missing_information");
  const funnel = ([["TAM", c.tam], ["SAM", c.sam], ["SOM", c.som]] as const)
    .filter(([, s]) => s.value_inr !== null)
    .map(([label, s]) => ({ label, value: s.value_inr as number }));
  const nothing = !segments.length && !trends.length && !showDemand && !showLists && !showMissing;

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-2 rounded-xl border border-line bg-surface p-3 text-sm text-muted-onblue" role="note">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <p>
          <strong>{c.sources_note}</strong> Every item below is an AI estimate unless it is marked as founder-provided or missing.
        </p>
      </div>

      <Card className="p-5">
        <h2 className="text-base font-bold">Target market</h2>
        <p className="mt-1 text-sm text-ink">{c.target_market}</p>
      </Card>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by data status">
        <span className="text-sm font-semibold text-muted-onblue">Show:</span>
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={cn(
              "rounded-full border px-3 py-1 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              filter === f.key ? "border-brand bg-softblue text-brand-dark" : "border-line bg-white text-muted-onblue hover:bg-surface",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>
      {nothing ? <p className="text-sm text-muted-onblue">No items have this status.</p> : null}

      {showDemand ? (
        <Card className="p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-bold">Market demand</h2>
            <DataStatusChip status={c.market_demand.status} />
          </div>
          <div className="mt-3 flex items-center gap-3" role="img" aria-label={`Demand level: ${c.market_demand.level}`}>
            <div className="flex gap-1" aria-hidden>
              {[1, 2, 3].map((n) => (
                <span key={n} className={cn("h-3 w-10 rounded-full", n <= LEVEL[c.market_demand.level] ? "bg-brand" : "bg-slate-200")} />
              ))}
            </div>
            <Badge variant="default" className="capitalize">{c.market_demand.level}</Badge>
          </div>
          <p className="mt-3 text-sm text-ink">{c.market_demand.summary}</p>
        </Card>
      ) : null}

      {segments.length ? (
        <section aria-labelledby="seg-title">
          <h2 id="seg-title" className="mb-3 text-lg font-bold">Customer segments</h2>
          <div className="grid gap-4 md:grid-cols-3">
            {segments.map((s, i) => (
              <Card key={i} className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold">{s.segment}</h3>
                  <DataStatusChip status={s.status} />
                </div>
                <p className="mt-2 text-sm text-ink">{s.description}</p>
              </Card>
            ))}
          </div>
        </section>
      ) : null}

      {trends.length ? (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><TrendingUp className="h-5 w-5 text-brand" aria-hidden /> Industry trends</CardTitle></CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm">
              {trends.map((t, i) => (
                <li key={i} className="flex flex-wrap items-center justify-between gap-2">
                  <span>{t.trend}</span>
                  <DataStatusChip status={t.status} />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}

      {showLists ? (
        <div className="grid gap-4 md:grid-cols-2">
          <ListCard title="Market opportunities" items={c.market_opportunities} show />
          <ListCard title="Entry barriers" items={c.entry_barriers} show />
          <ListCard title="Customer pain points" items={c.customer_pain_points} show />
          <ListCard title="Growth opportunities" items={c.growth_opportunities} show />
        </div>
      ) : null}

      {filter === "all" || filter === "ai_estimate" || filter === "missing_information" ? (
        <section aria-labelledby="size-title" className="space-y-3">
          <h2 id="size-title" className="text-lg font-bold">Market size (TAM / SAM / SOM)</h2>
          <AiDisclaimer />
          {funnel.length ? (
            <Card className="p-4">
              <MarketFunnel data={funnel} />
            </Card>
          ) : null}
          <div className="grid gap-4 md:grid-cols-3">
            {(filter === "all" || (filter === "ai_estimate" ? c.tam.value_inr !== null : c.tam.value_inr === null)) ? <SizingCard label="TAM" long="Total addressable market" s={c.tam} /> : null}
            {(filter === "all" || (filter === "ai_estimate" ? c.sam.value_inr !== null : c.sam.value_inr === null)) ? <SizingCard label="SAM" long="Serviceable available market" s={c.sam} /> : null}
            {(filter === "all" || (filter === "ai_estimate" ? c.som.value_inr !== null : c.som.value_inr === null)) ? <SizingCard label="SOM" long="Serviceable obtainable market" s={c.som} /> : null}
          </div>
        </section>
      ) : null}

      {showMissing && c.missing_information.length ? (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="flex flex-wrap items-center gap-2 text-base">Missing information <DataStatusChip status="missing_information" /></CardTitle></CardHeader>
          <CardContent>
            <p className="mb-2 text-xs text-muted-onblue">Gathering this would make the analysis more reliable.</p>
            <ul className="list-disc space-y-1.5 pl-5 text-sm">{c.missing_information.map((t, i) => <li key={i}>{t}</li>)}</ul>
          </CardContent>
        </Card>
      ) : null}

      <p className="text-xs text-muted-onblue">{c.disclaimer}</p>
    </div>
  );
}
