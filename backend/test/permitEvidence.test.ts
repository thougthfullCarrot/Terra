import { describe, expect, it } from 'vitest';
import { fetchCityPermitProjects, isTenantWork, matchPermitProject, sanAntonioPermit, type PermitRow, type PermitSource } from '../src/market/cityPermits.js';
import type { Development } from '../src/market/developments.js';

/**
 * Regression cases from the 2026-12-09 San Antonio audit
 * (/mnt/project-files/dev-map-grouping/): city permit numbers were copied to
 * every TABS filing at an address, and a city permit project was hidden
 * whenever any TABS filing shared its address. Shapes follow the real TDLR
 * pages and City of San Antonio permit rows read that day.
 */

const NOW = new Date('2026-12-09T00:00:00Z');

function tabs(over: Partial<Development> & Pick<Development, 'id' | 'name' | 'address' | 'cost'>): Development {
  return {
    city: 'San Antonio',
    place: 'San Antonio',
    facility: null,
    status: 'Plans reviewed',
    work: 'New construction',
    registered: '2026-01-01',
    start: null,
    end: null,
    owner: null,
    tenant: null,
    designFirm: null,
    scope: null,
    squareFeet: null,
    isPublic: false,
    lat: null,
    lng: null,
    approximate: false,
    developerUrl: '',
    developerDirect: false,
    url: `https://www.tdlr.texas.gov/TABS/Projects/${over.id}`,
    ...over
  };
}

function row(permit: string, type: string, name: string, address: string, value: number, at: [number, number] | null = [-98.6, 29.57]): PermitRow {
  return {
    'PERMIT TYPE': type,
    'PERMIT #': permit,
    'PROJECT NAME': name,
    'WORK TYPE': 'New',
    ADDRESS: address,
    X_COORD: at ? String(at[0]) : null,
    Y_COORD: at ? String(at[1]) : null,
    'DATE SUBMITTED': '2026-01-01',
    'DATE ISSUED': '2026-06-13',
    'DECLARED VALUATION': String(value),
    'AREA (SF)': '0',
    'PRIMARY CONTACT': null
  };
}

const source = (rows: PermitRow[], locate?: PermitSource['locate']): PermitSource => ({
  name: 'San Antonio',
  market: 'San Antonio',
  fetch: async () => rows.map(sanAntonioPermit).filter((p) => p !== null),
  ...(locate ? { locate } : {})
});

async function run(filings: Development[], rows: PermitRow[], locate?: PermitSource['locate']) {
  const lines: string[] = [];
  const city = await fetchCityPermitProjects(['San Antonio'], NOW, filings, { sources: [source(rows, locate)], minValue: 50_000, max: Number.POSITIVE_INFINITY, log: (l) => lines.push(l) });
  return { city, lines };
}

describe('city permits join a TABS filing only on evidence', () => {
  it('The Merc: shell permits go to the shell filings, never to the tenant build-outs', async () => {
    const merc12 = tabs({ id: 'TABS2025017471', name: 'THE MERC RETAIL DEVELOPMENT - BUILDING #1 & #2', facility: 'BUILDING #1 & #2', address: '5734 UTSA Blvd, San Antonio, TX 78243', cost: 5_840_000, scope: 'TWO ONE-STORY NON-SPRINKLERED STEEL FRAMED RETAIL SHELL AND ASSOCIATED SITE WORK' });
    const merc3 = tabs({ id: 'TABS2025017477', name: 'THE MERC RETAIL DEVELOPMENT - BUILDING #3', facility: 'BUILDING #3', address: '5730 UTSA Blvd, San Antonio, TX 78243', cost: 3_721_000, scope: 'ONE-STORY FULLY-SPRINKLERED STEEL FRAMED RETAIL SHELL' });
    const sora = tabs({ id: 'TABS2026023759', name: 'Sora Sushi', facility: 'Shops at the Merc Building #1', address: '5734 UTSA Blvd., Suites 105-107, San Antonio, TX 78249', cost: 250_000, scope: 'Interior build-out for a 5,200 S.F. restaurant' });
    const pur = tabs({ id: 'TABS2026019930', name: '26-0008 Pur and Simple - San Antonio, TX (5730 UTSA Blvd.)', facility: 'Pur and Simple', address: '5730 UTSA Blvd, San Antonio, TX 78249', cost: 800_000, scope: 'New tenant fit-out' });
    const { city } = await run(
      [merc12, merc3, sora, pur],
      [
        row('COM-SHL-PMT25-40400053', 'Comm Shell Permit', 'Building No: 1; Unit No: N/A', '5734 UTSA BLVD, SAN ANTONIO, TEXAS 78249', 5_841_002),
        row('COM-SHL-PMT25-40400054', 'Comm Shell Permit', 'Building No: 2; Unit No: N/A', '5734 UTSA BLVD, SAN ANTINIO, TX 78249', 5_841_002),
        row('COM-SHL-PMT25-40400055', 'Comm Shell Permit', 'Building No: 1; Unit No: N/A', '5730 UTSA BLVD, City of San Antonio, TX 78249', 3_723_500)
      ]
    );
    expect(merc12.aliases).toEqual(expect.arrayContaining(['COM-SHL-PMT25-40400053', 'COM-SHL-PMT25-40400054']));
    expect(merc3.aliases).toEqual(expect.arrayContaining(['COM-SHL-PMT25-40400055']));
    expect(sora.aliases ?? []).toEqual([]);
    expect(pur.aliases ?? []).toEqual([]);
    expect(sora.locatedFrom).toBeUndefined();
    // Both shell permits are the shells' own filings, so neither is listed twice.
    expect(city).toEqual([]);
  });

  it('COPT Potranco: the shell permit joins the core-and-shell filing, not the tenant finish-out', async () => {
    const shell = tabs({ id: 'TABS2026014988', name: 'COPT Potranco - Core Shell', facility: 'Building B', address: '1535 NW Crossroads, San Antonio, TX 78251', cost: 25_000_000, scope: 'A new construction of a two-story core and shell building for a future single tenant computer data center.' });
    const ti = tabs({ id: 'TABS2026017435', name: 'COPT Potranco - TI', facility: 'Building B', address: '1535 NW Crossroads, San Antonio, TX 78251', cost: 50_000_000, scope: 'Tenant finish out work at an existing two-story core and shell building for a single tenant computer data center.' });
    const { city } = await run([shell, ti], [row('COM-SHL-PMT26-40400046', 'Comm Shell Permit', 'COPT', '1535 NW CROSSROADS, City of San Antonio, TX 78251', 54_300_000, [-98.63791, 29.45207])]);
    expect(shell.aliases).toContain('COM-SHL-PMT26-40400046');
    expect(shell.locatedFrom).toBe('City permit COM-SHL-PMT26-40400046 at this address');
    expect(ti.aliases ?? []).toEqual([]);
    expect(ti.lat).toBeNull();
    expect(city).toEqual([]);
  });

  it('Toyota: a new building at the plant stays its own project instead of hiding behind site-work filings', async () => {
    const owner = 'Toyota Motor Manufacturing Texas';
    const sitework = tabs({ id: 'TABS2027001539', name: 'TMMTX Sitework 1', facility: owner, owner, address: '1 Lone Star Pass, San Antonio, TX 78264', cost: 200_000_000, scope: 'Site work for future building expansion' });
    const space = tabs({ id: 'TABS2026025188', name: 'TMMTX Make Space', facility: owner, owner, address: '1 Lone Star Pass, San Antonio, TX 78264', cost: 13_000_000, scope: 'Added pavement, fence, lighting & guard booth for West Trailer Yard and Team Member parking areas.' });
    const trailer = tabs({ id: 'TABS2027004390', name: 'Toyota South Trailer City Parking Lot 1,2,3', facility: 'Toyota Motor Manufacturing TX', address: '1 Lone Star Pass, San Antonio, TX 78264', cost: 900_000, scope: 'Scrape Ground, base installation, asphalt and 2 Temporary Modular Buildings' });
    const { city, lines } = await run(
      [sitework, space, trailer],
      [
        row('COM-BLG-PMT25-40200180', 'Comm New Building Permit', 'TMMTX Project Plan B Building No: 52', '1 LONE STAR PASS, City of San Antonio, TX 78264', 33_000_000),
        row('COM-BLG-PMT26-40200337', 'Comm New Building Permit', 'TMMTX TEMPORARY KITCHEN CONCESSION TRAILERS', '1 LONE STAR PASS, City of San Antonio, TX 78264', 895_000)
      ]
    );
    for (const f of [sitework, space, trailer]) {
      expect(f.aliases ?? []).toEqual([]);
      expect(f.locatedFrom).toBeUndefined();
    }
    expect(city.map((p) => p.aliases?.[0])).toEqual(['COM-BLG-PMT25-40200180']);
    expect(lines.join('\n')).toMatch(/COM-BLG-PMT25-40200180: kept separate from .*equal evidence/);
  });

  it('Freeport: the unit 165 shell permit goes only to the filing whose estimate is close to it, never to DP World', async () => {
    const dp = tabs({ id: 'TABS2026022183', name: 'DP World', facility: 'Freeport San Antonio', address: '5930 Freeport Rd, Von Ormy, TX 78073', cost: 800_000, work: 'Addition', scope: 'Additions to existing building' });
    const spec = tabs({ id: 'TABS2027002350', name: 'Freeport San Antonio Central Spec Office', facility: 'Building 4', address: '5930 Freeport Rd, San Antonio, TX 78073', cost: 550_000, scope: 'New spec office in existing building' });
    const { city } = await run([dp, spec], [row('COM-SHL-PMT26-40400009', 'Comm Shell Permit', 'Building No: NA; Unit No: 165', '5930 FREEPORT RD, City of San Antonio, TX 78073', 502_863, [-98.61802, 29.32182])]);
    // $502,863 against $550,000: within 15%, and DP World is filed in Von Ormy, not the same site.
    expect(dp.aliases ?? []).toEqual([]);
    expect(spec.aliases).toContain('COM-SHL-PMT26-40400009');
    expect(city).toEqual([]);
  });

  it('Schenck ES: portable building permits join the portables filing, not the annex', async () => {
    const annex = tabs({ id: 'TABS2026018813', name: 'Bond 2020 Schenck ES Annex', facility: 'Schenck ES', owner: 'San Antonio ISD', work: 'Addition', address: '101 Kate Schenck Ave, San Antonio, TX 78223', cost: 10_000_000 });
    const portables = tabs({ id: 'TABS2026021375', name: 'Bond 2020 Schenck ES - Portables', owner: 'San Antonio ISD', work: 'Addition', address: '101 Kate Schenck Ave, San Antonio, TX 78223', cost: 250_000 });
    await run(
      [annex, portables],
      [
        row('COM-BLG-PMT26-40200319', 'Comm New Building Permit', 'SCH - SAISD-Schenck ES - Portable P-301 - Pending Ramp & Stair plans', '101 KATE SCHENCK AVE, City of San Antonio, TX 78223', 450_000),
        row('COM-BLG-PMT26-40200320', 'Comm New Building Permit', 'SCH - SAISD-Schenck ES - Portable P-302 - Pending Ramp & Stair plans', '101 KATE SCHENCK AVE, City of San Antonio, TX 78223', 450_000)
      ]
    );
    expect(portables.aliases).toEqual(expect.arrayContaining(['COM-BLG-PMT26-40200319', 'COM-BLG-PMT26-40200320']));
    expect(annex.aliases ?? []).toEqual([]);
  });

  it('the address alone never joins: a lone filing with an unrelated name and value keeps the permit separate', () => {
    const f = tabs({ id: 'T1', name: 'Grab N Go', address: '8022 Huebner Rd, San Antonio, TX 78240', cost: 1_980_000 });
    const c = tabs({ id: 'CITY-SanAntonio-X', name: '8022 Huebner Rd', address: '8022 Huebner Rd, San Antonio, TX 78240', cost: 3_000_000, source: 'city', aliases: ['COM-BLG-PMT26-1'] });
    expect(matchPermitProject(c, [f])).toEqual({ filing: null, why: 'no evidence beyond the address' });
  });

  it('a filing that cites the permit number is the strongest evidence', () => {
    const f = tabs({ id: 'T1', name: 'Office', address: '1 Main St, San Antonio, TX 78205', cost: 9, scope: 'See city permit COM-BLG-PMT26-99' });
    const g = tabs({ id: 'T2', name: 'Office', address: '1 Main St, San Antonio, TX 78205', cost: 3_000_000 });
    const c = tabs({ id: 'C', name: '1 Main St', address: '1 Main St, San Antonio, TX 78205', cost: 3_000_000, source: 'city', aliases: ['COM-BLG-PMT26-99'] });
    expect(matchPermitProject(c, [f, g])).toMatchObject({ filing: { id: 'T1' } });
  });

  it('knows tenant and interior work', () => {
    expect(isTenantWork({ name: 'COPT Potranco - TI', facility: null, scope: null })).toBe(true);
    expect(isTenantWork({ name: 'Sora Sushi', facility: null, scope: 'Interior build-out for a 5,200 S.F. restaurant' })).toBe(true);
    expect(isTenantWork({ name: 'X', facility: null, scope: 'New tenant fit-out' })).toBe(true);
    expect(isTenantWork({ name: 'COPT Potranco - Core Shell', facility: 'Building B', scope: 'core and shell building for a future single tenant data center' })).toBe(false);
  });
});

describe('names from other permits at the address', () => {
  it('Mural Bike Tours: event permit names are not added as search aliases, though the address point is still used', async () => {
    const mural = tabs({ id: 'TABS2026024886', name: 'Mural Bike Tours Finish Out', facility: 'Hemisfair - Sweeney House', address: '630 E. Nueva, San Antonio, TX 78205', cost: 250_000 });
    await run([mural], [], async () => new Map([['630 E NUEVA', { address: '630 E Nueva, San Antonio, TX 78205', lat: 29.41988, lng: -98.48708, permit: 'MEP-SOL-PMT26-34932670', names: ['Coffee Fest', 'Panda Fest', 'Dia de los Muertos'] }]]));
    expect(mural.aliases ?? []).toEqual([]);
    expect(mural.lat).toBeCloseTo(29.41988);
  });
});
