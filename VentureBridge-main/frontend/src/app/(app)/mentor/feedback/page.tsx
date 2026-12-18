"use client";

import * as React from "react";
import Link from "next/link";
import { MessageSquareText } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FeedbackPanel } from "@/components/app/feedback-panel";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { api } from "@/lib/api";
import type { Paged, StartupSummary } from "@/lib/types";

export default function MentorFeedbackPage() {
  const q = useQuery({ queryKey: ["mentor-startups"], queryFn: () => api.get<Paged<StartupSummary>>("/mentor/startups?limit=50") });
  const [chosen, setChosen] = React.useState<string | null>(null);
  if (q.isLoading) return <PageSkeleton />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const items = q.data.items;
  const id = chosen ?? items[0]?.id ?? null;
  return (
    <div>
      <PageHeader title="Feedback" description="Give feedback or guidance on a startup you mentor. The founder is notified." />
      {items.length === 0 || !id ? (
        <EmptyState icon={MessageSquareText} title="No assigned startups" description="You can give feedback once a founder accepts you as a mentor." action={<Button asChild><Link href="/mentor/requests">Mentorship requests</Link></Button>} />
      ) : (
        <div className="space-y-5">
          <div className="w-full max-w-xs">
            <label id="fb-startup-label" className="mb-1 block text-xs font-semibold text-muted-onblue">Startup</label>
            <Select value={id} onValueChange={setChosen}>
              <SelectTrigger aria-labelledby="fb-startup-label"><SelectValue /></SelectTrigger>
              <SelectContent>{items.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <FeedbackPanel key={id} startupId={id} canPost />
        </div>
      )}
    </div>
  );
}
