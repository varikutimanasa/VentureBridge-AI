"use client";

import Link from "next/link";
import { Heart, MapPin } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DemoBadge } from "@/components/ai";
import { MatchBlock } from "@/components/app/match-block";
import { MATCH_LABEL_INVESTOR } from "@/lib/network";
import { BUSINESS_MODELS, INDUSTRIES, STAGES, labelOf } from "@/lib/schemas/startup";
import type { DiscoverItem } from "@/lib/types";
import { cn, formatInr } from "@/lib/utils";

/** Investor-facing startup card: overview fields only, plus the compatibility block and a save toggle. */
export function StartupCard({ item, onToggleSave, saving }: { item: DiscoverItem; onToggleSave: () => void; saving?: boolean }) {
  return (
    <Card className="flex h-full flex-col gap-3 p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-lg font-bold">{item.name}</h3>
          <p className="flex items-center gap-1 text-xs text-muted-onblue"><MapPin className="h-3 w-3" aria-hidden /> {item.location}</p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleSave}
          disabled={saving}
          aria-pressed={item.is_saved}
          aria-label={item.is_saved ? `Remove ${item.name} from saved startups` : `Save ${item.name}`}
        >
          <Heart className={cn("h-5 w-5", item.is_saved ? "fill-brand text-brand" : "text-muted-onblue")} />
        </Button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <Badge>{labelOf(INDUSTRIES, item.industry)}</Badge>
        <Badge variant="teal">{labelOf(STAGES, item.stage)}</Badge>
        <Badge variant="outline">{labelOf(BUSINESS_MODELS, item.business_model)}</Badge>
        {item.is_demo ? <DemoBadge /> : null}
      </div>
      <p className="line-clamp-3 text-sm text-ink">{item.description}</p>
      <p className="text-sm"><span className="font-semibold">Funding requirement:</span> {formatInr(item.funding_needed_inr ?? item.budget_inr)}{item.funding_needed_inr ? "" : " (budget, no funding amount given)"}</p>
      <MatchBlock pct={item.match_pct} reasons={item.match_reasons} label={MATCH_LABEL_INVESTOR} />
      <div className="mt-auto pt-1">
        <Button asChild variant="secondary" className="w-full"><Link href={`/investor/discover/${item.id}`}>View Details</Link></Button>
      </div>
    </Card>
  );
}
