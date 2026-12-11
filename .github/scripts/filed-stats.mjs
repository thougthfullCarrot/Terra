// Writes site/filed.json, the landing hero's public figures: filed construction
// cost per metro over the last 24 months, split by map category (site/filed.js).
// Totals only. Runs on the built site folder before the members-only market
// files are removed, reading market.json and any per-market files it names.
//
//   node .github/scripts/filed-stats.mjs site
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = resolve(process.argv[2] ?? 'site');
const { filedTotals } = await import(pathToFileURL(join(dir, 'filed.js')).href);
let market;
try {
  market = JSON.parse(await readFile(join(dir, 'market.json'), 'utf8'));
} catch {
  console.log('No market.json in this build; filed.json not written.');
  process.exit(0);
}
const data = market.developments;
if (!data?.projects?.length || !data.asOf) {
  console.log('market.json has no development projects; filed.json not written.');
  process.exit(0);
}
let projects = data.projects;
// Each market's full list is its own file (developments/<market>.json): count those, not the headline few.
for (const [city, path] of Object.entries(data.files ?? {})) {
  const file = JSON.parse(await readFile(join(dir, path), 'utf8'));
  projects = [...projects.filter((p) => p.city !== city), ...file.projects];
}
const out = { generatedAt: new Date().toISOString(), ...filedTotals(projects, data.asOf) };
await writeFile(join(dir, 'filed.json'), `${JSON.stringify(out)}\n`);
console.log(`filed.json: ${out.n} filings, $${(out.cost / 1e9).toFixed(1)}B across ${out.byCity.length} metros since ${out.since}`);
