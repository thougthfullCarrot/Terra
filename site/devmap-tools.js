// devmap-tools.js — three extra ways to read a metro's development map:
//
//   Terrain  contour lines that rise where filed construction cost piles up
//            (each shown project adds a soft hill, taller for a bigger filing).
//   Radius   drag on the map to draw a circle; a card totals what is inside it.
//   Tour     steps through the five biggest projects shown, opening each one.
//
// Everything reads the projects the map is showing right now (after filters),
// so the tools follow the filters. Nothing here changes the data or the list.
import { neighborhoods } from './neighborhoods.js';
import { SEGMENTS } from './topo-hero.js';

const still = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const TOUR_STOPS = 5;
const TOUR_MS = 6500;
const STEP = 14;

/**
 * @param L       Leaflet
 * @param map     the Leaflet map
 * @param o.shown () => the located projects shown now
 * @param o.where Map project -> L.LatLng
 * @param o.catOf Map category key -> { label, color }
 * @param o.catKey project -> category key
 * @param o.onPick opens a project (panel and pin), as a pin click does
 * @param o.money formats a cost
 */
export function mapTools(L, map, { city, padding, onExplore, shown, where, catOf, catKey, onPick, money }) {
  const node = map.getContainer();
  let terrain = null;
  let radius = null;
  let tour = null;

  const bar = document.createElement('div');
  bar.className = 'devx-tools';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Map tools');
  const tool = (id, label, title) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `devx-tool t-${id}`;
    b.setAttribute('aria-pressed', 'false');
    b.title = title;
    b.innerHTML = `<i aria-hidden="true"></i><span>${label}</span>`;
    bar.append(b);
    return b;
  };
  const terrainBtn = tool('terrain', 'Terrain', 'Contour lines rise where filed cost piles up');
  const radiusBtn = tool('radius', 'Radius', 'Drag on the map to total what is inside a circle');
  const tourBtn = tool('tour', 'Tour', 'Step through the five biggest projects shown');
  const hint = document.createElement('p');
  hint.className = 'devx-tools-hint';
  hint.hidden = true;
  // Under the filter bar, top right of the map (the timeline holds the bottom).
  const box = document.createElement('div');
  box.className = 'devx-tools-box';
  const shortcuts = document.createElement('fieldset');
  shortcuts.className = 'devx-places';
  shortcuts.setAttribute('aria-label', 'Neighborhood shortcuts');
  for (const [name, lat, lng] of neighborhoods[city] ?? []) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = name;
    button.title = 'Explore within one mile of ' + name + ' on the 2D map';
    button.addEventListener('click', () => {
      onExplore();
      endTour();
      setRadius(false);
      clearRadius();
      district = name;
      circle = L.circle([lat, lng], { radius: 1609.344, color: 'currentColor', weight: 1.5, fillOpacity: 0.08, interactive: false, className: 'devx-radius' }).addTo(map);
      fitDistrict();
    });
    shortcuts.append(button);
  }
  shortcuts.hidden = !shortcuts.childElementCount;
  box.append(bar, shortcuts, hint);
  L.DomEvent.disableClickPropagation(box);
  L.DomEvent.disableScrollPropagation(box);
  node.append(box);
  const say = (text) => {
    hint.textContent = text || '';
    hint.hidden = !text;
  };

  // ---------------------------------------------------------------- Terrain
  const pane = map.createPane('devxTerrain');
  pane.style.zIndex = '350';
  pane.style.pointerEvents = 'none';
  const canvas = document.createElement('canvas');
  canvas.className = 'devx-terrain';
  pane.append(canvas);

  const drawTerrain = () => {
    if (!terrain) return;
    const size = map.getSize();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(size.x * dpr);
    canvas.height = Math.round(size.y * dpr);
    canvas.style.width = `${size.x}px`;
    canvas.style.height = `${size.y}px`;
    L.DomUtil.setPosition(canvas, map.containerPointToLayerPoint([0, 0]));
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.x, size.y);
    const cols = Math.ceil(size.x / STEP) + 2;
    const rows = Math.ceil(size.y / STEP) + 2;
    const field = new Float32Array(cols * rows);
    // The hill's spread grows with the zoom level, so a metro reads as ridges, not single bumps.
    const sigma = Math.max(28, Math.min(90, 26 * 2 ** ((map.getZoom() - 10) * 0.5)));
    const reach = sigma * 3;
    let top = 0;
    for (const p of shown()) {
      if (p.approximate) continue;
      const at = map.latLngToContainerPoint(where.get(p));
      if (at.x < -reach || at.y < -reach || at.x > size.x + reach || at.y > size.y + reach) continue;
      const w = Math.max(0.25, Math.log10(Math.max(1, p.cost)) - 5);
      const i0 = Math.max(0, Math.floor((at.x - reach) / STEP));
      const i1 = Math.min(cols - 1, Math.ceil((at.x + reach) / STEP));
      const j0 = Math.max(0, Math.floor((at.y - reach) / STEP));
      const j1 = Math.min(rows - 1, Math.ceil((at.y + reach) / STEP));
      for (let j = j0; j <= j1; j++) {
        const dy = j * STEP - at.y;
        for (let i = i0; i <= i1; i++) {
          const dx = i * STEP - at.x;
          const v = (field[j * cols + i] += w * Math.exp(-(dx * dx + dy * dy) / (2 * sigma * sigma)));
          if (v > top) top = v;
        }
      }
    }
    if (top <= 0) return;
    const ink = getComputedStyle(node).color || 'rgb(240 240 250)';
    const LEVELS = 9;
    for (let k = 1; k <= LEVELS; k++) {
      const l = (top * k) / (LEVELS + 1);
      const path = new Path2D();
      for (let j = 0; j < rows - 1; j++) {
        for (let i = 0; i < cols - 1; i++) {
          const a = field[j * cols + i];
          const b = field[j * cols + i + 1];
          const c = field[(j + 1) * cols + i + 1];
          const d = field[(j + 1) * cols + i];
          const id = (a > l ? 8 : 0) | (b > l ? 4 : 0) | (c > l ? 2 : 0) | (d > l ? 1 : 0);
          if (id === 0 || id === 15) continue;
          const x0 = i * STEP;
          const y0 = j * STEP;
          const edge = (e) =>
            e === 0 ? [x0 + (STEP * (l - a)) / (b - a), y0]
            : e === 1 ? [x0 + STEP, y0 + (STEP * (l - b)) / (c - b)]
            : e === 2 ? [x0 + (STEP * (l - d)) / (c - d), y0 + STEP]
            : [x0, y0 + (STEP * (l - a)) / (d - a)];
          const seg = SEGMENTS[id];
          for (let q = 0; q < seg.length; q += 2) {
            const u = edge(seg[q]);
            const w = edge(seg[q + 1]);
            path.moveTo(u[0], u[1]);
            path.lineTo(w[0], w[1]);
          }
        }
      }
      ctx.strokeStyle = ink;
      ctx.globalAlpha = 0.18 + (0.62 * k) / LEVELS;
      ctx.lineWidth = k % 3 === 0 ? 1.6 : 0.9;
      ctx.stroke(path);
    }
    ctx.globalAlpha = 1;
  };
  map.on('zoomstart', () => canvas.classList.add('moving'));
  map.on('moveend zoomend resize', () => {
    canvas.classList.remove('moving');
    drawTerrain();
  });
  terrainBtn.addEventListener('click', () => {
    terrain = !terrain;
    terrainBtn.setAttribute('aria-pressed', String(terrain));
    node.classList.toggle('devx-terrain-on', terrain);
    canvas.hidden = !terrain;
    if (terrain) drawTerrain();
  });
  canvas.hidden = true;

  // ---------------------------------------------------------------- Radius
  let district = '';
  function fitDistrict() {
    const options = padding();
    options.paddingTopLeft[1] = Math.max(options.paddingTopLeft[1], box.offsetTop + box.offsetHeight + 10);
    map.fitBounds(circle.getBounds(), { ...options, animate: false });
    fill();
  }
  let drawingFrom = null;
  let circle = null;
  const card = document.createElement('div');
  card.className = 'devx-radcard';
  card.hidden = true;
  card.setAttribute('aria-live', 'polite');
  node.append(card);
  L.DomEvent.disableClickPropagation(card);
  L.DomEvent.disableScrollPropagation(card);

  const miles = (m) => m / 1609.344;
  const fill = () => {
    if (!circle) return;
    const center = circle.getLatLng();
    const r = circle.getRadius();
    const inside = shown().filter((p) => !p.approximate && where.get(p).distanceTo(center) <= r);
    const total = inside.reduce((s, p) => s + (p.cost || 0), 0);
    const mix = new Map();
    for (const p of inside) mix.set(catKey(p), (mix.get(catKey(p)) ?? 0) + (p.cost || 0));
    const biggest = inside.reduce((m, p) => (!m || p.cost > m.cost ? p : m), null);
    const head = document.createElement('div');
    head.className = 'rc-head';
    const label = document.createElement('span');
    label.textContent = `Within ${miles(r) < 10 ? miles(r).toFixed(1) : Math.round(miles(r))} mi`;
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'rc-x';
    x.setAttribute('aria-label', 'Clear the radius');
    x.textContent = '✕';
    x.addEventListener('click', clearRadius);
    if (district) label.textContent = district + ' · ' + label.textContent;
    head.append(label, x);
    const big = document.createElement('b');
    big.className = 'rc-cost';
    big.textContent = money(total) || (inside.length ? 'Cost unavailable' : '$0');
    const sub = document.createElement('span');
    sub.className = 'rc-sub';
    sub.textContent = `${inside.length} ${inside.length === 1 ? 'project' : 'projects'} filed`;
    const bar = document.createElement('div');
    bar.className = 'rc-mix';
    for (const [key, sum] of [...mix].sort((a, b) => b[1] - a[1])) {
      const i = document.createElement('i');
      i.style.width = `${total ? (sum / total) * 100 : 0}%`;
      i.style.background = catOf.get(key)?.color ?? '#9b958d';
      i.title = `${catOf.get(key)?.label ?? 'Other'}: ${money(sum)}`;
      bar.append(i);
    }
    card.replaceChildren(head, big, sub, bar);
    if (district) {
      const radii = document.createElement('div');
      radii.className = 'devx-places';
      for (const distance of [0.5, 1, 3, 5]) {
        const choice = document.createElement('button');
        choice.type = 'button';
        choice.textContent = distance + ' mi';
        choice.setAttribute('aria-pressed', String(distance * 1609.344 === r));
        choice.addEventListener('click', () => {
          circle.setRadius(distance * 1609.344);
          fitDistrict();
          card.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
        });
        radii.append(choice);
      }
      const note = document.createElement('small');
      note.textContent = 'Estimated costs · Filtered map pins only, excluding approximate areas.';
      card.append(radii, note);
    }
    if (biggest) {
      const top = document.createElement('button');
      top.type = 'button';
      top.className = 'rc-top';
      top.innerHTML = '<span>Biggest inside</span>';
      const name = document.createElement('b');
      name.textContent = `${biggest.name} · ${money(biggest.cost)}`;
      top.append(name);
      top.addEventListener('click', () => onPick(biggest));
      card.append(top);
    }
    card.hidden = false;
    placeCard();
  };
  const placeCard = () => {
    if (!circle || card.hidden) return;
    const size = map.getSize();
    const c = map.latLngToContainerPoint(circle.getLatLng());
    const rPx = Math.abs(map.latLngToContainerPoint(circle.getBounds().getNorthEast()).x - c.x);
    const w = card.offsetWidth || 240;
    const h = card.offsetHeight || 160;
    let left = c.x + rPx + 14;
    if (left + w > size.x - 12) left = Math.max(12, c.x - rPx - 14 - w);
    const pad = padding();
    const minX = Math.max(12, pad.paddingTopLeft[0] - 24);
    const maxX = size.x - w - 12;
    left = Math.min(maxX, Math.max(minX, left));
    const floor = box.offsetTop + box.offsetHeight + 8;
    const topY = Math.max(8, Math.min(Math.max(floor, c.y - h / 2), size.y - h - 12));
    card.style.transform = `translate(${Math.round(left)}px, ${Math.round(topY)}px)`;
  };
  map.on('move zoom', placeCard);

  const pointAt = (event) => map.mouseEventToLatLng(event);
  const onDown = (event) => {
    if (!radius || event.button) return;
    if (event.target.closest?.('.leaflet-control, .devx-tools-box, .devx-radcard, .devx-tourcard')) return;
    event.preventDefault();
    event.stopPropagation();
    district = '';
    drawingFrom = pointAt(event);
    circle?.remove();
    circle = L.circle(drawingFrom, { radius: 1, color: 'currentColor', weight: 1.5, fillOpacity: 0.08, interactive: false, className: 'devx-radius' }).addTo(map);
    try {
      node.setPointerCapture(event.pointerId);
    } catch {
      // Carries on without capture.
    }
  };
  const onMove = (event) => {
    if (!drawingFrom || !circle) return;
    circle.setRadius(Math.max(80, drawingFrom.distanceTo(pointAt(event))));
    fill();
  };
  const onUp = () => {
    if (!drawingFrom) return;
    drawingFrom = null;
    // The click that ends a drag started on a pin must not open that pin.
    const swallow = (e) => e.stopPropagation();
    node.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => node.removeEventListener('click', swallow, { capture: true }), 0);
    if (circle && circle.getRadius() < 200) circle.setRadius(1609.344);
    fill();
    setRadius(false);
  };
  node.addEventListener('pointerdown', onDown, true);
  node.addEventListener('pointermove', onMove);
  node.addEventListener('pointerup', onUp);
  node.addEventListener('pointercancel', onUp);

  function setRadius(on) {
    radius = on;
    radiusBtn.setAttribute('aria-pressed', String(on));
    node.classList.toggle('devx-drawing', on);
    if (on) {
      map.dragging.disable();
      say('Drag on the map to draw a radius');
    } else {
      map.dragging.enable();
      say('');
    }
  }
  function clearRadius() {
    district = '';
    circle?.remove();
    circle = null;
    card.hidden = true;
  }
  radiusBtn.addEventListener('click', () => {
    if (tour) endTour();
    setRadius(!radius);
  });

  // ---------------------------------------------------------------- Tour
  const tourCard = document.createElement('div');
  tourCard.className = 'devx-tourcard';
  tourCard.hidden = true;
  tourCard.setAttribute('aria-live', 'polite');
  node.append(tourCard);
  L.DomEvent.disableClickPropagation(tourCard);
  let timer = 0;
  let paused = false;
  tourCard.addEventListener('pointerenter', () => (paused = true));
  tourCard.addEventListener('pointerleave', () => (paused = false));

  const go = (i) => {
    if (!tour) return;
    tour.i = (i + tour.stops.length) % tour.stops.length;
    const p = tour.stops[tour.i];
    onPick(p);
    const head = document.createElement('div');
    head.className = 'tc-head';
    const label = document.createElement('span');
    label.textContent = `Tour · ${tour.i + 1} of ${tour.stops.length} biggest shown`;
    const nav = document.createElement('span');
    nav.className = 'tc-nav';
    for (const [text, aria, fn] of [
      ['‹', 'Previous stop', () => go(tour.i - 1)],
      ['›', 'Next stop', () => go(tour.i + 1)],
      ['✕', 'End the tour', endTour]
    ]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.setAttribute('aria-label', aria);
      b.addEventListener('click', fn);
      nav.append(b);
    }
    head.append(label, nav);
    const name = document.createElement('b');
    name.className = 'tc-name';
    name.textContent = p.name;
    const meta = document.createElement('span');
    meta.className = 'tc-meta';
    const dot = document.createElement('i');
    dot.style.background = catOf.get(catKey(p))?.color ?? '#9b958d';
    meta.append(dot, `${catOf.get(catKey(p))?.label ?? 'Other'} · ${p.place || p.city} · ${p.status}`);
    const cost = document.createElement('b');
    cost.className = 'tc-cost';
    cost.textContent = money(p.cost);
    const segs = document.createElement('div');
    segs.className = 'tc-segs';
    tour.stops.forEach((_, k) => {
      const s = document.createElement('i');
      if (k < tour.i) s.className = 'done';
      if (k === tour.i) {
        s.className = 'now';
        s.style.setProperty('--ms', `${TOUR_MS}ms`);
      }
      segs.append(s);
    });
    const body = document.createElement('div');
    body.className = 'tc-body';
    const words = document.createElement('div');
    words.append(name, meta);
    body.append(words, cost);
    tourCard.replaceChildren(head, body, segs);
    tourCard.hidden = false;
    if (!still()) tourCard.animate([{ opacity: 0.4, transform: 'translate(-50%, 6px)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 320, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' });
    clearInterval(timer);
    if (!still()) {
      let left = TOUR_MS;
      timer = setInterval(() => {
        if (paused || document.hidden) return;
        left -= 250;
        if (left <= 0) go(tour.i + 1);
      }, 250);
    }
  };
  function endTour() {
    clearInterval(timer);
    tour = null;
    tourCard.hidden = true;
    tourBtn.setAttribute('aria-pressed', 'false');
  }
  tourBtn.addEventListener('click', () => {
    if (tour) return endTour();
    const stops = shown()
      .filter((p) => !p.approximate)
      .sort((a, b) => b.cost - a.cost)
      .slice(0, TOUR_STOPS);
    if (!stops.length) return;
    if (radius) setRadius(false);
    tour = { stops, i: 0 };
    tourBtn.setAttribute('aria-pressed', 'true');
    go(0);
  });
  node.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      clearRadius();
      if (tour) endTour();
      if (radius) setRadius(false);
    }
  });
  map.on('unload', () => clearInterval(timer));

  return {
    /** The toolbar, for the map's other controls (the 2D/3D switch). */
    bar,
    shortcuts,
    say,
    /** Ends a tour and a radius (the 3D view took over). */
    stop() {
      clearRadius();
      if (tour) endTour();
      if (radius) setRadius(false);
    },
    /** The shown projects changed (filters): redraw the terrain and the radius totals; a tour ends. */
    refresh() {
      drawTerrain();
      fill();
      if (tour && tour.stops.some((p) => !shown().includes(p))) endTour();
    }
  };
}
