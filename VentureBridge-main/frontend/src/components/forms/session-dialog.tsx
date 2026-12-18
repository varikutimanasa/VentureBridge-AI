"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { api, ApiError, errorMessage } from "@/lib/api";
import { localInputValue, localZoneName } from "@/lib/network";
import { sessionSchema, type SessionValues } from "@/lib/schemas/network";
import type { SessionItem } from "@/lib/types";

/** Collects a time in the browser's zone and sends it as UTC with an offset (design section 6). */
export function SessionDialog({ mentorshipId, trigger, onCreated }: { mentorshipId: string; trigger: React.ReactNode; onCreated?: (s: SessionItem) => void }) {
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const zone = React.useMemo(localZoneName, []);
  const { register, handleSubmit, reset, setError, formState } = useForm<SessionValues>({
    resolver: zodResolver(sessionSchema),
    defaultValues: { when: "", duration_minutes: 45, topic: "" },
  });
  const e = formState.errors;

  React.useEffect(() => {
    if (open) reset({ when: localInputValue(60), duration_minutes: 45, topic: "" });
  }, [open, reset]);

  async function onSubmit(v: SessionValues) {
    const when = new Date(v.when);
    if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
      setError("when", { message: "Choose a time in the future." });
      return;
    }
    try {
      const created = await api.post<SessionItem>(`/mentorships/${mentorshipId}/sessions`, {
        scheduled_at: when.toISOString(),
        duration_minutes: v.duration_minutes,
        topic: v.topic,
      });
      toast.success("Session scheduled");
      void qc.invalidateQueries({ queryKey: ["sessions"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      onCreated?.(created);
      setOpen(false);
    } catch (err) {
      if (err instanceof ApiError) for (const d of err.details) setError(d.field === "scheduled_at" ? "when" : (d.field as keyof SessionValues), { message: d.message });
      toast.error(errorMessage(err, "Could not schedule the session."));
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
          <DialogHeader>
            <DialogTitle>Schedule a session</DialogTitle>
            <DialogDescription>The other person is notified. Times are shown in your local time zone ({zone}).</DialogDescription>
          </DialogHeader>
          <Field id="session-when" label={`Date and time (${zone})`} required error={e.when?.message}>
            <Input id="session-when" type="datetime-local" {...register("when")} />
          </Field>
          <Field id="session-duration" label="Duration (minutes)" required error={e.duration_minutes?.message} hint="15 to 240, in steps of 5.">
            <Input id="session-duration" type="number" min={15} max={240} step={5} {...register("duration_minutes", { valueAsNumber: true })} />
          </Field>
          <Field id="session-topic" label="Topic" required error={e.topic?.message}>
            <Input id="session-topic" maxLength={120} {...register("topic")} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" loading={formState.isSubmitting}>Schedule</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
