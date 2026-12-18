"use client";

import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/states";
import type { ThreadItem } from "@/lib/types";
import { cn, formatDateTime, initials } from "@/lib/utils";
import { MessageSquare } from "lucide-react";

export function ThreadList({ threads, selectedId, onSelect }: { threads: ThreadItem[]; selectedId: string | null; onSelect: (id: string) => void }) {
  if (threads.length === 0) {
    return (
      <EmptyState
        icon={MessageSquare}
        title="No conversations yet"
        description="Messaging opens once a connection or mentorship is accepted."
      />
    );
  }
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white" aria-label="Conversations">
      {threads.map((t) => {
        const name = t.counterpart.full_name ?? "Unknown";
        const active = t.counterpart.id === selectedId;
        return (
          <li key={t.counterpart.id}>
            <button
              type="button"
              onClick={() => onSelect(t.counterpart.id)}
              aria-current={active ? "true" : undefined}
              className={cn("flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring", active && "bg-softblue")}
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-white" aria-hidden>{initials(name)}</span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-bold">{name}</span>
                  {t.last_message ? <span className="shrink-0 text-[11px] text-muted-onblue">{formatDateTime(t.last_message.sent_at)}</span> : null}
                </span>
                <span className="block truncate text-xs capitalize text-muted-onblue">{t.counterpart.role}{t.state === "read_only" ? " · conversation ended" : ""}</span>
                <span className="block truncate text-sm text-muted-onblue">
                  {t.last_message ? `${t.last_message.mine ? "You: " : ""}${t.last_message.snippet}` : "No messages yet. Say hello."}
                </span>
              </span>
              {t.unread_count > 0 ? <Badge className="shrink-0" aria-label={`${t.unread_count} unread`}>{t.unread_count}</Badge> : null}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
