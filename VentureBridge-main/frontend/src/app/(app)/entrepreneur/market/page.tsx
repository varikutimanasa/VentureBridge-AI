"use client";

import * as React from "react";
import { PageSkeleton } from "@/components/states";
import { MarketView } from "@/components/app/market-view";
import { ReportPage, ReportPanel } from "@/components/app/report-panel";

export default function Page() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <ReportPage title="Market Analysis" description="Target market, demand, trends and market size, all labelled by how well supported they are.">
        {(startupId) => (
          <ReportPanel
            kind="market"
            startupId={startupId}
            generateLabel="Generate market analysis"
            intro="Generate a market analysis. No external sources are consulted, so every figure is an AI estimate."
            downloadLabel="Download Report"
            pdfName="market-report.pdf"
          >
            {(report) => <MarketView content={report.content} />}
          </ReportPanel>
        )}
      </ReportPage>
    </React.Suspense>
  );
}
