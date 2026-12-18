"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/form";
import { AuthShell } from "@/components/forms/auth-shell";
import { PasswordField } from "@/components/forms/password-field";
import { api, ApiError } from "@/lib/api";
import { dashboardPath, useAuth } from "@/lib/auth";
import { loginSchema, type LoginValues } from "@/lib/schemas/auth";
import type { User } from "@/lib/types";

function safeNext(next: string | null): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return null;
  // Reject backslashes and control characters: browsers treat "/\host" as "//host".
  // eslint-disable-next-line no-control-regex
  if (/[\\\u0000-\u001f\u007f]/.test(next) || /^\/(%5c|%2f)/i.test(next)) return null;
  try {
    const u = new URL(next, "http://x.invalid");
    if (u.origin !== "http://x.invalid") return null;
  } catch {
    return null;
  }
  return next;
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { setUser } = useAuth();
  const [formError, setFormError] = React.useState<string | null>(null);
  const form = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const { register, handleSubmit, formState } = form;
  const expired = params.get("reason") === "expired";

  async function onSubmit(values: LoginValues) {
    setFormError(null);
    try {
      const res = await api.post<{ user: User }>("/auth/login", values);
      setUser(res.user);
      router.replace(safeNext(params.get("next")) ?? dashboardPath(res.user.role));
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError) {
        setFormError(e.status === 429 ? `Too many attempts. Try again in ${e.retryAfter ?? 60} seconds.` : e.message);
      } else {
        setFormError("We couldn't reach the server. Check your connection and try again.");
      }
      toast.error("Sign in failed");
    }
  }

  return (
    <AuthShell title="Welcome back" subtitle="Sign in to continue building your startup.">
      {expired ? (
        <p role="status" className="mb-4 rounded-lg bg-amber-100 px-3 py-2 text-sm text-navy">
          Session expired. Please sign in again.
        </p>
      ) : null}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Field id="email" label="Email" error={formState.errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!formState.errors.email} {...register("email")} />
        </Field>
        <Field id="password" label="Password" error={formState.errors.password?.message}>
          <PasswordField id="password" autoComplete="current-password" aria-invalid={!!formState.errors.password} {...register("password")} />
        </Field>
        {formError ? (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            {formError}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
          Sign in
        </Button>
      </form>
      <div className="mt-5 flex flex-col items-center gap-2 text-sm">
        <Link href="/forgot-password" className="font-semibold text-brand hover:underline">
          Forgot your password?
        </Link>
        <p className="text-muted-onblue">
          New here?{" "}
          <Link href="/register" className="font-semibold text-brand hover:underline">
            Create an account
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense fallback={null}>
      <LoginForm />
    </React.Suspense>
  );
}
