"use client";

import * as React from "react";
import { AlertTriangle, CalendarDays, CheckCircle2, Circle, Loader2, Map, Pencil, RefreshCw, Sparkles } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AiDisclaimer, GenerateButton, MockBanner } from "@/components/ai";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { api, ApiError, errorMessage } from "@/lib/api";
import { keys } from "@/lib/queries";
import type { Milestone, MilestoneStatus, MilestoneTask, Roadmap, RoadmapStage } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

export const STAGE_LABELS: Record<RoadmapStage, string> = {
  idea_validation: "Idea Validation",
  customer_research: "Customer Research",
  market_research: "Market Research",
  mvp_development: "MVP Development",
  product_testing: "Product Testing",
  marketing_launch: "Marketing Launch",
  customer_acquisition: "Customer Acquisition",
  investor_preparation: "Investor Preparation",
};

const STATUS_LABELS: Record<MilestoneStatus, string> = { todo: "To do", in_progress: "In progress", done: "Done" };

export const roadmapKey = (startupId: string) => ["roadmap", startupId] as const;

export function useRoadmap(startupId: string | null) {
  return useQuery({
    queryKey: roadmapKey(startupId ?? ""),
    queryFn: () => api.get<Roadmap>(`/startups/${startupId}/roadmap`),
    enabled: !!startupId,
    retry: false,
  });
}

/** Eight-stage progress tracker: done_count / 8 plus one dot per stage. */
export function StageTracker({ milestones, done, total }: { milestones: Milestone[]; done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-bold">Progress: {done} of {total} milestones done</p>
          <span className="text-sm text-muted-onblue">{pct}%</span>
        </div>
        <Progress value={pct} aria-label={`${done} of ${total} milestones done`} />
        <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
          {milestones.map((m) => (
            <li key={m.id} className="flex min-w-0 items-center gap-1.5 text-xs">
              {m.status === "done" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-success-text" aria-hidden />
              ) : m.status === "in_progress" ? (
                <Loader2 className="h-4 w-4 shrink-0 text-brand" aria-hidden />
              ) : (
                <Circle className="h-4 w-4 shrink-0 text-muted-onblue" aria-hidden />
              )}
              <span className="truncate">{STAGE_LABELS[m.stage]}</span>
              <span className="sr-only">: {STATUS_LABELS[m.status]}</span>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

/** One milestone: status select, target date, task checklist. Status and task ticks are independent. */
export function MilestoneCard({ milestone, startupId }: { milestone: Milestone; startupId: string }) {
  const qc = useQueryClient();
  const [editing, setEditing] = React.useState(false);
  const [title, setTitle] = React.useState(milestone.title);
  const [description, setDescription] = React.useState(milestone.description ?? "");
  const [newTask, setNewTask] = React.useState("");

  const patch = useMutation({
    mutationFn: (body: Partial<Pick<Milestone, "title" | "description" | "due_date" | "status" | "tasks">>) =>
      api.patch<Milestone>(`/milestones/${milestone.id}`, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: roadmapKey(startupId) });
      void qc.invalidateQueries({ queryKey: keys.dashboard });
    },
    onError: (e) => toast.error(errorMessage(e, "Could not save this milestone.")),
  });

  function setTasks(tasks: MilestoneTask[]) {
    patch.mutate({ tasks });
  }

  function addTask() {
    const text = newTask.trim();
    if (!text) return;
    const used = new Set(milestone.tasks.map((t) => t.id));
    let n = milestone.tasks.length + 1;
    while (used.has(`t${n}`)) n++;
    setTasks([...milestone.tasks, { id: `t${n}`, text: text.slice(0, 200), done: false }]);
    setNewTask("");
  }

  const done = milestone.status === "done";
  return (
    <Card className={cn(done && "border-green-200")}>
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant={done ? "success" : milestone.status === "in_progress" ? "default" : "outline"}>
            {milestone.position + 1}. {STAGE_LABELS[milestone.stage]}
          </Badge>
          {done ? (
            <span className="flex items-center gap-1 text-xs font-semibold text-success-text">
              <CheckCircle2 className="h-4 w-4" aria-hidden /> Completed{milestone.completed_at ? ` ${formatDate(milestone.completed_at)}` : ""}
            </span>
          ) : null}
        </div>
        {editing ? (
          <form
            className="space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!title.trim()) return;
              patch.mutate({ title: title.trim(), description: description.trim() || null }, { onSuccess: () => setEditing(false) });
            }}
          >
            <Label htmlFor={`t-${milestone.id}`}>Title</Label>
            <Input id={`t-${milestone.id}`} value={title} maxLength={120} required onChange={(e) => setTitle(e.target.value)} />
            <Label htmlFor={`d-${milestone.id}`}>Description</Label>
            <Textarea id={`d-${milestone.id}`} value={description} maxLength={500} rows={3} onChange={(e) => setDescription(e.target.value)} />
            <div className="flex gap-2">
              <Button type="submit" size="sm" loading={patch.isPending}>Save</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => { setEditing(false); setTitle(milestone.title); setDescription(milestone.description ?? ""); }}>Cancel</Button>
            </div>
          </form>
        ) : (
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <CardTitle className="text-base">{milestone.title}</CardTitle>
              {milestone.description ? <p className="mt-1 text-sm text-muted-onblue">{milestone.description}</p> : null}
            </div>
            <Button size="sm" variant="ghost" onClick={() => setEditing(true)} aria-label={`Edit ${milestone.title}`}>
              <Pencil className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        )}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor={`s-${milestone.id}`}>Status</Label>
            <Select value={milestone.status} onValueChange={(v) => patch.mutate({ status: v as MilestoneStatus })}>
              <SelectTrigger id={`s-${milestone.id}`}><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(STATUS_LABELS) as MilestoneStatus[]).map((s) => (
                  <SelectItem key={s} value={s}>{STATUS_LABELS[s]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`due-${milestone.id}`} className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" aria-hidden /> Target date</Label>
            <Input
              id={`due-${milestone.id}`}
              type="date"
              defaultValue={milestone.due_date ?? ""}
              key={milestone.due_date ?? "none"}
              onBlur={(e) => {
                const v = e.target.value || null;
                if (v !== milestone.due_date) patch.mutate({ due_date: v });
              }}
            />
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-semibold">
            Tasks: {milestone.tasks_done} / {milestone.tasks_total} done
          </p>
          <ul className="space-y-2">
            {milestone.tasks.map((t) => (
              <li key={t.id} className="flex items-start gap-2 text-sm">
                <Checkbox
                  id={`${milestone.id}-${t.id}`}
                  checked={t.done}
                  disabled={patch.isPending}
                  onCheckedChange={(c) => setTasks(milestone.tasks.map((x) => (x.id === t.id ? { ...x, done: c === true } : x)))}
                />
                <label htmlFor={`${milestone.id}-${t.id}`} className={cn("flex-1", t.done && "text-muted-onblue line-through")}>{t.text}</label>
              </li>
            ))}
          </ul>
          {milestone.tasks.length < 12 ? (
            <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); addTask(); }}>
              <Input aria-label="New task" placeholder="Add a task" value={newTask} maxLength={200} onChange={(e) => setNewTask(e.target.value)} />
              <Button type="submit" size="sm" variant="outline" disabled={!newTask.trim() || patch.isPending}>Add</Button>
            </form>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

/** Full roadmap for one startup. The owner can generate and regenerate; an accepted mentor can edit only. */
export function RoadmapView({ startupId, canGenerate }: { startupId: string; canGenerate: boolean }) {
  const qc = useQueryClient();
  const q = useRoadmap(startupId);
  const [confirmOpen, setConfirmOpen] = React.useState(false);

  const generate = useMutation({
    mutationFn: () => api.post<Roadmap>(`/startups/${startupId}/roadmap/generate`),
    onSuccess: (data) => {
      qc.setQueryData(roadmapKey(startupId), data);
      void qc.invalidateQueries({ queryKey: keys.dashboard });
      const kept = data.kept?.length ?? 0;
      toast.success(kept ? `Roadmap updated. ${kept} milestone(s) you worked on were kept.` : "Roadmap ready");
    },
    onError: (e) => {
      if (!(e instanceof ApiError && e.status === 429)) toast.error(errorMessage(e, "Generation failed."));
    },
  });

  if (q.isLoading) return <PageSkeleton />;
  if (q.error instanceof ApiError && q.error.status === 404) {
    return <EmptyState icon={Map} title="Roadmap not available" description="You can only see roadmaps of your own startups or of accepted mentorships." />;
  }
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const r = q.data;

  if (!r.generated) {
    return (
      <Card className="flex flex-col items-center gap-4 p-10 text-center">
        {generate.isPending ? (
          <>
            <Sparkles className="h-8 w-8 animate-pulse text-brand" aria-hidden />
            <p className="text-lg font-bold">Generating...</p>
          </>
        ) : generate.isError ? (
          <>
            <AlertTriangle className="h-8 w-8 text-danger" aria-hidden />
            <p className="text-lg font-bold">We couldn&apos;t generate the roadmap</p>
            <p className="max-w-md text-sm text-muted-onblue">{errorMessage(generate.error, "Generation failed.")} You can try again.</p>
          </>
        ) : (
          <>
            <Map className="h-8 w-8 text-brand" aria-hidden />
            <p className="text-lg font-bold">No roadmap yet</p>
            <p className="max-w-md text-sm text-muted-onblue">
              {canGenerate
                ? "Generate an eight-stage execution roadmap with milestones, target dates and task checklists."
                : "The founder has not generated a roadmap for this startup yet."}
            </p>
          </>
        )}
        {canGenerate ? (
          <GenerateButton size="lg" onGenerate={() => generate.mutate()} loading={generate.isPending} error={generate.error}>
            {generate.isError ? "Try again" : "Generate Roadmap"}
          </GenerateButton>
        ) : null}
        <AiDisclaimer />
      </Card>
    );
  }

  const keep = r.regeneration_preview.keep;
  return (
    <div className="space-y-5">
      {r.is_mock ? <MockBanner /> : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AiDisclaimer />
        {canGenerate ? (
          <GenerateButton variant="outline" onGenerate={() => setConfirmOpen(true)} loading={generate.isPending} error={generate.error}>
            <RefreshCw className="h-4 w-4" aria-hidden /> Regenerate
          </GenerateButton>
        ) : null}
      </div>
      <StageTracker milestones={r.milestones} done={r.done_count} total={r.total} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {r.milestones.map((m) => (
          <MilestoneCard key={`${m.id}-${m.updated_at}`} milestone={m} startupId={startupId} />
        ))}
      </div>
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Regenerate the roadmap?</DialogTitle>
            <DialogDescription>
              Milestones nobody has worked on yet are rewritten. Milestones with a changed status, a ticked task or an edit are kept as they are.
            </DialogDescription>
          </DialogHeader>
          {keep.length ? (
            <div className="text-sm">
              <p className="font-semibold">These milestones will be kept:</p>
              <ul className="mt-1 list-disc pl-5">
                {keep.map((s) => <li key={s}>{STAGE_LABELS[s]}</li>)}
              </ul>
            </div>
          ) : (
            <p className="text-sm text-muted-onblue">No milestone has been worked on yet, so all eight will be rewritten.</p>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>Cancel</Button>
            <Button onClick={() => { setConfirmOpen(false); generate.mutate(); }}>Regenerate</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
