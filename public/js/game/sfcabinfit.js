// The last touch on a cabin's parts (Kit, sfcockpitkit.js), before its shade: whatever was set a finger's width off the wall
// it hangs on is pushed back to it, along the line he sees it by, so that it looks the same from the seat; and a post, cable
// or strap that stops short of what is right behind its end is drawn out to it. What stops further off than that, or in the
// wrong place, is a fault to mend where it is made (tools/test-sf-cabins.mjs finds it). A cable that still ends in the open
// with something to go to close by is bent to it, into a collar; a post gets the block it stands in; and the bare edge of a
// sheet with more of the cabin behind it is rolled.

import * as THREE from '../../vendor/three/build/three.module.js';
import { limb } from './sfcabinparts.js';
import { bare } from './sfcockpitkit.js';

const TOUCH = 0.003, // how near one part is to another that holds it, metres
  PUSH = 0.07, // as far as a part is pushed back
  DRAW = 0.06, // and an end drawn out
  BEND = 0.11, // how near what a cable is led to has to be
  FOOT = 0.045; // and what a post is set in
const COLLAR = bare(0x4a4d52, 0.42);
const sum = (a, b, t = 1) => a.map((v, i) => v + b[i] * t),
  dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  one = a => a.map(v => v / (Math.hypot(...a) || 1)),
  across = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function seat(k) {
  const own = k.inside,
    all = [{ shape: own, from: 0, to: own.idx.length, id: 0 }],
    P = own.pos;
  // (a part is known by where its triangles begin, so that it is not taken for its own neighbor)
  const solid = () => {
    const s = new Solid(all);
    for (let i = 0; i < s.part.length; i++) s.part[i] = i;
    return s;
  };
  let s = solid();
  const parts = k.units.filter(u => u.shape === own && u.i1 > u.i0 && !u.fixed).sort((a, b) => b.i1 - b.i0 - (a.i1 - a.i0));
  for (let pass = 0, moved = 1; moved && pass < 5; pass++) {
    moved = 0;
    const went = [];
    for (const u of parts) {
      // (what it is a part of has just moved, and it with that: it is looked at again when that is known)
      if (went.some(w => u.i0 >= w.i0 && u.i1 <= w.i1)) continue;
      const other = t => t * 3 < u.i0 || t * 3 >= u.i1,
        n = u.i1 - u.i0,
        step = Math.max(1, Math.floor(n / 600)),
        pts = [];
      for (let i = u.i0; i < u.i1; i += step) {
        const q = own.idx[i] * 3;
        pts.push([P[q], P[q + 1], P[q + 2]]);
      }
      if (pts.some(p => s.near(p, TOUCH, other) >= 0)) continue;
      // (or it is let into something: one of its edges goes through it)
      let into = false;
      for (let i = u.i0, by = Math.max(1, Math.floor(n / 1800)) * 3; i < u.i1 && !into; i += by)
        for (let c = 0; c < 3 && !into; c++) {
          const [a, b] = [own.idx[i + c] * 3, own.idx[i + ((c + 1) % 3)] * 3],
            p = [P[a], P[a + 1], P[a + 2]],
            d = [P[b] - p[0], P[b + 1] - p[1], P[b + 2] - p[2]],
            l = Math.hypot(...d);
          into = l > 1e-5 && s.along(p, d.map(v => v / l), l, other) < l;
        }
      if (into) continue;
      const mid = [0, 1, 2].map(q => pts.reduce((a, p) => a + p[q], 0) / pts.length),
        l = Math.hypot(...mid) || 1,
        d = mid.map(v => v / l);
      let far = PUSH;
      for (const p of pts) far = Math.min(far, s.along(p, d, far, other));
      if (far >= PUSH) continue;
      far += 0.0015;
      for (let q = u.v0 * 3; q < u.v1 * 3; q++) P[q] += d[q % 3] * far;
      for (const e of k.ends) if (e.shape === own && e.v0 >= u.v0 && e.v0 < u.v1) for (const p of [e.mid, ...e.rim]) for (let q = 0; q < 3; q++) p[q] += d[q] * far;
      for (const g of k.set) if (g.shape === own && g.i >= u.i0 && g.i < u.i1) for (const p of g.quad) for (let q = 0; q < 3; q++) p[q] += d[q] * far;
      moved++;
      went.push(u);
    }
    if (moved) s = solid();
  }
  let drawn = false;
  for (const e of k.ends) {
    if (e.shape !== own || e.kind === 'roll') continue;
    const rim = e.rim.length > 4 ? e.rim.filter((_, i) => i % 2 === 0) : e.rim,
      open = rim.filter(p => s.before(p.map((v, i) => v + e.on[i] * 0.0025 + (v - e.mid[i]) * 0.02), 0.0004) < 0);
    // (or he sees where it stops, and that it is short of what it runs to)
    if (!open.length && !short(s, own, e, [e.mid, ...rim])) continue;
    const other = t => own.idx[t * 3] < e.v0 || own.idx[t * 3] >= e.v1,
      to = [e.mid, ...rim].map(p => s.along(p.map((v, i) => v - e.on[i] * 0.001), e.on, DRAW, other)).filter(l => l < DRAW);
    if (to.length < (rim.length + 1) * 0.7) continue;
    const far = Math.max(...to) + 0.002,
      wide = Math.max(...e.rim.map(p => Math.hypot(...p.map((v, i) => v - e.mid[i])))) * 1.5 + 0.002 + e.back * 1.5;
    for (let v = e.v0; v < e.v1; v++) {
      const q = [P[v * 3] - e.mid[0], P[v * 3 + 1] - e.mid[1], P[v * 3 + 2] - e.mid[2]];
      if (q[0] * e.on[0] + q[1] * e.on[1] + q[2] * e.on[2] < -0.0007 - e.back || Math.hypot(...q) > wide) continue;
      for (let i = 0; i < 3; i++) P[v * 3 + i] += e.on[i] * far;
    }
    for (const p of [e.mid, ...e.rim]) for (let i = 0; i < 3; i++) p[i] += e.on[i] * far;
    drawn = true;
  }
  const n = k.ends.length;
  // (what these two add is not looked at by either)
  if (drawn) s = solid();
  finish(k, s);
  roll(k, s);
  k.ends.length = n; // (what was added ends where it was meant to)
}

// Whether an end is in sight and stops short of what is ahead of it.
function short(s, own, e, pts) {
  const other = t => own.idx[t * 3] < e.v0 || own.idx[t * 3] >= e.v1;
  if (pts.every(p => s.before(p.map((v, i) => v - e.on[i] * 0.0015 + (v - e.mid[i]) * 0.12), 0.0004) >= 0)) return false;
  return pts.filter(p => s.along(p.map((v, i) => v - e.on[i] * 0.001), e.on, 0.3, other) < 0.0035 || (s.at < 0.3 && !s.front)).length < pts.length / 3;
}
// What a corner of a shape is made of.
const madeOf = (o, v) => ({ c: o.tint.slice(v * 4, v * 4 + 3), of: o.look[v * 4], metal: o.look[v * 4 + 1], rough: o.look[v * 4 + 2] });
// `fn` with its place at `p`, y along `up`, x as near to `x` as that goes.
function set(k, p, up, x, fn) {
  const y = one(up);
  let u = sum(x, y, -dot3(x, y));
  if (Math.hypot(...u) < 1e-4) u = across(y, Math.abs(y[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1]);
  u = one(u);
  const z = across(u, y),
    was = k.m;
  k.m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...u), new THREE.Vector3(...y), new THREE.Vector3(...z)).setPosition(...p);
  fn();
  k.m = was;
}
// Whether a block at `c`, `h` half as large along each of `ax`, would stand before a live screen for him.
function hides(k, c, ax, h) {
  const flat = p => [p[0] / -p[2], p[1] / -p[2]],
    span = l => [0, 1].flatMap(i => [Math.min(...l.map(p => p[i])), Math.max(...l.map(p => p[i]))]),
    b = span([0, 1, 2, 3, 4, 5, 6, 7].map(n => flat(ax.reduce((a, q, i) => sum(a, q, n & (1 << i) ? h[i] : -h[i]), c))));
  return [...k.screens, ...k.scopes].some(({ m: { elements: e }, bay, size }) => {
    const [w, t] = bay === undefined ? [size / 2, size / 2] : [0.077 * size, 0.0589 * size],
      a = span([[-w, -t], [w, -t], [w, t], [-w, t]].map(([x, y]) => flat([0, 1, 2].map(q => e[q] * x + e[4 + q] * y + e[12 + q]))));
    return b[0] < a[1] && b[1] > a[0] && b[2] < a[3] && b[3] > a[2] && c[2] > e[14] - 0.02;
  });
}
// Ends still in the open are led to what is near them.
function finish(k, s) {
  const own = k.inside,
    ends = k.ends.filter(e => e.shape === own),
    cable = new Uint8Array(own.count);
  for (const e of ends) if (e.kind === 'tube' || e.kind === 'strap') cable.fill(1, e.v0, e.v1);
  for (const e of ends) {
    // (out of his sight behind the seat, or shut)
    if (e.kind === 'roll' || Math.abs(Math.atan2(e.mid[0], -e.mid[2])) > 2.55) continue;
    // (a cable that runs up to a wall goes into it through a gland)
    if (e.kind === 'tube') {
      const R = e.rim.reduce((a, p) => a + Math.hypot(...sum(p, e.mid, -1)), 0) / e.rim.length,
        own2 = t => k.inside.idx[t * 3] < e.v0 || k.inside.idx[t * 3] >= e.v1;
      if (R > 0.0028 && s.along(sum(e.mid, e.on, -R), e.on, R + 0.004, own2) < R + 0.004 && s.front && !hides(k, e.mid, [e.on, [0, 1, 0], [1, 0, 0]], [R, R * 1.4, R * 1.4]) && Math.hypot(...e.mid) > 0.2) {
        set(k, sum(e.mid, e.on, s.at - R * 1.55), e.on, [1, 0, 0], () => k.lathe([[R * 0.9, -R * 0.75], [R * 1.22, -R * 0.7], [R * 1.22, R * 0.1], [R * 1.42, R * 0.15], [R * 1.42, R * 0.6]], COLLAR, { seg: 14, sharp: 0.9 }));
        continue;
      }
    }
    const rim = e.rim.flatMap((p, i) => [0, 1 / 3, 2 / 3].map(t => sum(p, sum(e.rim[(i + 1) % e.rim.length], p, -1), t))),
      open = rim.filter(p => s.before(p.map((v, i) => v + e.on[i] * 0.0025 + (v - e.mid[i]) * 0.02), 0.0004) < 0);
    if (open.length < rim.length / 9) continue;
    // (a limb's rounded end is as long as 0.56 of its thickness)
    const R = e.kind === 'limb' && e.back ? e.back / 0.56 : e.rim.reduce((a, p) => a + Math.hypot(...sum(p, e.mid, -1)), 0) / e.rim.length,
      m = madeOf(own, e.v0),
      wire = e.kind === 'tube',
      to = s.closest(e.mid, wire ? BEND : e.kind === 'strap' ? 0.02 : FOOT + (e.kind === 'limb' ? R : 0), t => {
        const v = own.idx[t * 3];
        return (v < e.v0 || v >= e.v1) && !((wire || e.kind === 'strap') && cable[v]);
      });
    if (!to) continue;
    const way = sum(to.at, e.mid, -1),
      far = Math.hypot(...way),
      dir = far > 0.0015 ? one(way) : e.on;
    if (wire) {
      if (far < R * 1.6) {
        set(k, sum(e.mid, e.on, R * 0.3), e.on, [1, 0, 0], () => k.cyl(R * 1.55, R * 1.55, Math.max(0.008, R * 1.5), COLLAR, 14));
        if (far > 0.002) k.tube([sum(e.mid, e.on, R * 0.2), sum(to.at, dir, 0.003)], R * 1.2, COLLAR);
      } else {
        const bend = sum(sum(e.mid, e.on, Math.min(far * 0.5, R * 2.2)), dir, far * 0.3);
        // (a coupling where the two lengths meet)
        set(k, sum(e.mid, e.on, -R * 0.2), e.on, [1, 0, 0], () => k.cyl(R * 1.35, R * 1.35, R * 2.6, COLLAR, 14));
        k.tube([sum(e.mid, e.on, -0.004), bend, sum(to.at, dir, 0.002)], R, m);
        set(k, sum(to.at, dir, -0.003), sum(to.at, bend, -1), [1, 0, 0], () => k.cyl(R * 1.7, R * 1.7, 0.012, COLLAR, 14));
      }
    } else if (e.kind === 'limb') {
      limb(k, [sum(e.mid, e.on, -R * 0.4 - e.back), sum(e.mid, sum(e.on, dir), 0.3 * far), sum(to.at, dir, 0.012 + R * 0.4)], [R * 1.08, R * 1.12, R * 1.35], m, { rough: 0.04, seg: 12 });
    } else {
      // (how wide it is, two ways)
      const wide = e.rim.map(p => sum(p, e.mid, -1)).reduce((a, p) => (Math.hypot(...p) > Math.hypot(...a) ? p : a)),
        long = Math.max(...e.rim.map((p, i) => Math.hypot(...sum(e.rim[(i + 1) % e.rim.length], p, -1)))),
        side = e.rim.map((p, i) => sum(e.rim[(i + 1) % e.rim.length], p, -1)).find(p => Math.hypot(...p) === long) || wide,
        x = one(side),
        z = across(x, e.on),
        half = q => Math.max(...e.rim.map(p => Math.abs(dot3(sum(p, e.mid, -1), q)))) * 1.14 + 0.0015,
        lat = [x, z].map(q => dot3(way, q)),
        [hx, hz] = [half(x), half(z)],
        // (no further to the side than it has to go)
        off = lat.map((l, i) => Math.sign(l) * Math.max(0, Math.abs(l) - [hx, hz][i] + 0.003)),
        up = Math.max(0.006, dot3(way, e.on) + 0.003),
        c = [x, z].reduce((a, q, i) => sum(a, q, off[i] / 2), sum(e.mid, e.on, (up - 0.008) / 2));
      if (hides(k, c, [x, e.on, z], [hx + Math.abs(off[0]) / 2, (up + 0.008) / 2, hz + Math.abs(off[1]) / 2])) continue;
      set(k, c, e.on, x, () => k.box(hx * 2 + Math.abs(off[0]), up + 0.008, hz * 2 + Math.abs(off[1]), m, e.kind === 'strap' ? 0.001 : 0.003));
    }
  }
}
// The edges of sheets that end in the open, with more of the cabin behind them.
function roll(k, s) {
  const other = (v0, v1) => t => k.inside.idx[t * 3] < v0 || k.inside.idx[t * 3] >= v1;
  for (const { rim, v0, v1 } of k.sheets.filter(w => w.shape === k.inside)) {
    const mid = rim.reduce((a, p) => sum(a, p, 0.25), [0, 0, 0]),
      ok = other(v0, v1);
    rim.forEach((a, i) => {
      const b = rim[(i + 1) % 4],
        l = Math.hypot(...sum(b, a, -1)),
        n = Math.ceil(l / 0.015),
        d = one(sum(b, a, -1)),
        away = sum(sum(sum(a, b), mid, -2), d, -dot3(sum(sum(a, b), mid, -2), d)),
        out = one(away),
        at = j => sum(a, sum(b, a, -1), j / n);
      if (l < 0.03) return;
      const open = Array.from({ length: n }, (_, j) => {
        const p = at(j + 0.5);
        return Math.abs(Math.atan2(p[0], -p[2])) < 2.6 && s.near(p, TOUCH, ok) < 0 && s.before(p, 0.0006, -1) < 0 && s.before(sum(p, out, 0.006).map(v => v * 40), 0.0006, -1) >= 0;
      });
      // (the whole of the edge, so that the bead stops where the sheet does)
      const free = open.reduce((m, o) => (o ? [m[0] + 1, Math.max(m[1], m[0] + 1)] : [0, m[1]]), [0, 0])[1];
      if ((free * l) / n > 0.025) k.beam([a, b], 0.007, 0.007, madeOf(k.inside, v0), { to: mid, r: 0.002 });
    });
  }
}

// ---------------------------------------------------------------- triangles in boxes in boxes

// `parts`: { shape, from, to, id }, a run of a shape's index each; `id` is what its triangles are known by.
export class Solid {
  constructor(parts) {
    const n = parts.reduce((a, p) => a + (p.to - p.from) / 3, 0);
    this.v = new Float64Array(n * 9);
    this.part = new Int32Array(n);
    let t = 0;
    for (const p of parts)
      for (let i = p.from; i < p.to; i += 3, t++) {
        for (let c = 0; c < 3; c++) for (let q = 0; q < 3; q++) this.v[t * 9 + c * 3 + q] = p.shape.pos[p.shape.idx[i + c] * 3 + q];
        this.part[t] = p.id;
      }
    this.order = Uint32Array.from({ length: n }, (_, i) => i);
    this.nodes = []; // [min x3, max x3, from, to, left, right]
    this.mid = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) this.mid[i * 3 + q] = (this.v[i * 9 + q] + this.v[i * 9 + 3 + q] + this.v[i * 9 + 6 + q]) / 3;
    this.split(0, n);
  }
  split(from, to) {
    const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9, from, to, -1, -1],
      id = this.nodes.push(b) - 1;
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let i = from; i < to; i++) {
      const t = this.order[i] * 9;
      for (let c = 0; c < 9; c += 3) {
        const x = this.v[t + c],
          y = this.v[t + c + 1],
          z = this.v[t + c + 2];
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        if (z < z0) z0 = z;
        if (z > z1) z1 = z;
      }
    }
    (b[0] = x0), (b[1] = y0), (b[2] = z0), (b[3] = x1), (b[4] = y1), (b[5] = z1);
    if (to - from <= 6) return id;
    const s = [0, 1, 2].map(q => b[q + 3] - b[q]),
      ax = s.indexOf(Math.max(...s)),
      cut = (b[ax] + b[ax + 3]) / 2,
      o = this.order;
    let i = from,
      j = to - 1;
    while (i <= j) {
      if (this.mid[o[i] * 3 + ax] < cut) i++;
      else ([o[i], o[j]] = [o[j], o[i]]), j--;
    }
    if (i === from || i === to) {
      o.subarray(from, to).sort((p, q) => this.mid[p * 3 + ax] - this.mid[q * 3 + ax]);
      i = (from + to) >> 1;
    }
    b[8] = this.split(from, i);
    b[9] = this.split(i, to);
    return id;
  }
  // What the eye meets first towards `p`, before it: the part's id, or -1.
  before(p, short = 0.0006, not = -1) {
    const [x, y, z] = p,
      l = Math.hypot(x, y, z);
    return this.cast(0, 0, 0, [x / l, y / l, z / l], 0.01, l - short, not, null);
  }
  // How far from a point the way `d` it is to a part for which `ok(part)`, up to `far`.
  along([x, y, z], d, far, ok) {
    return this.cast(x, y, z, d, 0, far, -1, ok) < 0 ? far : this.at;
  }
  cast(X, Y, Z, d, from, to, not, ok) {
    const [dx, dy, dz] = d,
      ix = 1 / (dx || 1e-12),
      iy = 1 / (dy || 1e-12),
      iz = 1 / (dz || 1e-12),
      stack = [0],
      v = this.v;
    let best = to,
      hit = -1;
    while (stack.length) {
      const b = this.nodes[stack.pop()];
      const sx = (b[0] - X) * ix, ex0 = (b[3] - X) * ix,
        sy = (b[1] - Y) * iy, ey0 = (b[4] - Y) * iy,
        sz = (b[2] - Z) * iz, ez0 = (b[5] - Z) * iz;
      if (Math.max(0, Math.min(sx, ex0), Math.min(sy, ey0), Math.min(sz, ez0)) > Math.min(best, Math.max(sx, ex0), Math.max(sy, ey0), Math.max(sz, ez0)) + 1e-9) continue;
      if (b[8] >= 0) {
        stack.push(b[8], b[9]);
        continue;
      }
      for (let i = b[6]; i < b[7]; i++) {
        const t = this.order[i],
          o = t * 9;
        if (this.part[t] === not || (ok && !ok(this.part[t]))) continue;
        const ax = v[o] - X, ay = v[o + 1] - Y, az = v[o + 2] - Z,
          ex = v[o + 3] - v[o], ey = v[o + 4] - v[o + 1], ez = v[o + 5] - v[o + 2],
          fx = v[o + 6] - v[o], fy = v[o + 7] - v[o + 1], fz = v[o + 8] - v[o + 2],
          px = dy * fz - dz * fy, py = dz * fx - dx * fz, pz = dx * fy - dy * fx,
          det = ex * px + ey * py + ez * pz;
        if (Math.abs(det) < 1e-14) continue;
        const u = -(ax * px + ay * py + az * pz) / det;
        if (u < -1e-6 || u > 1.000001) continue;
        const qx = -(ay * ez - az * ey), qy = -(az * ex - ax * ez), qz = -(ax * ey - ay * ex),
          w = (dx * qx + dy * qy + dz * qz) / det;
        if (w < -1e-6 || u + w > 1.000001) continue;
        const k = (fx * qx + fy * qy + fz * qz) / det;
        if (k > from && k < best) (best = k), (hit = this.part[t]), (this.front = det > 0);
      }
    }
    this.at = best;
    return hit;
  }
  // The nearest place no further than `far` from `p` on a part for which `ok(part)`: { at, d }, or null.
  closest(p, far, ok) {
    const [x, y, z] = p,
      stack = [0];
    let f2 = far * far,
      best = null;
    while (stack.length) {
      const b = this.nodes[stack.pop()];
      const ex = x < b[0] ? b[0] - x : x > b[3] ? x - b[3] : 0,
        ey = y < b[1] ? b[1] - y : y > b[4] ? y - b[4] : 0,
        ez = z < b[2] ? b[2] - z : z > b[5] ? z - b[5] : 0;
      if (ex * ex + ey * ey + ez * ez > f2) continue;
      if (b[8] >= 0) {
        stack.push(b[8], b[9]);
        continue;
      }
      for (let i = b[6]; i < b[7]; i++) {
        const t = this.order[i];
        if (!ok(this.part[t])) continue;
        const to = [0, 0, 0],
          d = apart(x, y, z, this.v, t * 9, to);
        if (d < f2) (f2 = d), (best = to);
      }
    }
    return best && { at: best, d: Math.sqrt(f2) };
  }
  // The first part no further than `far` from `p` for which `ok(part)`, or -1.
  near(p, far, ok) {
    const [x, y, z] = p,
      stack = [0],
      f2 = far * far;
    while (stack.length) {
      const b = this.nodes[stack.pop()];
      const ex = x < b[0] ? b[0] - x : x > b[3] ? x - b[3] : 0,
        ey = y < b[1] ? b[1] - y : y > b[4] ? y - b[4] : 0,
        ez = z < b[2] ? b[2] - z : z > b[5] ? z - b[5] : 0;
      if (ex * ex + ey * ey + ez * ez > f2) continue;
      if (b[8] >= 0) {
        stack.push(b[8], b[9]);
        continue;
      }
      for (let i = b[6]; i < b[7]; i++) {
        const t = this.order[i];
        if (ok(this.part[t]) && apart(x, y, z, this.v, t * 9) < f2) return this.part[t];
      }
    }
    return -1;
  }
}
// How far `p` is from a triangle, squared; `to` is given the nearest place on it.
function apart(x, y, z, v, o, to = null) {
  const ux = v[o + 3] - v[o], uy = v[o + 4] - v[o + 1], uz = v[o + 5] - v[o + 2],
    wx = v[o + 6] - v[o], wy = v[o + 7] - v[o + 1], wz = v[o + 8] - v[o + 2],
    px = x - v[o], py = y - v[o + 1], pz = z - v[o + 2],
    d1 = ux * px + uy * py + uz * pz, d2 = wx * px + wy * py + wz * pz,
    aa = ux * ux + uy * uy + uz * uz, bb = wx * wx + wy * wy + wz * wz, c = ux * wx + uy * wy + uz * wz,
    det = aa * bb - c * c;
  let s = det > 1e-18 ? (bb * d1 - c * d2) / det : -1,
    t = det > 1e-18 ? (aa * d2 - c * d1) / det : -1,
    best = 1e9;
  const inside = !(s < 0 || t < 0 || s + t > 1);
  // (or on its rim: the nearest of the three sides)
  for (let i = 0; i < (inside ? 1 : 3); i++) {
    if (!inside) {
      if (i === 0) (s = cl(d1 / aa)), (t = 0);
      else if (i === 1) (s = 0), (t = cl(d2 / bb));
      else (t = cl((d2 - d1 + aa - c) / (aa + bb - 2 * c))), (s = 1 - t);
    }
    const X = px - ux * s - wx * t, Y = py - uy * s - wy * t, Z = pz - uz * s - wz * t,
      l = X * X + Y * Y + Z * Z;
    if (inside || l < best) {
      best = l;
      if (to) (to[0] = x - X), (to[1] = y - Y), (to[2] = z - Z);
    }
  }
  return best;
}
const cl = q => Math.max(0, Math.min(1, q || 0));
