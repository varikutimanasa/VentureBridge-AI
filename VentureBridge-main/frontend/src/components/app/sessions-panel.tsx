"use client";

import * as React from "react";
import { CalendarDays } from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form";
import { Textarea } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { SessionStatusBadge } from "@/components/app/status-badge";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { api, errorMessage } from "@/lib/api";
import { formatSessionTime, net } from "@/lib/network";
import type { Paged, SessionItem } from "@/lib/types";
import { useInvalidateNetwork } from "@/lib/use-network";

/** Sessions of the signed-in mentor or entrepreneur. Times are shown in the viewer's local zone. */
export function SessionsPanel({ role }: { role: "mentor" | "entrepreneur" }) {
  const invalidate = useInvalidateNetwork();
  const q = useQuery({ queryKey: net.sessions, queryFn: () => api.get<Paged<SessionItem>>("/sessions?limit=50") });
  const [cancelId, setCancelId] = React.useState<string | null>(null);
  const [completeId, setCompleteId] = React.useState<string | null>(null);
  const [notes, setNotes] = React.useState("");

  const act = useMutation({
    mutationFn: (v: { id: string; action: "cancel" | "complete"; notes?: string }) =>
      api.patch<SessionItem>(`/sessions/${v.id}`, v.action === "complete" ? { action: "complete", notes: v.notes ?? "" } : { action: "cancel" }),
    onSuccess: (_d, v) => {
      toast.success(v.action === "cancel" ? "Session cancelled" : "Session marked complete");
      invalidate();
      void q.refetch();
      setCancelId(null);
      setCompleteId(null);
      setNotes("");
    },
    onError: (e) => {
      toast.error(errorMessage(e, "Could not update the session."));
      setCancelId(null);
      void q.refetch();
    },
  });

  if (q.isLoading) return <PageSkeleton />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  if (q.data.items.length === 0) {
    return (
      <EmptyState
        icon={CalendarDays}
        title="No sessions yet"
        description={role === "mentor" ? "Schedule a session from an accepted mentorship on the Mentorship Requests page." : "Schedule a session from an accepted mentorship on the My mentorships tab."}
      />
    );
  }
  const now = Date.now();

  return (
    <>
      <ul className="space-y-3">
        {q.data.items.map((s) => {
          const due = new Date(s.scheduled_at).getTime() <= now;
          return (
            <li key={s.id}>
              <Card className="space-y-2 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-base font-bold">{s.topic}</p>
                    <p className="text-sm text-muted-onblue">
                      {formatSessionTime(s.scheduled_at)} · {s.duration_minutes} min · {role === "mentor" ? "Founder" : "Mentor"}: {s.counterpart.full_name}
                      {s.startup_name ? ` · ${s.startup_name}` : ""}
                    </p>
                  </div>
                  <SessionStatusBadge status={s.status} />
                </div>
                {s.notes ? <p className="rounded-xl bg-surface p-3 text-sm"><span className="font-semibold">Notes: </span>{s.notes}</p> : null}
                {s.status === "scheduled" ? (
                  <div className="flex flex-wrap gap-2">
                    {role === "mentor" ? (
                      <Button size="sm" disabled={!due || s.mentorship_status !== "accepted"} onClick={() => setCompleteId(s.id)} title={due ? undefined : "Available once the session start time has passed"}>
                        Mark complete
                      </Button>
                    ) : null}
                    <Button size="sm" variant="outline" onClick={() => setCancelId(s.id)}>Cancel session</Button>
                    {role === "mentor" && !due ? <span className="self-center text-xs text-muted-onblue">Completion opens when the session start time has passed.</span> : null}
                  </div>
                ) : null}
              </Card>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={!!cancelId}
        onOpenChange={(o) => !o && !act.isPending && setCancelId(null)}
        title="Cancel this session?"
        description="The other person is notified. You can schedule a new session afterwards."
        confirmLabel="Cancel session"
        loading={act.isPending}
        onConfirm={() => cancelId && act.mutate({ id: cancelId, action: "cancel" })}
      />

      <Dialog open={!!completeId} onOpenChange={(o) => !o && !act.isPending && setCompleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark session complete</DialogTitle>
            <DialogDescription>Add optional notes. The founder can read them.</DialogDescription>
          </DialogHeader>
          <Field id="session-notes" label="Notes (optional)" hint={`${notes.length}/1000 characters`}>
            <Textarea id="session-notes" rows={4} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCompleteId(null)} disabled={act.isPending}>Cancel</Button>
            <Button loading={act.isPending} onClick={() => completeId && act.mutate({ id: completeId, action: "complete", notes: notes.trim() })}>Mark complete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
