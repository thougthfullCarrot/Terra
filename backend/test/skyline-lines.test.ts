import { describe, expect, it } from 'vitest';
import { craneLines, CRANE_MIN_HEIGHT, heightAt, stageLines } from '../../site/skyline-lines.js';

const square = (i: number, h: number, built = 1) => ({
  geometry: { coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] },
  properties: { i, h, built, color: '#4c9cbf' }
});
const id = (p: number[]) => p;
const verts = (a: Float32Array) => a.length / 7;

describe('3D map stage details', () => {
  it('follows the blocks\' height multiplier between its zoom stops', () => {
    expect(heightAt(8)).toBe(7);
    expect(heightAt(12)).toBeCloseTo(4.6);
    expect(heightAt(13)).toBeCloseTo(3.6);
    expect(heightAt(18)).toBeCloseTo(1.35);
  });

  it('draws a filed block as a dashed wireframe, a permitted one with floor lines', () => {
    const filed = stageLines([square(0, 50)], 0, id, 1, [0, 0]);
    // Four corners of 9 dashes and four top edges of 4, two vertices each.
    expect(verts(filed.lines)).toBe((4 * 9 + 4 * 4) * 2);
    const permitted = stageLines([square(0, 140)], 1, id, 1, [0, 0]);
    expect(verts(permitted.lines)).toBeGreaterThan(4 * 2 * 2 + 4 * 2 * 5);
    expect(filed.cranes).toHaveLength(0);
    // Nothing reaches above the block.
    for (let k = 2; k < permitted.lines.length; k += 7) expect(permitted.lines[k]).toBeLessThanOrEqual(140);
  });

  it('puts a crane on the bigger sites under construction, its hook over the built part', () => {
    const { cranes } = stageLines([square(0, CRANE_MIN_HEIGHT + 10, 0.4), square(1, CRANE_MIN_HEIGHT - 10, 0.4)], 2, id, 1, [0, 0]);
    expect(cranes).toHaveLength(1);
    expect(cranes[0]!.top).toBeGreaterThan(CRANE_MIN_HEIGHT + 10);
    expect(cranes[0]!.hook).toBeCloseTo((CRANE_MIN_HEIGHT + 10) * 0.4);
    // Mast, jib and hook line: three segments, and the jib turns with time.
    const a = craneLines(cranes, 0);
    const b = craneLines(cranes, 3000);
    expect(verts(a)).toBe(6);
    expect(a[7 * 2]).not.toBeCloseTo(b[7 * 2]!);
  });

  it('draws each block in its own stage when no stage is picked', () => {
    const mixed = [
      { ...square(0, 50), properties: { ...square(0, 50).properties, stage: 0 } },
      { ...square(1, 80, 0.4), properties: { ...square(1, 80, 0.4).properties, stage: 2 } },
      { ...square(2, 90), properties: { ...square(2, 90).properties, stage: 3 } }
    ];
    const all = stageLines(mixed, null, id, 1, [0, 0]);
    const filed = stageLines([mixed[0]!], 0, id, 1, [0, 0]);
    const uc = stageLines([mixed[1]!], 2, id, 1, [0, 0]);
    // A finished block adds no lines; the others look as they do on their own.
    expect(verts(all.lines)).toBe(verts(filed.lines) + verts(uc.lines));
    expect(all.cranes).toHaveLength(1);
  });
});
