"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { SharedStartupCard } from "@/components/app/shared-view";
import { CardSkeleton, ErrorState } from "@/components/states";
import { api, errorMessage } from "@/lib/api";
import { keys } from "@/lib/queries";
import { OVERVIEW_FIELDS, SECTION_OPTIONS } from "@/lib/network";
import type { SharedStartupData, StartupDetail } from "@/lib/types";

interface Preview {
  visibility: string;
  visible_to_investors: boolean;
  view: SharedStartupData;
}

/** Visibility, the seven section toggles and the exact preview an investor would get. */
export function SharingPanel({ startup }: { startup: StartupDetail }) {
  const qc = useQueryClient();
  const [discoverable, setDiscoverable] = React.useState(startup.visibility === "discoverable");
  const [sections, setSections] = React.useState<string[]>(startup.shared_sections);
  const dirty =
    discoverable !== (startup.visibility === "discoverable") ||
    sections.length !== startup.shared_sections.length ||
    sections.some((s) => !startup.shared_sections.includes(s));

  const preview = useQuery({
    queryKey: ["sharing-preview", startup.id, startup.visibility, startup.shared_sections.join(",")],
    queryFn: () => api.get<Preview>(`/startups/${startup.id}/sharing-preview`),
  });

  const save = useMutation({
    mutationFn: () =>
      api.put<{ visibility: string; shared_sections: string[] }>(`/startups/${startup.id}/sharing`, {
        visibility: discoverable ? "discoverable" : "private",
        shared_sections: sections,
      }),
    onSuccess: (saved) => {
      qc.setQueryData<StartupDetail>(keys.startup(startup.id), (old) => (old ? { ...old, ...saved } : old));
      void qc.invalidateQueries({ queryKey: ["startups"] });
      void qc.invalidateQueries({ queryKey: ["sharing-preview", startup.id] });
      toast.success(saved.visibility === "discoverable" ? "Saved. Investors can now discover this startup." : "Saved. This startup is private.");
    },
    onError: (e) => toast.error(errorMessage(e, "Could not save the sharing settings.")),
  });

  const missing = SECTION_OPTIONS.filter(([k]) => sections.includes(k) && !startup.reports[k]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Who can see this startup</CardTitle>
          <p className="text-sm text-muted-onblue">You decide what investors and mentors see. Your email is never shared, and your name is hidden from investors until you accept a connection.</p>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="flex items-start justify-between gap-4 rounded-xl border border-line p-4">
            <div>
              <Label htmlFor="visibility-switch" className="text-base font-bold">Discoverable by investors</Label>
              <p className="mt-0.5 text-sm text-muted-onblue">
                When on, investors can find this startup and see the overview below plus any sections you turn on. When off, no investor sees anything.
              </p>
            </div>
            <Switch id="visibility-switch" checked={discoverable} onCheckedChange={setDiscoverable} aria-label="Discoverable by investors" />
          </div>

          <div className="rounded-xl bg-softblue p-4">
            <p className="text-sm font-bold text-brand-dark">Overview (always shared when discoverable)</p>
            <p className="mt-1 text-sm text-muted-onblue">{OVERVIEW_FIELDS.join(", ")}.</p>
            <p className="mt-1 text-xs text-muted-onblue">Your available resources are never shared.</p>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-bold">Sections to share</legend>
            <ul className="space-y-2">
              {SECTION_OPTIONS.map(([key, label, hint]) => {
                const on = sections.includes(key);
                const generated = !!startup.reports[key];
                return (
                  <li key={key} className="flex items-start justify-between gap-4 rounded-xl border border-line p-3">
                    <div className="min-w-0">
                      <Label htmlFor={`share-${key}`} className="font-semibold">{label}</Label>
                      <p className="text-xs text-muted-onblue">
                        {hint}
                        {key === "validation" ? ". Your evidence notes travel with this section." : ""}
                        {!generated ? " Not generated yet, so nothing is shown until you generate it." : ""}
                      </p>
                    </div>
                    <Switch
                      id={`share-${key}`}
                      checked={on}
                      onCheckedChange={(v) => setSections((s) => (v ? [...s, key] : s.filter((x) => x !== key)))}
                      aria-label={`Share ${label}`}
                    />
                  </li>
                );
              })}
            </ul>
          </fieldset>

          {!discoverable && sections.length > 0 ? (
            <p role="note" className="rounded-xl bg-amber-100 p-3 text-sm text-navy">
              This startup is private, so no investor sees these sections. A mentor whose request you accepted still sees the overview and the sections you select here.
            </p>
          ) : null}
          {missing.length > 0 ? (
            <p role="note" className="rounded-xl bg-amber-100 p-3 text-sm text-navy">
              Not generated yet: {missing.map(([, l]) => l).join(", ")}. They will only appear once you generate them.
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-end gap-3">
            {dirty ? <span className="text-sm text-muted-onblue">Unsaved changes. The preview below shows the saved settings.</span> : null}
            <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!dirty}>Save sharing settings</Button>
          </div>
        </CardContent>
      </Card>

      <section aria-labelledby="preview-title" className="space-y-3">
        <h2 id="preview-title" className="text-lg font-bold">Preview: what an investor would see</h2>
        {!preview.data?.visible_to_investors && preview.data ? (
          <p className="rounded-xl bg-amber-100 p-3 text-sm text-navy">This startup is private, so investors see nothing. This is what they would see once it is discoverable.</p>
        ) : null}
        {preview.isLoading ? <CardSkeleton /> : preview.isError || !preview.data ? <ErrorState onRetry={() => preview.refetch()} /> : <SharedStartupCard view={preview.data.view} mode="preview" />}
      </section>
    </div>
  );
}
