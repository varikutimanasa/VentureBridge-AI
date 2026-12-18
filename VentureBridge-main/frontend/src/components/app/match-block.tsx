import { Badge } from "@/components/ui/badge";

/** Deterministic compatibility percentage with its reasons and the exact "not a prediction" label. */
export function MatchBlock({
  pct,
  reasons,
  label,
  compact,
  emptyText = "No match percentage yet. Complete your investment interests to improve matching.",
}: {
  pct: number | null;
  reasons?: string[] | null;
  label: string;
  compact?: boolean;
  emptyText?: string;
}) {
  if (pct === null) {
    return <p className="rounded-xl bg-surface p-3 text-xs text-muted-onblue">{emptyText}</p>;
  }
  return (
    <div className="rounded-xl bg-softblue p-3">
      <div className="flex items-center gap-2">
        <Badge variant="default" className="bg-white text-sm text-brand-dark">{pct}% match</Badge>
      </div>
      {!compact && reasons && reasons.length > 0 ? (
        <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-ink">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>
      ) : null}
      <p className="mt-2 text-xs text-muted-onblue">{label}</p>
    </div>
  );
}
