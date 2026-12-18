"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/form";
import { AuthShell, applyFieldErrors } from "@/components/forms/auth-shell";
import { PasswordField } from "@/components/forms/password-field";
import { RoleCards } from "@/components/forms/role-cards";
import { api, ApiError } from "@/lib/api";
import { dashboardPath, useAuth } from "@/lib/auth";
import { registerSchema, type RegisterValues } from "@/lib/schemas/auth";
import type { Role, User } from "@/lib/types";

const ROLE_VALUES: Role[] = ["entrepreneur", "investor", "mentor"];

function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const { setUser } = useAuth();
  const [formError, setFormError] = React.useState<string | null>(null);
  const preselect = params.get("role");
  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      full_name: "",
      email: "",
      password: "",
      role: ROLE_VALUES.includes(preselect as Role) ? (preselect as Role) : undefined,
    },
  });
  const { register, handleSubmit, control, setError, formState } = form;

  async function onSubmit(values: RegisterValues) {
    setFormError(null);
    try {
      const res = await api.post<{ user: User }>("/auth/register", values);
      setUser(res.user);
      toast.success("Account created");
      router.replace(dashboardPath(res.user.role));
      router.refresh();
    } catch (e) {
      if (e instanceof ApiError) {
        const handled = applyFieldErrors(e.details, setError as never, ["full_name", "email", "password", "role"]);
        if (e.code === "EMAIL_TAKEN") setError("email", { message: e.message });
        else if (!handled) setFormError(e.status === 429 ? `Too many attempts. Try again in ${e.retryAfter ?? 60} seconds.` : e.message);
      } else {
        setFormError("We couldn't reach the server. Check your connection and try again.");
      }
    }
  }

  return (
    <AuthShell title="Create your account" subtitle="Join VentureBridge AI. It takes a minute." wide>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <Controller
          control={control}
          name="role"
          render={({ field }) => <RoleCards value={field.value} onChange={field.onChange} error={formState.errors.role?.message} />}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="full_name" label="Full name" error={formState.errors.full_name?.message}>
            <Input id="full_name" autoComplete="name" aria-invalid={!!formState.errors.full_name} {...register("full_name")} />
          </Field>
          <Field id="email" label="Email" error={formState.errors.email?.message}>
            <Input id="email" type="email" autoComplete="email" aria-invalid={!!formState.errors.email} {...register("email")} />
          </Field>
        </div>
        <Field id="password" label="Password" hint="At least 10 characters with a letter and a number." error={formState.errors.password?.message}>
          <PasswordField id="password" autoComplete="new-password" aria-invalid={!!formState.errors.password} {...register("password")} />
        </Field>
        {formError ? (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            {formError}
          </p>
        ) : null}
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
          Create account
        </Button>
      </form>
      <p className="mt-5 text-center text-sm text-muted-onblue">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-brand hover:underline">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}

export default function RegisterPage() {
  return (
    <React.Suspense fallback={null}>
      <RegisterForm />
    </React.Suspense>
  );
}
