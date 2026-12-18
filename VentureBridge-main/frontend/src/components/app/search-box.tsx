"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { api } from "@/lib/api";
import { isAvailable, NAV } from "@/lib/nav";
import type { Role } from "@/lib/types";

interface Hit {
  id: string;
  name: string;
  industry: string;
  stage: string;
}

export function SearchBox({ role }: { role: Role }) {
  const router = useRouter();
  const [text, setText] = React.useState("");
  const [debounced, setDebounced] = React.useState("");
  const [open, setOpen] = React.useState(false);

  React.useEffect(() => {
    const t = setTimeout(() => setDebounced(text.trim()), 250);
    return () => clearTimeout(t);
  }, [text]);

  const enabled = debounced.length >= 2;
  const hits = useQuery({
    queryKey: ["search", debounced],
    queryFn: () => api.get<{ startups: Hit[] }>(`/search?q=${encodeURIComponent(debounced)}`),
    enabled,
  });
  const pages = enabled
    ? NAV[role].filter((n) => isAvailable(n) && n.label.toLowerCase().includes(debounced.toLowerCase())).slice(0, 4)
    : [];
  const startups = hits.data?.startups ?? [];

  function go(href: string) {
    setOpen(false);
    setText("");
    router.push(href);
  }

  return (
    <Popover open={open && enabled} onOpenChange={setOpen}>
      <PopoverAnchor asChild>
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            type="search"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            placeholder="Search pages and startups"
            aria-label="Search pages and startups"
            className="h-10 w-full rounded-lg border border-input bg-surface pl-9 pr-3 text-sm placeholder:text-muted-foreground focus-visible:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>
      </PopoverAnchor>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-72 p-2" onOpenAutoFocus={(e) => e.preventDefault()}>
        {pages.length > 0 ? (
          <div>
            <p className="px-2 py-1 text-[11px] font-bold uppercase text-muted-onblue">Pages</p>
            {pages.map((p) => (
              <button key={p.href} type="button" onClick={() => go(p.href)} className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-softblue">
                <p.icon className="h-4 w-4 text-muted-onblue" aria-hidden /> {p.label}
              </button>
            ))}
          </div>
        ) : null}
        {startups.length > 0 ? (
          <div>
            <p className="px-2 py-1 text-[11px] font-bold uppercase text-muted-onblue">Startups</p>
            {startups.map((s) => (
              <button key={s.id} type="button" onClick={() => go(role === "investor" ? `/investor/discover/${s.id}` : role === "mentor" ? `/mentor/startups/${s.id}` : `/entrepreneur/startups/${s.id}`)} className="flex w-full flex-col rounded-lg px-2 py-2 text-left text-sm hover:bg-softblue">
                <span className="font-semibold">{s.name}</span>
                <span className="text-xs text-muted-onblue">{s.industry} · {s.stage}</span>
              </button>
            ))}
          </div>
        ) : null}
        {pages.length === 0 && startups.length === 0 ? (
          <p className="px-2 py-3 text-center text-sm text-muted-onblue">{hits.isFetching ? "Searching..." : "No results."}</p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
