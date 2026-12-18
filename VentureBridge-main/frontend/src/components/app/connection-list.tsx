"use client";

import * as React from "react";
import Link from "next/link";
import { Handshake, MessageSquare } from "lucide-react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/app/confirm-dialog";
import { RequestStatusBadge } from "@/components/app/status-badge";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { api, errorMessage } from "@/lib/api";
import { net } from "@/lib/network";
import type { ConnectionItem, Paged } from "@/lib/types";
import { useInvalidateNetwork } from "@/lib/use-network";
import { formatDate } from "@/lib/utils";

type Action = "accept" | "decline" | "withdraw" | "end";
const CONFIRM: Record<Action, { title: string; body: string; button: string; destructive: boolean }> = {
  accept: { title: "Accept this connection?", body: "You can then message each other. The founder's name is shown to the investor once accepted.", button: "Accept", destructive: false },
  decline: { title: "Decline this request?", body: "The other person is told it was declined. They can send a new request later.", button: "Decline", destructive: true },
  withdraw: { title: "Withdraw this request?", body: "The request is cancelled. You can send a new one later.", button: "Withdraw", destructive: true },
  end: { title: "End this connection?", body: "Messaging closes. Past messages stay readable for both of you, and the investor keeps seeing only what the startup's sharing settings allow.", button: "End connection", destructive: true },
};

export function ConnectionList({ role }: { role: "entrepreneur" | "investor" }) {
  const invalidate = useInvalidateNetwork();
  const [pending, setPending] = React.useState<{ id: string; action: Action } | null>(null);
  const q = useQuery({ queryKey: net.connections, queryFn: () => api.get<Paged<ConnectionItem>>("/connections?limit=50") });
  const act = useMutation({
    mutationFn: ({ id, action }: { id: string; action: Action }) => api.patch<ConnectionItem>(`/connections/${id}`, { action }),
    onSuccess: (_d, v) => {
      toast.success(v.action === "accept" ? "Connection accepted" : v.action === "end" ? "Connection ended" : v.action === "decline" ? "Request declined" : "Request withdrawn");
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
        title="No connection requests yet"
        description={role === "investor" ? "Requests you send or receive appear here. Browse Discover Startups to start one." : "Requests you send or receive appear here. Find investors in the directory to start one."}
        action={role === "investor" ? <Button asChild><Link href="/investor/discover">Discover startups</Link></Button> : undefined}
      />
    );
  }

  return (
    <>
      <ul className="space-y-3">
        {q.data.items.map((c) => {
          const incoming = c.status === "pending" && c.initiated_by !== role;
          const outgoing = c.status === "pending" && c.initiated_by === role;
          const unavailable = role === "investor" && c.available === false;
          const who = c.counterpart.full_name ?? (role === "entrepreneur" ? c.investor_firm ?? "An investor" : "The founder");
          return (
            <li key={c.id}>
              <Card className="space-y-3 p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-base font-bold">
                      {unavailable ? "Startup no longer available" : (c.startup_name ?? "Startup")}
                    </p>
                    <p className="text-sm text-muted-onblue">
                      {c.counterpart.full_name ? who : role === "investor" ? "Founder name shown after acceptance" : who}
                      {" · "}{c.initiated_by === role ? "You sent this" : "Sent to you"} · {formatDate(c.last_activity_at)}
                    </p>
                  </div>
                  <RequestStatusBadge status={c.status} />
                </div>
                {unavailable ? (
                  <p className="text-sm text-muted-onblue">The founder made this startup private, so its details are hidden.</p>
                ) : (
                  <blockquote className="rounded-xl bg-surface p-3 text-sm">{c.message}</blockquote>
                )}
                <div className="flex flex-wrap gap-2">
                  {incoming ? (
                    <>
                      <Button size="sm" onClick={() => setPending({ id: c.id, action: "accept" })}>Accept</Button>
                      <Button size="sm" variant="outline" onClick={() => setPending({ id: c.id, action: "decline" })}>Decline</Button>
                    </>
                  ) : null}
                  {outgoing ? <Button size="sm" variant="outline" onClick={() => setPending({ id: c.id, action: "withdraw" })}>Withdraw request</Button> : null}
                  {c.status === "accepted" ? (
                    <>
                      <Button asChild size="sm"><Link href={`/messages?with=${c.counterpart.id}`}><MessageSquare className="h-4 w-4" /> Message</Link></Button>
                      <Button size="sm" variant="outline" onClick={() => setPending({ id: c.id, action: "end" })}>End connection</Button>
                    </>
                  ) : null}
                  {c.status === "ended" ? (
                    <Button asChild size="sm" variant="ghost"><Link href={`/messages?with=${c.counterpart.id}`}>Past messages</Link></Button>
                  ) : null}
                  {role === "investor" && !unavailable ? (
                    <Button asChild size="sm" variant="secondary"><Link href={`/investor/discover/${c.startup_id}`}>View startup</Link></Button>
                  ) : null}
                  {role === "entrepreneur" ? (
                    <Button asChild size="sm" variant="secondary"><Link href={`/entrepreneur/startups/${c.startup_id}`}>View startup</Link></Button>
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
