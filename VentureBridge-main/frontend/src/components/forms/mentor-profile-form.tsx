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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChipSelect } from "@/components/forms/chip-select";
import { api, ApiError, errorMessage } from "@/lib/api";
import { AVAILABILITY, FUNCTIONS, net } from "@/lib/network";
import { mentorProfileSchema, type MentorProfileValues } from "@/lib/schemas/network";
import { INDUSTRIES, STAGES } from "@/lib/schemas/startup";
import type { MentorProfileData } from "@/lib/types";

export function MentorProfileForm({ profile }: { profile: MentorProfileData }) {
  const qc = useQueryClient();
  const { register, control, handleSubmit, setError, formState } = useForm<MentorProfileValues>({
    resolver: zodResolver(mentorProfileSchema),
    defaultValues: {
      headline: profile.headline,
      bio: profile.bio ?? "",
      specializations: profile.specializations,
      industries: profile.industries,
      stages: profile.stages,
      years_experience: profile.years_experience,
      availability: profile.availability,
    },
  });
  const e = formState.errors;

  async function onSubmit(v: MentorProfileValues) {
    try {
      const saved = await api.patch<MentorProfileData>("/mentors/me", { ...v, bio: v.bio ?? "" });
      qc.setQueryData(net.mentorProfile, saved);
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      toast.success("Profile saved");
    } catch (err) {
      if (err instanceof ApiError) for (const d of err.details) setError(d.field as keyof MentorProfileValues, { message: d.message });
      toast.error(errorMessage(err));
    }
  }

  return (
    <Card className="max-w-3xl p-5 sm:p-7">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
        <p className="rounded-xl bg-softblue p-3 text-sm text-muted-onblue">
          Entrepreneurs can find you in Mentor Connect once your profile has a headline. Your email is never shown.
        </p>
        <Field id="headline" label="Headline" required error={e.headline?.message} hint="One line, for example: Operations and go-to-market mentor.">
          <Input id="headline" maxLength={100} {...register("headline")} />
        </Field>
        <Field id="bio" label="About you" error={e.bio?.message} hint="Up to 800 characters.">
          <Textarea id="bio" rows={4} {...register("bio")} />
        </Field>
        <Controller control={control} name="specializations" render={({ field }) => <ChipSelect label="Functions you can help with" options={FUNCTIONS} value={field.value} onChange={field.onChange} max={8} error={e.specializations?.message} />} />
        <Controller control={control} name="industries" render={({ field }) => <ChipSelect label="Industries" options={INDUSTRIES} value={field.value} onChange={field.onChange} max={12} />} />
        <Controller control={control} name="stages" render={({ field }) => <ChipSelect label="Startup stages" options={STAGES} value={field.value} onChange={field.onChange} max={5} />} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="years_experience" label="Years of experience" error={e.years_experience?.message}>
            <Input id="years_experience" type="number" min={0} max={60} {...register("years_experience", { valueAsNumber: true })} />
          </Field>
          <Controller
            control={control}
            name="availability"
            render={({ field }) => (
              <Field id="availability" label="Availability" error={e.availability?.message}>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="availability"><SelectValue /></SelectTrigger>
                  <SelectContent>{AVAILABILITY.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
                </Select>
              </Field>
            )}
          />
        </div>
        <div className="flex justify-end"><Button type="submit" loading={formState.isSubmitting}>Save profile</Button></div>
      </form>
    </Card>
  );
}
