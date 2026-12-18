"use client";

import * as React from "react";
import { AlertTriangle, Compass } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageSkeleton } from "@/components/states";
import { CompareTable } from "@/components/app/compare-table";
import { ReportPage, ReportPanel } from "@/components/app/report-panel";

export default function Page() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <ReportPage title="Competitor Analysis" description="The kinds of competitors you may face and where the gaps are.">
        {(startupId) => (
          <ReportPanel
            kind="competitors"
            startupId={startupId}
            generateLabel="Generate competitor analysis"
            intro="Generate a comparison of competitor types. It names no companies and gives no competitor figures."
            downloadLabel="Download Report"
            pdfName="competitors-report.pdf"
          >
            {(report) => (
              <div className="space-y-6">
                <div role="note" className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-100 px-3.5 py-2.5 text-sm text-navy">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
                  <p><strong>Verify before relying on this.</strong> {report.content.verification_notice}</p>
                </div>
                <CompareTable rows={report.content.competitors} />
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base"><Compass className="h-5 w-5 text-teal-text" aria-hidden /> White space opportunities</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ul className="list-disc space-y-1.5 pl-5 text-sm">{report.content.white_space.map((t, i) => <li key={i}>{t}</li>)}</ul>
                  </CardContent>
                </Card>
              </div>
            )}
          </ReportPanel>
        )}
      </ReportPage>
    </React.Suspense>
  );
}
