"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Pencil, Sparkles } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { StaleBanner } from "@/components/ai";
import { FeedbackPanel } from "@/components/app/feedback-panel";
import { PageHeader } from "@/components/app/page-header";
import { ReportsHub } from "@/components/app/reports-hub";
import { SharingPanel } from "@/components/forms/sharing-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StartupEditForm } from "@/components/forms/startup-edit-form";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { ApiError } from "@/lib/api";
import { keys, useStartup } from "@/lib/queries";
import { BUSINESS_MODELS, INDUSTRIES, STAGES, TIMELINES, labelOf } from "@/lib/schemas/startup";
import { formatDate, formatInr } from "@/lib/utils";

export default function Page() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <StartupDetailPage />
    </React.Suspense>
  );
}

const TABS = ["overview", "reports", "sharing", "feedback"];

function StartupDetailPage() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const qc = useQueryClient();
  const q = useStartup(id);
  const [editing, setEditing] = React.useState(false);
  const initialTab = params.get("tab") ?? "overview";
  const [tab, setTab] = React.useState(TABS.includes(initialTab) ? initialTab : "overview");

  if (q.isLoading) return <PageSkeleton />;
  if (q.error instanceof ApiError && q.error.status === 404) {
    return <EmptyState title="Startup not found" description="It may have been deleted." action={<Button asChild><Link href="/entrepreneur/startups">My startups</Link></Button>} />;
  }
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const s = q.data;
  const val = s.reports.validation;

  const rows: [string, string][] = [
    ["Industry", labelOf(INDUSTRIES, s.industry)],
    ["Stage", labelOf(STAGES, s.stage)],
    ["Business model", labelOf(BUSINESS_MODELS, s.business_model)],
    ["Target location", s.location],
    ["Estimated budget", formatInr(s.budget_inr)],
    ["Funding needed", formatInr(s.funding_needed_inr)],
    ["Team size", String(s.team_size)],
    ["Launch timeline", labelOf(TIMELINES, s.launch_timeline)],
  ];
  const long: [string, string | null][] = [
    ["Description", s.idea],
    ["Target customers", s.target_audience],
    ["Problem", s.problem],
    ["Solution", s.solution],
    ["Unique value proposition", s.unique_value_proposition],
    ["Revenue model", s.revenue_model],
    ["Available resources", s.available_resources],
    ["Evidence", s.evidence_notes],
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={s.name}
        description={`Added ${formatDate(s.created_at)} · Last updated ${formatDate(s.updated_at)}`}
        actions={
          <>
            <Button asChild variant="secondary"><Link href={`/entrepreneur/validation?startup=${s.id}`}><Sparkles className="h-4 w-4" /> {val ? "View validation" : "Validate"}</Link></Button>
            {!editing ? <Button variant="outline" onClick={() => setEditing(true)}><Pencil className="h-4 w-4" /> Edit</Button> : null}
          </>
        }
      />
      {s.is_demo ? <Badge variant="warning">Demo data</Badge> : null}
      {val?.is_stale ? (
        <StaleBanner action={<Button asChild size="sm" variant="outline"><Link href={`/entrepreneur/validation?startup=${s.id}`}>Open validation</Link></Button>} />
      ) : null}

      <Tabs value={tab} onValueChange={setTab}>
      <TabsList>
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="reports">Reports</TabsTrigger>
        <TabsTrigger value="sharing">Sharing</TabsTrigger>
        <TabsTrigger value="feedback">Feedback</TabsTrigger>
      </TabsList>
      <TabsContent value="reports"><ReportsHub startup={s} /></TabsContent>
      <TabsContent value="sharing"><SharingPanel startup={s} /></TabsContent>
      <TabsContent value="feedback"><FeedbackPanel startupId={s.id} canPost={false} /></TabsContent>
      <TabsContent value="overview">
      {editing ? (
        <Card className="p-5 sm:p-7">
          <StartupEditForm
            startup={s}
            onCancel={() => setEditing(false)}
            onSaved={(saved) => {
              qc.setQueryData(keys.startup(s.id), saved);
              void qc.invalidateQueries({ queryKey: ["startups"] });
              void qc.invalidateQueries({ queryKey: ["dashboard"] });
              setEditing(false);
            }}
          />
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_2fr]">
          <Card>
            <CardHeader><CardTitle>Overview</CardTitle></CardHeader>
            <CardContent>
              <dl className="space-y-2.5 text-sm">
                {rows.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs font-semibold text-muted-onblue">{k}</dt>
                    <dd className="font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent>
              <dl className="space-y-4 text-sm">
                {long.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs font-semibold text-muted-onblue">{k}</dt>
                    <dd className="mt-0.5 whitespace-pre-wrap break-words">{v || <span className="text-muted-onblue">Not provided</span>}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </div>
      )}
      </TabsContent>
      </Tabs>
    </div>
  );
}
