// The cabin of a ship from Zonama Sekot. Grown like the Yuuzhan Vong's (sfcabinsgrown.js, sfcabinsclay.js), but from a seed
// that chose its pilot, and it shows no wound: bark and stems that braid where they meet, leaves that lap one over the other,
// moss where he leans, buds with light in them that open towards him. One round pane sits high in the canopy, held in a ring
// of stems, and from that the others run down to the sill like the spokes of a seed head.

import { smooth } from './sfcabinparts.js';
import { Clay, around, cord, craters, drop, loop, lumps, matter, skin, square, sweep, unseen } from './sfcabinsclay.js';
import { BAYS, D, EYE, LOOK, POD, TILT, TURN, arch as archOf, clearings, fromEye, hollow, lerp, lid, mouths, onPod, opened, panes, plus, pod, screens, turned, warnings, web } from './sfcabinsgrown.js';
import { lightGrown } from './sfcockpitgrown.js';

// How the surface of each stuff stands out: bark in long swells, moss in small cushions, a stem hardly at all.
function grain(x, y, z, m) {
  const stem = m[3],
    leaf = m[4],
    bark = Math.max(0, 1 - stem - leaf);
  let d = 0;
  if (bark > 0.02) d += bark * (0.0052 * lumps(x * 9, y * 6, z * 5) + 0.0034 * (1 - 2 * Math.abs(lumps(x * 27 + 3, y * 24, z * 7))) + 0.0012 * lumps(x * 60, y * 40, z * 30) - 0.004 * craters(x * 9, y * 9, z * 9, 0.09));
  if (stem > 0.02) d += stem * (0.0011 * lumps(x * 15, y * 15, z * 15) + 0.0007 * lumps(x * 50, y * 50, z * 20));
  if (leaf > 0.02) d += leaf * (1 - m[6] * 0.8) * (0.0042 * Math.abs(lumps(x * 17, y * 17, z * 17)) + 0.0021 * lumps(x * 46, y * 46, z * 46));
  return d * m[7];
}

const H = hollow([0, -0.05, -0.18], [0.7, 0.6, 0.84]),
  BACK = [0.1, 0.12],
  foot = a => { a = Math.abs(a); return -10.9 - 2.6 * Math.min(1, a / 38) ** 1.5 + (a > 45 ? ((a - 45) / 55) ** 1.3 * 12 : 0); };

const BARK = matter(0x453d2f, { rough: 0.66 }),
  DARK = matter(0x2e2b23, { rough: 0.62 }),
  STEM = matter(0x74704c, { bone: 1, rough: 0.46 }),
  YOUNG = matter(0x7f8a55, { bone: 1, rough: 0.4 }),
  MOSS = matter(0x3c4a2b, { flesh: 1, rough: 0.72 }),
  LEAF = matter(0x3a5634, { flesh: 1, rough: 0.4, clear: 0.42 }),
  OLD = matter(0x4e5230, { flesh: 1, rough: 0.46, clear: 0.34 }),
  TEAL = matter(0x2a4c46, { flesh: 1, rough: 0.36, clear: 0.42 }),
  INNER = matter(0x26291f, { flesh: 1, rough: 0.4 }),
  GLOW = matter(0x9a9c4a, { flesh: 0.95, rough: 0.34, clear: 1 }),
  FILM = matter(0x50683c, { flesh: 1, rough: 0.3, clear: 0.85 }),
  TENDRIL = matter(0x6f6a3c, { flesh: 1, rough: 0.42 }),
  LIP = matter(0x5c6340, { bone: 0.6, flesh: 0.4, rough: 0.4 });
const LIT = { on: 0xffd284, good: 0x9ff0a4, cool: 0x86dfe6, bad: 0xff6a50 };

const sub = (a, b) => a.map((v, i) => v - b[i]),
  unit = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); },
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// A leaf from `a` to its point at `b`, `w` wide to each side, its face to `up`: a rib down the middle, veins that lift its
// skin, its rim rolled a little. `bow`: how high it arches; `cup`: how far its sides bend back (or up, below zero).
function leaf(k, a, b, w, up, m, { bow = 0.02, cup = 0.3, rib = STEM, seed = 0, n = 18 } = {}) {
  const along = unit(sub(b, a)),
    side = unit(cross(along, up)),
    face = cross(side, along),
    long = Math.hypot(...sub(b, a)),
    U = [-1, -0.96, -0.86, -0.7, -0.5, -0.3, -0.13, -0.05, 0, 0.05, 0.13, 0.3, 0.5, 0.7, 0.86, 0.96, 1],
    wide = t => w * (Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.05) ** 0.72) ** 0.8 * (1 - 0.25 * t) + 0.02) * (1 + 0.05 * Math.sin(t * 23 + seed)),
    at = (t, u, h) => {
      const r = wide(t),
        q = bow * Math.sin(Math.PI * t) - cup * u * u * r + h + 0.006 * lumps(t * 3 + seed, u * 1.5, seed);
      return a.map((v, i) => v + along[i] * long * t + side[i] * u * r + face[i] * q);
    };
  sweep(k, n + 1, i => {
    const t = i / n;
    return U.map(u => {
      const v = Math.abs(u),
        h = v > 0.98 ? -0.005 : 0.0022 * Math.max(0, Math.cos(TURN * (t * 6.5 - v * 1.5))) ** 6 * Math.min(1, v * 6) * (1 - v) + (v < 0.06 ? 0 : 0.0016) + (v > 0.8 ? 0.0012 : 0);
      return [...at(t, u, h), m];
    });
  }, { closed: false, face: () => face });
  const R = [0, 0.25, 0.5, 0.75, 0.97].map(t => at(t, 0, 0.0005));
  cord(k, R, [0.0062, 0.0046, 0.0036, 0.0025, 0.001].map(r => r * Math.min(1.5, w / 0.05)), rib, { seg: 8, steps: 4 });
}

export function sekotan(k) {
  const c = new Clay({ grain, most: 0.016 }),
    glow = [];
  opened(c, H, foot, BACK, BARK);
  // stems that wind about one another along `P`: `n` of them, each `r` thick, `q` from the middle
  const braid = (P, r, q, turns, ms, { k: soft = 0.008, closed = false } = {}) => {
    const S = smooth(closed ? [...P, P[0]] : P, 4),
      N = S.length - 1;
    ms.forEach((m, j) => c.rope(S.slice(0, closed ? -1 : undefined).map((p, i) => {
      const t = i / N,
        d = unit(sub(S[Math.min(N, i + 1)], S[Math.max(0, i - 1)])),
        x = unit(cross(d, p)),
        y = cross(x, d),
        w = t * turns * TURN + (j / ms.length) * TURN,
        f = (Array.isArray(q) ? lerp(q[0], q[1], t) : q) * (1 + 0.15 * lumps(i * 0.4, j, 3));
      return p.map((v, u) => v + f * (x[u] * Math.cos(w) + y[u] * Math.sin(w)));
    }), S.slice(0, closed ? -1 : undefined).map((_, i) => (Array.isArray(r) ? lerp(r[0], r[1], i / N) : r) * (1 + 0.12 * lumps(i * 0.5, j, 8))), m, { k: soft, steps: 2, closed }));
  };
  // ---- the sill and the edge of the canopy: three stems in a braid
  const sill = [];
  for (let a = -98; a <= 98; a += 7) sill.push(H.on(a, foot(a) - 1.6, 0.98));
  const over = Array.from({ length: 13 }, (_, i) => H.along(archOf((i / 12) * Math.PI, BACK), 0.98));
  braid([...sill, ...over.slice(1, -1)], 0.0265, 0.0215, 13, [STEM, BARK, YOUNG], { closed: true, k: 0.006 });
  // ---- the ring that holds the round pane, and its spokes
  const RING = 24.5,
    UP = 50,
    onRing = (t, r = RING) => {
      // (an angle `r` about the ring's middle, which stands UP over the bow)
      const [x, y, z] = [Math.sin(r * D) * Math.cos(t), Math.sin(r * D) * Math.sin(t), Math.cos(r * D)],
        [u, v] = [y * Math.cos(UP * D) + z * Math.sin(UP * D), z * Math.cos(UP * D) - y * Math.sin(UP * D)];
      return [Math.atan2(x, v) / D, Math.asin(u) / D];
    };
  braid(Array.from({ length: 16 }, (_, i) => H.on(...onRing((i / 16) * TURN), 0.965)), 0.0125, 0.0115, 9, [STEM, YOUNG, BARK], { closed: true, k: 0.005 });
  // (each spoke leaves the ring as two stems that join)
  const spoke = (t, P, r = 1) => {
    const A = [-0.2, 0.2].map(d => H.on(...onRing(t + d), 0.965)),
      L = P.map(([a, u]) => H.on(a, u, 0.965));
    A.forEach((p, i) => c.rope([p, ...L.map((q, j) => (j ? q : q.map((v, u) => v + (p[u] - q[u]) * 0.12)))], [0.0145, 0.0115, 0.0125, 0.016, 0.026].slice(0, L.length + 1).map(v => v * r), i ? YOUNG : STEM, { k: 0.007 }));
  };
  spoke(-Math.PI / 2 + 0.62, [[24, 20], [31, 8], [36, -3], [39, -14]], 1.1);
  spoke(-Math.PI / 2 - 0.62, [[-24, 20], [-31, 8], [-36, -3], [-39, -14]], 1.1);
  spoke(-0.12, [[52, 38], [66, 26], [76, 13], [82, -5]]);
  spoke(Math.PI + 0.12, [[-52, 38], [-66, 26], [-76, 13], [-82, -5]]);
  spoke(Math.PI / 2 - 0.75, [[68, 72], [84, 60], [97, 46]], 1.2);
  spoke(Math.PI / 2 + 0.75, [[-68, 72], [-84, 60], [-97, 46]], 1.2);

  // ---- the ledges: roots of the braid, with moss along their inner side
  k.both(e => {
    const m = p => [p[0] * e, p[1], p[2]],
      s = e > 0 ? 0 : 7;
    c.rope([[0.38, -0.34, -0.66], [0.51, -0.335, -0.4], [0.575, -0.335, -0.1], [0.56, -0.34, 0.22], [0.45, -0.33, 0.46]].map(m), [0.075, 0.092, 0.1, 0.095, 0.085], BARK, { k: 0.06 });
    c.rope([[0.415, -0.29, -0.42], [0.475, -0.274, -0.22], [0.49, -0.274, 0.02], [0.455, -0.28, 0.26]].map(m), [0.034, 0.056, 0.06, 0.046], MOSS, { k: 0.014 });
    // roots that come down out of the braid into them, each parted in two at its foot
    for (const [a, z, r] of [[50, -0.44, 0.021], [64, -0.32, 0.025], [79, -0.13, 0.022], [92, 0.05, 0.026], [104, 0.2, 0.022]]) {
      const p = H.on(a * e, foot(Math.min(98, a)) - 2, 0.95),
        q = [e * 0.585, -0.225, lerp(p[2], z, 0.8)];
      c.rope([p, [p[0] * 0.985 + 0.01 * lumps(a, s, 1), lerp(p[1], -0.225, 0.5), lerp(p[2], z, 0.4)], q], [r * 1.25, r * 0.85, r], a % 2 ? BARK : STEM, { k: 0.02 });
      for (const f of [-1, 1]) c.rope([q, [e * 0.578, -0.262, z + f * 0.026], [e * (0.565 - 0.012 * f), -0.3, z + f * 0.05]], [r * 0.85, r * 0.62, r * 0.8], a % 2 ? BARK : STEM, { k: 0.018 });
    }
    // buds in the wall between them: light behind a skin, two husks that have drawn apart from it
    for (const [a, u, w, h] of [[57, -18.5, 0.036, 0.04], [71.5, -17, 0.05, 0.044], [86, -14.5, 0.05, 0.046], [98.5, -11, 0.04, 0.046]]) {
      const t = -a * e * D,
        p = H.on(a * e, u, 0.99);
      c.egg(p, [w * 1.25, h * 1.2, 0.03], DARK, { k: 0.02, ry: t });
      c.egg(H.on(a * e, u, 0.965), [w, h, 0.03], GLOW, { k: 0.004, ry: t });
      for (const f of [-1, 1]) c.egg(plus(H.on(a * e, u, 0.962), turned([f * w * 0.72, 0, 0], 0, t)), [w * 0.55, h * 1.12, 0.036], f * e > 0 ? OLD : MOSS, { k: 0.0035, ry: t + f * 0.35, rz: f * -0.16 });
      glow.push([...H.on(a * e, u, 0.86), 0.0042]);
    }
    // the floor: roots side by side, moss between his feet
    for (const [x, r, w] of [[0.045, 0.024, 0.5], [0.115, 0.03, 1.3], [0.185, 0.024, 2.2], [0.255, 0.04, 0.8], [0.33, 0.05, 1.9]]) c.rope([[x * 1.3, -0.44 - 0.02 * w, -0.86], [x * 1.12 + 0.012 * lumps(w, s, 1), -0.6, -0.72], [x + 0.016 * lumps(w, s, 3), -0.645 + x * 0.12, -0.45], [x * 1.06 + 0.02 * lumps(w, s, 5), -0.655 + x * 0.2, -0.12], [x * 1.3, -0.62 + x * 0.25, 0.22]].map(m), [r * 1.4, r, r * 1.1, r * 0.95, r * 1.3], w > 1.5 ? STEM : BARK, { k: 0.016 });
    for (const [x, y, z, r] of [[0.2, -0.575, -0.36, 0.07], [0.22, -0.565, -0.2, 0.085], [0.235, -0.55, -0.02, 0.09]]) c.egg(m([x, y, z]), [r * 0.8, 0.04, r * 1.05], MOSS, { k: 0.02 });
  });
  // ---- behind him: stems that meet over his head as in a vault, bark between, and a cushion of moss for his head
  k.both(e => {
    for (const [a, b, r] of [[112, 10, 0.021], [127, 6, 0.0235], [142, 2, 0.022], [157, 0, 0.024]]) {
      const P = [74, 58, 40, 20, 2, -16, -32].map((u, i) => H.on(e * (a + b * (u / 74) ** 2 + 2 * lumps(i * 0.9, a, e)), u, 0.955));
      braid(P, [r * 0.55, r], [r * 0.5, r * 0.75], 2.2 * e, [STEM, a % 2 ? YOUNG : BARK]);
    }
  });
  c.egg([0, -0.63, 0.2], [0.26, 0.12, 0.31], MOSS, { k: 0.05 });
  k.both(e => c.rope([[e * 0.2, -0.5, 0.42], [e * 0.18, -0.2, 0.5], [e * 0.12, 0.08, 0.52]], [0.1, 0.1, 0.07], MOSS, { k: 0.03 }));

  // ---- the shelf with the three screens, in a brow of stems that part and meet again
  for (const [x, y, z, ry, bay] of BAYS) c.block(plus([x, y, z], turned([0, 0.002, -0.0365], TILT, ry)), [bay === 1 ? 0.092 : 0.091, 0.074, 0.032], 0.02, INNER, { k: 0.016, rx: TILT, ry });
  c.rope([[-0.52, -0.19, -0.6], [-0.4, -0.118, -0.56], [-0.26, -0.098, -0.523], [-0.1, -0.0945, -0.514], [0.06, -0.095, -0.514], [0.25, -0.098, -0.522], [0.4, -0.118, -0.56], [0.52, -0.19, -0.6]], [0.034, 0.024, 0.016, 0.0165, 0.0165, 0.016, 0.024, 0.034], STEM, { k: 0.012 });
  c.rope([[-0.54, -0.16, -0.62], [-0.4, -0.104, -0.585], [-0.24, -0.094, -0.545], [0, -0.0885, -0.536], [0.24, -0.094, -0.545], [0.4, -0.104, -0.585], [0.54, -0.16, -0.62]], [0.03, 0.02, 0.0165, 0.018, 0.0165, 0.02, 0.03], YOUNG, { k: 0.01 });
  c.rope([[-0.46, -0.2, -0.68], [-0.2, -0.135, -0.63], [0, -0.13, -0.63], [0.2, -0.135, -0.63], [0.46, -0.2, -0.68]], [0.08, 0.05, 0.047, 0.05, 0.08], BARK, { k: 0.04 });
  c.rope([[-0.46, -0.32, -0.6], [-0.27, -0.262, -0.556], [-0.09, -0.25, -0.553], [0.09, -0.25, -0.553], [0.27, -0.262, -0.556], [0.46, -0.32, -0.6]], [0.036, 0.019, 0.0155, 0.0155, 0.019, 0.036], STEM, { k: 0.014 });
  for (const x of [-0.262, 0.262]) c.rope([[x * 1.02, -0.1, -0.54], [x, -0.165, -0.53], [x * 1.04, -0.26, -0.56]], [0.015, 0.011, 0.016], YOUNG, { k: 0.014 });
  c.rope([[-0.15, -0.088, -0.505], [-0.08, -0.0845, -0.5], [0, -0.084, -0.499], [0.08, -0.0845, -0.5], [0.15, -0.088, -0.505]], [0.01, 0.0145, 0.0145, 0.0145, 0.01], MOSS, { k: 0.008 });
  // its trunk: a bole of roots that spreads over the floor, a hollow in it with the ship's own light
  c.block([0, -0.42, -0.76], [0.4, 0.22, 0.07], 0.05, DARK, { k: 0.04 });
  c.egg([0, -0.4, -0.69], [0.2, 0.1, 0.07], GLOW, { k: 0.02 });
  for (let i = 0; i < 11; i++) {
    const x = (i - 5) * 0.066,
      w = 0.018 * lumps(i * 2.3, 5, 1),
      bend = Math.abs(i - 5) < 3 ? (x < 0 ? -1 : 1) * 0.045 * (1 - Math.abs(i - 5) / 3.4) : 0;
    c.rope([[x * 0.95, -0.262, -0.565], [x + w + bend * 0.5, -0.33, -0.612], [x + bend + (i === 5 ? 0.05 : 0), -0.41, -0.622], [x * 1.06 - w, -0.5, -0.615], [x * 1.25 + w, -0.6, -0.56], [x * 1.55 + w * 2, -0.665, -0.4]], [0.018, 0.0165, 0.0165, 0.021, 0.022, 0.012], [BARK, STEM, BARK, YOUNG][i % 4], { k: 0.012 });
  }
  glow.push([0, -0.38, -0.555, 0.01], [-0.12, -0.41, -0.57, 0.004], [0.12, -0.41, -0.57, 0.004]);

  // ---- the eye it lends him to aim with: the end of a young shoot, still half curled
  const [erx, ery] = LOOK;
  braid([[-0.5, -0.27, -0.63], [-0.45, -0.16, -0.63], [-0.375, -0.075, -0.592], fromEye([-0.008, -0.01, -0.05])], [0.027, 0.017], [0.022, 0.014], 1.6, [STEM, YOUNG, BARK]);
  c.egg(fromEye([0, 0, -0.026]), [0.066, 0.066, 0.042], INNER, { k: 0.014, rx: erx, ry: ery });
  c.rope(Array.from({ length: 12 }, (_, i) => { const t = i / 11, a = -2.5 + t * 5.4, r = 0.0675 + 0.004 * t; return fromEye([Math.cos(a) * r, Math.sin(a) * r, -0.014 + 0.004 * t]); }), Array.from({ length: 12 }, (_, i) => lerp(0.0165, 0.0065, i / 11)), YOUNG, { k: 0.006 });
  // ---- by the shelf on each side, what tells him how the ship is: half of a seed's shell, open towards him
  k.both(e => {
    braid([[e * 0.53, -0.37, -0.5], [e * 0.48, -0.27, -0.525], pod(e, [0.012 * e, -0.025, -0.055])], [0.04, 0.026], [0.03, 0.02], e * 0.8, [BARK, STEM, YOUNG], { k: 0.016 });
    c.egg(pod(e, [0, 0, -0.03]), [0.101, 0.109, 0.05], BARK, { k: 0.016, rx: POD[0], ry: -e * POD[1] });
    c.egg(pod(e, [0, 0, 0.073]), [0.094, 0.1, 0.077], INNER, { k: 0.005, cut: true, rx: POD[0], ry: -e * POD[1] });
    const n = 14,
      rr = (f, z) => loop(n, i => { const a = (i / n) * TURN; return pod(e, [Math.cos(a) * 0.0965 * f, Math.sin(a) * 0.1025 * f + 0.004 * Math.max(0, Math.sin(a)) ** 6, z]); });
    c.rope(rr(1, 0.003), 0.0108, STEM, { k: 0.007 });
    c.rope(rr(1.085, -0.012), 0.0105, OLD, { k: 0.007 });
  });
  // tendrils from them along the ledges
  k.both(e => {
    for (const [p, r] of [
      [[[0.455, -0.22, -0.425], [0.5, -0.24, -0.36], [0.535, -0.243, -0.24], [0.55, -0.243, -0.1], [0.555, -0.246, 0.06], [0.52, -0.255, 0.25]], 0.0095],
      [[[0.47, -0.2, -0.43], [0.535, -0.215, -0.36], [0.556, -0.232, -0.23], [0.535, -0.236, -0.1], [0.578, -0.232, 0.05], [0.56, -0.22, 0.2]], 0.0075]
    ]) c.rope(p.map(q => [q[0] * e, q[1], q[2]]), p.map((_, i) => r * (1 + 0.15 * lumps(i, r * 900, e))), TENDRIL, { k: 0.007 });
  });
  // ---- at his left the seeds it was grown from, in a nest of moss; at his right three pitchers, with something bright in them
  const NEST = [-0.515, -0.225, -0.05];
  c.egg(plus(NEST, [0, -0.028, 0]), [0.075, 0.04, 0.085], MOSS, { k: 0.02 });
  c.egg(plus(NEST, [0.002, 0.016, 0]), [0.053, 0.036, 0.062], INNER, { k: 0.008, cut: true });
  [[0.53, -0.09, 0.03, 0.085], [0.548, 0.0, 0.0245, 0.066], [0.512, 0.055, 0.02, 0.05]].forEach(([x, z, r, h], i) => {
    const at = t => [x + 0.01 * t * (i - 1), -0.275 + h * t, z + 0.012 * t * t];
    c.rope([at(-0.1), at(0.35), at(0.75), at(1)], [r * 0.7, r * 1.02, r * 0.84, r * 1.04], i === 1 ? TEAL : OLD, { k: 0.01, steps: 4 });
    c.egg(at(1.12), [r * 0.8, r * 1.5, r * 0.8], GLOW, { k: 0.004, cut: true });
    glow.push([...plus(at(1), [0, 0.012, 0]), 0.0011]);
  });

  clearings(c, INNER);
  skin(k, c, around({ out: 0.016, across: [-180, [-150, 9], [-108, 3.8], [-50, 1.8], [50, 1.1], [108, 1.8], [150, 3.6], [180, 9]], up: [-89.95, [-89, 0.3], [-64, 9], [-38, 1.6], [4, 1.05], [40, 1.2], [60, 1.4], [87, 2.6], [89.95, 0.3]] }));

  // ================ what is finer than the net: leaves, lips, strings
  k.both(e => {
    const m = p => [p[0] * e, p[1], p[2]],
      wall = (a, u, o) => H.on(a * e, u, o),
      green = [LEAF, OLD, TEAL];
    // over the ledge, from the foot of each root back along the wall
    [[-0.475, 0.2, 0.05, 0.075], [-0.36, 0.23, 0.058, 0.1], [-0.2, 0.25, 0.064, 0.09], [-0.03, 0.25, 0.062, 0.1], [0.13, 0.24, 0.06, 0.085]].forEach(([z, l, w, r], i) => leaf(k, m([0.59 - 0.05 * Math.max(0, -z - 0.25), -0.268, z]), m([0.555 - 0.03 * (i % 2), -0.247 + r * 0.25, z + l]), w, [-e * 0.75, 0.75, 0.05], green[i % 3], { bow: 0.026, seed: i + (e > 0 ? 0 : 9) }));
    // under the shelf, down over the bole
    [[0.36, -0.285, -0.585, 0.36, -0.49, 0.062], [0.285, -0.27, -0.572, 0.262, -0.45, 0.052], [0.425, -0.31, -0.57, 0.455, -0.53, 0.06]].forEach(([x, y, z, x1, y1, w], i) => leaf(k, m([x, y, z]), m([x1, y1, z + 0.02]), w, [-e * 0.25, 0.2, 1], green[(i + 1) % 3], { bow: 0.028, seed: 20 + i + e }));
    // from the braid behind his shoulder, up over the vault
    [[112, 8, 119, 47, 0.085], [126, -4, 134, 34, 0.09], [118, -22, 126, 12, 0.085], [140, 12, 150, 48, 0.09], [106, 34, 116, 68, 0.08]].forEach(([a, u, a1, u1, w], i) => leaf(k, wall(a, u, 0.93), wall(a1, u1, 0.9), w, sub([0, 0, 0], wall((a + a1) / 2, (u + u1) / 2, 1)), green[(i + 2) % 3], { bow: 0.03, seed: 30 + i + e }));
    // and two that stand in the corner of the sill, small
    leaf(k, wall(46, -14, 0.93), wall(52, -4.5, 0.9), 0.022, [-e * 0.6, 0.1, 0.8], LEAF, { bow: 0.01, seed: 41 + e, n: 12 });
    leaf(k, wall(46.5, -14.5, 0.925), wall(58, -11, 0.89), 0.02, [-e * 0.6, 0.5, 0.6], OLD, { bow: 0.01, seed: 43 + e, n: 12 });
  });
  mouths(k, LIP, MOSS);
  k.at(...EYE, erx, ery, 0, () => {
    k.scopeScreen(0.098, true);
    const n = 40,
      a = i => (i / n) * TURN;
    cord(k, loop(n, i => [Math.cos(a(i)) * 0.0532, Math.sin(a(i)) * 0.0532, 0.0028]), loop(n, () => 0.005), LIP, { seg: 10, steps: 3, close: false, to: [0, 0, 9] });
  });
  // (tendrils that hold the eye's stem, and coil at their ends)
  for (const [s, r] of [[0, 0.011], [1, 0.008]]) cord(k, Array.from({ length: 16 }, (_, i) => { const t = i / 15, a = t * 9 + s * 2, q = t < 0.6 ? 0 : (t - 0.6) / 0.4; return plus([lerp(-0.452, -0.372, t), lerp(-0.18, -0.092, t), lerp(-0.6, -0.553, t)], [Math.cos(a) * r * (2.4 - 1.5 * q), Math.sin(a) * r * (2 - q), 0.012 + 0.006 * Math.sin(a)]); }), Array.from({ length: 16 }, (_, i) => lerp(0.0042, 0.0018, i / 15)), YOUNG, { seg: 8, steps: 4 });
  // films of thin skin where the spokes leave ring and sill
  const G = (e, A, B, deep) => web(k, H, A.map(([a, u]) => [a * e, u]), B.map(([a, u]) => [a * e, u]), deep, FILM, YOUNG);
  k.both(e => {
    G(e, [[39, -14], [36, -3], [33, 5]], [[39, -13], [29, -12.6], [20, -12]], 0.45);
    G(e, [[39, -14], [36, -3], [33, 5]], [[39, -13], [49, -13], [58, -11.5]], 0.45);
    G(e, [[82, -5], [76, 13], [73, 18]], [[82, -4], [72, -8], [63, -10]], 0.45);
    const r = t => onRing(t);
    G(e, [[24, 20], [27, 15], [29, 11]], [[24, 20], r(-0.75), r(-0.45)].map(([a, u]) => [a, u]), 0.4);
    G(e, [[52, 38], [59, 32], [66, 26]], [[52, 38], r(-0.42), r(-0.7)], 0.4);
    G(e, [[52, 38], [59, 32], [66, 26]], [[52, 38], r(0.25), r(0.5)], 0.4);
  });
  // the seeds
  [[0.013, 0, -0.022, 0.4, 0.3], [-0.016, 0, -0.006, -0.5, 1.4], [0.008, 0.001, 0.028, 0.2, 2.4]].forEach(([x, y, z, rx, ry], i) => k.at(NEST[0] + x, NEST[1] - 0.008 + y, NEST[2] + z, rx, ry, 1.2, () => {
    const n = 10;
    cord(k, Array.from({ length: n + 1 }, (_, j) => [0, (j / n - 0.5) * 0.05, 0]), Array.from({ length: n + 1 }, (_, j) => 0.0008 + 0.0165 * Math.sin((j / n) * Math.PI) ** 0.8 * (1 - 0.25 * (j / n))), i === 1 ? STEM : BARK, { seg: 22, steps: 3 });
    for (let q = 0; q < 6; q++) { const a = (q / 6) * TURN; cord(k, [0.08, 0.3, 0.55, 0.8, 0.95].map(t => { const r = 0.0008 + 0.0167 * Math.sin(t * Math.PI) ** 0.8 * (1 - 0.25 * t); return [Math.cos(a) * r, (t - 0.5) * 0.05, Math.sin(a) * r]; }), [0.0008, 0.0013, 0.0014, 0.0012, 0.0006], YOUNG, { seg: 6, steps: 3 }); }
  }));
  glow.push([NEST[0], NEST[1] + 0.03, NEST[2], 0.0012]);

  // ================ what tells him something
  screens(k);
  warnings(k, LIT, [LIP, STEM]);
  // the ship, at his left: a leaf's four veins, along which buds light from its foot outwards
  const P = (e, x, y, fn) => onPod(k, c, e, x, y, fn);
  [['shield', LIT.cool, 152], ['hullLeft', LIT.good, 111], ['thrust', LIT.on, 69], ['heatNow', LIT.bad, 28]].forEach(([name, hex, dir]) => {
    for (let i = 0; i < 8; i++) {
      const r = 0.0235 + i * 0.0089,
        a = (dir + (dir - 90) * -0.1 * (i / 7)) * D,
        w = 0.0072 + i * 0.0006;
      P(-1, Math.cos(a) * r, -0.026 + Math.sin(a) * r * 1.02, () => k.at(0, 0, 0.0012, 0, 0, a - Math.PI / 2, () => drop(k, w * 1.75, w, hex, name, { edge: (i + 0.5) / 8, level: 1.8, seg: 14 })));
    }
  });
  [['shield', LIT.cool], ['shieldLow', LIT.bad], ['ion', LIT.cool]].forEach(([n, h], i) => P(-1, (i - 1) * 0.034, -0.058 - (i === 1 ? 0.009 : 0), () => (drop(k, 0.0165, 0.015, h, n), lid(k, 0.0165, 0.015, LIP))));
  // what it carries, at his right: six peas in two pods, the warnings below
  for (let i = 0; i < 6; i++) {
    const q = i % 3,
      top = i < 3;
    P(1, (q - 1) * 0.0345, (top ? 0.052 : 0.012) - 0.006 * (q - 1) ** 2, () => (drop(k, 0.026, 0.0255, LIT.on, 'arm' + (i + 1), { level: 1.45, high: 0.55 }), lid(k, 0.026, 0.0255, i % 2 ? LIP : YOUNG)));
  }
  [['hull', LIT.bad], ['fire', LIT.bad], ['power', LIT.good]].forEach(([n, h], i) => P(1, (i - 1) * 0.033, -0.037 - (i === 1 ? 0.008 : 0), () => (drop(k, 0.0165, 0.015, h, n), lid(k, 0.0165, 0.015, LIP))));

  // ================ what moves
  // a shoot with a bud at its head, that fits his hand; two tendrils have wound up it
  k.mover('stick', [0, -0.68, -0.3], () => {
    const g = new Clay({ grain, most: 0.006 });
    g.rope([[0, -0.73, -0.27], [0.008, -0.61, -0.31], [-0.004, -0.52, -0.33], [0, -0.45, -0.326], [0, -0.39, -0.318], [0, -0.335, -0.306], [0, -0.312, -0.3]], [0.055, 0.024, 0.021, 0.0235, 0.029, 0.0275, 0.019], STEM, { k: 0.02 });
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5, [x, z] = [Math.cos(a), Math.sin(a)]; g.rope([[x * 0.012, -0.46, -0.326 + z * 0.012], [x * 0.026, -0.41, -0.321 + z * 0.026], [x * 0.0275, -0.36, -0.311 + z * 0.0275], [x * 0.02, -0.322, -0.302 + z * 0.02]], [0.011, 0.0135, 0.0095, 0.002], i % 2 ? OLD : MOSS, { k: 0.004 }); }
    skin(k, g, square([-0.075, -0.77, -0.4], [0.075, -0.28, -0.2], 0.0064));
    for (const s of [0, 1]) cord(k, Array.from({ length: 15 }, (_, i) => { const t = i / 14, a = t * 11 + s * 3.1, r = lerp(0.045, 0.027, Math.min(1, t * 2.2)); return [Math.cos(a) * r, lerp(-0.7, -0.44, t), -0.28 - 0.047 * Math.min(1, t * 1.8) + Math.sin(a) * r]; }), Array.from({ length: 15 }, (_, i) => lerp(0.0065, 0.003, i / 14)), s ? YOUNG : TENDRIL, { seg: 8, steps: 4 });
    k.at(0, -0.3065, -0.293, -Math.PI / 2 + 0.35, 0, 0, () => drop(k, 0.026, 0.026, LIT.bad, 'panel', { level: 0.5, high: 0.6, seg: 24 }));
  });
  // and a rolled fern he draws along the ledge to make it run
  k.mover('throttle', [-0.47, -0.3, -0.3], () => {
    const N = 26,
      at = t => { const a = -0.6 + t * 10.2, r = 0.034 * (1 - t) ** 0.75 + 0.004; return [-0.468 + 0.006 * t, -0.208 + Math.sin(a) * r, -0.3 - Math.cos(a) * r]; };
    cord(k, [[-0.47, -0.31, -0.275], [-0.47, -0.27, -0.268], [-0.469, -0.238, -0.283]].concat(Array.from({ length: N }, (_, i) => at(i / (N - 1))).slice(2)), [0.021, 0.016, 0.0135].concat(Array.from({ length: N }, (_, i) => lerp(0.0125, 0.0055, i / (N - 1))).slice(2)), YOUNG, { seg: 14, steps: 3, to: [9, -0.2, -0.3] });
    k.at(-0.449, -0.208, -0.3, 0, Math.PI / 2, 0, () => drop(k, 0.018, 0.018, LIT.good, 'boost', { level: 0.7, high: 0.5, seg: 20 }));
  });

  // ================ the canopy's skin, and the ship ahead of him
  panes(k, H, foot);
  k.outer(() => {
    const h = new Clay({ grain: (x, y, z, m) => 1.6 * grain(x / 2, y / 2, z / 2, m), most: 0.04 }),
      HULL = matter(0x4d5a4a, { flesh: 0.9, rough: 0.38 }),
      RIB = matter(0x7b7a52, { bone: 1, rough: 0.44 }),
      EDGE = matter(0x54486a, { flesh: 0.9, rough: 0.36 });
    h.rope([[0, -1.3, 0.4], [0, -1.2, -0.9], [0, -1.05, -1.8], [0, -1.08, -2.7], [0, -1.22, -3.5]], [0.95, 0.85, 0.6, 0.38, 0.14], HULL, { k: 0.1 });
    h.rope([[0, -0.4, -1.1], [0, -0.47, -1.8], [0, -0.7, -2.6], [0, -1.05, -3.5]], [0.05, 0.045, 0.04, 0.03], RIB, { k: 0.03 });
    k.both(e => {
      h.rope([[0.7, -0.8, -0.7], [0.62, -0.78, -1.6], [0.42, -0.86, -2.5], [0.12, -1.1, -3.4]].map(p => [p[0] * e, p[1], p[2]]), [0.06, 0.05, 0.045, 0.03], RIB, { k: 0.03 });
      h.rope([[1.2, -1.15, -0.4], [1.1, -1.1, -1.5], [0.8, -1.12, -2.6]].map(p => [p[0] * e, p[1], p[2]]), [0.3, 0.24, 0.1], EDGE, { k: 0.08 });
    });
    skin(k, h, around({ across: [-75, [75, 1.7]], up: [-50, [0, 1.7]], from: 1.12, to: 6.5, out: 0.028, wrap: false }));
  });
  k.light = () => {
    lightGrown(k, glow);
    unseen(k.inside);
  };
}
