import { PageHeader } from "@/components/app/page-header";
import { StartupWizard } from "@/components/forms/startup-wizard";

export const metadata = { title: "New startup idea" };

export default function NewStartupPage() {
  return (
    <div>
      <PageHeader title="Validate a New Idea" description="Four short steps. Your progress is saved automatically as a draft." />
      <StartupWizard />
    </div>
  );
}
