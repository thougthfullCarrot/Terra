import { describe, expect, it } from 'vitest';
import { countLabel, daysSince, homeFeed, metroChoices, perDay, pickMetro, rolesFor, shortMoney, skylineBlocks, timeAgo, newSince, nextVisit, sinceLabel, slotDay, VISIT_GAP } from '../../site/home.js';

describe('welcome screen counts', () => {
  it('shows a real number with its noun', () => {
    expect(countLabel(1, 'open role', 'listed now')).toBe('1 open role listed now');
    expect(countLabel(1234, 'headline')).toBe('1,234 headlines');
  });
  it('shows nothing rather than a guess when there is no count', () => {
    for (const n of [0, -1, NaN, null, undefined]) expect(countLabel(n as number, 'event')).toBe('');
  });
});

const now = new Date('2026-12-11T18:00:00Z');
const byCity = [{ city: 'Houston' }, { city: 'Dallas' }, { city: 'Austin' }, { city: 'San Antonio' }, { city: 'Lubbock' }];

describe('Home metro', () => {
  it('opens on the member\'s home city when it has filings, else the biggest metro', () => {
    expect(pickMetro('Dallas', byCity)).toBe('Dallas');
    expect(pickMetro('Midland', byCity)).toBe('Houston');
    expect(pickMetro(null, [])).toBe('');
  });
  it('offers the big metros it has, topped up to four, plus the picked one', () => {
    expect(metroChoices(byCity, 'Dallas')).toEqual(['Houston', 'Dallas', 'Austin', 'San Antonio']);
    expect(metroChoices(byCity, 'Lubbock')).toEqual(['Houston', 'Dallas', 'Austin', 'San Antonio', 'Lubbock']);
  });
  it('always offers San Antonio and the other big metros, even outside the four biggest', () => {
    const rows = [{ city: 'Dallas' }, { city: 'Austin' }, { city: 'Fort Worth' }, { city: 'Houston' }, { city: 'Lubbock' }, { city: 'San Antonio' }];
    expect(metroChoices(rows, 'Austin')).toEqual(['Dallas', 'Austin', 'Fort Worth', 'Houston', 'San Antonio']);
    expect(metroChoices([{ city: 'Lubbock' }, { city: 'Houston' }, { city: 'Midland' }], 'Houston')).toEqual(['Lubbock', 'Houston', 'Midland']);
  });
});

describe('Home words and numbers', () => {
  it('says how long ago', () => {
    expect(timeAgo('2026-12-11T16:00:00Z', now)).toBe('2h');
    expect(timeAgo('2026-12-08T18:00:00Z', now)).toBe('3d');
    expect(timeAgo('2026-11-02T18:00:00Z', now)).toBe('Nov 2');
    expect(timeAgo('', now)).toBe('');
    expect(daysSince('2026-12-01T18:00:00Z', now)).toBe(10);
  });
  it('writes money short', () => {
    expect(shortMoney(36.2e9)).toBe('$36.2B');
    expect(shortMoney(118e6)).toBe('$118M');
    expect(shortMoney(0)).toBe('');
  });
  it('counts per day, oldest first', () => {
    expect(perDay(['2026-12-11T01:00:00Z', '2026-12-11T05:00:00Z', '2026-12-09T05:00:00Z', 'bad', '2025-01-01'], 3, now)).toEqual([1, 0, 2]);
  });
});

describe('New this week', () => {
  const projects = [
    { city: 'Dallas', name: 'Cedar Springs', registered: '2026-12-09', cost: 92e6 },
    { city: 'Houston', name: 'Elsewhere', registered: '2026-12-10', cost: 5e6 }
  ];
  const jobs = [{ role: 'Analyst', firm: 'A', city: 'Dallas', postedAt: '2026-12-11T10:00:00Z' }];
  const headlines = [{ title: 'Tower breaks ground', source: 'DMN', publishedAt: '2026-12-10T10:00:00Z' }];
  it('mixes the metro\'s filings with roles and headlines, newest first', () => {
    const feed = homeFeed({ projects, jobs, headlines, metro: 'Dallas', labelOf: () => 'Residential' });
    expect(feed.map((i) => i.kind)).toEqual(['role', 'news', 'filing']);
    expect(feed[2]).toMatchObject({ title: 'Cedar Springs', value: '$92M', meta: 'Filing · Residential · Dallas' });
  });
});

describe('Roles for you', () => {
  it('puts the best match first, then the metro, then the newest', () => {
    const jobs = [
      { id: 'a', city: 'Austin', postedAt: '2026-12-10' },
      { id: 'b', city: 'Dallas', postedAt: '2026-12-01' },
      { id: 'c', city: 'Houston', postedAt: '2026-12-02', matchScore: 0.8 },
      { id: 'd', city: 'Austin', postedAt: '2026-12-11' }
    ];
    expect(rolesFor(jobs, 'Dallas').map((j) => j.id)).toEqual(['c', 'b', 'd']);
  });
});

describe('Home skyline', () => {
  it('draws the metro\'s biggest located filings around their center, tallest the costliest', () => {
    const projects = [
      { city: 'Dallas', lat: 32.78, lng: -96.8, cost: 400e6 },
      { city: 'Dallas', lat: 32.8, lng: -96.78, cost: 100e6 },
      { city: 'Dallas', lat: 32.9, lng: -96.7, cost: 50e6, approximate: true },
      { city: 'Dallas', lat: null, lng: null, cost: 900e6 },
      { city: 'Houston', lat: 29.7, lng: -95.4, cost: 800e6 }
    ];
    const blocks = skylineBlocks(projects, 'Dallas', () => '#abc');
    expect(blocks).toHaveLength(2);
    expect(blocks[0]!.h).toBe(80);
    expect(blocks[1]!.h).toBe(42);
    for (const b of blocks) expect(Math.hypot(b.x, b.y)).toBeLessThanOrEqual(95.001);
    expect(skylineBlocks(projects, 'Austin', () => '#abc')).toEqual([]);
  });
});

describe('Home: since you were here', () => {
  const now = Date.parse('2026-12-12T18:00:00Z');
  it('starts a new visit after a gap, and keeps the last one within it', () => {
    expect(nextVisit(null, now)).toEqual({ last: null, at: now });
    const later = nextVisit({ last: null, at: now }, now + VISIT_GAP + 1);
    expect(later.last).toBe(now);
    expect(nextVisit({ last: now - 86_400_000, at: now }, now + 60_000).last).toBe(now - 86_400_000);
  });

  it('names the last visit in Texas days', () => {
    expect(sinceLabel(null, now)).toBe('this week');
    expect(sinceLabel(now - 3_600_000, now)).toBe('since earlier today');
    expect(sinceLabel(now - 86_400_000, now)).toBe('since yesterday');
    expect(sinceLabel(now - 3 * 86_400_000, now)).toBe('since Wednesday');
    expect(sinceLabel(now - 20 * 86_400_000, now)).toBe('since Nov 22');
  });

  it('counts the metro\'s filings after the visit\'s day, and roles and headlines after the visit', () => {
    const last = Date.parse('2026-12-10T15:00:00Z');
    const n = newSince({
      projects: [
        { city: 'Houston', registered: '2026-12-10', cost: 5e6 },
        { city: 'Houston', registered: '2026-12-11', cost: 2e6 },
        { city: 'Dallas', registered: '2026-12-11', cost: 9e6 }
      ],
      jobs: [{ postedAt: '2026-12-10T10:00:00Z' }, { postedAt: '2026-12-11T10:00:00Z' }, {}],
      headlines: [{ publishedAt: '2026-12-12T09:00:00Z' }],
      metro: 'Houston',
      last,
      now
    });
    expect(n).toMatchObject({ filings: 1, filedCost: 2e6, roles: 1, headlines: 1 });
    // A first visit counts the past week.
    expect(newSince({ jobs: [{ postedAt: '2026-12-08T10:00:00Z' }], now }).roles).toBe(1);
  });

  it('names the day of each sparkline slot', () => {
    expect(slotDay(13, 14, new Date(now))).toBe('Sat, Dec 12');
    expect(slotDay(0, 14, new Date(now))).toBe('Sun, Nov 29');
  });
});
