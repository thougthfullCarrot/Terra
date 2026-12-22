import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync(new URL('../../site/copper/landing.html', import.meta.url), 'utf8');

describe('Copper public tour', () => {
  it('compiles the inline tour and keeps its startup check in the initializing script', () => {
    const scripts = Array.from(source.matchAll(/<script>([\s\S]*?)<\/script>/g), m => m[1] ?? '');
    expect(scripts.length).toBeGreaterThan(0);
    for (const js of scripts) expect(() => new Function(js)).not.toThrow();
    expect(scripts.find(js => js.includes('window.landingReady=true'))).toContain('window.frameElement.publicTotals');
  });
  it('uses public totals and delegates account actions to the existing gate', () => {
    expect(source).toContain('href="#access-signin"');
    expect(source).toContain('window.frameElement?.openAccount');
    expect(source).not.toMatch(/live-(news|events)\.json|markets\.json|postings\.json|SUPABASE_SERVICE/);
  });
});

it('loads all Home filings before the first visit to Markets and reuses the list', async () => {
  const {vi} = await import('vitest');
  vi.stubGlobal('document', {getElementById: () => ({replaceChildren() {},querySelector(){return null},removeAttribute() {}})});
  vi.stubGlobal('location', {hash:'#home'});
  try {
    vi.doMock('../../site/contour.js', () => ({field:vi.fn()}));
    // @ts-expect-error The production DOM view is plain JavaScript without declarations.
    const {metroProjects, setMarketLoader} = await import('../../site/markets-view.js');
    const projects = [{city:'Dallas', id:1}, {city:'Dallas', id:2}];
    const full = vi.fn(async () => ({projects}));
    setMarketLoader(async () => ({markets:[{}], developments:{
      files:{Dallas:'dallas.json'}, projects:projects.slice(0,1)
    }}), full);
    expect(await Promise.all([metroProjects('Dallas'),metroProjects('Dallas')])).toEqual([projects,projects]);
    expect(await metroProjects('Dallas')).toEqual(projects);
    expect(full).toHaveBeenCalledTimes(1);
    const coastal = [{city:'Houston', place:'Galveston', id:3}, {city:'Houston', place:'Houston', id:4}];
    const shared = vi.fn(async () => ({projects:coastal}));
    setMarketLoader(async () => ({markets:[{}], developments:{
      files:{Houston:'houston.json'}, projects:[]
    }}), shared);
    expect(await metroProjects('Galveston')).toEqual(coastal.slice(0,1));
    expect(await metroProjects('Houston')).toEqual(coastal);
    expect(shared).toHaveBeenCalledTimes(1);
    setMarketLoader(null);
    expect(await metroProjects('Dallas')).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});
