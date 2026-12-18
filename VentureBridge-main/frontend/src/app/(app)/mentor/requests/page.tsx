import { MentorshipList } from "@/components/app/mentorship-list";
import { PageHeader } from "@/components/app/page-header";

export default function MentorRequestsPage() {
  return (
    <div>
      <PageHeader
        title="Mentorship requests"
        description="Until you accept a request you only see the startup name, industry, stage and the founder's goal. Accepting unlocks the startup's shared details."
      />
      <MentorshipList role="mentor" />
    </div>
  );
}
