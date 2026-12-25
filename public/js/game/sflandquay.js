// The basins of a city's water (sflandcity.js): the outline of each, found from the kerbs that its map has round it. The
// ground slopes down from that outline to the bed, and a wall of stone stands before the slope (sflandpave.js wallQuays).

// How far from the middle of the kerb the slope of the ground starts, and how steep that is; the wall is as steep, and in
// front of it (units).
export const BANK = 13,
  STEEP = 2.2,
  FRONT = 19;
const TURN = Math.cos((4 * Math.PI) / 180),
  REACH = 110,
  ROUND = 75,
  BED = -25; // (at the foot of a bank the bed is lower than elsewhere, for the same reason)

const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const minus = (a, b) => [a[0] - b[0], a[1] - b[1]];

// `kerbs`: `[x, y, dx, dy, half]`, the middle of each, the way it runs and half its length. `wet(x, y)`: whether there is
// water. A basin is `{ line: [[x, y]], sides }`, its corners in order with the water on the left. `open`: the outline does not
// close, for it runs off the map: its two ends are the last corner and the first. levelBasin gives it its `sides`.
export function basinsOf(kerbs, wet) {
  // Each kerb as a line with the water on its left; those with none beside them, or another kerb before it, do not count.
  const all = kerbs.map(([x, y, a, b, h]) => ({ p: [x - a * h, y - b * h], q: [x + a * h, y + b * h], d: [a, b], m: [x, y] })),
    crosses = (p, q, o) => {
      const r = minus(q, p),
        s = minus(o.q, o.p),
        k = cross(r, s);
      if (Math.abs(k) < 1e-6) return false;
      const t = cross(minus(o.p, p), s) / k,
        u = cross(minus(o.p, p), r) / k;
      return t > 0.02 && t < 1 && u > 0.02 && u < 0.98;
    };
  let lines = [];
  for (const o of all) {
    const at = d => [o.m[0] - o.d[1] * d, o.m[1] + o.d[0] * d],
      [l, r] = [1, -1].map(s => [75, 115].some(d => wet(...at(s * d)) && !all.some(e => e !== o && crosses(o.m, at(s * d), e))));
    if (l === r) continue;
    lines.push(l ? o : { ...o, p: o.q, q: o.p, d: [-o.d[0], -o.d[1]] });
  }
  // (those in one straight line are one)
  const along = (o, v) => (v[0] - o.p[0]) * o.d[0] + (v[1] - o.p[1]) * o.d[1],
    off = (o, v) => Math.abs(cross(o.d, minus(v, o.p)));
  for (let done = false; !done; ) {
    done = true;
    for (let i = 0; i < lines.length && done; i++)
      for (let j = i + 1; j < lines.length && done; j++) {
        const [o, e] = [lines[i], lines[j]];
        if (o.d[0] * e.d[0] + o.d[1] * e.d[1] < TURN || off(o, e.p) > 9 || off(o, e.q) > 9) continue;
        const [a, b] = [along(o, e.p), along(o, e.q)],
          l = along(o, o.q);
        if (a > l + REACH || b < -REACH) continue;
        const p = a < 0 ? e.p : o.p,
          q = b > l ? e.q : o.q,
          n = Math.hypot(q[0] - p[0], q[1] - p[1]);
        lines.splice(j, 1);
        lines[i] = { p, q, d: minus(q, p).map(v => v / n) };
        done = false;
      }
  }
  // Each goes on in the one that starts nearest to its end.
  const next = lines.map(o => {
      let best = -1,
        least = REACH;
      lines.forEach((e, k) => {
        const d = Math.hypot(...minus(e.p, o.q));
        if (e !== o && d < least) [least, best] = [d, k];
      });
      return best;
    }),
    before = lines.map((_, k) => next.indexOf(k)),
    left = new Set(lines.keys()),
    out = [];
  // (and over a gap of one kerb, where the map leaves one out)
  lines.forEach((o, k) => {
    if (next[k] >= 0) return;
    const [d, i] = lines.map((e, i) => [before[i] < 0 && i !== k ? Math.hypot(...minus(e.p, o.q)) : Infinity, i]).sort((a, b) => a[0] - b[0])[0];
    if (d < 320) before[(next[k] = i)] = k;
  });
  while (left.size) {
    let k = [...left].find(v => before[v] < 0) ?? left.values().next().value;
    const run = [];
    for (; k >= 0 && left.has(k); k = next[k]) {
      left.delete(k);
      run.push(lines[k]);
    }
    if (run.length < 3) continue;
    const open = before[lines.indexOf(run[0])] < 0,
      n = run.length,
      // (where two of them meet)
      corner = (o, e) => {
        const k = cross(o.d, e.d);
        if (Math.abs(k) > 0.05) {
          const t = cross(minus(e.p, o.p), e.d) / k,
            v = [o.p[0] + o.d[0] * t, o.p[1] + o.d[1] * t];
          if (Math.hypot(...minus(v, o.q)) < 160) return v;
        }
        return [(o.q[0] + e.p[0]) / 2, (o.q[1] + e.p[1]) / 2];
      },
      line = run.flatMap((o, i) => {
        if (open && !i) return [o.p];
        const e = run[(i + n - 1) % n];
        return Math.hypot(...minus(e.q, o.p)) < REACH ? [corner(e, o)] : [e.q, o.p];
      });
    if (open) line.push(run[n - 1].q);
    out.push({ line, open, sides: [] });
  }
  return out;
}

// The height of the top along each side of `b`, from the ground beside it: `sides[k]` is what it is every so far from corner
// k to the next, `[part of the way, height]`. Level ground is level: only a real slope counts, and nothing under `least`.
export function levelBasin(b, ground, least) {
  // (a square corner is a round one here, under the kerbs: the ground's own cells could not follow it)
  const from = b.line;
  b.line = from.flatMap((v, k) => {
    const [p, q] = [from[(k + from.length - 1) % from.length], from[(k + 1) % from.length]].map(o => {
        const d = minus(o, v),
          l = Math.hypot(...d);
        return [d[0] / l, d[1] / l, l];
      }),
      r = Math.min(ROUND, p[2] / 3, q[2] / 3);
    if (p[0] * q[0] + p[1] * q[1] < -0.65) return [v];
    return [0, 1, 2, 3, 4].map(i => {
      const [a, c] = [(1 - i / 4) ** 2 * r, (i / 4) ** 2 * r];
      return [v[0] + p[0] * a + q[0] * c, v[1] + p[1] * a + q[1] * c];
    });
  });
  const n = b.line.length;
  b.sides = b.line.map(([px, py], k) => {
    const [qx, qy] = b.line[(k + 1) % n],
      l = Math.hypot(qx - px, qy - py),
      [ox, oy] = [(qy - py) / l, (px - qx) / l],
      m = Math.max(1, Math.round(l / 50)),
      at = [...Array(m + 1).keys()].map(i => {
        const t = Math.max(6 / l, Math.min(1 - 6 / l, i / m));
        return [i / m, [2, 12, 24].map(d => Math.max(least, ground(px + (qx - px) * t + ox * d, py + (qy - py) * t + oy * d))).sort((a, z) => a - z)[1]];
      }),
      all = at.map(a => a[1]).sort((a, z) => a - z);
    return all.at(-1) - all[0] < 3.5 ? at.map(a => [a[0], all[Math.floor(all.length * 0.8)]]) : at;
  });
  // (two sides are as high as each other where they meet)
  b.sides.forEach((s, k) => {
    const e = b.sides[(k + 1) % n][0],
      a = s.at(-1);
    a[1] = e[1] = Math.max(a[1], e[1]);
  });
}
export const topAt = (s, t) => {
  const i = Math.min(s.length - 2, Math.floor(t * (s.length - 1))),
    f = t * (s.length - 1) - i;
  return s[i][1] + (s[i + 1][1] - s[i][1]) * f;
};

// Whether (x, y) is within the outline of `b`.
export function inBasin(b, x, y) {
  b.box ||= b.line.reduce((o, [p, q]) => [Math.min(o[0], p), Math.min(o[1], q), Math.max(o[2], p), Math.max(o[3], q)], [Infinity, Infinity, -Infinity, -Infinity]);
  const [x0, y0, x1, y1] = b.box;
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  let odd = false;
  for (let i = 0, j = b.line.length - 1; i < b.line.length; j = i++) {
    const [px, py] = b.line[i],
      [qx, qy] = b.line[j];
    if (py > y !== qy > y && x < ((qx - px) * (y - py)) / (qy - py) + px) odd = !odd;
  }
  return odd;
}
// How high the ground is at (x, y) in `b` (the map's units, its bed is 0); and beside it, how high its nearest side is there and how far that is.
export function bankAt(b, x, y, beside = false) {
  const banks = [];
  let near = Infinity,
    top = 0;
  b.line.forEach(([px, py], k) => {
    const [qx, qy] = b.line[(k + 1) % b.line.length],
      l = Math.hypot(qx - px, qy - py),
      t = Math.max(0, Math.min(1, ((x - px) * (qx - px) + (y - py) * (qy - py)) / (l * l))),
      d = Math.hypot(px + (qx - px) * t - x, py + (qy - py) * t - y),
      z = topAt(b.sides[k], t);
    banks.push(z - Math.max(0, d - BANK) * STEEP);
    if (d < near) [near, top] = [d, z];
  });
  if (beside) return [near, top];
  const h = Math.max(...banks, -Infinity);
  return h < BED - 80 ? 0 : Math.max(BED, h);
}

// The corner k of `b`, `d` into it from both of the sides that meet there.
export function cornerAt(b, k, d) {
  const n = b.line.length,
    way = (p, q) => minus(q, p).map(v => v / Math.hypot(...minus(q, p))),
    v = b.line[k],
    a = way(b.line[(k + n - 1) % n], v),
    c = way(v, b.line[(k + 1) % n]),
    f = d / (1 + a[0] * c[0] + a[1] * c[1]);
  return [v[0] - (a[1] + c[1]) * f, v[1] + (a[0] + c[0]) * f];
}

// The ground of a city as it is drawn, `h` at the lines `X` and `Y`, two triangles to a cell: where two sides meet, or at the
// foot of one, a cell reaches over the slope and would show before the wall. Its corners in the basin go down until none does.
export function settleBasins(basins, h, X, Y, up) {
  const nx = X.length,
    OVER = 3; // (how much of that the room before the wall takes)
  for (const b of basins) {
    inBasin(b, 0, 0);
    const [x0, y0, x1, y1] = b.box,
      span = (A, a, z) => [Math.max(0, A.findIndex(v => v > a) - 1), Math.min(A.length - 1, ((k => (k < 0 ? A.length : k))(A.findIndex(v => v >= z))))],
      [i0, i1] = span(X, x0, x1),
      [j0, j1] = span(Y, y0, y1),
      free = new Set(),
      cells = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (inBasin(b, X[i], Y[j]) && bankAt(b, X[i], Y[j], true)[0] > BANK) free.add(j * nx + i);
    for (let j = j0; j < j1; j++)
      for (let i = i0; i < i1; i++) {
        const c = [j * nx + i, j * nx + i + 1, (j + 1) * nx + i, (j + 1) * nx + i + 1];
        if (!c.some(k => free.has(k)) || c.every(k => h[k] <= up(BED + 1))) continue;
        const pts = [];
        for (let a = 0; a <= 4; a++)
          for (let e = 0; e <= 4; e++) {
            const [fx, fy] = [a / 4, e / 4],
              [x, y] = [X[i] + (X[i + 1] - X[i]) * fx, Y[j] + (Y[j + 1] - Y[j]) * fy];
            // (how much of each corner is in the ground there)
            if (inBasin(b, x, y) && bankAt(b, x, y, true)[0] > BANK + 8) pts.push([up(Math.max(BED, bankAt(b, x, y) || BED)), fx >= fy ? [1 - fx, fx - fy, 0, fy] : [1 - fy, 0, fy - fx, fx]]);
          }
        if (pts.length) cells.push([c, pts]);
      }
    for (let r = 0; r < 6; r++)
      for (const [c, pts] of cells)
        for (const [z, w] of pts) {
          const over = c.reduce((s, k, q) => s + h[k] * w[q], 0) - z - OVER,
            part = c.reduce((s, k, q) => s + (free.has(k) ? w[q] * w[q] : 0), 0);
          if (over > 0 && part > 0.02) c.forEach((k, q) => free.has(k) && (h[k] -= Math.min(60, (over * w[q]) / part)));
        }
  }
}
