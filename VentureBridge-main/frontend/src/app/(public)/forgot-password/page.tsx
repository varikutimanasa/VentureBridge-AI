"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/form";
import { AuthShell } from "@/components/forms/auth-shell";
import { api, ApiError } from "@/lib/api";
import { forgotSchema, type ForgotValues } from "@/lib/schemas/auth";
import type { Health } from "@/lib/types";

const DEV_NOTE = "Email delivery is not configured. In development, the reset link is written to the backend log.";
const OFF_NOTE = "Password reset by email is not available on this server.";

export default function ForgotPasswordPage() {
  const health = useQuery({ queryKey: ["health"], queryFn: () => api.get<Health>("/health"), retry: 0 });
  const mode = health.data?.password_reset;
  const [done, setDone] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<ForgotValues>({ resolver: zodResolver(forgotSchema), defaultValues: { email: "" } });
  const unavailable = mode === "unavailable";

  async function onSubmit(values: ForgotValues) {
    setFormError(null);
    try {
      await api.post("/auth/forgot-password", values);
      setDone(DEV_NOTE);
    } catch (e) {
      if (e instanceof ApiError && e.code === "NOT_CONFIGURED") setFormError(OFF_NOTE);
      else if (e instanceof ApiError && e.status === 429) setFormError(`Too many requests. Try again in ${e.retryAfter ?? 60} seconds.`);
      else setFormError(e instanceof ApiError ? e.message : "We couldn't reach the server. Please try again.");
    }
  }

  return (
    <AuthShell title="Reset your password" subtitle="Enter your account email to request a reset link.">
      <p role="note" className="mb-4 flex items-start gap-2 rounded-lg bg-softblue px-3 py-2.5 text-sm text-muted-onblue">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-brand" aria-hidden />
        {health.isLoading ? "Checking reset availability..." : unavailable ? OFF_NOTE : mode === "backend_log" ? DEV_NOTE : "Could not check whether password reset is available. You can still try."}
      </p>
      {done ? (
        <div role="status" className="space-y-3">
          <p className="rounded-lg bg-green-50 px-3 py-2.5 text-sm font-medium text-success-text">
            If an account exists for this email, a reset link was written to the backend log. No email was sent.
          </p>
          <p className="text-sm text-muted-onblue">The link expires in 30 minutes and works once. Open it in this browser to choose a new password.</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Field id="email" label="Email" error={formState.errors.email?.message}>
            <Input id="email" type="email" autoComplete="email" disabled={unavailable} aria-invalid={!!formState.errors.email} {...register("email")} />
          </Field>
          {formError ? (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
              {formError}
            </p>
          ) : null}
          <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting} disabled={unavailable}>
            Request reset link
          </Button>
        </form>
      )}
      <p className="mt-5 text-center text-sm">
        <Link href="/login" className="font-semibold text-brand hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthShell>
  );
}
