import type { Metadata } from "next";
import Link from "next/link";
import { PageShell, Prose } from "@/components/marketing/page-shell";

export const metadata: Metadata = { title: "Contact" };

export default function ContactPage() {
  return (
    <PageShell title="Contact" intro="VentureBridge AI is a capstone-grade product and has no support inbox or contact form.">
      <Prose title="Need help?">
        <p>Read the <Link href="/features#faq" className="font-semibold text-brand hover:underline">frequently asked questions</Link> or the <Link href="/methodology" className="font-semibold text-brand hover:underline">scoring methodology</Link>.</p>
        <p>If you run this project yourself, contact the person who deployed it. Password reset emails are not sent: in development the link is written to the backend log.</p>
      </Prose>
    </PageShell>
  );
}
