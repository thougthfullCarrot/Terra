import { describe, expect, it } from 'vitest';
import { filedTotals, windowStart } from '../../site/filed.js';

const p = (city: string, name: string, cost: number, registered: string) => ({ city, name, cost, registered });

describe("the landing hero's filed totals", () => {
  it('counts back 24 months from the data date', () => {
    expect(windowStart('2026-12-09')).toBe('2024-12-09');
    expect(windowStart('2026-03-31', 1)).toBe('2026-02-28');
    expect(windowStart('nonsense')).toBe('');
  });

  it('totals each metro inside the window, split by category, biggest first', () => {
    const t = filedTotals(
      [
        p('Houston', 'Bayou Apartments', 50e6, '2026-01-10'),
        p('Houston', 'Ship Channel Distribution Warehouse', 30e6, '2025-06-01'),
        p('Dallas', 'Elm Street Office Tower', 120e6, '2026-11-30'),
        // Outside the window, missing a date or a cost, or with no metro: left out.
        p('Dallas', 'Old Office', 99e6, '2024-12-08'),
        p('Dallas', 'Future Office', 99e6, '2026-12-10'),
        p('Austin', 'Undated Lofts', 10e6, ''),
        p('Austin', 'Free Lofts', 0, '2026-02-02'),
        p('', 'Nowhere Hotel', 5e6, '2026-02-02')
      ],
      '2026-12-09'
    );
    expect(t.since).toBe('2024-12-09');
    expect(t.n).toBe(3);
    expect(t.cost).toBe(200e6);
    expect(t.byCity.map((r) => r.city)).toEqual(['Dallas', 'Houston']);
    expect(t.byCity[1]).toMatchObject({ n: 2, cost: 80e6 });
    expect(t.byCity[1]!.mix).toMatchObject({ residential: 50e6, industrial: 30e6, office: 0 });
    expect(t.byCity[0]!.mix.office).toBe(120e6);
    expect(t.categories.map((c) => c.key)).toContain('other');
  });

  it('publishes totals only: no project names, ids or places', () => {
    const text = JSON.stringify(filedTotals([p('Houston', 'Secret Tower', 9e6, '2026-05-05')], '2026-12-09'));
    expect(text).not.toContain('Secret');
  });
});
