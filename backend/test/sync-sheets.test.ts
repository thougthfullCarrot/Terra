import { describe, expect, it, vi } from 'vitest';
import { syncSheets, SYNCED_TABS } from '../src/bin/sync-sheets.js';
import { JOBS_TAB, MARKET_TAB, SIGNUPS_TAB } from '../src/sheets/tables.js';
import type { MarketSnapshot } from '../src/market/snapshot.js';

function mockSheets() {
  return {
    ensureTabs: vi.fn(async (titles: string[]) => titles),
    replaceTab: vi.fn(async (_title: string, _rows: unknown[][]) => {}),
    write: vi.fn(async () => {}),
    clear: vi.fn(async () => {})
  };
}
const quiet = { log: () => {}, error: () => {} };
const market = {
  generatedAt: '2026-12-17T00:00:00Z',
  metrics: [{ key: 'jobs', label: 'Total jobs', unit: 'count', better: 'high', source: 'BLS', note: '' }],
  groups: [],
  sources: [],
  markets: [{ city: 'Austin', metro: 'Austin-Round Rock', values: { jobs: 1_400_000 }, periods: { jobs: 'Aug 2026' } }]
} as unknown as MarketSnapshot;
const signupRows = [['Joined', 'Email'], ['2026-12-01', 'a@example.edu']];

describe('sync-sheets with the job board retired', () => {
  it('never clears, writes, or creates the Jobs tab on an empty feed', async () => {
    const sheets = mockSheets();
    const failed = await syncSheets(sheets, { market, signups: async () => signupRows }, quiet);
    expect(failed).toBe(0);
    expect(SYNCED_TABS).not.toContain(JOBS_TAB);
    for (const call of sheets.ensureTabs.mock.calls) expect(call[0]).not.toContain(JOBS_TAB);
    for (const call of sheets.replaceTab.mock.calls) expect(call[0]).not.toBe(JOBS_TAB);
    expect(sheets.write).not.toHaveBeenCalled();
    expect(sheets.clear).not.toHaveBeenCalled();
  });

  it('still syncs Market and Sign-ups', async () => {
    const sheets = mockSheets();
    await syncSheets(sheets, { market, signups: async () => signupRows }, quiet);
    expect(sheets.ensureTabs).toHaveBeenCalledWith([MARKET_TAB, SIGNUPS_TAB]);
    expect(sheets.replaceTab.mock.calls.map((c) => c[0])).toEqual([MARKET_TAB, SIGNUPS_TAB]);
    expect(sheets.replaceTab).toHaveBeenCalledWith(SIGNUPS_TAB, signupRows);
  });

  it('logs that Jobs was left alone instead of "wrote 0 rows"', async () => {
    const lines: string[] = [];
    await syncSheets(mockSheets(), { market, signups: async () => null }, { log: (m) => lines.push(m), error: () => {} });
    expect(lines.some((l) => l.startsWith('Jobs: wrote'))).toBe(false);
    expect(lines).toContain('Jobs: left as is (job board retired; saved rows kept).');
  });
});
