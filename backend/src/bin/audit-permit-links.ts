/**
 * Read-only: re-runs the city permit step for one market against the last
 * build's TABS filings and reports what the evidence rule changes, compared
 * with what that build published. Reads the city's live permit data; writes
 * only the report.
 *
 *   npm run audit:permit-links -- --file ../site/developments/san-antonio.json --out ../permit-links.md
 */
import { readFile, writeFile } from 'node:fs/promises';
import { fetchCityPermitProjects, PERMIT_SOURCES } from '../market/cityPermits.js';
import type { Development } from '../market/developments.js';
import type { City } from '../types.js';

const arg = (name: string, fallback = '') => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1]! : fallback;
};
const file = arg('file', '../site/developments/san-antonio.json');
const out = arg('out', '../permit-links.md');

const data = JSON.parse(await readFile(file, 'utf8')) as { asOf: string; city: City; projects: Development[] };
const market = data.city ?? data.projects[0]?.city;
const before = data.projects;
const permitNumber = (a: string) => /^[A-Z]{2,4}-[A-Z]{2,4}-/i.test(a);
const oldCity = before.filter((p) => p.source === 'city');
const oldTabs = before.filter((p) => (p.source ?? 'tabs') === 'tabs');

// The TABS filings as they were before the city step: no aliases, no borrowed point.
const fresh: Development[] = oldTabs.map((p) => {
  const q: Development = { ...p, aliases: undefined };
  delete q.aliases;
  if (p.locatedFrom || p.location?.method === 'same-site-permit') {
    q.lat = q.lng = null;
    q.approximate = false;
    delete q.locatedFrom;
    delete q.location;
  }
  return q;
});
const lines: string[] = [];
const city = await fetchCityPermitProjects([market], new Date(data.asOf), fresh, {
  sources: PERMIT_SOURCES.filter((s) => s.market === market),
  minValue: 50_000,
  max: Number.POSITIVE_INFINITY,
  log: (l) => lines.push(l)
});

const permitsOf = (p: Development | undefined) => (p?.aliases ?? []).filter(permitNumber);
const byId = new Map(fresh.map((p) => [p.id, p]));
const report: string[] = [`# Permit links audit: ${market}`, '', `Build data as of ${data.asOf}; city permits read live ${new Date().toISOString()}.`, ''];

const lostAliases = oldTabs.filter((p) => permitsOf(p).some((a) => !permitsOf(byId.get(p.id)).includes(a)));
const keptAliases = oldTabs.filter((p) => permitsOf(p).length && permitsOf(byId.get(p.id)).length);
const gained = oldTabs.filter((p) => permitsOf(byId.get(p.id)).some((a) => !permitsOf(p).includes(a)));
const nonPermit = oldTabs.filter((p) => (p.aliases ?? []).some((a) => !permitNumber(a)));
report.push('## Summary', '');
report.push(`- TABS filings: ${oldTabs.length}. City permit projects listed before: ${oldCity.length}; after: ${city.length}.`);
report.push(`- Filings that carried city permit numbers before: ${oldTabs.filter((p) => permitsOf(p).length).length}; after: ${fresh.filter((p) => permitsOf(p).length).length}.`);
report.push(`- Filings that lose at least one permit number: ${lostAliases.length}. Filings that keep some: ${keptAliases.length}. Filings that gain one: ${gained.length}.`);
report.push(`- Filings that carried non-permit names as aliases before: ${nonPermit.length}.`);
const pointBefore = oldTabs.filter((p) => p.locatedFrom);
const pointAfter = fresh.filter((p) => p.locatedFrom);
report.push(`- Filings pinned from a city permit point before: ${pointBefore.length}; after: ${pointAfter.length}.`);

const oldKeys = new Set(oldCity.map((p) => p.aliases?.[0] ?? p.id));
const newOnes = city.filter((p) => !oldKeys.has(p.aliases?.[0] ?? p.id));
const newKeys = new Set(city.map((p) => p.aliases?.[0] ?? p.id));
const gone = oldCity.filter((p) => !newKeys.has(p.aliases?.[0] ?? p.id));
report.push(`- City permit projects now listed that were hidden before: ${newOnes.length}. Listed before but not now: ${gone.length}.`, '');

report.push('## Permit numbers removed from filings', '', '| Filing | Name | Removed | Still has |', '|---|---|---|---|');
for (const p of lostAliases) {
  const now = permitsOf(byId.get(p.id));
  report.push(`| ${p.id} | ${p.name} | ${permitsOf(p).filter((a) => !now.includes(a)).join(', ')} | ${now.join(', ') || '-'} |`);
}
report.push('', '## Permit numbers added to filings', '', '| Filing | Name | Added |', '|---|---|---|');
for (const p of gained) report.push(`| ${p.id} | ${p.name} | ${permitsOf(byId.get(p.id)).filter((a) => !permitsOf(p).includes(a)).join(', ')} |`);
report.push('', '## Points that changed', '', '| Filing | Name | Before | After |', '|---|---|---|---|');
for (const p of oldTabs) {
  const q = byId.get(p.id)!;
  if ((p.locatedFrom ?? '') === (q.locatedFrom ?? '')) continue;
  report.push(`| ${p.id} | ${p.name} | ${p.locatedFrom ?? (p.approximate ? 'ZIP area' : p.lat != null ? 'own geocode' : 'none')} | ${q.locatedFrom ?? 'own point or ZIP area (decided later in the build)'} |`);
}
report.push('', '## City permit projects now listed on their own', '', '| Permit | Address | Value | Why not joined |', '|---|---|---|---|');
const why = new Map(lines.map((l) => /permit (\S+): kept separate from (.*)$/.exec(l)).filter(Boolean).map((m) => [m![1]!, m![2]!]));
for (const p of newOnes.sort((a, b) => b.cost - a.cost)) report.push(`| ${p.aliases?.[0] ?? p.id} | ${p.address} | $${p.cost.toLocaleString('en-US')} | ${why.get(p.aliases?.[0] ?? '') ?? 'no TABS filing at a same site'} |`);
report.push('', '## Listed before, not now', '', '| Permit | Address | Value |', '|---|---|---|');
for (const p of gone) report.push(`| ${p.aliases?.[0] ?? p.id} | ${p.address} | $${p.cost.toLocaleString('en-US')} |`);
report.push('', '## Step log', '', '```', ...lines, '```');
await writeFile(out, report.join('\n') + '\n');
console.log(report.slice(0, 16).join('\n'));
