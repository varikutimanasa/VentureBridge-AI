import * as React from "react";
import { AlertTriangle, Clock, Inbox } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function PageSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-label="Loading">
      <Skeleton className="h-9 w-2/3 max-w-md" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <Card className={cn("space-y-3 p-5", className)} role="status" aria-label="Loading">
      <Skeleton className="h-5 w-1/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-4 w-2/3" />
    </Card>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center gap-3 rounded-2xl border border-dashed border-line bg-surface px-6 py-10 text-center", className)}>
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-softblue text-brand">
        <Icon className="h-6 w-6" />
      </span>
      <h3 className="text-base font-bold text-ink">{title}</h3>
      {description ? <p className="max-w-md text-sm text-muted-onblue">{description}</p> : null}
      {action}
    </div>
  );
}

export function ErrorState({
  message = "We couldn't load this. Please try again.",
  onRetry,
  className,
}: {
  message?: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div role="alert" className={cn("flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-6 py-8 text-center", className)}>
      <AlertTriangle className="h-6 w-6 text-danger" aria-hidden />
      <p className="max-w-md text-sm font-medium text-red-700">{message}</p>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  );
}

/** Honest "available in a later phase" card for features not built yet. */
export function UnavailablePhase({
  title = "Available in a later phase",
  description = "This part of VentureBridge AI is not built yet. Nothing here is a live result.",
  phase,
  className,
}: {
  title?: string;
  description?: string;
  phase?: number;
  className?: string;
}) {
  return (
    <div className={cn("flex items-start gap-3 rounded-2xl border border-line bg-surface p-5", className)}>
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-muted shadow-soft">
        <Clock className="h-4 w-4" aria-hidden />
      </span>
      <div>
        <p className="text-sm font-bold text-ink">
          {title}
          {phase ? ` (Phase ${phase})` : ""}
        </p>
        <p className="mt-0.5 text-sm text-muted-onblue">{description}</p>
      </div>
    </div>
  );
}
