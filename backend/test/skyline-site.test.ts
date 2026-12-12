import { describe, expect, it } from 'vitest';
import { blockFeatures, blockHeight, blockSide, densestSpot, footprint, frameZoom, widenAt, WIDEN_MAX, isReviewed, stageOf, STAGES, MAX_SIDE, MIN_SIDE, newlyShown, placeBlocks, riseAt, SCALE_STOPS } from '../../site/skyline.js';

type Block = { project: { id: string }; lat: number; lng: number; side: number; moved: number };
const M_PER_DEG_LAT = 110540;
const meters = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const kx = 111320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot((a.lng - b.lng) * kx, (a.lat - b.lat) * M_PER_DEG_LAT);
};
const project = (id: string, over: Record<string, unknown> = {}) => ({ id, name: id, cost: 5e6, squareFeet: 20000, lat: 29.76, lng: -95.37, status: 'Registered', ...over });

describe('the 3D view: what a block means', () => {
  it('makes height grow with the square root of filed cost', () => {
    expect(blockHeight(1e6)).toBeCloseTo(18);
    expect(blockHeight(1e8)).toBeCloseTo(180);
    expect(blockHeight(4e8) / blockHeight(1e8)).toBeCloseTo(2);
    expect(blockHeight(0)).toBe(0);
    expect(blockHeight(-5)).toBe(0);
    expect(SCALE_STOPS.map((s: [number, string, number]) => s[1])).toEqual(['$10M', '$100M', '$1B']);
  });

  it('sizes footprints from square footage within bounds, guessing from cost when none is listed', () => {
    expect(blockSide(1)).toBe(MIN_SIDE);
    expect(blockSide(5e7)).toBe(MAX_SIDE);
    expect(blockSide(100000)).toBeGreaterThan(blockSide(20000));
    expect(blockSide(0, 3e7)).toBeCloseTo(blockSide(100000));
    expect(blockSide(0, 0)).toBe(MIN_SIDE);
  });

  it('draws filings solid once their plans are reviewed, faint before', () => {
    expect(isReviewed({ status: 'Plans reviewed' })).toBe(true);
    expect(isReviewed({ status: 'Inspection under way' })).toBe(true);
    expect(isReviewed({ status: 'Closed' })).toBe(true);
    expect(isReviewed({ status: 'Registered' })).toBe(false);
    expect(isReviewed({ status: 'Plan review pending' })).toBe(false);
    expect(isReviewed({ status: 'Unknown status' })).toBe(false);
    expect(isReviewed({ source: 'city', status: 'Issued' })).toBe(true);
  });
});

describe('the 3D view: placing blocks', () => {
  it('leaves out projects without a verified spot', () => {
    const blocks = placeBlocks([project('a'), project('b', { approximate: true }), project('c', { lat: null })]);
    expect(blocks.map((b: Block) => b.project.id)).toEqual(['a']);
  });

  it('keeps every block clear of every other, the biggest at its exact spot', () => {
    // Twelve filings at one geocoded point, as an office park's buildings often are.
    const crowd = Array.from({ length: 12 }, (_, i) => project(`p${i}`, { cost: (i + 1) * 1e7, squareFeet: 50000 + i * 30000 }));
    const blocks = placeBlocks(crowd);
    expect(blocks).toHaveLength(12);
    const biggest = blocks.find((b: Block) => b.project.id === 'p11')!;
    expect(biggest.moved).toBe(0);
    for (let i = 0; i < blocks.length; i++)
      for (let j = 0; j < i; j++) {
        const [p, q] = [blocks[i]!, blocks[j]!];
        expect(meters(p, q)).toBeGreaterThanOrEqual((p.side + q.side) * 0.71);
      }
    // Nudged, not scattered: all within a few hundred meters of the filed spot.
    for (const b of blocks) expect(b.moved).toBeLessThan(800);
  });

  it('places the same projects the same way whatever order they come in', () => {
    const list = Array.from({ length: 8 }, (_, i) => project(`q${i}`, { cost: 2e6 + i * 1e6, lat: 29.76 + i * 1e-4 }));
    const a = placeBlocks(list).map((b: Block) => [b.project.id, b.lat.toFixed(6), b.lng.toFixed(6)]);
    const b = placeBlocks([...list].reverse()).map((b: Block) => [b.project.id, b.lat.toFixed(6), b.lng.toFixed(6)]);
    expect(b).toEqual(a);
  });

  describe('packed, for the 3D view', () => {
    // Forty filings spread over a metro some 30 km across, and a second metro far away.
    const metro = Array.from({ length: 40 }, (_, i) =>
      project(`m${i}`, { city: 'Houston', cost: (i + 1) * 3e6, lat: 29.76 + Math.sin(i * 2.4) * 0.12 * ((i % 7) + 1) / 7, lng: -95.37 + Math.cos(i * 2.4) * 0.14 * ((i % 7) + 1) / 7 })
    );
    const north = project('north', { city: 'Houston', cost: 4e6, lat: 29.95, lng: -95.37 });
    const away = Array.from({ length: 5 }, (_, i) => project(`d${i}`, { city: 'Dallas', cost: 5e6, lat: 32.78 + i * 0.01, lng: -96.8 }));
    const all = [...metro, north, ...away];
    const spread = (bs: Block[]) => {
      const lat = bs.reduce((s, b) => s + b.lat, 0) / bs.length;
      const lng = bs.reduce((s, b) => s + b.lng, 0) / bs.length;
      return Math.max(...bs.map((b) => meters(b, { lat, lng } as Block)));
    };

    it('draws each metro in tight, keeping every block clear of every other', () => {
      const blocks = placeBlocks(all, { pack: true });
      expect(blocks).toHaveLength(all.length);
      const houston = blocks.filter((b: Block) => (b.project as { city?: string }).city === 'Houston');
      expect(spread(houston)).toBeLessThan(spread(placeBlocks(all).filter((b: Block) => (b.project as { city?: string }).city === 'Houston')) / 5);
      for (let i = 0; i < blocks.length; i++)
        for (let j = 0; j < i; j++) {
          const [p, q] = [blocks[i]!, blocks[j]!];
          expect(meters(p, q)).toBeGreaterThanOrEqual((p.side + q.side) * 0.71);
        }
    });

    it('keeps each project on its own side of town, and each metro where it is', () => {
      const blocks = placeBlocks(all, { pack: true });
      const houston = blocks.filter((b: Block) => (b.project as { city?: string }).city === 'Houston');
      const lat = houston.reduce((s: number, b: Block) => s + b.lat, 0) / houston.length;
      const n = blocks.find((b: Block) => b.project.id === 'north')!;
      expect(n.lat).toBeGreaterThan(lat);
      const dallas = blocks.filter((b: Block) => (b.project as { city?: string }).city === 'Dallas');
      for (const b of dallas) expect(Math.abs(b.lat - 32.8)).toBeLessThan(0.05);
    });

    it('packs the same projects the same way whatever order they come in', () => {
      const key = (bs: Block[]) => bs.map((b) => `${b.project.id} ${b.lat.toFixed(6)} ${b.lng.toFixed(6)}`).sort();
      expect(key(placeBlocks([...all].reverse(), { pack: true }))).toEqual(key(placeBlocks(all, { pack: true })));
    });
  });

  it('builds a closed square footprint of the block side', () => {
    const b = placeBlocks([project('a', { squareFeet: 100000 })])[0]!;
    const ring = footprint(b);
    expect(ring).toHaveLength(5);
    expect(ring[0]).toEqual(ring[4]);
    const [a0, a1] = [ring[0]!, ring[1]!];
    const width = meters({ lat: a0[1], lng: a0[0] }, { lat: a1[1], lng: a1[0] });
    expect(width).toBeCloseTo(b.side, 0);
  });

  it('turns only the shown projects into map features', () => {
    const list = [project('a', { status: 'Plans reviewed' }), project('b', { lat: 29.8 })];
    const blocks = placeBlocks(list);
    const fc = blockFeatures(blocks, new Set([list[0]!]), () => '#123456');
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0]!.properties).toMatchObject({ color: '#123456', solid: 1 });
    expect(fc.features[0]!.properties.h).toBeCloseTo(blockHeight(5e6), 1);
    expect(blockFeatures(blocks, null, () => '#000').features).toHaveLength(2);
  });

  it('opens on the cluster with the most filed cost', () => {
    const town = Array.from({ length: 5 }, (_, i) => project(`t${i}`, { cost: 1e8, lat: 29.76 + i * 0.002 }));
    const far = [project('f', { cost: 2e8, lat: 30.2, lng: -95.9 })];
    const spot = densestSpot(placeBlocks([...town, ...far]))!;
    expect(spot.lat).toBeGreaterThan(29.75);
    expect(spot.lat).toBeLessThan(29.78);
    expect(densestSpot([])).toBeNull();
  });
});

describe('the 3D time-lapse: blocks rise as they are filed', () => {
  it('rises from the ground, overshoots a little, and settles at full height', () => {
    expect(riseAt(0)).toBe(0);
    expect(riseAt(-1)).toBe(0);
    expect(riseAt(Number.NaN)).toBe(0);
    expect(riseAt(1)).toBe(1);
    expect(riseAt(2)).toBe(1);
    const curve = Array.from({ length: 99 }, (_, i) => riseAt((i + 1) / 100));
    expect(Math.max(...curve)).toBeGreaterThan(1);
    expect(Math.max(...curve)).toBeLessThan(1.15);
    expect(riseAt(0.3)).toBeGreaterThan(0.5);
  });

  it('finds the blocks a month added, biggest first', () => {
    const a = project('a', { cost: 1e6 });
    const b = project('b', { cost: 9e6, lat: 29.8 });
    const c = project('c', { cost: 4e6, lat: 29.7 });
    const blocks = placeBlocks([a, b, c]);
    const at = (p: unknown) => blocks.findIndex((x) => x.project === p);
    expect(newlyShown(blocks, new Set([a]), new Set([a, b, c]))).toEqual([at(b), at(c)]);
    // Nothing rises when the view goes from everything to fewer, or when nothing was shown before.
    expect(newlyShown(blocks, new Set([a, b, c]), new Set([a]))).toEqual([]);
    expect(newlyShown(blocks, null, new Set([a]))).toEqual([]);
    expect(newlyShown(blocks, new Set([a]), null)).toEqual([at(b), at(c)]);
  });
  it('broadens blocks as the camera pulls back, true size close in', () => {
    expect(widenAt(15)).toBe(1);
    expect(widenAt(14.5)).toBe(1);
    expect(widenAt(13)).toBeGreaterThan(1);
    expect(widenAt(13)).toBeLessThan(widenAt(12));
    expect(widenAt(6)).toBe(WIDEN_MAX);
  });

  it('frames a tight cluster closer than a spread-out one, within zoom 12 to 14.5', () => {
    const at = (lat: number, lng: number, cost: number) => ({ project: { cost }, lat, lng, side: 20, height: 100, moved: 0 });
    const spot = { lat: 30, lng: -97 };
    const tight = Array.from({ length: 16 }, (_, i) => at(30 + (i % 4) * 0.001, -97 + Math.floor(i / 4) * 0.001, 1e8));
    const wide = Array.from({ length: 16 }, (_, i) => at(30 + (i % 4) * 0.012, -97 + Math.floor(i / 4) * 0.012, 1e8));
    const zt = frameZoom(tight as never, spot, 700), zw = frameZoom(wide as never, spot, 700);
    expect(zt).toBeGreaterThan(zw);
    for (const z of [zt, zw]) { expect(z).toBeGreaterThanOrEqual(12); expect(z).toBeLessThanOrEqual(14.5); }
  });
});

describe('stageOf', () => {
  const now = Date.parse('2026-12-01');
  it('reads the stage from the status words', () => {
    expect(STAGES).toHaveLength(4);
    expect(stageOf({ status: 'Registered' }, now).stage).toBe(0);
    expect(stageOf({ status: 'Plan review pending' }, now).stage).toBe(0);
    expect(stageOf({ status: 'Plans reviewed' }, now).stage).toBe(1);
    expect(stageOf({ status: 'Inspection under way' }, now).stage).toBe(2);
    expect(stageOf({ status: 'Inspection complete' }, now).stage).toBe(3);
    expect(stageOf({ status: 'Closed' }, now).stage).toBe(3);
  });
  it('uses a state filing\'s estimated dates once its plans are reviewed', () => {
    const building = stageOf({ status: 'Plans reviewed', start: '2026-06-01', end: '2027-06-01' }, now);
    expect(building.stage).toBe(2);
    expect(building.built).toBeGreaterThan(0.4);
    expect(building.built).toBeLessThan(0.6);
    // Registered only: a start date alone does not mean work began.
    expect(stageOf({ status: 'Registered', start: '2026-06-01' }, now).stage).toBe(0);
    expect(stageOf({ status: 'Plans reviewed', start: '2025-01-01', end: '2026-03-01' }, now).stage).toBe(3);
    expect(stageOf({ status: 'Plans reviewed', start: '2027-02-01' }, now).stage).toBe(1);
  });
  it('keeps the built share between 15% and 90%', () => {
    expect(stageOf({ status: 'Inspection under way' }, now).built).toBe(0.5);
    expect(stageOf({ status: 'Plans reviewed', start: '2026-11-30', end: '2028-01-01' }, now).built).toBe(0.15);
  });
  it('goes by status alone for a city permit, whose date is when it was issued', () => {
    expect(stageOf({ source: 'city', status: 'City permit issued', start: '2026-01-01' }, now).stage).toBe(1);
    expect(stageOf({ source: 'city', status: 'Permit inspection scheduled' }, now).stage).toBe(2);
  });
  it('puts the stage on each block', () => {
    const blocks = placeBlocks([{ id: 'a', cost: 5e7, lat: 32.7, lng: -96.8, status: 'Inspection under way' }]);
    expect(blockFeatures(blocks, null, () => '#123456', 1, now).features[0]!.properties).toMatchObject({ stage: 2, built: 0.5 });
  });
});
