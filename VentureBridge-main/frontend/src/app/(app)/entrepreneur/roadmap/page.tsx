"use client";

import * as React from "react";
import { PageSkeleton } from "@/components/states";
import { ReportPage } from "@/components/app/report-panel";
import { RoadmapView } from "@/components/app/roadmap";

export default function Page() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <ReportPage title="Startup Roadmap" description="Eight stages from idea validation to investor preparation, with milestones and task checklists.">
        {(startupId) => <RoadmapView key={startupId} startupId={startupId} canGenerate />}
      </ReportPage>
    </React.Suspense>
  );
}
