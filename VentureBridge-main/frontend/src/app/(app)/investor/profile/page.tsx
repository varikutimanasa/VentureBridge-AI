"use client";

import { useQuery } from "@tanstack/react-query";
import { InvestorProfileForm } from "@/components/forms/investor-forms";
import { PageHeader } from "@/components/app/page-header";
import { ErrorState, PageSkeleton } from "@/components/states";
import { api } from "@/lib/api";
import { net } from "@/lib/network";
import type { InvestorProfileData } from "@/lib/types";

export default function InvestorProfilePage() {
  const q = useQuery({ queryKey: net.investorProfile, queryFn: () => api.get<InvestorProfileData>("/investors/me"), gcTime: 0 });
  return (
    <div>
      <PageHeader title="Your investor profile" description="Entrepreneurs can see your name, firm, bio and interests in the investor directory once you save a profile. Your email is never shown." />
      {q.isLoading ? <PageSkeleton /> : q.isError || !q.data ? <ErrorState onRetry={() => q.refetch()} /> : <InvestorProfileForm profile={q.data} />}
    </div>
  );
}
