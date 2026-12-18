"use client";

import * as React from "react";
import Link from "next/link";
import { Lightbulb, Plus, Search, Trash2 } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/app/page-header";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/states";
import { api, errorMessage } from "@/lib/api";
import { useStartups } from "@/lib/queries";
import { BUSINESS_MODELS, INDUSTRIES, STAGES, labelOf } from "@/lib/schemas/startup";
import type { StartupListItem } from "@/lib/types";
import { formatDate, formatInr } from "@/lib/utils";

export default function StartupsPage() {
  const qc = useQueryClient();
  const [text, setText] = React.useState("");
  const [q, setQ] = React.useState("");
  const [target, setTarget] = React.useState<StartupListItem | null>(null);
  React.useEffect(() => {
    const t = setTimeout(() => setQ(text), 300);
    return () => clearTimeout(t);
  }, [text]);

  const list = useStartups(q);
  const del = useMutation({
    mutationFn: (id: string) => api.del(`/startups/${id}`),
    onSuccess: () => {
      toast.success("Startup deleted");
      setTarget(null);
      void qc.invalidateQueries({ queryKey: ["startups"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <PageHeader
        title="My Startup Ideas"
        description="Every idea you have submitted, with its latest validation score."
        actions={
          <Button asChild>
            <Link href="/entrepreneur/startups/new"><Plus className="h-4 w-4" /> New startup idea</Link>
          </Button>
        }
      />
      <div className="relative mb-5 max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Search your startups"
          aria-label="Search your startups"
          className="h-10 w-full rounded-lg border border-input bg-white pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      {list.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">{[0, 1, 2, 3].map((i) => <CardSkeleton key={i} />)}</div>
      ) : list.isError ? (
        <ErrorState onRetry={() => list.refetch()} />
      ) : list.data && list.data.items.length === 0 ? (
        <EmptyState
          icon={Lightbulb}
          title={q ? "No startups match your search" : "No startup ideas yet"}
          description={q ? "Try a different name." : "Describe your first idea to get an AI validation."}
          action={!q ? <Button asChild><Link href="/entrepreneur/startups/new">Validate New Idea</Link></Button> : undefined}
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {list.data?.items.map((s) => (
            <li key={s.id}>
              <Card className="flex h-full flex-col gap-3 p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link href={`/entrepreneur/startups/${s.id}`} className="block truncate text-lg font-bold hover:text-brand">{s.name}</Link>
                    <p className="text-xs text-muted-onblue">{s.location} · Added {formatDate(s.created_at)}</p>
                  </div>
                  {s.overall_score !== null ? <Badge variant="success">{s.overall_score}/100</Badge> : <Badge variant="outline">Not validated</Badge>}
                </div>
                <p className="line-clamp-2 text-sm text-muted-onblue">{s.idea}</p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge>{labelOf(INDUSTRIES, s.industry)}</Badge>
                  <Badge variant="teal">{labelOf(STAGES, s.stage)}</Badge>
                  <Badge variant="outline">{labelOf(BUSINESS_MODELS, s.business_model)}</Badge>
                  {s.is_demo ? <Badge variant="warning">Demo data</Badge> : null}
                  {s.reports.validation?.is_stale ? <Badge variant="warning">Analysis out of date</Badge> : null}
                </div>
                <p className="text-sm font-semibold">Budget {formatInr(s.budget_inr)}</p>
                <div className="mt-auto flex flex-wrap gap-2 pt-1">
                  <Button asChild size="sm" variant="secondary"><Link href={`/entrepreneur/validation?startup=${s.id}`}>{s.reports.validation ? "View validation" : "Validate"}</Link></Button>
                  <Button asChild size="sm" variant="outline"><Link href={`/entrepreneur/startups/${s.id}`}>Open</Link></Button>
                  <Button size="sm" variant="ghost" className="ml-auto text-red-700 hover:bg-red-50" onClick={() => setTarget(s)} aria-label={`Delete ${s.name}`}>
                    <Trash2 className="h-4 w-4" /> Delete
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={!!target} onOpenChange={(o) => !o && setTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this startup?</DialogTitle>
            <DialogDescription>
              {target ? `"${target.name}" and its analysis will be permanently deleted. This cannot be undone.` : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTarget(null)}>Cancel</Button>
            <Button variant="destructive" loading={del.isPending} onClick={() => target && del.mutate(target.id)}>Delete startup</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
