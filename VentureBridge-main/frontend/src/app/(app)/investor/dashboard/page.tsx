"use client";

import Link from "next/link";
import { Compass, Heart, Inbox, Sparkles, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AiDisclaimer } from "@/components/ai";
import { MetricCard } from "@/components/app/metric-card";
import { PageHeader } from "@/components/app/page-header";
import { Stagger, StaggerItem } from "@/components/motion";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { useAuth } from "@/lib/auth";
import { useDashboard } from "@/lib/queries";
import { formatDate, humanize } from "@/lib/utils";

export default function InvestorDashboard() {
  const { user } = useAuth();
  const q = useDashboard();
  if (q.isLoading) return <PageSkeleton />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const d = q.data;
  if (d.role !== "investor") return <ErrorState message="This dashboard is for investor accounts." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Investor overview"
        description={user ? `Signed in as ${user.full_name}. You only see startups whose founders chose to share them.` : undefined}
        actions={<Button asChild><Link href="/investor/discover"><Compass className="h-4 w-4" /> Discover startups</Link></Button>}
      />
      {!d.has_preferences ? (
        <p className="flex flex-wrap items-center gap-2 rounded-xl bg-softblue p-3 text-sm text-muted-onblue">
          <Sparkles className="h-4 w-4 text-brand" aria-hidden /> Complete your investment interests to improve matching.
          <Link href="/investor/interests" className="font-semibold text-brand hover:underline">Set interests</Link>
        </p>
      ) : null}

      <Stagger className="grid gap-4 sm:grid-cols-3">
        <StaggerItem><MetricCard label="Startup Opportunities" value={d.startup_opportunities} icon={Compass} /></StaggerItem>
        <StaggerItem><MetricCard label="Saved Startups" value={d.saved_count} icon={Heart} tone="teal" /></StaggerItem>
        <StaggerItem><MetricCard label="Pending Requests" value={d.pending_requests} icon={Inbox} /></StaggerItem>
      </Stagger>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Top matches</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {d.top_matches.length === 0 ? (
              <EmptyState icon={Sparkles} title="No matches yet" description={d.has_preferences ? "No discoverable startup fits your interests yet." : "Set your investment interests to see compatible startups here."} />
            ) : (
              <ul className="divide-y divide-line">
                {d.top_matches.map((m) => (
                  <li key={m.startup_id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <Link href={`/investor/discover/${m.startup_id}`} className="block truncate font-semibold hover:text-brand">{m.name}</Link>
                      <p className="text-xs text-muted-onblue">{humanize(m.industry)} · {humanize(m.stage)} · {m.location}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {m.is_demo ? <Badge variant="warning">Demo data</Badge> : null}
                      <Badge variant="success">{m.match_pct}% match</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted-onblue">{d.match_label}</p>
            <AiDisclaimer />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent connections</CardTitle></CardHeader>
          <CardContent>
            {d.recent_connections.length === 0 ? (
              <EmptyState icon={Users} title="No accepted connections yet" description="Accepted connections appear here and unlock messaging." />
            ) : (
              <ul className="divide-y divide-line">
                {d.recent_connections.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{c.startup_name}</p>
                      <p className="text-xs text-muted-onblue">Founder: {c.counterpart.full_name} · {humanize(c.industry)} · {formatDate(c.accepted_at)}</p>
                    </div>
                    <Button asChild size="sm" variant="secondary"><Link href={`/messages?with=${c.counterpart.id}`}>Message</Link></Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
