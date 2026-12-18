import { AlertTriangle, ShieldAlert, ShieldCheck, TrendingUp } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Quadrant, SwotContent } from "@/lib/types";

const QUADRANTS: {
  key: Quadrant;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  box: string;
  head: string;
  dot: string;
}[] = [
  { key: "strengths", title: "Strengths", icon: ShieldCheck, box: "border-green-200 bg-green-50", head: "text-success-text", dot: "marker:text-success" },
  { key: "weaknesses", title: "Weaknesses", icon: AlertTriangle, box: "border-amber-300 bg-amber-100", head: "text-navy", dot: "marker:text-warning" },
  { key: "opportunities", title: "Opportunities", icon: TrendingUp, box: "border-blue-200 bg-softblue", head: "text-brand-dark", dot: "marker:text-brand" },
  { key: "threats", title: "Threats", icon: ShieldAlert, box: "border-red-200 bg-red-50", head: "text-red-700", dot: "marker:text-danger" },
];

/** Four tinted quadrants with bullets and a short explanation. Colour is never the only cue: each has an icon and title. */
export function QuadrantSwot({ content }: { content: SwotContent }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {QUADRANTS.map(({ key, title, icon: Icon, box, head, dot }) => (
        <section key={key} aria-labelledby={`swot-${key}`} className={cn("rounded-2xl border p-5", box)}>
          <h2 id={`swot-${key}`} className={cn("mb-3 flex items-center gap-2 text-lg font-bold", head)}>
            <Icon className="h-5 w-5" aria-hidden />
            {title}
          </h2>
          <ul className={cn("list-disc space-y-2 pl-5 text-sm text-ink", dot)}>
            {content[key].map((p, i) => (
              <li key={i}>
                <span className="font-semibold">{p.point}.</span> {p.detail}
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t border-black/10 pt-3 text-sm text-slate-700">{content.explanation[key]}</p>
        </section>
      ))}
    </div>
  );
}
