"use client";

import * as React from "react";
import Link from "next/link";
import { BarChart3, Download, FileText, Map, Megaphone, Search, Sparkles, Target, Wallet } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AiDisclaimer } from "@/components/ai";
import { api, errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import type { ReportKind, StartupDetail } from "@/lib/types";

const KINDS: { kind: ReportKind; label: string; href: string; icon: React.ComponentType<{ className?: string }>; pdf: string }[] = [
  { kind: "validation", label: "AI Idea Validation", href: "/entrepreneur/validation", icon: Sparkles, pdf: "validation-report.pdf" },
  { kind: "swot", label: "SWOT Analysis", href: "/entrepreneur/swot", icon: Target, pdf: "swot-report.pdf" },
  { kind: "market", label: "Market Analysis", href: "/entrepreneur/market", icon: BarChart3, pdf: "market-report.pdf" },
  { kind: "competitors", label: "Competitor Analysis", href: "/entrepreneur/competitors", icon: Search, pdf: "competitors-report.pdf" },
  { kind: "marketing", label: "Marketing Strategy", href: "/entrepreneur/marketing", icon: Megaphone, pdf: "marketing-report.pdf" },
  { kind: "business_plan", label: "Business Plan", href: "/entrepreneur/business-plan", icon: FileText, pdf: "business-plan.pdf" },
  { kind: "cost", label: "Cost Estimate", href: "/entrepreneur/business-plan?tab=cost", icon: Wallet, pdf: "cost-estimate.pdf" },
];

/** The seven report kinds for one startup with their generated, stale and demo-mode status. */
export function ReportsHub({ startup }: { startup: StartupDetail }) {
  const [busy, setBusy] = React.useState<string | null>(null);
  async function download(kind: ReportKind, name: string) {
    setBusy(kind);
    try {
      await api.download(`/startups/${startup.id}/reports/${kind}.pdf`, name);
    } catch (e) {
      toast.error(errorMessage(e, "Download failed."));
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="space-y-4">
      <AiDisclaimer />
      <ul className="grid gap-3 md:grid-cols-2">
        {KINDS.map(({ kind, label, href, icon: Icon, pdf }) => {
          const r = startup.reports[kind];
          return (
            <li key={kind}>
              <Card className="flex h-full flex-col gap-3 p-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-softblue text-brand"><Icon className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold">{label}</h3>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {r ? (
                        <>
                          <Badge variant={r.is_stale ? "warning" : "success"}>{r.is_stale ? "Stale: inputs changed" : "Generated"}</Badge>
                          {r.is_mock ? <Badge variant="warning">Demo mode (mock)</Badge> : null}
                          <Badge variant="outline">{formatDate(r.generated_at)}</Badge>
                        </>
                      ) : (
                        <Badge variant="outline">Not generated</Badge>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-auto flex flex-wrap gap-2">
                  <Button asChild size="sm" variant={r ? "secondary" : "default"}>
                    <Link href={`${href}${href.includes("?") ? "&" : "?"}startup=${startup.id}`}>{r ? "Open" : "Generate"}</Link>
                  </Button>
                  {r ? (
                    <Button size="sm" variant="outline" loading={busy === kind} onClick={() => void download(kind, pdf)}>
                      <Download className="h-3.5 w-3.5" aria-hidden /> PDF
                    </Button>
                  ) : null}
                </div>
              </Card>
            </li>
          );
        })}
        <li>
          <Card className="flex h-full flex-col gap-3 p-4">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-softblue text-brand"><Map className="h-4 w-4" /></span>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold">Startup Roadmap</h3>
                <p className="mt-1 text-xs text-muted-onblue">Eight milestones with target dates and task checklists. Tracked in the app, no PDF.</p>
              </div>
            </div>
            <div className="mt-auto">
              <Button asChild size="sm" variant="secondary">
                <Link href={`/entrepreneur/roadmap?startup=${startup.id}`}>Open roadmap</Link>
              </Button>
            </div>
          </Card>
        </li>
      </ul>
    </div>
  );
}
