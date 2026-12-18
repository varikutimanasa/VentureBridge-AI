"use client";

import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";
import type { Role, User } from "@/lib/types";

interface AuthState {
  user: User | null;
  loading: boolean;
  /** Re-reads /auth/me. */
  refresh: () => Promise<void>;
  setUser: (u: User | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = React.createContext<AuthState | null>(null);

export const ME_KEY = ["auth", "me"] as const;

export function dashboardPath(role: Role): string {
  return `/${role}/dashboard`;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const qc = useQueryClient();
  const hasHint = typeof document !== "undefined" ? /(?:^|;\s*)vb_session=/.test(document.cookie) : true;
  const q = useQuery<User | null>({
    queryKey: ME_KEY,
    queryFn: async () => {
      try {
        return await api.get<User>("/auth/me");
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    enabled: hasHint,
    staleTime: 60_000,
    retry: false,
  });

  const value = React.useMemo<AuthState>(
    () => ({
      user: q.data ?? null,
      loading: hasHint ? q.isLoading : false,
      refresh: async () => {
        await qc.invalidateQueries({ queryKey: ME_KEY });
      },
      setUser: (u) => qc.setQueryData(ME_KEY, u),
      logout: async () => {
        try {
          await api.post("/auth/logout");
        } finally {
          qc.clear();
          document.cookie = "vb_session=; Max-Age=0; Path=/";
          window.location.assign("/login");
        }
      },
    }),
    [q.data, q.isLoading, hasHint, qc],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
