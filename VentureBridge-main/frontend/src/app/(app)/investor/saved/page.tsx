"use client";

import { Heart } from "lucide-react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { AiDisclaimer } from "@/components/ai";
import { PageHeader } from "@/components/app/page-header";
import { StartupCard } from "@/components/app/startup-card";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/states";
import { api } from "@/lib/api";
import { net } from "@/lib/network";
import type { DiscoverItem, Paged } from "@/lib/types";
import { useToggleSave } from "@/lib/use-network";

export default function SavedPage() {
  const toggle = useToggleSave();
  const q = useQuery({ queryKey: net.saved, queryFn: () => api.get<Paged<DiscoverItem>>("/saved-startups?limit=50") });
  return (
    <div>
      <PageHeader title="Saved startups" description="Startups you saved. A startup disappears from this list if its founder makes it private." />
      {q.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <CardSkeleton key={i} />)}</div>
      ) : q.isError || !q.data ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState icon={Heart} title="Nothing saved yet" description="Use the heart on a startup card to keep it here." action={<Button asChild><Link href="/investor/discover">Discover startups</Link></Button>} />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {q.data.items.map((it) => (
            <li key={it.id}><StartupCard item={it} saving={toggle.isPending} onToggleSave={() => toggle.mutate({ id: it.id, saved: true })} /></li>
          ))}
        </ul>
      )}
      <div className="mt-6"><AiDisclaimer /></div>
    </div>
  );
}
