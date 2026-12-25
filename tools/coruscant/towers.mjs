// Coruscant's towers. All of them are skins drawn over curves: a piece's cross-section, carried along a line that may bend,
// lean and taper, with its picture running up it. Units; z up; a tower stands about (0, 0), its foot at z 0 on the low city.
import { FLOOR, LONG, PAD, ROWS, S, rand } from './metal.mjs';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len = v => Math.hypot(v[0], v[1], v[2]),
  unit = v => {
    const l = len(v) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
const TAU = 2 * Math.PI;

export class Skin {
  // `fine`: how closely curves are cut: 1 near by, less from far off.
  constructor(fine = 1) {
    this.fine = fine;
    this.far = fine > 0.8 ? 0 : fine > 0.4 ? 1 : 2;
    this.parts = { city: { v: [], idx: [] }, sign: { v: [], idx: [] }, sky: { v: [], idx: [] } };
  }
  get tris() {
    return Object.values(this.parts).reduce((s, p) => s + p.idx.length, 0) / 3;
  }
  // A round thing's sides, by its radius: no corner of it shows from a craft that passes.
  sides(r, turn = 1) {
    return Math.max(this.far > 1 ? 4 : 6, Math.ceil(turn * (this.far > 1 ? 8 : this.far ? 14 : Math.min(48, 14 + 3.2 * Math.sqrt(r) * 1.6))));
  }
  // `P[i][j]`: the skin's points, i up along it and j across it, left to right as seen from outside. `bands[j]`: the row
  // between j and j + 1: { row, f0, f1 (across it, 0 to 1), u (where along it starts), soft (no edge to the band before) }.
  // `up[i]`: how far along the picture i is; else measured. `hard`: the i where it has an edge.
  skin(P, bands, { up = null, hard = null, wrap = false, part = 'city', cut = null } = {}) {
    const n = P.length,
      m = bands.length,
      face = [];
    for (let i = 0; i + 1 < n; i++) {
      face.push([]);
      for (let j = 0; j < m; j++) {
        const a = P[i][j],
          b = P[i][j + 1],
          c = P[i + 1][j + 1],
          d = P[i + 1][j];
        face[i].push(cross(sub(c, a), sub(d, b)));
      }
    }
    const { v, idx } = this.parts[part];
    let along = up;
    if (!along) {
      along = [0];
      for (let i = 1; i < n; i++) {
        let l = 0;
        for (let j = 0; j <= m; j += Math.max(1, m >> 2)) l = Math.max(l, len(sub(P[i][j], P[i - 1][j])));
        along.push(along[i - 1] + l);
      }
    }
    for (let j = 0; j < m; j++) {
      const { row, f0 = 0, f1 = 1, u = 0 } = bands[j],
        r = ROWS[row],
        yy = f => (r.y + PAD + f * (r.high - 2 * PAD)) / S,
        softL = bands[j].soft && (j || wrap),
        softR = j + 1 < m ? bands[j + 1].soft : wrap && bands[0].soft;
      const nor = (i, k, side) => {
        // (side: 0 the face over i, 1 under it; both, where the skin runs smoothly there)
        const s = [0, 0, 0],
          is = hard?.has(i) ? [side ? i - 1 : i] : [i - 1, i],
          js = [j];
        if (k === 0 && softL) js.push(j ? j - 1 : m - 1);
        if (k === 1 && softR) js.push(j + 1 < m ? j + 1 : 0);
        for (const a of is) if (a >= 0 && a < n - 1) for (const b of js) {
          const f = face[a][b];
          s[0] += f[0];
          s[1] += f[1];
          s[2] += f[2];
        }
        return unit(s);
      };
      const put = (i, k, side) => {
        const p = P[i][j + k],
          q = nor(i, k, side),
          e = i + 1 < n && !(side && i) ? i : i - 1;
        let t = unit(sub(P[e + 1][j + k], P[e][j + k]));
        const g = unit(cross(q, t)); // (to the left as seen from outside)
        t = cross(g, q);
        const f = bands[j].at ? bands[j].at(i, k) : k ? f1 : f0;
        v.push([p, q, [(u + along[i]) / LONG, yy(f)], unit(t), [-g[0], -g[1], -g[2]]]);
        return v.length - 1;
      };
      let prev = null;
      for (let i = 0; i + 1 < n; i++) {
        const a = prev && !hard?.has(i) ? prev : [put(i, 0, 0), put(i, 1, 0)],
          b = [put(i + 1, 0, 1), put(i + 1, 1, 1)];
        prev = b;
        if (cut?.(i, j)) continue;
        const [p, q, c, d] = [P[i][j], P[i][j + 1], P[i + 1][j + 1], P[i + 1][j]];
        if (len(cross(sub(q, p), sub(c, p))) > 1e-5) idx.push(a[0], a[1], b[1]);
        if (len(cross(sub(c, p), sub(d, p))) > 1e-5) idx.push(a[0], b[1], b[0]);
      }
    }
  }
  // A cross-section carried up `way`. `prof`: [x, y] points, anticlockwise from above for a closed one (seen from outside they
  // go left to right); `bands`: its rows. `way`: stations { z, x, y, k (its size), kx, ky }, at the origin's own axes.
  tower(prof, bands, way, { x = 0, y = 0, turn = 0, wrap = true, hard = null, u = 0 } = {}) {
    const c = Math.cos(turn),
      s = Math.sin(turn),
      P = way.map(o => prof.map(([a, b]) => {
        const X = a * (o.kx ?? o.k ?? 1) + (o.x || 0),
          Y = b * (o.ky ?? o.k ?? 1) + (o.y || 0);
        return [x + X * c - Y * s, y + X * s + Y * c, o.z];
      }));
    let l = 0;
    const up = way.map((o, i) => {
      if (i) l += Math.hypot(o.z - way[i - 1].z, ((o.k ?? 1) - (way[i - 1].k ?? 1)) * 0.5 * Math.max(...prof.map(p => Math.abs(p[0]))));
      return l + way[0].z + u;
    });
    this.skin(P, bands, { up, hard, wrap });
  }
  // A flat lid over a closed section at height z.
  lid(prof, z, { k = 1, x = 0, y = 0, turn = 0, row = 'roof', u = 0, under = false } = {}) {
    const c = Math.cos(turn),
      s = Math.sin(turn),
      r = ROWS[row],
      { v, idx } = this.parts.city,
      at = v.length,
      up = under ? -1 : 1,
      wide = Math.max(...prof.map(p => Math.abs(p[1]))) * k * 2,
      many = Math.max(1, wide / r.units);
    // (one picture's height covers it all where it is small; else it is cut in strips)
    if (many <= 1.35) {
      const mid = prof.reduce((a, p) => [a[0] + p[0] / prof.length, a[1] + p[1] / prof.length], [0, 0]);
      for (const [a, b] of [mid, ...prof]) {
        const [X, Y] = [a * k, b * k];
        v.push([[x + X * c - Y * s, y + X * s + Y * c, z], [0, 0, up], [(X + u) / LONG, (r.y + PAD + (0.5 - Y / wide) * (r.high - 2 * PAD)) / S], [c, s, 0], [s, -c, 0]]);
      }
      for (let i = 0; i < prof.length; i++) {
        const [a, b] = [at + 1 + i, at + 1 + ((i + 1) % prof.length)];
        under ? idx.push(at, b, a) : idx.push(at, a, b);
      }
      return;
    }
    const n = Math.ceil(many);
    for (let q = 0; q < n; q++) {
      const y0 = -wide / 2 + (wide * q) / n,
        y1 = y0 + wide / n;
      let poly = prof.map(([a, b]) => [a * k, b * k]);
      for (const [lim, way] of [[y0, 1], [y1, -1]]) {
        const out = [];
        poly.forEach((p, i) => {
          const w = poly[(i + 1) % poly.length],
            dp = (p[1] - lim) * way,
            dw = (w[1] - lim) * way;
          if (dp >= 0) out.push(p);
          if (dp >= 0 !== dw >= 0) out.push([p[0] + ((w[0] - p[0]) * dp) / (dp - dw), lim]);
        });
        poly = out;
      }
      if (poly.length < 3) continue;
      const o = v.length;
      for (const [X, Y] of poly) v.push([[x + X * c - Y * s, y + X * s + Y * c, z], [0, 0, up], [(X + u + q * 37) / LONG, (r.y + PAD + ((y1 - Y) / (y1 - y0)) * (r.high - 2 * PAD)) / S], [c, s, 0], [s, -c, 0]]);
      for (let i = 1; i + 1 < poly.length; i++) under ? idx.push(o, o + i + 1, o + i) : idx.push(o, o + i, o + i + 1);
    }
  }
  // An upright block, its picture up it. `side`: a row, or [row, width] strips across each face.
  block(x0, y0, z0, x1, y1, z1, { row = 'skin', roof = 'roof', u = 0, k = 1, under = false } = {}) {
    if (this.far && Math.max(x1 - x0, y1 - y0, z1 - z0) < [0, 7, 22][this.far]) return;
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2,
      a = (x1 - x0) / 2,
      b = (y1 - y0) / 2,
      { prof, bands } = sides([[a, -b], [a, b], [-a, b], [-a, -b]], [row, row, row, row], u);
    this.tower(prof, bands, [{ z: z0 }, { z: z1, k }], { x: cx, y: cy });
    if (roof) this.lid([[a, -b], [a, b], [-a, b], [-a, -b]], z1, { x: cx, y: cy, k, u, row: roof });
    if (under) this.lid([[a, -b], [a, b], [-a, b], [-a, -b]], z0, { x: cx, y: cy, u, row: 'under', under: true });
  }
  // A small lamp of plain colour.
  lamp(x, y, z, r = 0.7, colour = 2) {
    if (this.far > 1) r *= 2.2;
    const s = 1 / 512,
      { v, idx } = this.parts.sign,
      N = this.far ? 4 : 8,
      at = v.length,
      uv = [200 * s, (392 + 16 * colour) * s];
    for (let i = 0; i <= 2; i++) for (let k = 0; k < N; k++) {
      const h = [-0.9, 0, 0.9][i],
        q = Math.sqrt(1 - h * h),
        d = [Math.cos((k / N) * TAU) * q, Math.sin((k / N) * TAU) * q, h];
      v.push([[x + d[0] * r, y + d[1] * r, z + d[2] * r], d, uv, [0, 0, 1], [1, 0, 0]]);
    }
    for (let i = 0; i < 2; i++) for (let k = 0; k < N; k++) {
      const [a, b] = [at + i * N + k, at + i * N + ((k + 1) % N)];
      idx.push(a, b, b + N, a, b + N, a + N);
    }
    for (let k = 1; k + 1 < N; k++) idx.push(at + 2 * N, at + 2 * N + k, at + 2 * N + k + 1);
  }
  // Another skin's faces, turned and moved.
  add(o, dx, dy, dz, turn = 0, k = 1) {
    const c = Math.cos(turn),
      s = Math.sin(turn),
      go = v => [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
    for (const key in o.parts) {
      const { v, idx } = this.parts[key],
        at = v.length;
      for (const [p, n, uv, t, b] of o.parts[key].v) {
        const q = go(p);
        v.push([[q[0] * k + dx, q[1] * k + dy, q[2] * k + dz], go(n), uv, go(t), go(b)]);
      }
      for (const i of o.parts[key].idx) idx.push(i + at);
    }
  }
}

// ---- cross-sections
// A section with flat sides: `corners` anticlockwise, one row for each side (from corner k to k + 1), as many times across as fit.
function sides(corners, rows, u = 0) {
  const prof = [],
    bands = [];
  corners.forEach((a, k) => {
    const b = corners[(k + 1) % corners.length],
      w = Math.hypot(b[0] - a[0], b[1] - a[1]),
      strips = Array.isArray(rows[k]) ? rows[k] : [[rows[k], w]],
      all = strips.reduce((s, e) => s + e[1], 0);
    let at = 0;
    for (const [row, wide, out = 0] of strips) {
      const l = (wide * w) / all,
        h = ROWS[row].units,
        n = Math.max(1, Math.round(l / h));
      for (let q = 0; q < n; q++) {
        const t = (at + (l * q) / n) / w;
        prof.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        bands.push({ row, f0: 0, f1: Math.min(1, l / n / h), u: u + FLOOR * Math.round(((k * 7 + q * 11 + at) * 3) % 28) });
      }
      at += l;
      void out;
    }
  });
  prof.push(prof[0]);
  return { prof, bands };
}
// A side with depth: `strips` [row, width, how far out] from left to right; between two of unequal depth a return of `edge`.
function relief(strips, edge = 'trim', u = 0) {
  const w = strips.reduce((s, e) => s + e[1], 0),
    prof = [],
    bands = [];
  let x = -w / 2;
  strips.forEach(([row, wide, out = 0], k) => {
    const h = ROWS[row].units,
      n = Math.max(1, Math.round(wide / h));
    if (k && strips[k - 1][2] !== out) bands.push({ row: edge, f0: 0, f1: Math.min(1, Math.abs((strips[k - 1][2] || 0) - out) / ROWS[edge].units), u: u + k });
    else if (k) prof.pop();
    for (let q = 0; q < n; q++) {
      prof.push([x + (wide * q) / n, out]);
      bands.push({ row, f0: 0, f1: Math.min(1, wide / n / h), u: u + FLOOR * ((k * 9 + q * 5) % 28) });
    }
    x += wide;
    prof.push([x, out]);
  });
  return { prof, bands };
}
// Four such sides about a square, `half` from its middle: anticlockwise, seen from outside left to right.
function four(half, strips, edge, u = 0) {
  const prof = [],
    bands = [];
  for (let q = 0; q < 4; q++) {
    const a = relief(strips, edge, u + q * 3 * FLOOR),
      [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][q];
    // (across the side: to the left is -x where it looks along -y; `out` is away from the middle)
    const pts = a.prof.map(([x, o]) => {
      const X = half + o,
        Y = x;
      return [X * c - Y * s, X * s + Y * c];
    });
    if (q) bands.push({ row: 'skin', f0: 0, f1: 0.5, u: 0 });
    prof.push(...pts);
    bands.push(...a.bands);
  }
  bands.push({ row: 'skin', f0: 0, f1: 0.5, u: 0 });
  prof.push(prof[0]);
  return { prof, bands };
}
// Part of a circle from angle a0 to a1; `rows`: one, or a list used in turn, each its own width across.
function round(s, r, rows = 'skin2', a0 = 0, a1 = TAU, u = 0, n = 0) {
  const list = Array.isArray(rows) ? rows : [rows],
    arc = r * (a1 - a0),
    prof = [],
    bands = [];
  // (whole pictures across, each cut fine enough to be round)
  const each = [];
  let w = 0;
  const one = list.reduce((k, e) => k + ROWS[e].units, 0),
    turns = Math.max(1, Math.round(arc / one));
  for (let q = 0; q < turns; q++) for (const e of list) each.push([e, ROWS[e].units]), (w += ROWS[e].units);
  const N = n || s.sides(r, (a1 - a0) / TAU);
  let a = a0;
  each.forEach(([row, l], k) => {
    const d = ((a1 - a0) * l) / w,
      m = Math.max(1, Math.round((N * l) / w));
    for (let q = 0; q < m; q++) {
      const t = a + (d * q) / m;
      prof.push([Math.cos(t) * r, Math.sin(t) * r]);
      bands.push({ row, f0: q / m, f1: (q + 1) / m, u: u + FLOOR * ((k * 11) % 28), soft: true });
    }
    a += d;
  });
  prof.push([Math.cos(a1) * r, Math.sin(a1) * r]);
  return { prof, bands };
}
// Stations up a shaft from z0 to z1 that ends in a pointed or round nose `nose` high.
function nosed(s, z0, z1, nose, { sharp = 2, tip = 0.02, foot = 1 } = {}) {
  const n = [14, 7, 4][s.far],
    way = [{ z: z0, k: foot }, { z: z1 - nose, k: 1 }];
  for (let i = 1; i <= n; i++) {
    // (evenly round the bend, so the top is as smooth as the side)
    const t = Math.sin((i / n) * (Math.PI / 2));
    way.push({ z: z1 - nose + nose * t, k: Math.max(tip, (1 - t ** sharp) ** (sharp > 1.9 ? 0.5 : 0.8)) });
  }
  return way;
}
function tube(s, x, y, r, z0, z1, { rows = 'skin2', nose = r * 2, sharp = 2, ring = 0, u = 0, foot = 1 } = {}) {
  const { prof, bands } = round(s, r, rows, 0, TAU, u);
  s.tower(prof, bands, nosed(s, z0, z1, nose, { sharp, foot }), { x, y });
  // (rings round it)
  for (let k = 0; k < ring && s.far < 2; k++) {
    const z = z1 - nose - 6 - k * 26;
    if (z > z0 + 10) collar(s, x, y, r, z, 2.2, 1.1);
  }
}
function collar(s, x, y, r, z, high, out) {
  const { prof, bands } = round(s, r, 'trim', 0, TAU, z),
    k = (r + out) / r,
    one = bands.map(b => ({ ...b, f0: 0, f1: 1 }));
  // (its picture goes round it: the skin's own way up would smear it)
  void one;
  s.tower(prof, bands.map(b => ({ ...b, row: 'rib', f0: 0.2, f1: 0.8 })), [{ z, k: 1 }, { z: z + 0.01, k }, { z: z + high, k }, { z: z + high + 0.01, k: 1 }], { x, y, hard: new Set([1, 2]) });
}
// A blade that stands out from a tower's side: from `inner(z)` to `outer(z)`, `t` thick, its edge a row of its own.
function blade(s, { z0, z1, inner, outer, t, turn, off = 0, edge = 'fins', row = 'skin', n = 26, u = 0, x = 0, y = 0 }) {
  const N = Math.max(3, Math.round(n * [1, 0.5, 0.25][s.far])),
    zs = [...Array(N + 1).keys()].map(i => z0 + ((z1 - z0) * i) / N),
    c = Math.cos(turn),
    e = Math.sin(turn),
    at = (r, w, z) => [x + r * c - (w + off) * e, y + r * e + (w + off) * c, z],
    far = Math.max(...zs.map(z => outer(z) - inner(z))),
    W = ROWS[row].units,
    m = Math.max(1, Math.ceil(far / W));
  for (const q of [1, -1]) {
    // (the side: strips of whole width from the edge inwards, so the picture follows the curve of its edge)
    const P = [],
      bands = [],
      f = [];
    for (const z of zs) {
      const [a, b] = [inner(z), outer(z)],
        line = [],
        g = [];
      for (let j = 0; j <= m; j++) {
        const r = Math.max(a, b - j * W);
        line.push(at(r, (q * t) / 2, z));
        g.push(b - r);
      }
      P.push(q > 0 ? line : line.reverse());
      f.push(q > 0 ? g : g.reverse());
    }
    for (let j = 0; j < m; j++) {
      const o = q > 0 ? j * W : (m - 1 - j) * W;
      bands.push({ row, u: u + j * 6 * FLOOR, at: (i, k) => Math.max(0, Math.min(1, (f[i][j + k] - o) / W)) });
    }
    s.skin(P, bands);
  }
  const w = ROWS[edge].units;
  void w;
  s.skin(zs.map(z => [at(outer(z), -t / 2, z), at(outer(z), t / 2, z)]), [{ row: edge, u, f0: 0, f1: 1 }]);
}

// ---- 1. the finned giant
export function giant(seed, high = 1000, half = 38, fine = 1) {
  const s = new Skin(fine),
    r = rand(seed),
    any = (a, b) => a + (b - a) * r();
  // a square shaft: a proud spine up each side with a ladder of lights, a deep groove on either hand, plain metal beside
  const spine = [['skin', 15, 0], ['slot', 3, -3], ['rib', 4, 2], ['skin2', 6, 5], ['rib', 4, 7.5], ['ladder2', 4.6, 6], ['rib', 4, 7.5], ['skin2', 6, 5], ['rib', 4, 2], ['slot', 3, -3], ['skin', 15, 0]],
    plain = [['skin2', 14, 0], ['ladder0', 4.6, -2], ['skin2', 28, 1.5], ['ladder0', 4.6, -2], ['skin', 14, 0]],
    fit = l => {
      const w = l.reduce((q, e) => q + e[1], 0),
        k = (2 * half - 3) / w;
      return l.map(([a, b, c]) => [a, b * k, c]);
    },
    mix = u => {
      const a = { prof: [], bands: [] };
      for (let q = 0; q < 4; q++) {
        const o = relief(fit(q % 2 ? plain : spine), 'rib', u + q * 5 * FLOOR),
          [c, e] = [[1, 0], [0, 1], [-1, 0], [0, -1]][q];
        if (q) a.bands.push({ row: 'rib', f0: 0.1, f1: 0.9, u: 0 });
        a.prof.push(...o.prof.map(([x, d]) => [(half + d) * c - x * e, (half + d) * e + x * c]));
        a.bands.push(...o.bands);
      }
      a.bands.push({ row: 'rib', f0: 0.1, f1: 0.9, u: 0 });
      a.prof.push(a.prof[0]);
      return a;
    },
    A = mix(0),
    z1 = high * 0.72,
    z2 = high * 0.88;
  s.tower(A.prof, A.bands, [{ z: -20 }, { z: z1 }]);
  s.lid(A.prof.slice(0, -1), z1);
  s.tower(A.prof, A.bands, [{ z: z1 - 1, k: 0.82 }, { z: z2, k: 0.82 }], { u: 40 });
  s.lid(A.prof.slice(0, -1), z2, { k: 0.82, u: 30 });
  // its crown: two tall blocks of unequal height and a lower one, a groove between them
  const h = half * 0.72;
  s.block(-h, -h * 0.8, z2 - 1, -h * 0.12, h * 0.8, high, { row: 'comb', u: 11 });
  s.block(h * 0.06, -h * 0.62, z2 - 1, h * 0.86, h * 0.62, high * 0.962, { row: 'skin2', u: 50 });
  s.block(-h * 0.3, h * 0.3, z2 - 1, h * 0.5, h * 1.05, high * 0.925, { row: 'comb', u: 70 });
  tube(s, -h * 0.55, 0, 1.1, high - 1, high + 62, { nose: 30, rows: 'rib' });
  tube(s, h * 0.5, -h * 0.3, 0.8, high * 0.96, high * 0.96 + 40, { nose: 20, rows: 'rib' });
  s.lamp(-h * 0.55, 0, high + 62, 1.1);
  s.lamp(h * 0.5, -h * 0.3, high * 0.96 + 40, 0.9);
  // half-round shafts up its corners, ending at different heights, a stouter one before each lower down
  [[1, 1, 0.8, 0.47], [-1, 1, 0.64, 0.4], [-1, -1, 0.74, 0.52], [1, -1, 0.58, 0.36]].forEach(([a, b, p, q], k) => {
    tube(s, a * (half - 1), b * (half - 1), 8.5, -20, high * p, { rows: ['skin2', 'rib'], nose: 30, u: k * 30 });
    tube(s, a * (half + 13), b * (half + 13), 17, -20, high * q, { rows: ['skin2', 'skin2', 'ladder0'], nose: 48, u: k * 50 });
    tube(s, a * (half + 34), b * (half + 34), 11, -20, high * q * 0.6, { rows: ['skin2', 'rib'], nose: 34, u: k * 40 });
  });
  // the fins: two on each side, sweeping out to the foot; a lower, wider pair of shells between them
  const top = high * 0.37,
    R = half * 3,
    sweep = (reach, z9, p) => z => half - 4 + (reach - half + 4) * Math.max(0, 1 - Math.max(0, z) / z9) ** p * (0.86 + 0.14 * Math.max(0, 1 - Math.max(0, z) / z9));
  for (let q = 0; q < 4; q++) {
    const turn = (q * Math.PI) / 2,
      big = q % 2 ? 0.86 : 1;
    for (const e of [-1, 1]) {
      blade(s, { z0: -20, z1: top * big, inner: () => half - 5, outer: sweep(R * big, top * big, 0.72), t: 8, turn, off: e * half * 0.62, edge: e * (q % 2 ? 1 : -1) > 0 ? 'fins' : 'rib', row: 'skin', u: q * 20 + 9 });
      blade(s, { z0: -20, z1: top * 0.62 * big, inner: () => half - 5, outer: sweep(R * 0.86 * big, top * 0.66 * big, 0.7), t: 6, turn, off: e * half * 0.98, edge: 'rib', row: 'skin2', u: q * 20 + 60 });
    }
    // (the body between them, sloping back)
    const w = half * 0.5,
      out = z => half - 6 + (R * big * 0.78 - half + 6) * Math.max(0, 1 - Math.max(0, z) / (top * 0.74)) ** 0.85,
      zs = [...Array([19, 9, 5][s.far]).keys()].map(i => -20 + (top * 0.74 + 20) * (i / ([19, 9, 5][s.far] - 1))),
      c = Math.cos(turn),
      e = Math.sin(turn),
      line = [['slot', 3], ['skin2', 12], ['rib', 4], ['ladder2', 4.6], ['rib', 4], ['skin2', 12], ['slot', 3]],
      all = line.reduce((k, l) => k + l[1], 0);
    let x = -w;
    const xs = [x],
      bands = line.map(([row, l], k) => {
        xs.push((x += (l * 2 * w) / all));
        return { row, f0: 0, f1: Math.min(1, (l * 2 * w) / all / ROWS[row].units), u: k * 17 };
      });
    s.skin(zs.map(z => xs.map(v => [out(z) * c - v * e, out(z) * e + v * c, z])), bands);
  }
  // a stepped foot under it all
  for (const [w, z] of [[R * 0.8, 8], [R * 0.6, 24], [R * 0.46, 44]]) s.block(-w, -w, -20, w, w, z, { row: 'skin', k: 0.95, u: any(0, 90) });
  return s;
}

// ---- 2. the hooded tower: a thick arched rim, open before and behind, a pointed shaft standing in it
export function hood(seed, high = 430, half = 54, fine = 1) {
  const s = new Skin(fine),
    deep = 26, // half its depth
    rim = 15,
    N = [44, 14, 7][s.far],
    // the arch, a little pointed: from the right foot up, over, and down the left
    bend = half * 2.15,
    arch = g => {
      const out = [];
      for (let i = 0; i <= N; i++) {
        const t = (Math.PI / 2) * (1 - (1 - i / N) ** 1.25);
        out.push([(half - g) * Math.cos(t) ** 0.86, high - bend + (bend - g * 1.15) * Math.sin(t)]);
      }
      return [[half - g, -20], [half - g, (high - bend) * 0.5], ...out];
    },
    both = a => [...a, ...a.slice(0, -1).reverse().map(([x, z]) => [-x, z])],
    // the rim's section, from its front inner edge round the outside to the back: [how far in from the outline, y]
    M = [9, 5, 3][s.far],
    sec = [[rim, -deep + 5]];
  for (let i = 0; i <= M; i++) {
    const t = (i / M) * (Math.PI / 2);
    sec.push([7 - 7 * Math.sin(t) + (i ? 0 : 1.5), -deep - 0 + 9 - 9 * Math.cos(t)]);
  }
  const outer = [...sec, ...sec.slice().reverse().map(([g, y]) => [g, -y])],
    lines = outer.map(([g]) => both(arch(g))),
    n = lines[0].length,
    P = [...Array(n).keys()].map(i => outer.map(([, y], j) => [lines[j][i][0], y, lines[j][i][1]])),
    bands = [];
  for (let j = 0; j + 1 < outer.length; j++) {
    const mid = j === outer.length / 2 - 1,
      flat = j === 0 || j === outer.length - 2;
    bands.push(mid ? { row: 'skin', soft: true, u: 9 } : flat ? { row: 'slot', f0: 0, f1: 1, u: 30 } : { row: 'skin2', f0: (j % M) / (M * 2), f1: ((j % M) + 1) / (M * 2), soft: j !== 1 && j !== outer.length - 3, u: 70 });
  }
  // (the outside is wide: three rows over it)
  {
    const j = outer.length / 2 - 1,
      y0 = outer[j][1],
      y1 = outer[j + 1][1],
      parts = [['skin2', 10], ['slot', 3], ['skin', 9], ['slot', 3], ['skin2', 10]],
      all = parts.reduce((k, e) => k + e[1], 0);
    let y = y0;
    const cuts = parts.slice(0, -1).map(e => (y += ((y1 - y0) * e[1]) / all));
    P.forEach(l => l.splice(j + 1, 0, ...cuts.map(v => [l[j][0], v, l[j][2]])));
    bands.splice(j, 1, ...parts.map(([row, l], k) => ({ row, f0: 0, f1: Math.min(1, ((y1 - y0) * l) / all / ROWS[row].units), soft: k === 0, u: k * 23 })));
  }
  s.skin(P, bands);
  // inside the rim, and the wall across it, set far back: ribs, close together
  const inner = both(arch(rim)),
    back = 5;
  for (const q of [-1, 1]) {
    const a = inner.map(([x, z]) => [x, q * (deep - 5), z]),
      b = inner.map(([x, z]) => [x, 0, z]),
      G = inner.map((_, i) => {
        const l = [a[i], [a[i][0], (a[i][1] + b[i][1]) / 2, a[i][2]], b[i]];
        return q < 0 ? l.reverse() : l;
      });
    s.skin(G, q < 0 ? [{ row: 'skin2', f0: 0, f1: 0.5, u: 5 }, { row: 'ladder2', u: 40 }] : [{ row: 'ladder2', u: 40 }, { row: 'skin2', f0: 0, f1: 0.5, u: 5 }]);
    // the wall: columns up to the arch
    const wide = half - rim,
      list = [];
    for (let x = -wide, k = 0; x < wide - 0.1; k++) {
      const row = k % 3 === 1 ? 'slot' : 'comb',
        w = Math.min(wide - x, ROWS[row].units);
      list.push([x, x + w, row]);
      x += w;
    }
    const WALL = high * 0.4,
      topAt = x => {
      const o = inner.slice(0, Math.ceil(inner.length / 2));
      for (let i = o.length - 1; i > 0; i--) if (Math.abs(x) >= o[i][0] && Math.abs(x) <= o[i - 1][0]) return o[i][1] + ((o[i - 1][1] - o[i][1]) * (Math.abs(x) - o[i][0])) / (o[i - 1][0] - o[i][0] || 1);
      return o.at(-1)[1];
    };
    for (const [x0, x1, row] of list) {
      const m = (x0 + x1) / 2,
        cols = [x0, m, x1],
        l = cols.map(x => topAt(Math.min(wide - 0.01, Math.abs(x)) * Math.sign(x || 1)) + 1),
        G = [cols.map(x => [q < 0 ? x : -x, q * back, -20]), cols.map((x, i) => [q < 0 ? x : -x, q * back, Math.min(WALL, l[i])])];
      s.skin(G, [{ row, f0: 0, f1: 0.5, u: 0 }, { row, f0: 0.5, f1: 1, u: 0 }]);
    }
  }
  // (the wall ends at two fifths of the height: over it the arch is open, and the sky shows round what stands in it)
  {
    const wide = half - rim,
      WALL = high * 0.4;
    s.block(-wide - 1, -back - 1.5, WALL - 3, wide + 1, back + 1.5, WALL + 1.5, { row: 'rib' });
    // the shaft that stands in it: round, a long point, a lit throat under that
    const R = wide * 0.56,
      z9 = high * 0.84,
      { prof, bands: rows } = round(s, R, ['skin2', 'rib', 'skin2', 'ladder1'], 0, TAU, 12);
    s.tower(prof, rows, [{ z: -20, k: 1.1 }, { z: z9 * 0.36, k: 1.02 }, { z: z9 * 0.365, k: 0.86 }, { z: z9 * 0.6, k: 0.86 }], { hard: new Set([1, 2]) });
    s.tower(prof, rows.map(b => ({ ...b, row: 'comb' })), nosed(s, z9 * 0.6, z9, z9 * 0.33, { sharp: 1.7 }).map(o => ({ ...o, k: o.k * 1.02 })), {});
    collar(s, 0, 0, R * 0.86, z9 * 0.585, 4, 5);
    collar(s, 0, 0, R, z9 * 0.35, 4, 2.4);
    tube(s, 0, 0, 0.9, z9 - 12, z9 + 26, { nose: 20, rows: 'rib' });
    s.lamp(0, 0, z9 + 26, 0.8);
  }
  for (const q of [0, 1]) for (const y of [-1, 1]) blade(s, { z0: -20, z1: high * 0.44, inner: () => half - 3, outer: z => half + 40 * Math.max(0, 1 - Math.max(0, z) / (high * 0.44)) ** 0.75, t: 5.5, turn: q * Math.PI, off: y * deep * 0.72, edge: 'rib', row: 'skin', u: 33 });
  // low half-round shafts against its sides, a stepped foot
  for (const q of [-1, 1]) {
    tube(s, q * (half + 3), 0, 13, -20, high * 0.42, { rows: ['skin2', 'rib'], nose: 34, u: 20 });
    tube(s, q * (half + 15), 0, 9, -20, high * 0.26, { rows: 'skin2', nose: 24, u: 60 });
    for (const y of [-1, 1]) tube(s, q * (half - 2), y * (deep - 1), 6.5, -20, high * 0.33, { rows: 'skin2', nose: 20, u: 90 });
  }
  s.block(-half - 30, -deep - 18, -20, half + 30, deep + 18, 7, { row: 'skin2', k: 0.96 });
  s.block(-half - 18, -deep - 8, -20, half + 18, deep + 8, 19, { row: 'skin', k: 0.95, u: 44 });
  return s;
}

// ---- 3. the petal finger: four long shells that lean in and stop short of each other, unequal, round a needle that rises
// between their points; dark slots from foot to tip, lit from within towards the top
export function petal(seed, high = 400, R = 37, fine = 1) {
  const s = new Skin(fine),
    N = [40, 18, 9][s.far],
    M = [12, 6, 3][s.far],
    gap = 0.2,
    // how far out a shell is at height t (0 to 1 of its own): wide at the foot, a waist, full at two fifths, then leaning in
    out = t => R * (t < 0.42 ? 0.86 + 0.14 * Math.sin((t / 0.42) * (Math.PI / 2)) + 0.42 * Math.max(0, 1 - t / 0.2) ** 2.4 : 1 - 0.74 * Math.max(0, (t - 0.5) / 0.5) ** 2.3),
    ts = [...Array(N + 1).keys()].map(i => (i / N < 0.5 ? (i / N) * 0.84 : 0.42 + 0.58 * Math.sin((i / N - 0.5) * Math.PI)));
  [1, 0.88, 0.96, 0.82].forEach((tall, q) => {
    const mid = (q * Math.PI) / 2 + Math.PI / 4,
      H = high * tall,
      th = 5,
      // (each ends in a point of its own)
      reach = t => (Math.PI / 4 - gap) * (t < 0.6 ? 1 : Math.max(0.0004, 1 - ((t - 0.6) / 0.4) ** 2.2) ** 0.7),
      at = (t, a, k) => [Math.cos(a) * k, Math.sin(a) * k, -14 + (H + 14) * t],
      thin = t => th * (1 - 0.9 * t ** 6),
      shell = k => ts.map(t => [...Array(M + 1).keys()].map(j => at(t, mid - reach(t) + (2 * reach(t) * j) / M, out(t) + 1.5 - k * thin(t))));
    s.skin(shell(0), [...Array(M).keys()].map(j => ({ row: j < M / 2 ? 'skin' : 'skin2', f0: (2 * j) / M - (j < M / 2 ? 0 : 1), f1: (2 * (j + 1)) / M - (j < M / 2 ? 0 : 1), u: q * 31, soft: j > 0 })));
    // (what is seen of its inside over the slots)
    s.skin(shell(1).map(l => l.slice().reverse()), [...Array(M).keys()].map(j => ({ row: 'comb', f0: j / M, f1: (j + 1) / M, u: q * 7, soft: j > 0 })));
    for (const e of [-1, 1]) s.skin(ts.map(t => {
      const a = mid + e * reach(t),
        l = [at(t, a, out(t) + 1.5), at(t, a, out(t) + 1.5 - thin(t))];
      return e > 0 ? l : l.reverse();
    }), [{ row: 'rib', f0: 0.15, f1: 0.85, u: q * 13 }]);
    // (a rib up its back)
    const z1 = H * 0.9,
      k = z => out(Math.max(0, (z + 14) / (H + 14)));
    blade(s, { z0: -14, z1, inner: k, outer: z => k(z) + 1.5 + 3 * Math.min(1, (z1 - z) / 70), t: 2.6, turn: mid, edge: 'rib', row: 'rib', n: 40 });
  });
  // what stands inside: a dark core with ladders behind the slots, then a bright throat and a needle between the points
  {
    const r0 = R * 0.62,
      { prof, bands } = round(s, r0, ['ladder1', 'slot', 'skin2', 'slot'], -0.12, TAU - 0.12, 0),
      { prof: p2, bands: b2 } = round(s, r0, ['ladder2', 'slot', 'comb', 'slot'], -0.12, TAU - 0.12, 0),
      z1 = high * 0.52;
    s.tower(prof, bands, [{ z: -20 }, { z: z1 }]);
    s.tower(p2, b2, [{ z: z1, k: 0.98 }, { z: z1 + 5, k: 0.72 }, { z: high * 0.66, k: 0.62 }, { z: high * 0.67, k: 0.42 }, { z: high * 0.8, k: 0.36 }], { hard: new Set([1, 2, 3]) });
    collar(s, 0, 0, r0 * 0.62, high * 0.655, 3, 2);
    tube(s, 0, 0, r0 * 0.36, high * 0.79, high * 1.07, { nose: high * 0.2, sharp: 1.6, rows: 'rib' });
    tube(s, 0, 0, 0.9, high * 1.04, high * 1.22, { nose: 30, rows: 'rib' });
    s.lamp(0, 0, high * 1.22, 0.9);
  }
  for (let q = 0; q < 8; q++) {
    const a = (q * Math.PI) / 4;
    if (!(q % 2)) tube(s, Math.cos(a) * (R + 3), Math.sin(a) * (R + 3), 7, -20, high * [0.36, 0, 0.27, 0, 0.32, 0, 0.22][q], { nose: 26, u: q * 13, rows: 'skin2' });
  }
  const c = round(s, R + 17, ['skin2'], 0, TAU);
  s.tower(c.prof, c.bands, [{ z: -20 }, { z: 8 }]);
  s.lid(c.prof.slice(0, -1), 8);
  return s;
}

// ---- a block of the low city, `W` by `W`, its roofs at about 0: long halls, some with round roofs, tanks, stacks, plant
export function carpet(seed, W = 226, fine = 1) {
  const s = new Skin(fine),
    r = rand(seed),
    any = (a, b) => a + (b - a) * r(),
    H = W / 2;
  s.block(-H, -H, -60, H, H, -6, { row: 'works', u: any(0, 90) });
  const vault = (x0, y0, x1, y1, z, h) => {
    const way = x1 - x0 > y1 - y0,
      w = (way ? y1 - y0 : x1 - x0) / 2,
      l = way ? x1 - x0 : y1 - y0,
      n = [10, 6, 4][s.far],
      at = (a, b, c) => (way ? [x0 + a, (y0 + y1) / 2 - b, c] : [(x0 + x1) / 2 + b, y0 + a, c]),
      line = a => [...Array(n + 1).keys()].map(i => at(a, w * Math.cos((i / n) * Math.PI), z + h * Math.sin((i / n) * Math.PI)));
    // (its picture runs along it)
    s.skin([line(l), line(0)].map(q => q.reverse()).reverse(), [...Array(n).keys()].map(i => ({ row: 'comb', f0: (i % 2) / 2, f1: (i % 2) / 2 + 0.5, u: any(0, 90), soft: i > 0 })));
    for (const a of [0, l]) {
      const p = line(a),
        o = s.parts.city,
        at0 = o.v.length,
        R = ROWS.skin2,
        nn = way ? [a ? 1 : -1, 0, 0] : [0, a ? 1 : -1, 0];
      for (const q of p) o.v.push([q, nn, [(way ? q[1] : q[0]) / LONG, (R.y + PAD + Math.min(1, (q[2] - z) / 14) * (R.high - 2 * PAD)) / S], way ? [0, 1, 0] : [1, 0, 0], [0, 0, 1]]);
      for (let i = 1; i < n; i++) (a > 0 === way) !== true ? o.idx.push(at0, at0 + i, at0 + i + 1) : o.idx.push(at0, at0 + i + 1, at0 + i);
    }
  };
  const lot = (x0, y0, x1, y1, d) => {
    const w = x1 - x0,
      l = y1 - y0,
      big = Math.max(w, l);
    if (big > 90 || (d < 3 && big > 34 && r() < 0.62)) {
      const c = any(0.33, 0.67);
      if (w > l) return lot(x0, y0, x0 + w * c, y1, d + 1), lot(x0 + w * c, y0, x1, y1, d + 1);
      return lot(x0, y0, x1, y0 + l * c, d + 1), lot(x0, y0 + l * c, x1, y1, d + 1);
    }
    const [a, b, c, e] = [x0 + 1.6, y0 + 1.6, x1 - 1.6, y1 - 1.6],
      u = r(),
      z = any(-4, 5),
      wide = Math.min(c - a, e - b);
    if (wide < 5) return;
    const base = -8;
    if (u < 0.26 && big > 24) {
      // (a row of long round roofs)
      s.block(a, b, base, c, e, z, { row: 'skin', u: any(0, 90) });
      const along = c - a > e - b,
        n = Math.max(1, Math.round((along ? e - b : c - a) / 13));
      for (let k = 0; k < n; k++) {
        const o = (along ? e - b : c - a) / n;
        along ? vault(a + 2, b + k * o + 1, c - 2, b + (k + 1) * o - 1, z, o * 0.3) : vault(a + k * o + 1, b + 2, a + (k + 1) * o - 1, e - 2, z, o * 0.3);
      }
    } else if (u < 0.34 && wide > 14) {
      // (tanks)
      s.block(a, b, base, c, e, z - 3, { row: 'works', u: any(0, 90) });
      const n = Math.max(1, Math.floor((c - a) / 15)),
        m = Math.max(1, Math.floor((e - b) / 15));
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) if (r() < 0.8) tube(s, a + ((i + 0.5) * (c - a)) / n, b + ((j + 0.5) * (e - b)) / m, 5.5, z - 4, z + any(3, 9), { nose: 2.6, u: i * 9 });
    } else {
      const h = u > 0.93 ? any(16, 34) : z;
      s.block(a, b, base, c, e, h, { row: r() < 0.6 ? 'skin' : 'comb', u: any(0, 90), k: u > 0.93 ? 0.9 : 1 });
      if (s.far < 2) for (let k = 0; k < big / 11; k++) {
        const p = any(1.5, 5),
          q = any(2, Math.min(14, wide * 0.45)),
          X = any(a + 1, c - q - 1),
          Y = any(b + 1, e - p - 1);
        if (X > a && Y > b) s.block(X, Y, h - 0.5, X + q, Y + p, h + any(0.8, 4), { row: r() < 0.5 ? 'comb' : 'works', u: any(0, 90) });
      }
    }
  };
  lot(-H, -H, H, H, 0);
  for (let k = 0; k < 4; k++) {
    const x = any(-H + 9, H - 9),
      y = any(-H + 9, H - 9),
      h = any(18, 54);
    tube(s, x, y, any(1.2, 2.6), -6, h, { nose: 2, rows: 'rib' });
    s.lamp(x, y, h + 0.8, 0.6);
  }
  return s;
}
