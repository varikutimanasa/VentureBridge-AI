"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AiDisclaimer, DemoBadge, MockBanner, ScoreRing } from "@/components/ai";
import { CompareTable } from "@/components/app/compare-table";
import { MarketView } from "@/components/app/market-view";
import { QuadrantSwot } from "@/components/app/quadrant-swot";
import { SECTION_OPTIONS } from "@/lib/network";
import { BUSINESS_MODELS, INDUSTRIES, STAGES, TIMELINES, labelOf } from "@/lib/schemas/startup";
import { PLAN_KEYS, type CompetitorsContent, type MarketContent, type SharedSection, type SharedStartupData, type SwotContent } from "@/lib/types";
import { formatDate, formatInr, humanize } from "@/lib/utils";

const STRATEGIES = [
  "target_audience_strategy", "brand_positioning", "customer_acquisition", "digital_marketing", "social_media", "content_marketing", "growth_strategy",
] as const;

type Dict = Record<string, unknown>;
const list = (v: unknown): string[] => (Array.isArray(v) ? (v as string[]) : []);

function Bullets({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h4 className="text-sm font-bold text-ink">{title}</h4>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{items.map((t, i) => <li key={i}>{t}</li>)}</ul>
    </div>
  );
}

function SectionBody({ kind, content }: { kind: string; content: Dict }) {
  switch (kind) {
    case "validation": {
      const scores = (content.scores ?? {}) as Record<string, { score: number; rationale: string }>;
      return (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-6">
            <ScoreRing value={Number(content.overall ?? 0)} />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-base font-bold">{String(content.recommendation ?? "")}</p>
              <p className="text-sm text-muted-onblue">{String(content.narrative ?? "")}</p>
            </div>
          </div>
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {Object.entries(scores).map(([k, v]) => (
              <li key={k} className="flex justify-between rounded-lg bg-surface px-3 py-1.5">
                <span>{humanize(k)}</span>
                <span className="font-semibold">{v.score}/10</span>
              </li>
            ))}
          </ul>
          <div className="grid gap-4 sm:grid-cols-2">
            <Bullets title="Strengths" items={list(content.strengths)} />
            <Bullets title="Weaknesses" items={list(content.weaknesses)} />
            <Bullets title="Opportunities" items={list(content.opportunities)} />
            <Bullets title="Risks" items={list(content.risks)} />
          </div>
        </div>
      );
    }
    case "swot":
      return <QuadrantSwot content={content as unknown as SwotContent} />;
    case "market":
      return <MarketView content={content as unknown as MarketContent} />;
    case "competitors": {
      const c = content as unknown as CompetitorsContent;
      return (
        <div className="space-y-3">
          <p className="rounded-xl bg-amber-100 p-3 text-sm text-navy">{c.verification_notice}</p>
          <CompareTable rows={c.competitors} />
          <Bullets title="White space" items={c.white_space} />
        </div>
      );
    }
    case "marketing":
      return (
        <div className="grid gap-3 sm:grid-cols-2">
          {STRATEGIES.map((k) => {
            const s = content[k] as { summary: string; actions: string[] } | undefined;
            if (!s) return null;
            return (
              <div key={k} className="rounded-xl border border-line p-3">
                <h4 className="text-sm font-bold">{humanize(k)}</h4>
                <p className="mt-1 text-sm text-muted-onblue">{s.summary}</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{s.actions.map((a, i) => <li key={i}>{a}</li>)}</ul>
              </div>
            );
          })}
        </div>
      );
    case "business_plan":
      return (
        <div className="space-y-3">
          {PLAN_KEYS.map((k) => (
            <div key={k}>
              <h4 className="text-sm font-bold">{humanize(k)}</h4>
              <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{String(content[k] ?? "")}</p>
            </div>
          ))}
        </div>
      );
    case "cost": {
      const items = (content.line_items ?? []) as { category: string; one_time_inr: number; monthly_inr: number }[];
      return (
        <div className="space-y-2 text-sm">
          <ul className="divide-y divide-line rounded-xl border border-line">
            {items.map((i) => (
              <li key={i.category} className="flex justify-between gap-3 px-3 py-2">
                <span>{i.category}</span>
                <span className="text-right text-muted-onblue">{formatInr(i.one_time_inr)} one-time · {formatInr(i.monthly_inr)}/month</span>
              </li>
            ))}
          </ul>
          <p className="font-semibold">First-year total: {formatInr(Number(content.total_year1 ?? 0))}</p>
        </div>
      );
    }
    default:
      return <p className="text-sm text-muted-onblue">This section cannot be displayed.</p>;
  }
}

/** The redacted startup an investor or mentor is allowed to see. Unshared sections are simply absent. */
export function SharedStartupCard({ view, mode }: { view: SharedStartupData; mode: "investor" | "mentor" | "preview" }) {
  const sections = SECTION_OPTIONS.filter(([k]) => view.sections[k]);
  const anyMock = sections.some(([k]) => view.sections[k]?.is_mock);
  const rows: [string, string][] = [
    ["Industry", labelOf(INDUSTRIES, view.industry)],
    ["Stage", labelOf(STAGES, view.stage)],
    ["Business model", labelOf(BUSINESS_MODELS, view.business_model)],
    ["Location", view.location],
    ["Budget", formatInr(view.budget_inr)],
    ["Funding needed", formatInr(view.funding_needed_inr)],
    ["Team size", String(view.team_size)],
    ["Launch timeline", labelOf(TIMELINES, view.launch_timeline)],
  ];
  const text: [string, string][] = [
    ["Description", view.idea],
    ["Target customers", view.target_audience],
    ["Problem", view.problem],
    ["Solution", view.solution],
    ["Unique value proposition", view.unique_value_proposition],
    ["Revenue model", view.revenue_model],
  ];
  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-xl">{view.name}</CardTitle>
            {view.is_demo ? <DemoBadge label="Demo data" /> : null}
          </div>
          <p className="text-sm text-muted-onblue">
            {view.owner_name
              ? `Founder: ${view.owner_name}`
              : mode === "preview"
                ? "Investors do not see the founder's name until you accept a connection."
                : "The founder's name is shown after a connection is accepted."}
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs font-semibold text-muted-onblue">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          <dl className="space-y-3 text-sm">
            {text.map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs font-semibold text-muted-onblue">{k}</dt>
                <dd className="mt-0.5 whitespace-pre-wrap break-words">{v}</dd>
              </div>
            ))}
            {view.evidence_notes ? (
              <div>
                <dt className="text-xs font-semibold text-muted-onblue">Evidence the founder shared</dt>
                <dd className="mt-0.5 whitespace-pre-wrap break-words">{view.evidence_notes}</dd>
              </div>
            ) : null}
          </dl>
        </CardContent>
      </Card>

      {sections.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-surface p-4 text-sm text-muted-onblue">Founder has not shared further sections.</p>
      ) : (
        <>
          {anyMock ? <MockBanner /> : null}
          {sections.map(([key, label]) => {
            const s: SharedSection = view.sections[key]!;
            return (
              <Card key={key}>
                <CardHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-lg">{label}</CardTitle>
                    <Badge variant={s.is_mock ? "warning" : "default"}>{s.is_mock ? "Demo mode" : "AI estimate"}</Badge>
                    {s.is_stale ? <Badge variant="outline">Out of date</Badge> : null}
                    <span className="text-xs text-muted-onblue">Generated {formatDate(s.generated_at)}</span>
                  </div>
                </CardHeader>
                <CardContent><SectionBody kind={key} content={s.content as Dict} /></CardContent>
              </Card>
            );
          })}
        </>
      )}
      <AiDisclaimer />
    </div>
  );
}
