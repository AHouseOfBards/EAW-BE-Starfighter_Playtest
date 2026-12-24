// A smooth skin round a craft's hull, for the fields of the Hero abilities (sfherolight.js) to be drawn on: one closed
// surface that lies a little way off the hull everywhere and follows its shape. The model itself will not do, as its
// panels are loose sheets with hard corners. How far each point of a small grid is from the hull is worked out, smoothed,
// and the surface found where that is `OFF`.
import * as THREE from 'three';

const CELLS = 46, // along its longest side
  OFF = 0.085, // how far off the hull it lies, and how far beyond that the grid reaches, in half lengths
  REACH = 0.2;

// `tris(add)` calls add(ax, ay, az, bx, by, bz, cx, cy, cz) for each triangle. Null for none.
export function wrap(tris) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity],
    all = [];
  tris((...t) => {
    for (let i = 0; i < 9; i++) {
      if (!Number.isFinite(t[i])) return;
      lo[i % 3] = Math.min(lo[i % 3], t[i]);
      hi[i % 3] = Math.max(hi[i % 3], t[i]);
    }
    all.push(t);
  });
  const half = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2;
  if (!all.length || !(half > 0)) return null;
  const s = (2 * half * (1 + REACH)) / CELLS,
    n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k] + 2 * half * REACH) / s) + 2),
    o = [0, 1, 2].map(k => (lo[k] + hi[k]) / 2 - ((n[k] - 1) * s) / 2),
    [X, Y, Z] = n,
    at = (x, y, z) => x + X * (y + Y * z),
    most = (half * REACH) / s;
  // the cells the hull goes through, each with the place in it that was met first
  const met = new Map();
  for (const t of all) {
    const e = Math.max(Math.hypot(t[3] - t[0], t[4] - t[1], t[5] - t[2]), Math.hypot(t[6] - t[0], t[7] - t[1], t[8] - t[2]), Math.hypot(t[6] - t[3], t[7] - t[4], t[8] - t[5])),
      m = Math.min(60, Math.max(1, Math.ceil(e / (s * 0.8))));
    for (let i = 0; i <= m; i++)
      for (let j = 0; j <= m - i; j++) {
        const a = i / m,
          b = j / m,
          c = 1 - a - b,
          p = [0, 1, 2].map(k => (t[k] * c + t[k + 3] * a + t[k + 6] * b - o[k]) / s),
          id = at(Math.round(p[0]), Math.round(p[1]), Math.round(p[2]));
        if (!met.has(id)) met.set(id, p);
      }
  }
  let D = new Float32Array(X * Y * Z).fill(most);
  const w = Math.ceil(most);
  for (const p of met.values()) {
    const [cx, cy, cz] = p.map(Math.round);
    for (let z = Math.max(0, cz - w); z <= Math.min(Z - 1, cz + w); z++)
      for (let y = Math.max(0, cy - w); y <= Math.min(Y - 1, cy + w); y++)
        for (let x = Math.max(0, cx - w); x <= Math.min(X - 1, cx + w); x++) {
          const d = Math.hypot(x - p[0], y - p[1], z - p[2]),
            i = at(x, y, z);
          if (d < D[i]) D[i] = d;
        }
  }
  for (let pass = 0; pass < 2; pass++)
    for (const step of [1, X, X * Y]) {
      const E = D.slice();
      for (let i = step; i < D.length - step; i++) E[i] = (D[i - step] + 2 * D[i] + D[i + step]) / 4;
      D = E;
    }
  // the surface: one point in each cell it crosses, at the middle of its crossings, and a face across each edge it cuts
  const off = (half * OFF) / s,
    own = new Int32Array(D.length).fill(-1),
    P = [],
    N = [],
    I = [];
  for (let z = 0; z < Z - 1; z++)
    for (let y = 0; y < Y - 1; y++)
      for (let x = 0; x < X - 1; x++) {
        let c = 0,
          px = 0,
          py = 0,
          pz = 0;
        const v = (i, j, k) => D[at(x + i, y + j, z + k)] - off,
          cut = (a, b, x0, y0, z0, dx, dy, dz) => {
            if (a < 0 === b < 0) return;
            const q = a / (a - b);
            c++;
            px += x0 + dx * q;
            py += y0 + dy * q;
            pz += z0 + dz * q;
          };
        for (const [j, k] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
          cut(v(0, j, k), v(1, j, k), 0, j, k, 1, 0, 0);
          cut(v(j, 0, k), v(j, 1, k), j, 0, k, 0, 1, 0);
          cut(v(j, k, 0), v(j, k, 1), j, k, 0, 0, 0, 1);
        }
        if (!c) continue;
        own[at(x, y, z)] = P.length / 3;
        P.push(o[0] + (x + px / c) * s, o[1] + (y + py / c) * s, o[2] + (z + pz / c) * s);
        // (its way out: where the distance grows)
        const g = [0, 0, 0];
        for (const [j, k] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
          g[0] += v(1, j, k) - v(0, j, k);
          g[1] += v(j, 1, k) - v(j, 0, k);
          g[2] += v(j, k, 1) - v(j, k, 0);
        }
        const l = Math.hypot(...g) || 1;
        N.push(g[0] / l, g[1] / l, g[2] / l);
      }
  const face = (a, b, c, d) => {
    if (a >= 0 && b >= 0 && c >= 0 && d >= 0) I.push(a, b, c, a, c, d);
  };
  for (let z = 1; z < Z - 1; z++)
    for (let y = 1; y < Y - 1; y++)
      for (let x = 1; x < X - 1; x++) {
        const a = D[at(x, y, z)] < off;
        if (a !== D[at(x + 1, y, z)] < off) face(own[at(x, y - 1, z - 1)], own[at(x, y, z - 1)], own[at(x, y, z)], own[at(x, y - 1, z)]);
        if (a !== D[at(x, y + 1, z)] < off) face(own[at(x - 1, y, z - 1)], own[at(x, y, z - 1)], own[at(x, y, z)], own[at(x - 1, y, z)]);
        if (a !== D[at(x, y, z + 1)] < off) face(own[at(x - 1, y - 1, z)], own[at(x, y - 1, z)], own[at(x, y, z)], own[at(x - 1, y, z)]);
      }
  if (!I.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3));
  geo.setIndex(P.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(I), 1) : new THREE.BufferAttribute(new Uint16Array(I), 1));
  return geo;
}
