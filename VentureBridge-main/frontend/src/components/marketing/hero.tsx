import Link from "next/link";
import { Brain, Handshake, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FadeIn } from "@/components/motion";
import { DashboardPreview } from "@/components/marketing/dashboard-preview";

const VALUES = [
  { icon: Brain, label: "AI-Powered Insights" },
  { icon: Users, label: "Investor Connections" },
  { icon: Handshake, label: "Expert Mentorship" },
];

export function Hero() {
  return (
    <section id="home" className="relative overflow-hidden bg-gradient-to-b from-white to-surface">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[480px] w-[900px] -translate-x-1/2 rounded-full bg-brand/[0.07] blur-3xl" aria-hidden />
      <div className="container relative grid grid-cols-1 items-center gap-12 py-14 lg:grid-cols-2 lg:py-24">
        <FadeIn className="min-w-0">
          <Badge className="mb-5 px-3 py-1 text-sm">AI-Powered Startup Ecosystem</Badge>
          <h1 className="text-hero text-ink">
            Turn Your <span className="text-brand">Startup Idea</span> Into Your Next Big Success.
          </h1>
          <p className="mt-5 max-w-xl text-[17px] text-muted-onblue">
            Validate your business idea, uncover market opportunities, build winning strategies, connect with investors,
            and grow with expert mentorship. All in one intelligent platform.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Button asChild size="lg">
              <Link href="/register?role=entrepreneur">Validate Your Idea</Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link href="/#features">Explore Platform</Link>
            </Button>
          </div>
          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-3">
            {VALUES.map(({ icon: Icon, label }) => (
              <li key={label} className="flex items-center gap-2 text-sm font-semibold text-ink">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-softteal text-teal-text">
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                {label}
              </li>
            ))}
          </ul>
        </FadeIn>
        <FadeIn delay={0.1} className="min-w-0">
          <DashboardPreview />
        </FadeIn>
      </div>
    </section>
  );
}
