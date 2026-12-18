"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, FlaskConical, Info, RefreshCw, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, type ButtonProps } from "@/components/ui/button";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { AI_DISCLAIMER } from "@/lib/constants";
import { humanize } from "@/lib/utils";
import { cn } from "@/lib/utils";
import { ApiError } from "@/lib/api";
import type { Methodology } from "@/lib/types";

export function AiDisclaimer({ className }: { className?: string }) {
  return (
    <p className={cn("flex items-center gap-1.5 text-xs font-medium text-muted-onblue", className)}>
      <Info className="h-3.5 w-3.5 shrink-0" aria-hidden />
      {AI_DISCLAIMER}
    </p>
  );
}

export function MockBanner({ className }: { className?: string }) {
  return (
    <div role="note" className={cn("flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-100 px-3.5 py-2.5 text-sm text-navy", className)}>
      <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden />
      <p>
        <strong>Demo output.</strong> This result was generated from a built-in template, not by the live AI model, so it
        is an illustration rather than an analysis of your market. Regenerate it to get a live AI analysis.
      </p>
    </div>
  );
}

export function StaleBanner({ className, action }: { className?: string; action?: React.ReactNode }) {
  return (
    <div role="status" className={cn("flex flex-wrap items-center gap-2 rounded-xl border border-amber-300 bg-amber-100 px-3.5 py-2.5 text-sm text-navy", className)}>
      <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden />
      <p className="flex-1">You changed this startup after the analysis was generated. Regenerate it to match your latest inputs.</p>
      {action}
    </div>
  );
}

export function DemoBadge({ label = "Demo data", className }: { label?: string; className?: string }) {
  return (
    <Badge variant="warning" className={className}>
      {label}
    </Badge>
  );
}

const CHIPS = {
  founder_provided: { label: "Founder-provided", variant: "success" as const },
  ai_assumption: { label: "AI assumption", variant: "default" as const },
  ai_estimate: { label: "AI estimate", variant: "default" as const },
  missing: { label: "Missing information", variant: "warning" as const },
  missing_information: { label: "Missing information", variant: "warning" as const },
};

export function DataStatusChip({ status, className }: { status: keyof typeof CHIPS; className?: string }) {
  const c = CHIPS[status];
  return (
    <Badge variant={c.variant} className={className}>
      {c.label}
    </Badge>
  );
}

/** Generate button with a Retry-After countdown after a 429. */
export function GenerateButton({
  onGenerate,
  loading,
  error,
  children,
  ...props
}: Omit<ButtonProps, "onClick"> & { onGenerate: () => void; loading?: boolean; error?: unknown }) {
  const [wait, setWait] = React.useState(0);
  React.useEffect(() => {
    if (error instanceof ApiError && error.status === 429) setWait(error.retryAfter ?? 30);
  }, [error]);
  React.useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  return (
    <Button onClick={onGenerate} loading={loading} disabled={props.disabled || wait > 0} {...props}>
      {!loading && wait === 0 ? <Sparkles className="h-4 w-4" aria-hidden /> : null}
      {wait > 0 ? `Try again in ${wait}s` : loading ? "Generating..." : children}
    </Button>
  );
}

export function RegenerateIcon() {
  return <RefreshCw className="h-4 w-4" aria-hidden />;
}

export function MethodologyPanel({ methodology }: { methodology: Methodology | null }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-5" aria-labelledby="method-title">
      <h3 id="method-title" className="text-base font-bold">
        How this score is calculated
      </h3>
      <p className="mt-1 text-sm text-muted-onblue">
        An AI model rates eight categories from 0 to 10 using only what you entered. Each category has a fixed weight.
        The overall score is the weighted sum, rounded half-up. It is an estimate of how well-formed the idea looks on
        paper. It does not predict whether a startup will succeed.
      </p>
      {methodology ? (
        <>
          <ul className="mt-3 grid gap-1 text-sm sm:grid-cols-2">
            {Object.entries(methodology.weights).map(([k, w]) => (
              <li key={k} className="flex justify-between rounded-lg bg-white px-3 py-1.5">
                <span>{humanize(k)}</span>
                <span className="font-semibold">{w}%</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-onblue">{methodology.formula}</p>
        </>
      ) : null}
      <p className="mt-2 text-xs text-muted-onblue">
        &quot;Founder-provided&quot; means the rating rests on facts you entered. &quot;AI assumption&quot; means the
        model filled a gap, so please verify it.
      </p>
    </section>
  );
}

export function ScoreRing({ value, max = 100, size = 168, label = "Overall score" }: { value: number; max?: number; size?: number; label?: string }) {
  const reduce = useReducedMotion();
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(1, value / max));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${value} out of ${max}`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#E2E8F0" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="#2563EB"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: reduce ? c * (1 - pct) : c }}
          animate={{ strokeDashoffset: c * (1 - pct) }}
          transition={{ duration: reduce ? 0 : 0.9, ease: "easeOut" }}
        />
      </svg>
      <div className="absolute text-center">
        <div className="text-3xl font-extrabold leading-none text-ink">
          {value}
          <span className="text-base font-semibold text-muted-onblue">/{max}</span>
        </div>
        <div className="mt-1 text-xs font-semibold text-muted-onblue">{label}</div>
      </div>
    </div>
  );
}

export function ExpandableRationale({ items }: { items: { key: string; label: string; score: number; rationale: string; basis: "founder_provided" | "ai_assumption" }[] }) {
  return (
    <Accordion type="multiple" className="rounded-2xl border border-line bg-white px-4">
      {items.map((it) => (
        <AccordionItem key={it.key} value={it.key}>
          <AccordionTrigger>
            <span className="flex flex-1 flex-wrap items-center gap-2">
              <span>{it.label}</span>
              <span className="text-sm font-semibold text-brand">{it.score}/10</span>
              <DataStatusChip status={it.basis} />
            </span>
          </AccordionTrigger>
          <AccordionContent>{it.rationale}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
