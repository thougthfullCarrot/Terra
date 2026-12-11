// devmap-skyline.js — the Development map's 3D view: every located project as a
// block where it was filed, as tall as its filed cost, on a tilted dark map.
// MapLibre GL (vendor/maplibre-gl.mjs, copied by build-site.ts) loads only when
// the map first opens (3D is the default where WebGL works; 2D is one click away).
// The block math lives in skyline.js.
import { blockFeatures, densestSpot, frameZoom, newlyShown, placeBlocks, RISE_MS, riseAt, SCALE_STOPS, widenAt } from './skyline.js';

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

const TILT = 62;
const TURN = -18;
/** A block just filed in the time-lapse glows near white, then settles into its category color. */
const FRESH_COLOR = ['interpolate', ['linear'], ['coalesce', ['feature-state', 'fresh'], 0], 0, ['to-color', ['get', 'color']], 1, '#fbf3e8'];
/** A rising block's share of its height (feature state, 1 once it has risen). */
const RISE = ['coalesce', ['feature-state', 'rise'], 1];
/** Degrees per millisecond the camera turns while the time-lapse plays: about a quarter turn over three years of filings. */
const ORBIT = 0.0011;
/** At most this many of a month's new blocks rise; the rest appear in place. */
const MAX_RISING = 150;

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
  key.innerHTML =
    `<div class="sk-ruler" aria-hidden="true">${SCALE_STOPS.map(([, t, m]) => `<span><i style="height:${Math.round((m / top) * 56)}px"></i>${t}</span>`).join('')}</div>` +
    '<div class="sk-words"><b>Height is filed cost, not building height.</b>' +
    '<span>Footprint is the filed square footage. Solid: plans reviewed or further. Faint: registered.</span>' +
    `<span class="sk-more">${unverified ? `${unverified.toLocaleString('en-US')} with unverified locations aren't drawn. ` : ''}Crowded blocks are set apart a little; 2D has the exact spots.</span></div>`;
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
  host.append(key, reset, hint, tip);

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
      light: { anchor: 'map', color: '#fff6ea', intensity: 0.5, position: [1.2, 215, 38] },
      layers: [
        { id: 'ground', type: 'background', paint: { 'background-color': '#06070a' } },
        // The street map, dark and cool, so the blocks carry the color.
        { id: 'streets', type: 'raster', source: 'osm', paint: { 'raster-saturation': -1, 'raster-brightness-min': 0.02, 'raster-brightness-max': 0.26, 'raster-contrast': 0.32, 'raster-fade-duration': 0 } },
        // A soft pool of each block's color on the street under it, wider for costlier filings (r in meters; pixels per meter double each zoom).
        { id: 'pads', type: 'circle', source: 'pads', paint: { 'circle-pitch-alignment': 'map', 'circle-color': ['get', 'color'], 'circle-blur': 1, 'circle-opacity': ['*', 0.5, ['get', 'o']], 'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 10, ['max', 2, ['/', ['get', 'r'], 66]], 16, ['/', ['get', 'r'], 1.03]] } },
        // Time-lapse: a ring spreads on the ground where a big new filing breaks through.
        { id: 'rings', type: 'circle', source: 'rings', paint: { 'circle-pitch-alignment': 'map', 'circle-pitch-scale': 'viewport', 'circle-radius': ['coalesce', ['feature-state', 'r'], 0], 'circle-opacity': 0, 'circle-stroke-width': 1.5, 'circle-stroke-color': ['get', 'color'], 'circle-stroke-opacity': ['coalesce', ['feature-state', 'o'], 0] } },
        { id: 'faint', type: 'fill-extrusion', source: 'blocks', filter: ['==', ['get', 'solid'], 0], paint: { 'fill-extrusion-color': FRESH_COLOR, 'fill-extrusion-height': 0, 'fill-extrusion-opacity': 0.34 } },
        { id: 'solid', type: 'fill-extrusion', source: 'blocks', filter: ['==', ['get', 'solid'], 1], paint: { 'fill-extrusion-color': FRESH_COLOR, 'fill-extrusion-height': 0, 'fill-extrusion-opacity': 0.94, 'fill-extrusion-vertical-gradient': true } },
        { id: 'lit', type: 'fill-extrusion', source: 'blocks', filter: ['in', ['get', 'i'], ['literal', []]], paint: { 'fill-extrusion-color': '#f0f0fa', 'fill-extrusion-height': ['+', ['get', 'h'], 0.5], 'fill-extrusion-opacity': 0.92 } }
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
  const height = (k = grow) => ['interpolate', ['linear'], ['zoom'], 9, ['*', ['get', 'h'], 5 * k, RISE], 12, ['*', ['get', 'h'], 3.4 * k, RISE], 14, ['*', ['get', 'h'], 1.9 * k, RISE], 16, ['*', ['get', 'h'], k, RISE]];
  const setHeights = () => {
    map.setPaintProperty('faint', 'fill-extrusion-height', height());
    map.setPaintProperty('solid', 'fill-extrusion-height', height());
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

  const lit = () => map.setFilter('lit', ['in', ['get', 'i'], ['literal', [hoverI, selI].filter((i) => i >= 0)]]);
  // The pools under the blocks: one point each, sized by the square root of the block's height.
  const pads = (fc) => ({
    type: 'FeatureCollection',
    features: fc.features.map((f) => {
      const b = blocks[f.properties.i];
      return { type: 'Feature', properties: { color: f.properties.color, r: 60 + Math.sqrt(f.properties.h) * 9, o: f.properties.solid ? 1 : 0.45 }, geometry: { type: 'Point', coordinates: [b.lng, b.lat] } };
    })
  });
  // Blocks broaden as the camera pulls back (skyline.js widenAt), so a city view reads as a skyline, not specks.
  let widen = widenAt(map.getZoom());
  const data = () => {
    const fc = blockFeatures(blocks, shownIds, colorOf, widen);
    map.getSource('blocks').setData(fc);
    map.getSource('pads').setData(pads(fc));
  };
  data();
  setHeights();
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
      if (t < 1) raf = requestAnimationFrame(rise);
    };
    raf = requestAnimationFrame(rise);
  }

  const blockAt = (e) => {
    const hit = map.queryRenderedFeatures(e.point, { layers: ['solid', 'faint'] })[0];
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
    line.textContent = [p.place || p.city, p.status].filter(Boolean).join(' · ');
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
    if (b) onPick(b.project);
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
      lit();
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
      sizer.disconnect();
      const c = map.getCenter();
      const at = { lat: c.lat, lng: c.lng, zoom: map.getZoom() + 1 };
      map.remove();
      host.remove();
      return at;
    }
  };
}

