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

  it('carries concise descriptions from verified uses or the filing scope', () => {
    const entries = sample(
      {id:'TABS2026014396',name:'Project Ranger',scope:'New ground up tri temperature distribution facility.'},
      {id:'new',scope:'ePlan: Commercial Expedited Review - [PUBLIC PROJECT] New library and meeting rooms.'},
      {id:'long',scope:'New community center with a reading room, a kitchen and a public gathering space. ' + 'Additional site work. '.repeat(12)},
      {id:'empty',scope:'N/A',work:'Addition',place:'Houston'},
      {id:'sized',work:'New construction',place:'Houston',squareFeet:18000},
      {id:'waiting',work:'New construction',place:'Houston',awaiting:true}
    );
    const description = Object.fromEntries(entries.rows.map(row=>[row.id,'description' in row ? row.description : undefined]));
    expect(description.TABS2026014396).toContain('temperature-controlled distribution');
    expect(description.new).toBe('New library and meeting rooms.');
    expect(String(description.long).length).toBeLessThanOrEqual(160);
    expect(description.empty).toBe('Addition filing in Houston. No scope description provided.');
    expect(description.sized).toBe('New construction filing in Houston. The filing lists 18,000 sq ft.');
    expect(description.waiting).toBe('New construction filing in Houston. Scope details are pending.');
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

  it('covers confirmed building uses and leaves unrelated facilities unmodeled', () => {
    const view=sample(
      {id:'TABS2027008322',name:'Project Falcon'},
      {id:'TABS2026006348',name:'DA12-1'},
      {id:'TABS2025019126',name:'VERVE College Station'},
      {id:'convention',name:'ACCX-C1',facility:'Austin Convention Center'},
      {id:'parking',name:'2 PARKING GARAGE BUILDING'},
      {id:'sports',name:'City of Odessa Sports Complex'},
      {id:'dock',name:'Infrastructure, Dock Improvements and Ship FF & E Phase 2'},
      {id:'housing',name:'Student Housing Complex'},
      {id:'cancer',name:'MD Anderson Cancer Center Sugar Land'},
      {id:'turtle',name:'TAMUG - Sea Turtle Hospital'},
      {id:'scope',name:'Phase 2',scope:'Construction of a new data center, including offices.'},
      {id:'accessory',name:'100 Main St',scope:'Addition of signage to a site near a parking garage.'}
    );
    expect(Object.fromEntries(view.rows.map(row=>[row.id,'type' in row ? row.type : undefined]))).toEqual({
      TABS2027008322:1,TABS2026006348:1,TABS2025019126:3,
      convention:11,parking:13,sports:12,dock:14,housing:3,cancer:6,turtle:-1,scope:1,accessory:-1
    });
  });

  it('uses the verified state filings and Austin permit groups for the eight featured projects', () => {
    const state = sample(
      {id:'TABS2026017750',name:'Project Seafox'},
      {id:'TABS2026014396',name:'Project Ranger'},
      {id:'TABS2025016173',name:'ECISD CTE'},
      {id:'TABS2026003338',name:'Texas A&M University Aplin Center'},
      {id:'TABS2026012186',name:'Texas A&M Semiconductor Institute'},
      {id:'TABS2025016968',name:'New Braunfels Utilites Headquarters'}
    );
    expect(state.rows.map(row=>'type' in row ? row.type : undefined)).toEqual([1,2,8,17,17,17]);
    const city = marketData({asOf:'2026-12-22',projects:[
      {...project,city:'Austin',source:'city',id:'CITY-Austin-2025-154146 BP',name:'6915 Bridge Point Pkwy'},
      {...project,city:'Austin',source:'city',id:'CITY-Austin-2026-137246 BP',name:'500 E 3rd St'},
      {...project,city:'Austin',source:'city',id:'CITY-Austin-other',name:'6915 Bridge Point Pkwy',aliases:['2025-154146 BP']},
      {...project,city:'Austin',source:'city',id:'CITY-Austin-unrelated',name:'500 E 3rd St'}
    ]},'Austin');
    expect(city.rows.map(row=>'type' in row ? row.type : undefined)).toEqual([3,11,3,-1]);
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
