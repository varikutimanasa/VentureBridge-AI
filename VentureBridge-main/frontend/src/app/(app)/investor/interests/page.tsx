"use client";

import { useQuery } from "@tanstack/react-query";
import { InvestorInterestsForm } from "@/components/forms/investor-forms";
import { PageHeader } from "@/components/app/page-header";
import { ErrorState, PageSkeleton } from "@/components/states";
import { api } from "@/lib/api";
import { net } from "@/lib/network";
import type { InvestorProfileData } from "@/lib/types";

export default function InterestsPage() {
  const q = useQuery({ queryKey: net.investorProfile, queryFn: () => api.get<InvestorProfileData>("/investors/me"), gcTime: 0 });
  return (
    <div>
      <PageHeader title="Investment interests" description="Tell us what you look for. Matching uses only these stated preferences." />
      {q.isLoading ? <PageSkeleton /> : q.isError || !q.data ? <ErrorState onRetry={() => q.refetch()} /> : <InvestorInterestsForm profile={q.data} />}
    </div>
  );
}
