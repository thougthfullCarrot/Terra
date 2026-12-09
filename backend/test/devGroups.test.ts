import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain browser modules
import { groupsEnabled, indexGroups, largestFiling, loadGroupDefinitions, matchingMembers, resetGroupDefinitions } from '../../site/devgroups.js';
// @ts-expect-error plain browser modules
import { filterProjects, matchesOwnText, setGroupSearchText } from '../../site/market.js';

/** The reviewed file as shipped, and filings shaped like the 2026-12-09 San Antonio data. */
const defs = JSON.parse(readFileSync(new URL('../../site/development-groups.json', import.meta.url), 'utf8'));
const f = (id: string, name: string, cost: number, over: Record<string, unknown> = {}) => ({ id, name, cost, city: 'San Antonio', status: 'Plans reviewed', registered: '2026-01-01', work: 'New construction', lat: 29.5, lng: -98.6, approximate: false, ...over });
const projects = [
  f('TABS2025017471', 'THE MERC RETAIL DEVELOPMENT - BUILDING #1 & #2', 5_840_000),
  f('TABS2025017477', 'THE MERC RETAIL DEVELOPMENT - BUILDING #3', 3_721_000),
  f('TABS2026023759', 'Sora Sushi', 250_000, { facility: 'Shops at the Merc Building #1' }),
  f('TABS2026019930', '26-0008 Pur and Simple - San Antonio, TX (5730 UTSA Blvd.)', 800_000),
  f('TABS2026022871', 'Black Family Hospitality - Hotel', 63_000_000, { approximate: true, status: 'Registered' }),
  f('TABS2026012456', 'Black Family Hospitality - Bathhouse', 8_396_005, { approximate: true }),
  f('TABS2026014988', 'COPT Potranco - Core Shell', 25_000_000),
  f('TABS2026017435', 'COPT Potranco - TI', 50_000_000, { status: 'Registered' }),
  f('TABS2027003296', '#26075 - The Fund - Package I - Sitework', 3_300_000),
  f('TABS2027006084', '#26075 - The Fund - Package II - Foundation & Superstructure', 6_500_000),
  f('TABS2026012572', 'Cibolo Crossing Phase II', 7_474_014, { place: 'Cibolo' }),
  f('TABS2026020339', 'Sprouts Farmers Market- Cibolo, TX', 3_000_000, { place: 'Cibolo' }),
  f('TABS2027001539', 'TMMTX Sitework 1', 200_000_000),
  f('TABS2026025188', 'TMMTX Make Space', 13_000_000),
  f('TABS2026023908', 'HEB FRSC W203', 175_000_000),
  f('TABS2027003482', 'HEB FRSC TRC/Deep Storage', 40_000_000),
  { ...f('CITY-SanAntonio-COM-SHL-PMT26-40400046', '1535 Nw Crossroads', 54_300_000), source: 'city' }
];

describe('reviewed development groups', () => {
  it('the shipped file: unique stable ids, candidates only, every member with evidence, and no group mixes markets', () => {
    const ids = defs.groups.map((g: { id: string }) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of defs.groups) {
      expect(g.id).toMatch(/^DEV-SA-\d{4}$/);
      expect(g.status).toBe('candidate');
      expect(g.why.length).toBeGreaterThan(40);
      for (const m of g.members) expect(m.evidence).toMatch(/TDLR page/);
    }
  });

  it('groups only the reviewed filings; Pur and Simple, campuses and city records stay separate', () => {
    const { groups, byProject } = indexGroups(defs, projects, 'San Antonio');
    expect(groups.map((g: { id: string }) => g.id)).toEqual(['DEV-SA-0001', 'DEV-SA-0002', 'DEV-SA-0003', 'DEV-SA-0004', 'DEV-SA-0005']);
    const grouped = new Set([...byProject.keys()].map((p: { id: string }) => p.id));
    for (const id of ['TABS2026019930', 'TABS2027001539', 'TABS2026025188', 'TABS2026023908', 'TABS2027003482', 'CITY-SanAntonio-COM-SHL-PMT26-40400046']) expect(grouped.has(id)).toBe(false);
    // Must-stay-separate pairs never share a group.
    for (const { ids } of defs.mustStaySeparate) {
      const gs = ids.map((id: string) => byProject.get(projects.find((p) => p.id === id))?.id).filter(Boolean);
      expect(new Set(gs).size).toBe(gs.length);
    }
  });

  it('keeps every filing as it was: no cost total, own status, dates and location label', () => {
    const before = JSON.stringify(projects);
    const { groups } = indexGroups(defs, projects, 'San Antonio');
    expect(JSON.stringify(projects)).toBe(before);
    const bfh = groups.find((g: { id: string }) => g.id === 'DEV-SA-0002');
    expect(largestFiling(bfh)).toMatchObject({ id: 'TABS2026022871', cost: 63_000_000 });
    expect(bfh).not.toHaveProperty('cost');
    expect(bfh.present.map((p: { status: string }) => p.status)).toEqual(['Registered', 'Plans reviewed']);
  });

  it('a withdrawn group stops showing, and its filings stay listed and searchable by their own names', () => {
    const withdrawn = { ...defs, groups: defs.groups.map((g: { id: string }) => (g.id === 'DEV-SA-0003' ? { ...g, status: 'withdrawn' } : g)) };
    const { groups, byProject } = indexGroups(withdrawn, projects, 'San Antonio');
    expect(groups.map((g: { id: string }) => g.id)).not.toContain('DEV-SA-0003');
    expect(byProject.has(projects[6])).toBe(false);
    expect(filterProjects(projects, { query: 'copt' }).map((p: { id: string }) => p.id)).toEqual(['TABS2026014988', 'TABS2026017435']);
  });

  it('a member missing from the data is listed as missing; a group with one filing left is not shown', () => {
    const fewer = projects.filter((p) => p.id !== 'TABS2026023759');
    const merc = indexGroups(defs, fewer, 'San Antonio').groups.find((g: { id: string }) => g.id === 'DEV-SA-0001');
    expect(merc.members.find((m: { id: string; project: unknown }) => m.id === 'TABS2026023759').project).toBeNull();
    const lone = projects.filter((p) => p.id !== 'TABS2026012456');
    expect(indexGroups(defs, lone, 'San Antonio').groups.map((g: { id: string }) => g.id)).not.toContain('DEV-SA-0002');
  });

  it('search finds every member through the development name and tells own matches apart', () => {
    const { groups } = indexGroups(defs, projects, 'San Antonio');
    for (const g of groups) for (const p of g.present) setGroupSearchText(p, `${g.name} ${g.id}`);
    expect(filterProjects(projects, { query: 'black family hospitality' }).map((p: { id: string }) => p.id)).toEqual(['TABS2026022871', 'TABS2026012456']);
    expect(filterProjects(projects, { query: 'DEV-SA-0004' }).map((p: { id: string }) => p.id)).toEqual(['TABS2027003296', 'TABS2027006084']);
    const hits = filterProjects(projects, { query: 'sprouts' });
    expect(hits.map((p: { id: string }) => p.id)).toEqual(['TABS2026020339']);
    const cibolo = filterProjects(projects, { query: 'cibolo crossing phase' });
    expect(cibolo.map((p: { id: string }) => p.id)).toEqual(['TABS2026012572', 'TABS2026020339']);
    expect(cibolo.map((p: { id: string }) => matchesOwnText(p, 'cibolo crossing phase'))).toEqual([true, false]);
  });

  it('filters apply to filings, and the group says how many of its filings match', () => {
    const { groups } = indexGroups(defs, projects, 'San Antonio');
    const copt = groups.find((g: { id: string }) => g.id === 'DEV-SA-0003');
    const shown = new Set(filterProjects(projects, { status: 'Registered' }));
    expect(matchingMembers(copt, shown)).toEqual({ n: 1, of: 2 });
  });

  it('is off unless the site setting is on, and then reads the file once', async () => {
    resetGroupDefinitions();
    expect(groupsEnabled({ developmentGroups: false })).toBe(false);
    expect(await loadGroupDefinitions(() => Promise.reject(new Error('no fetch when off')), { developmentGroups: false })).toBeNull();
    let calls = 0;
    const fetcher = async () => (calls++, new Response(JSON.stringify(defs)));
    await loadGroupDefinitions(fetcher, { developmentGroups: true });
    await loadGroupDefinitions(fetcher, { developmentGroups: true });
    expect(calls).toBe(1);
    resetGroupDefinitions();
  });
});
