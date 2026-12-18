"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { MessageThread } from "@/components/app/message-thread";
import { PageHeader } from "@/components/app/page-header";
import { ThreadList } from "@/components/app/thread-list";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { api } from "@/lib/api";
import { net } from "@/lib/network";
import type { Paged, ThreadItem } from "@/lib/types";
import { MessageSquare } from "lucide-react";

export default function Page() {
  return (
    <React.Suspense fallback={<PageSkeleton />}>
      <MessagesPage />
    </React.Suspense>
  );
}

function MessagesPage() {
  const router = useRouter();
  const params = useSearchParams();
  const selected = params.get("with");
  const q = useQuery({
    queryKey: net.threads,
    queryFn: () => api.get<Paged<ThreadItem>>("/messages/threads"),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  function select(id: string) {
    router.replace(`/messages?with=${id}`);
  }

  return (
    <div>
      <PageHeader title="Messages" description="Messages are plain text and stay inside VentureBridge AI. Nobody's email address is shown here." />
      {q.isLoading ? (
        <PageSkeleton />
      ) : q.isError || !q.data ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[22rem_1fr]">
          <ThreadList threads={q.data.items} selectedId={selected} onSelect={select} />
          <div>
            {selected ? (
              <MessageThread key={selected} userId={selected} />
            ) : (
              <EmptyState icon={MessageSquare} title="Choose a conversation" description="Pick a conversation on the left to read it and reply." />
            )}
          </div>
        </div>
      )}
    </div>
  );
}
