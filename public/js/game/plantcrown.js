// The crown of a tree or bush, made anew from where its model has leaves. A model of the game hangs a few large cards with a
// picture of a whole bough on each: from close by a flat, blurred board, from any way off a sheet lit alike all over. Here
// the room those cards take up is filled with masses of leaves, each mass a ball of many small sprigs (plantsprig.js), and
// every sprig knows how much of the light from each side the other masses let through to it: the crown has a sunny and a
// shaded side, dark between its masses, and light at their tops.
// Numbers in, numbers out: no three.js, no page, so a worker or a test can make one.

const CELLS = 30; // the room its leaves take up is measured in this many steps across
const GOLDEN = 2.399963;

// How a kind of plant is filled: `lobes` masses, each this share of the crown's half width in size, of `sprigs` each.
export const CROWN = {
  tree: { lobes: 44, size: 0.31, sprigs: 14, sprig: 1.4, close: 0.45 },
  bush: { lobes: 9, size: 0.42, sprigs: 11, sprig: 1.4, close: 0.4 }
};

const randomOf = seed => {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// The room taken up by `points` ([x, y, z, how much leaf] in a row), with gaps narrower than `close` (a share of its half
// width) filled: { at(x, y, z) (is it within), deep(x, y, z) (how far from the outside, in units), ... }.
export function roomOf(points, close) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < points.length; i += 4)
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], points[i + k]);
      hi[k] = Math.max(hi[k], points[i + k]);
    }
  const half = Math.max(hi[0] - lo[0], hi[1] - lo[1]) / 2,
    cell = Math.max(half * 2, hi[2] - lo[2]) / CELLS || 1,
    r = Math.max(1, Math.round((half * close) / cell)),
    n = [0, 1, 2].map(k => Math.ceil((hi[k] - lo[k]) / cell) + 2 * r + 3),
    from = lo.map(v => v - (r + 1) * cell),
    all = n[0] * n[1] * n[2],
    much = new Float32Array(all),
    place = (x, y, z) => {
      const i = Math.floor((x - from[0]) / cell),
        j = Math.floor((y - from[1]) / cell),
        k = Math.floor((z - from[2]) / cell);
      return i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2] ? -1 : (k * n[1] + j) * n[0] + i;
    };
  let sum = 0;
  for (let i = 0; i < points.length; i += 4) {
    const p = place(points[i], points[i + 1], points[i + 2]);
    much[p] += points[i + 3];
    sum += points[i + 3];
  }
  // (a cell with hardly a leaf in it is a stray tip)
  const some = much.filter(v => v > 0).sort(),
    least = (some[some.length >> 2] || 0) * 0.5,
    full = new Uint8Array(all);
  for (let i = 0; i < all; i++) full[i] = much[i] > least ? 1 : 0;
  // how far (in cells, squared) each place is from the nearest where `is` holds
  const reach = is => {
    const d = new Float32Array(all);
    for (let i = 0; i < all; i++) d[i] = is(i) ? 0 : 1e9;
    const line = new Float32Array(Math.max(...n));
    for (const [step, count, a, b] of [
      [1, n[0], [n[0], n[1]], [n[0] * n[1], n[2]]],
      [n[0], n[1], [1, n[0]], [n[0] * n[1], n[2]]],
      [n[0] * n[1], n[2], [1, n[0]], [n[0], n[1]]]
    ])
      for (let u = 0; u < a[1]; u++)
        for (let v = 0; v < b[1]; v++) {
          const o = u * a[0] + v * b[0];
          for (let i = 0; i < count; i++) line[i] = d[o + i * step];
          for (let i = 0; i < count; i++) {
            let best = line[i];
            for (let q = 1; q * q < best && q < count; q++) {
              if (i >= q) best = Math.min(best, line[i - q] + q * q);
              if (i + q < count) best = Math.min(best, line[i + q] + q * q);
            }
            d[o + i * step] = best;
          }
        }
    return d;
  };
  const near = reach(i => full[i]),
    wide = near.map(v => (v <= r * r ? 1 : 0)),
    back = reach(i => !wide[i]),
    room = back.map(v => (v > r * r ? 1 : 0)),
    deep = reach(i => !room[i]);
  return { from, cell, n, half, lo, hi, room, place, at: (x, y, z) => room[place(x, y, z)] === 1, deep: (x, y, z) => Math.sqrt(deep[place(x, y, z)] || 0) * cell };
}

// Where the masses of leaves of a crown are: [{ x, y, z, r }], spread evenly over its outside, some within.
function lobesOf(room, look, rnd) {
  const { from, cell, n, half } = room,
    size = half * look.size,
    open = [];
  for (let i = 0; i < room.room.length; i++)
    if (room.room[i]) {
      const x = from[0] + ((i % n[0]) + rnd()) * cell,
        y = from[1] + ((Math.floor(i / n[0]) % n[1]) + rnd()) * cell,
        z = from[2] + (Math.floor(i / (n[0] * n[1])) + rnd()) * cell;
      open.push([x, y, z, room.deep(x, y, z)]);
    }
  if (!open.length) return [];
  // (a mass does not stick out: its middle is about half its size within)
  const fit = ([, , , d]) => Math.abs(d - size * 0.7) / size,
    out = [];
  let best = open.reduce((a, b) => (fit(b) < fit(a) ? b : a));
  const far = new Float32Array(open.length).fill(Infinity);
  // (a tall or spreading crown has more of them than a round one, so all of it is filled)
  const many = Math.max(3, Math.min(look.lobes * 2, Math.round((look.lobes * open.length * cell ** 3) / (2.2 * half ** 3)) || 3));
  while (out.length < many) {
    const r = size * (0.78 + 0.5 * rnd());
    out.push({ x: best[0], y: best[1], z: best[2], r });
    let score = -1;
    open.forEach((p, i) => {
      far[i] = Math.min(far[i], Math.hypot(p[0] - last(out).x, p[1] - last(out).y, (p[2] - last(out).z) * 1.15));
      const s = far[i] * (1 - 0.55 * Math.min(1, fit(p)));
      if (s > score) {
        score = s;
        best = p;
      }
    });
    if (score < size * 0.42) break;
  }
  return joined(out);
}

// The same masses, each near enough to the next for the crown to hang together: one by itself was a ball in the air.
function joined(lobes) {
  const mid = ['x', 'y', 'z'].map(k => lobes.reduce((s, l) => s + l[k], 0) / lobes.length),
    left = lobes.slice().sort((a, b) => Math.hypot(a.x - mid[0], a.y - mid[1], a.z - mid[2]) - Math.hypot(b.x - mid[0], b.y - mid[1], b.z - mid[2])),
    held = [left.shift()];
  while (left.length) {
    let gap = Infinity,
      next = 0,
      to = null;
    left.forEach((l, i) => {
      for (const h of held) {
        const d = Math.hypot(l.x - h.x, l.y - h.y, l.z - h.z) - 0.72 * (l.r + h.r);
        if (d < gap) [gap, next, to] = [d, i, h];
      }
    });
    const [l] = left.splice(next, 1);
    if (gap > 0) {
      const d = Math.hypot(l.x - to.x, l.y - to.y, l.z - to.z);
      for (const k of ['x', 'y', 'z']) l[k] += ((to[k] - l[k]) * gap) / d;
    }
    held.push(l);
  }
  return held;
}
const last = list => list[list.length - 1];

const INSIDE = 0.68; // how far of the way to the middle of its mass a limb goes: its end is hidden by the leaves
// Limbs that carry the masses: from the nearest of its wood (`wood`: edges as [x, y, z, x, y, z] in a row) to the middle of each
// that has none through it: [{ from, to, wide }].
export function limbsOf(lobes, wood, wide) {
  const out = [];
  for (const l of lobes) {
    let best = Infinity,
      from = null;
    for (let i = 0; i < wood.length; i += 6) {
      const e = [0, 1, 2].map(k => wood[i + 3 + k] - wood[i + k]),
        s = Math.max(0, Math.min(1, ((l.x - wood[i]) * e[0] + (l.y - wood[i + 1]) * e[1] + (l.z - wood[i + 2]) * e[2]) / (e[0] ** 2 + e[1] ** 2 + e[2] ** 2 || 1))),
        p = [0, 1, 2].map(k => wood[i + k] + e[k] * s),
        // (it comes from lower down, as a limb grows up)
        d = Math.hypot(l.x - p[0], l.y - p[1], (l.z - p[2]) * (p[2] > l.z ? 3 : 0.8));
      if (d < best) [best, from] = [d, p];
    }
    if (from && best > l.r * 0.5) out.push({ from, to: [l.x, l.y, l.z].map((v, k) => from[k] + (v - from[k]) * INSIDE), wide: Math.min(wide * 0.6, best * 0.04) });
  }
  return out;
}

// How much light comes through `lobes` to (x, y, z) from the way (a, b, c), 0 to 1. `own`: the mass it is of.
function through(lobes, x, y, z, a, b, c, own) {
  let way = 0;
  for (const l of lobes) {
    const dx = l.x - x,
      dy = l.y - y,
      dz = l.z - z,
      t = dx * a + dy * b + dz * c,
      d2 = dx * dx + dy * dy + dz * dz - t * t,
      r2 = l.r * l.r * 0.85;
    if (d2 >= r2) continue;
    const h = Math.sqrt(r2 - d2),
      len = Math.max(0, t + h) - Math.max(0, t - h);
    way += ((l === own ? 0.75 : 1) * len) / l.r;
  }
  return Math.exp(-1.15 * way);
}
const WAYS = Array.from({ length: 26 }, (_, i) => {
  const z = 1 - (2 * i + 1) / 26,
    r = Math.sqrt(1 - z * z);
  return [r * Math.cos(i * GOLDEN), r * Math.sin(i * GOLDEN), z];
});
// The light at a place from every way as four numbers: the mean of it, and which way more of it comes from.
export function lightAt(lobes, x, y, z, own) {
  const out = [0, 0, 0, 0];
  for (const [a, b, c] of WAYS) {
    const t = through(lobes, x, y, z, a, b, c, own);
    out[0] += (3 * t * a) / WAYS.length;
    out[1] += (3 * t * b) / WAYS.length;
    out[2] += (3 * t * c) / WAYS.length;
    out[3] += t / WAYS.length;
  }
  return out;
}

// The crown that fills the room of `points`: `count` sprigs, each four corners, as plain lists: position (3), normal (3), uv
// (2), middle (3, its sprig's), light (4), phase (1) for each corner, and rank (1, 0 to 1): from far off those of a low rank
// are enough. The most telling come first. Null where there is no room to speak of.
export function crownOf(points, kind = 'tree', { seed = 1, much = 1 } = {}) {
  const look = CROWN[kind],
    room = roomOf(points, look.close);
  if (!(room.half > 0)) return null;
  const rnd = randomOf(seed),
    lobes = lobesOf(room, look, rnd);
  if (!lobes.length) return null;
  const mid = [0, 1, 2].map(k => (room.lo[k] + room.hi[k]) / 2),
    sprigs = [];
  lobes.forEach((l, k) => {
    const many = Math.max(4, Math.round(look.sprigs * much)),
      turn = rnd() * 6.28;
    for (let i = 0; i < many; i++) {
      const w = 1 - (2 * i + 1) / many,
        q = Math.sqrt(1 - w * w),
        dir = [q * Math.cos(i * GOLDEN + turn), q * Math.sin(i * GOLDEN + turn), w],
        // (some stand out of it: a mass is no ball)
        out = l.r * (0.5 + 0.4 * rnd() + 0.3 * rnd() ** 3),
        p = [l.x + dir[0] * out, l.y + dir[1] * out, l.z + dir[2] * out * 0.85];
      // (none within another mass, where nobody sees it, and none under the crown's own foot)
      if (lobes.some(o => o !== l && Math.hypot(o.x - p[0], o.y - p[1], o.z - p[2]) < o.r * 0.62)) continue;
      if (p[2] < room.lo[2]) continue;
      sprigs.push({ p, dir, l, k, r: l.r * look.sprig * (0.8 + 0.4 * rnd()), phase: rnd(), part: Math.floor(rnd() * 4), order: rnd() });
    }
  });
  sprigs.sort((a, b) => a.order - b.order);
  const n = sprigs.length,
    position = new Float32Array(n * 12),
    normal = new Float32Array(n * 12),
    uv = new Float32Array(n * 8),
    middle = new Float32Array(n * 12),
    light = new Float32Array(n * 16),
    more = new Float32Array(n * 8);
  sprigs.forEach(({ p, dir, l, r, phase, part }, i) => {
    // it faces outward, more or less, and hangs a little
    const face = dir.map((v, k) => v + (rnd() - 0.5) * 1.3 + (k === 2 ? 0.25 : 0)),
      f = Math.hypot(...face) || 1;
    for (let k = 0; k < 3; k++) face[k] /= f;
    const spin = rnd() * 6.283,
      side = Math.abs(face[2]) < 0.9 ? [-face[1], face[0], 0] : [1, 0, 0],
      s = Math.hypot(...side),
      up = [(face[1] * side[2] - face[2] * side[1]) / s, (face[2] * side[0] - face[0] * side[2]) / s, (face[0] * side[1] - face[1] * side[0]) / s],
      cos = Math.cos(spin),
      sin = Math.sin(spin),
      U = side.map((v, k) => ((v / s) * cos + up[k] * sin) * r * 0.5),
      V = side.map((v, k) => (-(v / s) * sin + up[k] * cos) * r * 0.5);
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1]
    ].forEach(([a, b], c) => {
      const o = i * 4 + c,
        // (its corners bend back round the mass)
        at = p.map((v, k) => v + U[k] * a + V[k] * b - dir[k] * r * 0.12),
        from = [at[0] - l.x, at[1] - l.y, at[2] - l.z],
        whole = [at[0] - mid[0], at[1] - mid[1], at[2] - mid[2]],
        fl = Math.hypot(...from) || 1,
        wl = Math.hypot(...whole) || 1,
        // (each sprig a little its own way, so light breaks up over a mass)
        nn = from.map((v, k) => (0.75 * v) / fl + (0.6 * whole[k]) / wl + 0.5 * face[k]),
        nl = Math.hypot(...nn) || 1;
      position.set(at, o * 3);
      normal.set(nn.map(v => v / nl), o * 3);
      middle.set(p, o * 3);
      uv.set([((part & 1) + (a + 1) / 2) / 2, ((part >> 1) + (b + 1) / 2) / 2], o * 2);
      light.set(lightAt(lobes, ...at, l), o * 4);
      more.set([phase, i / n], o * 2);
    });
  });
  const index = new Uint16Array(n * 6);
  for (let i = 0; i < n; i++) index.set([0, 1, 2, 0, 2, 3].map(k => i * 4 + k), i * 6);
  return { count: n, position, normal, uv, middle, light, more, index, lobes, room };
}

// Where the trunks of `wood` (its edges, as limbsOf has them) stand: a model may be a whole clump of trees.
export function trunksOf(wood) {
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 2; i < wood.length; i += 3) {
    lo = Math.min(lo, wood[i]);
    hi = Math.max(hi, wood[i]);
  }
  const tall = hi - lo,
    out = [];
  for (let i = 0; i < wood.length; i += 3) {
    if (wood[i + 2] > lo + tall * 0.08) continue;
    const near = out.filter(f => f.at.some(p => Math.hypot(p[0] - wood[i], p[1] - wood[i + 1]) < tall * 0.14));
    if (!near.length) out.push({ at: [[wood[i], wood[i + 1]]] });
    else {
      near[0].at.push([wood[i], wood[i + 1]]);
      for (const f of near.slice(1)) {
        near[0].at.push(...f.at);
        out.splice(out.indexOf(f), 1);
      }
    }
  }
  return out.map(f => [0, 1].map(k => f.at.reduce((s, p) => s + p[k], 0) / f.at.length));
}

// The crowns of all the trees in one model, or of one bush, as one list like crownOf's, with the limbs that carry them.
export function crownsOf(points, wood = [], kind = 'tree', { seed = 1, much = 1 } = {}) {
  const feet = kind === 'tree' ? trunksOf(wood) : [],
    lots = feet.length > 1 ? feet.map(() => []) : [points];
  if (feet.length > 1)
    for (let i = 0; i < points.length; i += 4) {
      let best = Infinity,
        to = 0;
      feet.forEach((f, k) => {
        const d = Math.hypot(points[i] - f[0], points[i + 1] - f[1]);
        if (d < best) [best, to] = [d, k];
      });
      lots[to].push(points[i], points[i + 1], points[i + 2], points[i + 3]);
    }
  const made = lots.map((l, k) => (l.length > 16 ? crownOf(l, kind, { seed: seed + k * 101, much }) : null)).filter(Boolean);
  if (!made.length) return null;
  const count = made.reduce((n, c) => n + c.count, 0),
    out = { count, index: new Uint32Array(count * 6), limbs: [], half: Math.max(...made.map(c => c.room.half)) };
  // (one sprig of each tree in turn, so any first part of the list is all of them, thinner)
  const order = made.flatMap((c, k) => Array.from({ length: c.count }, (_, i) => [i / c.count, k, i])).sort((a, b) => a[0] - b[0]);
  for (const [name, n] of [
    ['position', 12],
    ['normal', 12],
    ['uv', 8],
    ['middle', 12],
    ['light', 16],
    ['more', 8]
  ]) {
    const list = (out[name] = new Float32Array(count * n));
    order.forEach(([, k, i], j) => list.set(made[k][name].subarray(i * n, i * n + n), j * n));
  }
  for (let i = 0; i < count; i++) out.index.set([0, 1, 2, 0, 2, 3].map(k => i * 4 + k), i * 6);
  if (kind === 'tree') out.limbs = made.flatMap(c => limbsOf(c.lobes, wood, c.room.half * 0.035));
  return out;
}
