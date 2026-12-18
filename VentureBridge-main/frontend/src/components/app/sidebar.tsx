"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api } from "@/lib/api";
import { net } from "@/lib/network";
import { isAvailable, NAV } from "@/lib/nav";
import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Unread message count, polled every 30 s and paused while the tab is hidden. */
function UnreadBadge() {
  const q = useQuery({
    queryKey: net.unread,
    queryFn: () => api.get<{ count: number }>("/messages/unread-count"),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
  const n = q.data?.count ?? 0;
  if (n === 0) return null;
  return (
    <span className="rounded-full bg-brand px-2 py-0.5 text-[10px] font-bold text-white" aria-label={`${n} unread messages`}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function NavList({ role, showLabels, onNavigate }: { role: Role; showLabels: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="space-y-1 px-3 py-2">
      {NAV[role].map((item) => {
        const Icon = item.icon;
        const active = pathname === item.href || (item.href !== "/settings" && pathname.startsWith(`${item.href}/`));
        const available = isAvailable(item);
        const base = cn(
          "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors",
          !showLabels && "justify-center px-0",
        );
        if (!available) {
          return (
            <li key={item.href}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    role="link"
                    aria-disabled="true"
                    tabIndex={0}
                    className={cn(base, "cursor-not-allowed text-slate-500")}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden />
                    {showLabels ? (
                      <>
                        <span className="flex-1 truncate">{item.label}</span>
                        <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-bold text-muted-onblue">P{item.phase}</span>
                      </>
                    ) : (
                      <span className="sr-only">{item.label}, available in Phase {item.phase}</span>
                    )}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="right">{item.label}: Available in Phase {item.phase}</TooltipContent>
              </Tooltip>
            </li>
          );
        }
        const link = (
          <Link
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(base, active ? "bg-softblue text-brand-dark" : "text-ink hover:bg-surface")}
          >
            <Icon className={cn("h-5 w-5 shrink-0", active ? "text-brand" : "text-muted-onblue")} aria-hidden />
            {showLabels ? <span className="flex-1 truncate">{item.label}</span> : <span className="sr-only">{item.label}</span>}
            {showLabels && item.href === "/messages" ? <UnreadBadge /> : null}
          </Link>
        );
        return (
          <li key={item.href}>
            {showLabels ? (
              link
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>{link}</TooltipTrigger>
                <TooltipContent side="right">{item.label}</TooltipContent>
              </Tooltip>
            )}
          </li>
        );
      })}
    </ul>
  );
}
