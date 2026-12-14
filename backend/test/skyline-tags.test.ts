import { describe, expect, it } from 'vitest';
import { tagBlocks, tourStops } from '../../site/skyline.js';

const b = (cost: number, lng: number, lat: number) => ({ project: { cost }, lng, lat });

describe('3D map price tags and tour', () => {
  const all = [b(5, 0, 0), b(9, 1, 1), b(7, 0.5, 0.5), b(0, 0.2, 0.2), b(100, 5, 5), b(3, 0.1, 0.1)];
  it('tags the costliest blocks in view, biggest first', () => {
    expect(tagBlocks(all, [-1, -1, 2, 2], 3).map((x) => x.project.cost)).toEqual([9, 7, 5]);
  });
  it('skips blocks with no cost and outside the view', () => {
    const out = tagBlocks(all, [-1, -1, 2, 2], 10).map((x) => x.project.cost);
    expect(out).not.toContain(0);
    expect(out).not.toContain(100);
  });
  it('keeps the chosen block among the tags when it is in view', () => {
    const keep = all[5];
    expect(tagBlocks(all, [-1, -1, 2, 2], 2, keep)).toContain(keep);
    expect(tagBlocks(all, [-1, -1, 2, 2], 2, all[4])).not.toContain(all[4]);
  });
  it('tours the costliest blocks', () => {
    expect(tourStops(all, 2).map((x) => x.project.cost)).toEqual([100, 9]);
  });
});
