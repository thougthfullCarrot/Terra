// devmap-skyline.js — the Development map's 3D view: every located project as a
// block where it was filed, as tall as its filed cost, on a tilted dark map.
// MapLibre GL (vendor/maplibre-gl.mjs, copied by build-site.ts) loads only when
// the map first opens (3D is the default where WebGL works; 2D is one click away).
// The block math lives in skyline.js.
import { stageLinesLayer } from './skyline-lines.js';
import { blockFeatures, densestSpot, tagBlocks, tourStops, frameZoom, newlyShown, placeBlocks, RISE_MS, riseAt, SCALE_STOPS, STAGES, stageOf, widenAt } from './skyline.js';

let lib = null;

/** MapLibre and its stylesheet, loaded once. */
export function loadMapLibre() {
  lib ??= (async () => {
    // The stylesheet first: a map made before it applies measures its box wrong.
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = 'vendor/maplibre-gl.css';
    const styled = new Promise((resolve) => {
      css.onload = resolve;
      css.onerror = resolve;
    });
    document.head.append(css);
    const [mod] = await Promise.all([import('./vendor/maplibre-gl.mjs'), styled]);
    return mod.default ?? mod;
  })().catch((error) => {
    lib = null;
    throw error;
  });
  return lib;
}

/** Whether this browser can draw WebGL at all (the 3D switch is hidden when it can't). */
let webgl = null;
export function canUse3d() {
  if (webgl != null) return webgl;
  try {
    const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
    webgl = Boolean(gl);
    // Asked once; the test context is given back so it doesn't count against the browser's limit.
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl = false;
  }
  return webgl;
}

const TILT = 56;
const TURN = -18;
/** A block just filed in the time-lapse glows near white, then settles into its category color. */
const FRESH_COLOR = ['interpolate', ['linear'], ['coalesce', ['feature-state', 'fresh'], 0], 0, ['to-color', ['get', 'color']], 1, '#fbf3e8'];
/** A rising block's share of its height (feature state, 1 once it has risen). */
const RISE = ['coalesce', ['feature-state', 'rise'], 1];
/** Blocks are drawn this share of their filed footprint's side. */
const SLIM = 0.92;
/** A category color lifted toward white, for the permitted stage's glass. */
const glassOf = (hex) => {
  const n = parseInt(String(hex).slice(1), 16);
  if (!(n >= 0)) return '#cfd3e6';
  const mix = (c) => Math.round(c + (255 - c) * 0.6).toString(16).padStart(2, '0');
  return `#${mix((n >> 16) & 255)}${mix((n >> 8) & 255)}${mix(n & 255)}`;
};
/** Small drawings of the four stages for the key: dashed outline, glass, half built, solid. */
const STAGE_ICONS = [
  '<rect x="3" y="3" width="10" height="10" fill="none" stroke="currentColor" stroke-dasharray="2 1.6"/>',
  '<rect x="3" y="3" width="10" height="10" fill="currentColor" fill-opacity=".3" stroke="currentColor" stroke-opacity=".8"/>',
  '<rect x="3" y="3" width="10" height="10" fill="none" stroke="currentColor" stroke-opacity=".35"/><rect x="3" y="9" width="10" height="4" fill="currentColor"/>',
  '<rect x="3" y="3" width="10" height="10" fill="currentColor"/>'
];
/** Degrees per millisecond the camera turns while the time-lapse plays: about a quarter turn over three years of filings. */
const ORBIT = 0.0011;
/** At most this many of a month's new blocks rise; the rest appear in place. */
const MAX_RISING = 150;
/** The hovered or chosen block: copper, the map's one accent, with a glow on the street under it. */
const LIT_COLOR = '#ff8a48';
const GLOW_COLOR = '#ff702e';
/** Price tags stand over this many of the costliest blocks in view. */
const TAGS = 6;
/** The project tour: this many of the costliest shown projects, this long on each. */
const TOUR_STOPS = 6;
const TOUR_MS = 5200;

/**
 * Opens the 3D view inside `node` (the Leaflet container, above its pins).
 * Resolves to { show, select, hover, close } once the map has drawn.
 */
export async function openSkyline({ node, projects, ids, colorOf, labelOf, tiles, attribution, view, money, onPick, reduced = false, panelSide = () => 0 }) {
  const ml = await loadMapLibre();
  const blocks = placeBlocks(projects);
  const index = new Map(blocks.map((b, i) => [b.project, i]));
  const unverified = projects.filter((p) => p.lat != null && p.lng != null && p.approximate).length;

  const host = document.createElement('div');
  host.className = 'devx-sky';
  host.setAttribute('role', 'region');
  host.setAttribute('aria-label', 'Development map in 3D: each project is a block as tall as its filed cost. The project list beside the map lists the same projects.');
  // Leaflet underneath must not see these pointer events (it would pan the hidden map).
  for (const type of ['pointerdown', 'mousedown', 'touchstart', 'click', 'dblclick', 'wheel', 'contextmenu']) host.addEventListener(type, (e) => e.stopPropagation());
  node.append(host);

  const canvasBox = document.createElement('div');
  canvasBox.className = 'devx-sky-map';
  host.append(canvasBox);

  // The scale, and what the blocks mean, in words.
  const key = document.createElement('div');
  key.className = 'devx-sky-key';
  const top = Math.max(...SCALE_STOPS.map((s) => s[2]));
  const keyHtml =
    `<div class="sk-ruler" aria-hidden="true">${SCALE_STOPS.map(([, t, m]) => `<span><i style="height:${Math.round((m / top) * 56)}px"></i>${t}</span>`).join('')}</div>` +
    '<div class="sk-words"><b>Height is filed cost, not building height.</b>' +
    '<span>Footprint follows the filed square footage. Each project is drawn to show how far along it is (from the filing\'s status and estimated dates); pick a stage below to see only those projects.</span>' +
    `<span class="sk-more">${unverified ? `${unverified.toLocaleString('en-US')} with unverified locations aren't drawn. ` : ''}Crowded blocks are set apart a little; 2D has the exact spots.</span></div>`;
  key.innerHTML = keyHtml;
  // The stages, each a switch: click one to show only that stage in its own look, click it again for every block, solid.
  const stageBox = document.createElement('div');
  stageBox.className = 'sk-stages';
  stageBox.setAttribute('role', 'group');
  stageBox.setAttribute('aria-label', 'Stage');
  const stageButtons = STAGES.map(([, label, look], n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-pressed', 'false');
    b.title = look;
    b.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true">${STAGE_ICONS[n]}</svg><span class="sk-st-name">${label}</span><span class="sk-st-n"></span>`;
    stageBox.append(b);
    return b;
  });
  const stageCap = document.createElement('span');
  stageCap.className = 'sk-stages-cap';
  stageCap.textContent = 'Stage · pick one to show only it';
  stageBox.prepend(stageCap);
  key.append(stageBox);
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'devx-sky-north';
  reset.title = 'Face north and level the tilt';
  reset.setAttribute('aria-label', 'Face north');
  reset.innerHTML = '<svg viewBox="-12 -12 24 24" aria-hidden="true"><path d="M0-8l2.8 8h-5.6z" fill="#e2725b"/><path d="M0 8l2.8-8h-5.6z" fill="currentColor" opacity=".45"/></svg>';
  const hint = document.createElement('p');
  hint.className = 'devx-sky-hint';
  hint.textContent = 'Drag to move · right-drag or Ctrl-drag to turn and tilt · scroll to zoom';
  const tip = document.createElement('div');
  tip.className = 'devx-sky-tip';
  tip.hidden = true;
  // 3D or a flat plan from straight above, and the project tour.
  const ctl = document.createElement('div');
  ctl.className = 'devx-sky-ctl';
  const angle = document.createElement('div');
  angle.className = 'sk-angle';
  angle.setAttribute('role', 'group');
  angle.setAttribute('aria-label', 'Camera');
  const angleButton = (label, title) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.title = title;
    angle.append(b);
    return b;
  };
  const tilted = angleButton('3D', 'Tilt the camera to see the blocks standing');
  const plan = angleButton('Plan', 'Look straight down, north up');
  const tourButton = document.createElement('button');
  tourButton.type = 'button';
  tourButton.className = 'sk-tour';
  tourButton.setAttribute('aria-pressed', 'false');
  tourButton.title = 'Fly between the costliest projects shown';
  tourButton.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.5v9l7-4.5z"/></svg><span>Project tour</span>';
  ctl.append(angle, tourButton);
  host.append(key, reset, ctl, hint, tip);

  const empty = { type: 'FeatureCollection', features: [] };
  // From a metro-wide flat map, 3D opens on the densest cluster of filed cost: at metro scale every block is a speck.
  const shown = blocks.filter((b) => !ids || ids.has(b.project));
  const close = view.zoom >= 12 ? null : densestSpot(shown);
  // Framed so that cluster fills the view (skyline.js frameZoom): open space reads as nothing happening.
  const short = Math.min(node.clientWidth - panelSide(), node.clientHeight - (node.clientWidth > 700 ? 150 : 0)) || 600;
  const start = close ? { lng: close.lng, lat: close.lat, zoom: frameZoom(shown, close, short) } : { lng: view.lng, lat: view.lat, zoom: Math.max(0, view.zoom - 1) };
  const map = new ml.Map({
    container: canvasBox,
    attributionControl: false,
    // Leaflet counts 256-pixel tiles; MapLibre's zoom is one less for the same scale.
    center: [start.lng, start.lat],
    zoom: start.zoom,
    pitch: reduced ? TILT : 0,
    bearing: reduced ? TURN : 0,
    maxPitch: 72,
    fadeDuration: 0,
    style: {
      version: 8,
      sources: {
        osm: { type: 'raster', tiles: [tiles], tileSize: 256, maxzoom: 19, attribution },
        blocks: { type: 'geojson', data: empty },
        rings: { type: 'geojson', data: empty },
        pads: { type: 'geojson', data: empty }
      },
      // A dark haze toward the horizon: far streets fade into the page instead of a flat gray plain.
      sky: { 'sky-color': '#050607', 'horizon-color': '#151821', 'fog-color': '#06070a', 'sky-horizon-blend': 0.55, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.4, 'atmosphere-blend': 0 },
      // Light from the upper left, fixed to the map, so each block has a lit face and a shaded one as it turns.
      light: { anchor: 'map', color: '#fff6ea', intensity: 0.62, position: [1.2, 215, 38] },
      layers: [
        { id: 'ground', type: 'background', paint: { 'background-color': '#06070a' } },
        // The street map, dark and cool, so the blocks carry the color.
        { id: 'streets', type: 'raster', source: 'osm', paint: { 'raster-saturation': -1, 'raster-brightness-min': 0.02, 'raster-brightness-max': 0.18, 'raster-contrast': 0.3, 'raster-fade-duration': 0 } },
        // A soft pool of each block's color on the street under it, wider for costlier filings (r in meters; pixels per meter double each zoom).
        { id: 'pads', type: 'circle', source: 'pads', paint: { 'circle-pitch-alignment': 'map', 'circle-color': ['get', 'color'], 'circle-blur': 1, 'circle-opacity': ['*', 0.78, ['get', 'o']], 'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 10, ['max', 3, ['/', ['get', 'r'], 50]], 16, ['/', ['get', 'r'], 0.8]] } },
        // The hovered or chosen block's glow on the street (filter set by lit()).
        { id: 'glow', type: 'circle', source: 'pads', filter: ['in', ['get', 'i'], ['literal', []]], paint: { 'circle-pitch-alignment': 'map', 'circle-color': GLOW_COLOR, 'circle-blur': 1, 'circle-opacity': 0.85, 'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 10, ['max', 10, ['/', ['get', 'r'], 20]], 16, ['/', ['get', 'r'], 0.3]] } },
        // Time-lapse: a ring spreads on the ground where a big new filing breaks through.
        { id: 'rings', type: 'circle', source: 'rings', paint: { 'circle-pitch-alignment': 'map', 'circle-pitch-scale': 'viewport', 'circle-radius': ['coalesce', ['feature-state', 'r'], 0], 'circle-opacity': 0, 'circle-stroke-width': 1.5, 'circle-stroke-color': ['get', 'color'], 'circle-stroke-opacity': ['coalesce', ['feature-state', 'o'], 0] } },
        // Stages (skyline.js stageOf). Filed: a dashed outline on the ground under a faint ghost of the block.
        { id: 'outline', type: 'line', source: 'blocks', filter: ['==', ['get', 'stage'], 0], paint: { 'line-color': ['get', 'color'], 'line-width': 1.2, 'line-opacity': 0.85, 'line-dasharray': [2, 1.5] } },
        // Filed: the block in its own color, see-through, over the dashed outline.
        { id: 'ghost', type: 'fill-extrusion', source: 'blocks', filter: ['==', ['get', 'stage'], 0], paint: { 'fill-extrusion-color': FRESH_COLOR, 'fill-extrusion-height': 0, 'fill-extrusion-opacity': 0.16 } },
        // Under construction: a faint shell for the part not yet built.
        { id: 'shell', type: 'fill-extrusion', source: 'blocks', filter: ['==', ['get', 'stage'], 2], paint: { 'fill-extrusion-color': ['to-color', ['get', 'glass']], 'fill-extrusion-height': 0, 'fill-extrusion-opacity': 0.42 } },
        // Permitted: glass, lighter than its category and see-through.
        { id: 'glass', type: 'fill-extrusion', source: 'blocks', filter: ['==', ['get', 'stage'], 1], paint: { 'fill-extrusion-color': ['to-color', ['get', 'glass']], 'fill-extrusion-height': 0, 'fill-extrusion-opacity': 0.8 } },
        // Under construction (built up to its share) and complete: solid.
        { id: 'solid', type: 'fill-extrusion', source: 'blocks', filter: ['in', ['get', 'stage'], ['literal', [2, 3]]], paint: { 'fill-extrusion-color': FRESH_COLOR, 'fill-extrusion-height': 0, 'fill-extrusion-opacity': 0.95, 'fill-extrusion-vertical-gradient': true } },
        { id: 'lit', type: 'fill-extrusion', source: 'blocks', filter: ['in', ['get', 'i'], ['literal', []]], paint: { 'fill-extrusion-color': LIT_COLOR, 'fill-extrusion-height': ['+', ['get', 'h'], 0.5], 'fill-extrusion-opacity': 0.95, 'fill-extrusion-vertical-gradient': true } }
      ]
    }
  });
  // The map's box changes with the window, the dock folding and the phone sheet.
  const sizer = new ResizeObserver(() => map.resize());
  sizer.observe(canvasBox);
  map.dragRotate.enable();
  map.touchZoomRotate.enableRotation();

  await new Promise((resolve, reject) => {
    let done = false;
    map.once('load', () => ((done = true), resolve()));
    // A tile that fails (offline, blocked) is not a failed map; anything else before the first draw is.
    map.on('error', (e) => {
      if (!done && !e?.sourceId && !e?.tile) {
        done = true;
        reject(e?.error ?? new Error('The 3D map could not start.'));
      }
    });
  });

  let shownIds = ids;
  let hoverI = -1;
  let selI = -1;
  let grow = reduced ? 1 : 0;
  let raf = 0;
  // Zoomed far out, blocks stand taller so they still read; every block by the same factor, so the comparison holds.
  // `part` scales a block to how much of it is built (the solid layer); the ghost and glass stand at full height.
  /** The same stretch as height() below, in plain numbers: meters a block of height h stands at this zoom. */
  const STRETCH = [[9, 7], [12, 4.6], [14, 2.6], [16, 1.35]];
  const metersAt = (h, z) => {
    if (z <= STRETCH[0][0]) return h * STRETCH[0][1];
    for (let k = 1; k < STRETCH.length; k++) {
      const [z1, f1] = STRETCH[k];
      const [z0, f0] = STRETCH[k - 1];
      if (z <= z1) return h * (f0 + ((f1 - f0) * (z - z0)) / (z1 - z0));
    }
    return h * STRETCH[STRETCH.length - 1][1];
  };
  const height = (k = grow, part = 1) => ['interpolate', ['linear'], ['zoom'], 9, ['*', ['get', 'h'], 7 * k, RISE, part], 12, ['*', ['get', 'h'], 4.6 * k, RISE, part], 14, ['*', ['get', 'h'], 2.6 * k, RISE, part], 16, ['*', ['get', 'h'], 1.35 * k, RISE, part]];
  const setHeights = () => {
    map.setPaintProperty('ghost', 'fill-extrusion-height', height());
    map.setPaintProperty('shell', 'fill-extrusion-height', height());
    // The shell starts where the built part stops, so the two never overlap.
    map.setPaintProperty('shell', 'fill-extrusion-base', height(grow, ['get', 'built']));
    map.setPaintProperty('glass', 'fill-extrusion-height', height());
    map.setPaintProperty('solid', 'fill-extrusion-height', height(grow, ['get', 'built']));
  };
  // ---- Time-lapse: new blocks rise out of the ground, big ones ring, and the camera turns slowly while it plays.
  /** Blocks rising now: index → start time. */
  const rising = new Map();
  /** Ground rings spreading now: index → start time. */
  const ringing = new Map();
  let playing = false;
  let held = false;
  let lapseRaf = 0;
  let lastFrame = 0;
  const lapseFrame = (now) => {
    lapseRaf = 0;
    const dt = lastFrame ? Math.min(64, now - lastFrame) : 16;
    lastFrame = now;
    for (const [i, t0] of rising) {
      const k = (now - t0) / RISE_MS;
      if (k < 0) continue;
      if (k >= 1) {
        rising.delete(i);
        map.removeFeatureState({ source: 'blocks', id: i });
      } else map.setFeatureState({ source: 'blocks', id: i }, { rise: riseAt(k), fresh: Math.max(0, 1 - k * 1.15) });
    }
    for (const [i, t0] of ringing) {
      const k = (now - t0) / 1100;
      if (k >= 1) {
        ringing.delete(i);
        map.removeFeatureState({ source: 'rings', id: i });
      } else if (k >= 0) map.setFeatureState({ source: 'rings', id: i }, { r: 4 + 36 * (1 - Math.pow(1 - k, 3)), o: 0.85 * (1 - k) });
    }
    if (playing && !held && !map.isEasing?.()) map.setBearing(map.getBearing() + dt * ORBIT);
    if (rising.size || ringing.size || (playing && !held)) lapseRaf = requestAnimationFrame(lapseFrame);
    else lastFrame = 0;
  };
  const wake = () => {
    if (!lapseRaf) lapseRaf = requestAnimationFrame(lapseFrame);
  };
  /** The newly filed blocks rise, a little apart so a busy month ripples instead of jumping. Past the biggest
   * MAX_RISING a month's smaller blocks just appear: they are specks at city scale, and each rising block costs a
   * feature-state update every frame. */
  const raise = (all) => {
    const added = all.slice(0, MAX_RISING);
    const now = performance.now();
    const step = Math.min(18, 320 / Math.max(1, added.length));
    added.forEach((i, k) => {
      rising.set(i, now + k * step);
      map.setFeatureState({ source: 'blocks', id: i }, { rise: 0, fresh: 1 });
    });
    const rings = added.slice(0, 8);
    map.getSource('rings').setData({
      type: 'FeatureCollection',
      features: rings.map((i) => ({ type: 'Feature', id: i, properties: { color: colorOf(blocks[i].project) }, geometry: { type: 'Point', coordinates: [blocks[i].lng, blocks[i].lat] } }))
    });
    for (const [i] of ringing) map.removeFeatureState({ source: 'rings', id: i });
    ringing.clear();
    rings.forEach((i, k) => ringing.set(i, now + k * 60));
    wake();
  };
  /** Whoever drags, turns or zooms the map takes the camera back until the next Play. */
  for (const type of ['dragstart', 'rotatestart', 'pitchstart', 'zoomstart']) map.on(type, (e) => e.originalEvent && (held = true));

  const lit = () => {
    const on = ['in', ['get', 'i'], ['literal', [hoverI, selI].filter((i) => i >= 0)]];
    map.setFilter('lit', on);
    map.setFilter('glow', on);
    for (const [i, tag] of tagged) tag.classList.toggle('on', i === selI || i === hoverI);
  };
  // The pools under the blocks: one point each, sized by the square root of the block's height.
  const padOf = (f) => {
    const b = blocks[f.properties.i];
    return { type: 'Feature', properties: { i: f.properties.i, color: f.properties.color, r: 60 + Math.sqrt(f.properties.h) * 9, o: [0.35, 0.6, 0.85, 1][f.properties.stage] }, geometry: { type: 'Point', coordinates: [b.lng, b.lat] } };
  };
  // Blocks broaden as the camera pulls back (skyline.js widenAt), so a city view reads as a skyline, not specks.
  let widen = widenAt(map.getZoom());
  /** The one stage shown alone, or -1 for all four. */
  let onlyStage = -1;
  // Every block's features, built once per widening: a filter change then only picks from them, so it
  // paints quickly on a big metro (no stage, footprint or color work per change).
  let built = null;
  /** The blocks standing now, and the price tags over the costliest in view (index → tag). */
  let visible = [];
  let tagTimer = 0;
  const tagged = new Map();
  const markers = new Map();
  const drawTags = () => {
    const bb = map.getBounds();
    const want = tagBlocks(visible, [bb.getWest(), bb.getSouth(), bb.getEast(), bb.getNorth()], TAGS, selI >= 0 ? blocks[selI] : null);
    const keep = new Set(want.map((b) => index.get(b.project)));
    for (const [i, m] of markers) {
      if (keep.has(i)) continue;
      m.remove();
      markers.delete(i);
      tagged.delete(i);
    }
    for (const b of want) {
      const i = index.get(b.project);
      if (markers.has(i)) continue;
      const tag = document.createElement('button');
      tag.type = 'button';
      tag.className = 'sk-tag';
      tag.setAttribute('aria-label', `${b.project.name || 'Unnamed project'}, ${money(b.project.cost)}. Show details.`);
      tag.innerHTML = '<span class="sk-tag-v"></span><i aria-hidden="true"></i>';
      tag.firstChild.textContent = money(b.project.cost);
      for (const type of ['pointerdown', 'mousedown', 'click', 'dblclick']) tag.addEventListener(type, (e) => e.stopPropagation());
      tag.addEventListener('click', () => {
        stopTour();
        onPick(b.project);
      });
      tag.addEventListener('pointerenter', () => ((hoverI = i), lit()));
      tag.addEventListener('pointerleave', () => ((hoverI = -1), lit()));
      markers.set(i, new ml.Marker({ element: tag, anchor: 'bottom' }).setLngLat([b.lng, b.lat]).addTo(map));
      tagged.set(i, tag);
    }
    liftTags();
    lit();
  };
  /** Each tag stands on its block's roof: the block's height in screen pixels, from the zoom and the tilt. */
  const liftTags = () => {
    const z = map.getZoom();
    const tilt = Math.sin((map.getPitch() * Math.PI) / 180);
    for (const [i, m] of markers) {
      const b = blocks[i];
      const perPx = (40075016.686 * Math.cos((b.lat * Math.PI) / 180)) / (512 * 2 ** z);
      const up = (metersAt(b.height, z) * grow * tilt) / perPx;
      m.setOffset([0, -Math.min(up, 600)]);
    }
  };
  const details = stageLinesLayer(ml, { heightScale: () => grow, reduced });
  map.addLayer(details, 'lit');
  const features = () => {
    if (built?.widen === widen) return built;
    // Slimmer than the filed footprint, so a cluster reads as towers rather than boxes.
    const raw = blockFeatures(blocks, null, colorOf, widen * SLIM).features;
    for (const f of raw) f.properties.glass = glassOf(f.properties.color);
    built = { widen, raw, rawPads: raw.map(padOf) };
    return built;
  };
  const data = () => {
    const { raw, rawPads } = features();
    const counts = [0, 0, 0, 0];
    const blockOut = [];
    const padOut = [];
    for (let k = 0; k < raw.length; k++) {
      const f = raw[k];
      if (shownIds && !shownIds.has(blocks[f.properties.i].project)) continue;
      counts[f.properties.stage]++;
      // Every block in its stage's look; a picked stage shows only that stage.
      if (onlyStage < 0 || f.properties.stage === onlyStage) {
        blockOut.push(f);
        padOut.push(rawPads[k]);
      }
    }
    map.getSource('blocks').setData({ type: 'FeatureCollection', features: blockOut });
    // Each stage's details: wireframes, floor lines, scaffolding and cranes (skyline-lines.js).
    details.set(onlyStage === 3 ? null : blockOut, onlyStage < 0 ? null : onlyStage);
    map.getSource('pads').setData({ type: 'FeatureCollection', features: padOut });
    visible = blockOut.map((f) => blocks[f.properties.i]);
    // The tags follow once the blocks have painted, so a filter change isn't held up by them.
    clearTimeout(tagTimer);
    tagTimer = setTimeout(drawTags, 120);
    stageButtons.forEach((b, n) => {
      b.querySelector('.sk-st-n').textContent = counts[n].toLocaleString('en-US');
      b.setAttribute('aria-label', `${STAGES[n][1]}: ${counts[n].toLocaleString('en-US')}. Show only these, ${STAGES[n][2].toLowerCase()}.`);
      b.setAttribute('aria-pressed', String(onlyStage === n));
      b.classList.toggle('off', onlyStage >= 0 && onlyStage !== n);
    });
  };
  stageButtons.forEach((b, n) =>
    b.addEventListener('click', () => {
      onlyStage = onlyStage === n ? -1 : n;
      data();
    })
  );
  data();
  setHeights();
  map.on('moveend', () => drawTags());
  // Zooming and tilting change how tall a block stands on screen; the tags ride its roof.
  map.on('zoom', liftTags);
  map.on('pitch', liftTags);
  map.on('zoomend', () => {
    const w = widenAt(map.getZoom());
    if (w !== widen) {
      widen = w;
      data();
    }
  });
  map.setPaintProperty('lit', 'fill-extrusion-height', height(1.004));

  // Rise: the camera tilts while the blocks grow out of the ground.
  if (!reduced) {
    map.easeTo({ pitch: TILT, bearing: TURN, duration: 1200, easing: (t) => 1 - Math.pow(1 - t, 3) });
    const t0 = performance.now();
    const rise = (now) => {
      const t = Math.min(1, (now - t0) / 1100);
      grow = 1 - Math.pow(1 - t, 3);
      setHeights();
      liftTags();
      if (t < 1) raf = requestAnimationFrame(rise);
    };
    raf = requestAnimationFrame(rise);
  }

  // ---- 3D / Plan.
  const syncAngle = () => {
    const flat = map.getPitch() < 5;
    tilted.setAttribute('aria-pressed', String(!flat));
    plan.setAttribute('aria-pressed', String(flat));
  };
  tilted.setAttribute('aria-pressed', 'true');
  plan.setAttribute('aria-pressed', 'false');
  map.on('pitchend', syncAngle);
  tilted.addEventListener('click', () => {
    map.easeTo({ pitch: TILT, bearing: map.getBearing() || TURN, duration: reduced ? 0 : 700 });
    tilted.setAttribute('aria-pressed', 'true');
    plan.setAttribute('aria-pressed', 'false');
  });
  plan.addEventListener('click', () => {
    map.easeTo({ pitch: 0, bearing: 0, duration: reduced ? 0 : 700 });
    tilted.setAttribute('aria-pressed', 'false');
    plan.setAttribute('aria-pressed', 'true');
  });

  // ---- Project tour: the costliest shown projects in turn, each opened in the panel. Any drag, turn or zoom ends it.
  let tour = 0;
  let stops = [];
  let stop = 0;
  const stopTour = () => {
    if (!tour) return;
    clearTimeout(tour);
    tour = 0;
    tourButton.setAttribute('aria-pressed', 'false');
    tourButton.lastChild.textContent = 'Project tour';
  };
  const nextStop = () => {
    if (!stops.length) return stopTour();
    onPick(stops[stop % stops.length].project);
    stop += 1;
    tour = setTimeout(nextStop, TOUR_MS);
  };
  tourButton.addEventListener('click', () => {
    if (tour) return stopTour();
    stops = tourStops(visible, TOUR_STOPS);
    stop = 0;
    if (!stops.length) return;
    tourButton.setAttribute('aria-pressed', 'true');
    tourButton.lastChild.textContent = 'Stop tour';
    nextStop();
  });
  for (const type of ['dragstart', 'rotatestart', 'pitchstart', 'zoomstart']) map.on(type, (e) => e.originalEvent && stopTour());

  const blockAt = (e) => {
    const hit = map.queryRenderedFeatures(e.point, { layers: ['solid', 'glass', 'ghost', 'shell'] })[0];
    return hit ? blocks[hit.properties.i] : null;
  };
  const showTip = (b, point) => {
    if (!b) {
      tip.hidden = true;
      return;
    }
    const p = b.project;
    tip.replaceChildren();
    const cat = document.createElement('span');
    cat.className = 'sk-tip-cat';
    cat.style.color = colorOf(p);
    cat.textContent = labelOf(p);
    const name = document.createElement('b');
    name.textContent = p.name || 'Unnamed project';
    const line = document.createElement('span');
    const { stage, built } = stageOf(p);
    line.textContent = [p.place || p.city, stage === 2 ? `Under construction, about ${Math.round(built * 100)}% by its dates` : STAGES[stage][1], p.status].filter(Boolean).join(' · ');
    const cost = document.createElement('span');
    cost.className = 'sk-tip-cost';
    cost.textContent = money(p.cost) || 'Cost not listed';
    tip.append(cat, name, line, cost);
    tip.style.left = `${point.x}px`;
    tip.style.top = `${point.y}px`;
    tip.hidden = false;
  };
  map.on('mousemove', (e) => {
    const b = blockAt(e);
    const i = b ? index.get(b.project) : -1;
    map.getCanvas().style.cursor = b ? 'pointer' : '';
    showTip(b, e.point);
    if (i !== hoverI) {
      hoverI = i;
      lit();
    }
  });
  map.on('mouseout', () => {
    tip.hidden = true;
    if (hoverI >= 0) {
      hoverI = -1;
      lit();
    }
  });
  map.on('click', (e) => {
    const b = blockAt(e);
    if (b) {
      stopTour();
      onPick(b.project);
    }
  });
  map.on('movestart', () => (tip.hidden = true));
  reset.addEventListener('click', () => map.easeTo({ bearing: 0, pitch: TILT, duration: reduced ? 0 : 600 }));
  setTimeout(() => hint.classList.add('gone'), 6000);

  // The camera centers a block in the open ground: clear of the key card, the panel and the timeline.
  const room = () => {
    const box = host.getBoundingClientRect();
    const k = key.getBoundingClientRect();
    const left = k.width && k.top < box.bottom - 40 && box.width > 700 ? Math.max(0, k.right - box.left + 16) : 0;
    return { left, right: panelSide(), top: 72, bottom: box.width > 700 ? 150 : 0 };
  };
  let closed = false;
  return {
    /** The filters changed: only these projects' blocks stand. With rise (the time-lapse), the new ones rise out of the ground. */
    show(next, { rise = false } = {}) {
      if (closed) return;
      const added = rise && !reduced ? newlyShown(blocks, shownIds, next) : [];
      shownIds = next;
      // A block that left mid-rise (the time-lapse went back) stands at full height if it returns.
      for (const [i] of rising) {
        if (next && !next.has(blocks[i].project)) {
          rising.delete(i);
          map.removeFeatureState({ source: 'blocks', id: i });
        }
      }
      data();
      if (added.length) raise(added);
    },
    /** The time-lapse started or stopped: while it plays, the camera turns slowly round the city. */
    play(on) {
      if (closed) return;
      playing = Boolean(on) && !reduced;
      if (playing) held = false;
      wake();
    },
    hover(project) {
      if (closed) return;
      hoverI = project ? index.get(project) ?? -1 : -1;
      lit();
    },
    /** Lights the chosen block and, with fly, brings it into view beside the panel. */
    select(project, fly = false) {
      if (closed) return;
      selI = project ? index.get(project) ?? -1 : -1;
      if (selI >= 0 && !tagged.has(selI)) drawTags();
      else lit();
      if (!fly || selI < 0) return;
      const b = blocks[selI];
      map.easeTo({
        center: [b.lng, b.lat],
        zoom: Math.max(map.getZoom(), 14),
        pitch: Math.max(map.getPitch(), 45),
        padding: room(),
        duration: reduced ? 0 : 900
      });
    },
    /** Removes the 3D view; returns where it was looking, in Leaflet's terms. */
    close() {
      if (closed) return null;
      closed = true;
      cancelAnimationFrame(raf);
      cancelAnimationFrame(lapseRaf);
      stopTour();
      clearTimeout(tagTimer);
      sizer.disconnect();
      const c = map.getCenter();
      const at = { lat: c.lat, lng: c.lng, zoom: map.getZoom() + 1 };
      map.remove();
      host.remove();
      return at;
    }
  };
}

