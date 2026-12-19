// hero-slab.js — the landing hero's Texas slab. Beside the headline, the state
// draws itself in, rises into a thin slab, and a column climbs at each metro,
// as tall as the construction cost filed there in the last 24 months and
// split by category, in a wave from west to east; the biggest get a tag, and
// the total counts up beneath. Then it turns slowly. Point at a column for its
// figure; drag to turn it.
//
// Public totals only: filed.json (built from the members-only market files by
// .github/scripts/filed-stats.mjs, no project names or places). A build
// without it (local previews) falls back to the open-roles counts in
// stats.json (live.js cityTotals). With neither it still draws the slab.
//
// It draws only while the hero is on screen and the tab is visible. With
// reduced motion it shows the finished slab, still, and does not turn.
import { cityTotals, OUTLINE, project, TEXAS_PLACES } from './live.js';
import { slabColumns, SLAB_SIDE } from './slab.js';

/** Dollars, short: $1.2B, $85M, $900K. */
const usd = (v) =>
  v >= 1e9
    ? `$${(v / 1e9).toFixed(v >= 1e10 ? 1 : 2).replace(/\.?0+$/, '')}B`
    : v >= 1e6
      ? `$${(v / 1e6).toFixed(v >= 1e8 ? 0 : 1).replace(/\.0$/, '')}M`
      : `$${Math.round(v / 1e3)}K`;
const RGB = (hex) => [1, 3, 5].map((i) => parseInt(String(hex).slice(i, i + 2), 16) || 150);
const rgb = (c, k) => `rgb(${c.map((v) => Math.min(255, Math.round(v * k))).join(',')})`;

/** filed.json: per-metro filed cost by category, or null when this build has none. */
async function loadFiled() {
  try {
    const res = await fetch('filed.json', { cache: 'no-cache' });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.byCity?.length && data.cost > 0 ? data : null;
  } catch {
    return null;
  }
}

const still = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
/** stats.json is rebuilt every two hours; an open sign-in page checks again this often (as live.js does). */
const RECHECK_MS = 10 * 60 * 1000;
/** The build, in ms from the start: the outline, the slab, the columns' wave, the tags. */
const T_LINE = [150, 1250];
const T_SLAB = [950, 1750];
const T_COLS = [1500, 3300];
const T_TAGS = 3000;
const COL_DUR = 900;

const LAND = OUTLINE.map(project);
const xs = LAND.map((p) => p[0]);
const ys = LAND.map((p) => p[1]);
const CX = (Math.min(...xs) + Math.max(...xs)) / 2;
const CY = (Math.min(...ys) + Math.max(...ys)) / 2;
const SPAN = Math.max(...xs) - Math.min(...xs);
const PTS = LAND.map(([x, y]) => [x - CX, y - CY]);
const SEG = PTS.map((p, i) => {
  const q = PTS[(i + 1) % PTS.length];
  return Math.hypot(q[0] - p[0], q[1] - p[1]);
});
const PERIM = SEG.reduce((s, x) => s + x, 0);

const ease = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 4);
const easeBack = (t) => {
  t = Math.max(0, Math.min(1, t));
  return 1 + 2.35 * Math.pow(t - 1, 3) + 1.35 * Math.pow(t - 1, 2);
};
const spaced = (text) => text.toUpperCase().split('').join(String.fromCharCode(8202));

export function startHeroSlab() {
  const gate = document.getElementById('gate');
  if (!gate || !gate.classList.contains('hz-hero')) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'gate-slab';
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', 'Texas, drawn as a slab.');
  const cap = Object.assign(document.createElement('p'), { className: 'gate-slab-cap' });
  cap.hidden = true;
  // Under the slab: the total, counting up as the columns rise, what the columns mean, and the categories.
  const read = Object.assign(document.createElement('div'), { className: 'gate-slab-read' });
  read.hidden = true;
  const readK = Object.assign(document.createElement('span'), { className: 'gate-slab-k', textContent: 'Filed with the state · last 24 months' });
  const readV = Object.assign(document.createElement('span'), { className: 'gate-slab-v', textContent: '$0' });
  const readS = Object.assign(document.createElement('span'), { className: 'gate-slab-s' });
  const legend = Object.assign(document.createElement('div'), { className: 'gate-slab-cats' });
  const again = Object.assign(document.createElement('button'), { type: 'button', className: 'gate-slab-again', textContent: '↻ Build it again' });
  read.append(readK, readV, readS, legend, again);
  gate.prepend(canvas);
  gate.append(cap, read);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cam = { yaw: -0.34, pitch: 0.98, dist: 640 };
  let W = 0;
  let H = 0;
  let dpr = 1;
  let room = { x0: 0, x1: 0, cy: 0, w: 0 };
  let cols = [];
  let grown = new Map(); // each city's drawn height, eased toward its count
  let start = 0;
  let spin = 0;
  let lean = { x: 0, y: 0 };
  let leanGoal = { x: 0, y: 0 };
  let hover = null;
  let drag = null;
  let drawn = [];
  let raf = 0;
  let last = 0;
  let onScreen = true;
  let begun = false;
  /** filed.json while it is the source (columns stacked by category), else null (open roles). */
  let filed = null;
  let cats = [];
  let shownTotal = -1;

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    // The room the headline leaves: right of the copy on a wide screen, above it on a narrow one.
    const box = gate.getBoundingClientRect();
    const copy = gate.querySelector('.hero-copy')?.getBoundingClientRect();
    const narrow = W < 760;
    if (narrow || !copy) {
      // Below the filed total, which sits at the top on a phone.
      const top = !read.hidden ? Math.max(64, read.getBoundingClientRect().bottom - box.top + 8) : 64;
      const bottom = copy ? copy.top - box.top - 8 : H * 0.45;
      room = { x0: 12, x1: W - 12, cy: (top + bottom) / 2, w: Math.min(W - 24, (bottom - top) * 1.5), h: bottom - top };
    } else {
      // The headline's longest word can run past its box when the wide font loads, so measure the text itself.
      const h1 = gate.querySelector('h1');
      let right = copy.right;
      if (h1) { const rg = document.createRange(); rg.selectNodeContents(h1); right = Math.max(right, rg.getBoundingClientRect().right); }
      const x0 = Math.max(right - box.left + 32, W * 0.46);
      // Above the filed total (or the old stats row), so the columns never stand on the figures.
      const under = !read.hidden ? read.getBoundingClientRect() : gate.querySelector('.hero-stats')?.getBoundingClientRect();
      const bottom = under && under.height ? Math.min(H - 40, under.top - box.top - 12) : H - 40;
      room = { x0, x1: W - Math.max(24, W * 0.04), cy: (72 + bottom) / 2, w: W - Math.max(24, W * 0.04) - x0, h: bottom - 72 };
    }
    paint();
  };

  const focal = () => (Math.min(room.w * 0.9, room.h * 1.3) * cam.dist) / SPAN;
  const proj = (x, y, z) => {
    const yaw = cam.yaw + lean.x * 0.12 + spin;
    const pitch = cam.pitch - lean.y * 0.06;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const sp = Math.sin(pitch);
    const cp = Math.cos(pitch);
    const xr = x * cy - y * sy;
    const yr = x * sy + y * cy;
    const Yc = -yr * sp + z * cp;
    const Zc = -yr * cp - z * sp + cam.dist;
    if (Zc < 20) return null;
    const f = focal();
    return [(room.x0 + room.x1) / 2 + (f * xr) / Zc, room.cy - (f * Yc) / Zc, Zc];
  };

  const order = () => [...cols].sort((a, b) => a.x - b.x).map((c) => c.city);
  let wave = new Map();
  const steps = (t) => ({
    line: ease((t - T_LINE[0]) / (T_LINE[1] - T_LINE[0])),
    slab: ease((t - T_SLAB[0]) / (T_SLAB[1] - T_SLAB[0])),
    col: (c) => easeBack((t - T_COLS[0] - (wave.get(c.city) ?? 0) * (T_COLS[1] - T_COLS[0] - COL_DUR)) / COL_DUR),
    tags: ease((t - T_TAGS) / 700),
    cost: ease((t - T_COLS[0]) / (T_COLS[1] - T_COLS[0] + 300))
  });

  function paint(now = performance.now()) {
    if (!W || !H) return;
    const s = still() ? steps(1e9) : steps(now - start);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const T = PTS.map(([x, y]) => proj(x, y, 0));
    if (!T.every(Boolean)) return;
    const depth = 10 * s.slab;
    if (s.slab > 0) {
      // The walls facing the camera, then the top, a faint grid, the rim.
      const B = PTS.map(([x, y]) => proj(x, y, -depth));
      const walls = [];
      for (let i = 0; i < PTS.length; i++) {
        const j = (i + 1) % PTS.length;
        const cross = (T[j][0] - T[i][0]) * (B[i][1] - T[i][1]) - (T[j][1] - T[i][1]) * (B[i][0] - T[i][0]);
        if (cross < 0) walls.push([i, j, (T[i][2] + T[j][2]) / 2]);
      }
      walls.sort((a, b) => b[2] - a[2]);
      for (const [i, j] of walls) {
        ctx.beginPath();
        ctx.moveTo(T[i][0], T[i][1]);
        ctx.lineTo(T[j][0], T[j][1]);
        ctx.lineTo(B[j][0], B[j][1]);
        ctx.lineTo(B[i][0], B[i][1]);
        ctx.closePath();
        const gr = ctx.createLinearGradient(0, T[i][1], 0, B[i][1]);
        gr.addColorStop(0, 'rgb(40,43,52)');
        gr.addColorStop(1, 'rgb(16,17,21)');
        ctx.fillStyle = gr;
        ctx.fill();
        ctx.strokeStyle = 'rgb(24,26,32)';
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
      ctx.globalAlpha = s.slab;
      ctx.beginPath();
      T.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
      const top = ctx.createLinearGradient(0, room.cy - room.h / 2, 0, room.cy + room.h / 2);
      top.addColorStop(0, 'rgb(24,26,33)');
      top.addColorStop(1, 'rgb(12,13,17)');
      ctx.fillStyle = top;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(240,240,250,0.05)';
      ctx.lineWidth = 1;
      for (let g = -200; g <= 200; g += 20) {
        const a = proj(g, -200, 0);
        const b = proj(g, 200, 0);
        const c = proj(-200, g, 0);
        const d = proj(200, g, 0);
        if (a && b) {
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
        }
        if (c && d) {
          ctx.beginPath();
          ctx.moveTo(c[0], c[1]);
          ctx.lineTo(d[0], d[1]);
          ctx.stroke();
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    if (s.line > 0) {
      // The outline draws itself in, a bright point leading it.
      let left = PERIM * s.line;
      let head = T[0];
      ctx.beginPath();
      ctx.moveTo(T[0][0], T[0][1]);
      for (let i = 0; i < PTS.length && left > 0; i++) {
        const j = (i + 1) % PTS.length;
        const f = Math.min(1, left / SEG[i]);
        head = [T[i][0] + (T[j][0] - T[i][0]) * f, T[i][1] + (T[j][1] - T[i][1]) * f];
        ctx.lineTo(head[0], head[1]);
        left -= SEG[i];
      }
      ctx.strokeStyle = `rgba(240,240,250,${(0.85 - 0.5 * s.slab).toFixed(3)})`;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      if (s.line < 1) {
        const g = ctx.createRadialGradient(head[0], head[1], 0, head[0], head[1], 14);
        g.addColorStop(0, 'rgba(240,240,250,0.9)');
        g.addColorStop(1, 'rgba(240,240,250,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(head[0], head[1], 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Columns, farthest first.
    const yaw = cam.yaw + lean.x * 0.12 + spin;
    const light = [Math.cos(yaw + 0.9), Math.sin(yaw + 0.9)];
    const quad = (q) => {
      ctx.beginPath();
      ctx.moveTo(q[0][0], q[0][1]);
      for (let k = 1; k < q.length; k++) ctx.lineTo(q[k][0], q[k][1]);
      ctx.closePath();
    };
    drawn = [];
    const byDepth = cols.map((c) => ({ c, d: (proj(c.x, c.y, 0) ?? [0, 0, 1e9])[2] })).sort((a, b) => b.d - a.d);
    for (const { c } of byDepth) {
      const g = s.col(c);
      const dot = proj(c.x, c.y, 0);
      if (g <= 0) {
        if (s.slab > 0.6 && dot) {
          ctx.fillStyle = `rgba(240,240,250,${(0.5 * s.slab).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(dot[0], dot[1], 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }
      const h = (grown.get(c.city) ?? c.height) * g;
      const half = (SLAB_SIDE / 2) * Math.min(1, 0.4 + g);
      const corner = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [c.x + u * half, c.y + v * half]);
      const dim = hover && hover !== c.city;
      ctx.globalAlpha = dim ? 0.35 : 1;
      if (g < 1 && dot) {
        // A ring spreads on the slab as the column breaks through.
        const r = 6 + g * 26;
        ctx.strokeStyle = `rgba(240,240,250,${(0.5 * (1 - g)).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(dot[0], dot[1], r, r * Math.cos(cam.pitch) * 0.9 + 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (h > 1) {
        const off = Math.min(50, h * 0.28);
        const sh = corner.map(([x, y]) => proj(x - light[0] * off, y - light[1] * off, 0));
        const base = corner.map(([x, y]) => proj(x, y, 0));
        if (sh.every(Boolean) && base.every(Boolean)) {
          ctx.fillStyle = 'rgba(0,0,0,0.38)';
          ctx.beginPath();
          for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4;
            ctx.moveTo(base[i][0], base[i][1]);
            ctx.lineTo(base[j][0], base[j][1]);
            ctx.lineTo(sh[j][0], sh[j][1]);
            ctx.lineTo(sh[i][0], sh[i][1]);
            ctx.closePath();
          }
          ctx.fill();
        }
      }
      const on = hover === c.city;
      // A filed-cost column is stacked by category, bottom to top; an open-roles column is plain white.
      const bands = c.mix ? cats.map((k) => [k.rgb, c.mix[k.key] ?? 0]).filter(([, v]) => v > 0) : [[null, 1]];
      const share = bands.reduce((t, [, v]) => t + v, 0) || 1;
      let z = 0;
      let B2 = null;
      let T2 = null;
      bands.forEach(([col, v], bi) => {
        const z0 = z;
        z += (h * v) / share;
        const lo = corner.map(([x, y]) => proj(x, y, z0));
        const hi = corner.map(([x, y]) => proj(x, y, z));
        if (!lo.every(Boolean) || !hi.every(Boolean)) return;
        if (bi === 0) B2 = lo;
        T2 = hi;
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          const a = lo[i];
          const b = lo[j];
          const cross = (b[0] - a[0]) * (hi[i][1] - a[1]) - (b[1] - a[1]) * (hi[i][0] - a[0]);
          if (cross <= 0) continue;
          const nx = [0, 1, 0, -1][i];
          const ny = [-1, 0, 1, 0][i];
          quad([lo[i], lo[j], hi[j], hi[i]]);
          if (col) {
            const shade = (0.5 + 0.45 * Math.max(0, nx * light[0] + ny * light[1])) * (on ? 1.25 : 1);
            ctx.fillStyle = rgb(col, shade);
            ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,0.25)';
          } else {
            const shade = 0.42 + 0.5 * Math.max(0, nx * light[0] + ny * light[1]);
            const gr = ctx.createLinearGradient(0, lo[i][1], 0, hi[i][1]);
            const k = Math.round(240 * shade * (on ? 1.15 : 1));
            gr.addColorStop(0, `rgba(${Math.round(k * 0.55)},${Math.round(k * 0.56)},${Math.round(k * 0.62)},1)`);
            gr.addColorStop(1, `rgba(${Math.min(255, k)},${Math.min(255, k)},${Math.min(255, Math.round(k * 1.04))},1)`);
            ctx.fillStyle = gr;
            ctx.fill();
            ctx.strokeStyle = 'rgba(0,0,0,0.3)';
          }
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
        if (bi === bands.length - 1) {
          quad(hi);
          ctx.fillStyle = col ? rgb(col, on ? 1.45 : 1.3) : on ? '#ffffff' : '#f0f0fa';
          ctx.fill();
        }
      });
      if (!B2 || !T2) {
        ctx.globalAlpha = 1;
        continue;
      }
      ctx.globalAlpha = 1;
      const all = [...B2, ...T2];
      drawn.push({
        c,
        box: [Math.min(...all.map((q) => q[0])), Math.min(...all.map((q) => q[1])), Math.max(...all.map((q) => q[0])), Math.max(...all.map((q) => q[1]))],
        top: proj(c.x, c.y, h),
        dim
      });
    }
    if (s.tags > 0) {
      // Tags for the biggest cities (and the one pointed at), skipping any that would collide.
      const placed = [];
      const tagged = drawn
        .filter((d) => d.top && !d.dim)
        .sort((a, b) => (b.c.city === hover) - (a.c.city === hover) || b.c.n - a.c.n)
        .slice(0, W < 760 ? 3 : filed ? 5 : 4);
      ctx.globalAlpha = s.tags;
      for (const d of tagged) {
        const name = spaced(d.c.city);
        const v = d.c.mix ? usd(d.c.n) : `${d.c.n.toLocaleString('en-US')} open role${d.c.n === 1 ? '' : 's'}`;
        ctx.font = "700 10.5px Archivo, 'Arial Narrow', sans-serif";
        const wn = ctx.measureText(name).width;
        ctx.font = "500 12px 'Geist Mono', ui-monospace, monospace";
        const wv = ctx.measureText(v).width;
        const w = Math.max(wn, wv) + 18;
        const x = d.top[0] - w / 2;
        const y = d.top[1] - 50 - (1 - s.tags) * 8;
        if (x < room.x0 - 20 || x + w > W - 8 || y < 8 || placed.some((r) => !(x + w < r[0] || x > r[2] || y + 36 < r[1] || y > r[3]))) continue;
        placed.push([x - 4, y - 4, x + w + 4, y + 40]);
        ctx.strokeStyle = 'rgba(240,240,250,0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(d.top[0], y + 36);
        ctx.lineTo(d.top[0], d.top[1] - 3);
        ctx.stroke();
        ctx.fillStyle = 'rgba(10,11,13,0.92)';
        ctx.beginPath();
        ctx.roundRect(x, y, w, 36, 4);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(240,240,250,0.62)';
        ctx.font = "700 10.5px Archivo, 'Arial Narrow', sans-serif";
        ctx.fillText(name, x + 9, y + 14);
        ctx.fillStyle = '#f0f0fa';
        ctx.font = "500 12px 'Geist Mono', ui-monospace, monospace";
        ctx.fillText(v, x + 9, y + 29);
      }
      ctx.globalAlpha = 1;
    }
    if (filed) {
      // The total counts up with the columns; the categories show once they have all risen.
      const v = Math.round(filed.cost * s.cost);
      if (v !== shownTotal) {
        shownTotal = v;
        readV.textContent = usd(v);
      }
      legend.classList.toggle('on', s.tags > 0);
    }
  }

  const frame = (now) => {
    raf = 0;
    const dt = last ? Math.min(50, now - last) : 16;
    last = now;
    const t = now - start;
    if (t > T_COLS[1] && !drag && !hover) spin += dt * 0.000045;
    const k = Math.min(1, dt / 420);
    lean.x += (leanGoal.x - lean.x) * k;
    lean.y += (leanGoal.y - lean.y) * k;
    // A new count eases its column to its new height.
    for (const c of cols) {
      const was = grown.get(c.city) ?? c.height;
      grown.set(c.city, was + (c.height - was) * Math.min(1, dt / 500));
    }
    paint(now);
    loop();
  };
  const loop = () => {
    if (raf || still() || !onScreen || document.hidden || gate.hidden) return;
    raf = requestAnimationFrame(frame);
  };

  const hit = (x, y) => {
    let best = null;
    for (const d of drawn) if (x >= d.box[0] - 4 && x <= d.box[2] + 4 && y >= d.box[1] - 4 && y <= d.box[3] + 4) best = d;
    return best;
  };
  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, moved: false, id: e.pointerId };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 4) return;
      if (!drag.moved) {
        drag.moved = true;
        try {
          canvas.setPointerCapture(drag.id);
        } catch {
          // a pointer that already ended
        }
        canvas.classList.add('drag');
      }
      spin += dx * 0.006;
      drag.x = e.clientX;
      hover = null;
      if (still()) paint();
      return;
    }
    const [x, y] = at(e);
    if (e.pointerType === 'mouse' && !still()) leanGoal = { x: x / W - 0.5, y: y / H - 0.5 };
    const h = hit(x, y);
    const name = h ? h.c.city : null;
    canvas.classList.toggle('over', Boolean(h));
    if (name !== hover) {
      hover = name;
      if (still()) paint();
    }
  });
  const end = () => {
    drag = null;
    canvas.classList.remove('drag');
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => {
    leanGoal = { x: 0, y: 0 };
    if (!drag && hover) {
      hover = null;
      if (still()) paint();
    }
  });

  const describe = (totals) => {
    const ranked = [...totals].sort((a, b) => b[1] - a[1]);
    const n = ranked.reduce((s, [, v]) => s + v, 0);
    canvas.setAttribute(
      'aria-label',
      ranked.length
        ? `Texas as a slab, with a column at each city with open roles, as tall as its count: ${ranked.slice(0, 5).map(([c, v]) => `${c} ${v}`).join(', ')}.`
        : 'Texas, drawn as a slab.'
    );
    cap.textContent = ranked.length ? `Open roles by city: ${n.toLocaleString('en-US')} across ${ranked.length} ${ranked.length === 1 ? 'city' : 'cities'} on the map. Point at a column for its count.` : '';
    cap.hidden = !ranked.length;
  };

  const spot = (city) => {
    const at = TEXAS_PLACES[city];
    if (!at) return null;
    const [x, y] = project(at);
    return [x - CX, y - CY];
  };
  const describeFiled = (data) => {
    const placed = cols.length;
    const top = data.byCity.slice(0, 3).map((r) => `${r.city} ${usd(r.cost)}`).join(', ');
    canvas.setAttribute('aria-label', `Texas as a slab with a column at each of ${placed} metros, as tall as the construction cost filed there in the last 24 months, split by category: ${top}. ${usd(data.cost)} in all.`);
    readS.textContent = `${data.byCity.length} metros, ${data.n.toLocaleString('en-US')} filings. Height grows with the square root of filed cost; point at a column for its figure.`;
    legend.replaceChildren(
      ...cats
        .filter((k) => data.byCity.some((r) => (r.mix?.[k.key] ?? 0) > 0))
        .map((k) => {
          const item = document.createElement('span');
          const sw = document.createElement('i');
          sw.style.background = k.color;
          item.append(sw, k.label);
          return item;
        })
    );
    cap.hidden = true;
    read.hidden = false;
  };

  let shownKey = null;
  const check = async () => {
    if (gate.hidden || document.hidden) return;
    const data = await loadFiled();
    if (data) {
      const key = JSON.stringify([data.asOf, data.byCity.map((r) => [r.city, r.cost])]);
      if (key === shownKey) return;
      shownKey = key;
      filed = data;
      cats = (data.categories ?? []).map((k) => ({ ...k, rgb: RGB(k.color) }));
      const byCity = new Map(data.byCity.map((r) => [r.city, r]));
      cols = slabColumns(new Map(data.byCity.map((r) => [r.city, r.cost])), spot).map((c) => ({ ...c, mix: byCity.get(c.city)?.mix ?? null }));
      wave = new Map(order().map((city, i, all) => [city, all.length > 1 ? i / (all.length - 1) : 0]));
      describeFiled(data);
      if (!begun) begin();
      else {
        resize();
        loop();
      }
      return;
    }
    const totals = await cityTotals();
    if (!totals) {
      if (!begun) begin();
      return;
    }
    const key = JSON.stringify([...totals]);
    if (key === shownKey) return;
    shownKey = key;
    filed = null;
    read.hidden = true;
    cols = slabColumns(totals, spot);
    wave = new Map(order().map((city, i, all) => [city, all.length > 1 ? i / (all.length - 1) : 0]));
    describe(totals);
    if (!begun) begin();
    else {
      paint();
      loop();
    }
  };
  function begin() {
    begun = true;
    const go = () => {
      start = performance.now();
      last = 0;
      resize();
      loop();
    };
    // The first visit's TERRA card (landing-fx.js) covers the hero: build once it lifts, not behind it.
    const root = document.documentElement;
    const covered = () => root.classList.contains('fx-intro-on');
    start = Infinity;
    resize();
    setTimeout(() => {
      if (!covered()) return go();
      const mo = new MutationObserver(() => {
        if (covered()) return;
        mo.disconnect();
        go();
      });
      mo.observe(root, { attributes: true, attributeFilter: ['class'] });
    }, 60);
  }

  again.addEventListener('click', () => {
    if (still()) return;
    start = performance.now();
    spin = 0;
    shownTotal = -1;
    last = 0;
    loop();
  });

  new ResizeObserver(resize).observe(gate);
  // The headline widens when its web font arrives; measure the room again then.
  document.fonts?.ready.then(resize);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      if (onScreen) {
        last = 0;
        loop();
      }
    }).observe(gate);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      last = 0;
      loop();
    }
  });
  // With accounts on, the sign-in page shows only after account.js hears from Supabase.
  new MutationObserver(() => !gate.hidden && check()).observe(gate, { attributes: true, attributeFilter: ['hidden'] });
  check();
  setInterval(check, RECHECK_MS);
}
