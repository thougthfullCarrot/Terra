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

  it('matches illustrations to the filing rather than its city or cost rank', () => {
    const view = marketData({asOf:'2026-12-21',projects:[
      {...project, city:'San Antonio', name:'SAT89/90 Data Center', id:'data', cost:765e6},
      {...project, city:'San Antonio', name:'S. Brazos Street', id:'brazos', cost:613.94e6},
      {...project, city:'San Antonio', name:'SAT Terminal C', id:'terminal', cost:569.2e6},
      {...project, city:'San Antonio', name:'Phase 2', facility:'Distribution Center', id:'warehouse', cost:20e6},
      {...project, city:'San Antonio', name:'Bulk fuel terminal', id:'fuel', cost:9e6}
    ]},'San Antonio');
    expect(Object.fromEntries(view.rows.map(row=>[row.id,'type' in row ? row.type : undefined]))).toEqual({
      data:1, brazos:-1, terminal:9, warehouse:2, fuel:-1
    });
  });
});

it('scopes a shared Galveston view to explicit city matches without duplicating Houston', () => {
  const shared = { asOf:'2026-01-31', projects:[
    {...project, id:'island', place:'GALVESTON'},
    {...project, id:'address', address:'9 Beach Rd, Galveston, TX 77550'},
    {...project, id:'mainland', name:'Galveston County', place:'League City'},
    {...project, id:'elsewhere', address:'1 Galveston St, Houston, TX'}
  ]};
  expect(marketData(shared,'Galveston').rows.map(r=>r.id)).toEqual(['island','address']);
  expect(marketData(shared,'Houston').rows).toHaveLength(4);
  const separate = {...shared, projects:[...shared.projects,{...project,city:'Galveston',id:'dedicated'}]};
  expect(marketData(separate,'Galveston').rows.map(r=>r.id)).toEqual(['dedicated']);
});
