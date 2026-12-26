// How what stands on the ground of a land map (sflandthings.js, sflandraid.js) meets it. A land map's things were put on
// its own ground; this one is twice the size and shaped anew, so each is measured against it: by the points it stands on,
// a low one lies along the slope, a tall one is let down until none of them hangs in the air, and ground is made level
// for a building, with a floor laid under it. Numbers only, no three.js.

const N = 11;
const kept = new WeakMap();
// The points model shape `shape` (collmesh.js) stands on, in its own units: the lowest of it over each part of its foot,
// as x, y, z, x, ...; `wide`: how far they reach from its middle; `deep`: how far
// under its own floor (a mast's foot).
export function footOf(shape) {
  let f = kept.get(shape);
  if (f) return f;
  const { T, box: b } = shape,
    low = new Map(),
    sx = N / (b[3] - b[0] + 1e-6),
    sy = N / (b[4] - b[1] + 1e-6),
    most = Math.max(0, b[2]) + Math.max(0.6, (b[5] - b[2]) * 0.02);
  for (let i = 0; i < T.length; i += 9) {
    if (Math.min(T[i + 2], T[i + 5], T[i + 8]) > most) continue;
    for (let p = 0; p <= 3; p++)
      for (let q = 0; q <= 3 - p; q++) {
        const u = p / 3,
          v = q / 3,
          w = 1 - u - v,
          x = T[i] * w + T[i + 3] * u + T[i + 6] * v,
          y = T[i + 1] * w + T[i + 4] * u + T[i + 7] * v,
          z = T[i + 2] * w + T[i + 5] * u + T[i + 8] * v,
          k = Math.min(N - 1, ((x - b[0]) * sx) | 0) * N + Math.min(N - 1, ((y - b[1]) * sy) | 0),
          o = low.get(k);
        if (!o || z < o[2]) low.set(k, [x, y, z]);
      }
  }
  const at = [...low.values()].filter(p => p[2] <= most),
    across = k => [Math.min(...at.map(p => p[k])), Math.max(...at.map(p => p[k]))];
  // (`flat`: how far its foot is from flat itself)
  f = { flat: at.length ? Math.max(...at.map(p => p[2])) - Math.min(...at.map(p => p[2])) : 0, box: at.length ? [across(0), across(1)] : null, at: Float32Array.from(at.flat()), wide: at.reduce((m, p) => Math.max(m, Math.hypot(p[0], p[1])), 0), tall: b[5], deep: at.reduce((m, p) => Math.max(m, -p[2]), 0) };
  kept.set(shape, f);
  return f;
}

// The separate stones of `shape`, a rock or a heap of them, or null: the box of each (`lo`, `hi`), and where it lies: the
// height (`bed`) at which it is as good as its whole width, and points about it there (`ring`).
const heaps = new WeakMap();
export function stonesOf(shape) {
  if (heaps.has(shape)) return heaps.get(shape);
  heaps.set(shape, null);
  const { T, box: b } = shape,
    n = T.length / 9;
  if (n < 4 || n > 6000) return null;
  // (triangles with a corner in common are one stone)
  const up = Int32Array.from({ length: n }, (_, i) => i),
    top = i => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    },
    corners = new Map(),
    k = 4000 / Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
  for (let i = 0; i < n * 3; i++) {
    const key = Math.round((T[i * 3] - b[0]) * k) * 67108864 + Math.round((T[i * 3 + 1] - b[1]) * k) * 8192 + Math.round((T[i * 3 + 2] - b[2]) * k),
      t = (i / 3) | 0,
      q = corners.get(key);
    if (q === undefined) corners.set(key, t);
    else up[top(t)] = top(q);
  }
  const all = new Map();
  for (let i = 0; i < n * 3; i++) {
    const r = top((i / 3) | 0);
    if (!all.has(r)) all.set(r, []);
    all.get(r).push(T.subarray(i * 3, i * 3 + 3));
  }
  let list = [...all.values()].map(P => {
    P.sort((p, q) => p[2] - q[2]);
    const lo = [0, 1, 2].map(e => P.reduce((m, p) => Math.min(m, p[e]), Infinity)),
      hi = [0, 1, 2].map(e => P.reduce((m, p) => Math.max(m, p[e]), -Infinity)),
      l = [Infinity, Infinity],
      h = [-Infinity, -Infinity];
    let i = 0;
    for (; i < P.length; i++) {
      for (const e of [0, 1]) {
        l[e] = Math.min(l[e], P[i][e]);
        h[e] = Math.max(h[e], P[i][e]);
      }
      if ([0, 1].every(e => h[e] - l[e] >= 0.6 * (hi[e] - lo[e]))) break;
    }
    const bed = Math.min(P[Math.min(i, P.length - 1)][2], lo[2] + 0.35 * (hi[2] - lo[2]));
    return { lo, hi, bed, ring: P.filter(p => p[2] <= bed + 1e-3).map(p => [p[0], p[1], bed]) };
  });
  // (nor a flake, which is no stone, nor one that lies on another)
  list = list.filter(c => Math.min(...c.hi.map((v, e) => v - c.lo[e])) > 0.12 * Math.max(...c.hi.map((v, e) => v - c.lo[e])));
  list = list.filter(c => {
    const [x, y] = c.ring[0];
    return !list.some(q => q !== c && q.lo[2] < c.lo[2] - 0.1 && q.hi[2] > c.lo[2] - 0.05 * (b[5] - b[2]) && [x, y].every((v, e) => Math.abs(v - (q.lo[e] + q.hi[e]) / 2) < 0.4 * (q.hi[e] - q.lo[e])));
  });
  if (!list.length || list.length > 60) return null;
  heaps.set(shape, list);
  return list;
}
// Has rock `shape` lie on all its stones, each in the ground as far as it is thin underneath: they stood on their lowest
// corners, and those of a heap that are higher than the rest hung in the air.
const laid = new WeakSet();
export function layStones(shape) {
  if (laid.has(shape)) return;
  laid.add(shape);
  const list = stonesOf(shape),
    f = footOf(shape);
  if (!list || !f.at.length) return;
  const beds = list.map(c => c.bed);
  f.at = Float32Array.from(list.flatMap(c => c.ring.flat()));
  f.flat = Math.max(...beds) - Math.min(...beds);
  f.apart = list.length;
}

const reach = new WeakMap();
// How far shape `shape` reaches from its middle, up and across, but for a stray piece or two of it: all but the farthest
// 1 part in 200 of its surface.
export function wholeOf(shape) {
  let r = reach.get(shape);
  if (r !== undefined) return r;
  const { T } = shape,
    all = [];
  let whole = 0;
  for (let i = 0; i < T.length; i += 9) {
    const ax = T[i + 3] - T[i],
      ay = T[i + 4] - T[i + 1],
      az = T[i + 5] - T[i + 2],
      bx = T[i + 6] - T[i],
      by = T[i + 7] - T[i + 1],
      bz = T[i + 8] - T[i + 2],
      area = Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
    let far = 0;
    for (let k = i; k < i + 9; k += 3) far = Math.max(far, Math.hypot(T[k], T[k + 1], Math.max(0, T[k + 2])));
    all.push([far, area]);
    whole += area;
  }
  all.sort((a, b) => b[0] - a[0]);
  let left = whole / 200,
    n = 0;
  while (n < all.length - 1 && (left -= all[n][1]) > 0) n++;
  reach.set(shape, (r = all.length ? all[n][0] : 0));
  return r;
}

// How `shape`, placed by matrix `m` (column by column), meets `land`: the most any of its foot is over the ground
// (`gap`), and the most the ground is over any of it (`sunk`). Ground lower than `least` counts as that high (`wet`: there is
// some).
export function fitOf(land, shape, m, least = -Infinity) {
  const { at } = footOf(shape),
    under = land.groundAt || land.heightAt;
  let gap = -Infinity,
    sunk = -Infinity,
    wet = false;
  for (let i = 0; i < at.length; i += 3) {
    const x = at[i],
      y = at[i + 1],
      z = at[i + 2],
      g = under(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13]),
      d = m[2] * x + m[6] * y + m[10] * z + m[14] - Math.max(g, least);
    if (g < least) wet = true;
    if (d > gap) gap = d;
    if (-d > sunk) sunk = -d;
  }
  return { gap, sunk, wet };
}

// `shape` as seen from above: the middles of the squares it covers, of 128 across the longer side of it, [x, y, z, ...] (z: the
// height of the last of it found there).
const PLAN = 128,
  plans = new WeakMap();
function planOf(shape) {
  let plan = plans.get(shape);
  if (plan) return plan;
  const { T, box: b } = shape,
    d = Math.max(b[3] - b[0], b[4] - b[1], 1e-3) / PLAN,
    cells = new Map();
  for (let i = 0; i < T.length; i += 9) {
    const [x, y, z, X, Y, Z, U, V, W] = T.subarray(i, i + 9),
      n = Math.min(PLAN, Math.ceil(Math.max(Math.hypot(X - x, Y - y), Math.hypot(U - x, V - y), Math.hypot(U - X, V - Y)) / d) || 1);
    for (let u = 0; u <= n; u++)
      for (let v = 0; v <= n - u; v++) {
        const s = u / n,
          t = v / n;
        cells.set(Math.floor((x + (X - x) * s + (U - x) * t - b[0]) / d) * (PLAN + 2) + Math.floor((y + (Y - y) * s + (V - y) * t - b[1]) / d), z + (Z - z) * s + (W - z) * t);
      }
  }
  plan = new Float32Array(cells.size * 3);
  let k = 0;
  for (const [c, z] of cells) {
    plan[k++] = b[0] + (Math.floor(c / (PLAN + 2)) + 0.5) * d;
    plan[k++] = b[1] + ((c % (PLAN + 2)) + 0.5) * d;
    plan[k++] = z;
  }
  plans.set(shape, plan);
  return plan;
}

const reachOf = b => Math.hypot(Math.max(-b[0], b[3]), Math.max(-b[1], b[4]));

// Whether any of `shape`, placed by `m`, is within `room` of a building of the raid's (land.footings): of the whole of it, legs,
// roof and all, seen from above.
export function crowdedBy(land, shape, m, room) {
  const far = Math.hypot(reachOf(shape.box), Math.max(-shape.box[2], shape.box[5]) * 0.3) * Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]));
  for (const { m: q, shape: s } of land.footings) {
    const k = Math.hypot(q[0], q[1]),
      dx = m[12] - q[12],
      dy = m[13] - q[13];
    if (Math.hypot(dx, dy) > far + reachOf(s.box) * k + room) continue;
    const c = q[0] / k,
      n = q[1] / k,
      [x0, y0, , x1, y1] = s.box,
      P = planOf(shape);
    for (let i = 0; i < P.length; i += 3) {
      const X = m[0] * P[i] + m[4] * P[i + 1] + m[8] * P[i + 2] + dx,
        Y = m[1] * P[i] + m[5] * P[i + 1] + m[9] * P[i + 2] + dy,
        u = X * c + Y * n,
        v = Y * c - X * n;
      if (u > x0 * k - room && u < x1 * k + room && v > y0 * k - room && v < y1 * k + room) return true;
    }
  }
  return false;
}

// The foot of `shape` placed by `m`: its middle, the way it lies (`c`, `s`) and half its length and width, or null.
export function footBox(shape, m) {
  const { box } = footOf(shape);
  if (!box) return null;
  const [[x0, x1], [y0, y1]] = box,
    k = Math.hypot(m[0], m[1]),
    x = (x0 + x1) / 2,
    y = (y0 + y1) / 2;
  const at = [m[0] * x + m[4] * y + m[12], m[1] * x + m[5] * y + m[13], Math.atan2(m[1], m[0]), ((x1 - x0) / 2) * k, ((y1 - y0) / 2) * Math.hypot(m[4], m[5])];
  return { x: at[0], y: at[1], c: m[0] / k, s: m[1] / k, hu: at[3], hv: at[4] };
}

// The way the ground lies under `shape` placed by `m`: how much it rises along x and along y.
export function lieOf(land, shape, m) {
  const { at, apart: own } = footOf(shape);
  let n = 0,
    X = 0,
    Y = 0,
    Z = 0,
    xx = 0,
    xy = 0,
    yy = 0,
    xz = 0,
    yz = 0;
  for (let i = 0; i < at.length; i += 3) {
    const x = m[0] * at[i] + m[4] * at[i + 1] + m[8] * at[i + 2],
      y = m[1] * at[i] + m[5] * at[i + 1] + m[9] * at[i + 2],
      // (a heap made for a slope lies as that did)
      z = land.heightAt(x + m[12], y + m[13]) - (own ? m[2] * at[i] + m[6] * at[i + 1] + m[10] * at[i + 2] : 0);
    n++;
    X += x;
    Y += y;
    Z += z;
    xx += x * x;
    xy += x * y;
    yy += y * y;
    xz += x * z;
    yz += y * z;
  }
  if (n < 3) return [0, 0];
  xx -= (X * X) / n;
  xy -= (X * Y) / n;
  yy -= (Y * Y) / n;
  xz -= (X * Z) / n;
  yz -= (Y * Z) / n;
  const d = xx * yy - xy * xy;
  // (all its points in one line say nothing of the way across it)
  if (d < 1e-3 * xx * yy + 1e-6) return xx > yy ? [xz / Math.max(1, xx), 0] : [0, yz / Math.max(1, yy)];
  return [(xz * yy - yz * xy) / d, (yz * xx - xz * xy) / d];
}

// Turns the columns `A` of a model's own axes to stand on ground that rises `p` along x and `q` along y.
export function lean(A, p, q) {
  const l = Math.hypot(p, q, 1),
    vx = q / l,
    vy = -p / l,
    c = 1 / l,
    k = 1 / (1 + c),
    // (the turn that takes straight up to the way the ground faces)
    R = [1 - k * vy * vy, k * vx * vy, vy, k * vx * vy, 1 - k * vx * vx, -vx, -vy, vx, c];
  return A.map(a => [R[0] * a[0] + R[1] * a[1] + R[2] * a[2], R[3] * a[0] + R[4] * a[1] + R[5] * a[2], R[6] * a[0] + R[7] * a[1] + R[8] * a[2]]);
}
