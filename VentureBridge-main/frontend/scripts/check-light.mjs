// Fails when dark-mode constructs appear in src/ (light theme only).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";

const ROOT = new URL("../src", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const EXT = new Set([".ts", ".tsx", ".css", ".js", ".jsx", ".mjs"]);
const PATTERNS = [
  [/(^|[\s"'`:])dark:/, "dark: class"],
  [/prefers-color-scheme\s*:\s*dark/, "prefers-color-scheme: dark"],
  [/\.dark\b/, ".dark selector"],
  [/darkMode/, "darkMode config"],
];

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (EXT.has(extname(p))) out.push(p);
  }
  return out;
}

let bad = 0;
const files = walk(ROOT);
if (files.length === 0) {
  console.error(`check:light found no files under ${ROOT}`);
  process.exit(1);
}
for (const file of files) {
  const lines = readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line, i) => {
    for (const [re, label] of PATTERNS) {
      if (re.test(line)) {
        console.error(`${file}:${i + 1}: ${label}`);
        bad++;
      }
    }
  });
}
if (bad) {
  console.error(`check:light failed with ${bad} problem(s)`);
  process.exit(1);
}
console.log(`check:light ok (${files.length} files scanned)`);
