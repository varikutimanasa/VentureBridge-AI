"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Lightbulb, Sparkles } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AiDisclaimer, GenerateButton } from "@/components/ai";
import { PageHeader } from "@/components/app/page-header";
import { StartupPicker } from "@/components/app/startup-picker";
import { ValidationView } from "@/components/app/validation-view";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { api, ApiError, errorMessage } from "@/lib/api";
import { keys, useStartups, useValidation } from "@/lib/queries";
import type { ValidationReport } from "@/lib/types";

function ValidationPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const qc = useQueryClient();
  const startups = useStartups();
  const autorun = params.get("autorun") === "1";
  const requested = params.get("startup");
  const items = startups.data?.items ?? [];
  const startupId = requested ?? items[0]?.id ?? null;
  const selected = items.find((s) => s.id === startupId);

  const report = useValidation(startupId);
  const notGenerated = report.error instanceof ApiError && report.error.code === "NOT_GENERATED";
  const notFound = report.error instanceof ApiError && report.error.status === 404;

  const generate = useMutation({
    mutationFn: () => api.post<ValidationReport>(`/startups/${startupId}/ai/validation`),
    onSuccess: (data) => {
      qc.setQueryData(keys.validation(startupId ?? ""), data);
      void qc.invalidateQueries({ queryKey: ["startups"] });
      void qc.invalidateQueries({ queryKey: ["startup", startupId] });
      void qc.invalidateQueries({ queryKey: keys.dashboard });
      toast.success("Analysis ready");
    },
    onError: (e) => {
      if (!(e instanceof ApiError && e.status === 429)) toast.error(errorMessage(e, "Generation failed."));
    },
  });

  // autorun=1 triggers generation once, then the parameter is removed from the URL.
  const ran = React.useRef(false);
  React.useEffect(() => {
    if (!autorun || ran.current || !startupId || report.isLoading) return;
    ran.current = true;
    const next = new URLSearchParams(params.toString());
    next.delete("autorun");
    router.replace(`${pathname}?${next.toString()}`);
    if (notGenerated) generate.mutate();
  }, [autorun, startupId, report.isLoading, notGenerated, generate, params, pathname, router]);

  const [downloading, setDownloading] = React.useState(false);
  async function download() {
    if (!startupId) return;
    setDownloading(true);
    try {
      await api.download(`/startups/${startupId}/reports/validation.pdf`, "validation-report.pdf");
    } catch (e) {
      toast.error(errorMessage(e, "Download failed."));
    } finally {
      setDownloading(false);
    }
  }

  if (startups.isLoading) return <PageSkeleton />;
  if (startups.isError) return <ErrorState onRetry={() => startups.refetch()} />;

  if (items.length === 0) {
    return (
      <div>
        <PageHeader title="AI Idea Validation" description="Score your idea across eight categories." />
        <EmptyState
          icon={Lightbulb}
          title="No startup to validate yet"
          description="Describe your idea first, then the analysis runs automatically."
          action={<Button asChild><Link href="/entrepreneur/startups/new">Validate New Idea</Link></Button>}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Idea Validation"
        description={selected ? `Analysis for ${selected.name}` : "Score your idea across eight categories."}
        actions={<Button asChild variant="outline"><Link href="/entrepreneur/startups/new">New idea</Link></Button>}
      />
      <StartupPicker
        startups={items}
        value={startupId}
        onChange={(id) => router.replace(`${pathname}?startup=${id}`)}
      />

      {report.isLoading || (generate.isPending && !report.data) ? (
        generate.isPending ? (
          <Card className="flex flex-col items-center gap-3 p-10 text-center" role="status">
            <Sparkles className="h-8 w-8 animate-pulse text-brand" aria-hidden />
            <p className="text-lg font-bold">Analyzing your startup idea...</p>
            <p className="max-w-md text-sm text-muted-onblue">This usually takes a few seconds. Please keep this page open.</p>
            <AiDisclaimer />
          </Card>
        ) : (
          <PageSkeleton />
        )
      ) : report.data ? (
        <>
          {generate.isError && !(generate.error instanceof ApiError && generate.error.status === 429) ? (
            <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              <AlertTriangle className="h-4 w-4" aria-hidden />
              <span className="flex-1">{errorMessage(generate.error, "Generation failed.")} Your earlier analysis is still shown below.</span>
              <Button size="sm" variant="outline" onClick={() => generate.mutate()}>Try again</Button>
            </div>
          ) : null}
          <ValidationView
            report={report.data}
            onRegenerate={() => generate.mutate()}
            regenerating={generate.isPending}
            regenError={generate.error}
            onDownload={() => void download()}
            downloading={downloading}
          />
        </>
      ) : notGenerated || generate.isError ? (
        <Card className="flex flex-col items-center gap-4 p-10 text-center">
          {generate.isError ? (
            <>
              <AlertTriangle className="h-8 w-8 text-danger" aria-hidden />
              <p className="text-lg font-bold">We couldn&apos;t generate the analysis</p>
              <p className="max-w-md text-sm text-muted-onblue">{errorMessage(generate.error, "Generation failed.")} Your startup is saved. You can try again.</p>
            </>
          ) : (
            <>
              <Sparkles className="h-8 w-8 text-brand" aria-hidden />
              <p className="text-lg font-bold">This startup has not been analyzed yet</p>
              <p className="max-w-md text-sm text-muted-onblue">Generate an eight-category validation with scores, risks and next steps.</p>
            </>
          )}
          <GenerateButton size="lg" onGenerate={() => generate.mutate()} loading={generate.isPending} error={generate.error}>
            {generate.isError ? "Try again" : "Generate validation"}
          </GenerateButton>
          <AiDisclaimer />
        </Card>
      ) : notFound ? (
        <EmptyState title="Startup not found" description="It may have been deleted." action={<Button asChild><Link href="/entrepreneur/startups">My startups</Link></Button>} />
      ) : (
        <ErrorState onRetry={() => report.refetch()} />
      )}
    </div>
  );
}

export default function Page() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <ValidationPage />
    </React.Suspense>
  );
}
