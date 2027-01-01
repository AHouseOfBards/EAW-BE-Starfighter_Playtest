// The pictures of what a raid's buildings stand on (sflandfloor.js), made off the page's own thread: the floors' slabs or
// plates, and the dark and the worn ground about them and at the foot of everything larger. Nothing of three.js or the page.
import { onFloor, SLAB, THICK } from './sflandslab.js';

export const DEEP = 8; // how far a floor's sides go down (units), from its top
export const WALK = 84; // how far from a floor the ground is trodden
export const PAD = 4;
export const LIP = 28; // the rows of its picture for its sides
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function randoms(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  // (`randoms` of this goes on from here)
  next.state = () => s;
  return next;
}

// Smooth noise from -1 to 1 off a table, which repeats every 256 of it.
const TABLE = new Float32Array(65536);
{
  const r = randoms(77);
  for (let i = 0; i < 65536; i++) TABLE[i] = r() * 2 - 1;
}
export function rough(x, y) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy,
    u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy),
    a = (iy & 255) << 8,
    b = ((iy + 1) & 255) << 8,
    c = ix & 255,
    d = (ix + 1) & 255;
  return (TABLE[a + c] * (1 - u) + TABLE[a + d] * u) * (1 - v) + (TABLE[b + c] * (1 - u) + TABLE[b + d] * u) * v;
}

// A field of numbers `w` by `h`, spread out by `r` dots each way, three times over (nearly a bell curve).
function spread(F, w, h, r) {
  let a = Float32Array.from(F),
    b = new Float32Array(F.length);
  r = Math.max(1, Math.round(r / 1.7));
  const line = (from, to, at, step, n) => {
    let s = 0;
    for (let i = -r; i <= r; i++) s += i >= 0 && i < n ? from[at + i * step] : 0;
    for (let i = 0; i < n; i++) {
      to[at + i * step] = s / (2 * r + 1);
      s += (i + r + 1 < n ? from[at + (i + r + 1) * step] : 0) - (i - r >= 0 ? from[at + (i - r) * step] : 0);
    }
  };
  for (let k = 0; k < 3; k++) {
    for (let y = 0; y < h; y++) line(a, b, y * w, 1, w);
    for (let x = 0; x < w; x++) line(b, a, x, w, h);
  }
  return a;
}

const MOST = 0.32; // (how dark that gets before it slows down: 0.5 at the most)
// How much darker each dot is for what stands by it: strongest right at the foot and in corners, less far out under what
// hangs over.
// (`f.touch`: a vehicle that hovers lets light in under it, so only what of it touches the ground counts as its foot)
function shadeOf(f) {
  const many = F => F.reduce((n, v) => n + v, 0),
    low = f.touch && many(f.touch) < 0.5 * many(f.low) ? f.touch : f.low;
  const near = spread(low, f.w, f.h, 3.2 * f.per),
    wide = spread(low, f.w, f.h, 13 * f.per),
    over = spread(f.all, f.w, f.h, 5 * f.per),
    out = new Float32Array(near.length);
  for (let i = 0; i < out.length; i++) {
    const dark = 1 - (1 - 0.62 * Math.min(1, near[i] * 1.25)) * (1 - 0.42 * wide[i]) * (1 - 0.34 * over[i]);
    // (some of the day's light gets everywhere: this lies over the building's own shadow, and the two together were black)
    out[i] = dark < MOST ? dark : MOST + 0.18 * (1 - Math.exp(-(dark - MOST) / 0.18));
  }
  return out;
}

// `F` with nothing under the foot itself: seen from high up the depths of the two are one, and the shade was drawn over a
// low thing's own top, as a black square.
const offFoot = (f, F) => F.map((v, i) => (f.low[i] ? 0 : v));

// Marks on the floor as a field, 1 where it is clean: oil, and cracks.
// `soil`: for the ground outside instead, the ways trodden off it from the building's front (its -y), wide and soft.
function marksOf(f, W, H, per, ox, oy, rnd, soil = false) {
  const cv = typeof document === 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  g.scale(per, per);
  g.translate(-ox, -oy);
  const x0 = f.x0,
    x1 = f.x0 + f.w / f.per,
    y0 = f.y0,
    y1 = f.y0 + f.h / f.per,
    cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  g.lineCap = 'butt';
  const track = (points, dark) => {
    for (const side of [-7, 7, 0])
      for (const [wide, k] of side
        ? [[7, 0.5], [4, 0.7]]
        : [[34, 0.3], [24, 0.35]]) {
        g.strokeStyle = `rgba(0,0,0,${dark * k})`;
        g.lineWidth = wide;
        g.beginPath();
        points.forEach(([x, y], i) => {
          const [px, py] = points[Math.max(0, i - 1)],
            [qx, qy] = points[Math.min(points.length - 1, i + 1)],
            l = Math.hypot(qx - px, qy - py) || 1,
            a = x - ((qy - py) / l) * side,
            b = y + ((qx - px) / l) * side;
          i ? g.lineTo(a, b) : g.moveTo(a, b);
        });
        g.stroke();
      }
  };
  const curve = (ax, ay, bx, by, cx2, cy2) => Array.from({ length: 25 }, (_, i) => i / 24).map(t => [(1 - t) ** 2 * ax + 2 * t * (1 - t) * bx + t * t * cx2, (1 - t) ** 2 * ay + 2 * t * (1 - t) * by + t * t * cy2]);
  for (let i = 0; i < 4 && soil; i++) {
    const at = cx + (rnd() - 0.5) * (x1 - x0) * 0.3,
      to = at + (rnd() - 0.5) * 90;
    track(curve(at, cy, at, y0 + 30, to, y0 - 60), 2 * (0.3 + 0.16 * rnd()));
  }
  // oil, in the lee of the walls and where things stop
  for (let i = 0; i < 26 && !soil; i++) {
    const x = x0 + rnd() * (x1 - x0),
      y = y0 + rnd() * (y1 - y0),
      r = 1.5 + 7 * rnd() ** 2;
    for (let k = 0; k < 5; k++) {
      g.fillStyle = `rgba(0,0,0,${0.05 + 0.07 * rnd()})`;
      g.beginPath();
      g.ellipse(x + (rnd() - 0.5) * r, y + (rnd() - 0.5) * r, r * (0.4 + 0.6 * rnd()), r * (0.3 + 0.5 * rnd()), rnd() * 3, 0, 7);
      g.fill();
    }
  }
  for (let i = 0; i < 15 && !soil; i++) {
    let x = x0 + rnd() * (x1 - x0),
      y = y0 + rnd() * (y1 - y0),
      a = rnd() * 6.3;
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 6 + rnd() * 9; k++) {
      a += (rnd() - 0.5) * 1.3;
      x += Math.cos(a) * 3.2;
      y += Math.sin(a) * 3.2;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const px = g.getImageData(0, 0, W, H).data,
    out = new Float32Array(W * H);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4] / 255;
  return out;
}

// The metal of a floor of `plates` at (x, y) from its middle: rings about the building, cut into long curved plates, each a
// little lighter or darker than the next. In `out`: how light, how far from its seam (units), and which way its sheen is.
function plateAt(x, y, seed, out) {
  const r = Math.hypot(x, y) + 9 * Math.sin(3 * Math.atan2(y, x) + seed),
    ring = Math.floor(r / 46),
    n = Math.max(3, Math.round(ring * 1.5) + 2),
    turn = (Math.atan2(y, x) / (2 * Math.PI) + 1 + ((ring * 0.37 + seed * 0.013) % 1)) * n,
    part = Math.floor(turn) % n,
    t = r / 46 - ring,
    u = turn - Math.floor(turn),
    id = TABLE[(ring * 131 + part * 17 + (seed & 1023)) & 65535];
  out.seam = Math.min(t * 46, (1 - t) * 46, (Math.min(u, 1 - u) * 2 * Math.PI * Math.max(8, r)) / n);
  out.k = 1 + 0.11 * id + 0.1 * (t - 0.5);
  out.blue = 0.5 + 0.5 * id;
  return out;
}

// Where the ground about a field `F` (1 where something stands) is trodden, 0 to 1: close to it, unevenly, and along the
// ways `tracks` that lead off it.
function troddenBy(F, w, h, wide, tracks, seed) {
  const near = spread(F, w, h, wide),
    far = tracks && spread(F, w, h, WALK * 0.8),
    out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) {
    const x = (i % w) + seed * 31,
      y = ((i / w) | 0) + seed * 17,
      n = rough(x / 31, y / 31) + 0.55 * rough(x / 11, y / 11) + 0.25 * rough(x / 3.7, y / 3.7);
    let t = clamp(near[i] * 3 - 0.45 + 0.5 * n, 0, 1);
    if (tracks) t = Math.max(t, Math.min(1, 1.7 * (1 - tracks[i])) * clamp(far[i] * 4 - 0.12, 0, 1) * clamp(1 + 0.45 * n, 0.35, 1));
    out[i] = t;
  }
  return out;
}
// The floor of slabs `S` seen from above, a dot a unit and `room` units to spare all round: 1 where it is.
function shapeOf(S, room) {
  const w = S.nx * SLAB + 2 * room,
    F = new Float32Array(w * (S.ny * SLAB + 2 * room));
  for (let j = 0; j < S.ny * SLAB; j++) for (let i = 0; i < S.nx * SLAB; i++) if (onFloor(S, S.ox + i + 0.5, S.oy + j + 0.5)) F[(j + room) * w + i + room] = 1;
  return F;
}

export const BANK = 34; // how far out it runs at most,
const OVER = 20; // and in over the floor
export const FINE = 2;
// How much of the map's ground is banked up against a floor's edge at (X, Y), 0 to 1, in long drifts and small ones, and how
// high that stands there: well over the floor or well under its top, never just at it, where its edge would be all teeth.
// `bare`: how much of it lies open there, 0 on the map's own concrete. `plates`: it is lower against those, and never over
// them: their edge is smooth, and lit.
export const muchAt = (X, Y, bare) => bare * clamp(0.5 + 0.7 * rough(X / 52, Y / 52 + 3) + 0.2 * rough(X / 21 + 7, Y / 21), 0, 1);
export const topAt = (much, bare, plates) => {
  const low = THICK * bare * (0.3 + 0.8 * Math.min(much, 0.44)),
    over = clamp((much - 0.44) / 0.12, 0, 1);
  return plates ? Math.min(low + much, THICK - 0.45) : low + (THICK + 0.5 + 0.7 * much - low) * over * over * (3 - 2 * over);
};
// (how high it is `d` in from the floor's edge: further in the more of it there is, from nothing, so a drift has no steps)
export function overAt(d, much, bare, plates) {
  const top = topAt(much, bare, plates),
    k = clamp(1 - d / (3 + (OVER - 3) * clamp((much - 0.44) / 0.5, 0, 1)), 0, 1);
  return top * k * k * (3 - 2 * k) + (THICK - 0.8) * (1 - k) * Math.min(1, top / THICK) - 0.05;
}
// How far in over the floor it lies at (X, Y); far out where none is.
function reachAt(X, Y, bare, plates) {
  if (bare < 0.3) return -OVER;
  const much = muchAt(X, Y, bare);
  let d = 0;
  while (d < OVER && overAt(d, much, bare, plates) > THICK) d += 1;
  return d;
}
// How high that is over the ground at (u, v) in the axes of floor `S`, off the field `rise` of it: a place every FINE units,
// BANK out from the floor all round.
export function riseAt(rise, S, u, v) {
  const w = Math.ceil((S.nx * SLAB + 2 * BANK) / FINE),
    h = Math.ceil((S.ny * SLAB + 2 * BANK) / FINE),
    row = w + 1,
    a = (u - S.ox + BANK) / FINE,
    b = (v - S.oy + BANK) / FINE,
    i = Math.floor(a),
    j = Math.floor(b);
  if (i < 0 || j < 0 || i >= w || j >= h) return -1;
  const q = j * row + i;
  return (rise[q] * (1 - a + i) + rise[q + 1] * (a - i)) * (1 - b + j) + (rise[q + row] * (1 - a + i) + rise[q + row + 1] * (a - i)) * (b - j);
}
// How open the ground is (`bareIn(i, j)`, for each 8 units of the world) all over the `w` by `h` units from (x0, y0) of what
// stands at (`x`, `y`) and looks along `c`, `s`; and that for a place of its own.
export function bareFrom({ x, y, c, s }, x0, y0, w, h, bareIn) {
  const X = [0, w].flatMap(u => [0, h].map(v => x + c * (x0 + u) - s * (y0 + v))),
    Y = [0, w].flatMap(u => [0, h].map(v => y + s * (x0 + u) + c * (y0 + v))),
    i0 = Math.round(Math.min(...X) / 8) - 1,
    j0 = Math.round(Math.min(...Y) / 8) - 1,
    ni = Math.round(Math.max(...X) / 8) + 2 - i0,
    nj = Math.round(Math.max(...Y) / 8) + 2 - j0,
    all = new Float64Array(ni * nj);
  for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) all[j * ni + i] = bareIn(i0 + i, j0 + j);
  return { x, y, c, s, i0, j0, ni, nj, all };
}
const bareBy = (B, u, v) => B.all[(Math.round((B.y + B.s * u + B.c * v) / 8) - B.j0) * B.ni + Math.round((B.x + B.c * u - B.s * v) / 8) - B.i0];
const reachBy = (B, u, v) => reachAt(B.x + B.c * u - B.s * v, B.y + B.s * u + B.c * v, bareBy(B, u, v), B.plates);

// (`trod`, 0 to 1 over the same field, colours it too: how much of each colour it leaves where it is 1, in `tint`)
function shadePicture(dark, w, h, trod = null, tint = null) {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    // (nothing at its own border, whatever is there)
    const x = i % w,
      y = (i / w) | 0,
      e = Math.min(1, Math.min(x, y, w - 1 - x, h - 1 - y) / (0.06 * Math.min(w, h)));
    for (let c = 0; c < 3; c++) data[i * 4 + c] = clamp((1 - (1 - dark[i]) * (trod ? 1 - trod[i] * (1 - tint[c]) : 1)) * e, 0, 1) * 255;
    data[i * 4 + 3] = 255;
  }
  return { data, w, h };
}

// (a floor's slabs, as they were sent)
const slabs = S => ({ ...S, is: (i, j) => i >= 0 && j >= 0 && i < S.nx && j < S.ny && !!S.on[j * S.nx + i] });

// The picture and the bumps of the floor of slabs `S` for foot `f`, `W` by `tall` dots, the last LIP rows for its sides.
// `drift`: the ground about it (bareFrom), which is blown in over its edge.
export function floorPicture({ f, S, W, H, per, tall, state, stone, soil, seed, look, drift }) {
  const s = slabs(S),
    rnd = randoms(state),
    wide = s.nx * SLAB,
    long = s.ny * SLAB;
  const marks = look ? null : marksOf(f, W, H, per, s.ox, s.oy, rnd),
    shade = shadeOf(f),
    data = new Uint8Array(W * tall * 4),
    high = new Float32Array(W * H),
    // (how far a dot is from the floor's own edge, near enough: by which of the slabs about its own there are)
    edgeAt = (i, j, u, v) => {
      let d = 99;
      if (!s.is(i - 1, j)) d = Math.min(d, u);
      if (!s.is(i + 1, j)) d = Math.min(d, SLAB - u);
      if (!s.is(i, j - 1)) d = Math.min(d, v);
      if (!s.is(i, j + 1)) d = Math.min(d, SLAB - v);
      return d;
    };
  // How it was poured: by this floor's own way of it, and in larger fields where vehicles come and go, along its front.
  const way = Math.floor(rnd() * 4),
    apron = f.y0 - s.oy + 40 + 2 * SLAB,
    tones = new Map(),
    // (now and then one was broken out and poured anew, lighter; or has sunk full of oil)
    toneOf = id => {
      if (!tones.has(id)) {
        const r = rnd();
        tones.set(id, { k: (1 + (rnd() - 0.5) * 0.15) * (r < 0.07 ? 1.24 : r > 0.93 ? 0.8 : 1), warm: r < 0.07 ? 0 : (rnd() - 0.5) * 0.07, fresh: r < 0.07 });
      }
      return tones.get(id);
    },
    big = new Uint8Array(s.nx * s.ny).map(() => (rnd() < 0.42 ? 1 : 0)),
    B = 2 * SLAB;
  const pour = { u: 0, v: 0, w: SLAB, h: SLAB, id: 0 };
  const pourAt = (X, Y) => {
    let w = SLAB,
      h = SLAB,
      off = 0;
    const I = Math.floor(X / B),
      J = Math.floor(Y / B),
      row = Math.floor(Y / SLAB);
    if (Y < Math.floor(apron / B) * B) w = h = B;
    else if (way === 0) off = row % 2 ? SLAB / 2 : 0;
    else if (way === 1) (w = B), (off = row % 2 ? SLAB : 0);
    else if (way === 2 && big[(J * s.nx + I) % big.length]) w = h = B;
    else if (way === 3) (w = 1.5 * SLAB), (h = B), (off = J % 2 ? 0.75 * SLAB : 0);
    const i = Math.floor((X + off) / w),
      j = Math.floor(Y / h);
    pour.u = X + off - i * w;
    pour.v = Y - j * h;
    pour.w = w;
    pour.h = h;
    pour.id = (i + 1) * 4096 + j * 4 + (w > SLAB ? 1 : 0) + (h > SLAB ? 2 : 0);
    return pour;
  };
  // (`inner`: 0.5 at the floor's edge, 1 well inside; `line`: half as wide as a seam, never less than a dot)
  const plate = {},
    line = Math.max(0.5, 1.1 / per),
    inner = look ? spread(shapeOf(s, 0), wide, long, 6) : null,
    shadeAt = (X, Y) => {
      const fx = Math.floor((X + s.ox - f.x0) * f.per),
        fy = Math.floor((Y + s.oy - f.y0) * f.per);
      return fx >= 0 && fy >= 0 && fx < f.w && fy < f.h ? shade[fy * f.w + fx] : 0;
    };
  for (let y = 0; y < (look ? H : 0); y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x,
        X = x / per,
        Y = y / per,
        P = plateAt(X - wide / 2, Y - long / 2, seed, plate),
        blot = rough(X / 60 + 9, Y / 60),
        k = P.k * (1 + 0.07 * blot + 0.02 * rough(X * 1.7, Y * 1.7)) * (1 - 0.42 * clamp(1.5 - P.seam / line, 0, 1)),
        // (a little of the ground blown in over its edge)
        d = clamp(0.8 + 0.5 * rough(X / 13, Y / 13 + 5) - 1.3 * inner[Math.floor(Y) * wide + Math.floor(X)], 0, 1) * 0.5,
        dark = shadeAt(X, Y),
        q = p * 4;
      for (let c = 0; c < 3; c++) data[q + c] = clamp((look.color[c] * k * (1 + (c === 2 ? 0.12 : c ? 0.02 : -0.08) * (P.blue - 0.5)) * (1 - d) + soil[c] * d) * (1 - dark) * 255, 0, 255);
      data[q + 3] = 255;
      high[p] = -0.4 * clamp(1.5 - P.seam / line, 0, 1);
    }
  for (let y = 0; y < (look ? 0 : H); y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x,
        X = x / per,
        Y = y / per,
        i = Math.min(s.nx - 1, Math.floor(X / SLAB)),
        j = Math.min(s.ny - 1, Math.floor(Y / SLAB)),
        u = X - i * SLAB,
        v = Y - j * SLAB,
        P = pourAt(X, Y),
        joint = Math.min(P.u, P.v, P.w - P.u, P.h - P.v),
        T = toneOf(P.id),
        edge = s.is(i, j) ? edgeAt(i, j, u, v) : 0,
        blot = rough(X / 46 + 9, Y / 46),
        mottle = rough(X / 9, Y / 9 + 31),
        grain = rough(X * 2.3, Y * 2.3) + 0.6 * rough(x * 0.77, y * 0.77),
        grit = rough(X * 0.55 + 70, Y * 0.55);
      let k = T.k * (1 + 0.1 * blot + 0.07 * mottle + 0.06 * grain + 0.05 * grit);
      // rain runs dirt into the joints, and their edges are chipped
      const gap = 0.42 + 0.3 * Math.max(0, grit),
        lines = joint < gap ? 0.42 : joint < 2.6 ? 0.88 + 0.045 * joint : 1;
      k *= lines * (1 - (1 - marks[p]) * (0.75 + 0.5 * mottle) * (T.fresh ? 0.4 : 1));
      // soil trodden and blown in over its edge, and into the joints there
      // (and thin all along where the ground is banked over it: `drift`, how far in that comes)
      const over = drift && edge < 34 ? reachBy(drift, s.ox + X, s.oy + Y) : 0,
        thin = drift ? 0.85 * clamp((over + 8 + 5 * mottle - edge) / 9, 0, 1) : 0;
      const dust = thin + clamp((9 + 9 * rough(X / 13, Y / 13 + 5) + 3 * grit - edge) / 9, 0, 1) * 0.72 + (joint < gap + 0.5 ? 0.25 : 0) + clamp(blot * 1.4 + mottle * 0.5 - 0.55, 0, 0.35);
      const dark = shadeAt(X, Y),
        q = p * 4,
        d = Math.min(0.92, dust);
      for (let c = 0; c < 3; c++) data[q + c] = clamp((stone[c] * k * (1 + T.warm * (1 - c)) * (1 - d) + soil[c] * (0.92 + 0.16 * mottle + 0.1 * grain) * d) * (1 - dark) * 255, 0, 255);
      data[q + 3] = 255;
      high[p] = (joint < gap ? -0.55 : joint < 1 ? -0.12 : 0) + 0.1 * grain + 0.12 * grit;
    }
  // its sides: the raw face of the pour, worn at the top, wet and dirty towards the soil
  for (let y = H; y < tall; y++)
    for (let x = 0; x < W; x++) {
      const q = (y * W + x) * 4,
        d = (Math.max(0, y - H - PAD) * DEEP) / (LIP - PAD - 1),
        run = rough(x / per / 2.4 + 3, d * 0.35),
        k = (d < 0.35 ? 1.02 : 0.8 - 0.05 * d) * (1 + 0.16 * run + 0.1 * rough(x / per, d * 2)) * (Math.abs(d - 1.5) < 0.16 ? 0.8 : 1),
        e = clamp((d - 1.2 + 0.9 * run) / 2.6, 0, 0.8);
      for (let c = 0; c < 3; c++) data[q + c] = clamp((look ? look.color[c] * (d < 0.35 ? 1.3 : 0.72) * (1 - 0.4 * e) + soil[c] * 0.24 * e : stone[c] * k * (1 - e) + soil[c] * 0.6 * e) * 255, 0, 255);
      data[q + 3] = 255;
    }
  const bump = new Uint8Array(W * tall * 4);
  for (let y = 0; y < tall; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x,
        q = p * 4,
        on = x > 0 && y > 0 && x < W - 1 && y < H - 1,
        dx = on ? (high[p - 1] - high[p + 1]) * per * 0.42 : 0,
        dy = on ? (high[p - W] - high[p + W]) * per * 0.42 : 0,
        l = Math.hypot(dx, dy, 1);
      bump[q] = 128 + (127 * dx) / l;
      bump[q + 1] = 128 + (127 * dy) / l;
      bump[q + 2] = 128 + 127 / l;
      bump[q + 3] = look ? 120 : 38; // (its gloss)
    }
  return { data, bump, mips: [data, bump] };
}

// The ground by a floor's edge: darker right against it (`dark`, for sflandfloor.js banksMesh), and trodden. `bares`: how open
// it is there; `rise`: how high it is banked up against the floor.
export function aboutPicture({ f, S, seed, n, tracks, trodden, tint, bares, rise }) {
  const s = slabs(S),
    w = s.nx * SLAB + 2 * WALK,
    h = s.ny * SLAB + 2 * WALK,
    F = shapeOf(s, WALK),
    near = spread(F, w, h, 2.6),
    far = spread(F, w, h, 9),
    // (none of either under the floor itself: from far off the depths of the two are one, and it would be drawn over it)
    under = i => F[i] && near[i] > 0.8,
    placeOf = i => [s.ox - WALK + (i % w) + 0.5, s.oy - WALK + ((i / w) | 0) + 0.5],
    // (less of it where the ground is banked up against it, which has none of the floor's own shadow)
    bare = near.map((v, i) => (bares && (v > 0.02 || far[i] > 0.02) ? bareBy(bares, ...placeOf(i)) : 0)),
    dark = near.map((v, i) => (under(i) ? 0 : 1 - (1 - (0.72 - 0.42 * bare[i]) * v) * (1 - (0.34 - 0.14 * bare[i]) * far[i]))),
    ways = tracks ? marksOf(f, w, h, 1, s.ox - WALK, s.oy - WALK, randoms(seed), true) : null,
    trod = trodden ? troddenBy(F, w, h, 26, ways, n) : null,
    // (what lies on the ground has its own share of that: drawn over it as well, a dark line would run round its outer end)
    // (nor has anyone trodden it since it blew there)
    lies = rise && dark.map((_, i) => clamp(riseAt(rise, s, ...placeOf(i)) / 0.2 + 0.5, 0, 1)),
    about = lies && spread(lies, w, h, 10),
    clear = dark.map((v, i) => (under(i) ? 0 : lies ? 1 - lies[i] : 1)),
    made = shadePicture(dark.map((v, i) => v * clear[i]), w, h, trod && trod.map((v, i) => v * clear[i] * (about ? clamp(1 - 2.4 * about[i], 0, 1) : 1)), tint);
  return { ...made, dark, mips: [made.data, dark] };
}

// The dark at foot `f`, and the ground trodden `wide` about it (0: none).
export const footPicture = ({ f, wide, n, tint }) => shadePicture(offFoot(f, shadeOf(f)), f.w, f.h, wide ? offFoot(f, troddenBy(f.low, f.w, f.h, wide, null, n)) : null, tint);
