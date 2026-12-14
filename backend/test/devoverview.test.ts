import { describe, expect, it } from 'vitest';
import { compactCost, overviewRows, towerHeight } from '../../site/devoverview.js';

const p = (city: string, cost: number, registered: string) => ({ city, cost, registered });

describe('dev map overview numbers', () => {
  it('sums the last 24 months per metro and keeps metros with nothing filed', () => {
    const data = {
      asOf: '2026-12-09',
      projects: [p('Houston', 5e8, '2026-01-02'), p('Houston', 1e8, '2025-06-01'), p('Dallas', 2e8, '2026-03-01'), p('Dallas', 9e8, '2023-01-01'), p('Austin', 0, '2026-01-01')]
    };
    const out = overviewRows(data, ['Houston', 'Dallas', 'Austin']);
    expect(out.rows).toEqual([
      { city: 'Houston', n: 2, cost: 6e8 },
      { city: 'Dallas', n: 1, cost: 2e8 },
      { city: 'Austin', n: 0, cost: 0 }
    ]);
    expect(out.n).toBe(3);
    expect(out.cost).toBe(8e8);
    expect(out.asOf).toBe('2026-12-09');
  });

  it('leaves out metros not asked for', () => {
    const out = overviewRows({ asOf: '2026-12-09', projects: [p('Waco', 1e8, '2026-01-01')] }, ['Houston']);
    expect(out.rows).toEqual([{ city: 'Houston', n: 0, cost: 0 }]);
    expect(out.cost).toBe(0);
  });

  it('scales towers by the square root, with a floor', () => {
    expect(towerHeight(100, 100)).toBe(68);
    expect(towerHeight(25, 100)).toBe(34);
    expect(towerHeight(0.01, 100)).toBe(12);
    expect(towerHeight(0, 0)).toBe(12);
  });

  it('writes costs compactly', () => {
    expect(compactCost(54198784648)).toBe('$54.2B');
    expect(compactCost(1.2e9)).toBe('$1.20B');
    expect(compactCost(499554724)).toBe('$500M');
    expect(compactCost(12.34e6)).toBe('$12.3M');
    expect(compactCost(0)).toBe('$0');
  });
});
