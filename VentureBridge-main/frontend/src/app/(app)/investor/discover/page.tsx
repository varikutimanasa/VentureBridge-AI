"use client";

import * as React from "react";
import { Compass, Search, X } from "lucide-react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AiDisclaimer } from "@/components/ai";
import { PageHeader } from "@/components/app/page-header";
import { StartupCard } from "@/components/app/startup-card";
import { MoneyInput } from "@/components/forms/money-input";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/states";
import { api } from "@/lib/api";
import { MATCH_LABEL_INVESTOR, net } from "@/lib/network";
import { BUSINESS_MODELS, INDUSTRIES, STAGES } from "@/lib/schemas/startup";
import type { DiscoverItem } from "@/lib/types";
import { useToggleSave } from "@/lib/use-network";

const PAGE = 12;
type Opts = readonly (readonly [string, string])[];

function FilterSelect({ label, options, value, onChange }: { label: string; options: Opts; value: string; onChange: (v: string) => void }) {
  return (
    <div className="min-w-[10rem] flex-1">
      <label className="mb-1 block text-xs font-semibold text-muted-onblue">{label}</label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger aria-label={label}><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All</SelectItem>
          {options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

export default function DiscoverPage() {
  const [industry, setIndustry] = React.useState("all");
  const [stage, setStage] = React.useState("all");
  const [model, setModel] = React.useState("all");
  const [location, setLocation] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [min, setMin] = React.useState<number | undefined>();
  const [max, setMax] = React.useState<number | undefined>();
  const [offset, setOffset] = React.useState(0);
  const [debounced, setDebounced] = React.useState({ location: "", search: "" });
  const toggle = useToggleSave();

  React.useEffect(() => {
    const t = setTimeout(() => setDebounced({ location: location.trim(), search: search.trim() }), 350);
    return () => clearTimeout(t);
  }, [location, search]);

  const rangeError = min !== undefined && max !== undefined && max < min ? "Maximum must be at least the minimum." : null;
  const qs = React.useMemo(() => {
    const p = new URLSearchParams({ limit: String(PAGE), offset: String(offset) });
    if (industry !== "all") p.append("industry", industry);
    if (stage !== "all") p.append("stage", stage);
    if (model !== "all") p.append("business_model", model);
    if (debounced.location.length >= 2) p.set("location", debounced.location);
    if (debounced.search) p.set("q", debounced.search);
    if (min !== undefined) p.set("funding_min", String(min));
    if (max !== undefined && !rangeError) p.set("funding_max", String(max));
    return p.toString();
  }, [industry, stage, model, debounced, min, max, offset, rangeError]);

  const q = useQuery({
    queryKey: net.discover(qs),
    queryFn: () => api.get<{ items: DiscoverItem[]; total: number; has_preferences: boolean }>(`/discover/startups?${qs}`),
    placeholderData: keepPreviousData,
    enabled: !rangeError,
  });

  const filtered = industry !== "all" || stage !== "all" || model !== "all" || !!debounced.location || !!debounced.search || min !== undefined || max !== undefined;
  function reset() {
    setIndustry("all"); setStage("all"); setModel("all"); setLocation(""); setSearch(""); setMin(undefined); setMax(undefined); setOffset(0);
  }
  const first = (fn: (v: string) => void) => (v: string) => { setOffset(0); fn(v); };
  const total = q.data?.total ?? 0;

  return (
    <div>
      <PageHeader title="Discover startups" description="Startups whose founders chose to make them discoverable. You only see the overview and the sections each founder shared." />
      <section aria-label="Filters" className="mb-6 rounded-2xl border border-line bg-white p-4">
        <div className="flex flex-wrap gap-3">
          <div className="min-w-[14rem] flex-[2]">
            <label htmlFor="q" className="mb-1 block text-xs font-semibold text-muted-onblue">Search</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input id="q" className="pl-9" maxLength={100} placeholder="Name or description" value={search} onChange={(e) => { setOffset(0); setSearch(e.target.value); }} />
            </div>
          </div>
          <FilterSelect label="Industry" options={INDUSTRIES} value={industry} onChange={first(setIndustry)} />
          <FilterSelect label="Stage" options={STAGES} value={stage} onChange={first(setStage)} />
          <FilterSelect label="Business model" options={BUSINESS_MODELS} value={model} onChange={first(setModel)} />
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="min-w-[12rem] flex-1">
            <label htmlFor="loc" className="mb-1 block text-xs font-semibold text-muted-onblue">Location</label>
            <Input id="loc" maxLength={60} placeholder="City or region" value={location} onChange={(e) => { setOffset(0); setLocation(e.target.value); }} />
          </div>
          <div className="min-w-[12rem] flex-1">
            <label htmlFor="fmin" className="mb-1 block text-xs font-semibold text-muted-onblue">Funding need, minimum</label>
            <MoneyInput id="fmin" value={min} onChange={(v) => { setOffset(0); setMin(v); }} />
          </div>
          <div className="min-w-[12rem] flex-1">
            <label htmlFor="fmax" className="mb-1 block text-xs font-semibold text-muted-onblue">Funding need, maximum</label>
            <MoneyInput id="fmax" value={max} onChange={(v) => { setOffset(0); setMax(v); }} aria-invalid={!!rangeError} />
          </div>
          {filtered ? <Button variant="outline" onClick={reset}><X className="h-4 w-4" /> Clear filters</Button> : null}
        </div>
        {rangeError ? <p role="alert" className="mt-2 text-xs font-medium text-red-700">{rangeError}</p> : null}
      </section>

      {q.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <CardSkeleton key={i} />)}</div>
      ) : q.isError || !q.data ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState
          icon={Compass}
          title={filtered ? "No startups match these filters" : "No discoverable startups yet"}
          description={filtered ? "Try fewer filters or a wider funding range." : "Founders choose which startups investors can see. Check back soon."}
          action={filtered ? <Button variant="outline" onClick={reset}>Clear filters</Button> : undefined}
        />
      ) : (
        <>
          {!q.data.has_preferences ? (
            <p className="mb-4 rounded-xl bg-softblue p-3 text-sm text-muted-onblue">
              Complete your investment interests to improve matching. Until then no compatibility percentage is shown.
            </p>
          ) : null}
          <p className="mb-3 text-sm text-muted-onblue" aria-live="polite">{total} startup{total === 1 ? "" : "s"}{q.isFetching ? " (updating)" : ""}</p>
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {q.data.items.map((it) => (
              <li key={it.id}>
                <StartupCard item={it} saving={toggle.isPending} onToggleSave={() => toggle.mutate({ id: it.id, saved: it.is_saved })} />
              </li>
            ))}
          </ul>
          {total > PAGE ? (
            <div className="mt-6 flex items-center justify-between">
              <Button variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Previous</Button>
              <span className="text-sm text-muted-onblue">{offset + 1} to {Math.min(offset + PAGE, total)} of {total}</span>
              <Button variant="outline" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>Next</Button>
            </div>
          ) : null}
        </>
      )}
      <div className="mt-6 space-y-1">
        <AiDisclaimer />
        <p className="text-xs text-muted-onblue">{MATCH_LABEL_INVESTOR}</p>
      </div>
    </div>
  );
}
