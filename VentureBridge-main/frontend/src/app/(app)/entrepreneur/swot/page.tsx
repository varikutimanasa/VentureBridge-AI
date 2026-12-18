"use client";

import * as React from "react";
import { PageSkeleton } from "@/components/states";
import { QuadrantSwot } from "@/components/app/quadrant-swot";
import { ReportPage, ReportPanel } from "@/components/app/report-panel";

export default function Page() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <ReportPage title="SWOT Analysis" description="Strengths, weaknesses, opportunities and threats.">
        {(startupId) => (
          <ReportPanel
            kind="swot"
            startupId={startupId}
            generateLabel="Generate SWOT"
            intro="Generate a SWOT analysis with four quadrants, each point explained."
            downloadLabel="Download Report"
            pdfName="swot-report.pdf"
          >
            {(report) => <QuadrantSwot content={report.content} />}
          </ReportPanel>
        )}
      </ReportPage>
    </React.Suspense>
  );
}
