import Link from "next/link";
import { Github, Linkedin, Twitter } from "lucide-react";
import { Logo } from "@/components/marketing/logo";
import { SOCIAL } from "@/lib/constants";

const SOCIALS = [
  { key: "linkedin", label: "LinkedIn", icon: Linkedin, url: SOCIAL.linkedin },
  { key: "x", label: "X", icon: Twitter, url: SOCIAL.x },
  { key: "github", label: "GitHub", icon: Github, url: SOCIAL.github },
];

export function Footer() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="container grid gap-10 py-12 md:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
        <div className="max-w-sm space-y-4">
          <Logo />
          <p className="text-sm text-muted-onblue">
            VentureBridge AI helps entrepreneurs validate ideas, build strategies, and connect with investors and
            mentors. AI output is an estimate, not verified market data.
          </p>
          <div className="flex gap-2">
            {SOCIALS.map(({ key, label, icon: Icon, url }) =>
              url ? (
                <a key={key} href={url} target="_blank" rel="noopener noreferrer" aria-label={label} className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-muted-onblue transition-colors hover:text-brand">
                  <Icon className="h-4 w-4" />
                </a>
              ) : (
                <span key={key} aria-label="Not configured" title={`${label} link not configured`} className="flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-slate-300">
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
              ),
            )}
          </div>
        </div>
        <FooterCol title="Features" links={[["AI Idea Validation", "/features#ai-idea-validation"], ["Market Intelligence", "/features#market-intelligence"], ["Investor Matching", "/features#investor-matching"], ["Expert Mentorship", "/features#expert-mentorship"], ["Startup Roadmap", "/features#startup-roadmap"]]} />
        <FooterCol title="Resources" links={[["How It Works", "/#how-it-works"], ["FAQ", "/features#faq"], ["Scoring Methodology", "/methodology"], ["About", "/about"]]} />
        <FooterCol title="Company" links={[["Privacy Policy", "/privacy"], ["Terms of Service", "/terms"], ["Contact", "/contact"]]} />
      </div>
      <div className="border-t border-line py-4 text-center text-xs text-muted-onblue">
        &copy; {new Date().getFullYear()} VentureBridge AI. A capstone-grade product. Sample figures on public pages are labelled as demo data.
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <nav aria-label={title}>
      <h2 className="mb-3 text-sm font-bold text-ink">{title}</h2>
      <ul className="space-y-2">
        {links.map(([label, href]) => (
          <li key={label}>
            <Link href={href} className="text-sm text-muted-onblue transition-colors hover:text-brand">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
