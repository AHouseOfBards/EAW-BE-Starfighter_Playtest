// The coralskipper's cabin (Yuuzhan Vong), grown in one lump (sfcabinsclay.js). A hollow in black-violet coral under one
// raked canopy, which thick veins part into panes; its rim is a rope of coral that runs down into the ledges. What glows is
// skin with light behind it, seen through a lattice, as on the ship's own console in the books' pictures. Nothing in it was
// ever cut, bent or bolted.

import { smooth } from './sfcabinparts.js';
import { Clay, GROWN, around, cord, craters, drop, loop, lumps, matter, skin, square, unseen } from './sfcabinsclay.js';
import { lightGrown } from './sfcockpitgrown.js';

const D = Math.PI / 180,
  TURN = Math.PI * 2,
  lerp = (a, b, t) => a + (b - a) * t,
  turned = (p, rx, ry) => {
    // (a place in the frame Kit.at makes with these two turns)
    const [x, y0, z0] = p,
      y = y0 * Math.cos(rx) - z0 * Math.sin(rx),
      z = y0 * Math.sin(rx) + z0 * Math.cos(rx);
    return [x * Math.cos(ry) + z * Math.sin(ry), y, z * Math.cos(ry) - x * Math.sin(ry)];
  },
  plus = (a, b) => a.map((v, i) => v + b[i]);

// How the surface of each stuff stands out: coral in crusts and craters, bone and flesh in soft swellings.
export function grain(x, y, z, m) {
  const bone = m[3],
    flesh = m[4],
    coral = Math.max(0, 1 - bone - flesh);
  let d = 0;
  // (`m[7]`: how much of it a thin thing can bear)
  if (coral > 0.02) {
    const a = lumps(x * 8, y * 8, z * 8),
      b = 1 - 2 * Math.abs(lumps(x * 19 + 3, y * 19, z * 19));
    d += coral * (0.0075 * a + 0.0035 * b + 0.0022 * lumps(x * 44, y * 44, z * 44) - 0.0085 * craters(x * 21, y * 21, z * 21, 0.42));
  }
  if (bone > 0.02) d += bone * (0.0026 * lumps(x * 15, y * 15, z * 15) + 0.0012 * lumps(x * 40, y * 40, z * 40));
  if (flesh > 0.02) d += flesh * (1 - m[6] * 0.7) * (0.0036 * lumps(x * 13, y * 13, z * 13) + 0.002 * lumps(x * 36, y * 36, z * 36));
  return d * m[7];
}

// The hollow: an egg about the pilot, and where a line of sight (degrees across and up) meets its wall.
const EGG = { at: [0, -0.06, -0.2], r: [0.68, 0.62, 0.86] };
function onEgg(a, u, out = 1) {
  const d = [Math.sin(a * D) * Math.cos(u * D), Math.sin(u * D), -Math.cos(a * D) * Math.cos(u * D)];
  return alongEgg(d, out);
}
function alongEgg(d, out = 1) {
  const o = EGG.at.map((v, i) => -v / EGG.r[i]),
    e = d.map((v, i) => v / EGG.r[i]),
    A = e.reduce((s, v) => s + v * v, 0),
    B = e.reduce((s, v, i) => s + v * o[i], 0),
    C = o.reduce((s, v) => s + v * v, 0) - 1,
    t = ((-B + Math.sqrt(B * B - A * C)) / A) * out;
  return d.map(v => v * t);
}
// The canopy's foot: how high it stands, degrees, across from straight ahead.
const foot = a => { a = Math.abs(a); return -11.5 + 2.2 * Math.min(1, a / 45) + (a > 45 ? ((a - 45) / 55) ** 1.4 * 8.5 : 0); };
const arch = t => { const l = [Math.cos(t), Math.sin(t), 0.17 + 0.3 * Math.sin(t)], h = Math.hypot(...l); return l.map(v => v / h); };

const a0 = pts => pts[0][0] * 0.13;

// ---------------------------------------------------------------- what it is made of

const CORAL = matter(0x2b222d, { rough: 0.6 }),
  CRUST = matter(0x3a2d2b, { rough: 0.58, bone: 0.12 }),
  BONE = matter(0xa08a6e, { bone: 1, rough: 0.46 }),
  FLESH = matter(0x552b27, { flesh: 1, rough: 0.34 }),
  HIDE = matter(0x38242a, { flesh: 1, rough: 0.42 }),
  MOUTH = matter(0x321614, { flesh: 1, rough: 0.26 }),
  SKIN = matter(0xc8742c, { flesh: 0.95, rough: 0.3, clear: 1 }),
  VILLIP = matter(0x3a2823, { flesh: 1, rough: 0.28 }),
  WEB = matter(0x4a2826, { flesh: 1, rough: 0.24, clear: 0.8 }),
  CORD = matter(0x54261a, { flesh: 1, rough: 0.36 }),
  PALE = matter(0x7d6250, { flesh: 1, rough: 0.34 });
const LIT = { on: 0xff9a3c, good: 0x7fe6b0, cool: 0xffd28c, bad: 0xff3a22 };

export function vongSkipper(k) {
  const c = new Clay({ grain, most: 0.022 }),
    glow = [];
  // ---- the shell, and what is taken out of it for the canopy
  const [ex, ey, ez] = EGG.at,
    [ra, rb, rc] = EGG.r,
    egg = (x, y, z) => {
      x = (x - ex) / ra;
      y = (y - ey) / rb;
      z = (z - ez) / rc;
      const u = Math.sqrt(x * x + y * y + z * z),
        v = Math.sqrt((x / ra) ** 2 + (y / rb) ** 2 + (z / rc) ** 2);
      return v < 1e-6 ? -0.6 : (u * (u - 1)) / v;
    };
  c.form((x, y, z) => { const e = egg(x, y, z); return Math.max(-e, e - 0.07); }, CORAL, { k: 0.001 });
  c.form((x, y, z) => {
    const h = Math.hypot(x, z),
      a = Math.atan2(x, -z) / D,
      f = foot(Math.max(-112, Math.min(112, a))) * D;
    // (in metres off the edge, or `near` would leave it out too soon)
    return Math.max((Math.sin(f) * h - Math.cos(f) * y) * 0.95, (z - 0.17 * Math.hypot(x, y) - 0.3 * y) * 0.8);
  }, null, { k: 0.015, cut: true });
  // ---- its rim: a rope of coral, thick as a wrist, and a thinner one wound about it
  const sill = [];
  for (let a = -100; a <= 100; a += 10) sill.push(onEgg(a, foot(a) - 1, 0.985));
  const over = Array.from({ length: 15 }, (_, i) => alongEgg(arch(((i + 0.0) / 14) * Math.PI), 0.985)),
    rim = [...sill, ...over.slice(1, -1)];
  c.rope(rim, rim.map((p, i) => 0.041 + 0.012 * lumps(i * 0.7, 1.5, 2) + (i > 20 ? 0.012 : 0)), CORAL, { k: 0.04, closed: true });
  c.rope(rim.map((p, i) => { const l = Math.hypot(...p), t = i * 1.5; return p.map((v, q) => (v * (l - 0.03 - 0.018 * Math.cos(t))) / l + (q === 1 ? 0.03 * Math.sin(t) : 0)); }), rim.map((_, i) => 0.015 + 0.006 * lumps(i, 4, 7)), CRUST, { k: 0.022, closed: true });
  // ---- the veins that hold its skin
  const vein = (pts, r0, r1, r2, m = CRUST, o = 0.965) => c.rope(pts.map(([a, u]) => onEgg(a, u, o)), pts.map((_, i) => { const t = i / (pts.length - 1); return lerp(lerp(r0, r1, Math.min(1, t * 2.4)), r2, Math.max(0, t * 2 - 1)) * (1 + 0.16 * lumps(i * 1.3 + pts[0][0], 2, 5)); }), m, { k: 0.045 });
  const wound = (pts, r0, r1, r2, turns, m = CORAL) => {
    vein(pts, r0, r1, r2);
    // (two more wind about it, as roots do)
    const P = smooth(pts.map(([a, u]) => onEgg(a, u, 0.965)), 4),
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
    }), P.map((_, i) => { const t = i / n; return lerp(lerp(r0, r1, Math.min(1, t * 2.4)), r2, Math.max(0, t * 2 - 1)) * (0.62 - half * 0.16 + 0.1 * lumps(i * 0.7, 3 + half, a0(pts))); }), half ? CRUST : m, { k: 0.006, steps: 2 });
  };
  const L = [-19, 42],
    R = [21, 40];
  wound([[-46, -11], [-41, 2], [-35, 16], [-27, 30], L], 0.043, 0.0165, 0.022, 1.6);
  wound([[44, -11], [40, 3], [35, 17], [29, 29], R], 0.043, 0.0175, 0.021, 1.35);
  vein([L, [-8, 47], [6, 47.5], R], 0.022, 0.015, 0.02);
  vein([L, [-20, 56], [-14, 70], [2, 84]], 0.024, 0.02, 0.034);
  vein([R, [27, 55], [38, 68], [80, 78]], 0.024, 0.019, 0.032);
  wound([[-27, 30], [-48, 33], [-69, 27], [-88, 19], [-101, 14]], 0.022, 0.015, 0.034, 1.2);
  wound([[29, 29], [47, 36], [63, 33], [82, 25], [101, 20]], 0.022, 0.015, 0.034, -1.3);
  vein([[-69, 27], [-72, 14], [-70, 2], [-74, -8]], 0.018, 0.014, 0.03);
  vein([[63, 33], [70, 47], [88, 56]], 0.017, 0.013, 0.03);
  vein([[82, 25], [80, 12], [84, -4]], 0.018, 0.014, 0.032);

  // ---- the ledges: from under the rim down to where his arms lie, with a lap of hide on them
  k.both(e => {
    const m = p => [p[0] * e, p[1], p[2]],
      n = e > 0 ? 0 : 7;
    c.rope([[0.38, -0.33, -0.66], [0.5, -0.33, -0.4], [0.565, -0.335, -0.1], [0.55, -0.34, 0.22], [0.45, -0.33, 0.46]].map(m), [0.08, 0.095, 0.105, 0.1, 0.09], CORAL, { k: 0.07 });
    c.rope([[0.4, -0.285, -0.42], [0.47, -0.272, -0.22], [0.485, -0.275, 0.02], [0.45, -0.28, 0.24]].map(m), [0.03, 0.055, 0.06, 0.04], HIDE, { k: 0.018 });
    // ropes of coral that come down out of the rim into them
    for (const [a, z, r] of [[52, -0.46, 0.03], [66, -0.3, 0.022], [79, -0.12, 0.032], [93, 0.05, 0.026]]) {
      const p = onEgg(a * e, foot(a) - 1, 0.95);
      c.rope([p, [p[0] * 0.98 + 0.012 * lumps(a, n, 1), p[1] - 0.09, lerp(p[2], z, 0.5)], [e * (0.57 + 0.02 * lumps(a, n, 3)), -0.27, z]], [r * 1.5, r * 0.8, r * 1.5], a % 2 ? CRUST : CORAL, { k: 0.04 });
    }
    // lit skin between them, behind a lattice
    for (const [a, u, w, h] of e < 0 ? [[-59, -17, 0.075, 0.042], [-73.5, -15.5, 0.05, 0.05], [-87, -14, 0.062, 0.048]] : [[59, -17, 0.066, 0.044], [72, -16, 0.055, 0.044], [87, -14, 0.07, 0.05]]) {
      const p = onEgg(a, u, 1),
        t = -a * D;
      c.egg(p, [w, h, 0.032], SKIN, { k: 0.012, cut: true, ry: t });
      const q = onEgg(a, u, 0.985);
      for (let i = 0; i < 5; i++) {
        const b = i * 1.26 + a,
          s = turned([Math.cos(b) * w * 1.05, Math.sin(b) * h * 1.05, 0], 0, t),
          f = turned([Math.cos(b + 0.5) * w * 0.2, Math.sin(b + 0.5) * h * 0.2, 0.004], 0, t);
        c.rope([plus(q, s), plus(q, s.map((v, j) => v * 0.55 + f[j] * 0.45)), plus(q, f), q], [0.017, 0.0115, 0.0105, 0.012], CRUST, { k: 0.012 });
      }
      glow.push([...onEgg(a, u, 0.93), 0.0075]);
    }
    // the floor's ridges, and the swell his legs lie between
    c.rope([[0.24, -0.62, -0.85], [0.25, -0.56, -0.5], [0.27, -0.56, -0.12], [0.3, -0.5, 0.3]].map(m), [0.05, 0.06, 0.075, 0.09], CORAL, { k: 0.07 });
    c.rope([[0.235, -0.52, -0.32], [0.245, -0.5, -0.12], [0.27, -0.45, 0.14]].map(m), [0.025, 0.05, 0.06], HIDE, { k: 0.02 });
    for (const [x, r] of [[0.07, 0.016], [0.15, 0.022]]) c.rope([[x * 1.5, -0.42, -0.86], [x * 1.25, -0.6, -0.72], [x + 0.02, -0.655, -0.45], [x * 1.1 + 0.01 * lumps(x * 50, n, 1), -0.665, -0.1], [x * 1.4, -0.63, 0.2]].map(m), [r * 1.6, r, r * 1.1, r, r * 1.4], CRUST, { k: 0.035 });
  });
  // behind him it is ribs, with muscle between them
  k.both(e => {
    for (const [a, b, r] of [[109, 0, 0.024], [122, 3, 0.028], [136, -2, 0.026], [150, 2, 0.03]]) {
      const P = [58, 40, 20, 2, -16, -32].map((u, i) => onEgg(e * (a + b * lumps(i * 0.9, a, e) + (u > 30 ? (u - 30) * 0.25 : 0)), u, 0.965));
      c.rope(P, P.map((_, i) => r * (0.8 + 0.3 * lumps(i * 1.1, a, 3) + 0.1 * i)), CRUST, { k: 0.018 });
      const Q = [46, 26, 6, -12, -28].map((u, i) => onEgg(e * (a + 6.5 + 1.5 * lumps(i, a, 5)), u, 1.03));
      c.rope(Q, [0.028, 0.045, 0.058, 0.05, 0.03], HIDE, { k: 0.012 });
    }
  });
  // where he sits: lobes of hide that close on him
  c.egg([0, -0.63, 0.2], [0.27, 0.13, 0.32], HIDE, { k: 0.05 });
  c.rope([[-0.2, -0.5, 0.42], [-0.17, -0.2, 0.5], [-0.12, 0.08, 0.52]], [0.1, 0.1, 0.06], HIDE, { k: 0.04 });
  c.rope([[0.2, -0.5, 0.42], [0.17, -0.2, 0.5], [0.12, 0.08, 0.52]], [0.1, 0.1, 0.06], HIDE, { k: 0.04 });

  // ---- the shelf with the three screens: each lies in a mouth of the one body
  const BAYS = [[-0.163, -0.1625, -0.538, 0.13, 0], [0, -0.1625, -0.547, 0, 1], [0.163, -0.1625, -0.538, -0.13, 2]];
  for (const [x, y, z, ry, bay] of BAYS) c.block(plus([x, y, z], turned([0, 0.002, -0.0365], -0.11, ry)), [bay === 1 ? 0.092 : 0.091, 0.074, 0.032], 0.02, MOUTH, { k: 0.018, rx: -0.11, ry });
  c.rope([[-0.5, -0.17, -0.58], [-0.4, -0.115, -0.56], [-0.26, -0.098, -0.523], [-0.1, -0.0945, -0.514], [0.06, -0.095, -0.514], [0.25, -0.098, -0.522], [0.4, -0.12, -0.556], [0.5, -0.18, -0.58]], [0.05, 0.029, 0.0165, 0.0165, 0.0165, 0.017, 0.03, 0.05], CORAL, { k: 0.02 });
  c.rope([[-0.44, -0.19, -0.66], [-0.2, -0.13, -0.62], [0, -0.125, -0.62], [0.2, -0.13, -0.62], [0.44, -0.19, -0.66]], [0.07, 0.045, 0.043, 0.045, 0.07], CORAL, { k: 0.05 });
  c.rope([[-0.42, -0.3, -0.6], [-0.27, -0.262, -0.556], [-0.09, -0.25, -0.553], [0.09, -0.25, -0.553], [0.27, -0.262, -0.556], [0.42, -0.3, -0.6]], [0.045, 0.02, 0.0155, 0.0155, 0.02, 0.045], CRUST, { k: 0.024 });
  for (const x of [-0.262, 0.262]) c.rope([[x * 1.02, -0.1, -0.54], [x * 1.0, -0.165, -0.53], [x * 1.04, -0.26, -0.56]], [0.017, 0.012, 0.018], CORAL, { k: 0.02 });
  c.rope([[-0.15, -0.088, -0.505], [-0.08, -0.0845, -0.5], [0, -0.084, -0.499], [0.08, -0.0845, -0.5], [0.15, -0.088, -0.505]], [0.01, 0.0145, 0.0145, 0.0145, 0.01], HIDE, { k: 0.01 });
  // under it: skin with the ship's light in it, held in a net of coral; and its roots
  c.egg([0, -0.36, -0.67], [0.34, 0.11, 0.075], SKIN, { k: 0.02 });
  c.rope([[-0.4, -0.47, -0.74], [-0.2, -0.48, -0.62], [0, -0.485, -0.6], [0.2, -0.48, -0.62], [0.4, -0.47, -0.74]], [0.06, 0.036, 0.03, 0.036, 0.06], CORAL, { k: 0.04 });
  const NET = [-0.3, -0.205, -0.115, -0.03, 0.055, 0.14, 0.225, 0.31],
    face = (x, y) => -0.67 + 0.079 * Math.sqrt(Math.max(0.05, 1 - (x / 0.34) ** 2 - ((y + 0.36) / 0.11) ** 2));
  NET.forEach((x, i) => {
    const w = 0.02 * lumps(i * 3.1, 5, 1),
      z = (a, b) => Math.max(-0.67, face(a, b)) + 0.003;
    c.rope([[x * 0.97, -0.262, -0.56], [x + w, -0.32, z(x + w, -0.32)], [x + w * 0.4, -0.385, z(x, -0.385)], [x * 1.04 - w, -0.47, -0.6], [x * 1.1 + w, -0.6, -0.56 + 0.02 * lumps(i, 2, 2)], [x * 1.15 - w * 2, -0.68, -0.4]], [0.021, 0.0105, 0.01, 0.022, 0.02, 0.008], i % 3 === 1 ? CORAL : CRUST, { k: 0.02 });
    if (i < NET.length - 1) {
      const y = [-0.345, -0.318, -0.362, -0.33, -0.352, -0.32, -0.34][i],
        x1 = NET[i + 1];
      c.rope([[x + w * 0.7, y, z(x, y)], [(x + x1) / 2, y + 0.01 * lumps(i, 9, 3), z((x + x1) / 2, y) + 0.001], [x1, y + 0.012, z(x1, y)]], [0.0105, 0.0065, 0.0105], CRUST, { k: 0.016 });
      if (i % 2 === 0) glow.push([(x + x1) / 2, -0.37, -0.56, 0.007]);
    }
  });

  // ---- the eye it lends him to aim with, in its own socket on a neck out of the shelf
  const EYE = [-0.292, -0.026, -0.5],
    [erx, ery] = [-0.06, 0.48],
    fromEye = p => plus(EYE, turned(p, erx, ery));
  c.rope([[-0.46, -0.24, -0.62], [-0.42, -0.14, -0.62], [-0.36, -0.065, -0.585], fromEye([0, 0, -0.045])], [0.07, 0.044, 0.036, 0.04], HIDE, { k: 0.03 });
  c.egg(fromEye([0, 0, -0.022]), [0.067, 0.066, 0.046], FLESH, { k: 0.016, rx: erx, ry: ery });
  // ---- by the shelf on each side, what tells him how the ship is: a lobe, open towards him
  const POD = [-0.12, 0.66],
    pod = (e, p) => plus([e * 0.392, -0.152, -0.462], turned(p, POD[0], -e * POD[1]));
  k.both(e => {
    c.rope([[e * 0.5, -0.36, -0.5], [e * 0.47, -0.27, -0.52], pod(e, [0.01 * e, -0.02, -0.05])], [0.09, 0.07, 0.06], CORAL, { k: 0.04 });
    c.egg(pod(e, [0, -0.004, -0.032]), [0.1, 0.105, 0.05], CORAL, { k: 0.025, rx: POD[0], ry: -e * POD[1] });
    c.egg(pod(e, [0, 0.0, 0.072]), [0.092, 0.095, 0.076], MOUTH, { k: 0.008, cut: true, rx: POD[0], ry: -e * POD[1] });
    const n = 13,
      rr = loop(n, i => { const a = (i / n) * TURN; return pod(e, [Math.cos(a) * 0.092 * (1 + 0.07 * lumps(i, e, 3)), Math.sin(a) * 0.097 * (1 + 0.07 * lumps(i, e, 8)), 0.004]); });
    c.rope(rr, rr.map((_, i) => 0.0135 + 0.005 * lumps((i % n) * 1.7, e, 1)), CRUST, { k: 0.016 });
  });

  // (what the left one shows lies in four slits in its floor)
  for (let i = 0; i < 4; i++) {
    const t = 0.06 - i * 0.05,
      at = d => pod(-1, [0.002 + i * 0.0155 - Math.sin(t) * d, 0.001 - i * 0.002 + d, 0.003]);
    c.rope([at(-0.005), at(0.018), at(0.041)], [0.0068, 0.0085, 0.0068], MOUTH, { k: 0.004, cut: true, steps: 2 });
  }

  // sinews: from the eye and the lobes down over the ledges, half sunk in them
  for (const [p, r] of [[[[-0.335, -0.07, -0.548], [-0.365, -0.13, -0.545], [-0.385, -0.21, -0.55], [-0.43, -0.3, -0.52]], 0.009], [[[-0.3, -0.085, -0.535], [-0.312, -0.14, -0.548], [-0.33, -0.22, -0.555], [-0.37, -0.31, -0.55]], 0.0075]]) c.rope(p, [r * 1.7, r, r, r * 1.8], CORD, { k: 0.01 });
  k.both(e => {
    for (const [p, r] of [
      [[[0.4, -0.24, -0.49], [0.385, -0.33, -0.5], [0.35, -0.43, -0.53], [0.32, -0.56, -0.58], [0.3, -0.63, -0.6]], 0.011],
      [[[0.43, -0.25, -0.47], [0.425, -0.32, -0.46], [0.41, -0.4, -0.47], [0.37, -0.52, -0.53], [0.33, -0.6, -0.5]], 0.0105],
      [[[0.45, -0.22, -0.42], [0.5, -0.235, -0.36], [0.535, -0.235, -0.24], [0.55, -0.24, -0.1], [0.555, -0.24, 0.06], [0.52, -0.25, 0.25]], 0.013],
      [[[0.47, -0.2, -0.43], [0.535, -0.205, -0.35], [0.575, -0.205, -0.23], [0.6, -0.21, -0.1], [0.6, -0.2, 0.05], [0.58, -0.17, 0.2]], 0.0115]
    ]) c.rope(p.map(q => [q[0] * e, q[1], q[2]]), p.map((_, i) => r * (i === 0 || i === p.length - 1 ? 1.8 : 1 + 0.15 * lumps(i, r * 900, e))), CORD, { k: 0.012 });
  });

  // ---- polyps, where the ledges meet the shelf: some open
  for (const [x, y, z, r] of [[0.545, -0.225, -0.5, 0.026], [0.59, -0.215, -0.43, 0.019], [0.56, -0.255, -0.42, 0.015], [-0.555, -0.215, -0.48, 0.022], [-0.6, -0.2, -0.41, 0.028], [0.56, -0.2, 0.19, 0.03], [0.58, -0.185, 0.12, 0.019], [-0.575, -0.2, 0.2, 0.024]]) {
    const l = Math.hypot(x, y, z),
      to = [-x / l, 0.35 - y / l, -z / l].map(v => v * r);
    c.rope([[x, y - r, z], [x + to[0], y + to[1], z + to[2]]], [r * 1.2, r], CRUST, { k: 0.014, steps: 2 });
    c.egg([x + to[0] * 1.7, y + to[1] * 1.7, z + to[2] * 1.7], [r * 0.62, r * 0.62, r * 0.62], MOUTH, { k: 0.005, cut: true });
  }
  // the villip on his left: shut, folded like a brain, in a cup it has grown for itself
  const VIL = [-0.51, -0.19, -0.05];
  c.egg([-0.52, -0.232, -0.05], [0.074, 0.05, 0.078], CRUST, { k: 0.022 });
  c.egg([-0.508, -0.182, -0.05], [0.05, 0.034, 0.055], MOUTH, { k: 0.008, cut: true });
  c.egg([VIL[0] - 0.004, VIL[1] - 0.012, VIL[2] - 0.017], [0.036, 0.03, 0.026], VILLIP, { k: 0.004, ry: 0.4 });
  c.egg([VIL[0] + 0.004, VIL[1] - 0.012, VIL[2] + 0.017], [0.034, 0.028, 0.025], VILLIP, { k: 0.004, ry: 0.4 });
  // ---- over and behind his head: the hood that joins him to the ship, laid back
  c.egg([0, 0.44, 0.27], [0.16, 0.085, 0.15], HIDE, { k: 0.04, rx: 0.5 });
  c.egg([0, 0.375, 0.21], [0.115, 0.07, 0.11], MOUTH, { k: 0.012, cut: true, rx: 0.5 });
  for (const x of [-0.11, 0, 0.11]) c.rope([[x * 0.8, 0.36, 0.13], [x, 0.46, 0.17], [x * 1.1, 0.5, 0.26], [x * 1.2, 0.46, 0.38]], [0.008, 0.013, 0.014, 0.02], CRUST, { k: 0.012 });

  // ---- last, what must stay clear: the eye's own disc, and all that lies between him and each screen
  c.form((() => {
    const q = turned([0, 0, 1], erx, ery);
    return (x, y, z) => {
      const p = [x - EYE[0], y - EYE[1], z - EYE[2]],
        h = p[0] * q[0] + p[1] * q[1] + p[2] * q[2],
        s = Math.sqrt(Math.max(0, p[0] * p[0] + p[1] * p[1] + p[2] * p[2] - h * h));
      return Math.max(s - 0.0525 - Math.max(0, h) * 0.25, -0.002 - h, h - 0.14) * 0.96;
    };
  })(), MOUTH, { k: 0.004, cut: true, at: fromEye([0, 0, 0.05]), r: 0.09 });
  for (const [x, y, z, ry, bay] of BAYS) {
    const X = turned([1, 0, 0], -0.11, ry),
      Y = turned([0, 1, 0], -0.11, ry),
      Z = turned([0, 0, 1], -0.11, ry),
      dot = (a, u, v, w) => a[0] * u + a[1] * v + a[2] * w,
      d0 = dot(Z, x, y, z),
      [cx, cy] = [dot(X, x, y, z), dot(Y, x, y, z)],
      w = (bay === 1 ? 0.1545 : 0.1438) / 2 + 0.006,
      h = 0.1178 / 2 + 0.006;
    c.form((u, v, q) => {
      const t = dot(Z, u, v, q) / d0; // (1 on the screen, 0 at his eye)
      if (t < 0.05) return 1;
      return Math.max(Math.abs(dot(X, u, v, q) / t - cx) - w, Math.abs(dot(Y, u, v, q) / t - cy) - h, (t - 1) * -d0 - 0.01) * Math.min(1, t);
    }, MOUTH, { k: 0.003, cut: true, at: [x * 0.8, y * 0.8, z * 0.8], r: 0.19 });
  }

  skin(k, c, around({ out: 0.016, across: [-180, [-150, 9], [-108, 3.6], [-50, 1.6], [50, 0.86], [108, 1.6], [150, 3.6], [180, 9]] }));

  // ================ what is finer than the net: lips, cords, strings
  // the lips of the screens' mouths: they lie over the corners, never over what is written
  // (`n` places round a sheet `w` by `h`, `off` its edge, the corners round: `i` goes on past `n`)
  const about = (w, h, off, n, i, z = 0.0005) => {
    const e = i % (n / 4),
      q = Math.floor(i / (n / 4)) % 4,
      m = n / 4 - 5,
      C = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([a, b]) => [a * (w / 2 - 0.002), b * (h / 2 - 0.002)]),
      t = (q + Math.min(1, e / 3)) * 0.25 * TURN,
      u = Math.max(0, (e - 3) / (m + 2));
    return [lerp(C[q][0], C[(q + 1) % 4][0], u) + Math.cos(t) * (off + 0.002), lerp(C[q][1], C[(q + 1) % 4][1], u) + Math.sin(t) * (off + 0.002), z];
  };
  for (const [x, y, z, ry, bay] of BAYS) k.at(x, y, z, -0.11, ry, 0, () => {
    const w = bay === 1 ? 0.1545 : 0.1438,
      h = 0.1178,
      n = 32;
    cord(k, loop(n, i => about(w, h, 0.0056, n, i)), loop(n, i => 0.0042 + 0.0009 * lumps(i * 1.3, bay, 4)), FLESH, { seg: 7, steps: 2, flat: 0.8, close: false, to: [0, 0, 9] });
    cord(k, loop(n, i => { const p = about(w, h, 0.0056, n, i, -0.0035); return [p[0] + Math.sign(p[0]) * 0.001, p[1] + Math.sign(p[1]) * 0.006, p[2]]; }), loop(n, i => 0.0058 + 0.0014 * lumps(i * 0.9, bay, 9)), HIDE, { seg: 7, steps: 2, flat: 0.75, close: false, to: [0, 0, 9] });
  });
  // the eye's lids
  k.at(...EYE, erx, ery, 0, () => {
    k.scopeScreen(0.098, true);
    const n = 36,
      a = i => (i / n) * TURN;
    cord(k, loop(n, i => [Math.cos(a(i)) * 0.0535, Math.sin(a(i)) * 0.0535, 0.003]), loop(n, i => 0.0056 + 0.0008 * lumps(i, 1, 1)), PALE, { seg: 9, steps: 4, close: false, to: [0, 0, 9] });
    for (const [r, z, w, m] of [[0.0625, 0.0, 0.0085, FLESH], [0.074, -0.01, 0.0105, HIDE]]) cord(k, loop(n, i => { const f = r * (1 + 0.035 * lumps(i * 0.8, r * 90, 2)); return [Math.cos(a(i)) * f, Math.sin(a(i)) * f, z]; }), loop(n, i => w * (0.75 + 0.55 * Math.max(0, Math.sin(a(i))) + 0.3 * lumps(i * 0.9, r * 100, 6) + 0.05 * Math.sin(i * 2.1))), m, { seg: 12, steps: 4, close: false, to: [0, 0, 9] });
  });
  k.both(e => {
    const m = p => [p[0] * e, p[1], p[2]];
    // the hoses of the hood
    for (const [x, r] of [[0.05, 0.014], [0.12, 0.011]]) {
      const P = [[x, 0.47, 0.24], [x * 2, 0.52, 0.14], [x * 2.7, 0.49, 0.07], alongEgg([x * 3.3, 0.4, 0.34], 1.03)].map(m),
        n = 40,
        S = Array.from({ length: n + 1 }, (_, i) => i / n);
      cord(k, S.map(t => { const q = t * 3, i = Math.min(2, Math.floor(q)), f = q - i, g = j => P[Math.max(0, Math.min(3, j))]; return [0, 1, 2].map(u => { const [a, b, d, h] = [g(i - 1)[u], g(i)[u], g(i + 1)[u], g(i + 2)[u]]; return 0.5 * (2 * b + (d - a) * f + (2 * a - 5 * b + 4 * d - h) * f * f + (3 * b - a - 3 * d + h) * f * f * f); }); }), S.map((_, i) => r * (i % 2 ? 1.12 : 0.86)), PALE, { seg: 10, steps: 2 });
    }
  });
  // webs of skin where the veins part, the sky's light through them
  const web = (A, B, deep) => {
    const n = 12,
      on = (P, s) => { const t = s * (P.length - 1), i = Math.min(P.length - 2, Math.floor(t)); return [0, 1].map(q => lerp(P[i][q], P[i + 1][q], t - i)); },
      at = (i, j) => {
        const t = j / n,
          s = (i / n) * (1 - deep * Math.sin(Math.PI * t)),
          [a, b] = [on(A, s), on(B, s)],
          p = [0, 1].map(q => lerp(a[q], b[q], t));
        return onEgg(p[0], p[1], 0.972 - 0.012 * Math.sin(Math.PI * t) + 0.004 * lumps(p[0] * 0.3, p[1] * 0.3, 1));
      },
      sub = (a, b) => a.map((v, i) => v - b[i]),
      [r, g, b] = WEB;
    k.one(() => {
      const V = [];
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n; j++) {
          const p = at(i, j),
            u = sub(at(i + 0.5, j), at(i - 0.5 + (i ? 0 : 0.5), j)),
            w = sub(at(Math.max(i, 1), j + 0.5), at(Math.max(i, 1), j - 0.5)),
            m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]],
            s = m[0] * p[0] + m[1] * p[1] + m[2] * p[2] > 0 ? -1 : 1;
          V.push(k.v(...p, ...m.map(v => v * s), 1, WEB[6] * (0.42 + 0.58 * Math.sin((Math.PI * j) / n) * Math.min(1, 0.3 + i / n)), { c: [r, g, b], of: GROWN, metal: 0, rough: WEB[5] }, 1, 0, 0));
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
    // (its free edge is drawn up into a string)
    cord(k, Array.from({ length: 9 }, (_, j) => at(n, (j / 8) * n)), Array.from({ length: 9 }, (_, j) => 0.0028 + 0.004 * Math.abs(j / 4 - 1) ** 3), CORD, { seg: 7, steps: 2, close: false });
  };
  web([[-46, -11], [-41.5, 1], [-38, 8]], [[-46, -11], [-38, -10.5], [-29, -11]], 0.45);
  web([[44, -11], [40, 3], [37.5, 10]], [[44, -11], [36, -10.5], [27, -11]], 0.45);
  web([[44, -11], [40.5, 2], [38, 9]], [[44, -11], [54, -9], [63, -8]], 0.42);
  web([[-46, -11], [-41.5, 1], [-38, 9]], [[-46, -11], [-55, -9], [-64, -8]], 0.42);
  web([L, [-23.5, 35], [-28, 28]], [L, [-13, 45], [-4, 47.3]], 0.4);
  web([R, [25.5, 34], [30, 27.5]], [R, [14, 44.5], [4, 47.3]], 0.4);
  web([L, [-24, 34], [-28, 29.5]], [L, [-20, 50], [-19, 60]], 0.35);
  web([R, [25.5, 34], [30, 29.5]], [R, [25, 49], [31, 61]], 0.35);
  web([[-69, 27], [-59, 31], [-48, 33]], [[-69, 27], [-71.5, 18], [-72, 10]], 0.45);
  web([[63, 33], [73, 29.5], [82, 25]], [[63, 33], [67, 42], [72, 48.5]], 0.45);
  web([[82, 25], [91, 23], [98, 21]], [[82, 25], [80.5, 16], [80, 9]], 0.45);

  // ================ what tells him something
  for (const [x, y, z, ry, bay] of BAYS) k.at(x, y, z, -0.11, ry, 0, () => k.screen(bay));
  // (each warning shines through the brow over the screens, in a lid of its own)
  const SAY = [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']];
  k.said = SAY.map(q => q[2]);
  SAY.forEach(([label, color, name], i) => k.at((i - 1.5) * 0.0555, -0.08, -0.4845, -0.1, 0, 0, () => {
    k.sign(label, 0.046, 0.0115, LIT[color], name, { size: 0.68 });
    cord(k, loop(24, j => about(0.046, 0.0115, 0.0026, 24, j, -0.0012)), loop(24, j => 0.0033 + 0.0008 * lumps(j, i, 4)), i % 2 ? HIDE : FLESH, { seg: 7, steps: 2, flat: 0.9, close: false, to: [0, 0, 9] });
  }));
  const lid = (w, h, m = FLESH) => {
    const n = 14;
    cord(k, loop(n, i => { const a = (i / n) * TURN; return [Math.cos(a) * (w / 2 + 0.0022), Math.sin(a) * (h / 2 + 0.0022), 0.0005]; }), loop(n, i => 0.0036 + 0.0016 * Math.max(0, Math.sin((i / n) * TURN)) + 0.0008 * lumps(i, w * 700, 3)), m, { seg: 6, steps: 2, close: false, to: [0, 0, 9] });
  };
  // (each lies where the lobe's own skin is, and faces as that does)
  const inPod = (e, x, y, fn) => {
    const p = pod(e, [x, y, 0.05]),
      q = c.hit(p, turned([0, 0, -1], POD[0], -e * POD[1]), 0.2);
    if (!q) return;
    const [at, n] = q;
    k.at(...at, 0, Math.atan2(n[0], n[2]), 0, () => k.at(0, 0, -0.0012, -Math.asin(n[1]), 0, 0, fn));
  };
  const gills = (x, y, w, name, hex, turn) => {
    for (let i = 0; i < 8; i++) inPod(-1, x + Math.sin(turn) * i * -0.0052, y + i * 0.0052, () => k.at(0, 0, 0.0026, () => drop(k, w, 0.0044, hex, name, { edge: (i + 0.5) / 8, level: 2, seg: 12 })));
  };
  [['shield', LIT.cool], ['hullLeft', LIT.good], ['thrust', LIT.on], ['heatNow', LIT.bad]].forEach(([n, h], i) => gills(0.002 + i * 0.0155, 0.001 - i * 0.002, 0.0125, n, h, 0.06 - i * 0.05));
  [['shield', LIT.cool, 0.013], ['shieldLow', LIT.bad, 0.015], ['ion', LIT.cool, 0.012]].forEach(([n, h, w], i) => inPod(-1, -0.045 + i * 0.006, 0.041 - i * 0.019 + 0 * Math.sin(i * 2), () => (drop(k, w, w * 0.9, h, n), lid(w, w * 0.9))));
  [[-0.046, 0.043, 0.021], [-0.014, 0.053, 0.0185], [0.02, 0.047, 0.022], [-0.05, 0.008, 0.0195], [-0.016, 0.017, 0.022], [0.017, 0.011, 0.0185]].forEach(([x, y, w], i) => inPod(1, x, y, () => (drop(k, w, w * 0.86, LIT.on, 'arm' + (i + 1), { level: 1.5 }), lid(w, w * 0.86, i % 2 ? FLESH : HIDE))));
  [['hull', LIT.bad, -0.045, -0.028, 0.0135], ['fire', LIT.bad, -0.018, -0.022, 0.016], ['power', LIT.good, 0.01, -0.026, 0.0135]].forEach(([n, h, x, y, w]) => inPod(1, x, y, () => (drop(k, w, w * 0.9, h, n), lid(w, w * 0.9))));

  // ================ what moves
  // the hand goes into this: a stalk of sinews, and fingers of its own that close over his
  k.mover('stick', [0, -0.68, -0.3], () => {
    const g = new Clay({ grain, most: 0.008 });
    g.rope([[0, -0.72, -0.27], [0.006, -0.6, -0.315], [-0.003, -0.5, -0.33], [0, -0.43, -0.322]], [0.06, 0.026, 0.024, 0.036], HIDE, { k: 0.02 });
    g.egg([0, -0.41, -0.322], [0.037, 0.03, 0.037], FLESH, { k: 0.014 });
    for (let i = 0; i < 5; i++) {
      const a = 0.5 + i * 0.95,
        [x, z] = [Math.sin(a), -Math.cos(a)];
      g.rope([[x * 0.03, -0.43, -0.322 + z * 0.03], [x * 0.055, -0.388, -0.322 + z * 0.055], [x * 0.05, -0.345, -0.322 + z * 0.05], [x * 0.022, -0.31, -0.324 + z * 0.022]], [0.016, 0.0125, 0.0105, 0.0045], i % 2 ? FLESH : HIDE, { k: 0.009 });
      g.rope([[x * 0.03, -0.33, -0.322 + z * 0.03], [x * 0.016, -0.302, -0.325 + z * 0.016]], [0.0055, 0.0016], BONE, { k: 0.004, steps: 2 });
    }
    skin(k, g, square([-0.075, -0.75, -0.4], [0.075, -0.29, -0.2], 0.0076));
    for (let i = 0; i < 5; i++) {
      const a = i * 1.26 + 0.3;
      cord(k, [0, 0.33, 0.66, 1].map(t => [Math.cos(a + t * 1.6) * lerp(0.05, 0.026, Math.min(1, t * 2)), lerp(-0.69, -0.43, t), -0.275 - 0.05 * Math.min(1, t * 1.7) + Math.sin(a + t * 1.6) * lerp(0.05, 0.026, Math.min(1, t * 2))]), [0.011, 0.0065, 0.006, 0.008], CORD, { sinew: true, seg: 9 });
    }
  });
  // and this one is pressed, to make it run
  k.mover('throttle', [-0.47, -0.3, -0.3], () => {
    const g = new Clay({ grain, most: 0.008 });
    g.rope([[-0.47, -0.28, -0.3], [-0.467, -0.24, -0.305]], [0.036, 0.031], HIDE, { k: 0.02, steps: 2 });
    for (let i = 0; i < 6; i++) { const a = i * 1.047; g.rope([[-0.467 + Math.cos(a) * 0.026, -0.25, -0.306 + Math.sin(a) * 0.026], [-0.466 + Math.cos(a) * 0.029, -0.225, -0.306 + Math.sin(a) * 0.029], [-0.466 + Math.cos(a) * 0.02, -0.207, -0.306 + Math.sin(a) * 0.02]], [0.011, 0.0085, 0.003], FLESH, { k: 0.006 }); }
    skin(k, g, square([-0.52, -0.33, -0.36], [-0.41, -0.19, -0.25], 0.005));
    k.at(-0.466, -0.222, -0.306, -Math.PI / 2, 0, 0, () => drop(k, 0.04, 0.036, 0xd8642c, 'boost', { level: 0.55, high: 0.5, seg: 24 }));
  });
  glow.push([-0.466, -0.19, -0.306, 0.0022]);

  // ================ the canopy's skin, and the ship ahead of him
  const rows = 9,
    cols = 40,
    at = (i, j) => { const a = -106 + (212 * i) / cols, l = foot(Math.max(-100, Math.min(100, a))) - 3, u = l + (88.5 - l) * (j / rows) ** 0.85; return onEgg(a, u, 1.02); };
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) k.pane(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
  k.outer(() => {
    const h = new Clay({ grain: (x, y, z, m) => 2.2 * grain(x / 2.2, y / 2.2, z / 2.2, m), most: 0.05 }),
      HULL = matter(0x7d5f96, { rough: 0.6 }),
      SCALE = matter(0xa792b4, { bone: 0.8, rough: 0.5 }),
      TIP = matter(0xb4532a, { flesh: 0.9, rough: 0.4 });
    h.rope([[0, -1.35, 0.4], [0, -1.22, -1.0], [0, -1.12, -2.0], [0, -1.16, -3.0], [0, -1.28, -3.7]], [0.95, 0.82, 0.55, 0.34, 0.2], HULL, { k: 0.1 });
    h.rope([[0, -0.66, -1.3], [0, -0.64, -2.0], [0, -0.83, -2.7]], [0.2, 0.13, 0.05], SCALE, { k: 0.06 });
    k.both(e => {
      h.rope([[0.62, -0.62, -0.9], [0.5, -0.72, -1.7], [0.36, -0.88, -2.5], [0.24, -1.0, -3.2]].map(p => [p[0] * e, p[1], p[2]]), [0.12, 0.085, 0.07, 0.05], SCALE, { k: 0.06 });
      h.rope([[0.05, -0.8, -2.5], [0.13, -0.92, -3.1], [0.1, -1.06, -3.7], [0.05, -1.16, -4.2]].map(p => [p[0] * e, p[1], p[2]]), [0.03, 0.045, 0.04, 0.05], TIP, { k: 0.04 });
      h.rope([[0.3, -1.1, -2.9], [0.32, -1.18, -3.5], [0.31, -1.24, -3.9]].map(p => [p[0] * e, p[1], p[2]]), [0.09, 0.075, 0.08], TIP, { k: 0.05 });
    });
    h.rope([[0, -0.9, -2.6], [0, -1.02, -3.4], [0, -1.16, -4.1], [0, -1.24, -4.8]], [0.05, 0.13, 0.12, 0.13], TIP, { k: 0.06 });
    skin(k, h, around({ across: [-75, [75, 1.25]], up: [-50, [0, 1.2]], from: 1.12, to: 6.5, out: 0.028, wrap: false }));
  });
  k.light = () => {
    lightGrown(k, glow);
    unseen(k.inside);
  };
}
