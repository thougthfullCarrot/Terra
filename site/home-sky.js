// home-sky.js — Home's small 3D skyline: a metro's biggest filings as blocks
// on a slowly turning disc, as tall as the square root of their filed cost
// (home.js skylineBlocks places them). A plain 2D canvas, no map library, so
// Home stays light. Blocks rise from the core outward when the metro changes;
// with reduced motion they stand still and the disc does not turn.

const rgb = (hex) => {
  const n = parseInt(String(hex).slice(1), 16);
  return n >= 0 ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [155, 149, 141];
};
const rgba = (c, k, a) => `rgba(${c.map((v) => Math.min(255, Math.round(v * k))).join(',')},${a})`;
/** Out of the ground with a small overshoot, then settled. */
const rise = (t) => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const c = 1.35;
  return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
};

/**
 * Draws into `canvas` until stop() is called. set(blocks) swaps the metro;
 * tilt(x) leans the view toward the pointer (x from -0.5 to 0.5).
 */
export function homeSky(canvas, { reduced = false } = {}) {
  const ctx = canvas.getContext('2d');
  let blocks = [];
  let born = 0;
  let spin = 0;
  let lean = 0;
  let leanTo = 0;
  let last = performance.now();
  let raf = 0;
  let W = 0;
  let H = 0;
  let visible = true;

  const size = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  const sizer = new ResizeObserver(() => {
    size();
    if (reduced) draw(performance.now());
  });
  sizer.observe(canvas);
  // Off screen (another tab, scrolled away) it stops drawing.
  const seen = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !raf && !reduced) raf = requestAnimationFrame(frame);
  });
  seen.observe(canvas);

  const yaw = () => -0.5 + spin + lean * 0.25;
  const project = (x, y, z) => {
    const a = yaw();
    const cy = Math.cos(a);
    const sy = Math.sin(a);
    const pitch = 0.95;
    const xr = x * cy - y * sy;
    const yr = x * sy + y * cy;
    const Yc = -yr * Math.sin(pitch) + z * Math.cos(pitch);
    const Zc = -yr * Math.cos(pitch) - z * Math.sin(pitch) + 420;
    const f = Math.min(W / 250, H / 250) * 420;
    return [W / 2 + (f * xr) / Zc, H * 0.66 - (f * Yc) / Zc, Zc];
  };

  function draw(now) {
    if (!W || !H) return;
    ctx.clearRect(0, 0, W, H);
    // The ground: a faint street grid and two rings.
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(240,240,250,0.05)';
    ctx.beginPath();
    for (let g = -90; g <= 90; g += 15) {
      for (const [a, b] of [
        [project(g, -90, 0), project(g, 90, 0)],
        [project(-90, g, 0), project(90, g, 0)]
      ]) {
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
      }
    }
    ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,250,0.12)';
    for (const R of [32, 70]) {
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) {
        const t = (i / 60) * Math.PI * 2;
        const p = project(Math.cos(t) * R, Math.sin(t) * R * 0.9, 0);
        if (i) ctx.lineTo(p[0], p[1]);
        else ctx.moveTo(p[0], p[1]);
      }
      ctx.stroke();
    }
    const light = [Math.cos(yaw() + 0.9), Math.sin(yaw() + 0.9)];
    const order = blocks.map((b) => ({ b, z: project(b.x, b.y, 0)[2] })).sort((p, q) => q.z - p.z);
    const path = (pts) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
      ctx.closePath();
    };
    for (const { b } of order) {
      const g = reduced ? 1 : rise((now - born - Math.hypot(b.x, b.y) * 9 - b.delay) / 800);
      if (g <= 0) continue;
      const h = b.h * g;
      const s = b.s / 2;
      const col = rgb(b.color);
      // A pool of the block's color on the ground.
      const m = project(b.x, b.y, 0);
      const r = 10 + b.s * 2.4;
      const pool = ctx.createRadialGradient(m[0], m[1], 0, m[0], m[1], r);
      pool.addColorStop(0, rgba(col, 1, 0.22));
      pool.addColorStop(1, rgba(col, 1, 0));
      ctx.fillStyle = pool;
      ctx.beginPath();
      ctx.ellipse(m[0], m[1], r, r * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ].map(([u, v]) => [b.x + u * s, b.y + v * s]);
      const base = corners.map(([x, y]) => project(x, y, 0));
      const top = corners.map(([x, y]) => project(x, y, h));
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        // Only the faces turned toward the camera.
        if ((base[j][0] - base[i][0]) * (top[i][1] - base[i][1]) - (base[j][1] - base[i][1]) * (top[i][0] - base[i][0]) <= 0) continue;
        const nx = [0, 1, 0, -1][i];
        const ny = [-1, 0, 1, 0][i];
        const shade = 0.48 + 0.5 * Math.max(0, nx * light[0] + ny * light[1]);
        path([base[i], base[j], top[j], top[i]]);
        const face = ctx.createLinearGradient(0, top[i][1], 0, base[i][1]);
        face.addColorStop(0, rgba(col, shade * 1.12, 1));
        face.addColorStop(1, rgba(col, shade * 0.62, 1));
        ctx.fillStyle = face;
        ctx.fill();
      }
      path(top);
      ctx.fillStyle = rgba(col, 1.25, 1);
      ctx.fill();
    }
  }

  function frame(now) {
    raf = 0;
    const dt = Math.min(50, now - last);
    last = now;
    spin += dt * 0.00009;
    lean += (leanTo - lean) * Math.min(1, dt / 400);
    draw(now);
    if (visible && canvas.isConnected) raf = requestAnimationFrame(frame);
  }

  size();
  return {
    set(next) {
      blocks = next.map((b, i) => ({ ...b, delay: ((i * 37) % 200) }));
      born = performance.now();
      if (reduced) draw(born);
      else if (!raf) raf = requestAnimationFrame(frame);
    },
    tilt(x) {
      if (!reduced) leanTo = x;
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
      sizer.disconnect();
      seen.disconnect();
    }
  };
}
