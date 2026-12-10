// slab.js — the math behind the landing hero's Texas slab (hero-slab.js):
// one column per city with open roles, as tall as the square root of its
// count (so one role still shows next to twenty-five), set apart where two
// cities would stand inside each other. No DOM here, so the backend's tests
// can check it.

/** Map units (live.js's projection) for the tallest column. */
export const SLAB_MAX_HEIGHT = 115;
/** Map units on a side. */
export const SLAB_SIDE = 9;
/** The shortest column a city with any roles gets, so it never reads as none. */
export const SLAB_MIN_HEIGHT = 8;

/**
 * @param {Map<string, number>} totals   open roles by city
 * @param {(city: string) => [number, number] | null} spot   the city's map units, or null to leave it off
 */
export function slabColumns(totals, spot) {
  const rows = [...totals].filter(([, n]) => Number.isFinite(n) && n > 0);
  const most = Math.max(0, ...rows.map(([, n]) => n));
  const cols = [];
  for (const [city, n] of rows) {
    const at = spot(city);
    if (!at) continue;
    cols.push({ city, n, x: at[0], y: at[1], height: Math.max(SLAB_MIN_HEIGHT, Math.sqrt(n / most) * SLAB_MAX_HEIGHT) });
  }
  return apart(cols);
}

/**
 * Columns closer than a column and a half are nudged apart along the line
 * between them (Dallas and Fort Worth, Houston and Katy). Mutates and returns the list.
 * @template {{x: number, y: number}} C
 * @param {C[]} cols
 * @param {number} [gap]
 */
export function apart(cols, gap = SLAB_SIDE * 1.5) {
  for (let pass = 0; pass < 8; pass++) {
    let moved = false;
    for (let i = 0; i < cols.length; i++) {
      for (let j = i + 1; j < cols.length; j++) {
        const a = cols[i];
        const b = cols[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d >= gap) continue;
        if (d < 1e-6) {
          dx = 1;
          dy = 0;
        }
        const len = Math.hypot(dx, dy);
        const push = (gap - d) / 2 + 0.01;
        a.x -= (dx / len) * push;
        a.y -= (dy / len) * push;
        b.x += (dx / len) * push;
        b.y += (dy / len) * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return cols;
}
