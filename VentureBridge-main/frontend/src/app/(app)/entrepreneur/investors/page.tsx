"use client";

import * as React from "react";
import Link from "next/link";
import { Briefcase } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AiDisclaimer } from "@/components/ai";
import { ConnectionList } from "@/components/app/connection-list";
import { MatchBlock } from "@/components/app/match-block";
import { PageHeader } from "@/components/app/page-header";
import { StartupPicker } from "@/components/app/startup-picker";
import { RequestStatusBadge } from "@/components/app/status-badge";
import { RequestDialog } from "@/components/forms/request-dialog";
import { CardSkeleton, EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { api } from "@/lib/api";
import { MATCH_LABEL_INVESTOR, net } from "@/lib/network";
import { useStartups } from "@/lib/queries";
import { BUSINESS_MODELS, INDUSTRIES, STAGES, labelOf } from "@/lib/schemas/startup";
import type { ConnectionItem, InvestorCardData, Paged } from "@/lib/types";
import { formatInr } from "@/lib/utils";

function InvestorCard({ inv, startupId, canRequest, connection }: { inv: InvestorCardData; startupId: string; canRequest: boolean; connection?: ConnectionItem }) {
  const qc = useQueryClient();
  const open = !connection || ["declined", "withdrawn", "ended"].includes(connection.status);
  async function request(message: string) {
    await api.post("/connections", { startup_id: startupId, investor_id: inv.id, message });
    toast.success("Connection request sent");
    void qc.invalidateQueries({ queryKey: net.connections });
    void qc.invalidateQueries({ queryKey: ["dashboard"] });
  }
  const range =
    inv.ticket_min_inr === null && inv.ticket_max_inr === null
      ? "Not set"
      : `${inv.ticket_min_inr !== null ? formatInr(inv.ticket_min_inr) : "Any"} to ${inv.ticket_max_inr !== null ? formatInr(inv.ticket_max_inr) : "no upper limit"}`;
  return (
    <Card className="flex h-full flex-col gap-3 p-5">
      <div>
        <h3 className="text-lg font-bold">{inv.full_name}</h3>
        {inv.firm_name ? <p className="text-sm text-muted-onblue">{inv.firm_name}</p> : null}
      </div>
      {inv.bio ? <p className="line-clamp-3 text-sm">{inv.bio}</p> : null}
      <div className="flex flex-wrap gap-1.5">
        {inv.industries.map((i) => <Badge key={i}>{labelOf(INDUSTRIES, i)}</Badge>)}
        {inv.stages.map((i) => <Badge key={i} variant="teal">{labelOf(STAGES, i)}</Badge>)}
        {inv.business_models.map((i) => <Badge key={i} variant="outline">{labelOf(BUSINESS_MODELS, i)}</Badge>)}
      </div>
      <dl className="grid gap-1 text-sm">
        <div><dt className="inline font-semibold">Ticket size: </dt><dd className="inline">{range}</dd></div>
        {inv.locations.length > 0 ? <div><dt className="inline font-semibold">Locations: </dt><dd className="inline">{inv.locations.join(", ")}</dd></div> : null}
        {inv.risk_preference ? <div><dt className="inline font-semibold">Risk preference: </dt><dd className="inline capitalize">{inv.risk_preference}</dd></div> : null}
      </dl>
      <MatchBlock
        pct={inv.match_pct}
        reasons={inv.match_reasons}
        label={MATCH_LABEL_INVESTOR}
        emptyText="No match percentage. Choose a startup, and the investor needs stated preferences."
      />
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {connection ? <RequestStatusBadge status={connection.status} /> : null}
        {open ? (
          <RequestDialog
            trigger={<Button disabled={!canRequest}>{connection ? "Request again" : "Request connection"}</Button>}
            title={`Connect with ${inv.full_name}`}
            description="Say why this investor may be a fit. They see your startup's overview and the sections you share, not your email."
            fieldLabel="Your message"
            placeholder="A short introduction and what you are looking for."
            submitLabel="Send request"
            onSubmit={request}
            disabled={!canRequest}
          />
        ) : null}
      </div>
    </Card>
  );
}

function Directory() {
  const startups = useStartups();
  const [chosen, setChosen] = React.useState<string | null>(null);
  const items = startups.data?.items ?? [];
  const sid = chosen ?? items[0]?.id ?? null;
  const startup = items.find((s) => s.id === sid) ?? null;
  const investors = useQuery({
    queryKey: ["investors", sid],
    queryFn: () => api.get<Paged<InvestorCardData>>(`/investors?limit=50${sid ? `&startup_id=${sid}` : ""}`),
    enabled: !startups.isLoading,
  });
  const conns = useQuery({ queryKey: net.connections, queryFn: () => api.get<Paged<ConnectionItem>>("/connections?limit=50") });
  const byPair = new Map((conns.data?.items ?? []).map((c) => [`${c.startup_id}:${c.counterpart.id}`, c]));

  if (startups.isLoading) return <PageSkeleton />;
  if (startups.isError) return <ErrorState onRetry={() => startups.refetch()} />;
  if (items.length === 0) {
    return <EmptyState icon={Briefcase} title="Add a startup first" description="Investors are matched against one of your startups." action={<Button asChild><Link href="/entrepreneur/startups/new">Validate New Idea</Link></Button>} />;
  }
  const discoverable = startup?.visibility === "discoverable";

  return (
    <div className="space-y-5">
      <StartupPicker startups={items} value={sid} onChange={setChosen} />
      {startup && !discoverable ? (
        <p role="note" className="rounded-xl bg-amber-100 p-3 text-sm text-navy">
          {startup.name} is private, so you cannot contact investors about it yet. <Link href={`/entrepreneur/startups/${startup.id}?tab=sharing`} className="font-semibold underline">Make it discoverable in the Sharing tab</Link> and choose what to share.
        </p>
      ) : null}
      {investors.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>
      ) : investors.isError || !investors.data ? (
        <ErrorState onRetry={() => investors.refetch()} />
      ) : investors.data.items.length === 0 ? (
        <EmptyState icon={Briefcase} title="No investors listed yet" description="Investors appear here after they save a profile." />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {investors.data.items.map((inv) => (
            <li key={inv.id}>
              <InvestorCard inv={inv} startupId={sid!} canRequest={!!discoverable} connection={byPair.get(`${sid}:${inv.id}`)} />
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-1">
        <AiDisclaimer />
        <p className="text-xs text-muted-onblue">{MATCH_LABEL_INVESTOR}</p>
      </div>
    </div>
  );
}

export default function InvestorsPage() {
  return (
    <div>
      <PageHeader title="Investor Connect" description="Browse investors who published a profile, and manage your connection requests. Investors never see your email, and your name stays hidden until you accept a connection." />
      <Tabs defaultValue="directory">
        <TabsList>
          <TabsTrigger value="directory">Investor directory</TabsTrigger>
          <TabsTrigger value="connections">My connections</TabsTrigger>
        </TabsList>
        <TabsContent value="directory"><Directory /></TabsContent>
        <TabsContent value="connections"><ConnectionList role="entrepreneur" /></TabsContent>
      </Tabs>
    </div>
  );
}
