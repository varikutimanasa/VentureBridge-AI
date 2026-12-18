"use client";

import * as React from "react";
import { Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";

export const PLAN_MAX = 4000;

/** One business plan section: read view, Edit, Save, Cancel. Saved text is stored as an edit; the AI text stays untouched. */
export function PlanEditor({
  id,
  label,
  text,
  edited,
  saving,
  onSave,
}: {
  id: string;
  label: string;
  /** Effective text (edit if present, else the AI text). */
  text: string;
  edited: boolean;
  saving: boolean;
  onSave: (text: string) => Promise<void>;
}) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(text);
  const trimmed = draft.trim();
  const invalid = trimmed.length === 0 || trimmed.length > PLAN_MAX;

  function start() {
    setDraft(text);
    setEditing(true);
  }
  async function save() {
    try {
      await onSave(trimmed);
      setEditing(false);
    } catch {
      /* the caller shows the error toast; keep the draft open */
    }
  }

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-base font-bold" id={`${id}-title`}>
          {label}
          {edited ? <Badge variant="teal">Edited by you</Badge> : null}
        </h3>
        {!editing ? (
          <Button size="sm" variant="outline" onClick={start} aria-label={`Edit ${label}`}>
            <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit
          </Button>
        ) : null}
      </div>
      {editing ? (
        <div className="mt-3 space-y-2">
          <Textarea
            id={id}
            aria-labelledby={`${id}-title`}
            rows={8}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-invalid={invalid}
            maxLength={PLAN_MAX + 200}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className={invalid ? "text-xs font-semibold text-danger" : "text-xs text-muted-onblue"}>
              {trimmed.length === 0 ? "A section cannot be empty." : `${trimmed.length} / ${PLAN_MAX} characters`}
              {trimmed.length > PLAN_MAX ? " (too long)" : ""}
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setEditing(false)} disabled={saving}>Cancel</Button>
              <Button size="sm" onClick={() => void save()} loading={saving} disabled={invalid}>Save</Button>
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-ink">{text}</p>
      )}
    </Card>
  );
}
