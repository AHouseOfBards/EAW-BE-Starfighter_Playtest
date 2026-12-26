// The Seraph's cabin. The craft is one closed drop with no window, so what its pilot sees is a picture on the inside of the
// hull: a wide lens from ear to ear, drawn out to a point on each side. He does not lie down as in a Banshee but kneels upright
// on a round dais, a globe under each hand, under a vault of long vanes that spread from over his brow to the wall behind him.
// Metal and light as in the Banshee (sfcabinscov.js); blue-black here, with pale bronze where it is polished.

import { limb, smooth } from './sfcabinparts.js';
import { Clay, around as net, rounded, skin, sweep, tile, unseen } from './sfcabinsclay.js';
import { COVENANT, any, arc, arc as ring, bays, clear, edged, metal, screens, tools, turned, warnings } from './sfcabinscov.js';
import { along, apron, around, basin, cove, every, hole, shell, slab } from './sfcabinscovshell.js';
import { lightGrown } from './sfcockpitgrown.js';

const D = Math.PI / 180,
  TURN = Math.PI * 2,
  HALF = Math.PI / 2,
  plus = (a, b) => a.map((v, i) => v + b[i]);

const HULL = shell({ at: [0, -0.03, -0.1], r: [0.88, 0.66, 0.98], p: 2.3 });
// The lens: how high its middle line runs, and how far it opens above and below that.
const lensOf = n => Array.from({ length: n }, (_, i) => {
  const t = (i / n) * TURN,
    a = 78 * Math.cos(t),
    s = Math.sin(t);
  return [a, -9 + 9 * (a / 78) ** 2 + (s > 0 ? 30 * s ** 1.1 : -3.5 * (-s) ** 1.1)];
});
const LENS = lensOf(40),
  EDGE = every(lensOf(9600), 1.7, 4, 0.02);
const DECK = -0.3, // (how high the ledges at his sides are)
  GLOBE = [0.435, -0.352, -0.335];
// How far such a ledge stands out from the wall.
const LEAF = 0.2,
  ledge = z => LEAF + 0.17 * Math.exp(-(((z + 0.335) / 0.15) ** 2)) - 0.02;
const wallX = z => { const w = Math.max(0, 1 - Math.abs((z + 0.1) / 0.98) ** 2.3) ** (1 / 2.3), q = Math.max(0, w ** 2.3 - Math.abs((DECK + 0.03) / 0.66) ** 2.3) ** (1 / 2.3); return 0.88 * q; };

export function seraph(k) {
  const M = COVENANT(0x2f3547, 0x171a23, 0x7d745f),
    { SHELL, DARK, BRIGHT, PLATE, PAD } = M,
    HUE = 0x9d90ff,
    LIT = { on: 0xc2b4ff, good: 0x7fe9dc, cool: 0x6fa4ff, bad: 0xff4a68 },
    glow = [],
    c = new Clay({ most: 0.004 }),
    { line, onto, stud } = tools(k, c, M, HUE, glow);
  // ---- the hull, the picture's place in it, and the wall that shuts it behind him
  c.form((x, y, z) => { const e = HULL.deep(x, y, z); return Math.max(e, -e - 0.07); }, SHELL, { k: 0.001 });
  c.form((x, y, z) => Math.max(0.56 - z, -HULL.deep(x, y, z) - 0.07), DARK, { k: 0.02 });
  c.form((x, y, z) => Math.max(y + 0.6, -HULL.deep(x, y, z) - 0.07), DARK, { k: 0.05 });
  const lens = hole(LENS);
  c.form((x, y, z) => Math.max(lens(x, y, z) - 0.004, Math.abs(HULL.deep(x, y, z)) - 0.14), null, { k: 0.01, cut: true });
  // ---- a ledge at each side, that swells to a cup where his hand falls
  // (its side draws back below the edge: the metal in front of it, apron(), is what is seen)
  c.form((x, y, z) => Math.max((wallX(z) - ledge(z) + 0.014 + Math.max(0, Math.min(0.09, (DECK - y) * 0.9)) - Math.abs(x)) * 0.7, y - DECK - 0.004, -HULL.deep(x, y, z) - 0.06, -0.72 - z), SHELL, { k: 0.02 });
  k.both(e => {
    c.egg([e * GLOBE[0], GLOBE[1] - 0.03, GLOBE[2]], [0.092, 0.075, 0.092], SHELL, { k: 0.03 });
    c.egg([e * GLOBE[0], GLOBE[1] + 0.018, GLOBE[2]], [0.1, 0.11, 0.1], DARK, { k: 0.004, cut: true });
  });
  // ---- what carries the screens: a brow that sweeps up to the lens at both ends, a hollow behind each, and one foot
  c.block([0, -0.2, -0.65], [0.31, 0.1, 0.055], 0.045, SHELL, { k: 0.05 });
  c.rope([-0.72, -0.56, -0.4, -0.22, 0, 0.22, 0.4, 0.56, 0.72].map(x => [x, -0.176 - 0.05 * x * x, -0.635 - 0.36 * x * x * (1.6 - Math.abs(x))]), 0.074, SHELL, { k: 0.05 });
  c.block([0, -0.38, -0.7], [0.34, 0.16, 0.05], 0.03, DARK, { k: 0.05 });
  c.rope([[0, -0.27, -0.66], [0, -0.38, -0.675], [0, -0.49, -0.665], [0, -0.62, -0.61]], [0.1, 0.075, 0.075, 0.14], SHELL, { k: 0.05 });
  bays(c, DARK);
  basin(k, M, HULL, -0.6, -0.42);
  k.both(e => cove(k, M, HULL, e, DECK, -0.8, 0.54));
  k.both(e => apron(k, M, e, z => wallX(z) - ledge(z), DECK, -0.6));
  // ---- a tablet each side on one arm out of the ledge
  const POD = [-0.12, 0.66],
    pod = (e, p) => plus([e * 0.392, -0.152, -0.462], turned(p, POD[0], -e * POD[1]));
  // ---- last, what must stay clear
  const EYE = [0.292, -0.026, -0.5],
    [erx, ery] = [-0.06, -0.48];
  c.rope([[0.31, -0.13, -0.61], [0.29, -0.085, -0.575], plus(EYE, turned([0, -0.02, -0.04], erx, ery))], [0.04, 0.027, 0.03], SHELL, { k: 0.02 });
  clear(c, DARK);
  skin(k, c, net({ out: 0.016, across: [-180, [-150, 9], [-108, 4], [-50, 1.9], [50, 1], [108, 1.9], [150, 4], [180, 9]] }));

  // ================ what is finer than the net
  metal(k, SHELL, () => k.both(e => limb(k, [[e * 0.62, -0.4, -0.5], [e * 0.565, -0.29, -0.54], pod(e, [e * 0.012, -0.035, -0.08]), pod(e, [0, 0, -0.041])], [0.07, 0.043, 0.032, 0.029], any, { seg: 32, steps: 8, close: 'roll' })));
  // ---- the lens's own frame: two leaves of metal, the upper one drawn out behind the point, and light between them
  around(k, HULL, EDGE, [
    [0.105, -0.004, DARK], [0.104, 0.008, SHELL], [0.1, 0.0125, BRIGHT], [0.096, 0.014, SHELL], [0.066, 0.018, SHELL], [0.062, 0.0165, BRIGHT], [0.0595, 0.013, SHELL], [0.059, 0.003, DARK],
    [0.043, 0.003, DARK], [0.0425, 0.024, SHELL], [0.04, 0.029, BRIGHT], [0.036, 0.031, BRIGHT], [0.031, 0.031, SHELL], [0.008, 0.026, SHELL], [0.003, 0.023, BRIGHT], [0, 0.017, BRIGHT], [-0.002, -0.004, DARK], [-0.002, -0.05, DARK], [0, -0.09, DARK]
  ]);
  const n = EDGE.length,
    tip = EDGE.reduce((b, p, i) => (p[0] < EDGE[b][0] ? i : b), 0);
  const [a0, a1, b0, b1] = [(p, i) => i && p[0] < 74, (p, i) => i > n / 4 && p[0] < -74, (p, i) => i > tip && p[0] > -70, (p, i) => i > tip && p[0] > 70].map(f => EDGE.findIndex(f));
  line(along(HULL, EDGE, 0.051, 0.0068, a0, a1), 0.0062, { level: 1.4, strong: 0.001 });
  line(along(HULL, EDGE, 0.051, 0.0068, b0, b1), 0.0062, { level: 0.9, strong: 0.0005 });
  // ---- the vault: a ridge over his head, and on each side four vanes that spread as they go back
  slab(k, M, HULL, 1, [[-0.8, 87], [-0.8, 89], [0.4, 88.8], [0.4, 82]], { r: 0.008, inset: 0 });
  slab(k, M, HULL, 1, [[-0.8, 91], [-0.8, 93], [0.4, 98], [0.4, 91.2]], { r: 0.008, inset: 0 });
  line([-0.78, -0.55, -0.3, -0.05, 0.2, 0.39].map(z => HULL.wall(1)(z, HALF * HULL.RR, 0.003)), 0.0044, { off: 0.03 });
  k.both(e => {
    for (const [z, a0, a1, b0, b1, top, m] of [
      [-0.79, 78, 85.5, 64, 79.5, SHELL, SHELL],
      [-0.7, 62.5, 75, 46, 61.5, PAD, SHELL],
      [-0.53, 45, 59.5, 30, 43.5, PLATE, SHELL],
      [-0.27, 28.5, 42, 15.5, 27.5, SHELL, SHELL]
    ]) slab(k, M, HULL, e, [[z, a0], [z - 0.02, (a0 + a1) / 2], [z, a1], [0.41, b1], [0.41, b0]], { m, top, r: 0.02, inset: 0.014, rings: top === PLATE ? 10 : 4 });
    // ---- the wall behind the lens's point, and the strip under it
    slab(k, M, HULL, e, [[-0.01, -1], [-0.04, 6], [-0.01, 13], [0.41, 13], [0.41, -1]], { r: 0.02, top: PLATE, rings: 8 });
    slab(k, M, HULL, e, [[-0.16, -18.5], [-0.05, -3.5], [0.41, -3.5], [0.41, -18.5]], { r: 0.024 });
    const s = [0.0, 0.1, 0.2, 0.3, 0.4].map(z => HULL.wall(e)(z, -2.2 * D * HULL.RR, 0.003));
    line(e > 0 ? s.reverse() : s, 0.0036, { off: 0.02, strong: 0.0007 });
    // ---- the top of the ledge: one long leaf with a groove along it, light in the groove
    const on = (z, d, h) => [e * (wallX(z) - d), DECK + h, z],
      up = () => [0, 1, 0],
      Z = Array.from({ length: 23 }, (_, i) => -0.7 + i * 0.05),
      ring = (a, b) => [...Z.map(z => [z, a]), ...Z.slice().reverse().map(z => [z, LEAF - b])];
    tile(k, on, rounded(ring(0.012, 0.042), 0.02, 0.05, 2), edged(M, SHELL, 0.011), { rings: 1, face: up });
    const inner = Z.slice(1, -1).map(z => on(z, LEAF - 0.031, 0.0065));
    line(e > 0 ? inner : inner.reverse(), 0.004, { off: 0.0, strong: 0.0008 });
    // (padding for his arm, let into it)
    tile(k, on, rounded([[-0.13, 0.05], [-0.13, 0.17], [0.34, 0.15], [0.34, 0.045]], 0.035, 0.05), [[0, 0.008, DARK], [0.0005, 0.014, PAD], [0.004, 0.021, PAD], [0.01, 0.025, PAD], [0.02, 0.027, PAD]], { rings: 2, dome: 0.003, face: up });
    // round the cup: one sheet from its rim out to the edge of the ledge and in under the leaf
    sweep(k, 72, i => {
      const a = (i / 72) * TURN,
        d = [Math.cos(a), Math.sin(a)],
        at = r => [GLOBE[0] + d[0] * r, GLOBE[2] + d[1] * r];
      let lo = 0.095,
        hi = 0.34;
      for (let j = 0; j < 18; j++) { const t = (lo + hi) / 2, [x, z] = at(t), q = wallX(z) - x; q < ledge(z) - 0.006 && q > 0.03 && Math.abs(z - GLOBE[2]) < 0.24 ? (lo = t) : (hi = t); }
      return [[0.0885, -0.004], [0.094, 0.0025], [0.0965, 0.0055], [(lo + 0.0965) / 2, 0.0055], [lo, 0.0055]].map(([r, h]) => { const [x, z] = at(r); return [e * x, DECK + h, z, SHELL]; });
    }, { face: () => [0, 1, 0] });
    // the cup's rim, and the bowl it is the edge of
    k.at(e * GLOBE[0], DECK + 0.006, GLOBE[2], () => {
      metal(k, SHELL, () => k.lathe([[0.02, -0.178], [0.05, -0.172], [0.078, -0.155], [0.098, -0.128], [0.1085, -0.096], [0.1105, -0.064], [0.106, -0.036], [0.0975, -0.017], [0.09, -0.0085]], any, { seg: 60, sharp: 0.3 }));
      metal(k, BRIGHT, () => k.lathe([[0.0905, -0.0095], [0.0915, -0.0055], [0.0895, -0.003], [0.0835, -0.0025]], any, { seg: 60, sharp: 0.2 }));
      metal(k, BRIGHT, () => k.lathe([[0.0835, -0.01], [0.083, 0.004], [0.079, 0.0088], [0.073, 0.0082], [0.0675, 0.003], [0.0655, -0.012]], any, { seg: 56, sharp: 0.2 }));
      metal(k, DARK, () => k.lathe([[0.0645, -0.0115], [0.0635, -0.024], [0.0595, -0.046], [0.047, -0.066], [0, -0.079]], any, { seg: 56, sharp: 0.2 }));
      k.at(0, 0.0088, 0, -HALF, 0, 0, () => arc(k, 0.0868, 0.0888, 0, TURN, HUE, 'panel', { steps: 48, gap: 0, level: 0.8 }));
    });
    for (const [a, u] of [[66, -21.5], [80, -20.5], [96, -21]]) onto([Math.sin(a * D * e), Math.tan(u * D), -Math.cos(a * D)], () => stud(0.0095));
  });
  // ---- the wall behind him: a hoop, and a door in two leaves
  sweep(k, 90, i => [[0.44, -0.002, SHELL], [0.443, 0.024, SHELL], [0.449, 0.031, BRIGHT], [0.457, 0.034, SHELL], [0.5, 0.036, SHELL], [0.508, 0.033, BRIGHT], [0.513, 0.027, SHELL], [0.514, 0.01, DARK], [0.545, 0.01, DARK], [0.5475, 0.03, SHELL], [0.5475, 0.2, SHELL]].map(([z, h, m]) => [...HULL.wall(1)(z, i * 4 * D * HULL.RR, h), m]));
  k.both(e => {
    const on = (u, v, h) => [e * u, v, 0.555 - h],
      face = () => [0, 0, -1];
    tile(k, on, rounded([[0.012, -0.6], [0.3, -0.52], [0.56, -0.34], [0.66, 0.02], [0.52, 0.32], [0.26, 0.46], [0.012, 0.45]], 0.06), [[0, -0.02, DARK], [0, 0.02, SHELL], [0.0012, 0.0225, BRIGHT], [0.0035, 0.0235, BRIGHT], [0.0075, 0.0235, SHELL]], { rings: 3, face });
    for (const [a, b] of [[-0.5, -0.24], [-0.21, 0.08], [0.11, 0.36]]) tile(k, on, rounded([[0.05, a], [a < -0.4 ? 0.28 : 0.44, a + 0.03], [b > 0.3 ? 0.24 : 0.46, b - 0.03], [0.05, b]], 0.02), [[0, 0.017, DARK], [0, 0.0255, SHELL], [0.0009, 0.0264, BRIGHT], [0.0018, 0.0267, PLATE], [0.004, 0.0267, PLATE]], { rings: 2, face });
  });
  // ---- the dais: rings of metal, light in the groove between them, and two cushions for his shins
  k.at(0, -0.605, -0.2, () => {
    metal(k, SHELL, () => k.lathe([[0.47, -0.02], [0.468, 0.014], [0.462, 0.02], [0.385, 0.021], [0.381, 0.018], [0.38, 0.008], [0.36, 0.008], [0.359, 0.024], [0.354, 0.03], [0, 0.031]], any, { seg: 80, sharp: 0.2 }));
    metal(k, BRIGHT, () => k.lathe([[0.3555, 0.027], [0.3535, 0.0312], [0.347, 0.0318], [0.3445, 0.0305]], any, { seg: 80, sharp: 0.2 }));
    k.at(0, 0.011, 0, -HALF, 0, 0, () => arc(k, 0.3655, 0.3745, 0, TURN, HUE, 'panel', { steps: 80, gap: 0, level: 1.1 }));
  });
  for (let i = 0; i < 9; i++) { const a = HALF + (i - 4) * 0.42; glow.push([Math.cos(a) * 0.36, -0.55, -0.2 - Math.sin(a) * 0.36, 0.0012]); }
  k.both(e => {
    const on = (x, z, h) => [x * e, -0.574 + h, z],
      face = () => [0, 1, 0];
    tile(k, on, rounded([[0.03, 0.02], [0.2, 0.02], [0.225, -0.3], [0.17, -0.47], [0.05, -0.51]], 0.05, 0.05), edged(M, SHELL, 0.012), { rings: 2, face });
    for (const C of [[[0.048, -0.02], [0.186, -0.02], [0.2, -0.17], [0.047, -0.17]], [[0.047, -0.185], [0.201, -0.185], [0.21, -0.325], [0.05, -0.34]], [[0.051, -0.355], [0.197, -0.341], [0.172, -0.442], [0.062, -0.484]]]) tile(k, on, rounded(C, 0.036, 0.05, 6), [[0, 0.011, PAD], [0.0004, 0.026, PAD], [0.003, 0.034, PAD], [0.009, 0.04, PAD], [0.018, 0.043, PAD]], { rings: 2, dome: 0.004, face });
  });
  // ---- the shoe it stands in, on the edge of the dais
  k.at(0, -0.6, -0.625, () => {
    metal(k, SHELL, () => k.lathe([[0.222, -0.012], [0.221, 0.022], [0.216, 0.0285], [0.182, 0.031], [0.179, 0.0285], [0.1775, 0.024], [0.166, 0.024], [0.1645, 0.036], [0.16, 0.0415], [0.15, 0.045], [0.136, 0.06], [0.125, 0.085], [0.117, 0.115], [0.11, 0.119], [0.09, 0.119]], any, { seg: 72, sharp: 0.25 }));
    metal(k, BRIGHT, () => k.lathe([[0.1655, 0.034], [0.1652, 0.038], [0.1625, 0.0415], [0.159, 0.0425]], any, { seg: 72, sharp: 0.2 }));
  });
  // ---- the foot of the screens: a polished spine down it with a thread of light
  const SPINE = [[0, -0.262, -0.572, 0.007], [0, -0.38, -0.596, 0.0125], [0, -0.49, -0.586, 0.0125], [0, -0.56, -0.545, 0.008]];
  metal(k, BRIGHT, () => limb(k, SPINE.map(p => p.slice(0, 3)), SPINE.map(p => p[3]), any, { seg: 24, steps: 6, close: 'roll' }));
  line(smooth(SPINE, 6).slice(4, 13).map(([x, y, z, r]) => [x, y, z + r + 0.0006]), 0.0036, { off: 0.03, strong: 0.0008 });
  k.both(e => {
    const on = (x, y, h) => [e * x, y, -0.648 + h],
      face = () => [0, 0, 1];
    tile(k, on, rounded([[0.105, -0.262], [0.3, -0.262], [0.315, -0.4], [0.25, -0.52], [0.125, -0.52]], 0.03, 0.05), edged(M, SHELL, 0.014), { rings: 2, face });
    tile(k, on, rounded([[0.122, -0.279], [0.284, -0.279], [0.297, -0.395], [0.24, -0.503], [0.139, -0.503]], 0.018, 0.05), [[0, 0.01, DARK], [0, 0.0168, SHELL], [0.0009, 0.0179, BRIGHT], [0.0018, 0.0182, PLATE], [0.004, 0.0182, PLATE]], { rings: 2, face });
 });
  // ---- the hood over the screens, right across
  const BROW = [];
  for (let i = -30; i <= 30; i++) { const x = i * 0.0205, a = Math.abs(x); BROW.push([x, -0.0868 - 0.088 * x * x + 0.09 * Math.max(0, a - 0.3) ** 1.2, -0.509 - 0.23 * x * x - 0.35 * Math.max(0, a - 0.26) ** 1.4]); }
  sweep(k, BROW.length, i => {
    const [x, y, z] = BROW[i],
      q = Math.max(0, Math.min(1, (Math.abs(x) - 0.24) / 0.02)) * 0.03,
      r = 0.006 * Math.max(0, 1 - Math.abs(x) / 0.13); // (a keel over the middle)
    return [[-0.004, -0.12, SHELL], [0.007, -0.055, SHELL], [0.013 + r * 0.5, -0.018, SHELL], [0.0145 + r, -0.0045, SHELL], [0.0135 + r, 0.0012, BRIGHT], [0.0105 + r, 0.0042, BRIGHT], [0.0066, 0.0056, SHELL], [-0.0062 - q * 0.9, 0.0052, SHELL], [-0.0078 - q, 0.0035, BRIGHT], [-0.0088 - q, 0.001, DARK], [-0.0088 - q, -0.06, DARK]].map(([u, w, m]) => [x, y + u, z + w, m]);
  }, { closed: false, face: () => [0, 0.6, 1] });
  screens(k, M, HUE);
  glow.push([-0.163, -0.236, -0.51, 0.0006], [0, -0.236, -0.515, 0.0006], [0.163, -0.236, -0.51, 0.0006]);
  warnings(k, M, LIT, [[0.0235, -0.0095], [0.0272, 0], [0.0235, 0.0095], [-0.0235, 0.0095], [-0.0272, 0], [-0.0235, -0.0095]]);
  // ---- the sight: a thin ring in a crescent that is thick at its foot
  k.at(...EYE, erx, ery, 0, () => {
    k.scopeScreen(0.098, true);
    metal(k, BRIGHT, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0.0495, 0.001], [0.0512, 0.0045], [0.0535, 0.005], [0.0552, 0.002], [0.0555, -0.012]].reverse(), any, { seg: 56, sharp: 0.3 })));
    metal(k, DARK, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0.055, 0.0005], [0.061, 0.0005], [0.061, -0.014], [0.05, -0.024], [0, -0.026]].reverse(), any, { seg: 56, sharp: 0.3 })));
    const S = 48,
      from = HALF + 0.5,
      to = HALF - 0.5 + TURN,
      at = (i, r) => { const a = from + ((to - from) * i) / S; return [Math.cos(a) * r, Math.sin(a) * r]; },
      out = Array.from({ length: S + 1 }, (_, i) => at(i, 0.0625 + 0.0215 * Math.sin((i / S) * Math.PI) ** 1.5)),
      inn = Array.from({ length: S + 1 }, (_, i) => at(S - i, 0.0605));
    metal(k, SHELL, () => k.at(0, 0, 0.005, () => k.prism([...out, ...inn], 0.018, any, 0.002)));
    k.at(0, 0, 0.003, () => arc(k, 0.0578, 0.0598, from + 0.1, to - 0.1, HUE, 'panel', { level: 1.3, steps: 48, gap: 0 }));
    // (three studs of light along its foot)
    for (const i of [-1, 0, 1]) { const a = -HALF + i * 0.34; k.at(Math.cos(a) * 0.0715, Math.sin(a) * 0.0715, 0.0055, () => k.lamp(0.0042, 0.0042, 0.001, HUE, 'panel', { round: true, level: 1.4 })); }
  });
  glow.push([...plus(EYE, turned([0, 0, 0.03], erx, ery)), 0.0004]);
  // ---- the tablets: how the ship is on the left, what it carries on the right, each in the air of a frame like a shield
  const SHIELD = f => rounded([[-0.074 * f, -0.099 * f], [0.074 * f, -0.099 * f], [0.093 * f, 0.03 * f], [0, 0.122 * f], [-0.093 * f, 0.03 * f]], 0.03 * f, 1, 6);
  k.both(e => k.at(...pod(e, [0, 0, 0]), POD[0], -e * POD[1], 0, () => {
    metal(k, SHELL, () => k.at(0, 0, 0.002, () => k.prism(SHIELD(1), 0.022, any, 0.0025, { holes: [SHIELD(0.9)] })));
    metal(k, BRIGHT, () => k.at(0, 0, 0.0052, () => k.prism(SHIELD(0.935), 0.004, any, 0.0012, { holes: [SHIELD(0.89)] })));
    metal(k, DARK, () => k.at(0, 0, -0.012, () => k.prism(SHIELD(0.97), 0.008, any, 0.001)));
    glow.push([...pod(e, [0, 0, 0.03]), 0.0014]);
    k.at(0, -0.043, -0.004, () => {
      const arc = (k, a, b, ...o) => ring(k, a * 0.88, b * 0.88, ...o);
      // (the lens that throws it, at its foot)
      metal(k, BRIGHT, () => k.at(0, 0, -0.004, HALF, 0, 0, () => k.lathe([[0, 0.002], [0.012, 0.0017], [0.0165, 0.0005], [0.0175, -0.004]].reverse(), any, { seg: 28, sharp: 0.3 })));
      const [A, B] = [Math.PI + 0.16, -0.16];
      if (e < 0) [['shield', LIT.cool], ['hullLeft', LIT.good], ['thrust', LIT.on], ['heatNow', LIT.bad]].forEach(([name, h], i) => arc(k, 0.0685 - i * 0.0115, 0.0745 - i * 0.0115, A, B, h, name, { n: 20, gap: 0.03 + i * 0.008, level: 0.95, steps: 2 }));
      else for (let i = 0; i < 6; i++) {
        // (a shot aboard: a blade of a fan)
        const a = Math.PI + 0.06 - ((i + 0.5) / 6) * (Math.PI + 0.12);
        arc(k, 0.034, 0.066, a + 0.19, a - 0.19, LIT.good, 'arm' + (i + 1), { steps: 4, level: 0.85 });
        arc(k, 0.0705, 0.0745, a + 0.22, a - 0.22, LIT.good, 'arm' + (i + 1), { steps: 5, level: 1 });
      }
      arc(k, 0.0815, 0.0822, A - 0.02, B + 0.02, HUE, 'panel', { steps: 32, gap: 0, level: 0.7 });
      arc(k, 0.0245, 0.0252, A, B, HUE, 'panel', { steps: 20, gap: 0, level: 0.7 });
      (e < 0 ? [['shield', LIT.cool], ['shieldLow', LIT.bad], ['ion', LIT.cool]] : [['hull', LIT.bad], ['fire', LIT.bad], ['power', LIT.good]]).forEach(([name, h], i) => k.at((i - 1) * 0.036, -0.033, 0, () => { arc(k, 0, 0.0078, 0, TURN, h, name, { steps: 6, gap: 0, level: 1.1 }); }));
    });
  }));
  // ---- what moves: the globes. Each rolls in its cup under his palm
  const globe = e => k.at(e * GLOBE[0], GLOBE[1] + 0.024, GLOBE[2], () => {
    metal(k, SHELL, () => k.ball(0.052, any, { seg: 40 }));
    metal(k, BRIGHT, () => k.lathe([[0.0525, -0.0045], [0.0538, -0.003], [0.0538, 0.003], [0.0525, 0.0045]], any, { seg: 48, sharp: 0.3 }));
    // (five hollows for his fingers)
    for (let i = 0; i < 4; i++) { const a = HALF + (i - 1.5) * 0.62; k.at(Math.cos(a) * 0.0325, 0.0395, -Math.sin(a) * 0.0325, 0, a - HALF, 0, () => k.at(0, 0, 0, -HALF - 0.68, 0, 0, () => k.lamp(0.0085, 0.019, 0.0015, HUE, 'panel', { round: true, level: 0.7 }))); }
    k.at(0, 0.0515, 0, -HALF, 0, 0, () => k.lamp(0.016, 0.016, 0.0018, e > 0 ? LIT.bad : LIT.good, e > 0 ? 'panel' : 'boost', { round: true, level: 1 }));
  });
  k.mover('stick', [GLOBE[0], GLOBE[1] + 0.024, GLOBE[2]], () => globe(1));
  k.mover('throttle', [-GLOBE[0], GLOBE[1] + 0.024, GLOBE[2]], () => globe(-1));

  // ================ the picture, and the hull it is taken from, as he would see it from here
  const mid = LENS.map(([a]) => [a, -9 + 9 * (a / 78) ** 2]);
  for (let i = 0; i < 40; i++) {
    const j = (i + 1) % 40,
      P = [LENS[i], LENS[j], mid[j], mid[i]].map(p => HULL.look(p[0], p[1], -0.012));
    k.pane(...P);
  }
  k.outer(() => {
    const h = new Clay({ most: 0.01 });
    h.egg([0, -0.88, 0.6], [3.6, 0.72, 3.6], M.SHELL, { k: 0.02 });
    skin(k, h, net({ across: [-120, [120, 2.4]], up: [-40, [2, 1.6]], from: 1.12, to: 5, out: 0.04, wrap: false }));
  });
  k.light = () => {
    lightGrown(k, glow);
    unseen(k.inside);
  };
}
