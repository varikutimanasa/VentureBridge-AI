"use client";

import * as React from "react";
import Link from "next/link";
import { Handshake } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AiDisclaimer } from "@/components/ai";
import { MatchBlock } from "@/components/app/match-block";
import { MentorshipList } from "@/components/app/mentorship-list";
import { PageHeader } from "@/components/app/page-header";
import { SessionsPanel } from "@/components/app/sessions-panel";
import { StartupPicker } from "@/components/app/startup-picker";
import { RequestStatusBadge } from "@/components/app/status-badge";
import { RequestDialog } from "@/components/forms/request-dialog";
import { CardSkeleton, EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { api } from "@/lib/api";
import { AVAILABILITY, FUNCTIONS, MATCH_LABEL_MENTOR, net } from "@/lib/network";
import { useStartups } from "@/lib/queries";
import { INDUSTRIES, STAGES, labelOf } from "@/lib/schemas/startup";
import type { MentorCardData, MentorshipItem, Paged } from "@/lib/types";

function MentorCard({ m, startupId, mentorship }: { m: MentorCardData; startupId: string; mentorship?: MentorshipItem }) {
  const qc = useQueryClient();
  const closed = m.availability === "closed";
  const open = !mentorship || ["declined", "withdrawn", "ended"].includes(mentorship.status);
  async function request(goal: string) {
    await api.post("/mentorships", { startup_id: startupId, mentor_id: m.id, goal });
    toast.success("Mentorship request sent");
    void qc.invalidateQueries({ queryKey: net.mentorships });
  }
  return (
    <Card className="flex h-full flex-col gap-3 p-5">
      <div>
        <h3 className="text-lg font-bold">{m.full_name}</h3>
        <p className="text-sm text-muted-onblue">{m.headline}</p>
      </div>
      {m.bio ? <p className="line-clamp-3 text-sm">{m.bio}</p> : null}
      <div className="flex flex-wrap gap-1.5">
        {m.specializations.map((s) => <Badge key={s} variant="teal">{labelOf(FUNCTIONS, s)}</Badge>)}
        {m.industries.map((s) => <Badge key={s}>{labelOf(INDUSTRIES, s)}</Badge>)}
        {m.stages.map((s) => <Badge key={s} variant="outline">{labelOf(STAGES, s)}</Badge>)}
      </div>
      <p className="text-sm"><span className="font-semibold">Experience:</span> {m.years_experience} years · <span className="font-semibold">Availability:</span> {labelOf(AVAILABILITY, m.availability)}</p>
      <MatchBlock pct={m.match_pct} label={m.match_label ?? MATCH_LABEL_MENTOR} compact emptyText="Choose a startup to see how well this mentor fits." />
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
        {mentorship ? <RequestStatusBadge status={mentorship.status} /> : null}
        {open ? (
          <RequestDialog
            trigger={<Button disabled={closed}>{mentorship ? "Request again" : "Request mentorship"}</Button>}
            title={`Ask ${m.full_name} to mentor you`}
            description="Describe what you want help with. Before accepting, the mentor only sees your startup name, industry, stage and this goal."
            fieldLabel="Your goal"
            placeholder="For example: validate pricing and plan the first 100 customers."
            submitLabel="Send request"
            onSubmit={request}
            disabled={closed}
          />
        ) : null}
        {closed ? <span className="text-xs text-muted-onblue">Not accepting new mentees</span> : null}
      </div>
    </Card>
  );
}

function Directory() {
  const startups = useStartups();
  const [chosen, setChosen] = React.useState<string | null>(null);
  const [fn, setFn] = React.useState("all");
  const [industry, setIndustry] = React.useState("all");
  const [closed, setClosed] = React.useState(false);
  const items = startups.data?.items ?? [];
  const sid = chosen ?? items[0]?.id ?? null;

  const qs = new URLSearchParams({ limit: "50" });
  if (sid) qs.set("startup_id", sid);
  if (fn !== "all") qs.append("specialization", fn);
  if (industry !== "all") qs.append("industry", industry);
  if (closed) qs.set("include_closed", "true");
  const mentors = useQuery({
    queryKey: ["mentors", qs.toString()],
    queryFn: () => api.get<Paged<MentorCardData>>(`/mentors?${qs}`),
    enabled: !startups.isLoading,
  });
  const ms = useQuery({ queryKey: net.mentorships, queryFn: () => api.get<Paged<MentorshipItem>>("/mentorships?limit=50") });
  const byPair = new Map((ms.data?.items ?? []).map((m) => [`${m.startup_id}:${m.counterpart?.id}`, m]));

  if (startups.isLoading) return <PageSkeleton />;
  if (startups.isError) return <ErrorState onRetry={() => startups.refetch()} />;
  if (items.length === 0) {
    return <EmptyState icon={Handshake} title="Add a startup first" description="Mentors are matched against one of your startups." action={<Button asChild><Link href="/entrepreneur/startups/new">Validate New Idea</Link></Button>} />;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <StartupPicker startups={items} value={sid} onChange={setChosen} />
        <div className="min-w-[10rem]">
          <label className="mb-1 block text-xs font-semibold text-muted-onblue">Function</label>
          <Select value={fn} onValueChange={setFn}>
            <SelectTrigger aria-label="Function"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All</SelectItem>{FUNCTIONS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="min-w-[10rem]">
          <label className="mb-1 block text-xs font-semibold text-muted-onblue">Industry</label>
          <Select value={industry} onValueChange={setIndustry}>
            <SelectTrigger aria-label="Industry"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">All</SelectItem>{INDUSTRIES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <label className="flex items-center gap-2 pb-2 text-sm font-semibold">
          <Checkbox checked={closed} onCheckedChange={(v) => setClosed(v === true)} aria-label="Include mentors who are not accepting new mentees" /> Include closed
        </label>
      </div>
      {mentors.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>
      ) : mentors.isError || !mentors.data ? (
        <ErrorState onRetry={() => mentors.refetch()} />
      ) : mentors.data.items.length === 0 ? (
        <EmptyState icon={Handshake} title="No mentors match" description="Try another function or industry, or include mentors who are not accepting new mentees." />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {mentors.data.items.map((m) => (
            <li key={m.id}><MentorCard m={m} startupId={sid!} mentorship={byPair.get(`${sid}:${m.id}`)} /></li>
          ))}
        </ul>
      )}
      <div className="space-y-1">
        <AiDisclaimer />
        <p className="text-xs text-muted-onblue">{MATCH_LABEL_MENTOR}</p>
      </div>
    </div>
  );
}

export default function MentorsPage() {
  return (
    <div>
      <PageHeader title="Mentor Connect" description="Find a mentor, track your requests and manage sessions. A mentor sees your startup only after accepting your request, and never your email." />
      <Tabs defaultValue="directory">
        <TabsList>
          <TabsTrigger value="directory">Find mentors</TabsTrigger>
          <TabsTrigger value="mine">My mentorships</TabsTrigger>
          <TabsTrigger value="sessions">Sessions</TabsTrigger>
        </TabsList>
        <TabsContent value="directory"><Directory /></TabsContent>
        <TabsContent value="mine"><MentorshipList role="entrepreneur" /></TabsContent>
        <TabsContent value="sessions"><SessionsPanel role="entrepreneur" /></TabsContent>
      </Tabs>
    </div>
  );
}
