import { describe, expect, it } from 'vitest';
import { apart, SLAB_MAX_HEIGHT, SLAB_MIN_HEIGHT, SLAB_SIDE, slabColumns } from '../../site/slab.js';

const spots: Record<string, [number, number]> = { Dallas: [0, 0], 'Fort Worth': [4, 0], Houston: [100, 100], Lubbock: [-150, -80] };
const spot = (city: string) => spots[city] ?? null;

describe('the landing slab: what a column means', () => {
  it('makes the city with the most open roles the tallest, others by the square root of their count', () => {
    const cols = slabColumns(new Map([['Dallas', 25], ['Houston', 4], ['Lubbock', 1]]), spot);
    const by = Object.fromEntries(cols.map((c) => [c.city, c]));
    expect(by.Dallas!.height).toBe(SLAB_MAX_HEIGHT);
    expect(by.Houston!.height).toBeCloseTo(SLAB_MAX_HEIGHT * Math.sqrt(4 / 25));
    expect(by.Lubbock!.height).toBeGreaterThanOrEqual(SLAB_MIN_HEIGHT);
    expect(by.Dallas!.n).toBe(25);
  });

  it('leaves off cities the map cannot place and cities with no roles', () => {
    const cols = slabColumns(new Map([['Dallas', 3], ['Nowhere', 9], ['Houston', 0]]), spot);
    expect(cols.map((c) => c.city)).toEqual(['Dallas']);
    expect(slabColumns(new Map(), spot)).toEqual([]);
  });

  it('never stands two columns inside each other', () => {
    const cols = slabColumns(new Map([['Dallas', 5], ['Fort Worth', 5]]), spot);
    expect(Math.hypot(cols[0]!.x - cols[1]!.x, cols[0]!.y - cols[1]!.y)).toBeGreaterThanOrEqual(SLAB_SIDE * 1.5 - 0.05);
    const same = apart([{ x: 1, y: 1 }, { x: 1, y: 1 }]);
    expect(Math.hypot(same[0]!.x - same[1]!.x, same[0]!.y - same[1]!.y)).toBeGreaterThan(SLAB_SIDE);
    const far = apart([{ x: 0, y: 0 }, { x: 80, y: 0 }]);
    expect(far.map((c) => c.x)).toEqual([0, 80]);
  });
});
