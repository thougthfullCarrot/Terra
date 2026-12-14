// skyline.js — pure helpers for the Development map's 3D view (devmap-skyline.js),
// kept apart so the backend's tests can import them.
//
// Each located project becomes a square block where it was filed:
//   height    the filed cost, on a square-root scale (a $1B tower stays readable next to a $5M clinic)
//   footprint the filed square footage, scaled down (a floor area, not the lot)
//   stage     how far along it is (stageOf): filed, permitted, under construction, complete
// Height is cost, never the building's real height: TABS filings don't list floors.

/** Meters of block height per √($1M) of filed cost: $1M → 18 m, $100M → 180 m, $1B → 569 m. */
export const HEIGHT_PER_ROOT_MILLION = 18;
/** Blocks never shrink below this or grow past that (meters on a side). */
export const MIN_SIDE = 16;
export const MAX_SIDE = 140;
/** Open ground kept between two blocks, in meters, so none run into each other. */
export const GAP = 8;

/** Block height in meters for a filed cost in dollars (0 for a missing or bad cost). */
export function blockHeight(cost) {
  return cost > 0 ? HEIGHT_PER_ROOT_MILLION * Math.sqrt(cost / 1e6) : 0;
}

/** Block side in meters for a filed floor area in square feet; with no area listed, a guess from the cost. */
export function blockSide(squareFeet, cost = 0) {
  const sf = squareFeet > 0 ? squareFeet : cost > 0 ? cost / 300 : 0;
  const side = Math.sqrt(sf * 0.0929) * 0.6;
  return Math.max(MIN_SIDE, Math.min(MAX_SIDE, side || MIN_SIDE));
}

/** Statuses past plan review: drawn solid. Anything earlier, or not known, is drawn faint. */
const DONE_REVIEW = /plans reviewed|inspection|closed/i;
export function isReviewed(project) {
  if (project?.source === 'city') return true; // an issued city permit is past review
  return DONE_REVIEW.test(String(project?.status ?? ''));
}

/** The four stages a block is drawn in, earliest first: [key, label, what it looks like]. */
export const STAGES = [
  ['filed', 'Filed', 'Faint, outlined on the ground'],
  ['permitted', 'Permitted', 'Glass, see-through'],
  ['building', 'Under construction', 'Fills from the ground'],
  ['complete', 'Complete', 'Solid']
];
const FINISHED = /inspection complete|closed|final|certificate|complet/i;
const BUILDING = /inspection under way|inspection scheduled|construction|inspection/i;
const PERMITTED = /plans reviewed|issued|approved|permit/i;
const day = (text) => (/^\d{4}-\d{2}/.test(text ?? '') ? Date.parse(text) : NaN);

/**
 * How far along a project is, and for one under construction how much of it is
 * built (0.15 to 0.9): from its status words, and, for a state (TABS) filing,
 * its estimated start and finish dates. A city permit's date is the day it was
 * issued, not a start of work, so city permits go by their status alone.
 * Returns { stage: 0 filed | 1 permitted | 2 under construction | 3 complete, built }.
 */
export function stageOf(project, now = Date.now()) {
  const status = String(project?.status ?? '');
  const city = project?.source === 'city';
  const start = city ? NaN : day(project?.start);
  const end = city ? NaN : day(project?.end);
  if (FINISHED.test(status) || end < now) return { stage: 3, built: 1 };
  const started = BUILDING.test(status) || (start <= now && isReviewed(project));
  if (started) {
    const share = start < end ? (now - start) / (end - start) : 0.5;
    return { stage: 2, built: Math.max(0.15, Math.min(0.9, share)) };
  }
  if (city || PERMITTED.test(status)) return { stage: 1, built: 1 };
  return { stage: 0, built: 1 };
}

/** The scale's labeled stops, for the legend: [dollars, label, meters]. */
export const SCALE_STOPS = [
  [1e7, '$10M'],
  [1e8, '$100M'],
  [1e9, '$1B']
].map(([v, t]) => [v, t, blockHeight(v)]);

const M_PER_DEG_LAT = 110540;
const mPerDegLng = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);

/**
 * Places each project's block at its filed spot, nudging a block aside only
 * where it would run into one already placed. The biggest projects go first,
 * so they keep their exact spots; smaller ones step out along a spiral to
 * the nearest open ground. Projects without a verified location (approximate)
 * are left out: a block claims a site, which a ZIP-code area can't.
 *
 * Returns [{ project, lat, lng, side, height, moved }], moved in meters.
 */
export function placeBlocks(projects) {
  const located = projects.filter((p) => p && p.lat != null && p.lng != null && !p.approximate);
  if (!located.length) return [];
  const lat0 = located.reduce((s, p) => s + p.lat, 0) / located.length;
  const lng0 = located.reduce((s, p) => s + p.lng, 0) / located.length;
  const kx = mPerDegLng(lat0);
  const order = [...located].sort((a, b) => (b.cost ?? 0) - (a.cost ?? 0) || String(a.id).localeCompare(String(b.id)));
  const CELL = 2 * (MAX_SIDE * 0.71 + GAP);
  const grid = new Map();
  const cellKey = (x, y) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
  const fits = (x, y, r) => {
    const cx = Math.floor(x / CELL);
    const cy = Math.floor(y / CELL);
    for (let i = cx - 1; i <= cx + 1; i++)
      for (let j = cy - 1; j <= cy + 1; j++)
        for (const b of grid.get(`${i},${j}`) ?? []) if (Math.hypot(b.x - x, b.y - y) < b.r + r) return false;
    return true;
  };
  const out = [];
  for (const project of order) {
    const side = blockSide(project.squareFeet, project.cost);
    // The circle around the square, plus half the gap on each side.
    const r = side * 0.71 + GAP / 2;
    const x0 = (project.lng - lng0) * kx;
    const y0 = (project.lat - lat0) * M_PER_DEG_LAT;
    let x = x0;
    let y = y0;
    // Golden-angle spiral: even coverage, the nearest free spot first.
    for (let k = 1; k < 4000 && !fits(x, y, r); k++) {
      const d = 6 * Math.sqrt(k) * Math.max(1, r / 20);
      const a = k * 2.399963;
      x = x0 + Math.cos(a) * d;
      y = y0 + Math.sin(a) * d;
    }
    const key = cellKey(x, y);
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push({ x, y, r });
    out.push({ project, lat: lat0 + y / M_PER_DEG_LAT, lng: lng0 + x / kx, side, height: blockHeight(project.cost), moved: Math.round(Math.hypot(x - x0, y - y0)) });
  }
  return out;
}

/** A block's footprint: a closed ring of [lng, lat] around its center. */
export function footprint(block) {
  const h = block.side / 2;
  const dLat = h / M_PER_DEG_LAT;
  const dLng = h / mPerDegLng(block.lat);
  const { lat, lng } = block;
  return [
    [lng - dLng, lat - dLat],
    [lng + dLng, lat - dLat],
    [lng + dLng, lat + dLat],
    [lng - dLng, lat + dLat],
    [lng - dLng, lat - dLat]
  ];
}

/**
 * GeoJSON for the blocks of the projects in `ids` (a Set), each feature's id
 * its index in `blocks`, with the height, category color, solid flag, stage
 * and built share (stageOf) the map's layers read.
 */
export function blockFeatures(blocks, ids, colorOf, widen = 1, now = Date.now()) {
  const features = [];
  blocks.forEach((b, i) => {
    if (ids && !ids.has(b.project)) return;
    const { stage, built } = stageOf(b.project, now);
    features.push({
      type: 'Feature',
      id: i,
      properties: { i, h: Math.round(b.height * 10) / 10, color: colorOf(b.project), solid: isReviewed(b.project) ? 1 : 0, stage, built: Math.round(built * 100) / 100 },
      geometry: { type: 'Polygon', coordinates: [footprint(widen === 1 ? b : { lat: b.lat, lng: b.lng, side: b.side * widen })] }
    });
  });
  return { type: 'FeatureCollection', features };
}

/**
 * How much wider than its filed footprint a block is drawn at a map zoom: a
 * true 30-meter footprint is a speck across a whole city, so blocks broaden
 * as the camera pulls back, up to WIDEN_MAX, and are true size from zoom 14.5
 * in. Stepped by half a zoom level, so the map redraws its blocks only now and then.
 */
export const WIDEN_MAX = 2.2;
export function widenAt(zoom) {
  const z = Math.round(zoom * 2) / 2;
  return Math.max(1, Math.min(WIDEN_MAX, Math.pow(2, (14.5 - z) * 0.35)));
}

/**
 * The zoom that frames the blocks around `spot`: the 16 costliest within 8 km,
 * so their spread (to the 60th-percentile distance) fills about 55% of the
 * map's shorter side. Between zoom 12 and 14.5 (MapLibre's 512-pixel zoom),
 * so a sparse metro still opens close enough to read, and a dense one wide
 * enough to show its skyline.
 */
export function frameZoom(blocks, spot, shortSide) {
  const kx = mPerDegLng(spot.lat);
  const near = blocks
    .map((b) => ({ b, d: Math.hypot((b.lng - spot.lng) * kx, (b.lat - spot.lat) * M_PER_DEG_LAT) }))
    .filter((x) => x.d < 8000)
    .sort((a, b) => (b.b.project.cost || 0) - (a.b.project.cost || 0))
    .slice(0, 16)
    .map((x) => x.d)
    .sort((a, b) => a - b);
  const reach = Math.max(600, near.length ? near[Math.floor((near.length - 1) * 0.6)] : 1500);
  const metersPerPixel = reach / (Math.max(200, shortSide) * 0.55);
  const zoom = Math.log2((40075016 * Math.cos((spot.lat * Math.PI) / 180)) / (512 * metersPerPixel));
  return Math.max(12, Math.min(14.5, zoom));
}

/**
 * Where the most filed cost stands: the center of the richest square of
 * `cell` meters among these blocks, for the 3D view's first look when the
 * flat map was showing the whole metro. Null with no blocks.
 */
export function densestSpot(blocks, cell = 2500) {
  if (!blocks.length) return null;
  const lat0 = blocks[0].lat;
  const kx = mPerDegLng(lat0);
  const sums = new Map();
  let best = null;
  for (const b of blocks) {
    const key = `${Math.floor((b.lng * kx) / cell)},${Math.floor((b.lat * M_PER_DEG_LAT) / cell)}`;
    const s = sums.get(key) ?? { cost: 0, lat: 0, lng: 0 };
    const w = b.project.cost > 0 ? b.project.cost : 0;
    s.cost += w;
    s.lat += b.lat * w;
    s.lng += b.lng * w;
    sums.set(key, s);
    if (!best || s.cost > best.cost) best = s;
  }
  return best.cost > 0 ? { lat: best.lat / best.cost, lng: best.lng / best.cost } : { lat: blocks[0].lat, lng: blocks[0].lng };
}


/** How long a block takes to rise out of the ground in the time-lapse, in milliseconds. */
export const RISE_MS = 760;

/**
 * A rising block's height as a share of its full height, `k` from 0 (just
 * filed) to 1 (done): fast out of the ground, a small overshoot, then settled.
 */
export function riseAt(k) {
  if (!(k > 0)) return 0;
  if (k >= 1) return 1;
  const c1 = 1.25;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
}

/**
 * The block indexes that stand in `next` but did not in `prev` (each a Set of
 * projects, null meaning every project), biggest filed cost first: the
 * time-lapse's newly filed blocks, which rise instead of appearing.
 */
export function newlyShown(blocks, prev, next) {
  if (!prev) return [];
  const out = [];
  blocks.forEach((b, i) => {
    if ((!next || next.has(b.project)) && !prev.has(b.project)) out.push(i);
  });
  return out.sort((a, b) => (blocks[b].project.cost ?? 0) - (blocks[a].project.cost ?? 0) || a - b);
}

/**
 * The costliest blocks inside `bounds` ([west, south, east, north]), at most
 * `n`, biggest first; `keep` (when given) is always among them.
 */
export function tagBlocks(blocks, bounds, n = 6, keep = null) {
  const [w, s, e, north] = bounds;
  const inView = blocks.filter((b) => b.project.cost > 0 && b.lng >= w && b.lng <= e && b.lat >= s && b.lat <= north);
  inView.sort((a, b) => b.project.cost - a.project.cost);
  const out = inView.slice(0, n);
  if (keep && !out.includes(keep) && inView.includes(keep)) out[out.length - 1] = keep;
  return out;
}

/** The tour's stops: the costliest shown blocks, biggest first. */
export function tourStops(blocks, n = 6) {
  return blocks.filter((b) => b.project.cost > 0).sort((a, b) => b.project.cost - a.project.cost).slice(0, n);
}
