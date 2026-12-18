"use client";

import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MoneyInput } from "@/components/forms/money-input";
import { api, ApiError, errorMessage } from "@/lib/api";
import { BUSINESS_MODELS, INDUSTRIES, STAGES, TIMELINES, startupSchema, type StartupValues } from "@/lib/schemas/startup";
import type { StartupDetail } from "@/lib/types";

const TEXT_FIELDS: { name: keyof StartupValues; label: string; rows: number }[] = [
  { name: "idea", label: "Startup description", rows: 4 },
  { name: "target_audience", label: "Target customers", rows: 3 },
  { name: "problem", label: "Problem being solved", rows: 3 },
  { name: "solution", label: "Proposed solution", rows: 3 },
  { name: "unique_value_proposition", label: "Unique value proposition", rows: 3 },
  { name: "revenue_model", label: "Revenue model", rows: 3 },
  { name: "available_resources", label: "Available resources (optional)", rows: 3 },
  { name: "evidence_notes", label: "Evidence you already have (optional)", rows: 3 },
];

function SelectRow({ id, label, options, value, onChange, error }: { id: string; label: string; options: readonly (readonly [string, string])[]; value?: string; onChange: (v: string) => void; error?: string }) {
  return (
    <Field id={id} label={label} error={error} required>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}><SelectValue /></SelectTrigger>
        <SelectContent>{options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
      </Select>
    </Field>
  );
}

export function StartupEditForm({ startup, onSaved, onCancel }: { startup: StartupDetail; onSaved: (s: StartupDetail) => void; onCancel: () => void }) {
  const initial = React.useMemo<StartupValues>(
    () => ({
      name: startup.name,
      industry: startup.industry,
      idea: startup.idea,
      location: startup.location,
      stage: startup.stage,
      target_audience: startup.target_audience,
      problem: startup.problem,
      solution: startup.solution,
      unique_value_proposition: startup.unique_value_proposition,
      revenue_model: startup.revenue_model,
      business_model: startup.business_model,
      budget_inr: startup.budget_inr,
      funding_needed_inr: startup.funding_needed_inr,
      team_size: startup.team_size,
      available_resources: startup.available_resources ?? "",
      launch_timeline: startup.launch_timeline,
      evidence_notes: startup.evidence_notes ?? "",
    }),
    [startup],
  );
  const { register, control, handleSubmit, setError, formState } = useForm<StartupValues>({
    resolver: zodResolver(startupSchema),
    defaultValues: initial,
  });
  const errors = formState.errors;

  async function onSubmit(values: StartupValues) {
    const changes: Record<string, unknown> = {};
    (Object.keys(values) as (keyof StartupValues)[]).forEach((k) => {
      const a = values[k] ?? null;
      const b = initial[k] ?? null;
      const norm = (x: unknown) => (x === "" ? null : x);
      if (norm(a) !== norm(b)) changes[k] = norm(a);
    });
    if (Object.keys(changes).length === 0) {
      toast.info("Nothing to save: no fields were changed.");
      return;
    }
    try {
      const saved = await api.patch<StartupDetail>(`/startups/${startup.id}`, changes);
      toast.success("Startup updated");
      onSaved(saved);
    } catch (e) {
      if (e instanceof ApiError) {
        for (const d of e.details) setError((d.field.split(".").pop() ?? d.field) as keyof StartupValues, { message: d.message });
        toast.error(e.details.length ? "Please fix the highlighted fields." : e.message);
      } else toast.error(errorMessage(e));
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="name" label="Startup name" required error={errors.name?.message}>
          <Input id="name" {...register("name")} />
        </Field>
        <Field id="location" label="Target location" required error={errors.location?.message}>
          <Input id="location" {...register("location")} />
        </Field>
        <Controller control={control} name="industry" render={({ field }) => <SelectRow id="industry" label="Industry" options={INDUSTRIES} value={field.value} onChange={field.onChange} error={errors.industry?.message} />} />
        <Controller control={control} name="stage" render={({ field }) => <SelectRow id="stage" label="Stage" options={STAGES} value={field.value} onChange={field.onChange} error={errors.stage?.message} />} />
        <Controller control={control} name="business_model" render={({ field }) => <SelectRow id="business_model" label="Business model type" options={BUSINESS_MODELS} value={field.value} onChange={field.onChange} error={errors.business_model?.message} />} />
        <Controller control={control} name="launch_timeline" render={({ field }) => <SelectRow id="launch_timeline" label="Launch timeline" options={TIMELINES} value={field.value} onChange={field.onChange} error={errors.launch_timeline?.message} />} />
        <Field id="budget_inr" label="Estimated budget (INR)" required error={errors.budget_inr?.message}>
          <Controller control={control} name="budget_inr" render={({ field }) => <MoneyInput id="budget_inr" value={field.value} onChange={field.onChange} />} />
        </Field>
        <Field id="funding_needed_inr" label="Funding needed (INR, optional)" error={errors.funding_needed_inr?.message}>
          <Controller control={control} name="funding_needed_inr" render={({ field }) => <MoneyInput id="funding_needed_inr" value={field.value} onChange={(v) => field.onChange(v ?? null)} />} />
        </Field>
        <Field id="team_size" label="Team size" required error={errors.team_size?.message}>
          <Input id="team_size" type="number" min={1} {...register("team_size", { valueAsNumber: true })} />
        </Field>
      </div>
      {TEXT_FIELDS.map((f) => (
        <Field key={f.name} id={f.name} label={f.label} required={!f.label.includes("optional")} error={errors[f.name]?.message as string | undefined}>
          <Textarea id={f.name} rows={f.rows} {...register(f.name as "idea")} />
        </Field>
      ))}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={formState.isSubmitting}>Save changes</Button>
      </div>
    </form>
  );
}
