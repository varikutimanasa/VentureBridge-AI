"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form";
import { AuthShell } from "@/components/forms/auth-shell";
import { PasswordField } from "@/components/forms/password-field";
import { api, ApiError } from "@/lib/api";
import { resetSchema, type ResetValues } from "@/lib/schemas/auth";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [token, setToken] = React.useState<string | null | undefined>(undefined);
  const [formError, setFormError] = React.useState<string | null>(null);
  const { register, handleSubmit, formState } = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { new_password: "", confirm: "" },
  });

  const seen = React.useRef<string | null | undefined>(undefined);

  React.useEffect(() => {
    if (seen.current !== undefined) {
      setToken(seen.current);
      return;
    }
    const m = /(?:^#|&)token=([^&]+)/.exec(window.location.hash);
    seen.current = m ? decodeURIComponent(m[1]!) : null;
    setToken(seen.current);
    // Clear the fragment so the token does not stay in the address bar or history.
    if (window.location.hash) history.replaceState(null, "", window.location.pathname + window.location.search);
  }, []);

  async function onSubmit(values: ResetValues) {
    if (!token) return;
    setFormError(null);
    try {
      await api.post("/auth/reset-password", { token, new_password: values.new_password });
      toast.success("Password updated. Please sign in.");
      router.replace("/login");
    } catch (e) {
      if (e instanceof ApiError && e.code === "RESET_TOKEN_INVALID") setToken(null);
      else setFormError(e instanceof ApiError ? e.details[0]?.message ?? e.message : "We couldn't reach the server. Please try again.");
    }
  }

  if (token === undefined) return <AuthShell title="Choose a new password">{null}</AuthShell>;

  if (token === null) {
    return (
      <AuthShell title="Reset link not valid">
        <p className="text-sm text-muted-onblue">This reset link is invalid or has expired. Request a new one.</p>
        <Button asChild className="mt-4 w-full" size="lg">
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" subtitle="Your reset link works once. After this you will sign in again.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field id="new_password" label="New password" hint="At least 10 characters with a letter and a number." error={formState.errors.new_password?.message}>
          <PasswordField id="new_password" autoComplete="new-password" aria-invalid={!!formState.errors.new_password} {...register("new_password")} />
        </Field>
        <Field id="confirm" label="Confirm new password" error={formState.errors.confirm?.message}>
          <PasswordField id="confirm" autoComplete="new-password" aria-invalid={!!formState.errors.confirm} {...register("confirm")} />
        </Field>
        {formError ? (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            {formError}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
          Update password
        </Button>
      </form>
    </AuthShell>
  );
}
