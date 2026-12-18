import { ConnectionList } from "@/components/app/connection-list";
import { PageHeader } from "@/components/app/page-header";

export default function InvestorConnectionsPage() {
  return (
    <div>
      <PageHeader
        title="Connection requests"
        description="Requests you sent and received. The founder's name is shown only after a connection is accepted. Contact happens through Messages, so nobody's email is shared."
      />
      <ConnectionList role="investor" />
    </div>
  );
}
