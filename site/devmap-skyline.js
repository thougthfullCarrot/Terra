// devmap-skyline.js — the Development map's 3D view: every located project as a
// block where it was filed, as tall as its filed cost, on a tilted dark map.
// MapLibre GL (vendor/maplibre-gl.mjs, copied by build-site.ts) loads only when
// someone first switches to 3D; the flat Leaflet map stays the default.
// The block math lives in skyline.js.
import { blockFeatures, densestSpot, placeBlocks, SCALE_STOPS } from './skyline.js';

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

const TILT = 58;
const TURN = -18;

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
  const close = view.zoom >= 12 ? null : densestSpot(blocks.filter((b) => !ids || ids.has(b.project)));
  const start = close ? { lng: close.lng, lat: close.lat, zoom: 12.1 } : { lng: view.lng, lat: view.lat, zoom: Math.max(0, view.zoom - 1) };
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
        blocks: { type: 'geojson', data: empty }
      },
      layers: [
        { id: 'ground', type: 'background', paint: { 'background-color': '#050607' } },
        // The street map, gray and dark, so the blocks carry the color.
        { id: 'streets', type: 'raster', source: 'osm', paint: { 'raster-saturation': -1, 'raster-brightness-max': 0.36, 'raster-contrast': 0.2, 'raster-fade-duration': 0 } },
        { id: 'faint', type: 'fill-extrusion', source: 'blocks', filter: ['==', ['get', 'solid'], 0], paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': 0, 'fill-extrusion-opacity': 0.34 } },
        { id: 'solid', type: 'fill-extrusion', source: 'blocks', filter: ['==', ['get', 'solid'], 1], paint: { 'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': 0, 'fill-extrusion-opacity': 0.94, 'fill-extrusion-vertical-gradient': true } },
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
  const height = (k = grow) => ['interpolate', ['linear'], ['zoom'], 9, ['*', ['get', 'h'], 2.6 * k], 12, ['*', ['get', 'h'], 1.3 * k], 15, ['*', ['get', 'h'], k]];
  const setHeights = () => {
    map.setPaintProperty('faint', 'fill-extrusion-height', height());
    map.setPaintProperty('solid', 'fill-extrusion-height', height());
  };
  const lit = () => map.setFilter('lit', ['in', ['get', 'i'], ['literal', [hoverI, selI].filter((i) => i >= 0)]]);
  const data = () => map.getSource('blocks').setData(blockFeatures(blocks, shownIds, colorOf));
  data();
  setHeights();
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
    /** The filters changed: only these projects' blocks stand. */
    show(next) {
      if (closed) return;
      shownIds = next;
      data();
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
      sizer.disconnect();
      const c = map.getCenter();
      const at = { lat: c.lat, lng: c.lng, zoom: map.getZoom() + 1 };
      map.remove();
      host.remove();
      return at;
    }
  };
}

