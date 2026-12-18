"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { api } from "@/lib/api";
import type { NotificationItem, Paged } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export function NotificationBell() {
  const qc = useQueryClient();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const count = useQuery({
    queryKey: ["notifications", "count"],
    queryFn: () => api.get<{ count: number }>("/notifications/unread-count"),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
  const list = useQuery({
    queryKey: ["notifications", "latest"],
    queryFn: () => api.get<Paged<NotificationItem>>("/notifications?limit=8"),
    enabled: open,
  });
  const markAll = useMutation({
    mutationFn: () => api.post("/notifications/read-all"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const markOne = useMutation({
    mutationFn: (id: string) => api.post(`/notifications/${id}/read`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notifications"] }),
  });
  const unread = count.data?.count ?? 0;

  function openItem(n: NotificationItem) {
    if (!n.read_at) markOne.mutate(n.id);
    setOpen(false);
    if (n.link) router.push(n.link);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}>
          <Bell className="h-5 w-5" />
          {unread > 0 ? (
            <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] max-w-[calc(100vw-1.5rem)] p-0">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="text-sm font-bold">Notifications</p>
          <button
            type="button"
            className="text-xs font-semibold text-brand hover:underline disabled:text-muted disabled:no-underline"
            onClick={() => markAll.mutate()}
            disabled={unread === 0 || markAll.isPending}
          >
            Mark all read
          </button>
        </div>
        <div className="max-h-80 overflow-y-auto">
          {list.isLoading ? (
            <p className="px-4 py-6 text-center text-sm text-muted-onblue">Loading...</p>
          ) : list.isError ? (
            <p className="px-4 py-6 text-center text-sm text-red-700">Couldn&apos;t load notifications.</p>
          ) : list.data && list.data.items.length > 0 ? (
            <ul>
              {list.data.items.map((n) => (
                <li key={n.id} className="border-b border-line last:border-0">
                  <button type="button" onClick={() => openItem(n)} className="flex w-full gap-2 px-4 py-3 text-left hover:bg-surface">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-brand"}`} aria-hidden />
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold">{n.title}</span>
                      <span className="block text-xs text-muted-onblue">{n.body}</span>
                      <span className="mt-0.5 block text-[11px] text-muted">{formatDateTime(n.created_at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-8 text-center text-sm text-muted-onblue">You&apos;re all caught up.</p>
          )}
        </div>
        <div className="border-t border-line px-4 py-2.5 text-center">
          <Link href="/notifications" onClick={() => setOpen(false)} className="text-sm font-semibold text-brand hover:underline">
            View all notifications
          </Link>
        </div>
      </PopoverContent>
    </Popover>
  );
}
