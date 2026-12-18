import type { Metadata } from "next";
import { PageShell, Prose } from "@/components/marketing/page-shell";

export const metadata: Metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <PageShell title="Terms of Service" intro="VentureBridge AI is a capstone-grade product. These terms describe how to use it responsibly. They are not legal advice.">
      <Prose title="Use of the service">
        <p>Use the platform for your own startup work. Do not upload content you have no right to use, and do not try to access other users&apos; data.</p>
      </Prose>
      <Prose title="AI output">
        <p>AI-generated analysis is an estimate, not verified market data. It does not predict startup success and is not financial, legal or investment advice. Check important claims independently.</p>
      </Prose>
      <Prose title="Demo content">
        <p>Sample figures and example profiles on public pages are illustrations and are labelled as such.</p>
      </Prose>
      <Prose title="Availability">
        <p>The service is provided as is. Features marked as available in a later phase are not built yet.</p>
      </Prose>
    </PageShell>
  );
}
