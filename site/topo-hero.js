// topo-hero.js: the landing hero's contour map. A field of terrain drifts
// slowly behind the headline; lines ripple away from the cursor and brighten
// near it, a tap or click sends a ring out across the map, and a small
// readout gives the cursor's position as a latitude and longitude over Texas.
//
// Decoration only. The terrain is noise, not real elevation, and it carries
// no data. It draws only while the hero is on screen and the tab is visible;
// with reduced motion it draws one still frame and does not ripple.
//
// The landing hero now shows the Texas slab (hero-slab.js) instead, so app.js no longer
// starts this; makeNoise and SEGMENTS still draw page-topo.js and devmap-tools.js.

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Classic 2D gradient noise on a seeded permutation, so the map is the same
// shape for every visitor.
export function makeNoise(seed) {
  const perm = new Uint8Array(512);
  const base = Array.from({ length: 256 }, (_, i) => i);
  let s = seed;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [base[i], base[j]] = [base[j], base[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = base[i & 255];
  const G = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const g = (ix, iy, dx, dy) => {
    const v = G[perm[ix + perm[iy]] & 7];
    return v[0] * dx + v[1] * dy;
  };
  return (x, y) => {
    const X = Math.floor(x);
    const Y = Math.floor(y);
    const xf = x - X;
    const yf = y - Y;
    const xi = X & 255;
    const yi = Y & 255;
    const u = fade(xf);
    const v = fade(yf);
    const a = g(xi, yi, xf, yf) + u * (g(xi + 1, yi, xf - 1, yf) - g(xi, yi, xf, yf));
    const b = g(xi, yi + 1, xf, yf - 1) + u * (g(xi + 1, yi + 1, xf - 1, yf - 1) - g(xi, yi + 1, xf, yf - 1));
    return a + v * (b - a);
  };
}

// Marching squares: for each cell's corner pattern, which edges a contour
// line joins (0 top, 1 right, 2 bottom, 3 left), two edges per segment.
export const SEGMENTS = [[], [3, 2], [2, 1], [3, 1], [0, 1], [3, 0, 2, 1], [0, 2], [3, 0], [3, 0], [0, 2], [0, 1, 3, 2], [0, 1], [3, 1], [2, 1], [3, 2], []];
const GAP = 0.07;
const LEVELS = 11;
const INK = '240,240,250';

export function startTopoHero() {
  const gate = document.getElementById('gate');
  const canvas = document.getElementById('gate-field');
  if (!gate || !canvas) return;
  const ctx = canvas.getContext('2d');
  const noise = makeNoise(90210);
  let W = 0;
  let H = 0;
  let field = new Float32Array(0);
  let t = 0;
  let prev = 0;
  let frame = 0;
  let onScreen = true;
  let energy = 0;
  let lastMove = 0;
  let target = null;
  let mouse = null;
  let rings = [];

  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (reduced()) draw(performance.now());
  };

  const draw = (now) => {
    if (!W || !H) return;
    const still = reduced();
    const dt = Math.min(now - (prev || now), 50);
    prev = now;
    if (!still) t += dt * 0.000045;
    energy += ((now - lastMove < 1400 ? 1 : 0) - energy) * Math.min(1, dt / 400);
    if (target) {
      if (!mouse) mouse = { ...target };
      const k = Math.min(1, dt / 90);
      mouse.x += (target.x - mouse.x) * k;
      mouse.y += (target.y - mouse.y) * k;
    }
    rings = rings.filter((r) => now - r.at < 2600);
    const e = still ? 0 : energy;
    const mx = mouse?.x ?? -1e4;
    const my = mouse?.y ?? -1e4;
    const phase = now * 0.0035;

    const step = W < 700 ? 10 : 12;
    const cols = Math.ceil(W / step) + 1;
    const rows = Math.ceil(H / step) + 1;
    if (field.length !== cols * rows) field = new Float32Array(cols * rows);
    const sc = 1 / Math.max(300, W * 0.26);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = i * step;
        const y = j * step;
        const nx = x * sc;
        const ny = y * sc;
        let v = noise(nx + t * 6, ny + t * 2.5) * 0.68 + noise(nx * 2.1 - t * 4 + 17, ny * 2.1 + t * 3) * 0.3 + noise(nx * 4.3 + 5, ny * 4.3 - t * 5) * 0.1;
        if (e > 0.002) {
          const d = Math.hypot(x - mx, y - my);
          v += e * 0.2 * Math.sin(d * 0.045 - phase) * Math.exp(-d / 190);
        }
        for (const r of rings) {
          const age = now - r.at;
          const d = Math.hypot(x - r.x, y - r.y) - age * 0.42;
          v += 0.22 * (1 - age / 2600) * Math.exp(-(d * d) / 2400) * Math.sin(d * 0.09);
        }
        field[j * cols + i] = v;
      }
    }

    ctx.clearRect(0, 0, W, H);
    const paths = [];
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
          const x0 = i * step;
          const y0 = j * step;
          const at = (edge) =>
            edge === 0 ? [x0 + (step * (l - a)) / (b - a), y0]
            : edge === 1 ? [x0 + step, y0 + (step * (l - b)) / (c - b)]
            : edge === 2 ? [x0 + (step * (l - d)) / (c - d), y0 + step]
            : [x0, y0 + (step * (l - a)) / (d - a)];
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
      ctx.lineWidth = index ? 1.2 : 0.7;
      ctx.strokeStyle = `rgba(${INK},${index ? 0.2 : 0.09})`;
      ctx.stroke(p);
      paths.push([p, index]);
    }

    if (e > 0.01 && mouse) {
      const glow = ctx.createRadialGradient(mx, my, 0, mx, my, 240);
      glow.addColorStop(0, `rgba(${INK},0.85)`);
      glow.addColorStop(1, `rgba(${INK},0)`);
      ctx.globalAlpha = Math.min(1, energy);
      ctx.strokeStyle = glow;
      for (const [p, index] of paths) {
        ctx.lineWidth = index ? 1.6 : 1;
        ctx.stroke(p);
      }
      ctx.globalAlpha = 1;
    }

    if (e > 0.05 && mouse && W >= 760) {
      ctx.globalAlpha = Math.min(1, energy);
      ctx.strokeStyle = `rgba(${INK},0.9)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mx - 10, my);
      ctx.lineTo(mx + 10, my);
      ctx.moveTo(mx, my - 10);
      ctx.lineTo(mx, my + 10);
      ctx.stroke();
      // The page's width and height mapped onto Texas's latitude and
      // longitude span: a survey readout, not a real position on the map.
      const lat = 36.5 - (my / H) * 10.7;
      const lon = 106.6 - (mx / W) * 13.1;
      ctx.font = '500 12px "Geist Mono", ui-monospace, monospace';
      ctx.fillStyle = `rgba(${INK},0.8)`;
      ctx.fillText(`${lat.toFixed(2)}° N  ${lon.toFixed(2)}° W`, mx + 16, my - 14);
      ctx.globalAlpha = 1;
    }
  };

  const loop = (now) => {
    frame = 0;
    if (!onScreen || document.hidden || gate.hidden || reduced()) return;
    draw(now);
    frame = requestAnimationFrame(loop);
  };
  const run = () => {
    if (!frame && onScreen && !document.hidden && !gate.hidden && !reduced()) {
      prev = 0;
      frame = requestAnimationFrame(loop);
    } else if (reduced()) draw(performance.now());
  };

  const point = (event) => {
    const r = canvas.getBoundingClientRect();
    target = { x: event.clientX - r.left, y: event.clientY - r.top };
    lastMove = performance.now();
  };
  gate.addEventListener('pointermove', point);
  gate.addEventListener('pointerleave', () => (lastMove = 0));
  gate.addEventListener('pointerdown', (event) => {
    // Taps on the form and buttons do their own thing; the map answers the rest.
    if (event.target.closest('a, button, input, label, form')) return;
    point(event);
    rings.push({ x: target.x, y: target.y, at: performance.now() });
    if (rings.length > 5) rings.shift();
  });

  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver((entries) => {
    onScreen = entries.some((entry) => entry.isIntersecting);
    run();
  }).observe(gate);
  document.addEventListener('visibilitychange', run);
  new MutationObserver(run).observe(gate, { attributes: true, attributeFilter: ['hidden'] });
  resize();
  run();
}
