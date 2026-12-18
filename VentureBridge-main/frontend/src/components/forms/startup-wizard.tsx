"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CheckCircle2, Loader2, Pencil, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/form";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MoneyInput } from "@/components/forms/money-input";
import { PageSkeleton } from "@/components/states";
import { api, ApiError, errorMessage } from "@/lib/api";
import {
  BUSINESS_MODELS,
  INDUSTRIES,
  STAGES,
  STEP_FIELDS,
  TIMELINES,
  labelOf,
  startupSchema,
  type StartupValues,
} from "@/lib/schemas/startup";
import type { Draft, StartupDetail } from "@/lib/types";
import { useAutosave, type DraftPayload } from "@/lib/use-autosave";
import { cn, formatInr } from "@/lib/utils";

const STEPS = ["Basic information", "Business model", "Resources", "Review"] as const;
const FIELD_STEP: Record<string, number> = {};
(Object.keys(STEP_FIELDS) as unknown as (1 | 2 | 3)[]).forEach((s) => STEP_FIELDS[s].forEach((f) => (FIELD_STEP[f] = Number(s))));

const EMPTY: Partial<StartupValues> = {
  name: "",
  idea: "",
  location: "",
  target_audience: "",
  problem: "",
  solution: "",
  unique_value_proposition: "",
  revenue_model: "",
  available_resources: "",
  evidence_notes: "",
};

function toDraftData(v: Partial<StartupValues>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, val] of Object.entries(v)) {
    if (typeof val === "string" && val.trim() !== "") out[k] = val;
    else if (typeof val === "number" && Number.isFinite(val)) out[k] = val;
  }
  return out;
}

function fromDraftData(data: Draft["data"]): Partial<StartupValues> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === null || v === "") continue;
    if (["budget_inr", "funding_needed_inr", "team_size"].includes(k)) {
      const n = typeof v === "number" ? v : Number(String(v).replace(/\D/g, ""));
      if (Number.isFinite(n) && n > 0) out[k] = n;
    } else out[k] = v;
  }
  return out as Partial<StartupValues>;
}

function StatusText({ status }: { status: ReturnType<typeof useAutosave>["status"] }) {
  if (status === "idle") return <span className="text-xs text-muted-onblue" aria-live="polite">Draft saves automatically</span>;
  const map = {
    saving: ["Saving", <Loader2 key="i" className="h-3.5 w-3.5 animate-spin" aria-hidden />, "text-muted-onblue"],
    saved: ["Saved", <Check key="i" className="h-3.5 w-3.5" aria-hidden />, "text-success-text"],
    error: ["Couldn't save. Retrying", null, "text-red-700"],
  } as const;
  const [text, icon, cls] = map[status];
  return (
    <span className={cn("flex items-center gap-1 text-xs font-semibold", cls)} aria-live="polite">
      {icon}
      {text}
    </span>
  );
}

function SelectField({
  id,
  label,
  options,
  value,
  onChange,
  error,
  placeholder,
}: {
  id: string;
  label: string;
  options: readonly (readonly [string, string])[];
  value: string | undefined;
  onChange: (v: string) => void;
  error?: string;
  placeholder: string;
}) {
  return (
    <Field id={id} label={label} error={error} required>
      <Select value={value || undefined} onValueChange={onChange}>
        <SelectTrigger id={id} aria-invalid={!!error}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map(([v, l]) => (
            <SelectItem key={v} value={v}>
              {l}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function StartupWizard() {
  const router = useRouter();
  const qc = useQueryClient();
  const autosave = useAutosave();
  const { schedule } = autosave;
  const [step, setStep] = React.useState(1);
  const [ready, setReady] = React.useState(false);
  const [restored, setRestored] = React.useState(false);
  const [posting, setPosting] = React.useState(false);
  const stepRef = React.useRef(1);
  stepRef.current = step;

  const form = useForm<StartupValues>({
    resolver: zodResolver(startupSchema),
    defaultValues: EMPTY as StartupValues,
    mode: "onTouched",
  });
  const { register, control, handleSubmit, trigger, getValues, reset, setError, watch, formState } = form;
  const errors = formState.errors;

  const draft = useQuery({
    queryKey: ["draft"],
    queryFn: () => api.get<{ draft: Draft | null }>("/startup-drafts/current"),
    staleTime: 0,
    gcTime: 0,
    retry: 1,
  });

  const loaded = React.useRef(false);
  React.useEffect(() => {
    if (loaded.current || draft.isLoading) return;
    loaded.current = true;
    const d = draft.data?.draft;
    if (d && Object.keys(d.data).length > 0) {
      reset({ ...(EMPTY as StartupValues), ...fromDraftData(d.data) });
      setStep(Math.min(Math.max(d.step, 1), 4));
      setRestored(true);
    }
    setReady(true);
  }, [draft.isLoading, draft.data, reset]);

  // Autosave on every change after the draft has been loaded.
  React.useEffect(() => {
    if (!ready) return;
    const sub = watch((values) => {
      const payload: DraftPayload = { step: stepRef.current, data: toDraftData(values as Partial<StartupValues>) };
      schedule(payload);
    });
    return () => sub.unsubscribe();
  }, [ready, watch, schedule]);

  function goStep(n: number) {
    setStep(n);
    autosave.schedule({ step: n, data: toDraftData(getValues()) });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function next() {
    if (step < 4) {
      const ok = await trigger(STEP_FIELDS[step as 1 | 2 | 3] as never);
      if (ok) goStep(step + 1);
    }
  }

  async function discard() {
    try {
      await api.del("/startup-drafts/current");
    } catch {
      /* ignore: the form is cleared either way */
    }
    reset(EMPTY as StartupValues);
    setStep(1);
    setRestored(false);
    toast.success("Draft discarded");
  }

  async function onSubmit(values: StartupValues) {
    setPosting(true);
    await autosave.lock(); // cancel the debounce, await any in-flight draft save, ignore later changes
    const body: Record<string, unknown> = { ...values };
    for (const k of ["available_resources", "evidence_notes"] as const) if (!values[k]) delete body[k];
    if (!values.funding_needed_inr) delete body.funding_needed_inr;
    try {
      const created = await api.post<StartupDetail>("/startups", body);
      void qc.invalidateQueries({ queryKey: ["startups"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Startup saved. Analyzing your idea...");
      router.push(`/entrepreneur/validation?startup=${created.id}&autorun=1`);
    } catch (e) {
      autosave.unlock();
      setPosting(false);
      if (e instanceof ApiError) {
        let first: number | null = null;
        for (const d of e.details) {
          const name = (d.field.split(".").pop() ?? d.field) as keyof StartupValues;
          if (name in FIELD_STEP) {
            setError(name, { message: d.message });
            first = Math.min(first ?? 4, FIELD_STEP[name]!);
          }
        }
        if (first) setStep(first);
        toast.error(e.details.length ? "Please fix the highlighted fields." : e.message);
      } else {
        toast.error(errorMessage(e));
      }
    }
  }

  if (!ready) return <PageSkeleton />;

  const v = watch();

  return (
    <form onSubmit={(e) => e.preventDefault()} noValidate className="mx-auto max-w-3xl space-y-5">
      <nav aria-label="Progress">
        <ol className="flex items-center gap-2">
          {STEPS.map((label, i) => {
            const n = i + 1;
            const done = n < step;
            const current = n === step;
            return (
              <li key={label} className="flex flex-1 items-center gap-2" aria-current={current ? "step" : undefined}>
                <span
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-bold",
                    done && "border-brand bg-brand text-white",
                    current && "border-brand bg-softblue text-brand-dark",
                    !done && !current && "border-line bg-white text-muted-onblue",
                  )}
                >
                  {done ? <Check className="h-4 w-4" aria-hidden /> : n}
                </span>
                <span className={cn("hidden text-xs font-semibold sm:block", current ? "text-ink" : "text-muted-onblue")}>{label}</span>
                {n < 4 ? <span className={cn("h-0.5 flex-1 rounded", done ? "bg-brand" : "bg-line")} aria-hidden /> : null}
              </li>
            );
          })}
        </ol>
        <p className="mt-2 text-sm font-semibold sm:hidden">Step {step} of 4: {STEPS[step - 1]}</p>
      </nav>

      {restored ? (
        <p role="status" className="flex flex-wrap items-center gap-2 rounded-lg bg-softblue px-3 py-2 text-sm text-brand-dark">
          Draft restored.
          <button type="button" onClick={() => void discard()} className="font-bold underline">
            Discard
          </button>
        </p>
      ) : null}

      <Card className="space-y-5 p-5 sm:p-7">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold">{STEPS[step - 1]}</h2>
          <StatusText status={autosave.status} />
        </div>

        {step === 1 ? (
          <div className="space-y-4">
            <Field id="name" label="Startup name" required error={errors.name?.message} hint="Example: FreshFarm Connect">
              <Input id="name" aria-invalid={!!errors.name} {...register("name")} />
            </Field>
            <Controller
              control={control}
              name="industry"
              render={({ field }) => (
                <SelectField id="industry" label="Industry" options={INDUSTRIES} value={field.value} onChange={field.onChange} error={errors.industry?.message} placeholder="Choose an industry" />
              )}
            />
            <Field id="idea" label="Startup description" required error={errors.idea?.message} hint="What is it, who is it for and how does it work? At least 30 characters.">
              <Textarea id="idea" rows={5} aria-invalid={!!errors.idea} placeholder="Example: A mobile app that connects small farmers directly with city restaurants so they sell at fair prices without middlemen." {...register("idea")} />
            </Field>
            <Field id="location" label="Target location" required error={errors.location?.message} hint="Example: Hyderabad, India">
              <Input id="location" aria-invalid={!!errors.location} {...register("location")} />
            </Field>
            <Controller
              control={control}
              name="stage"
              render={({ field }) => (
                <SelectField id="stage" label="Current startup stage" options={STAGES} value={field.value} onChange={field.onChange} error={errors.stage?.message} placeholder="Choose a stage" />
              )}
            />
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <Field id="target_audience" label="Target customers" required error={errors.target_audience?.message} hint="Example: Mid-size restaurants in Hyderabad that buy fresh vegetables daily.">
              <Textarea id="target_audience" rows={3} aria-invalid={!!errors.target_audience} {...register("target_audience")} />
            </Field>
            <Field id="problem" label="Problem being solved" required error={errors.problem?.message} hint="Example: Farmers lose 30 percent of their income to middlemen and spoilage.">
              <Textarea id="problem" rows={4} aria-invalid={!!errors.problem} {...register("problem")} />
            </Field>
            <Field id="solution" label="Proposed solution" required error={errors.solution?.message} hint="Describe how your product removes the problem.">
              <Textarea id="solution" rows={4} aria-invalid={!!errors.solution} {...register("solution")} />
            </Field>
            <Field id="unique_value_proposition" label="Unique value proposition" required error={errors.unique_value_proposition?.message} hint="Why would customers choose you over alternatives?">
              <Textarea id="unique_value_proposition" rows={3} aria-invalid={!!errors.unique_value_proposition} {...register("unique_value_proposition")} />
            </Field>
            <Field id="revenue_model" label="Revenue model" required error={errors.revenue_model?.message} hint="Example: 8 percent commission on each order plus a delivery fee.">
              <Textarea id="revenue_model" rows={3} aria-invalid={!!errors.revenue_model} {...register("revenue_model")} />
            </Field>
            <Controller
              control={control}
              name="business_model"
              render={({ field }) => (
                <SelectField id="business_model" label="Business model type" options={BUSINESS_MODELS} value={field.value} onChange={field.onChange} error={errors.business_model?.message} placeholder="Choose a business model" />
              )}
            />
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="budget_inr" label="Estimated budget (INR)" required error={errors.budget_inr?.message} hint="Example: 5,00,000">
                <Controller control={control} name="budget_inr" render={({ field }) => <MoneyInput id="budget_inr" aria-invalid={!!errors.budget_inr} value={field.value} onChange={field.onChange} onBlur={field.onBlur} />} />
              </Field>
              <Field id="funding_needed_inr" label="Funding needed (INR, optional)" error={errors.funding_needed_inr?.message} hint="Leave empty if you are not raising.">
                <Controller control={control} name="funding_needed_inr" render={({ field }) => <MoneyInput id="funding_needed_inr" aria-invalid={!!errors.funding_needed_inr} value={field.value} onChange={field.onChange} onBlur={field.onBlur} />} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id="team_size" label="Team size" required error={errors.team_size?.message} hint="Including you.">
                <Input id="team_size" type="number" min={1} inputMode="numeric" aria-invalid={!!errors.team_size} {...register("team_size", { valueAsNumber: true })} />
              </Field>
              <Controller
                control={control}
                name="launch_timeline"
                render={({ field }) => (
                  <SelectField id="launch_timeline" label="Expected launch timeline" options={TIMELINES} value={field.value} onChange={field.onChange} error={errors.launch_timeline?.message} placeholder="Choose a timeline" />
                )}
              />
            </div>
            <Field id="available_resources" label="Available resources (optional)" error={errors.available_resources?.message} hint="Example: Two developers, a small warehouse, 20 farmer contacts.">
              <Textarea id="available_resources" rows={3} aria-invalid={!!errors.available_resources} {...register("available_resources")} />
            </Field>
            <Field id="evidence_notes" label="Evidence you already have (optional)" error={errors.evidence_notes?.message} hint="Interviews, pilots, waitlists or sales. Real evidence makes the analysis more reliable.">
              <Textarea id="evidence_notes" rows={3} aria-invalid={!!errors.evidence_notes} {...register("evidence_notes")} />
            </Field>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="space-y-5">
            <p className="text-sm text-muted-onblue">Check everything below. Use Edit to change a step before analyzing.</p>
            {(
              [
                [1, "Basic information", [["Startup name", v.name], ["Industry", labelOf(INDUSTRIES, v.industry)], ["Description", v.idea], ["Target location", v.location], ["Stage", labelOf(STAGES, v.stage)]]],
                [2, "Business model", [["Target customers", v.target_audience], ["Problem", v.problem], ["Solution", v.solution], ["Unique value proposition", v.unique_value_proposition], ["Revenue model", v.revenue_model], ["Business model type", labelOf(BUSINESS_MODELS, v.business_model)]]],
                [3, "Resources", [["Estimated budget", v.budget_inr ? formatInr(v.budget_inr) : ""], ["Funding needed", v.funding_needed_inr ? formatInr(v.funding_needed_inr) : "Not set"], ["Team size", v.team_size ? String(v.team_size) : ""], ["Launch timeline", labelOf(TIMELINES, v.launch_timeline)], ["Available resources", v.available_resources || "Not provided"], ["Evidence", v.evidence_notes || "Not provided"]]],
              ] as [number, string, [string, string | undefined][]][]
            ).map(([n, title, rows]) => (
              <section key={n} className="rounded-xl border border-line p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="font-bold">{title}</h3>
                  <Button type="button" variant="ghost" size="sm" onClick={() => goStep(n)}>
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </Button>
                </div>
                <dl className="space-y-2 text-sm">
                  {rows.map(([k, val]) => (
                    <div key={k} className="grid gap-0.5 sm:grid-cols-[11rem_1fr] sm:gap-3">
                      <dt className="font-semibold text-muted-onblue">{k}</dt>
                      <dd className="whitespace-pre-wrap break-words">{val || <span className="text-red-700">Missing</span>}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
          </div>
        ) : null}
      </Card>

      <div className="flex items-center justify-between gap-3">
        <Button type="button" variant="outline" onClick={() => goStep(step - 1)} disabled={step === 1 || posting}>
          Back
        </Button>
        {step < 4 ? (
          <Button type="button" onClick={() => void next()}>
            Next
          </Button>
        ) : (
          <Button type="button" size="lg" loading={posting} onClick={handleSubmit(onSubmit, () => toast.error("Some fields need attention. Use Edit to fix them."))}>
            {!posting ? <Sparkles className="h-4 w-4" aria-hidden /> : null}
            Analyze My Startup Idea
          </Button>
        )}
      </div>
      {step === 4 ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-onblue">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> The analysis is AI-generated, and you can edit your inputs and regenerate it later.
        </p>
      ) : null}
    </form>
  );
}
