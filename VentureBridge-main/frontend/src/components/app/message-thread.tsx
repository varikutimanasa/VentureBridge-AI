"use client";

import * as React from "react";
import { Send } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { ErrorState } from "@/components/states";
import { api, ApiError, errorMessage } from "@/lib/api";
import { net } from "@/lib/network";
import type { MessageItem, ThreadDetail } from "@/lib/types";
import { cn, formatDateTime } from "@/lib/utils";

/** Plain-text bubbles. Polls every 10 s while the tab is visible. The composer is disabled with a reason when sending is not allowed. */
export function MessageThread({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const [text, setText] = React.useState("");
  const bottom = React.useRef<HTMLDivElement>(null);

  const q = useQuery({
    queryKey: net.thread(userId),
    queryFn: () => api.get<ThreadDetail>(`/messages/threads/${userId}?limit=50`),
    refetchInterval: 10_000,
    refetchIntervalInBackground: false,
    retry: false,
  });

  const markRead = useMutation({
    mutationFn: () => api.post(`/messages/threads/${userId}/read`),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: net.threads });
      void qc.invalidateQueries({ queryKey: net.unread });
      void qc.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const unreadFromThem = q.data?.items.filter((m) => !m.mine && !m.read_at).length ?? 0;
  React.useEffect(() => {
    if (unreadFromThem > 0 && !markRead.isPending) markRead.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unreadFromThem, userId]);

  const count = q.data?.items.length ?? 0;
  React.useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [count, userId]);

  const send = useMutation({
    mutationFn: (body: string) => api.post<MessageItem>("/messages", { recipient_id: userId, body }),
    onSuccess: () => {
      setText("");
      void qc.invalidateQueries({ queryKey: net.thread(userId) });
      void qc.invalidateQueries({ queryKey: net.threads });
    },
    onError: (e) => {
      toast.error(errorMessage(e, "Could not send the message."));
      if (e instanceof ApiError && e.status === 409) void qc.invalidateQueries({ queryKey: net.thread(userId) });
    },
  });

  if (q.isLoading) return <div className="h-64 animate-pulse rounded-2xl bg-surface" role="status" aria-label="Loading conversation" />;
  if (q.isError || !q.data) {
    const gone = q.error instanceof ApiError && q.error.status === 404;
    return <ErrorState message={gone ? "This conversation is not available." : "We couldn't load this conversation."} onRetry={gone ? undefined : () => q.refetch()} />;
  }
  const t = q.data;
  const trimmed = text.trim();

  return (
    <section className="flex h-[32rem] max-h-[70vh] flex-col overflow-hidden rounded-2xl border border-line bg-white" aria-label={`Conversation with ${t.counterpart.full_name}`}>
      <header className="border-b border-line px-4 py-3">
        <p className="text-sm font-bold">{t.counterpart.full_name}</p>
        <p className="text-xs capitalize text-muted-onblue">{t.counterpart.role}</p>
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto bg-surface px-4 py-3" role="log" aria-live="polite">
        {t.items.length === 0 ? <p className="py-8 text-center text-sm text-muted-onblue">No messages yet. Say hello.</p> : null}
        {t.items.map((m) => (
          <div key={m.id} className={cn("flex", m.mine ? "justify-end" : "justify-start")}>
            <div className={cn("max-w-[80%] rounded-2xl px-3.5 py-2 text-sm", m.mine ? "bg-brand text-white" : "border border-line bg-white text-ink")}>
              <p className="whitespace-pre-wrap break-words">{m.body}</p>
              <p className={cn("mt-1 text-[11px]", m.mine ? "text-blue-100" : "text-muted-onblue")}>{formatDateTime(m.sent_at)}</p>
            </div>
          </div>
        ))}
        <div ref={bottom} />
      </div>
      <form
        className="border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (trimmed && t.can_send) send.mutate(trimmed);
        }}
      >
        {!t.can_send ? (
          <p role="note" className="rounded-xl bg-amber-100 p-3 text-sm text-navy">
            This conversation has ended, so you can read past messages but cannot send new ones. A new connection or mentorship request can reopen it.
          </p>
        ) : (
          <div className="flex items-end gap-2">
            <label htmlFor="composer" className="sr-only">Message</label>
            <Textarea
              id="composer"
              rows={2}
              maxLength={2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  if (trimmed) send.mutate(trimmed);
                }
              }}
              placeholder="Write a message (plain text). Enter sends, Shift+Enter adds a line."
              className="min-h-[48px]"
            />
            <Button type="submit" loading={send.isPending} disabled={!trimmed} aria-label="Send message"><Send className="h-4 w-4" /></Button>
          </div>
        )}
      </form>
    </section>
  );
}
