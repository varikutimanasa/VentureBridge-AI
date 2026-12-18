"use client";

import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Rocket } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AiDisclaimer } from "@/components/ai";
import { FeedbackPanel } from "@/components/app/feedback-panel";
import { PageHeader } from "@/components/app/page-header";
import { SharedStartupCard } from "@/components/app/shared-view";
import { RoadmapView } from "@/components/app/roadmap";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { api, ApiError } from "@/lib/api";
import type { SharedStartupData } from "@/lib/types";

export default function AssignedStartupPage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({
    queryKey: ["mentor-startup", id],
    queryFn: () => api.get<{ startup: SharedStartupData; mentorship_id: string; goal: string }>(`/mentor/startups/${id}`),
    retry: false,
  });
  if (q.isLoading) return <PageSkeleton />;
  if (q.error instanceof ApiError && q.error.status === 404) {
    return (
      <EmptyState
        icon={Rocket}
        title="This startup is not available"
        description="You can only open startups of mentorships that are currently accepted."
        action={<Button asChild><Link href="/mentor/startups">Assigned startups</Link></Button>}
      />
    );
  }
  if (q.isError || !q.data) return <ErrorState onRetry={() => q.refetch()} />;
  const d = q.data;
  return (
    <div className="space-y-5">
      <Button asChild variant="ghost" size="sm"><Link href="/mentor/startups"><ArrowLeft className="h-4 w-4" /> Assigned startups</Link></Button>
      <PageHeader title={d.startup.name} description={`Founder's goal: ${d.goal}`} />
      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="feedback">Feedback</TabsTrigger>
          <TabsTrigger value="roadmap">Roadmap</TabsTrigger>
        </TabsList>
        <TabsContent value="overview"><SharedStartupCard view={d.startup} mode="mentor" /></TabsContent>
        <TabsContent value="feedback"><FeedbackPanel startupId={id} canPost /></TabsContent>
        <TabsContent value="roadmap">
          <p className="mb-3 text-sm text-muted-onblue">As an accepted mentor you can update milestone status, dates and tasks. Only the founder can generate or regenerate the roadmap.</p>
          <RoadmapView startupId={id} canGenerate={false} />
        </TabsContent>
      </Tabs>
      <AiDisclaimer />
    </div>
  );
}
