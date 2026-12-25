// What the grown cabins have in common (sfcabinsvong.js, sfcabinschamber.js, sfcabinssekotan.js): the hollow about the pilot
// and the opening in it, the veins that hold the skin over that, the places of the screens, the eye and the lobes, what must
// stay clear between him and them, and the small soft things laid along their edges. What each is made of and how it is
// shaped is the cabin's own.

import { smooth } from './sfcabinparts.js';
import { GROWN, cord, loop, lumps, sweep } from './sfcabinsclay.js';

export const D = Math.PI / 180,
  TURN = Math.PI * 2,
  lerp = (a, b, t) => a + (b - a) * t,
  plus = (a, b) => a.map((v, i) => v + b[i]),
  turned = (p, rx, ry) => {
    // (a place in the frame Kit.at makes with these two turns)
    const [x, y0, z0] = p,
      y = y0 * Math.cos(rx) - z0 * Math.sin(rx),
      z = y0 * Math.sin(rx) + z0 * Math.cos(rx);
    return [x * Math.cos(ry) + z * Math.sin(ry), y, z * Math.cos(ry) - x * Math.sin(ry)];
  };
// The three screens [x, y, z, turned, which], all tilted by TILT; the eye he aims with; the lobe at each side.
export const BAYS = [[-0.163, -0.1625, -0.538, 0.13, 0], [0, -0.1625, -0.547, 0, 1], [0.163, -0.1625, -0.538, -0.13, 2]],
  TILT = -0.11,
  EYE = [-0.292, -0.026, -0.5],
  LOOK = [-0.06, 0.48],
  fromEye = p => plus(EYE, turned(p, ...LOOK)),
  POD = [-0.12, 0.66],
  pod = (e, p) => plus([e * 0.392, -0.152, -0.462], turned(p, POD[0], -e * POD[1]));

// An egg about the pilot. `on`: where a line of sight, degrees across and up, meets its wall; `along`: the same for a direction.
export function hollow(at, r) {
  const along = (d, out = 1) => {
    const o = at.map((v, i) => -v / r[i]),
      e = d.map((v, i) => v / r[i]),
      A = e.reduce((s, v) => s + v * v, 0),
      B = e.reduce((s, v, i) => s + v * o[i], 0),
      C = o.reduce((s, v) => s + v * v, 0) - 1,
      t = ((-B + Math.sqrt(B * B - A * C)) / A) * out;
    return d.map(v => v * t);
  };
  return {
    along,
    on: (a, u, out = 1) => along([Math.sin(a * D) * Math.cos(u * D), Math.sin(u * D), -Math.cos(a * D) * Math.cos(u * D)], out),
    egg(x, y, z) {
      x = (x - at[0]) / r[0];
      y = (y - at[1]) / r[1];
      z = (z - at[2]) / r[2];
      const u = Math.sqrt(x * x + y * y + z * z),
        v = Math.sqrt((x / r[0]) ** 2 + (y / r[1]) ** 2 + (z / r[2]) ** 2);
      return v < 1e-6 ? -0.6 : (u * (u - 1)) / v;
    }
  };
}
// The wall of the hollow `H`, and the opening in it: from `foot(degrees across)` up, and back as far as the plane z = `back`[0] times how far
// off + `back`[1] times how high.
export function opened(c, H, foot, back, m) {
  c.form((x, y, z) => { const e = H.egg(x, y, z); return Math.max(-e, e - 0.07); }, m, { k: 0.001 });
  c.form((x, y, z) => {
    const h = Math.hypot(x, z),
      a = Math.atan2(x, -z) / D,
      f = foot(Math.max(-112, Math.min(112, a))) * D;
    // (in metres off the edge, or `near` would leave it out too soon)
    return Math.max((Math.sin(f) * h - Math.cos(f) * y) * 0.95, (z - back[0] * Math.hypot(x, y) - back[1] * y) * 0.8);
  }, null, { k: 0.015, cut: true });
}
// The way to a place on that opening's upper edge, 0 to PI from right to left.
export const arch = (t, back) => { const l = [Math.cos(t), Math.sin(t), back[0] + back[1] * Math.sin(t)], h = Math.hypot(...l); return l.map(v => v / h); };

// Veins on the opening, `pts` in degrees, thick as `r0` at one end, `r1` in the middle, `r2` at the other. `wound`: with two
// thinner ones about it, as roots do.
export function veins(c, H, m0, m1) {
  const a0 = pts => pts[0][0] * 0.13,
    vein = (pts, r0, r1, r2, m = m0, o = 0.965) => c.rope(pts.map(([a, u]) => H.on(a, u, o)), pts.map((_, i) => { const t = i / (pts.length - 1); return lerp(lerp(r0, r1, Math.min(1, t * 2.4)), r2, Math.max(0, t * 2 - 1)) * (1 + 0.16 * lumps(i * 1.3 + pts[0][0], 2, 5)); }), m, { k: 0.045 });
  return {
    vein,
    wound(pts, r0, r1, r2, turns, m = m1) {
      vein(pts, r0, r1, r2);
      const P = smooth(pts.map(([a, u]) => H.on(a, u, 0.965)), 4),
        n = P.length - 1;
      for (const half of [0, 1]) c.rope(P.map((p, i) => {
        const t = i / n,
          d = P[Math.min(n, i + 1)].map((v, q) => v - P[Math.max(0, i - 1)][q]),
          l = Math.hypot(...d),
          f = Math.hypot(...p),
          r = lerp(lerp(r0, r1, Math.min(1, t * 2.4)), r2, Math.max(0, t * 2 - 1)) * 0.85,
          in1 = p.map(v => -v / f),
          s = [0, 1, 2].map(q => (d[(q + 1) % 3] * in1[(q + 2) % 3] - d[(q + 2) % 3] * in1[(q + 1) % 3]) / l),
          w = t * turns * TURN + a0(pts) + half * 2.7;
        return p.map((v, q) => v + r * (in1[q] * Math.cos(w) + s[q] * Math.sin(w)));
      }), P.map((_, i) => { const t = i / n; return lerp(lerp(r0, r1, Math.min(1, t * 2.4)), r2, Math.max(0, t * 2 - 1)) * (0.62 - half * 0.16 + 0.1 * lumps(i * 0.7, 3 + half, a0(pts))); }), half ? m0 : m, { k: 0.006, steps: 2 });
    }
  };
}

// Last of all, what must stay clear: the eye's own disc, and all that lies between him and each screen.
// `deep`: how far behind the eye's disc it is hollowed.
export function clearings(c, m, deep = 0.002) {
  c.form((() => {
    const q = turned([0, 0, 1], ...LOOK);
    return (x, y, z) => {
      const p = [x - EYE[0], y - EYE[1], z - EYE[2]],
        h = p[0] * q[0] + p[1] * q[1] + p[2] * q[2],
        s = Math.sqrt(Math.max(0, p[0] * p[0] + p[1] * p[1] + p[2] * p[2] - h * h));
      return Math.max(s - 0.0525 - Math.max(0, h) * 0.25, -deep - h, h - 0.14) * 0.96;
    };
  })(), m, { k: 0.004, cut: true, at: fromEye([0, 0, 0.05]), r: 0.09 });
  for (const [x, y, z, ry, bay] of BAYS) {
    const X = turned([1, 0, 0], TILT, ry),
      Y = turned([0, 1, 0], TILT, ry),
      Z = turned([0, 0, 1], TILT, ry),
      dot = (a, u, v, w) => a[0] * u + a[1] * v + a[2] * w,
      d0 = dot(Z, x, y, z),
      [cx, cy] = [dot(X, x, y, z), dot(Y, x, y, z)],
      w = (bay === 1 ? 0.1545 : 0.1438) / 2 + 0.006,
      h = 0.1178 / 2 + 0.006;
    c.form((u, v, q) => {
      const t = dot(Z, u, v, q) / d0; // (1 on the screen, 0 at his eye)
      if (t < 0.05) return 1;
      return Math.max(Math.abs(dot(X, u, v, q) / t - cx) - w, Math.abs(dot(Y, u, v, q) / t - cy) - h, (t - 1) * -d0 - 0.01) * Math.min(1, t);
    }, m, { k: 0.003, cut: true, at: [x * 0.8, y * 0.8, z * 0.8], r: 0.19 });
  }
}

// ---------------------------------------------------------------- the small things along edges

// `n` places round a sheet `w` by `h`, `off` its edge, the corners round: `i` goes on past `n`.
export const about = (w, h, off, n, i, z = 0.0005) => {
  const e = i % (n / 4),
    q = Math.floor(i / (n / 4)) % 4,
    m = n / 4 - 5,
    C = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => [a * (w / 2 - 0.002), b * (h / 2 - 0.002)]),
    t = (q + Math.min(1, e / 3)) * 0.25 * TURN,
    u = Math.max(0, (e - 3) / (m + 2));
  return [lerp(C[q][0], C[(q + 1) % 4][0], u) + Math.cos(t) * (off + 0.002), lerp(C[q][1], C[(q + 1) % 4][1], u) + Math.sin(t) * (off + 0.002), z];
};
// The lips of the screens' mouths: they lie over the corners, never over what is written. The screens themselves.
export function mouths(k, m0, m1) {
  for (const [x, y, z, ry, bay] of BAYS) k.at(x, y, z, TILT, ry, 0, () => {
    const w = bay === 1 ? 0.1545 : 0.1438,
      h = 0.1178,
      n = 32;
    cord(k, loop(n, i => about(w, h, 0.0056, n, i)), loop(n, i => 0.0042 + 0.0009 * lumps(i * 1.3, bay, 4)), m0, { seg: 7, steps: 2, flat: 0.8, close: false, to: [0, 0, 9] });
    cord(k, loop(n, i => { const p = about(w, h, 0.0056, n, i, -0.0035); return [p[0] + Math.sign(p[0]) * 0.001, p[1] + Math.sign(p[1]) * 0.006, p[2]]; }), loop(n, i => 0.0058 + 0.0014 * lumps(i * 0.9, bay, 9)), m1, { seg: 7, steps: 2, flat: 0.75, close: false, to: [0, 0, 9] });
  });
}
export const screens = k => { for (const [x, y, z, ry, bay] of BAYS) k.at(x, y, z, TILT, ry, 0, () => k.screen(bay)); };
// Each warning shines through the brow over the screens, in a lid of its own.
export function warnings(k, LIT, ms) {
  const SAY = [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']];
  k.said = SAY.map(q => q[2]);
  SAY.forEach(([label, color, name], i) => k.at((i - 1.5) * 0.0555, -0.08, -0.4845, -0.1, 0, 0, () => {
    k.sign(label, 0.046, 0.0115, LIT[color], name, { size: 0.68 });
    cord(k, loop(24, j => about(0.046, 0.0115, 0.0026, 24, j, -0.0012)), loop(24, j => 0.0033 + 0.0008 * lumps(j, i, 4)), ms[i % ms.length], { seg: 7, steps: 2, flat: 0.9, close: false, to: [0, 0, 9] });
  }));
}
// A lid round a lamp `w` by `h`.
export const lid = (k, w, h, m) => {
  const n = 14;
  cord(k, loop(n, i => { const a = (i / n) * TURN; return [Math.cos(a) * (w / 2 + 0.0022), Math.sin(a) * (h / 2 + 0.0022), 0.0005]; }), loop(n, i => 0.0036 + 0.0016 * Math.max(0, Math.sin((i / n) * TURN)) + 0.0008 * lumps(i, w * 700, 3)), m, { seg: 6, steps: 2, close: false, to: [0, 0, 9] });
};
// Does `fn` where the lobe's own skin is, x, y on the lobe `e`, turned as that is.
export const onPod = (k, c, e, x, y, fn) => {
  const q = c.hit(pod(e, [x, y, 0.05]), turned([0, 0, -1], POD[0], -e * POD[1]), 0.2);
  if (!q) return;
  const [at, n] = q;
  k.at(...at, 0, Math.atan2(n[0], n[2]), 0, () => k.at(0, 0, -0.0012, -Math.asin(n[1]), 0, 0, fn));
};

// Something hollow that stands open upwards: `mid(t)` its middle line, 0 at the foot and 1 at the mouth, `r` how thick, `F` that
// again at seven places from below its foot to its mouth. `body`, `lip`, `throat` and `deep`: what of; `lobes`: of its mouth.
export function vase(k, mid, r, F, { body, lip, throat, deep, lobes = 3, turn = 0, lean = 0.3 }) {
  const n = 22,
    ring = (t, f) => j => { const a = (j / n) * TURN; return plus(mid(t), [Math.cos(a) * r * f * (1 + 0.06 * Math.sin(a * lobes + turn)), -Math.cos(a) * r * f * lean * Math.min(1, Math.max(0, t)) ** 2, Math.sin(a) * r * f]); };
  // (its wall leans with its mouth, or the lip would stand off it on the high side)
  sweep(k, n, j => [-0.25, 0.05, 0.3, 0.55, 0.78, 0.92, 1].map((t, q) => [...ring(t, F[q] * (1 + 0.04 * lumps(q, turn, 1)))(j), body]), { face: p => { const m = mid(Math.max(0, Math.min(1, (p[1] - mid(0)[1]) / (mid(1)[1] - mid(0)[1])))); return [p[0] - m[0], 0, p[2] - m[2]]; } });
  cord(k, loop(n, ring(1.02, 0.93)), loop(n, j => r * (0.19 + 0.035 * Math.cos((j / n) * TURN * 5 + turn))), lip, { seg: 8, steps: 1, close: false });
  sweep(k, n, j => [[1.03, 0.9, throat], [0.93, 0.74, throat], [0.8, 0.64, deep], [0.66, 0.5, deep], [0.58, 0.02, deep]].map(([t, f, m]) => [...ring(t, f)(j), m]), { face: ([a, , b]) => [mid(1)[0] - a, 0.6 * r, mid(1)[2] - b] });
}

// A web of thin skin between two lines on the opening `H`, `A` and `B` in degrees, drawn in by `deep` at its free edge, and that drawn up into a string.
export function web(k, H, A, B, deep, m, m1) {
  const n = 12,
    on = (P, s) => { const t = s * (P.length - 1), i = Math.min(P.length - 2, Math.floor(t)); return [0, 1].map(q => lerp(P[i][q], P[i + 1][q], t - i)); },
    at = (i, j) => {
      const t = j / n,
        s = (i / n) * (1 - deep * Math.sin(Math.PI * t)),
        [a, b] = [on(A, s), on(B, s)],
        p = [0, 1].map(q => lerp(a[q], b[q], t));
      return H.on(p[0], p[1], 0.972 - 0.012 * Math.sin(Math.PI * t) + 0.004 * lumps(p[0] * 0.3, p[1] * 0.3, 1));
    },
    sub = (a, b) => a.map((v, i) => v - b[i]),
    [r, g, b] = m;
  k.one(() => {
    const V = [];
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n; j++) {
        const p = at(i, j),
          u = sub(at(i + 0.5, j), at(i - 0.5 + (i ? 0 : 0.5), j)),
          w = sub(at(Math.max(i, 1), j + 0.5), at(Math.max(i, 1), j - 0.5)),
          q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
          s = q[0] * p[0] + q[1] * p[1] + q[2] * p[2] > 0 ? -1 : 1;
        V.push(k.v(...p, ...q.map(v => v * s), 1, m[6] * (0.42 + 0.58 * Math.sin((Math.PI * j) / n) * Math.min(1, 0.3 + i / n)), { c: [r, g, b], of: GROWN, metal: 0, rough: m[5] }, 1, 0, 0));
      }
    const P = k.out.pos,
      face = (a, b, c) => {
        const [A1, B1, C1] = [a, b, c].map(v => P.slice(v * 3, v * 3 + 3)),
          u = sub(B1, A1),
          w = sub(C1, A1),
          d = (u[1] * w[2] - u[2] * w[1]) * A1[0] + (u[2] * w[0] - u[0] * w[2]) * A1[1] + (u[0] * w[1] - u[1] * w[0]) * A1[2];
        d < 0 ? k.tri(a, b, c) : k.tri(a, c, b);
      };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const q = i * (n + 1) + j, [a, b, c, d] = [V[q], V[q + 1], V[q + n + 2], V[q + n + 1]]; face(a, b, c); face(a, c, d); }
  });
  cord(k, Array.from({ length: 9 }, (_, j) => at(n, (j / 8) * n)), Array.from({ length: 9 }, (_, j) => 0.0028 + 0.004 * Math.abs(j / 4 - 1) ** 3), m1, { seg: 7, steps: 2, close: false });
}
// The skin of the canopy: what the game's glass is drawn on. `back`: where the opening ends behind him (`opened`), if it goes on past `wide`'s own 106 degrees.
export function panes(k, H, foot, wide = 106, back = null) {
  const rows = 9,
    cols = 40,
    low = a => {
      let l = foot(Math.max(-100, Math.min(100, a))) - 3;
      if (back) while (l < 88 && -Math.cos(a * D) * Math.cos(l * D) > back[0] * Math.hypot(Math.sin(a * D) * Math.cos(l * D), Math.sin(l * D)) + back[1] * Math.sin(l * D) + 0.05) l += 0.5;
      return l;
    },
    at = (i, j) => { const a = -wide + (2 * wide * i) / cols, l = low(a), u = l + (88.5 - l) * (j / rows) ** 0.85; return H.on(a, u, 1.02); };
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) k.pane(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
}
