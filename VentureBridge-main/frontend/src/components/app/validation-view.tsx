"use client";

import * as React from "react";
import { AlertTriangle, CheckCircle2, Download, Lightbulb, ListChecks, RefreshCw, ShieldAlert, TrendingUp } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AiDisclaimer, ExpandableRationale, GenerateButton, MethodologyPanel, MockBanner, ScoreRing, StaleBanner } from "@/components/ai";
import { ScoreBars, ScoreRadar } from "@/components/charts";
import { formatDate } from "@/lib/utils";
import type { ScoreKey, ValidationReport } from "@/lib/types";

const ORDER: ScoreKey[] = [
  "problem_clarity",
  "solution_feasibility",
  "target_market",
  "competition",
  "differentiation",
  "business_model",
  "scalability",
  "execution_risk",
];

const LABELS: Record<ScoreKey, string> = {
  problem_clarity: "Problem clarity",
  solution_feasibility: "Solution feasibility",
  target_market: "Target market",
  competition: "Competition",
  differentiation: "Differentiation",
  business_model: "Business model",
  scalability: "Scalability",
  execution_risk: "Execution risks",
};

function BulletCard({ title, items, icon: Icon, tone }: { title: string; items: string[]; icon: React.ComponentType<{ className?: string }>; tone: string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tone}`}><Icon className="h-4 w-4" /></span>
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink marker:text-muted">
          {items.map((t, i) => <li key={i}>{t}</li>)}
        </ul>
      </CardContent>
    </Card>
  );
}

export function ValidationView({
  report,
  onRegenerate,
  regenerating,
  regenError,
  onDownload,
  downloading,
}: {
  report: ValidationReport;
  onRegenerate: () => void;
  regenerating: boolean;
  regenError: unknown;
  onDownload: () => void;
  downloading: boolean;
}) {
  const c = report.content;
  const chart = ORDER.map((k) => ({ label: LABELS[k], value: c.scores[k].score }));
  return (
    <div className="space-y-6">
      {report.is_mock ? <MockBanner /> : null}
      {report.is_stale ? (
        <StaleBanner action={<GenerateButton size="sm" variant="outline" onGenerate={onRegenerate} loading={regenerating} error={regenError}>Regenerate</GenerateButton>} />
      ) : null}

      <Card className="p-6">
        <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-[auto_1fr]">
          <div className="mx-auto"><ScoreRing value={report.overall_score} label="Validation score" /></div>
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="default">{report.recommendation}</Badge>
              <Badge variant="outline">Evidence level: {report.evidence_level}</Badge>
              <Badge variant="outline">Generated {formatDate(report.generated_at)}</Badge>
            </div>
            <p className="text-[15px] text-ink">{c.narrative}</p>
            <AiDisclaimer />
            <div className="flex flex-wrap gap-2 pt-1">
              <Button onClick={onDownload} loading={downloading}>
                <Download className="h-4 w-4" /> Download Analysis Report
              </Button>
              <GenerateButton variant="outline" onGenerate={onRegenerate} loading={regenerating} error={regenError}>
                <RefreshCw className="h-4 w-4" /> Regenerate
              </GenerateButton>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Category scores</CardTitle></CardHeader>
          <CardContent><ScoreBars data={chart} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Score profile</CardTitle></CardHeader>
          <CardContent><ScoreRadar data={chart} /></CardContent>
        </Card>
      </div>

      <section aria-labelledby="why-title">
        <h2 id="why-title" className="mb-3 text-lg font-bold">Why each category scored as it did</h2>
        <ExpandableRationale items={ORDER.map((k) => ({ key: k, label: LABELS[k], score: c.scores[k].score, rationale: c.scores[k].rationale, basis: c.scores[k].basis }))} />
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <BulletCard title="Strengths" items={c.strengths} icon={CheckCircle2} tone="bg-green-50 text-success-text" />
        <BulletCard title="Weaknesses" items={c.weaknesses} icon={AlertTriangle} tone="bg-amber-100 text-navy" />
        <BulletCard title="Opportunities" items={c.opportunities} icon={TrendingUp} tone="bg-softblue text-brand-dark" />
        <BulletCard title="Risks" items={c.risks} icon={ShieldAlert} tone="bg-red-50 text-red-700" />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="border-brand/30 bg-softblue/50">
          <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Lightbulb className="h-5 w-5 text-brand" /> Recommended improvements</CardTitle></CardHeader>
          <CardContent><ol className="list-decimal space-y-1.5 pl-5 text-sm">{c.recommended_improvements.map((t, i) => <li key={i}>{t}</li>)}</ol></CardContent>
        </Card>
        <Card className="border-teal/40 bg-softteal/60">
          <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><ListChecks className="h-5 w-5 text-teal-text" /> Next steps</CardTitle></CardHeader>
          <CardContent><ol className="list-decimal space-y-1.5 pl-5 text-sm">{c.next_steps.map((t, i) => <li key={i}>{t}</li>)}</ol></CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">AI assumptions</CardTitle></CardHeader>
          <CardContent>
            <p className="mb-2 text-xs text-muted-onblue">The model assumed these because they were not in your inputs. Verify each one.</p>
            <ul className="list-disc space-y-1.5 pl-5 text-sm">{c.assumptions.map((t, i) => <li key={i}>{t}</li>)}</ul>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-base">Missing information</CardTitle></CardHeader>
          <CardContent>
            <p className="mb-2 text-xs text-muted-onblue">Gathering this evidence would make the analysis more reliable.</p>
            <ul className="list-disc space-y-1.5 pl-5 text-sm">{c.evidence_gaps.map((t, i) => <li key={i}>{t}</li>)}</ul>
          </CardContent>
        </Card>
      </div>

      <MethodologyPanel methodology={report.methodology} />
      <p className="text-xs text-muted-onblue">
        Scores are AI judgments from the information you entered. They do not predict whether a startup will succeed.
      </p>
    </div>
  );
}
