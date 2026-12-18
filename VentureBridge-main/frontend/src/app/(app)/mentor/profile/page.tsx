"use client";

import { useQuery } from "@tanstack/react-query";
import { MentorProfileForm } from "@/components/forms/mentor-profile-form";
import { PageHeader } from "@/components/app/page-header";
import { ErrorState, PageSkeleton } from "@/components/states";
import { api } from "@/lib/api";
import { net } from "@/lib/network";
import type { MentorProfileData } from "@/lib/types";

export default function MentorProfilePage() {
  const q = useQuery({ queryKey: net.mentorProfile, queryFn: () => api.get<MentorProfileData>("/mentors/me"), gcTime: 0 });
  return (
    <div>
      <PageHeader title="Your mentor profile" description="Entrepreneurs see your name, headline, bio, expertise and availability in Mentor Connect." />
      {q.isLoading ? <PageSkeleton /> : q.isError || !q.data ? <ErrorState onRetry={() => q.refetch()} /> : <MentorProfileForm profile={q.data} />}
    </div>
  );
}
