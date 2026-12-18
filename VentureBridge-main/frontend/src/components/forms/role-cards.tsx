"use client";

import { Briefcase, CheckCircle2, Handshake, Lightbulb } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Role } from "@/lib/types";

const ROLES: { value: Role; title: string; text: string; icon: typeof Lightbulb }[] = [
  { value: "entrepreneur", title: "Entrepreneur", text: "Validate your idea and plan your startup.", icon: Lightbulb },
  { value: "investor", title: "Investor", text: "Discover startups that match your interests.", icon: Briefcase },
  { value: "mentor", title: "Mentor", text: "Guide founders with your experience.", icon: Handshake },
];

export function RoleCards({ value, onChange, error }: { value?: Role; onChange: (r: Role) => void; error?: string }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">I am joining as</legend>
      <div role="radiogroup" className="grid gap-3 sm:grid-cols-3">
        {ROLES.map(({ value: v, title, text, icon: Icon }) => {
          const selected = value === v;
          return (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(v)}
              className={cn(
                "relative flex flex-col items-start gap-1.5 rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                selected ? "border-brand bg-softblue shadow-soft" : "border-line bg-white hover:border-slate-300",
              )}
            >
              <span className="flex w-full items-center justify-between">
                <Icon className={cn("h-5 w-5", selected ? "text-brand" : "text-muted-onblue")} aria-hidden />
                {selected ? <CheckCircle2 className="h-5 w-5 text-brand" aria-hidden /> : null}
              </span>
              <span className="text-sm font-bold">{title}</span>
              <span className="text-xs text-muted-onblue">{text}</span>
            </button>
          );
        })}
      </div>
      {error ? <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">{error}</p> : null}
    </fieldset>
  );
}
