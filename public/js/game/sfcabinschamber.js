// The Yorik-Grutta's cabin (Yuuzhan Vong), grown in one lump like the coralskipper's (sfcabinsvong.js), but the inside of a
// heavier beast: a wide low hollow of slate-dark coral, two long veins from front to back over it with ribs across, plates of
// shell that lap one over the next along the ledges and under the screens, light in the seams between them. At his right
// hand beats the dovin basal that draws the ship along, cold blue under its hide; at his left stands a bed of tube polyps.

import { smooth } from './sfcabinparts.js';
import { Clay, around, cord, drop, loop, lumps, matter, skin, square, sweep, unseen } from './sfcabinsclay.js';
import { BAYS, D, EYE, LOOK, POD, TILT, TURN, arch as archOf, clearings, fromEye, hollow, lerp, lid, mouths, onPod, opened, panes, plus, pod, screens, turned, vase, veins, warnings, web } from './sfcabinsgrown.js';
import { grain } from './sfcabinsvong.js';
import { lightGrown } from './sfcockpitgrown.js';

const H = hollow([0, -0.05, -0.2], [0.78, 0.66, 0.92]),
  BACK = [0, -0.15],
  foot = a => { a = Math.abs(a); return -10.8 - 1.4 * Math.sin(Math.min(1, a / 50) * Math.PI) + (a > 50 ? ((a - 50) / 50) ** 1.5 * 9 : 0); };

const CORAL = matter(0x34313f, { rough: 0.58 }),
  CRUST = matter(0x2e2b33, { rough: 0.56, bone: 0.12 }),
  SHELL = matter(0x4c4753, { rough: 0.4, bone: 0.62 }),
  BONE = matter(0x988f7e, { bone: 1, rough: 0.42 }),
  FLESH = matter(0x4c2435, { flesh: 1, rough: 0.32 }),
  HIDE = matter(0x2d2432, { flesh: 1, rough: 0.4 }),
  MOUTH = matter(0x26131c, { flesh: 1, rough: 0.25 }),
  SKIN = matter(0xb0473c, { flesh: 0.95, rough: 0.3, clear: 1 }),
  BASAL = matter(0x23406e, { flesh: 1, rough: 0.2, clear: 0.75 }),
  DEEP = matter(0x3f8cd0, { flesh: 0.95, rough: 0.3, clear: 1 }),
  WEB = matter(0x42293a, { flesh: 1, rough: 0.24, clear: 0.8 }),
  CORD = matter(0x4e2230, { flesh: 1, rough: 0.34 }),
  PALE = matter(0x7a6a70, { flesh: 1, rough: 0.34 });
const LIT = { on: 0xff8a6a, good: 0x7ddcc8, cool: 0x7fb8ff, bad: 0xff3a30 };

export function vongChamber(k) {
  const c = new Clay({ grain, most: 0.022 }),
    glow = [];
  opened(c, H, foot, BACK, CORAL);
  // ---- its rim: one thick roll of muscle and coral, ringed as a worm is
  const sill = [];
  for (let a = -96; a <= 96; a += 8) sill.push(H.on(a, foot(a) - 1.5, 0.985));
  const over = Array.from({ length: 15 }, (_, i) => H.along(archOf((i / 14) * Math.PI, BACK), 0.985)),
    rim = [...sill, ...over.slice(1, -1)],
    thick = smooth([...rim, rim[0]], 4);
  c.rope(thick, thick.map((_, i) => 0.044 + 0.0045 * Math.sin(i * 2.05) + 0.006 * lumps(i * 0.3, 1.5, 2)), CRUST, { k: 0.035, steps: 1 });
  // ---- the two long veins, the ribs across, and the branches from their knees
  const { vein, wound } = veins(c, H, CRUST, CORAL),
    m2 = (e, P) => P.map(([a, u]) => [a * e, u]),
    LONG = [[24, -11], [24.5, 5], [27, 21], [31, 36], [39, 51], [58, 64], [100, 70]];
  k.both(e => {
    wound(m2(e, LONG), 0.043, 0.017, 0.034, e * 1.8);
    vein(m2(e, [[28, 26], [42, 19], [55, 8], [66, -8]]), 0.024, 0.016, 0.04);
    wound(m2(e, [[31, 36], [50, 38], [72, 32], [96, 27], [116, 20]]), 0.026, 0.018, 0.034, e * 1.1);
    vein(m2(e, [[65, 34], [72, 18], [82, 5], [92, -6]]), 0.024, 0.0185, 0.04);
  });
  // (the fork over the sill is webbed, and the cleft behind it filled: the net is too coarse there for so narrow a gap)
  k.both(e => {
    c.egg([e * 0.737, 0.018, -0.024], [0.032, 0.05, 0.05], CORAL, { k: 0.03 });
    c.egg([e * 0.738, 0.03, 0.106], [0.042, 0.12, 0.045], CRUST, { k: 0.03 });
  });
  vein([[-31, 35], [-16, 38.5], [0, 39.5], [16, 38.5], [31, 35]], 0.028, 0.0155, 0.028);
  vein([[-55, 62], [-30, 68], [0, 70], [30, 68], [55, 62]], 0.03, 0.021, 0.03);

  // plates of shell, each over the edge of the next: `P` where they lie, `s` half their size, `t` how they are turned
  const lap = (P, s, t, m = SHELL) => P.forEach((p, i) => {
    const f = 1 + 0.08 * lumps(i * 1.7, p[0] * 9, 2);
    c.egg(p, s.map(v => v * f), m, { k: 0.0045, rx: t[0], ry: t[1], rz: t[2] });
  });
  // ---- the ledges, with a row of such plates on them and hide along their inner edge
  k.both(e => {
    const m = p => [p[0] * e, p[1], p[2]],
      n = e > 0 ? 0 : 7;
    c.rope([[0.42, -0.35, -0.72], [0.55, -0.35, -0.44], [0.64, -0.35, -0.12], [0.62, -0.36, 0.24], [0.5, -0.35, 0.5]].map(m), [0.08, 0.1, 0.115, 0.11, 0.09], CORAL, { k: 0.07 });
    c.rope([[0.45, -0.3, -0.42], [0.515, -0.292, -0.2], [0.535, -0.29, 0.04], [0.5, -0.3, 0.3]].map(m), [0.032, 0.05, 0.058, 0.045], HIDE, { k: 0.018 });
    lap([0.34, 0.24, 0.14].map(z => [0.655 * e, -0.225 - 0.02 * z, z]), [0.075, 0.03, 0.085], [0.22, 0, e * 0.35]);
    lap([-0.24, -0.33, -0.42, -0.5].map((z, i) => [e * (0.655 - i * 0.022), -0.235 - 0.004 * i, z]), [0.07, 0.028, 0.075], [0.22, e * 0.25, e * 0.4]);
    // buttresses that come down out of the rim into them, swollen at both ends
    for (const [a, z, r] of [[46, -0.52, 0.03], [61, -0.4, 0.026], [77, -0.17, 0.034], [94, 0.08, 0.03]]) {
      const p = H.on(a * e, foot(a) - 2, 0.95);
      c.rope([p, [p[0] * 0.98, p[1] - 0.07, lerp(p[2], z, 0.5) + 0.01 * lumps(a, n, 1)], [e * (0.67 - 0.1 * Math.max(0, -z - 0.2)), -0.27, z]], [r * 1.7, r * 0.75, r * 1.6], a % 2 ? CRUST : CORAL, { k: 0.045 });
    }
    glow.push([0.56 * e, -0.2, -0.4, 0.002], [0.62 * e, -0.19, 0.12, 0.002]);
    // the floor: two swells his legs lie between, and grooves with light deep in them
    c.rope([[0.26, -0.64, -0.92], [0.28, -0.58, -0.55], [0.31, -0.58, -0.12], [0.34, -0.52, 0.3]].map(m), [0.06, 0.07, 0.085, 0.1], CORAL, { k: 0.07 });
    lap([[0.265, -0.525, -0.14], [0.255, -0.532, -0.23], [0.248, -0.54, -0.32], [0.243, -0.55, -0.41], [0.24, -0.56, -0.5]].map(m), [0.06, 0.026, 0.07], [0.2, 0, e * 0.35]);
    for (const [x, r] of [[0.065, 0.022], [0.15, 0.026]]) c.rope([[x * 1.4, -0.44, -0.9], [x * 1.2, -0.61, -0.76], [x, -0.685, -0.47], [x * 1.1 + 0.01 * lumps(x * 50, n, 1), -0.695, -0.1], [x * 1.4, -0.65, 0.2]].map(m), [r * 1.5, r, r * 1.15, r, r * 1.4], CRUST, { k: 0.03 });
  });
  // ---- over and behind him: a backbone, ribs from it, and muscle between them
  for (let i = 0; i < 9; i++) {
    const u = 88 - i * 8.5,
      p = H.on(180, u, 0.955),
      t = (90 - u) * D;
    c.egg(p, [0.042, 0.03, 0.031], BONE, { k: 0.008, rx: t });
    c.rope([p, plus(p, turned([0, -0.052, 0.012], t, 0))], [0.02, 0.0075], BONE, { k: 0.012, steps: 2 });
    for (const e of [-1, 1]) c.rope([p, plus(p, turned([e * 0.058, 0.004, 0.004], t, 0)), plus(p, turned([e * 0.098, 0.03, 0.01], t, 0))], [0.02, 0.0125, 0.008], BONE, { k: 0.012, steps: 3 });
  }
  k.both(e => {
    [[96, 74], [118, 74], [138, 70], [154, 62]].forEach(([a, top], q) => {
      const U = [top, top - 14, 42, 26, 8, -10, -28],
        P = U.map((u, i) => H.on(e * (a + 3 * lumps(i * 0.9, a, e) - Math.max(0, 40 - i * 14) * (q < 3 ? -0.55 : 0.1)), u, 0.965));
      c.rope(P, P.map((_, i) => 0.027 * (0.75 + 0.25 * lumps(i * 1.1, a, 3) + 0.08 * i)), CRUST, { k: 0.035 });
      const Q = [60, 44, 26, 8, -10, -26].map((u, i) => H.on(e * (a + 10 + 1.5 * lumps(i, a, 5)), u, 1.03));
      // (it runs up onto the ribs: the net is too coarse behind him for a cleft between, whose sides would show as squares)
      c.rope(Q, [0.03, 0.05, 0.068, 0.07, 0.055, 0.03], HIDE, { k: 0.055 });
    });
  });
  // where he sits: lobes of hide that close on him
  c.egg([0, -0.65, 0.2], [0.29, 0.13, 0.34], HIDE, { k: 0.05 });
  k.both(e => c.rope([[e * 0.24, -0.52, 0.42], [e * 0.23, -0.22, 0.52], [e * 0.17, 0.06, 0.56]], [0.12, 0.12, 0.08], HIDE, { k: 0.04 }));

  // ---- the shelf with the three screens: a brow of shell over them, a jaw under them
  for (const [x, y, z, ry, bay] of BAYS) c.block(plus([x, y, z], turned([0, 0.002, -0.0365], TILT, ry)), [bay === 1 ? 0.092 : 0.091, 0.074, 0.032], 0.02, MOUTH, { k: 0.018, rx: TILT, ry });
  c.rope([[-0.58, -0.2, -0.62], [-0.42, -0.125, -0.57], [-0.26, -0.0985, -0.523], [-0.1, -0.0945, -0.514], [0.06, -0.095, -0.514], [0.25, -0.098, -0.522], [0.42, -0.127, -0.57], [0.58, -0.2, -0.62]], [0.06, 0.034, 0.0165, 0.0165, 0.0165, 0.017, 0.034, 0.06], CRUST, { k: 0.02 });
  c.rope([[-0.5, -0.21, -0.72], [-0.2, -0.135, -0.63], [0, -0.128, -0.63], [0.2, -0.135, -0.63], [0.5, -0.21, -0.72]], [0.1, 0.048, 0.045, 0.048, 0.1], CORAL, { k: 0.05 });
  for (const x of [-0.262, 0.262]) c.rope([[x * 1.02, -0.1, -0.54], [x, -0.165, -0.53], [x * 1.04, -0.26, -0.56]], [0.017, 0.012, 0.018], CORAL, { k: 0.02 });
  c.rope([[-0.15, -0.088, -0.505], [-0.08, -0.0845, -0.5], [0, -0.084, -0.499], [0.08, -0.0845, -0.5], [0.15, -0.088, -0.505]], [0.01, 0.0145, 0.0145, 0.0145, 0.01], HIDE, { k: 0.01 });
  // under it: rows of plates that lap down to the floor, light in the seams between the rows
  c.block([0, -0.4, -0.72], [0.4, 0.2, 0.07], 0.05, CORAL, { k: 0.05 });
  const ROWS = [[-0.272, -0.575, 7, 0.095, 0.26], [-0.345, -0.602, 6, 0.112, 0.3], [-0.424, -0.622, 7, 0.1, 0.34], [-0.5, -0.632, 6, 0.112, 0.4], [-0.575, -0.62, 5, 0.12, 0.6]];
  [...ROWS].reverse().forEach(([y, z, n, w, t], q) => {
    if (q) c.rope([-1, -0.5, 0, 0.5, 1].map(v => [v * w * n * 0.42, y - 0.036 + 0.012 * v * v, z + 0.004 - 0.05 * v * v]), [0.006, 0.0115, 0.0125, 0.0115, 0.006], SKIN, { k: 0.004 });
    for (let i = 0; i < n; i++) {
      const v = i - (n - 1) / 2,
        f = 1 + 0.07 * lumps(i * 2.3, q, 4),
        x = v * w * 0.86;
      c.egg([x, y + 0.01 * v * v * (w / 0.1) ** 2 * 0.25, z - 0.36 * x * x], [w * 0.52 * f, 0.047, 0.03], i % 3 === 1 && q % 2 ? CRUST : SHELL, { k: 0.005, rx: -t, ry: -x * 0.7 });
      // (each with a ridge down its middle)
      c.rope([[x, y + 0.03, z + 0.022 - 0.36 * x * x], [x, y - 0.004, z + 0.031 - 0.36 * x * x], [x, y - 0.036, z + 0.02 - 0.36 * x * x]], [0.004, 0.0075, 0.003], SHELL, { k: 0.012, steps: 3 });
    }
    if (q) for (const x of [-0.2, 0, 0.2]) glow.push([x, y - 0.05, z + 0.075, 0.0036]);
  });

  // ---- the eye it lends him to aim with, on a thick neck, a ring of knuckles behind its lids
  const [erx, ery] = LOOK;
  c.rope([[-0.5, -0.26, -0.66], [-0.44, -0.15, -0.64], [-0.365, -0.068, -0.59], fromEye([0, 0, -0.045])], [0.08, 0.054, 0.042, 0.044], CORAL, { k: 0.03 });
  c.egg(fromEye([0, 0, -0.022]), [0.069, 0.068, 0.046], HIDE, { k: 0.016, rx: erx, ry: ery });
  // ---- by the shelf on each side, what tells him how the ship is: a dish with a rim of nodules
  k.both(e => {
    c.rope([[e * 0.56, -0.38, -0.5], [e * 0.5, -0.27, -0.53], pod(e, [0.01 * e, -0.02, -0.05])], [0.1, 0.075, 0.06], CORAL, { k: 0.04 });
    c.egg(pod(e, [0, -0.002, -0.03]), [0.102, 0.105, 0.05], CRUST, { k: 0.025, rx: POD[0], ry: -e * POD[1] });
    c.egg(pod(e, [0, 0, 0.072]), [0.094, 0.097, 0.0765], MOUTH, { k: 0.008, cut: true, rx: POD[0], ry: -e * POD[1] });
  });
  // cords from them down behind the plates, and along the ledges
  k.both(e => {
    for (const [p, r] of [
      [[[0.41, -0.245, -0.49], [0.4, -0.33, -0.52], [0.375, -0.43, -0.56], [0.35, -0.55, -0.6], [0.33, -0.64, -0.6]], 0.0125],
      [[[0.44, -0.25, -0.47], [0.445, -0.34, -0.49], [0.43, -0.43, -0.52], [0.4, -0.55, -0.55], [0.37, -0.63, -0.52]], 0.0105],
      [[[0.47, -0.22, -0.43], [0.53, -0.25, -0.4], [0.578, -0.262, -0.28], [0.6, -0.262, -0.12], [0.6, -0.262, 0.06], [0.56, -0.27, 0.25]], 0.013]
    ]) c.rope(p.map(q => [q[0] * e, q[1], q[2]]), p.map((_, i) => r * (i === 0 || i === p.length - 1 ? 1.8 : 1 + 0.15 * lumps(i, r * 900, e))), CORD, { k: 0.012 });
  });

  // ---- the dovin basal at his right: it draws the ship along. A heart in a cup of coral, veins over it, held down by claws of bone
  const HEART = [0.56, -0.2, -0.08];
  c.egg(plus(HEART, [0.012, -0.062, 0]), [0.098, 0.055, 0.112], CRUST, { k: 0.028 });
  c.egg(plus(HEART, [-0.002, 0.002, 0]), [0.078, 0.05, 0.092], MOUTH, { k: 0.008, cut: true });
  glow.push([HEART[0], HEART[1] + 0.05, HEART[2], 0.0035]);
  clearings(c, MOUTH, 0.006);
  skin(k, c, around({ out: 0.017, across: [-180, [-150, 9], [-108, 3], [-50, 2], [50, 1.35], [108, 2], [150, 3.2], [180, 9]], up: [-89.95, [-89, 0.3], [-64, 9], [-38, 1.9], [4, 1.33], [40, 1.47], [60, 1.5], [87, 2.6], [89.95, 0.3]] }));

  // ================ what is finer than the net
  // a knob grown on something at `p`, that looks towards `to`: `r` thick
  const knob = (p, to, r, m, long = 1.15, rough = 0.09) => {
    const d = plus(to, p.map(v => -v)),
      l = Math.hypot(...d);
    cord(k, [-1, -0.8, -0.45, 0, 0.4, 0.7, 0.88, 0.97, 1.01].map(t => p.map((v, i) => v + (d[i] / l) * t * r * long)), [0.3, 0.6, 0.9, 1, 0.92, 0.71, 0.47, 0.24, 0.02].map((f, i) => r * f * (1 + rough * lumps(i * 0.7, p[0] * 80, p[1] * 80))), m, { seg: 14, steps: 1, close: false });
  };
  // the growth round the eye and the two pods: barnacles, no two alike, some of them only stumps
  const crop = (n, ring, seed, r) => {
    for (let i = 0; i < n; i++) {
      const q = lumps(i * 2.3, seed, 1),
        w = lumps(i * 3.1, seed, 5),
        a = ((i + 0.38 * w) / n) * TURN + 0.2,
        small = i % 5 === 3;
      ring(a, r * (small ? 0.62 : 1 + 0.34 * q), small ? 0.8 : 1.25 + 0.5 * w, (i + (seed > 0 ? 1 : 0)) % 3 ? CRUST : SHELL, 0.5 * w);
    }
  };
  crop(11, (a, r, long, m, lean) => knob(fromEye([Math.cos(a) * 0.073, Math.sin(a) * 0.073, -0.02]), fromEye([Math.cos(a + lean * 0.3) * 0.09, Math.sin(a + lean * 0.3) * 0.09, 0.02]), r, m, long, 0.24), 3, 0.0165);
  k.both(e => crop(17, (a, r, long, m, lean) => {
    const at = (f, b) => [Math.cos(b) * 0.0985 * f, Math.sin(b) * 0.1025 * f];
    knob(pod(e, [...at(0.985, a), -0.001]), pod(e, [...at(1.15, a + lean * 0.25), 0.02]), r, m, long, 0.24);
  }, e, 0.0142));
  // the dovin basal itself: two lobes in one hide, veins over them, and the claws that hold it down
  const lobe = (p, r, h, m, n = 30) => sweep(k, n, i => Array.from({ length: 15 }, (_, j) => {
    const a = (i / n) * TURN,
      t = (j / 14) * Math.PI,
      [x, y, z] = [Math.sin(t) ** 0.85 * Math.cos(a), -Math.cos(t), Math.sin(t) ** 0.85 * Math.sin(a)],
      f = 1 + 0.07 * lumps(x * 2.2 + r * 99, y * 2.2, z * 2.2) - 0.05 * Math.max(0, 1 - Math.abs(lumps(x * 1.6, y * 1.1 + 7, z * 1.6 + r * 50)) * 5);
    return [...plus(p, [x * r * f, y * h * f, z * r * f]), m];
  }), { face: q => plus(q, p.map(v => -v)) });
  const LOBES = [[[0, -0.008, -0.021], 0.056, 0.046], [[0.004, -0.01, 0.03], 0.049, 0.04]];
  for (const [p, r, h] of LOBES) lobe(plus(HEART, p), r, h, BASAL);
  for (const [a, m, r] of [[0.5, DEEP, 0.0055], [1.55, BASAL, 0.0065], [2.6, DEEP, 0.005], [3.7, BASAL, 0.0062], [4.7, DEEP, 0.0055], [5.6, BASAL, 0.005]])
    cord(k, [0.02, 0.3, 0.6, 0.9, 1.2, 1.45].map((t, i) => {
      // (each lies on the lobes: from the middle of the heart out to whichever of the two reaches further that way)
      const w = a + t * 0.55 + 0.12 * lumps(i, a, 1),
        d = [Math.sin(t * 1.35) * Math.cos(w), Math.cos(t * 1.35), Math.sin(t * 1.35) * Math.sin(w)],
        far = Math.max(...LOBES.map(([p, r, h]) => {
          const [o, e] = [[0.002, -0.009, 0.004].map((v, q) => (v - p[q]) / [r, h, r][q]), d.map((v, q) => v / [r, h, r][q])],
            A = e[0] ** 2 + e[1] ** 2 + e[2] ** 2,
            M = o[0] * e[0] + o[1] * e[1] + o[2] * e[2];
          return (-M + Math.sqrt(Math.max(0, M * M - A * (o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - 1)))) / A;
        }));
      return plus(HEART, [0.002 + d[0] * far, -0.009 + d[1] * far, 0.004 + d[2] * far]);
    }), [r * 0.5, r, r * 1.05, r * 1.2, r * 1.5, r * 1.8], m, { seg: 8, steps: 3 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TURN + 0.35,
      at = (r, y) => plus(HEART, [Math.cos(a) * r * 0.84, y, Math.sin(a) * r]);
    cord(k, [at(0.106, -0.055), at(0.108, -0.012), at(0.098, 0.022), at(0.078, 0.036), at(0.056, 0.0305)], [0.019, 0.0145, 0.0108, 0.0072, 0.0012], BONE, { seg: 12, steps: 3, close: 'roll', tip: 1 });
  }
  // ---- at his left a bed of polyps, tubes that stand open, light deep in their throats
  [[-0.55, -0.14, 0.075, 0.021], [-0.605, -0.1, 0.1, 0.0235], [-0.515, -0.075, 0.055, 0.0165], [-0.572, -0.035, 0.088, 0.024], [-0.63, -0.03, 0.115, 0.019], [-0.525, 0.005, 0.06, 0.019], [-0.59, 0.045, 0.082, 0.0215], [-0.55, 0.085, 0.052, 0.0175], [-0.625, 0.1, 0.09, 0.018]].forEach(([x, z, h, r], i) => {
    const l = [0.022 * lumps(i * 3.3, 1, 1) + 0.016, 0.02 * lumps(i * 2.1, 5, 1)],
      mid = t => [x + l[0] * t * t, -0.275 + h * t, z + l[1] * t * t];
    vase(k, mid, r, [1.5, 1.12, 0.92, 0.86, 0.9, 0.97, 1.02], { body: i % 3 === 1 ? CRUST : CORAL, lip: i % 2 ? FLESH : PALE, throat: MOUTH, deep: SKIN, turn: i });
    if (i % 2 === 0) glow.push([...plus(mid(1), [0, 0.018, 0]), 0.0009]);
  });
  mouths(k, PALE, HIDE);
  k.at(...EYE, erx, ery, 0, () => {
    k.scopeScreen(0.098, true);
    const n = 36,
      a = i => (i / n) * TURN;
    cord(k, loop(n, i => [Math.cos(a(i)) * 0.0535, Math.sin(a(i)) * 0.0535, 0.003]), loop(n, i => 0.0054 + 0.0009 * Math.sin(a(i) * 7)), PALE, { seg: 10, steps: 4, close: false, to: [0, 0, 9] });
    cord(k, loop(n, i => [Math.cos(a(i)) * 0.062, Math.sin(a(i)) * 0.062, -0.002]), loop(n, i => 0.0068 + 0.0015 * lumps(Math.cos(a(i)) * 4, Math.sin(a(i)) * 4, 6)), FLESH, { seg: 12, steps: 4, close: false, to: [0, 0, 9] });
  });
  const G = (e, A, B, deep) => web(k, H, m2(e, A), m2(e, B), deep, WEB, CORD);
  k.both(e => {
    G(e, [[24, -11], [24.5, 2], [25, 10]], [[24, -11], [16, -11], [7, -11]], 0.45);
    G(e, [[24, -11], [24.5, 2], [25, 9]], [[24, -11], [34, -12], [43, -12]], 0.45);
    G(e, [[31, 36], [29, 28], [27, 21]], [[31, 35], [20, 38], [10, 39]], 0.42);
    G(e, [[31, 36], [35, 44], [39, 51]], [[31, 35], [20, 38], [11, 39]], 0.42);
    G(e, [[28, 26], [36, 22], [44, 18]], [[28, 26], [29.5, 32], [31, 36]], 0.3);
    G(e, [[31, 36], [42, 37], [52, 38]], [[31, 36], [35, 44], [39, 51]], 0.42);
    G(e, [[66, -8], [60, 1], [55, 8]], [[66, -8], [56, -10], [48, -11.5]], 0.4);
    G(e, [[66, 33], [59, 36], [52, 38]], [[66, 33], [70, 24], [72, 18]], 0.4);
    G(e, [[55, 62], [47, 57], [41, 52]], [[55, 62], [42, 66], [30, 68]], 0.42);
  });

  // ================ what tells him something
  screens(k);
  warnings(k, LIT, [FLESH, HIDE]);
  // the ship, at his left: four rows of suckers, bent round one another, that light from left to right
  const POOL = (e, x, y, fn) => onPod(k, c, e, x, y, fn);
  [['shield', LIT.cool], ['hullLeft', LIT.good], ['thrust', LIT.on], ['heatNow', LIT.bad]].forEach(([name, hex], q) => {
    const r = 0.079 - q * 0.0148;
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * (0.97 - (i / 7) * 0.94),
        w = 0.0125 - q * 0.0012;
      POOL(-1, Math.cos(a) * r * 0.93, -0.022 + Math.sin(a) * r, () => k.at(0, 0, 0.0014, 0, 0, a - Math.PI / 2, () => drop(k, w * (q > 2 ? 0.8 : 1), w, hex, name, { edge: (i + 0.5) / 8, level: 1.9, seg: 14 })));
    }
  });
  [['shield', LIT.cool, 0.0165], ['shieldLow', LIT.bad, 0.0175], ['ion', LIT.cool, 0.0165]].forEach(([n, h, w], i) => POOL(-1, (i - 1) * 0.034, -0.054 - (i === 1 ? 0.007 : 0), () => (drop(k, w, w * 0.9, h, n), lid(k, w, w * 0.9, FLESH))));
  // what it carries, at his right: six in a ring, and three warnings in the middle
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 2 - ((i - 0.5) / 6) * TURN - TURN / 6;
    POOL(1, Math.cos(a) * 0.055, Math.sin(a) * 0.057, () => (drop(k, 0.025, 0.0215, LIT.on, 'arm' + (i + 1), { level: 1.5 }), lid(k, 0.025, 0.0215, i % 2 ? FLESH : HIDE)));
  }
  [['hull', LIT.bad], ['fire', LIT.bad], ['power', LIT.good]].forEach(([n, h], i) => { const a = Math.PI / 2 + (i * TURN) / 3; POOL(1, Math.cos(a) * 0.0175, Math.sin(a) * 0.0175, () => (drop(k, 0.0145, 0.013, h, n), lid(k, 0.0145, 0.013, FLESH))); });

  // ================ what moves
  // a trunk of sinews that ends in a mouth: his hand goes in, and it closes round the wrist
  k.mover('stick', [0, -0.7, -0.3], () => {
    const g = new Clay({ grain, most: 0.008 });
    g.rope([[0, -0.76, -0.27], [0.008, -0.62, -0.315], [-0.004, -0.51, -0.335], [0, -0.435, -0.33], [0, -0.375, -0.312], [0, -0.345, -0.3]], [0.075, 0.032, 0.03, 0.041, 0.054, 0.053], HIDE, { k: 0.02 });
    // (folds round it where it bends)
    for (const [y, z, r] of [[-0.475, -0.334, 0.037], [-0.44, -0.331, 0.0435], [-0.405, -0.322, 0.0505]]) g.rope(loop(12, i => { const a = (i / 12) * TURN; return [Math.cos(a) * r, y + Math.sin(a) * r * 0.3, z + Math.sin(a) * r]; }), 0.0085, FLESH, { k: 0.008 });
    g.egg([0, -0.327, -0.29], [0.037, 0.055, 0.035], MOUTH, { k: 0.008, cut: true, rx: 0.45 });
    skin(k, g, square([-0.09, -0.79, -0.4], [0.09, -0.29, -0.21], 0.0098));
    // its lips, and a row of small teeth inside them
    const at = (a, r, h) => [Math.cos(a) * r, -0.337 + h * 0.9 - Math.sin(a) * r * 0.4, -0.296 + Math.sin(a) * r * 0.92 + h * 0.42];
    cord(k, loop(24, i => at((i / 24) * TURN, 0.046, 0.004)), loop(24, i => 0.0095 + 0.0022 * lumps(i * 0.9, 1, 2)), FLESH, { seg: 12, steps: 3, close: false });
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TURN + 0.1; cord(k, [at(a, 0.0405, 0.004), at(a, 0.034, 0.0085), at(a, 0.0275, 0.007)], [0.0034, 0.0027, 0.0007], BONE, { seg: 8, steps: 3, tip: 1 }); }
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + 0.3;
      cord(k, [0, 0.33, 0.66, 1].map(t => [Math.cos(a + t * 1.7) * lerp(0.062, 0.034, Math.min(1, t * 2)), lerp(-0.72, -0.45, t), -0.28 - 0.052 * Math.min(1, t * 1.7) + Math.sin(a + t * 1.7) * lerp(0.062, 0.034, Math.min(1, t * 2))]), [0.012, 0.0068, 0.0062, 0.008], CORD, { sinew: true, seg: 9 });
    }
  });
  // and a crest along the ledge, that he strokes to make it run
  k.mover('throttle', [-0.5, -0.3, -0.27], () => {
    const g = new Clay({ grain, most: 0.008 });
    g.rope([[-0.49, -0.275, -0.36], [-0.502, -0.255, -0.31], [-0.51, -0.25, -0.26], [-0.515, -0.268, -0.2]], [0.022, 0.0325, 0.034, 0.022], HIDE, { k: 0.02 });
    for (let i = 0; i < 7; i++) { const t = (i - 3) / 3; g.rope([[-0.474 - i * 0.003, -0.262, -0.352 + i * 0.024], [-0.503 - i * 0.0015, -0.208 - 0.018 * t * t, -0.346 + i * 0.0245], [-0.536, -0.262, -0.342 + i * 0.024]], [0.009, 0.0092, 0.009], i % 2 ? FLESH : SHELL, { k: 0.007 }); }
    skin(k, g, square([-0.56, -0.32, -0.4], [-0.44, -0.19, -0.16], 0.005));
    for (const i of [1.5, 2.5, 3.5, 4.5]) { const t = (i - 3) / 3; k.at(-0.503 - i * 0.0015, -0.2085 - 0.018 * t * t, -0.346 + i * 0.0245, -Math.PI / 2, 0, 0, () => drop(k, 0.024, 0.0105, 0xd86a50, 'boost', { level: 0.6, high: 0.5, seg: 18 })); }
  });
  glow.push([-0.5, -0.18, -0.28, 0.0018]);

  // ================ the canopy's skin, and the ship ahead of him
  panes(k, H, foot);
  k.outer(() => {
    const h = new Clay({ grain: (x, y, z, m) => 2.2 * grain(x / 2.2, y / 2.2, z / 2.2, m), most: 0.05 }),
      HULL = matter(0x5d6078, { rough: 0.58 }),
      SCALE = matter(0x8d8a98, { bone: 0.8, rough: 0.46 }),
      TIP = matter(0x5a3140, { flesh: 0.9, rough: 0.4 });
    h.rope([[0, -1.5, 0.4], [0, -1.4, -1.2], [0, -1.32, -2.4], [0, -1.34, -3.6], [0, -1.5, -4.6]], [1.1, 1.0, 0.8, 0.5, 0.25], HULL, { k: 0.1 });
    for (let i = 0; i < 6; i++) h.egg([0, -0.47 - i * 0.055 - (i > 3 ? (i - 3) * 0.05 : 0), -1.5 - i * 0.5], [0.5 - i * 0.05, 0.1, 0.36], SCALE, { k: 0.02, rx: 0.2 });
    k.both(e => {
      h.rope([[0.95, -0.95, -0.8], [0.9, -0.95, -1.8], [0.7, -1.02, -2.9], [0.5, -1.18, -3.9]].map(p => [p[0] * e, p[1], p[2]]), [0.2, 0.17, 0.13, 0.08], SCALE, { k: 0.06 });
      h.rope([[0.4, -1.15, -3.2], [0.46, -1.2, -4.0], [0.4, -1.3, -4.8]].map(p => [p[0] * e, p[1], p[2]]), [0.12, 0.09, 0.04], TIP, { k: 0.05 });
    });
    skin(k, h, around({ across: [-75, [75, 2.3]], up: [-50, [0, 2.3]], from: 1.12, to: 6.5, out: 0.028, wrap: false }));
  });
  k.light = () => {
    lightGrown(k, glow);
    unseen(k.inside);
  };
}
