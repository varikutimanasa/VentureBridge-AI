"use client";

import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/form";
import { Input, Textarea } from "@/components/ui/input";
import { ChipSelect, TagInput } from "@/components/forms/chip-select";
import { MoneyInput } from "@/components/forms/money-input";
import { api, ApiError, errorMessage } from "@/lib/api";
import { RISKS, net } from "@/lib/network";
import { interestsSchema, investorProfileSchema, type InterestsValues, type InvestorProfileValues } from "@/lib/schemas/network";
import { BUSINESS_MODELS, INDUSTRIES, STAGES } from "@/lib/schemas/startup";
import type { InvestorProfileData } from "@/lib/types";

function useSave() {
  const qc = useQueryClient();
  return async (body: Record<string, unknown>) => {
    const saved = await api.patch<InvestorProfileData>("/investors/me", body);
    qc.setQueryData(net.investorProfile, saved);
    void qc.invalidateQueries({ queryKey: ["dashboard"] });
    void qc.invalidateQueries({ queryKey: ["discover"] });
    return saved;
  };
}

/** Firm name and bio. */
export function InvestorProfileForm({ profile }: { profile: InvestorProfileData }) {
  const save = useSave();
  const { register, handleSubmit, setError, formState } = useForm<InvestorProfileValues>({
    resolver: zodResolver(investorProfileSchema),
    defaultValues: { firm_name: profile.firm_name ?? "", bio: profile.bio ?? "" },
  });
  const e = formState.errors;
  async function onSubmit(v: InvestorProfileValues) {
    try {
      await save({ firm_name: v.firm_name ?? "", bio: v.bio ?? "" });
      toast.success("Profile saved");
    } catch (err) {
      if (err instanceof ApiError) for (const d of err.details) setError(d.field as keyof InvestorProfileValues, { message: d.message });
      toast.error(errorMessage(err));
    }
  }
  return (
    <Card className="max-w-2xl p-5 sm:p-7">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field id="firm_name" label="Firm or fund name" error={e.firm_name?.message} hint="Shown to entrepreneurs in the investor directory.">
          <Input id="firm_name" maxLength={80} {...register("firm_name")} />
        </Field>
        <Field id="bio" label="About you" error={e.bio?.message} hint="Up to 600 characters. Do not include contact details: messages are the way to get in touch.">
          <Textarea id="bio" rows={4} {...register("bio")} />
        </Field>
        <div className="flex justify-end"><Button type="submit" loading={formState.isSubmitting}>Save profile</Button></div>
      </form>
    </Card>
  );
}

/** Investment interests used for the compatibility percentage. */
export function InvestorInterestsForm({ profile }: { profile: InvestorProfileData }) {
  const save = useSave();
  const { control, handleSubmit, setError, formState } = useForm<InterestsValues>({
    resolver: zodResolver(interestsSchema),
    defaultValues: {
      industries: profile.industries,
      stages: profile.stages,
      business_models: profile.business_models,
      locations: profile.locations,
      ticket_min_inr: profile.ticket_min_inr,
      ticket_max_inr: profile.ticket_max_inr,
      risk_preference: profile.risk_preference,
    },
  });
  const e = formState.errors;
  async function onSubmit(v: InterestsValues) {
    try {
      await save(v);
      toast.success("Interests saved. Your matches were recalculated.");
    } catch (err) {
      if (err instanceof ApiError) for (const d of err.details) setError(d.field as keyof InterestsValues, { message: d.message });
      toast.error(errorMessage(err));
    }
  }
  return (
    <Card className="max-w-3xl p-5 sm:p-7">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
        <p className="rounded-xl bg-softblue p-3 text-sm text-muted-onblue">
          These choices drive the compatibility percentage on the Discover page. A percentage only appears once you set at least one of them. Complete your investment interests to improve matching.
        </p>
        <Controller control={control} name="industries" render={({ field }) => <ChipSelect label="Industries" options={INDUSTRIES} value={field.value} onChange={field.onChange} max={12} error={e.industries?.message} />} />
        <Controller control={control} name="stages" render={({ field }) => <ChipSelect label="Stages" options={STAGES} value={field.value} onChange={field.onChange} max={5} error={e.stages?.message} />} />
        <Controller control={control} name="business_models" render={({ field }) => <ChipSelect label="Business models" options={BUSINESS_MODELS} value={field.value} onChange={field.onChange} max={7} error={e.business_models?.message} />} />
        <Controller
          control={control}
          name="locations"
          render={({ field }) => (
            <TagInput label="Preferred locations" value={field.value} onChange={field.onChange} max={10} placeholder="Type a city or region, then press Enter" hint="Whole words are matched, for example Pune matches Pune but not Punekar. Use Anywhere or Pan-India for no preference." error={e.locations?.message as string | undefined} />
          )}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="ticket_min_inr" label="Minimum ticket (INR, optional)" error={e.ticket_min_inr?.message}>
            <Controller control={control} name="ticket_min_inr" render={({ field }) => <MoneyInput id="ticket_min_inr" value={field.value} onChange={(v) => field.onChange(v ?? null)} />} />
          </Field>
          <Field id="ticket_max_inr" label="Maximum ticket (INR, optional)" error={e.ticket_max_inr?.message}>
            <Controller control={control} name="ticket_max_inr" render={({ field }) => <MoneyInput id="ticket_max_inr" value={field.value} onChange={(v) => field.onChange(v ?? null)} />} />
          </Field>
        </div>
        <Controller
          control={control}
          name="risk_preference"
          render={({ field }) => (
            <div role="group" aria-labelledby="risk-label" className="space-y-1.5">
              <p id="risk-label" className="text-sm font-semibold text-ink">Risk preference (optional)</p>
              <div className="flex flex-wrap gap-2">
                {RISKS.map(([v, l]) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={field.value === v}
                    onClick={() => field.onChange(field.value === v ? null : v)}
                    className={`rounded-full border px-3 py-1.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${field.value === v ? "border-brand bg-softblue text-brand-dark" : "border-line bg-white text-muted-onblue hover:bg-surface"}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
          )}
        />
        <div className="flex justify-end"><Button type="submit" loading={formState.isSubmitting}>Save interests</Button></div>
      </form>
    </Card>
  );
}
