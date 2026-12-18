import { Badge } from "@/components/ui/badge";
import type { Competitor } from "@/lib/types";

const THREAT = { low: "success", medium: "warning", high: "danger" } as const;

/** Wide table that scrolls inside its own container, so the page never overflows horizontally. */
export function CompareTable({ rows }: { rows: Competitor[] }) {
  return (
    <div className="max-w-full overflow-x-auto rounded-2xl border border-line bg-white" tabIndex={0} role="region" aria-label="Competitor comparison table, scrolls sideways">
      <table className="w-full min-w-[920px] border-collapse text-left text-sm">
        <caption className="sr-only">Competitor types compared</caption>
        <thead className="bg-softblue text-xs font-bold uppercase tracking-wide text-brand-dark">
          <tr>
            {["Competitor type", "Industry", "Target audience", "Business model", "Strengths", "Weaknesses", "Opportunity for you", "Threat"].map((h) => (
              <th key={h} scope="col" className="px-3 py-2.5">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line align-top">
          {rows.map((r, i) => (
            <tr key={i}>
              <th scope="row" className="px-3 py-3 font-bold text-ink">{r.name_or_type}</th>
              <td className="px-3 py-3">{r.industry}</td>
              <td className="px-3 py-3">{r.target_audience}</td>
              <td className="px-3 py-3">{r.business_model}</td>
              <td className="px-3 py-3"><ul className="list-disc space-y-1 pl-4">{r.strengths.map((s, j) => <li key={j}>{s}</li>)}</ul></td>
              <td className="px-3 py-3"><ul className="list-disc space-y-1 pl-4">{r.weaknesses.map((s, j) => <li key={j}>{s}</li>)}</ul></td>
              <td className="px-3 py-3">{r.differentiation_opportunity}</td>
              <td className="px-3 py-3"><Badge variant={THREAT[r.threat_level]} className="capitalize">{r.threat_level}</Badge></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
