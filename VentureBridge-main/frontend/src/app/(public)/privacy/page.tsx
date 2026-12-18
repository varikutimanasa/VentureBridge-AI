import type { Metadata } from "next";
import { PageShell, Prose } from "@/components/marketing/page-shell";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <PageShell title="Privacy Policy" intro="VentureBridge AI is a capstone-grade product. This page describes what the software actually does. It is not legal advice.">
      <Prose title="What is stored">
        <p>Your name, email, a hashed password (argon2), your startup ideas and drafts, generated reports, notifications, profile text, connection and mentorship requests, session details, mentor feedback, roadmap milestones and the messages you send. Messages are plain text stored on the server. Passwords are never stored in plain text.</p>
      </Prose>
      <Prose title="What is shared">
        <p>Nothing is shared unless you choose it. A startup is private by default. If you make it discoverable, investors see an overview plus only the sections you turn on, and your name stays hidden from them until you accept a connection. A mentor sees your startup only after they accept your request, and loses access when the mentorship ends. Your startup roadmap is visible only to you and to mentors with an accepted mentorship, who can also update it. Your email address is never shown to other users, and your available resources are never shared.</p>
      </Prose>
      <Prose title="AI processing">
        <p>When a Gemini API key is configured on the server, the details of the startup you analyse are sent to Google&apos;s Gemini API to produce the analysis. Without a key, a local template is used and nothing leaves the server. The key is never exposed to your browser.</p>
      </Prose>
      <Prose title="Cookies">
        <p>Sign-in uses httpOnly cookies. A readable role hint cookie is used only to route you to the right dashboard.</p>
      </Prose>
      <Prose title="Email">
        <p>No email is sent. In development the password reset link is written to the backend log.</p>
      </Prose>
    </PageShell>
  );
}
