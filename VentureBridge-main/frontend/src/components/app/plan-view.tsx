"use client";

import * as React from "react";
import { Info, RotateCcw } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AiDisclaimer } from "@/components/ai";
import { ProjectionChart } from "@/components/charts";
import { PlanEditor } from "@/components/app/plan-editor";
import { api, errorMessage } from "@/lib/api";
import { reportKey } from "@/lib/queries";
import { formatInr, humanize } from "@/lib/utils";
import { PLAN_KEYS, type BusinessPlanReport, type CostReport } from "@/lib/types";

export function planEditCount(r: BusinessPlanReport): number {
  return Object.keys(r.edited_sections ?? {}).length;
}

export function PlanView({ startupId, report }: { startupId: string; report: BusinessPlanReport }) {
  const qc = useQueryClient();
  const key = reportKey("business_plan", startupId);
  const [confirmDiscard, setConfirmDiscard] = React.useState(false);
  const edits = planEditCount(report);

  const save = useMutation({
    mutationFn: ({ section, text }: { section: string; text: string }) =>
      api.patch<BusinessPlanReport>(`/startups/${startupId}/business-plan`, { sections: { [section]: text } }),
    onSuccess: (data) => {
      qc.setQueryData(key, data);
      toast.success("Section saved");
    },
    onError: (e) => toast.error(errorMessage(e, "Could not save this section.")),
  });
  const discard = useMutation({
    mutationFn: () => api.del<BusinessPlanReport>(`/startups/${startupId}/business-plan/edits`),
    onSuccess: (data) => {
      qc.setQueryData(key, data);
      setConfirmDiscard(false);
      toast.success("Edits discarded. The AI text is back.");
    },
    onError: (e) => toast.error(errorMessage(e, "Could not discard the edits.")),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface p-3 text-sm">
        <p className="flex items-center gap-2 text-muted-onblue">
          <Info className="h-4 w-4 shrink-0" aria-hidden />
          {edits > 0
            ? `You edited ${edits} of ${PLAN_KEYS.length} sections. The PDF uses your edited text.`
            : "Edit any section. Your edits are saved separately from the AI text, and the PDF uses them."}
        </p>
        {edits > 0 ? (
          <Button size="sm" variant="outline" onClick={() => setConfirmDiscard(true)}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Discard edits
          </Button>
        ) : null}
      </div>

      <div className="space-y-4">
        {PLAN_KEYS.map((k) => (
          <PlanEditor
            key={k}
            id={`plan-${k}`}
            label={humanize(k)}
            text={report.edited_sections?.[k] ?? report.content[k]}
            edited={report.edited_sections?.[k] !== undefined}
            saving={save.isPending && save.variables?.section === k}
            onSave={(text) => save.mutateAsync({ section: k, text }).then(() => undefined)}
          />
        ))}
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            Financial projection <Badge variant="default">AI estimate</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <AiDisclaimer />
          <ProjectionChart data={report.content.financial_projection} />
        </CardContent>
      </Card>

      <Dialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard all edits?</DialogTitle>
            <DialogDescription>Your edited text is removed and the original AI text returns in all {edits} edited sections.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDiscard(false)}>Keep my edits</Button>
            <Button variant="destructive" loading={discard.isPending} onClick={() => discard.mutate()}>Discard edits</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function CostView({ report }: { report: CostReport }) {
  const c = report.content;
  const over = c.budget_gap_inr > 0;
  return (
    <div className="space-y-6">
      <div role="note" className="flex items-start gap-2 rounded-xl border border-line bg-surface p-3 text-sm text-muted-onblue">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <p>Regenerate the plan to reflect this estimate. The cost tab never rewrites your plan text or edits.</p>
      </div>
      <div className="max-w-full overflow-x-auto rounded-2xl border border-line bg-white" tabIndex={0} role="region" aria-label="Cost line items, scrolls sideways">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="bg-softblue text-xs font-bold uppercase tracking-wide text-brand-dark">
            <tr>
              <th scope="col" className="px-3 py-2">Category</th>
              <th scope="col" className="px-3 py-2 text-right">One-time</th>
              <th scope="col" className="px-3 py-2 text-right">Monthly</th>
              <th scope="col" className="px-3 py-2">Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {c.line_items.map((i, n) => (
              <tr key={n}>
                <th scope="row" className="px-3 py-2 font-semibold">{i.category}</th>
                <td className="px-3 py-2 text-right">{formatInr(i.one_time_inr)}</td>
                <td className="px-3 py-2 text-right">{formatInr(i.monthly_inr)}</td>
                <td className="px-3 py-2 text-muted-onblue">{i.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Total one-time", formatInr(c.total_one_time)],
          ["Monthly run rate", formatInr(c.monthly_run_rate)],
          ["First-year total", formatInr(c.total_year1)],
          ["Stated budget", formatInr(c.budget_inr)],
        ].map(([k, v]) => (
          <Card key={k} className="p-4">
            <p className="text-xs font-semibold text-muted-onblue">{k}</p>
            <p className="text-xl font-extrabold text-ink">{v}</p>
          </Card>
        ))}
      </div>
      <Card className={over ? "border-amber-300 bg-amber-100 p-4" : "border-green-200 bg-green-50 p-4"}>
        <p className="font-bold text-navy">
          {over ? `Shortfall against your budget: ${formatInr(c.budget_gap_inr)}` : `Headroom against your budget: ${formatInr(-c.budget_gap_inr)}`}
        </p>
        <p className="mt-1 text-sm text-slate-700">
          First-year total = one-time costs + twelve months of monthly costs. Estimated runway at the stated budget: about {c.runway_months} months.
        </p>
      </Card>
    </div>
  );
}
