import { describe, expect, it } from 'vitest';
import { metroCounts } from '../../site/devoverview.js';
import { neighborhoods } from '../../site/neighborhoods.js';
import { TEXAS_PLACES } from '../../site/live.js';

describe('statewide development map', () => {
  const cities = ['Dallas', 'Houston'];
  const projects = [{ city: 'Dallas' }, { city: 'Houston' }, { city: 'Houston' }];
  it('uses complete filing counts and sorts the largest first', () => {
    const metros = [{ city: 'Dallas', filings: 6 }, { city: 'Houston', filings: 8 }];
    expect(metroCounts({ metros, projects }, cities).map(m => m.filings)).toEqual([8, 6]);
  });
  it.each([undefined, { filings: 0 }, { filings: 1 }, { filings: 5, complete: false }])('keeps counts comparable on a partial read %j', source => {
    const metros = [{ city: 'Dallas', filings: 6 }, { city: 'Houston', ...source }];
    const result = metroCounts({ projects, metros }, cities);
    expect(result.map(m => m.filings)).toEqual([2, 1]);
    expect(result.every(m => m.useListed)).toBe(true);
  });
  it('has three distinct nearby centers for each of the eleven markets', () => {
    expect(Object.keys(neighborhoods)).toHaveLength(11);
    for (const [city, picks] of Object.entries(neighborhoods)) {
      const [lng, lat] = TEXAS_PLACES[city]!;
      expect(new Set(picks.map(p => p[0])).size).toBe(3);
      expect(new Set(picks.map(p => p.slice(1).join())).size).toBe(3);
      for (const [, y, x] of picks) expect(Math.hypot(x-lng, y-lat)).toBeLessThan(0.4);
    }
  });
});
