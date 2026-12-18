"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Download, Lightbulb, RefreshCw, Sparkles } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AiDisclaimer, GenerateButton, MockBanner, StaleBanner } from "@/components/ai";
import { PageHeader } from "@/components/app/page-header";
import { StartupPicker } from "@/components/app/startup-picker";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { api, ApiError, errorMessage } from "@/lib/api";
import { keys, reportKey, useReport, useStartups } from "@/lib/queries";
import type { ReportTypes } from "@/lib/types";

/** Page frame shared by the Phase 2 pages: startup picker (?startup=<id>), empty state, header. */
export function ReportPage({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: (startupId: string, startupName: string) => React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const startups = useStartups();
  const items = startups.data?.items ?? [];
  const requested = params.get("startup");
  // Default: the most recently updated startup.
  const latest = [...items].sort((a, b) => b.updated_at.localeCompare(a.updated_at))[0];
  const startupId = requested && items.some((s) => s.id === requested) ? requested : (latest?.id ?? null);
  const selected = items.find((s) => s.id === startupId);

  if (startups.isLoading) return <PageSkeleton />;
  if (startups.isError) return <ErrorState onRetry={() => startups.refetch()} />;
  if (items.length === 0 || !startupId || !selected) {
    return (
      <div>
        <PageHeader title={title} description={description} />
        <EmptyState
          icon={Lightbulb}
          title="No startup yet"
          description="Describe your idea first. Then this analysis can be generated for it."
          action={<Button asChild><Link href="/entrepreneur/startups/new">Validate New Idea</Link></Button>}
        />
        <AiDisclaimer className="mt-4 justify-center" />
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <PageHeader title={title} description={`${description} Startup: ${selected.name}`} />
      <StartupPicker startups={items} value={startupId} onChange={(id) => router.replace(`${pathname}?startup=${id}`)} />
      {children(startupId, selected.name)}
    </div>
  );
}

interface PanelProps<K extends keyof ReportTypes> {
  kind: K;
  startupId: string;
  /** Button and card wording. */
  generateLabel: string;
  intro: string;
  downloadLabel?: string;
  pdfName: string;
  /** Return a message when regenerating needs explicit confirmation (for example the plan has edits). */
  confirmRegenerate?: (report: ReportTypes[K]) => string | null;
  children: (report: ReportTypes[K]) => React.ReactNode;
}

export function ReportPanel<K extends keyof ReportTypes>({
  kind,
  startupId,
  generateLabel,
  intro,
  downloadLabel = "Download Report",
  pdfName,
  confirmRegenerate,
  children,
}: PanelProps<K>) {
  const qc = useQueryClient();
  const report = useReport(kind, startupId);
  const notGenerated = report.error instanceof ApiError && report.error.code === "NOT_GENERATED";
  const notFound = report.error instanceof ApiError && report.error.status === 404;
  const [confirm, setConfirm] = React.useState<string | null>(null);
  const [downloading, setDownloading] = React.useState(false);

  const generate = useMutation({
    mutationFn: (confirmOverwrite: boolean) =>
      api.post<ReportTypes[K]>(`/startups/${startupId}/ai/${kind}${confirmOverwrite ? "?confirm_overwrite=true" : ""}`),
    onSuccess: (data) => {
      qc.setQueryData(reportKey(kind, startupId), data);
      void qc.invalidateQueries({ queryKey: ["startups"] });
      void qc.invalidateQueries({ queryKey: keys.startup(startupId) });
      void qc.invalidateQueries({ queryKey: keys.dashboard });
      toast.success("Analysis ready");
    },
    onError: (e) => {
      if (!(e instanceof ApiError && e.status === 429)) toast.error(errorMessage(e, "Generation failed."));
    },
  });

  function regenerate() {
    const msg = report.data && confirmRegenerate ? confirmRegenerate(report.data) : null;
    if (msg) setConfirm(msg);
    else generate.mutate(false);
  }

  async function download() {
    setDownloading(true);
    try {
      await api.download(`/startups/${startupId}/reports/${kind}.pdf`, pdfName);
    } catch (e) {
      toast.error(errorMessage(e, "Download failed."));
    } finally {
      setDownloading(false);
    }
  }

  const regenerateButton = (variant: "outline" | "default" = "outline", size: "sm" | "default" = "default") => (
    <GenerateButton variant={variant} size={size} onGenerate={regenerate} loading={generate.isPending} error={generate.error}>
      <RefreshCw className="h-4 w-4" aria-hidden /> Regenerate
    </GenerateButton>
  );

  if (report.isLoading) return <PageSkeleton />;

  if (generate.isPending && !report.data) {
    return (
      <Card className="flex flex-col items-center gap-3 p-10 text-center" role="status">
        <Sparkles className="h-8 w-8 animate-pulse text-brand" aria-hidden />
        <p className="text-lg font-bold">Generating...</p>
        <p className="max-w-md text-sm text-muted-onblue">This usually takes a few seconds. Please keep this page open.</p>
        <AiDisclaimer />
      </Card>
    );
  }

  if (report.data) {
    const r = report.data;
    return (
      <div className="space-y-6">
        {r.is_mock ? <MockBanner /> : null}
        {r.is_stale ? <StaleBanner action={regenerateButton("outline", "sm")} /> : null}
        {generate.isError && !(generate.error instanceof ApiError && generate.error.status === 429) ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertTriangle className="h-4 w-4" aria-hidden />
            <span className="flex-1">{errorMessage(generate.error, "Generation failed.")} Your earlier output is still shown below.</span>
            <Button size="sm" variant="outline" onClick={regenerate}>Try again</Button>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <AiDisclaimer />
          <div className="flex flex-wrap gap-2">
            {regenerateButton()}
            <Button onClick={() => void download()} loading={downloading}>
              <Download className="h-4 w-4" aria-hidden /> {downloadLabel}
            </Button>
          </div>
        </div>
        {children(r)}
        <Dialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Replace your saved changes?</DialogTitle>
              <DialogDescription>{confirm}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirm(null)}>Keep what I have</Button>
              <Button
                variant="destructive"
                onClick={() => {
                  setConfirm(null);
                  generate.mutate(true);
                }}
              >
                Regenerate and replace
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  if (notGenerated || generate.isError) {
    return (
      <Card className="flex flex-col items-center gap-4 p-10 text-center">
        {generate.isError ? (
          <>
            <AlertTriangle className="h-8 w-8 text-danger" aria-hidden />
            <p className="text-lg font-bold">We couldn&apos;t generate this</p>
            <p className="max-w-md text-sm text-muted-onblue">{errorMessage(generate.error, "Generation failed.")} Your startup is saved. You can try again.</p>
          </>
        ) : (
          <>
            <Sparkles className="h-8 w-8 text-brand" aria-hidden />
            <p className="text-lg font-bold">Not generated yet</p>
            <p className="max-w-md text-sm text-muted-onblue">{intro}</p>
          </>
        )}
        <GenerateButton size="lg" onGenerate={() => generate.mutate(false)} loading={generate.isPending} error={generate.error}>
          {generate.isError ? "Try again" : generateLabel}
        </GenerateButton>
        <AiDisclaimer />
      </Card>
    );
  }

  if (notFound) {
    return <EmptyState title="Startup not found" description="It may have been deleted." action={<Button asChild><Link href="/entrepreneur/startups">My startups</Link></Button>} />;
  }
  return <ErrorState onRetry={() => report.refetch()} />;
}
