"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Compass, Heart } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { AiDisclaimer } from "@/components/ai";
import { MatchBlock } from "@/components/app/match-block";
import { PageHeader } from "@/components/app/page-header";
import { SharedStartupCard } from "@/components/app/shared-view";
import { RequestStatusBadge } from "@/components/app/status-badge";
import { RequestDialog } from "@/components/forms/request-dialog";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { api, ApiError } from "@/lib/api";
import { MATCH_LABEL_INVESTOR, net } from "@/lib/network";
import type { ConnectionItem, RequestStatus, SharedStartupData } from "@/lib/types";
import { useToggleSave } from "@/lib/use-network";
import { cn } from "@/lib/utils";

interface Detail {
  startup: SharedStartupData;
  match_pct: number | null;
  match_reasons: string[] | null;
  is_saved: boolean;
  connection: { id: string; status: RequestStatus; initiated_by: string } | null;
}

export default function DiscoverDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const toggle = useToggleSave();
  const q = useQuery({ queryKey: net.discoverOne(id), queryFn: () => api.get<Detail>(`/discover/startups/${id}`), retry: false });

  if (q.isLoading) return <PageSkeleton />;
  if (q.error instanceof ApiError && q.error.status === 404) {
    return (
      <EmptyState
        icon={Compass}
        title="This startup is not available"
        description="It may be private now or no longer exist."
        action={<Button asChild><Link href="/investor/discover">Back to discover</Link></Button>}
      />
    );
  }
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const d = q.data;
  const status = d.connection?.status;
  const canRequest = !d.connection || ["declined", "withdrawn", "ended"].includes(status as string);

  async function request(message: string) {
    await api.post<ConnectionItem>("/connections", { startup_id: id, message });
    toast.success("Connection request sent");
    void qc.invalidateQueries({ queryKey: net.discoverOne(id) });
    void qc.invalidateQueries({ queryKey: net.connections });
    void qc.invalidateQueries({ queryKey: ["dashboard"] });
  }

  return (
    <div className="space-y-5">
      <Button asChild variant="ghost" size="sm"><Link href="/investor/discover"><ArrowLeft className="h-4 w-4" /> Back to discover</Link></Button>
      <PageHeader
        title={d.startup.name}
        description="What the founder has chosen to share with investors."
        actions={
          <>
            <Button variant="outline" onClick={() => toggle.mutate({ id, saved: d.is_saved })} loading={toggle.isPending} aria-pressed={d.is_saved}>
              <Heart className={cn("h-4 w-4", d.is_saved && "fill-brand text-brand")} /> {d.is_saved ? "Saved" : "Save"}
            </Button>
            {canRequest ? (
              <RequestDialog
                trigger={<Button>{status ? "Request again" : "Request connection"}</Button>}
                title="Request a connection"
                description="Introduce yourself in a few lines. The founder sees your message and your investor profile. Your email is never shared."
                fieldLabel="Your message"
                placeholder="Why this startup interests you and what you would like to discuss."
                submitLabel="Send request"
                onSubmit={request}
              />
            ) : null}
          </>
        }
      />
      {d.connection ? (
        <p className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white p-3 text-sm">
          Connection: <RequestStatusBadge status={d.connection.status} />
          {d.connection.status === "pending" && d.connection.initiated_by === "entrepreneur" ? (
            <span>The founder asked to connect. <Link href="/investor/connections" className="font-semibold text-brand hover:underline">Respond on Connection Requests</Link>.</span>
          ) : null}
          {d.connection.status === "pending" && d.connection.initiated_by === "investor" ? <span>Waiting for the founder to respond.</span> : null}
          {d.connection.status === "accepted" ? <Link href="/investor/connections" className="font-semibold text-brand hover:underline">Open connections</Link> : null}
        </p>
      ) : null}
      <MatchBlock pct={d.match_pct} reasons={d.match_reasons} label={MATCH_LABEL_INVESTOR} />
      <SharedStartupCard view={d.startup} mode="investor" />
      <AiDisclaimer />
    </div>
  );
}
