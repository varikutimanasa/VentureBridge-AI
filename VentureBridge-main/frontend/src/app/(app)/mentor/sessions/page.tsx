import { PageHeader } from "@/components/app/page-header";
import { SessionsPanel } from "@/components/app/sessions-panel";

export default function MentorSessionsPage() {
  return (
    <div>
      <PageHeader title="Sessions" description="Your mentoring sessions. Times are shown in your local time zone." />
      <SessionsPanel role="mentor" />
    </div>
  );
}
