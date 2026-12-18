// Two rules (design section 7).
// 1. Files under components/ (except components/marketing/) or app/ that import ScoreRing, ScoreRadar,
//    ScoreBars, ProjectionChart, MarketFunnel or SharedOutput must also import AiDisclaimer.
// 2. Files under components/marketing/ and lib/demo-data.ts must import DemoBadge when they import
//    ScoreRing, MiniGrowth or lib/demo-data; components/marketing/ must never import lib/api.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname, relative, sep } from "node:path";

const SRC = new URL("../src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const EXT = new Set([".ts", ".tsx"]);
const SCORE = /\b(ScoreRing|ScoreRadar|ScoreBars|ProjectionChart|MarketFunnel|SharedOutput)\b/;
const MARKETING_WATCH = /\b(ScoreRing|MiniGrowth)\b|lib\/demo-data/;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (EXT.has(extname(p))) out.push(p);
  }
  return out;
}

function importLines(text) {
  return (text.match(/^\s*import\s[^;]*?from\s*["'][^"']+["']/gm) ?? []).join("\n");
}

let bad = 0;
const fail = (file, msg) => {
  console.error(`${file}: ${msg}`);
  bad++;
};

const all = walk(SRC);
if (all.length === 0) {
  console.error(`check:ai-label found no files under ${SRC}`);
  process.exit(1);
}
for (const file of all) {
  const rel = relative(SRC, file).split(sep).join("/");
  const text = readFileSync(file, "utf8");
  const imports = importLines(text);
  const marketing = rel.startsWith("components/marketing/");
  const demo = rel === "lib/demo-data.ts";

  if (marketing || demo) {
    if (marketing && /lib\/api/.test(imports)) fail(rel, "marketing must not import lib/api");
    if (!demo && MARKETING_WATCH.test(imports) && !/\bDemoBadge\b/.test(imports))
      fail(rel, "marketing file uses demo figures or score widgets without importing DemoBadge");
    continue;
  }
  const isComponent = rel.startsWith("components/") && !rel.startsWith("components/charts/") && !rel.startsWith("components/ai/");
  const isApp = rel.startsWith("app/");
  if (isComponent || isApp) {
    if (SCORE.test(imports) && !/\bAiDisclaimer\b/.test(imports)) fail(rel, "uses a score/chart component without importing AiDisclaimer");
  }
}

if (bad) {
  console.error(`check:ai-label failed with ${bad} problem(s)`);
  process.exit(1);
}
console.log(`check:ai-label ok (${all.length} files scanned)`);
