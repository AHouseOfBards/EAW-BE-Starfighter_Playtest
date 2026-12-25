// The inside of a Covenant hull that has no window of its own, for the Seraph and the heavy craft (sfcabinsseraph.js,
// sfcabinscerastes.js): one round shell, a place on it said in two ways, and what is cut into it and laid on it.

import { rounded, sweep, tile } from './sfcabinsclay.js';
import { edged } from './sfcabinscov.js';

const D = Math.PI / 180;

// `at`: its middle; `r`: half its size; `p`: 2 is an egg, more than that is nearer to a box.
export function shell({ at, r, p }) {
  const parts = (x, y, z) => [Math.abs(x - at[0]) / r[0], Math.abs(y - at[1]) / r[1], Math.abs(z - at[2]) / r[2]],
    q = (x, y, z) => { const [a, b, c] = parts(x, y, z); return (a ** p + b ** p + c ** p) ** (1 / p); },
    slope = (x, y, z) => {
      const l = parts(x, y, z),
        o = q(x, y, z) || 1e-6;
      return [x, y, z].map((v, i) => (Math.sign(v - at[i]) * (l[i] / o) ** (p - 1)) / r[i]);
    },
    // how far inside it a place is
    deep = (x, y, z) => { const o = q(x, y, z); return o < 0.05 ? 0.5 : (1 - o) / Math.hypot(...slope(x, y, z)); },
    inward = ([x, y, z], h) => { const n = slope(x, y, z), l = Math.hypot(...n); return [x - (n[0] / l) * h, y - (n[1] / l) * h, z - (n[2] / l) * h]; },
    // where a line of sight (degrees across, right of ahead, and up) meets it, `h` in from there
    look = (a, u, h = 0) => {
      const d = [Math.sin(a * D) * Math.cos(u * D), Math.sin(u * D), -Math.cos(a * D) * Math.cos(u * D)];
      let lo = 0,
        hi = 2;
      for (let i = 0; i < 26; i++) { const t = (lo + hi) / 2; q(d[0] * t, d[1] * t, d[2] * t) < 1 ? (lo = t) : (hi = t); }
      const P = d.map(v => v * lo);
      return h ? inward(P, h) : P;
    },
    // a place on the side `e`: `z` along it, `v` metres round it from the right (over the top), `h` in from it
    RR = (r[0] + r[1]) / 2,
    wall = e => (z, v, h) => {
      const a = v / RR,
        [c, s] = [Math.cos(a), Math.sin(a)],
        w = Math.max(0, 1 - Math.abs((z - at[2]) / r[2]) ** p) ** (1 / p),
        l = w / (Math.abs(c / r[0]) ** p + Math.abs(s / r[1]) ** p) ** (1 / p),
        [x, y, g] = inward([at[0] + c * l, at[1] + s * l, z], h);
      return [e * x, y, g];
    };
  return { deep, look, wall, RR };
}

// A hole in it, its outline `O` in degrees [across, up]: how far outside the outline a place is, in metres.
export function hole(O) {
  const n = O.length;
  return (x, y, z) => {
    if (z > 0.35) return 0.5;
    const h = Math.hypot(x, z),
      a = Math.atan2(x, -z) / D,
      u = Math.atan2(y, h) / D,
      w = Math.cos(u * D);
    let d = 1e9,
      s = 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, ay] = O[i],
        [bx, by] = O[j],
        ex = (bx - ax) * w,
        ey = by - ay,
        px = (a - ax) * w,
        py = u - ay,
        t = Math.max(0, Math.min(1, (px * ex + py * ey) / (ex * ex + ey * ey))),
        qx = px - ex * t,
        qy = py - ey * t;
      d = Math.min(d, qx * qx + qy * qy);
      const c1 = u >= ay,
        c2 = u < by,
        c3 = ex * py > ey * px;
      if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
    }
    return Math.max(-0.12, Math.min(0.5, s * Math.sqrt(d) * D * Math.hypot(h, y) * 0.9));
  };
}
// Of a finely drawn outline, a place about every `step` degrees, and wherever it has turned by `bend`.
export function every(O, step, bend = 7, least = 0.12) {
  const out = [],
    n = O.length;
  let far = 9e9,
    turned = 0,
    was = null;
  O.forEach((p, i) => {
    const a = O[(i + n - 1) % n],
      d = Math.atan2(p[1] - a[1], (p[0] - a[0]) * Math.cos(p[1] * D)) / D;
    far += Math.hypot((p[0] - a[0]) * Math.cos(p[1] * D), p[1] - a[1]);
    if (was !== null) turned += Math.abs(((d - was + 540) % 360) - 180);
    was = d;
    if (far >= step || (turned >= bend && far > least)) out.push(p), (far = turned = 0);
  });
  return out;
}
// The outline cut into even steps of about `step` degrees.
export function even(O, step) {
  const out = [];
  O.forEach((p, i) => {
    const b = O[(i + 1) % O.length],
      n = Math.max(1, Math.round(Math.hypot((b[0] - p[0]) * Math.cos(p[1] * D), b[1] - p[1]) / step));
    for (let j = 0; j < n; j++) out.push([p[0] + ((b[0] - p[0]) * j) / n, p[1] + ((b[1] - p[1]) * j) / n]);
  });
  return out;
}
// What is carried round the hole: `rows` [metres out from its edge, how high above the shell, of what].
export function around(k, S, O, rows, name) {
  const n = O.length,
    turn = O.reduce((s, [x, y], i) => { const [u, v] = O[(i + 1) % n]; return s + x * v - y * u; }, 0) > 0 ? 1 : -1;
  sweep(k, n, i => {
    const [a, b, p] = [O[(i + n - 1) % n], O[(i + 1) % n], O[i]],
      w = Math.cos(p[1] * D),
      d = [(b[0] - a[0]) * w, b[1] - a[1]],
      l = Math.hypot(...d) || 1,
      far = Math.hypot(...S.look(...p)) * D;
    return rows.map(([g, h, m]) => [...S.look(p[0] + ((d[1] / l) * turn * g) / far / w, p[1] - ((d[0] / l) * turn * g) / far, h), m]);
  });
}
// The same edge as a line, `g` out and `h` up, from the place `i0` to `i1` of the outline.
export function along(S, O, g, h, i0, i1) {
  const out = [],
    n = O.length,
    turn = O.reduce((s, [x, y], i) => { const [u, v] = O[(i + 1) % n]; return s + x * v - y * u; }, 0) > 0 ? 1 : -1;
  for (let j = i0; j <= i1; j += 2) {
    const i = ((j % n) + n) % n,
      [a, b, p] = [O[(i + n - 1) % n], O[(i + 1) % n], O[i]],
      w = Math.cos(p[1] * D),
      d = [(b[0] - a[0]) * w, b[1] - a[1]],
      l = Math.hypot(...d) || 1,
      far = Math.hypot(...S.look(...p)) * D;
    out.push(S.look(p[0] + ((d[1] / l) * turn * g) / far / w, p[1] - ((d[0] / l) * turn * g) / far, h));
  }
  return out;
}
// How far from the line x = 0, z = `z0` along `d` [x, z] the wall is at the height `y`, `h` in from it.
const reach = (S, d, y, z0, h) => {
  let lo = 0,
    hi = 2;
  for (let i = 0; i < 24; i++) { const t = (lo + hi) / 2; S.deep(d[0] * t, y, z0 + d[1] * t) > h ? (lo = t) : (hi = t); }
  return lo;
};
// The foot of the wall, all round the floor at `y0`: one sheet of metal turned up from it to `y1`, with a bright edge. (The clay has a sharp crease there, and
// its net would show it torn.)
export function basin(k, M, S, y0, y1, { z = -0.2, n = 128 } = {}) {
  const { SHELL, BRIGHT, DARK } = M,
    rows = [[y1 + 0.004, -0.004, DARK], [y1 + 0.003, 0.004, SHELL], [y1, 0.0075, BRIGHT], [y1 - 0.004, 0.0085, SHELL], ...[0.2, 0.4, 0.6, 0.78, 0.92].map(t => [y1 - 0.004 + (y0 - y1) * t, 0.0085 + 0.012 * t ** 4, SHELL]), [y0 + 0.004, 0.03, SHELL], [y0 + 0.002, 0.06, SHELL]];
  sweep(k, n, i => {
    const a = (i / n) * Math.PI * 2,
      d = [Math.sin(a), -Math.cos(a)];
    return rows.map(([y, h, m]) => { const t = reach(S, d, y, z, h); return [d[0] * t, y, z + d[1] * t, m]; });
  }, { face: ([x, , q]) => [-x, 0.3, z - q] });
}
// Where a ledge at the height `y` meets the wall on the side `e`: a rounded strip of metal along the joint.
export function cove(k, M, S, e, y, z0, z1, n = 40) {
  const { SHELL, BRIGHT } = M,
    rows = [[0.034, -0.003, SHELL], [0.033, 0.004, SHELL], [0.03, 0.007, BRIGHT], [0.024, 0.0095, SHELL], [0.016, 0.015, SHELL], [0.0125, 0.024, SHELL], [0.012, 0.03, BRIGHT], [0.0085, 0.033, SHELL], [0, 0.034, SHELL]];
  sweep(k, n + 1, i => {
    const z = z0 + ((z1 - z0) * i) / n;
    return rows.map(([up, h, m]) => [e * reach(S, [1, 0], y + up, z, h), y + up, z, m]);
  }, { closed: false, face: () => [-e, 1, 0] });
}
// The side of a ledge from its edge to the floor: `edge(z)` how far to the right its edge is, `y0` its top and `y1` the floor.
// Three strakes of metal, each a little further back than the one over it, with a groove between.
export function apron(k, M, e, edge, y0, y1, { from = -0.98, to = 0.52, n = 44 } = {}) {
  const { SHELL, DARK, BRIGHT, PLATE } = M,
    rows = [[0.016, 0.0035, DARK], [0.004, 0.0035, SHELL], [-0.003, 0.001, BRIGHT], [-0.0055, -0.004, SHELL], [-0.006, -0.05, SHELL], [-0.004, -0.053, BRIGHT], [0, -0.055, DARK], [0.002, -0.061, DARK], [-0.001, -0.0625, BRIGHT], [-0.002, -0.066, PLATE], [0.008, -0.15, PLATE], [0.0105, -0.153, BRIGHT], [0.015, -0.155, DARK], [0.016, -0.161, DARK], [0.0135, -0.163, SHELL], [0.03, y1 - y0 - 0.01, SHELL]];
  sweep(k, n + 1, i => {
    const z = from + ((to - from) * i) / n,
      s = (edge(z + 0.01) - edge(z - 0.01)) / 0.02,
      l = Math.hypot(1, s);
    return rows.map(([g, h, m]) => [e * (edge(z) + g / l), y0 + h, z - (g * s) / l, m]);
  }, { closed: false, face: () => [-e, 0.2, 0] });
}
// A plate on it with a groove's width of dark about a second, thinner one: `C` its corners [z, degrees round].
export function slab(k, M, S, e, C, { m = M.SHELL, r = 0.03, high = 0.012, inset = 0.016, top = m, lift = 0.004, rings = 3 } = {}) {
  const on = S.wall(e),
    P = C.map(([z, a]) => [z, a * D * S.RR]);
  tile(k, on, rounded(P, r), edged(M, m, high), { rings });
  if (!inset) return;
  const
    // (moved in from each side alike)
    n = P.length,
    turn = P.reduce((s, [x, y], i) => { const [u, v] = P[(i + 1) % n]; return s + x * v - y * u; }, 0) > 0 ? 1 : -1,
    I = P.map((p, i) => {
      const [a, b] = [P[(i + n - 1) % n], P[(i + 1) % n]],
        u = [p[0] - a[0], p[1] - a[1]],
        v = [b[0] - p[0], b[1] - p[1]],
        [lu, lv] = [Math.hypot(...u), Math.hypot(...v)],
        N = [(-u[1] / lu - v[1] / lv) * turn, (u[0] / lu + v[0] / lv) * turn],
        c = 1 + (u[0] * v[0] + u[1] * v[1]) / (lu * lv);
      return [p[0] + (N[0] / Math.max(0.35, c)) * inset, p[1] + (N[1] / Math.max(0.35, c)) * inset];
    });
  tile(k, on, rounded(I, Math.max(0.006, r - inset * 0.6)), [[0, high - 0.005, M.DARK], [0, high + lift - 0.0014, m], [0.0009, high + lift - 0.0003, M.BRIGHT], [0.0018, high + lift, top], [0.004, high + lift, top]], { rings });
}
