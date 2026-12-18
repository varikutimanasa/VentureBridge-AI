"use client";

import * as React from "react";
import { X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Toggle chips for choosing several values from a fixed list. */
export function ChipSelect({
  label,
  options,
  value,
  onChange,
  max,
  error,
}: {
  label: string;
  options: readonly (readonly [string, string])[];
  value: string[];
  onChange: (v: string[]) => void;
  max?: number;
  error?: string;
}) {
  const id = React.useId();
  function toggle(v: string) {
    if (value.includes(v)) onChange(value.filter((x) => x !== v));
    else if (!max || value.length < max) onChange([...value, v]);
  }
  return (
    <div role="group" aria-labelledby={id} className="space-y-1.5">
      <p id={id} className="text-sm font-semibold text-ink">{label}</p>
      <div className="flex flex-wrap gap-2">
        {options.map(([v, l]) => {
          const on = value.includes(v);
          return (
            <button
              key={v}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(v)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                on ? "border-brand bg-softblue text-brand-dark" : "border-line bg-white text-muted-onblue hover:bg-surface",
              )}
            >
              {l}
            </button>
          );
        })}
      </div>
      {error ? <p role="alert" className="text-xs font-medium text-red-700">{error}</p> : null}
    </div>
  );
}

/** Free-text tags (for example locations). Enter or a comma adds a tag; duplicates are ignored case-insensitively. */
export function TagInput({
  label,
  value,
  onChange,
  max,
  placeholder,
  hint,
  error,
}: {
  label: string;
  value: string[];
  onChange: (v: string[]) => void;
  max: number;
  placeholder?: string;
  hint?: string;
  error?: string;
}) {
  const id = React.useId();
  const [text, setText] = React.useState("");

  function add(raw: string) {
    const parts = raw.split(",").map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0) return;
    const next = [...value];
    for (const p of parts) {
      if (next.length >= max) break;
      if (!next.some((x) => x.toLowerCase() === p.toLowerCase())) next.push(p);
    }
    onChange(next);
    setText("");
  }

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-ink">{label}</label>
      <Input
        id={id}
        value={text}
        placeholder={placeholder}
        disabled={value.length >= max}
        onChange={(e) => {
          if (e.target.value.includes(",")) add(e.target.value);
          else setText(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            add(text);
          }
        }}
        onBlur={() => add(text)}
      />
      {value.length > 0 ? (
        <ul className="flex flex-wrap gap-2">
          {value.map((v) => (
            <li key={v} className="flex items-center gap-1 rounded-full bg-softblue px-2.5 py-1 text-sm font-semibold text-brand-dark">
              {v}
              <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(value.filter((x) => x !== v))} className="rounded-full p-0.5 hover:bg-white">
                <X className="h-3 w-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {hint && !error ? <p className="text-xs text-muted-onblue">{hint}</p> : null}
      {error ? <p role="alert" className="text-xs font-medium text-red-700">{error}</p> : null}
    </div>
  );
}
