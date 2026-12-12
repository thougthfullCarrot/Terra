import { describe, expect, it } from 'vitest';
import { checkedLabel, checkedNote } from '../../site/feed.js';

describe('checked badge', () => {
  const now = new Date('2026-12-12T18:00:00Z');
  it('vouches only for a recent check of the firm\'s own board', () => {
    expect(checkedLabel({ verifiedAt: '2026-12-12T17:30:00Z' }, now)).toBe('Checked within the hour');
    expect(checkedLabel({ verifiedAt: '2026-12-12T15:00:00Z' }, now)).toBe('Checked 3h ago');
    expect(checkedLabel({ verifiedAt: '2026-12-10T15:00:00Z' }, now)).toBe('');
    expect(checkedLabel({ verifiedAt: '2026-12-12T15:00:00Z', retained: true }, now)).toBe('');
    expect(checkedLabel({ verifiedAt: '2026-12-12T15:00:00Z', via: 'Adzuna' }, now)).toBe('');
    expect(checkedLabel({}, now)).toBe('');
    expect(checkedNote({ firm: 'CBRE' })).toContain("CBRE's own job board");
  });
});
