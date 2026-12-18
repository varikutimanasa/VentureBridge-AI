"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/app/page-header";
import { PasswordField } from "@/components/forms/password-field";
import { PageSkeleton } from "@/components/states";
import { api, ApiError, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { changePasswordSchema, nameSchema, type ChangePasswordValues, type NameValues } from "@/lib/schemas/auth";
import type { User } from "@/lib/types";

function NameForm({ user }: { user: User }) {
  const { setUser } = useAuth();
  const { register, handleSubmit, setError, formState } = useForm<NameValues>({ resolver: zodResolver(nameSchema), defaultValues: { full_name: user.full_name } });
  async function onSubmit(values: NameValues) {
    try {
      const me = await api.patch<User>("/auth/me", values);
      setUser(me);
      toast.success("Name updated");
    } catch (e) {
      if (e instanceof ApiError) for (const d of e.details) setError("full_name", { message: d.message });
      toast.error(errorMessage(e));
    }
  }
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-lg font-bold">Account</h2>
      <p className="mt-1 text-sm text-muted-onblue">Signed in as {user.email} ({user.role}).</p>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
        <Field id="full_name" label="Full name" error={formState.errors.full_name?.message}>
          <Input id="full_name" autoComplete="name" {...register("full_name")} />
        </Field>
        <Button type="submit" loading={formState.isSubmitting}>Save name</Button>
      </form>
    </Card>
  );
}

function PasswordForm() {
  const { setUser } = useAuth();
  const { register, handleSubmit, reset, setError, formState } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { current_password: "", new_password: "", confirm: "" },
  });
  const e = formState.errors;
  async function onSubmit(values: ChangePasswordValues) {
    try {
      const res = await api.post<{ user: User }>("/auth/change-password", { current_password: values.current_password, new_password: values.new_password });
      setUser(res.user);
      reset();
      toast.success("Password changed. Other devices were signed out.");
    } catch (err) {
      if (err instanceof ApiError && err.code === "INVALID_CREDENTIALS") setError("current_password", { message: err.message });
      else if (err instanceof ApiError && err.details.length) setError("new_password", { message: err.details[0]!.message });
      else toast.error(errorMessage(err));
    }
  }
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-lg font-bold">Change password</h2>
      <p className="mt-1 text-sm text-muted-onblue">You stay signed in here. Every other session is signed out.</p>
      <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-4" noValidate>
        <Field id="current_password" label="Current password" error={e.current_password?.message}>
          <PasswordField id="current_password" autoComplete="current-password" {...register("current_password")} />
        </Field>
        <Field id="new_password" label="New password" hint="At least 10 characters with a letter and a number." error={e.new_password?.message}>
          <PasswordField id="new_password" autoComplete="new-password" {...register("new_password")} />
        </Field>
        <Field id="confirm" label="Confirm new password" error={e.confirm?.message}>
          <PasswordField id="confirm" autoComplete="new-password" {...register("confirm")} />
        </Field>
        <Button type="submit" loading={formState.isSubmitting}>Change password</Button>
      </form>
    </Card>
  );
}

export default function SettingsPage() {
  const { user, loading } = useAuth();
  if (loading || !user) return <PageSkeleton />;
  return (
    <div>
      <PageHeader title="Settings" description="Manage your account." actions={user.is_demo ? <Badge variant="warning">Demo account</Badge> : undefined} />
      <div className="grid max-w-3xl gap-6">
        <NameForm user={user} />
        <PasswordForm />
      </div>
    </div>
  );
}
