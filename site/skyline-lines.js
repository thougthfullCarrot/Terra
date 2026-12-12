// skyline-lines.js — the stage details drawn over the 3D map's blocks (devmap-skyline.js), as in the
// skyline mockup: dashed wireframes on filed projects, glass edges and floor lines on permitted ones,
// scaffolding on the top storeys and a turning crane on projects under construction.
//
// MapLibre's own line layers lie flat on the ground, so these are drawn by a small custom WebGL
// layer: thin lines in the map's 3D space, tested against the blocks' depth so a tower in front
// hides the lines behind it. Heights follow the blocks' zoom exaggeration (heightAt), so the
// lines stay on their blocks as the camera zooms.

/** The blocks' height multiplier at a zoom: the same stops devmap-skyline.js gives fill-extrusion-height. */
const STOPS = [
  [9, 7],
  [12, 4.6],
  [14, 2.6],
  [16, 1.35]
];
export function heightAt(zoom) {
  if (zoom <= STOPS[0][0]) return STOPS[0][1];
  for (let i = 1; i < STOPS.length; i++) {
    const [z1, k1] = STOPS[i];
    const [z0, k0] = STOPS[i - 1];
    if (zoom <= z1) return k0 + ((k1 - k0) * (zoom - z0)) / (z1 - z0);
  }
  return STOPS[STOPS.length - 1][1];
}

const rgb = (hex) => [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
const toward = (c, t) => c.map((v) => v + (0.94 - v) * t);
const CRANE = [0.91, 0.77, 0.38];

/** Blocks under construction at least this tall (meters of filed-cost height) carry a crane. */
export const CRANE_MIN_HEIGHT = 60;
/** The zoom from which cranes turn. */
const CRANE_TURN_ZOOM = 12.5;

/**
 * Builds the line vertices for blocks of one stage, or each in its own stage (`stage` null). `features` are the map's block features (a
 * footprint ring of [lng, lat], and h, built, color); `toMerc` turns [lng, lat] into mercator
 * [x, y]; `upm` is mercator units per meter. Each vertex is x, y (relative to `origin`), z (meters
 * in mercator units, before the zoom multiplier), then r, g, b, a. Returns { lines, cranes }:
 * cranes are drawn each frame, since their jibs turn.
 */
export function stageLines(features, stage, toMerc, upm, origin) {
  const out = [];
  const cranes = [];
  const push = (a, b, c) => out.push(a[0] - origin[0], a[1] - origin[1], a[2], c[0], c[1], c[2], c[3], b[0] - origin[0], b[1] - origin[1], b[2], c[0], c[1], c[2], c[3]);
  // A dashed segment: `n` dashes, each 60% drawn.
  const dashed = (a, b, n, c) => {
    for (let k = 0; k < n; k++) {
      const t0 = k / n;
      const t1 = (k + 0.6) / n;
      push(
        [a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0, a[2] + (b[2] - a[2]) * t0],
        [a[0] + (b[0] - a[0]) * t1, a[1] + (b[1] - a[1]) * t1, a[2] + (b[2] - a[2]) * t1],
        c
      );
    }
  };
  for (const f of features) {
    // One stage for all, or each block's own (null).
    const st = stage ?? f.properties.stage;
    // Just outside the block's faces, so the faces don't hide their own edges.
    const raw = f.geometry.coordinates[0].slice(0, 4).map(toMerc);
    const cx = (raw[0][0] + raw[2][0]) / 2;
    const cy = (raw[0][1] + raw[2][1]) / 2;
    const ring = raw.map(([x, y]) => [cx + (x - cx) * 1.04, cy + (y - cy) * 1.04]);
    const h = f.properties.h * upm;
    const built = f.properties.built ?? 1;
    const base = rgb(f.properties.color);
    const at = (p, z) => [p[0], p[1], z];
    if (st === 0) {
      // Filed: a dashed wireframe, nothing solid yet.
      const c = [...toward(base, 0.55), 1];
      for (let i = 0; i < 4; i++) {
        const p = ring[i];
        const q = ring[(i + 1) % 4];
        dashed(at(p, 0), at(p, h), 9, c);
        dashed(at(p, h), at(q, h), 4, c);
      }
    } else if (st === 1) {
      // Permitted: glass with light edges and faint floor lines.
      const edge = [...toward(base, 0.6), 0.95];
      const floor = [...toward(base, 0.55), 0.45];
      const floors = Math.max(3, Math.min(18, Math.round(f.properties.h / 14)));
      for (let i = 0; i < 4; i++) {
        const p = ring[i];
        const q = ring[(i + 1) % 4];
        push(at(p, 0), at(p, h), edge);
        push(at(p, h), at(q, h), edge);
        for (let k = 1; k < floors; k++) push(at(p, (h * k) / floors), at(q, (h * k) / floors), floor);
      }
    } else if (st === 2) {
      // Under construction: the glass shell's edges dashed above the built part, and scaffolding
      // (floor lines and poles) on its top storeys.
      const hb = h * built;
      const shell = [...toward(base, 0.55), 0.8];
      const scaffold = [0.94, 0.94, 0.98, 0.55];
      const from = Math.max(0, hb - h * 0.22);
      for (let i = 0; i < 4; i++) {
        const p = ring[i];
        const q = ring[(i + 1) % 4];
        dashed(at(p, hb), at(p, h), 5, shell);
        dashed(at(p, h), at(q, h), 4, shell);
        for (let k = 0; k <= 4; k++) {
          const z = from + ((hb - from) * k) / 4;
          push(at(p, z), at(q, z), scaffold);
        }
        for (let s = 1; s < 4; s++) {
          const x = p[0] + ((q[0] - p[0]) * s) / 4;
          const y = p[1] + ((q[1] - p[1]) * s) / 4;
          push([x, y, from], [x, y, hb], scaffold);
        }
      }
      if (f.properties.h >= CRANE_MIN_HEIGHT) {
        // The mast stands just off one corner, a little past the top of the finished tower.
        const [c0, c2] = [ring[0], ring[2]];
        const side = Math.hypot(c2[0] - c0[0], c2[1] - c0[1]) / Math.SQRT2;
        const mx = c0[0] - (c2[0] - c0[0]) * 0.08;
        const my = c0[1] - (c2[1] - c0[1]) * 0.08;
        cranes.push({ x: mx - origin[0], y: my - origin[1], top: h * 1.12, hook: hb, jib: side * 1.4, seed: (f.properties.i * 0.618) % 1 });
      }
    }
  }
  return { lines: new Float32Array(out), cranes };
}

/** The crane vertices at time `t` (ms): mast, a jib turning slowly, and a hook line. */
export function craneLines(cranes, t) {
  const out = [];
  const c = [...CRANE, 1];
  const push = (a, b, col = c) => out.push(a[0], a[1], a[2], ...col, b[0], b[1], b[2], ...col);
  for (const k of cranes) {
    const a = t / 7000 + k.seed * 6.283;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    push([k.x, k.y, 0], [k.x, k.y, k.top]);
    push([k.x - ca * k.jib * 0.3, k.y - sa * k.jib * 0.3, k.top], [k.x + ca * k.jib, k.y + sa * k.jib, k.top]);
    const hx = k.x + ca * k.jib * 0.75;
    const hy = k.y + sa * k.jib * 0.75;
    push([hx, hy, k.top], [hx, hy, k.hook + (k.top - k.hook) * 0.15], [...CRANE, 0.6]);
  }
  return new Float32Array(out);
}

const VERT = `
attribute vec3 a_pos;
attribute vec4 a_color;
uniform mat4 u_matrix;
uniform float u_k;
varying vec4 v_color;
void main() {
  gl_Position = u_matrix * vec4(a_pos.xy, a_pos.z * u_k, 1.0);
  v_color = a_color;
}`;
const FRAG = `
precision mediump float;
varying vec4 v_color;
void main() {
  gl_FragColor = vec4(v_color.rgb * v_color.a, v_color.a);
}`;

/**
 * The custom layer. `ml` is MapLibre, `heightScale()` the blocks' current extra factor (the rise
 * as the view opens), `reduced` for reduced motion (cranes stand still). Call set(features, stage)
 * with the shown blocks of one stage, or set(null) to clear.
 */
export function stageLinesLayer(ml, { id = 'stage-lines', heightScale = () => 1, reduced = false } = {}) {
  let gl = null;
  let program = null;
  let buf = null;
  let craneBuf = null;
  let count = 0;
  let cranes = [];
  let origin = [0, 0];
  let originSet = false;
  let mapRef = null;
  let dirty = null;
  const loc = {};

  // Each block's lines, built once per block feature (devmap-skyline.js keeps its features until the
  // zoom widens them), so a filter change only gathers them up.
  const cache = new WeakMap();
  const toMerc = ([lng, lat]) => {
    const m = ml.MercatorCoordinate.fromLngLat({ lng, lat });
    return [m.x, m.y];
  };
  const linesOf = (f, stage) => {
    const st = stage ?? f.properties.stage;
    let entry = cache.get(f);
    if (!entry || entry.st !== st) {
      const [lng, lat] = f.geometry.coordinates[0][0];
      const upmHere = ml.MercatorCoordinate.fromLngLat({ lng, lat }).meterInMercatorCoordinateUnits();
      entry = { st, ...stageLines([f], st, toMerc, upmHere, origin) };
      cache.set(f, entry);
    }
    return entry;
  };
  const upload = () => {
    if (!gl || !dirty) return;
    const { features, stage } = dirty;
    dirty = null;
    if (!features || !features.length) {
      count = 0;
      cranes = [];
      return;
    }
    // One origin for the session, near the first blocks shown, for float precision close in.
    if (!originSet) {
      const [lng, lat] = features[0].geometry.coordinates[0][0];
      const o = ml.MercatorCoordinate.fromLngLat({ lng, lat });
      origin = [o.x, o.y];
      originSet = true;
    }
    const parts = features.map((f) => linesOf(f, stage));
    let n = 0;
    for (const p of parts) n += p.lines.length;
    const v = new Float32Array(n);
    let at = 0;
    cranes = [];
    for (const p of parts) {
      v.set(p.lines, at);
      at += p.lines.length;
      for (const c of p.cranes) cranes.push(c);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
    count = n / 7;
  };

  const draw = (vbuf, n, matrix, k) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, vbuf);
    gl.enableVertexAttribArray(loc.pos);
    gl.vertexAttribPointer(loc.pos, 3, gl.FLOAT, false, 28, 0);
    gl.enableVertexAttribArray(loc.color);
    gl.vertexAttribPointer(loc.color, 4, gl.FLOAT, false, 28, 12);
    gl.uniformMatrix4fv(loc.matrix, false, matrix);
    gl.uniform1f(loc.k, k);
    gl.drawArrays(gl.LINES, 0, n);
  };

  return {
    id,
    type: 'custom',
    renderingMode: '3d',
    onAdd(map, context) {
      mapRef = map;
      gl = context;
      const sh = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        return s;
      };
      program = gl.createProgram();
      gl.attachShader(program, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(program, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(program);
      loc.pos = gl.getAttribLocation(program, 'a_pos');
      loc.color = gl.getAttribLocation(program, 'a_color');
      loc.matrix = gl.getUniformLocation(program, 'u_matrix');
      loc.k = gl.getUniformLocation(program, 'u_k');
      buf = gl.createBuffer();
      craneBuf = gl.createBuffer();
    },
    onRemove() {
      if (!gl) return;
      gl.deleteBuffer(buf);
      gl.deleteBuffer(craneBuf);
      gl.deleteProgram(program);
      gl = null;
    },
    render(context, options) {
      upload();
      if (!count && !cranes.length) return;
      const M = options.defaultProjectionData.mainMatrix;
      // The map's matrix, moved to this layer's origin (column-major).
      const m = new Float32Array(16);
      for (let i = 0; i < 16; i++) m[i] = M[i];
      for (let r = 0; r < 4; r++) m[12 + r] = M[r] * origin[0] + M[4 + r] * origin[1] + M[12 + r];
      const k = heightAt(mapRef.getZoom()) * heightScale();
      gl.useProgram(program);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (count) draw(buf, count, m, k);
      if (cranes.length) {
        // Cranes turn only close enough in to see them, so the zoomed-out map isn't redrawn every frame.
        const turning = !reduced && mapRef.getZoom() >= CRANE_TURN_ZOOM;
        const v = craneLines(cranes, turning ? performance.now() : 0);
        gl.bindBuffer(gl.ARRAY_BUFFER, craneBuf);
        gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW);
        // The mast stretches with the towers' zoom multiplier; the jib swings level at its top.
        draw(craneBuf, v.length / 7, m, k);
        if (turning) mapRef.triggerRepaint();
      }
    },
    /** The blocks to draw details for, all of one stage or each in its own (stage null); null clears. */
    set(features, stage) {
      dirty = { features, stage };
      mapRef?.triggerRepaint();
    }
  };
}
