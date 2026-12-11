// filed.js — the landing hero's public figures: construction cost filed with
// the state in each metro over the last 24 months, split by map category.
// Totals only (no project names, places or addresses), built from market.json
// at deploy time by .github/scripts/filed-stats.mjs into site/filed.json,
// because market.json itself is members-only and never published.
import { categoryList, projectCategory } from './market.js';

/** The window the hero counts: filings registered in the last this-many months. */
export const FILED_MONTHS = 24;

/** The YYYY-MM-DD `months` months before `asOf` (YYYY-MM-DD), the window's first day. */
export function windowStart(asOf, months = FILED_MONTHS) {
  const d = new Date(`${String(asOf).slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - months);
  // The same day of the month, or the month's last day if it is shorter.
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

/**
 * Per-metro totals for the hero: every project with a positive filed cost and
 * a filing date inside the window, by its metro (project.city), with its cost
 * split by category. Metros are biggest first; costs are whole dollars.
 */
export function filedTotals(projects, asOf, months = FILED_MONTHS) {
  const since = windowStart(asOf, months);
  const until = String(asOf ?? '').slice(0, 10);
  const cats = categoryList();
  const byCity = new Map();
  let n = 0;
  let cost = 0;
  for (const p of projects ?? []) {
    const filed = String(p?.registered ?? '').slice(0, 10);
    if (!p?.city || !(p.cost > 0) || !filed || !since || filed < since || filed > until) continue;
    const row = byCity.get(p.city) ?? { city: p.city, n: 0, cost: 0, mix: Object.fromEntries(cats.map((c) => [c.key, 0])) };
    row.n += 1;
    row.cost += p.cost;
    row.mix[projectCategory(p)] += p.cost;
    byCity.set(p.city, row);
    n += 1;
    cost += p.cost;
  }
  const rows = [...byCity.values()]
    .map((r) => ({ ...r, cost: Math.round(r.cost), mix: Object.fromEntries(Object.entries(r.mix).map(([k, v]) => [k, Math.round(v)])) }))
    .sort((a, b) => b.cost - a.cost || a.city.localeCompare(b.city));
  return {
    asOf: until,
    since,
    months,
    n,
    cost: Math.round(cost),
    categories: cats.map(({ key, label, color }) => ({ key, label, color })),
    byCity: rows
  };
}
