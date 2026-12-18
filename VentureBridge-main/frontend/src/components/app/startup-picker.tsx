"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { StartupListItem } from "@/lib/types";

export function StartupPicker({ startups, value, onChange }: { startups: StartupListItem[]; value: string | null; onChange: (id: string) => void }) {
  return (
    <div className="w-full max-w-xs">
      <label className="mb-1 block text-xs font-semibold text-muted-onblue" id="startup-picker-label">
        Startup
      </label>
      <Select value={value ?? undefined} onValueChange={onChange}>
        <SelectTrigger aria-labelledby="startup-picker-label">
          <SelectValue placeholder="Choose a startup" />
        </SelectTrigger>
        <SelectContent>
          {startups.map((s) => (
            <SelectItem key={s.id} value={s.id}>
              {s.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
