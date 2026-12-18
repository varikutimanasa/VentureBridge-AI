"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import { api, errorMessage } from "@/lib/api";
import { reportKey } from "@/lib/queries";
import type { MarketingReport } from "@/lib/types";

/** 30-day plan: four weeks, a checkbox per task, optimistic updates that roll back with a toast on failure. */
export function Timeline30({ startupId, report }: { startupId: string; report: MarketingReport }) {
  const qc = useQueryClient();
  const key = reportKey("marketing", startupId);
  const weeks = report.content.action_plan_30d;
  const done = new Set(report.completed_task_ids);
  const total = weeks.reduce((n, w) => n + w.tasks.length, 0);
  const count = weeks.reduce((n, w) => n + w.tasks.filter((t) => done.has(t.id)).length, 0);
  const pct = total ? Math.round((count / total) * 100) : 0;

  const toggle = useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      api.patch<MarketingReport>(`/startups/${startupId}/marketing/tasks/${id}`, { completed }),
    onMutate: async ({ id, completed }) => {
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<MarketingReport>(key);
      if (previous) {
        const ids = new Set(previous.completed_task_ids);
        if (completed) ids.add(id);
        else ids.delete(id);
        qc.setQueryData<MarketingReport>(key, { ...previous, completed_task_ids: Array.from(ids) });
      }
      return { previous };
    },
    onError: (e, _vars, ctx) => {
      if (ctx?.previous) qc.setQueryData(key, ctx.previous);
      toast.error(errorMessage(e, "Could not save that change. It was undone."));
    },
    onSuccess: (data) => qc.setQueryData(key, data),
  });

  return (
    <section aria-labelledby="plan30-title" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="plan30-title" className="text-lg font-bold">30-day action plan</h2>
          <p className="text-sm text-muted-onblue">Tick tasks as you finish them. Your progress is saved.</p>
        </div>
        <p className="text-sm font-semibold" aria-live="polite">{count} of {total} tasks done ({pct}%)</p>
      </div>
      <Progress value={pct} aria-label="30-day plan progress" />
      <div className="grid gap-4 md:grid-cols-2">
        {weeks.map((w) => (
          <Card key={w.week} className="p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-brand-dark">Week {w.week} · {w.day_range}</p>
            <h3 className="mt-0.5 font-bold">{w.theme}</h3>
            <ul className="mt-3 space-y-2.5">
              {w.tasks.map((t) => {
                const id = `task-${t.id}`;
                const checked = done.has(t.id);
                return (
                  <li key={t.id} className="flex items-start gap-3">
                    <Checkbox
                      id={id}
                      checked={checked}
                      onCheckedChange={(v) => toggle.mutate({ id: t.id, completed: v === true })}
                      aria-label={t.text}
                    />
                    <label htmlFor={id} className={checked ? "cursor-pointer text-sm text-muted-onblue line-through" : "cursor-pointer text-sm text-ink"}>
                      {t.text}
                    </label>
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>
    </section>
  );
}
