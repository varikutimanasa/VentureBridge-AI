"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { PageSkeleton } from "@/components/states";
import { CostView, PlanView, planEditCount } from "@/components/app/plan-view";
import { ReportPage, ReportPanel } from "@/components/app/report-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function Page() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <BusinessPlanPage />
    </React.Suspense>
  );
}

/** ?tab=cost opens the cost estimate tab (the reports hub links its Cost Estimate card here). */
function BusinessPlanPage() {
  const initialTab = useSearchParams().get("tab") === "cost" ? "cost" : "plan";
  return (
      <ReportPage title="Business Plan" description="A 13-section plan you can edit, plus a cost estimate.">
        {(startupId) => (
          <Tabs defaultValue={initialTab}>
            <TabsList>
              <TabsTrigger value="plan">Business plan</TabsTrigger>
              <TabsTrigger value="cost">Cost estimate</TabsTrigger>
            </TabsList>
            <TabsContent value="plan">
              <ReportPanel
                kind="business_plan"
                startupId={startupId}
                generateLabel="Generate business plan"
                intro="Generate a 13-section business plan with a three-year projection. If you have a cost estimate, the plan uses its totals."
                downloadLabel="Download PDF"
                pdfName="business-plan.pdf"
                confirmRegenerate={(r) => {
                  const n = planEditCount(r);
                  return n > 0 ? `You edited ${n} section${n === 1 ? "" : "s"}. Regenerating replaces the whole plan and removes those edits.` : null;
                }}
              >
                {(report) => <PlanView startupId={startupId} report={report} />}
              </ReportPanel>
            </TabsContent>
            <TabsContent value="cost">
              <ReportPanel
                kind="cost"
                startupId={startupId}
                generateLabel="Generate cost estimate"
                intro="Generate a first-year cost estimate and see how it compares with your budget."
                downloadLabel="Download PDF"
                pdfName="cost-estimate.pdf"
              >
                {(report) => <CostView report={report} />}
              </ReportPanel>
            </TabsContent>
          </Tabs>
        )}
      </ReportPage>
  );
}
