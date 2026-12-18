"use client";

import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Dashboard, Paged, ReportTypes, StartupDetail, StartupListItem, ValidationReport } from "@/lib/types";

export const keys = {
  dashboard: ["dashboard"] as const,
  startups: (q = "") => ["startups", q] as const,
  startup: (id: string) => ["startup", id] as const,
  validation: (id: string) => ["validation", id] as const,
};

export function useDashboard() {
  return useQuery({ queryKey: keys.dashboard, queryFn: () => api.get<Dashboard>("/dashboard") });
}

export function useStartups(q = "") {
  const qs = new URLSearchParams({ limit: "50" });
  if (q.trim()) qs.set("q", q.trim());
  return useQuery({ queryKey: keys.startups(q.trim()), queryFn: () => api.get<Paged<StartupListItem>>(`/startups?${qs}`) });
}

export function useStartup(id: string | null) {
  return useQuery({
    queryKey: keys.startup(id ?? ""),
    queryFn: () => api.get<StartupDetail>(`/startups/${id}`),
    enabled: !!id,
  });
}

export const reportKey = (kind: string, id: string) => ["report", kind, id] as const;

/** Stored report of a Phase 2 kind. 409 NOT_GENERATED is an expected state, so there are no retries. */
export function useReport<K extends keyof ReportTypes>(kind: K, id: string | null, enabled = true) {
  return useQuery({
    queryKey: reportKey(kind, id ?? ""),
    queryFn: () => api.get<ReportTypes[K]>(`/startups/${id}/ai/${kind}`),
    enabled: !!id && enabled,
    retry: false,
  });
}

export function useValidation(id: string | null, enabled = true) {
  return useQuery({
    queryKey: keys.validation(id ?? ""),
    queryFn: () => api.get<ValidationReport>(`/startups/${id}/ai/validation`),
    enabled: !!id && enabled,
    retry: false,
  });
}
