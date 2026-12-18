"use client";

import Link from "next/link";
import { Rocket } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DemoBadge } from "@/components/ai";
import { PageHeader } from "@/components/app/page-header";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/states";
import { api } from "@/lib/api";
import { BUSINESS_MODELS, INDUSTRIES, STAGES, labelOf } from "@/lib/schemas/startup";
import type { Paged, StartupSummary } from "@/lib/types";
import { formatDate } from "@/lib/utils";

type Item = StartupSummary & { mentorship_id: string; goal: string; accepted_at: string | null; shared_sections: string[] };

export default function AssignedStartupsPage() {
  const q = useQuery({ queryKey: ["mentor-startups"], queryFn: () => api.get<Paged<Item>>("/mentor/startups?limit=50") });
  return (
    <div>
      <PageHeader title="Assigned startups" description="Startups whose founders accepted you. You see the overview and the sections the founder shares." />
      {q.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2"><CardSkeleton /><CardSkeleton /></div>
      ) : q.isError || !q.data ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState icon={Rocket} title="No assigned startups yet" description="Accept a mentorship request to see a startup here." action={<Button asChild><Link href="/mentor/requests">Mentorship requests</Link></Button>} />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {q.data.items.map((s) => (
            <li key={s.id}>
              <Card className="flex h-full flex-col gap-3 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-bold">{s.name}</h3>
                  {s.is_demo ? <DemoBadge /> : null}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge>{labelOf(INDUSTRIES, s.industry)}</Badge>
                  <Badge variant="teal">{labelOf(STAGES, s.stage)}</Badge>
                  <Badge variant="outline">{labelOf(BUSINESS_MODELS, s.business_model)}</Badge>
                </div>
                <p className="text-sm"><span className="font-semibold">Founder&apos;s goal:</span> {s.goal}</p>
                <p className="text-xs text-muted-onblue">Accepted {formatDate(s.accepted_at)} · {s.shared_sections.length} section{s.shared_sections.length === 1 ? "" : "s"} shared</p>
                <div className="mt-auto"><Button asChild variant="secondary" className="w-full"><Link href={`/mentor/startups/${s.id}`}>Open startup</Link></Button></div>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
