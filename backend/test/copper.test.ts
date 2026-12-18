import {describe, expect, it} from 'vitest';
import {marketData} from '../../site/copper.js';

const project = { city: 'Houston', name: 'Building', id: 'example', registered: '2026-01-01', lat: 29.7, lng: -95.3, cost: 1234000 };
function sample(...changes: Record<string, unknown>[]) {
  return marketData({ asOf: '2026-01-31', projects: changes.map(change => ({...project, ...change})) }, 'Houston');
}

describe('Copper metro data', () => {
  it('scopes the list to the metro and keeps coordinates in map order', () => {
    const view = sample({}, {city:'Dallas'});
    expect(view.rows.map(r=>r.ll)).toEqual([[-95.3,29.7]]);
    expect(view.locations).toHaveLength(3);
  });
  it('keeps unverified records searchable without a site position', () => {
    const view = sample({approximate:true}, {lng:null}, {location:{method:'none'}}, {lat:Infinity});
    expect(view.rows.map(r=>r.a)).toEqual([1,2,2,2]);
    expect(view.rows.every(r=>!r.ll)).toBe(true);
  });
  it('uses the last 24 calendar months at the feed date', () => {
    expect(sample({registered:'2024-01-31'}, {registered:'2024-02-01'}, {}, {registered:'2026-02-01'}, {registered:null}).rows.map(r=>r.month)).toEqual([-1,0,23,-1,-1]);
  });
  it('only links to HTTPS filings', () => {
    expect(sample({url:'javascript:void(0)'}, {url:'https://example.org/record'}).rows.map(r=>r.source)).toEqual(['','https://example.org/record']);
  });
});
