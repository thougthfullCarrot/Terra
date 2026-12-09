// devgroups.js — reviewed groups of related Development Map filings.
//
// A group (site/development-groups.json) is written by hand from the original
// sources and links filings that are parts of one development: a shell and
// its tenant finish-out, bid packages, a hotel and its separately permitted
// bathhouse. Grouping is a layer over the filings, never a merge:
//   - every filing keeps its own id, pin, status, dates, location label,
//     source link and Follow button;
//   - costs are never added up (estimates can repeat or overlap);
//   - a withdrawn group simply stops showing, and nothing keyed by a filing
//     (follows, links) changes.
// Off unless the site's developmentGroups setting is on.

import { CONFIG } from './config.js';

/** Statuses shown on the map. "withdrawn" is kept in the file, never shown. */
const SHOWN = new Set(['candidate', 'approved']);

let loaded = null;

/** Whether grouping is on for this site build. */
export function groupsEnabled(config = CONFIG) {
  return Boolean(config?.developmentGroups);
}

/** The reviewed definitions, once; null when grouping is off or the file is missing. */
export function loadGroupDefinitions(fetcher = globalThis.fetch, config = CONFIG) {
  if (!groupsEnabled(config)) return Promise.resolve(null);
  loaded ??= fetcher('development-groups.json', { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  return loaded;
}

/** For tests: forget the loaded file. */
export function resetGroupDefinitions() {
  loaded = null;
}

/**
 * The groups that apply to one market's projects. A group shows only when it
 * is candidate or approved and at least two of its members are in the data;
 * members not in the data are listed as missing, never invented.
 * Returns { groups, byProject } where byProject maps a project to its group.
 */
export function indexGroups(defs, projects, city) {
  const byId = new Map();
  for (const p of projects ?? []) if (p.city === city && (p.source ?? 'tabs') === 'tabs') byId.set(p.id, p);
  const groups = [];
  const byProject = new Map();
  const seen = new Set();
  for (const def of defs?.groups ?? []) {
    if (def.market !== city || !SHOWN.has(def.status) || !def.id || seen.has(def.id)) continue;
    seen.add(def.id);
    const members = (def.members ?? []).map((m) => ({ ...m, project: byId.get(m.id) ?? null }));
    const present = members.filter((m) => m.project && !byProject.has(m.project));
    if (present.length < 2) continue;
    const group = {
      id: def.id,
      name: def.name,
      status: def.status,
      why: def.why ?? '',
      conflicts: def.conflicts ?? [],
      members: members.filter((m) => !m.project || present.includes(m)),
      present: present.map((m) => m.project)
    };
    groups.push(group);
    for (const m of present) byProject.set(m.project, group);
  }
  return { groups, byProject };
}

/** The member with the largest estimate, labelled as such: never a total. */
export function largestFiling(group) {
  return group.present.reduce((best, p) => (p.cost > (best?.cost ?? -1) ? p : best), null);
}

/** "2 of 3 filings" for how many of a group's present members pass the current filters. */
export function matchingMembers(group, shown) {
  const n = group.present.filter((p) => shown.has(p)).length;
  return { n, of: group.present.length };
}
