"use client";

import Link from "next/link";
import { CalendarDays, CheckCircle2, Inbox, Map, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { MetricCard } from "@/components/app/metric-card";
import { PageHeader } from "@/components/app/page-header";
import { Stagger, StaggerItem } from "@/components/motion";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { useAuth } from "@/lib/auth";
import { formatSessionTime } from "@/lib/network";
import { useDashboard } from "@/lib/queries";

export default function MentorDashboard() {
  const { user } = useAuth();
  const q = useDashboard();
  if (q.isLoading) return <PageSkeleton />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const d = q.data;
  if (d.role !== "mentor") return <ErrorState message="This dashboard is for mentor accounts." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mentor overview"
        description={user ? `Signed in as ${user.full_name}. You only see startups whose founders accepted you as a mentor.` : undefined}
        actions={<Button asChild variant="outline"><Link href="/mentor/requests">Mentorship requests</Link></Button>}
      />
      {!d.has_profile ? (
        <p className="rounded-xl bg-softblue p-3 text-sm text-muted-onblue">
          Entrepreneurs cannot find you yet. <Link href="/mentor/profile" className="font-semibold text-brand hover:underline">Complete your profile</Link> with a headline and your areas of expertise.
        </p>
      ) : null}
      <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StaggerItem><MetricCard label="Pending Requests" value={d.pending_requests} icon={Inbox} /></StaggerItem>
        <StaggerItem><MetricCard label="Active Mentees" value={d.active_mentees} icon={Users} tone="teal" /></StaggerItem>
        <StaggerItem><MetricCard label="Sessions Completed" value={d.sessions_completed} icon={CheckCircle2} /></StaggerItem>
      </Stagger>
      <Card>
        <CardHeader><CardTitle>Roadmap progress</CardTitle></CardHeader>
        <CardContent>
          {d.roadmap_progress.length === 0 ? (
            <EmptyState icon={Map} title="No assigned startups" description="Roadmap progress of the startups you mentor appears here once a founder accepts you." />
          ) : (
            <ul className="space-y-3">
              {d.roadmap_progress.map((p) => (
                <li key={p.startup_id}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                    <Link href={`/mentor/startups/${p.startup_id}`} className="truncate font-semibold hover:text-brand">{p.name}</Link>
                    <span className="shrink-0 text-muted-onblue">{p.milestones_done} / {p.milestones_total} done</span>
                  </div>
                  <Progress value={p.milestones_total ? (p.milestones_done / p.milestones_total) * 100 : 0} aria-label={`${p.name}: ${p.milestones_done} of ${p.milestones_total} milestones done`} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Upcoming sessions</CardTitle></CardHeader>
        <CardContent>
          {d.upcoming_sessions.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No upcoming sessions" description="Schedule one from an accepted mentorship." action={<Button asChild variant="outline"><Link href="/mentor/requests">Open mentorships</Link></Button>} />
          ) : (
            <ul className="divide-y divide-line">
              {d.upcoming_sessions.map((s) => (
                <li key={s.id} className="py-3">
                  <p className="font-semibold">{s.topic}</p>
                  <p className="text-xs text-muted-onblue">
                    {formatSessionTime(s.scheduled_at)} · {s.duration_minutes} min · Founder: {s.counterpart.full_name}
                    {s.startup_name ? ` · ${s.startup_name}` : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
