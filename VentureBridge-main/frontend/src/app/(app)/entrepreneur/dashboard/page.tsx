"use client";

import Link from "next/link";
import { BarChart3, CalendarDays, CheckCircle2, Handshake, Lightbulb, Plus, Sparkles, Users } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AiDisclaimer, MockBanner } from "@/components/ai";
import { ProgressChart } from "@/components/charts";
import { MetricCard } from "@/components/app/metric-card";
import { PageHeader } from "@/components/app/page-header";
import { Stagger, StaggerItem } from "@/components/motion";
import { EmptyState, ErrorState, PageSkeleton, UnavailablePhase } from "@/components/states";
import { useAuth } from "@/lib/auth";
import { PHASE } from "@/lib/constants";
import { QUICK_ACTIONS } from "@/lib/nav";
import { formatSessionTime } from "@/lib/network";
import { useDashboard } from "@/lib/queries";
import { formatDate, humanize } from "@/lib/utils";

export default function EntrepreneurDashboard() {
  const { user } = useAuth();
  const q = useDashboard();

  if (q.isLoading) return <PageSkeleton />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const d = q.data;
  if (d.role !== "entrepreneur" || !d.available) {
    return <UnavailablePhase title="Available in a later phase" description="This dashboard is not built yet." />;
  }
  const anyMock = d.ai_recommendations.some((r) => r.is_mock);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Welcome back! Let's build something extraordinary."
        description={user ? `Signed in as ${user.full_name}.` : undefined}
        actions={
          <Button asChild>
            <Link href="/entrepreneur/startups/new"><Plus className="h-4 w-4" /> New startup idea</Link>
          </Button>
        }
      />

      <Stagger className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StaggerItem><MetricCard label="Total Startup Ideas" value={d.metrics.total_ideas} icon={Lightbulb} /></StaggerItem>
        <StaggerItem><MetricCard label="Validated Ideas" value={d.metrics.validated_ideas} icon={CheckCircle2} tone="teal" /></StaggerItem>
        <StaggerItem><MetricCard label="Investor Connections" value={d.metrics.investor_connections} icon={Users} /></StaggerItem>
        <StaggerItem><MetricCard label="Mentorship Sessions" value={d.metrics.mentorship_sessions} icon={Handshake} tone="teal" /></StaggerItem>
      </Stagger>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Recent Startup Ideas</CardTitle></CardHeader>
          <CardContent>
            {d.recent_ideas.length === 0 ? (
              <EmptyState
                icon={Lightbulb}
                title="No startup ideas yet"
                description="Describe your first idea and get an AI validation."
                action={<Button asChild><Link href="/entrepreneur/startups/new">Validate New Idea</Link></Button>}
              />
            ) : (
              <ul className="divide-y divide-line">
                {d.recent_ideas.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <Link href={`/entrepreneur/startups/${i.id}`} className="block truncate font-semibold hover:text-brand">{i.name}</Link>
                      <p className="text-xs text-muted-onblue">{humanize(i.industry)} · {humanize(i.stage)} · {formatDate(i.created_at)}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {i.is_demo ? <Badge variant="warning">Demo data</Badge> : null}
                      {i.overall_score !== null ? <Badge variant="success">{i.overall_score}/100</Badge> : <Badge variant="outline">Not validated</Badge>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>AI Recommendations</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {d.ai_recommendations.length === 0 ? (
              <EmptyState icon={Sparkles} title="No recommendations yet" description="Validate an idea to see recommendations and next steps here." />
            ) : (
              <>
                {anyMock ? <MockBanner /> : null}
                <ul className="space-y-2">
                  {d.ai_recommendations.map((r, i) => (
                    <li key={i} className="rounded-xl bg-softblue p-3 text-sm">
                      <p className="text-xs font-bold text-brand-dark">{r.startup_name} · {r.kind === "recommendation" ? "Recommendation" : "Next step"}</p>
                      <p className="mt-0.5 text-ink">{r.text}</p>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <AiDisclaimer />
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Roadmap progress</CardTitle></CardHeader>
          <CardContent>
            {d.progress.length === 0 ? (
              <EmptyState icon={BarChart3} title="Nothing to chart yet" description="Add a startup and generate its roadmap to track milestones here." />
            ) : (
              <>
                <ProgressChart
                  title="Roadmap milestones done per startup"
                  doneLabel="Done"
                  remainingLabel="Not done yet"
                  data={d.progress.map((p) => ({ name: p.name, done: p.milestones_done, total: p.milestones_total }))}
                />
                <p className="mt-2 text-xs text-muted-onblue">
                  Milestones marked done out of 8 per startup. <Link href="/entrepreneur/roadmap" className="font-semibold text-brand hover:underline">Open the roadmap</Link>
                </p>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Upcoming Mentorship Sessions</CardTitle></CardHeader>
          <CardContent>
            {!d.upcoming_sessions || d.upcoming_sessions.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No upcoming sessions"
                description="Sessions scheduled with your mentors appear here."
                action={<Button asChild variant="outline"><Link href="/entrepreneur/mentors">Connect with a mentor</Link></Button>}
              />
            ) : (
              <ul className="divide-y divide-line">
                {d.upcoming_sessions.map((s) => (
                  <li key={s.id} className="py-3">
                    <p className="font-semibold">{s.topic}</p>
                    <p className="text-xs text-muted-onblue">
                      {formatSessionTime(s.scheduled_at)} · {s.duration_minutes} min · with {s.counterpart.full_name}
                      {s.startup_name ? ` · ${s.startup_name}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <section aria-labelledby="qa-title">
        <h2 id="qa-title" className="mb-3 text-lg font-bold">Quick Actions</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {QUICK_ACTIONS.map((a) => {
            const Icon = a.icon;
            if (a.phase <= PHASE) {
              return (
                <Button key={a.label} asChild variant="outline" size="lg" className="h-auto justify-start gap-3 py-4">
                  <Link href={a.href}><Icon className="h-5 w-5 text-brand" /> {a.label}</Link>
                </Button>
              );
            }
            return (
              <Tooltip key={a.label}>
                <TooltipTrigger asChild>
                  <span tabIndex={0}>
                    <Button variant="outline" size="lg" disabled className="h-auto w-full justify-start gap-3 py-4" aria-label={`${a.label}, available in Phase ${a.phase}`}>
                      <Icon className="h-5 w-5" /> {a.label}
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent>Available in Phase {a.phase}</TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      </section>
    </div>
  );
}
