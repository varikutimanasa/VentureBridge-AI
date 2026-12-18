"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/form";
import { Input, Textarea } from "@/components/ui/input";
import { PageHeader } from "@/components/app/page-header";
import { ErrorState, PageSkeleton } from "@/components/states";
import { api, ApiError, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { profileSchema, type ProfileValues } from "@/lib/schemas/startup";
import type { EntrepreneurProfile } from "@/lib/types";

function ProfileForm({ profile }: { profile: EntrepreneurProfile }) {
  const qc = useQueryClient();
  const { refresh } = useAuth();
  const { register, handleSubmit, setError, formState } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { headline: profile.headline ?? "", bio: profile.bio ?? "", location: profile.location ?? "", background: profile.background ?? "" },
  });
  const e = formState.errors;

  async function onSubmit(values: ProfileValues) {
    try {
      await api.patch("/entrepreneurs/me", values);
      toast.success("Profile saved");
      void qc.invalidateQueries({ queryKey: ["profile"] });
      void refresh();
    } catch (err) {
      if (err instanceof ApiError) for (const d of err.details) setError((d.field.split(".").pop() ?? d.field) as keyof ProfileValues, { message: d.message });
      toast.error(errorMessage(err));
    }
  }

  return (
    <Card className="max-w-2xl p-5 sm:p-7">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field id="headline" label="Headline" error={e.headline?.message} hint="One line about you. Example: Second-time founder in agritech.">
          <Input id="headline" {...register("headline")} />
        </Field>
        <Field id="location" label="Location" error={e.location?.message}>
          <Input id="location" {...register("location")} />
        </Field>
        <Field id="bio" label="About you" error={e.bio?.message} hint="Up to 600 characters.">
          <Textarea id="bio" rows={4} {...register("bio")} />
        </Field>
        <Field id="background" label="Background and experience" error={e.background?.message} hint="Up to 500 characters.">
          <Textarea id="background" rows={3} {...register("background")} />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" loading={formState.isSubmitting}>Save profile</Button>
        </div>
      </form>
    </Card>
  );
}

export default function ProfilePage() {
  const q = useQuery({ queryKey: ["profile"], queryFn: () => api.get<EntrepreneurProfile>("/entrepreneurs/me"), gcTime: 0 });
  return (
    <div>
      <PageHeader title="Your profile" description="Optional details about you. Nothing here is shown to other users in this phase." />
      {q.isLoading ? <PageSkeleton /> : q.isError || !q.data ? <ErrorState onRetry={() => q.refetch()} /> : <ProfileForm profile={q.data} />}
    </div>
  );
}
