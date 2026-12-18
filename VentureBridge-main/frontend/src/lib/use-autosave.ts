"use client";

import * as React from "react";
import { api, ApiError } from "@/lib/api";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

export interface DraftPayload {
  step: number;
  data: Record<string, string | number>;
}

const DEBOUNCE_MS = 1500;
const RETRY_MS = 5000;

/**
 * Debounced draft autosave (design 12.6). `lock()` cancels the pending timer, waits for any in-flight save and makes
 * every later change or response a no-op, so a draft cannot be recreated after the startup was posted.
 */
export function useAutosave() {
  const [status, setStatus] = React.useState<SaveStatus>("idle");
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const inflight = React.useRef<Promise<unknown> | null>(null);
  const submitted = React.useRef(false);
  const latest = React.useRef<DraftPayload | null>(null);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const run = React.useCallback(async () => {
    if (submitted.current || !latest.current) return;
    setStatus("saving");
    const p = api.put("/startup-drafts/current", latest.current);
    inflight.current = p;
    try {
      await p;
      if (!submitted.current) setStatus("saved");
    } catch (e) {
      if (submitted.current) return;
      setStatus("error");
      const retryable = !(e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429);
      if (retryable) timer.current = setTimeout(() => void run(), RETRY_MS);
    } finally {
      if (inflight.current === p) inflight.current = null;
    }
  }, []);

  const schedule = React.useCallback(
    (payload: DraftPayload) => {
      if (submitted.current) return;
      latest.current = payload;
      clear();
      timer.current = setTimeout(() => void run(), DEBOUNCE_MS);
    },
    [run],
  );

  const lock = React.useCallback(async () => {
    submitted.current = true;
    clear();
    try {
      await inflight.current;
    } catch {
      /* the failed save is irrelevant once the startup is posted */
    }
  }, []);

  const unlock = React.useCallback(() => {
    submitted.current = false;
  }, []);

  React.useEffect(() => () => clear(), []);

  return { status, schedule, lock, unlock };
}
