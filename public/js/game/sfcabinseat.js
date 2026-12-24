// The last touch on a cabin's parts (Kit, sfcockpitkit.js), before its shade: whatever was set a finger's width off the wall
// it hangs on is pushed back to it, along the line he sees it by, so that it looks the same from the seat; and a post, cable
// or strap that stops short of what is right behind its end is drawn out to it. What stops further off than that, or in the
// wrong place, is a fault to mend where it is made (tools/test-sf-cabins.mjs finds it).

const TOUCH = 0.003, // how near one part is to another that holds it, metres
  PUSH = 0.07, // as far as a part is pushed back
  DRAW = 0.06; // and an end drawn out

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
  for (let pass = 0, moved = 1; moved && pass < 3; pass++) {
    moved = 0;
    for (const u of parts) {
      const other = t => t * 3 < u.i0 || t * 3 >= u.i1,
        n = u.i1 - u.i0,
        step = Math.max(1, Math.floor(n / 600)),
        pts = [];
      for (let i = u.i0; i < u.i1; i += step) {
        const q = own.idx[i] * 3;
        pts.push([P[q], P[q + 1], P[q + 2]]);
      }
      if (pts.some(p => s.near(p, TOUCH, other) >= 0)) continue;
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
    }
    if (moved) s = solid();
  }
  for (const e of k.ends) {
    if (e.shape !== own) continue;
    const rim = e.rim.length > 4 ? e.rim.filter((_, i) => i % 2 === 0) : e.rim,
      open = rim.filter(p => s.before(p.map((v, i) => v + e.on[i] * 0.0025 + (v - e.mid[i]) * 0.02), 0.0004) < 0);
    if (!open.length) continue;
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
    for (let i = from; i < to; i++) {
      const t = this.order[i] * 9;
      for (let c = 0; c < 9; c++) {
        const x = this.v[t + c],
          q = c % 3;
        if (x < b[q]) b[q] = x;
        if (x > b[q + 3]) b[q + 3] = x;
      }
    }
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
    const l = Math.hypot(...p);
    return this.cast(0, 0, 0, p.map(x => x / l), 0.01, l - short, not, null);
  }
  // How far from a point the way `d` it is to a part for which `ok(part)`, up to `far`.
  along([x, y, z], d, far, ok) {
    return this.cast(x, y, z, d, 0, far, -1, ok) < 0 ? far : this.at;
  }
  cast(X, Y, Z, d, from, to, not, ok) {
    const o3 = [X, Y, Z],
      inv = d.map(x => 1 / (x || 1e-12)),
      stack = [0],
      v = this.v;
    let best = to,
      hit = -1;
    while (stack.length) {
      const b = this.nodes[stack.pop()];
      let a = 0,
        z = best;
      for (let q = 0; q < 3; q++) {
        const s = (b[q] - o3[q]) * inv[q],
          e = (b[q + 3] - o3[q]) * inv[q];
        a = Math.max(a, Math.min(s, e));
        z = Math.min(z, Math.max(s, e));
      }
      if (a > z + 1e-9) continue;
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
          px = d[1] * fz - d[2] * fy, py = d[2] * fx - d[0] * fz, pz = d[0] * fy - d[1] * fx,
          det = ex * px + ey * py + ez * pz;
        if (Math.abs(det) < 1e-14) continue;
        const u = -(ax * px + ay * py + az * pz) / det;
        if (u < -1e-6 || u > 1.000001) continue;
        const qx = -(ay * ez - az * ey), qy = -(az * ex - ax * ez), qz = -(ax * ey - ay * ex),
          w = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
        if (w < -1e-6 || u + w > 1.000001) continue;
        const k = (fx * qx + fy * qy + fz * qz) / det;
        if (k > from && k < best) (best = k), (hit = this.part[t]);
      }
    }
    this.at = best;
    return hit;
  }
  // The first part no further than `far` from `p` for which `ok(part)`, or -1.
  near(p, far, ok) {
    const stack = [0],
      f2 = far * far;
    while (stack.length) {
      const b = this.nodes[stack.pop()];
      let g = 0;
      for (let q = 0; q < 3; q++) {
        const e = p[q] < b[q] ? b[q] - p[q] : p[q] > b[q + 3] ? p[q] - b[q + 3] : 0;
        g += e * e;
      }
      if (g > f2) continue;
      if (b[8] >= 0) {
        stack.push(b[8], b[9]);
        continue;
      }
      for (let i = b[6]; i < b[7]; i++) {
        const t = this.order[i];
        if (ok(this.part[t]) && apart(p, this.v, t * 9) < f2) return this.part[t];
      }
    }
    return -1;
  }
}
// How far `p` is from a triangle, squared.
function apart([x, y, z], v, o) {
  const ab = [v[o + 3] - v[o], v[o + 4] - v[o + 1], v[o + 5] - v[o + 2]],
    ac = [v[o + 6] - v[o], v[o + 7] - v[o + 1], v[o + 8] - v[o + 2]],
    ap = [x - v[o], y - v[o + 1], z - v[o + 2]],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    d1 = dot(ab, ap), d2 = dot(ac, ap), aa = dot(ab, ab), bb = dot(ac, ac), c = dot(ab, ac),
    det = aa * bb - c * c;
  let s = det > 1e-18 ? (bb * d1 - c * d2) / det : -1,
    t = det > 1e-18 ? (aa * d2 - c * d1) / det : -1;
  if (s < 0 || t < 0 || s + t > 1) {
    // on its rim: the nearest of the three sides
    let best = 1e9;
    const cl = q => Math.max(0, Math.min(1, q || 0)),
      at = (a, b) => {
        const r = [ap[0] - ab[0] * a - ac[0] * b, ap[1] - ab[1] * a - ac[1] * b, ap[2] - ab[2] * a - ac[2] * b];
        best = Math.min(best, dot(r, r));
      };
    at(cl(d1 / aa), 0);
    at(0, cl(d2 / bb));
    const k = cl((d2 - d1 + aa - c) / (aa + bb - 2 * c));
    at(1 - k, k);
    return best;
  }
  const r = [ap[0] - ab[0] * s - ac[0] * t, ap[1] - ab[1] * s - ac[1] * t, ap[2] - ab[2] * s - ac[2] * t];
  return dot(r, r);
}
