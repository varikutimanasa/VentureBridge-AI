"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { api } from "@/lib/api";
import type { NotificationItem, Paged } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";

export default function NotificationsPage() {
  const qc = useQueryClient();
  const router = useRouter();
  const [unreadOnly, setUnreadOnly] = React.useState(false);
  const q = useQuery({
    queryKey: ["notifications", "page", unreadOnly],
    queryFn: () => api.get<Paged<NotificationItem>>(`/notifications?limit=50${unreadOnly ? "&unread_only=true" : ""}`),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: ["notifications"] });
  const markAll = useMutation({ mutationFn: () => api.post("/notifications/read-all"), onSuccess: refresh });
  const markOne = useMutation({ mutationFn: (id: string) => api.post(`/notifications/${id}/read`), onSuccess: refresh });

  function open(n: NotificationItem) {
    if (!n.read_at) markOne.mutate(n.id);
    if (n.link) router.push(n.link);
  }

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Updates about your account and analyses."
        actions={<Button variant="outline" onClick={() => markAll.mutate()} loading={markAll.isPending}>Mark all read</Button>}
      />
      <div className="mb-4 flex items-center gap-2">
        <Switch id="unread-only" checked={unreadOnly} onCheckedChange={setUnreadOnly} />
        <Label htmlFor="unread-only">Unread only</Label>
      </div>
      {q.isLoading ? (
        <PageSkeleton />
      ) : q.isError || !q.data ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState icon={Bell} title={unreadOnly ? "No unread notifications" : "No notifications yet"} description="Account and analysis updates appear here." />
      ) : (
        <Card>
          <ul className="divide-y divide-line">
            {q.data.items.map((n) => (
              <li key={n.id}>
                <button type="button" onClick={() => open(n)} className="flex w-full gap-3 px-5 py-4 text-left hover:bg-surface">
                  <span className={cn("mt-2 h-2 w-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-brand")} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className={cn("block text-sm", n.read_at ? "font-medium" : "font-bold")}>{n.title}</span>
                    <span className="block text-sm text-muted-onblue">{n.body}</span>
                    <span className="mt-0.5 block text-xs text-muted">{formatDateTime(n.created_at)}{n.read_at ? "" : " · Unread"}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
