// The floors a raid's buildings stand on, as shapes: raised slabs of concrete that follow each building's own foot. Worked
// out from the models, so every page has the same (what stands on one, and what flies into it, goes by them:
// land.deckAt); sflandfloor.js draws them.
export const SLAB = 26; // a floor's outline goes by squares of this side (units; an X-wing is 18 long)
export const THICK = 3; // how high it stands over the ground
export const LOW = 7; // what is no higher than this over the ground is a building's foot
export const ROUND = 24; // the corners of a floor of plates
const ROOM = 15; // how far past the building's foot there is floor at least

// The foot of `shape` (collmesh.js) at `scale` seen from above: `low`, the parts of it at the ground and what they shut in,
// and `all`, everything there is over it, as fields of 0 and 1 with `per` dots a unit and `edge` units to spare all round.
export function footprint(shape, scale, floor, edge, per, sheets = false) {
  const { T } = shape;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  const tris = [],
    flat = [];
  for (let i = 0; i < T.length; i += 9) {
    const t = [];
    for (let k = 0; k < 9; k++) t.push(T[i + k] * scale);
    const foot = Math.min(t[2], t[5], t[8]) < floor + LOW;
    // (a sheet that lies flat on the ground stands on nothing and shades nothing, but is a floor of the model's own)
    if (Math.max(t[2], t[5], t[8]) < floor + 2) {
      if (Math.min(t[2], t[5], t[8]) > floor - 2) flat.push(t);
      continue;
    }
    tris.push([t, foot]);
    if (!foot) continue;
    for (let k = 0; k < 9; k += 3) {
      x0 = Math.min(x0, t[k]);
      x1 = Math.max(x1, t[k]);
      y0 = Math.min(y0, t[k + 1]);
      y1 = Math.max(y1, t[k + 1]);
    }
  }
  if (!(x1 > x0)) return null;
  if (sheets) for (const t of flat) for (let k = 0; k < 9; k += 3) (x0 = Math.min(x0, t[k])), (x1 = Math.max(x1, t[k])), (y0 = Math.min(y0, t[k + 1])), (y1 = Math.max(y1, t[k + 1]));
  x0 -= edge;
  y0 -= edge;
  x1 += edge;
  y1 += edge;
  const w = Math.ceil((x1 - x0) * per),
    h = Math.ceil((y1 - y0) * per),
    low = new Uint8Array(w * h),
    all = new Uint8Array(w * h);
  const dot = (F, x, y) => {
    const i = Math.round(x),
      j = Math.round(y);
    if (i >= 0 && j >= 0 && i < w && j < h) F[j * w + i] = 1;
  };
  const fill = (F, p) => {
    // (its edges too: a wall seen from above is a line)
    for (let k = 0; k < 3; k++) {
      const [ax, ay] = p[k],
        [bx, by] = p[(k + 1) % 3],
        n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))));
      if (n > 4 * (w + h)) return;
      for (let i = 0; i <= n; i++) dot(F, ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n);
    }
    const lo = Math.max(0, Math.ceil(Math.min(p[0][1], p[1][1], p[2][1]))),
      hi = Math.min(h - 1, Math.floor(Math.max(p[0][1], p[1][1], p[2][1])));
    for (let y = lo; y <= hi; y++) {
      let a = Infinity,
        b = -Infinity;
      for (let k = 0; k < 3; k++) {
        const [ax, ay] = p[k],
          [bx, by] = p[(k + 1) % 3];
        if (ay === by || y < Math.min(ay, by) || y > Math.max(ay, by)) continue;
        const x = ax + ((bx - ax) * (y - ay)) / (by - ay);
        a = Math.min(a, x);
        b = Math.max(b, x);
      }
      for (let x = Math.max(0, Math.ceil(a)); x <= Math.min(w - 1, Math.floor(b)); x++) F[y * w + x] = 1;
    }
  };
  // (only what of `t` is no higher than `top`)
  const fillUnder = (F, t, top) => {
    const cut = [];
    for (let k = 0; k < 3; k++) {
      const a = t.slice(k * 3, k * 3 + 3),
        b = t.slice(((k + 1) % 3) * 3, ((k + 1) % 3) * 3 + 3);
      if (a[2] <= top) cut.push(a);
      if (a[2] <= top !== b[2] <= top) {
        const q = (top - a[2]) / (b[2] - a[2]);
        cut.push([a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]);
      }
    }
    const c = cut.map(q => [(q[0] - x0) * per, (q[1] - y0) * per]);
    for (let k = 1; k + 1 < c.length; k++) fill(F, [c[0], c[k], c[k + 1]]);
  };
  for (const [t, foot] of tris) {
    const p = [0, 3, 6].map(k => [(t[k] - x0) * per, (t[k + 1] - y0) * per]);
    fill(all, p);
    // (of a tall wall only what is near the ground counts, which is the same line; of a wide slope only its lower end)
    if (foot && Math.max(t[2], t[5], t[8]) < floor + LOW * 4) fill(low, p);
    else if (foot) fillUnder(low, t, floor + LOW);
  }
  // what the walls shut in is part of it
  const out = new Uint8Array(w * h),
    todo = [];
  const open = i => {
    if (!low[i] && !out[i]) (out[i] = 1), todo.push(i);
  };
  for (let x = 0; x < w; x++) open(x), open((h - 1) * w + x);
  for (let y = 0; y < h; y++) open(y * w), open(y * w + w - 1);
  while (todo.length) {
    const i = todo.pop(),
      x = i % w;
    if (x > 0) open(i - 1);
    if (x < w - 1) open(i + 1);
    if (i >= w) open(i - w);
    if (i < w * (h - 1)) open(i + w);
  }
  for (let i = 0; i < w * h; i++) if (!out[i]) low[i] = 1;
  // (`own`: with the model's own floor)
  const own = sheets ? low.slice() : low;
  if (sheets) for (const t of flat) fill(own, [0, 3, 6].map(k => [(t[k] - x0) * per, (t[k + 1] - y0) * per]));
  // (what is within `up` of the ground, as such a field: all that touches it, of a craft that hovers)
  const touching = up => {
    const F = new Uint8Array(w * h);
    for (const [t, foot] of tris) if (foot) fillUnder(F, t, floor + up);
    return F;
  };
  return { low, all, own, w, h, x0, y0, per, touching };
}

const FIELD = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1]
];
// Which slabs a floor for footprint `f` has: a grid of them over it, no hole or notch a slab wide left in its outline.
function slabsOf(f) {
  // (it was poured in fields of two by two: its outline has no smaller step)
  const nx = 2 * Math.ceil(f.w / f.per / SLAB / 2) + 2,
    ny = 2 * Math.ceil(f.h / f.per / SLAB / 2) + 2,
    ox = f.x0 + (f.w / f.per - nx * SLAB) / 2,
    oy = f.y0 + (f.h / f.per - ny * SLAB) / 2;
  let on = new Uint8Array(nx * ny);
  for (let y = 0; y < f.h; y += 2)
    for (let x = 0; x < f.w; x += 2) {
      if (!f.own[y * f.w + x]) continue;
      const u = f.x0 + x / f.per - ox,
        v = f.y0 + y / f.per - oy;
      for (let j = Math.floor((v - ROOM) / SLAB); j <= Math.floor((v + ROOM) / SLAB); j++) for (let i = Math.floor((u - ROOM) / SLAB); i <= Math.floor((u + ROOM) / SLAB); i++) if (i >= 0 && j >= 0 && i < nx && j < ny) for (const [a, b] of FIELD) on[(j - (j % 2) + b) * nx + i - (i % 2) + a] = 1;
    }
  const is = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && !!on[j * nx + i];
  // (a gap of a field or two between parts of it is floor too)
  const F = 2;
  for (const [across, w, h] of [
    [true, nx / F, ny / F],
    [false, ny / F, nx / F]
  ])
    for (let j = 0; j < h; j++)
      for (let i = 0, last = -9; i < w; i++) {
        const at = k => (across ? [k * F, j * F] : [j * F, k * F]);
        if (!is(...at(i))) continue;
        if (i - last > 1 && i - last < 4) for (let k = last + 1; k < i; k++) for (const [a, b] of FIELD) on[(at(k)[1] + b) * nx + at(k)[0] + a] = 1;
        last = i;
      }
  for (let more = true; more; ) {
    more = false;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        if (is(i, j)) continue;
        const n = is(i - 1, j) + is(i + 1, j) + is(i, j - 1) + is(i, j + 1);
        if (n > 2 || (is(i - 1, j) && is(i + 1, j)) || (is(i, j - 1) && is(i, j + 1))) (on[j * nx + i] = 1), (more = true);
      }
  }
  return { nx, ny, ox, oy, is };
}

// The floor's shape round its corners, where they are round (`S.round`, their radius; no more than a slab), at the corner
// of slab (i, j) toward (a, b), each -1 or 1: 1 one that sticks out and is rounded off, -1 one between two arms of it that is
// filled in (the slab itself is then not there), 0 neither.
export function cornerOf(S, i, j, a, b) {
  const p = S.is(i + a, j),
    q = S.is(i, j + b);
  return S.is(i, j) ? (p || q ? 0 : 1) : p && q && S.is(i + a, j + b) ? -1 : 0;
}

// Whether there is floor at (x, y) from its building.
export function onFloor(S, x, y) {
  const i = Math.floor((x - S.ox) / SLAB),
    j = Math.floor((y - S.oy) / SLAB),
    is = S.is(i, j),
    R = S.round;
  if (!R) return is;
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      const k = cornerOf(S, i, j, a, b);
      if (!k) continue;
      const u = R - Math.abs(x - S.ox - (i + (a > 0 ? 1 : 0)) * SLAB),
        v = R - Math.abs(y - S.oy - (j + (b > 0 ? 1 : 0)) * SLAB);
      if (u > 0 && v > 0 && u * u + v * v > R * R) return k < 0;
    }
  return is;
}

// The floor under `o` (land.footings), whose model stands at `o.m`: { f, S }, its foot and its slabs, or plates (`o.look`). It goes under all of
// a floor the model has itself, or that one is let into the ground (`sunk`).
export function slabUnder(o) {
  const { m, shape } = o,
    scale = Math.hypot(m[0], m[1]),
    f = footprint(shape, scale, Math.max(shape.box[2] * scale, o.sunk || 0), 40, 1, !o.sunk);
  return f && { f, S: { ...slabsOf(f), round: o.look ? ROUND : 0 }, c: m[0] / scale, s: m[1] / scale };
}

// How high floors stand over the ground at a place: a function of (x, y) for the floors of `footings`, with the most it may
// be (`high`) and whether there is one within `room` of a place (`near`).
export function decksOf(footings) {
  const all = footings
    .filter(o => o.slab)
    .map(({ m, slab: { S, c, s } }) => {
      const r = Math.max(Math.hypot(S.ox, S.oy), Math.hypot(S.ox + S.nx * SLAB, S.oy + S.ny * SLAB), Math.hypot(S.ox + S.nx * SLAB, S.oy), Math.hypot(S.ox, S.oy + S.ny * SLAB));
      return { x: m[12], y: m[13], c, s, S, r, r2: r * r };
    });
  const deckAt = (x, y) => {
    for (const d of all) {
      const dx = x - d.x,
        dy = y - d.y;
      if (dx * dx + dy * dy < d.r2 && onFloor(d.S, dx * d.c + dy * d.s, dy * d.c - dx * d.s)) return THICK;
    }
    return 0;
  };
  deckAt.high = all.length ? THICK : 0;
  deckAt.near = (x, y, room) => all.some(d => Math.abs(x - d.x) < d.r + room && Math.abs(y - d.y) < d.r + room);
  return deckAt;
}
