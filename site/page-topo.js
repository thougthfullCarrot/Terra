// page-topo.js: the faint contour map behind the signed-in pages (Jobs,
// Markets and its city pages, News, Events, Tracker). The same drifting
// terrain as the landing hero, much quieter: lines lean softly away from a
// mouse pointer and a click on empty page sends a ring out across it.
//
// Decoration only. The terrain is noise, not real elevation, and carries no
// data. It sits behind everything and never takes a click. It stops while the
// tab is hidden, on the landing (which draws its own) and over the full-screen
// Development map, and with reduced motion it draws one still frame and
// follows nothing.
import { makeNoise, SEGMENTS } from './topo-hero.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const GAP = 0.075;
const LEVELS = 10;
const STEP = 18;
const RING_MS = 2600;

export function startPageTopo() {
  const main = document.getElementById('main');
  const gate = document.getElementById('gate');
  if (!main || !document.createElement('canvas').getContext) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'page-topo';
  canvas.setAttribute('aria-hidden', 'true');
  main.prepend(canvas);
  const ctx = canvas.getContext('2d');
  const noise = makeNoise(9311);
  let W = 0;
  let H = 0;
  let field = new Float32Array(0);
  let t = 0;
  let prev = 0;
  let acc = 0;
  let frame = 0;
  let drawn = false;
  let pointer = null;
  let eased = null;
  let rings = [];
  let ink = '';
  let inkAt = 0;

  /** Off on the landing and over the full-screen map: the first has its own field, the second needs every frame. */
  const off = () => document.hidden || (gate && !gate.hidden) || document.body.dataset.workspace === 'map';

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth;
    H = innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawn = false;
    run();
  };

  const draw = (now, dt) => {
    rings = rings.filter((r) => now - r.at < RING_MS);
    if (pointer) {
      if (!eased) eased = { ...pointer, a: 0 };
      eased.x += (pointer.x - eased.x) * 0.1;
      eased.y += (pointer.y - eased.y) * 0.1;
      eased.a += (1 - eased.a) * 0.06;
    } else if (eased) {
      eased.a *= 0.94;
      if (eased.a < 0.01) eased = null;
    }
    const live = rings.length > 0 || eased != null;
    // Busy: about 30 frames a second. Drifting on its own: about 8.
    acc += dt;
    if (drawn && acc < (live ? 33 : 120)) return;
    acc = 0;
    drawn = true;
    if (!reduced()) t += dt * 0.00005 * (live ? 1 : 2.4);
    if (now - inkAt > 1000) {
      ink = getComputedStyle(document.body).color;
      inkAt = now;
    }

    const cols = Math.ceil(W / STEP) + 1;
    const rows = Math.ceil(H / STEP) + 1;
    if (field.length !== cols * rows) field = new Float32Array(cols * rows);
    const sc = 1 / Math.max(300, W * 0.22);
    const m = eased;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = i * STEP;
        const y = j * STEP;
        const nx = x * sc;
        const ny = y * sc;
        let v = noise(nx + t * 6, ny + t * 2.5) * 0.7 + noise(nx * 2.1 - t * 4 + 17, ny * 2.1 + t * 3) * 0.3;
        if (m) {
          const dx = x - m.x;
          const dy = y - m.y;
          v += 0.2 * m.a * Math.exp(-(dx * dx + dy * dy) / 16000);
        }
        for (const r of rings) {
          const age = now - r.at;
          const d = Math.hypot(x - r.x, y - r.y) - age * 0.42;
          v += r.k * 0.26 * (1 - age / RING_MS) * Math.exp(-(d * d) / 2400) * Math.sin(d * 0.09);
        }
        field[j * cols + i] = v;
      }
    }

    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = ink;
    for (let k = -LEVELS; k <= LEVELS; k++) {
      const l = k * GAP;
      const p = new Path2D();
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
          const at = (edge) =>
            edge === 0 ? [x0 + (STEP * (l - a)) / (b - a), y0]
            : edge === 1 ? [x0 + STEP, y0 + (STEP * (l - b)) / (c - b)]
            : edge === 2 ? [x0 + (STEP * (l - d)) / (c - d), y0 + STEP]
            : [x0, y0 + (STEP * (l - a)) / (d - a)];
          const seg = SEGMENTS[id];
          for (let q = 0; q < seg.length; q += 2) {
            const u = at(seg[q]);
            const w = at(seg[q + 1]);
            p.moveTo(u[0], u[1]);
            p.lineTo(w[0], w[1]);
          }
        }
      }
      const index = k % 4 === 0;
      ctx.lineWidth = index ? 1 : 0.6;
      ctx.globalAlpha = index ? 0.11 : 0.05;
      ctx.stroke(p);
    }
    ctx.globalAlpha = 1;
  };

  const loop = (now) => {
    frame = 0;
    if (off() || reduced()) return;
    draw(now, Math.min(now - (prev || now), 50));
    prev = now;
    frame = requestAnimationFrame(loop);
  };

  function run() {
    canvas.hidden = Boolean(gate && !gate.hidden) || document.body.dataset.workspace === 'map';
    if (off()) return;
    if (reduced()) {
      // One still frame, redrawn only when the window changes size.
      if (!drawn) draw(performance.now(), 1000);
      return;
    }
    if (!frame) {
      prev = 0;
      frame = requestAnimationFrame(loop);
    }
  }

  /** A ring from a point on screen: clicks on empty page, and the views' own moments (a save, a filter). */
  function pulse(x, y, k = 1) {
    if (reduced() || off()) return;
    rings.push({ x, y, at: performance.now(), k });
    if (rings.length > 5) rings.shift();
    run();
  }

  addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'mouse' || reduced()) return;
    pointer = { x: event.clientX, y: event.clientY };
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => (pointer = null));
  addEventListener('blur', () => (pointer = null));
  main.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    // Controls do their own thing; empty page answers with a ring.
    if (event.target instanceof Element && event.target.closest('a, button, input, select, textarea, label, dialog, .card, [role=tab], canvas:not(.page-topo), svg')) return;
    pulse(event.clientX, event.clientY, 0.7);
  });
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', run);
  addEventListener('hashchange', () => setTimeout(run, 0));
  if (gate) new MutationObserver(run).observe(gate, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(run).observe(document.body, { attributes: true, attributeFilter: ['data-workspace'] });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', () => {
    drawn = false;
    pointer = null;
    eased = null;
    rings = [];
    run();
  });
  window.terraPulse = pulse;
  resize();
}

/** For the views: send a ring out from a point on screen, if the map is running. */
export function pagePulse(x, y, k) {
  window.terraPulse?.(x, y, k);
}
