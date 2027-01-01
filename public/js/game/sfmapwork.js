// The land of a map as the scope shows it (sfmapland.js), worked out on a thread of its own while the battle loads: a city has
// thousands of parts. Given the ground's height every so far apart and the shapes standing on it, it gives back how high all of
// it is and its outlines at every height a craft can be at.
export const STEP = 40; // the outlines are made for heights this far apart
const TREE = { thick: 1, gap: 130 }, // a wood is where this many crowns meet; a clearing in it of fewer cells is left out
  SMALL = 14, // an outline round less than this many cells is left out
  SPAN = 100, // a bridge this high over the ground is flown under: no part of the land
  SLOPE = 1300, // how far round a place the land counts for how high it lies there
  RISE = { from: 0.8, least: 25, more: 0.93, apart: 35 }; // the two heights rising ground is shown from: these shares of a map lie lower

// Lays the shape `T` (corners of triangles), standing by the matrix `m`, on the ground `top`: `high` and `low` are the highest and
// lowest of all that is over each place.
export function layOn({ nx, ny, x0, y0, cell, top }, high, low, T, m) {
  const n = T.length;
  for (let i = 0; i < n; i += 9) {
    const ax = (m[0] * T[i] + m[4] * T[i + 1] + m[8] * T[i + 2] + m[12] - x0) / cell,
      bx = (m[0] * T[i + 3] + m[4] * T[i + 4] + m[8] * T[i + 5] + m[12] - x0) / cell,
      cx = (m[0] * T[i + 6] + m[4] * T[i + 7] + m[8] * T[i + 8] + m[12] - x0) / cell,
      i0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))),
      i1 = Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx)));
    // (most are smaller than a cell and have none of its corners over them)
    if (i0 > i1) continue;
    const ay = (m[1] * T[i] + m[5] * T[i + 1] + m[9] * T[i + 2] + m[13] - y0) / cell,
      by = (m[1] * T[i + 3] + m[5] * T[i + 4] + m[9] * T[i + 5] + m[13] - y0) / cell,
      cy = (m[1] * T[i + 6] + m[5] * T[i + 7] + m[9] * T[i + 8] + m[13] - y0) / cell,
      j0 = Math.max(0, Math.ceil(Math.min(ay, by, cy))),
      j1 = Math.min(ny - 1, Math.floor(Math.max(ay, by, cy)));
    if (j0 > j1) continue;
    const whole = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(whole) < 1e-9) continue;
    const az = m[2] * T[i] + m[6] * T[i + 1] + m[10] * T[i + 2] + m[14],
      bz = m[2] * T[i + 3] + m[6] * T[i + 4] + m[10] * T[i + 5] + m[14],
      cz = m[2] * T[i + 6] + m[6] * T[i + 7] + m[10] * T[i + 8] + m[14];
    for (let j = j0; j <= j1; j++)
      for (let k = i0; k <= i1; k++) {
        const b = ((k - ax) * (cy - ay) - (cx - ax) * (j - ay)) / whole,
          c = ((bx - ax) * (j - ay) - (k - ax) * (by - ay)) / whole;
        if (b < 0 || c < 0 || b + c > 1) continue;
        const z = az + (bz - az) * b + (cz - az) * c,
          o = j * nx + k;
        if (z < top[o] + 2) continue;
        if (z > high[o]) high[o] = z;
        if (z < low[o]) low[o] = z;
      }
  }
}

// What stands on the ground is part of it, but for a bridge high over it.
export function stood(shape, shapes, stands) {
  const { top } = shape,
    high = new Float32Array(top.length).fill(-Infinity),
    low = new Float32Array(top.length).fill(Infinity);
  for (const [i, m] of stands) layOn(shape, high, low, shapes[i], m);
  for (let o = 0; o < top.length; o++) if (high[o] > top[o] && !(low[o] < high[o] - 2 && low[o] - top[o] > SPAN)) top[o] = high[o];
}

// Land that rises all the way across a map is flown along, not into: heights are over how the land lies round about. A city
// is level, and its walls are drawn straight.
export function settled(shape, city) {
  const { top, nx, ny } = shape,
    lie = city ? null : lieOf(top, nx, ny, Math.round(SLOPE / shape.cell / 2));
  if (lie) for (let o = 0; o < top.length; o++) top[o] -= lie[o];
  return { ...shape, top: city ? [0, 1, 2].reduce(a => even(a, nx, ny), top) : top, lie, city, canopy: shape.canopy - (lie ? mean(lie) : 0) };
}

const mean = a => a.reduce((s, v) => s + v, 0) / a.length;

// `a` evened out over `r` cells round each place, twice.
function lieOf(a, nx, ny, r) {
  let from = a;
  for (let n = 0; n < 2; n++)
    for (const [len, lines, step, next] of [
      [nx, ny, 1, nx],
      [ny, nx, nx, 1]
    ]) {
      const to = new Float32Array(a.length);
      for (let l = 0; l < lines; l++) {
        let sum = 0,
          many = 0;
        for (let i = -r; i < len; i++) {
          if (i + r < len) (sum += from[l * next + (i + r) * step]), many++;
          if (i - r - 1 >= 0) (sum -= from[l * next + (i - r - 1) * step]), many--;
          if (i >= 0) to[l * next + i * step] = sum / many;
        }
      }
      from = to;
    }
  return from;
}

// Each place as high as the middle one of the nine round it: walls without their pipes and ledges.
function even(a, nx, ny) {
  const out = Float32Array.from(a),
    q = new Float32Array(9);
  for (let j = 1; j < ny - 1; j++)
    for (let i = 1; i < nx - 1; i++) {
      const o = j * nx + i;
      if (a[o - 1] === a[o] && a[o + 1] === a[o] && a[o - nx] === a[o] && a[o + nx] === a[o]) continue;
      for (let n = 0, y = -1; y < 2; y++) for (let x = -1; x < 2; x++) q[n++] = a[o + y * nx + x];
      out[o] = q.sort()[4];
    }
  return out;
}

// The outlines of where `grid` is `level` or more, as closed lines with only the corners they need.
export function outlines({ nx, ny, x0, y0, cell }, grid, level, loose = 0.8, least = SMALL) {
  const W = nx + 2, // (one cell more all round, which is low: every outline closes)
    H = ny + 2,
    v = new Float32Array(W * H).fill(-1e9);
  for (let j = 0; j < ny; j++) v.set(grid.subarray(j * nx, j * nx + nx), (j + 1) * W + 1);
  const next = new Int32Array(2 * W * H).fill(-1),
    up = W * H,
    starts = [];
  for (let j = 0; j < H - 1; j++)
    for (let i = 0; i < W - 1; i++) {
      const o = j * W + i,
        a = v[o] >= level,
        b = v[o + 1] >= level,
        c = v[o + W + 1] >= level,
        d = v[o + W] >= level;
      if (a === b && b === c && c === d) continue;
      // (the cell's sides: below, right, above, left; the high ground is always on the left of the line)
      const side = [o, up + o + 1, o + W, up + o],
        on = [a, b, c, d];
      for (let k = 0; k < 4; k++) {
        // (into the cell where the corner after this side's end goes from high to low, out by the next that does so back)
        if (!on[k] || on[(k + 1) & 3]) continue;
        let e = (k + 1) & 3;
        while (!(!on[e] && on[(e + 1) & 3])) e = (e + 1) & 3;
        next[side[e]] = side[k];
        starts.push(side[e]);
      }
    }
  const at = e => {
    const flat = e < up,
      o = flat ? e : e - up,
      p = v[o],
      q = v[o + (flat ? 1 : W)],
      t = Math.max(0.12, Math.min(0.88, (level - p) / (q - p || 1))),
      i = (o % W) - 1,
      j = Math.floor(o / W) - 1;
    return [x0 + (i + (flat ? t : 0)) * cell, y0 + (j + (flat ? 0 : t)) * cell];
  };
  const out = [];
  for (const s of starts) {
    if (next[s] < 0) continue;
    const p = [];
    for (let e = s; next[e] >= 0; ) {
      p.push(at(e));
      const n = next[e];
      next[e] = -1;
      e = n;
    }
    let area = 0;
    for (let i = 0; i < p.length; i++) {
      const q = p[(i + 1) % p.length];
      area += p[i][0] * q[1] - q[0] * p[i][1];
    }
    if (Math.abs(area) / 2 < least * cell * cell) continue;
    out.push(plain(p, loose * cell));
  }
  return out;
}

// A closed line with only the corners it needs to stay within `off` of what it was.
function plain(p, off) {
  let far = 0,
    best = -1;
  for (let i = 1; i < p.length; i++) {
    const d = Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]);
    if (d > best) (best = d), (far = i);
  }
  const keep = new Uint8Array(p.length + 1),
    todo = [
      [0, far],
      [far, p.length]
    ];
  keep[0] = keep[far] = 1;
  while (todo.length) {
    const [a, b] = todo.pop(),
      A = p[a],
      B = p[b % p.length],
      u = B[0] - A[0],
      w = B[1] - A[1],
      l = Math.hypot(u, w) || 1;
    let most = off,
      at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((p[i][0] - A[0]) * w - (p[i][1] - A[1]) * u) / l;
      if (d > most) (most = d), (at = i);
    }
    if (at > 0) {
      keep[at] = 1;
      todo.push([a, at], [at, b]);
    }
  }
  return p.filter((_, i) => keep[i]);
}

// All of it: `job` has the ground (nx, ny, x0, y0, cell, top), how many crowns are over each place (wood) and how high they
// are (canopy), whether it is a city, and what stands there: `stands`, each [which of `shapes`, its matrix].
export function mapOf({ shapes, stands, city, ...ground }) {
  stood(ground, shapes, stands);
  const shape = settled(ground, city),
    all = Float32Array.from(shape.top).sort(),
    share = k => all[Math.floor(k * (all.length - 1))],
    lo = share(0.002),
    first = Math.round(Math.max(lo, -1200) / STEP),
    last = Math.round(Math.min(all.at(-1) + STEP, 1400) / STEP),
    slices = [];
  for (let n = first; n <= last; n++) slices.push(outlines(shape, shape.top, n * STEP, city ? 1.5 : 0.8, city ? 40 : SMALL));
  // (over a city its blocks, and what stands well over their roofs)
  const rise = city ? [-60, 60] : [Math.max(RISE.least, share(RISE.from))];
  if (!city) rise.push(Math.max(rise[0] + RISE.apart, share(RISE.more)));
  return {
    shape: { ...shape, wood: null },
    lo,
    hi: share(0.995),
    first,
    slices,
    rise: rise.map(z => [z, outlines(shape, shape.top, z, 1.2, city ? 40 : 2 * SMALL)]),
    wood: Number.isFinite(shape.canopy) ? outlines(shape, lieOf(shape.wood, shape.nx, shape.ny, 2), TREE.thick, 1.2, TREE.gap) : null
  };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  const shapes = [];
  onmessage = ({ data }) => {
    if (data.shapes) return void shapes.push(...data.shapes);
    postMessage(mapOf({ ...data.job, shapes }));
  };
}
