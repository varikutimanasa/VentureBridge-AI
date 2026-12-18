import * as React from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function MetricCard({
  label,
  value,
  icon: Icon,
  tone = "blue",
  unavailable,
}: {
  label: string;
  value: number | null;
  icon: React.ComponentType<{ className?: string }>;
  tone?: "blue" | "teal";
  unavailable?: boolean;
}) {
  return (
    <Card className="flex items-center gap-4 p-5">
      <span className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-xl", tone === "blue" ? "bg-softblue text-brand" : "bg-softteal text-teal-text")}>
        <Icon className="h-6 w-6" />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-semibold text-muted-onblue">{label}</p>
        {value === null || unavailable ? (
          <p className="mt-0.5 text-sm font-semibold text-muted-onblue">Available in a later phase</p>
        ) : (
          <p className="text-3xl font-extrabold leading-tight text-ink">{value}</p>
        )}
      </div>
    </Card>
  );
}
