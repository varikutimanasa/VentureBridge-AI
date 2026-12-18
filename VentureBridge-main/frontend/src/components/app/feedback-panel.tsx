"use client";

import * as React from "react";
import { MessageSquareText } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/form";
import { Input, Textarea } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/states";
import { api, ApiError, errorMessage } from "@/lib/api";
import { SECTION_OPTIONS } from "@/lib/network";
import { feedbackSchema, type FeedbackValues } from "@/lib/schemas/network";
import type { FeedbackItem, Paged } from "@/lib/types";
import { formatDate } from "@/lib/utils";

/** Mentor feedback for one startup. Mentors can post; the owner can only read. */
export function FeedbackPanel({ startupId, canPost }: { startupId: string; canPost: boolean }) {
  const qc = useQueryClient();
  const key = ["feedback", startupId] as const;
  const q = useQuery({ queryKey: key, queryFn: () => api.get<Paged<FeedbackItem>>(`/startups/${startupId}/feedback`) });
  const { register, control, handleSubmit, reset, setError, formState } = useForm<FeedbackValues>({
    resolver: zodResolver(feedbackSchema),
    defaultValues: { kind: "feedback", section: "none", title: "", body: "" },
  });
  const e = formState.errors;

  async function onSubmit(v: FeedbackValues) {
    try {
      await api.post(`/startups/${startupId}/feedback`, { kind: v.kind, section: v.section === "none" ? null : v.section, title: v.title, body: v.body });
      toast.success("Feedback sent. The founder was notified.");
      reset({ kind: "feedback", section: "none", title: "", body: "" });
      void qc.invalidateQueries({ queryKey: key });
    } catch (err) {
      if (err instanceof ApiError) for (const d of err.details) setError(d.field as keyof FeedbackValues, { message: d.message });
      toast.error(errorMessage(err, "Could not send the feedback."));
    }
  }

  return (
    <div className="space-y-5">
      {canPost ? (
        <Card className="p-5">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <h3 className="text-base font-bold">Give feedback or guidance</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={control}
                name="kind"
                render={({ field }) => (
                  <Field id="fb-kind" label="Type">
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="fb-kind"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="feedback">Feedback on what exists</SelectItem>
                        <SelectItem value="guidance">Guidance on what to do next</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />
              <Controller
                control={control}
                name="section"
                render={({ field }) => (
                  <Field id="fb-section" label="About">
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="fb-section"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">The startup in general</SelectItem>
                        {SECTION_OPTIONS.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              />
            </div>
            <Field id="fb-title" label="Title" required error={e.title?.message}>
              <Input id="fb-title" maxLength={120} {...register("title")} />
            </Field>
            <Field id="fb-body" label="Message" required error={e.body?.message}>
              <Textarea id="fb-body" rows={4} maxLength={2000} {...register("body")} />
            </Field>
            <div className="flex justify-end"><Button type="submit" loading={formState.isSubmitting}>Send feedback</Button></div>
          </form>
        </Card>
      ) : null}

      {q.isLoading ? (
        <PageSkeleton />
      ) : q.isError || !q.data ? (
        <ErrorState onRetry={() => q.refetch()} />
      ) : q.data.items.length === 0 ? (
        <EmptyState icon={MessageSquareText} title="No feedback yet" description={canPost ? "Your feedback appears here after you send it." : "Feedback from your mentors appears here."} />
      ) : (
        <ul className="space-y-3">
          {q.data.items.map((f) => (
            <li key={f.id}>
              <Card className="space-y-2 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-base font-bold">{f.title}</p>
                  <Badge variant={f.kind === "guidance" ? "teal" : "default"}>{f.kind === "guidance" ? "Guidance" : "Feedback"}</Badge>
                  {f.section ? <Badge variant="outline">{SECTION_OPTIONS.find(([k]) => k === f.section)?.[1] ?? f.section}</Badge> : null}
                </div>
                <p className="whitespace-pre-wrap break-words text-sm">{f.body}</p>
                <p className="text-xs text-muted-onblue">{f.mentor.full_name} · {formatDate(f.posted_at)}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
