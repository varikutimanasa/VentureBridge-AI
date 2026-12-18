"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarPlus, Handshake, MessageSquare } from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { RequestStatusBadge } from "@/components/app/status-badge";
import { SessionDialog } from "@/components/forms/session-dialog";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { api, errorMessage } from "@/lib/api";
import { net } from "@/lib/network";
import type { MentorshipItem, Paged } from "@/lib/types";
import { useInvalidateNetwork } from "@/lib/use-network";
import { formatDate, humanize } from "@/lib/utils";

type Action = "accept" | "decline" | "withdraw" | "end";
const CONFIRM: Record<Action, { title: string; body: string; button: string; destructive: boolean }> = {
  accept: { title: "Accept this mentorship?", body: "You will see this startup's overview and the sections the founder shares, and you can schedule sessions and give feedback.", button: "Accept", destructive: false },
  decline: { title: "Decline this request?", body: "The founder is told it was declined.", button: "Decline", destructive: true },
  withdraw: { title: "Withdraw this request?", body: "The request is cancelled. You can send a new one later.", button: "Withdraw", destructive: true },
  end: { title: "End this mentorship?", body: "Your access to the startup stops immediately and upcoming sessions are cancelled. Past messages stay readable.", button: "End mentorship", destructive: true },
};

export function MentorshipList({ role }: { role: "mentor" | "entrepreneur" }) {
  const invalidate = useInvalidateNetwork();
  const [pending, setPending] = React.useState<{ id: string; action: Action } | null>(null);
  const q = useQuery({ queryKey: net.mentorships, queryFn: () => api.get<Paged<MentorshipItem>>("/mentorships?limit=50") });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: Action }) => api.patch<MentorshipItem>(`/mentorships/${id}`, { action }),
    onSuccess: (_d, v) => {
      toast.success({ accept: "Mentorship accepted", decline: "Request declined", withdraw: "Request withdrawn", end: "Mentorship ended" }[v.action]);
      invalidate();
      void q.refetch();
      setPending(null);
    },
    onError: (e) => {
      toast.error(errorMessage(e, "Could not update the request."));
      setPending(null);
      void q.refetch();
    },
  });

  if (q.isLoading) return <PageSkeleton />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  if (q.data.items.length === 0) {
    return (
      <EmptyState
        icon={Handshake}
        title="No mentorship requests yet"
        description={role === "mentor" ? "Requests from founders appear here. Complete your profile so entrepreneurs can find you." : "Find a mentor and send a request to get started."}
        action={role === "mentor" ? <Button asChild><Link href="/mentor/profile">Complete your profile</Link></Button> : undefined}
      />
    );
  }

  return (
    <>
      <ul className="space-y-3">
        {q.data.items.map((m) => {
          const mentorSide = role === "mentor";
          return (
            <li key={m.id}>
              <Card className="space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-base font-bold">{m.startup_name}</p>
                    <p className="text-sm text-muted-onblue">
                      {mentorSide
                        ? [m.industry ? humanize(m.industry) : null, m.stage ? humanize(m.stage) : null].filter(Boolean).join(" · ") + (m.counterpart ? ` · Founder: ${m.counterpart.full_name}` : "")
                        : `Mentor: ${m.counterpart?.full_name ?? ""}${m.mentor_headline ? ` · ${m.mentor_headline}` : ""}`}
                      {m.last_activity_at ? ` · ${formatDate(m.last_activity_at)}` : ""}
                    </p>
                  </div>
                  <RequestStatusBadge status={m.status} />
                </div>
                <blockquote className="rounded-xl bg-surface p-3 text-sm"><span className="font-semibold">Goal: </span>{m.goal}</blockquote>
                <div className="flex flex-wrap gap-2">
                  {mentorSide && m.status === "pending" ? (
                    <>
                      <Button size="sm" onClick={() => setPending({ id: m.id, action: "accept" })}>Accept</Button>
                      <Button size="sm" variant="outline" onClick={() => setPending({ id: m.id, action: "decline" })}>Decline</Button>
                    </>
                  ) : null}
                  {!mentorSide && m.status === "pending" ? <Button size="sm" variant="outline" onClick={() => setPending({ id: m.id, action: "withdraw" })}>Withdraw request</Button> : null}
                  {m.status === "accepted" && m.counterpart ? (
                    <>
                      <Button asChild size="sm"><Link href={`/messages?with=${m.counterpart.id}`}><MessageSquare className="h-4 w-4" /> Message</Link></Button>
                      <SessionDialog mentorshipId={m.id} trigger={<Button size="sm" variant="secondary"><CalendarPlus className="h-4 w-4" /> Schedule session</Button>} />
                      {mentorSide && m.startup_id ? <Button asChild size="sm" variant="secondary"><Link href={`/mentor/startups/${m.startup_id}`}>View startup</Link></Button> : null}
                      <Button size="sm" variant="outline" onClick={() => setPending({ id: m.id, action: "end" })}>End mentorship</Button>
                    </>
                  ) : null}
                  {m.status === "ended" && m.counterpart ? (
                    <Button asChild size="sm" variant="ghost"><Link href={`/messages?with=${m.counterpart.id}`}>Past messages</Link></Button>
                  ) : null}
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
      <ConfirmDialog
        open={!!pending}
        onOpenChange={(o) => !o && !act.isPending && setPending(null)}
        title={pending ? CONFIRM[pending.action].title : ""}
        description={pending ? CONFIRM[pending.action].body : ""}
        confirmLabel={pending ? CONFIRM[pending.action].button : ""}
        destructive={pending ? CONFIRM[pending.action].destructive : false}
        loading={act.isPending}
        onConfirm={() => pending && act.mutate(pending)}
      />
    </>
  );
}
