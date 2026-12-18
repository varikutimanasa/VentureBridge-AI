"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form";
import { Textarea } from "@/components/ui/input";
import { ApiError, errorMessage } from "@/lib/api";
import { requestSchema } from "@/lib/schemas/network";

/** One short text (connection message or mentorship goal, 1 to 500 characters) sent through `onSubmit`. */
export function RequestDialog({
  trigger,
  title,
  description,
  fieldLabel,
  placeholder,
  submitLabel,
  onSubmit,
  disabled,
}: {
  trigger: React.ReactNode;
  title: string;
  description: string;
  fieldLabel: string;
  placeholder?: string;
  submitLabel: string;
  onSubmit: (text: string) => Promise<unknown>;
  disabled?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [text, setText] = React.useState("");
  const [error, setError] = React.useState<string | undefined>();
  const [busy, setBusy] = React.useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = requestSchema.safeParse({ text });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message);
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await onSubmit(parsed.data.text);
      setOpen(false);
      setText("");
    } catch (err) {
      if (err instanceof ApiError && err.details.length) setError(err.details[0]?.message);
      toast.error(errorMessage(err, "Could not send the request."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && setOpen(o)}>
      <DialogTrigger asChild disabled={disabled}>{trigger}</DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4" noValidate>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <Field id="request-text" label={fieldLabel} required error={error} hint={`${text.trim().length}/500 characters`}>
            <Textarea id="request-text" rows={4} maxLength={600} value={text} placeholder={placeholder} onChange={(e) => setText(e.target.value)} aria-invalid={!!error} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
            <Button type="submit" loading={busy}>{submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
