// The cabin of the Covenant's heavy craft (Cerastes, Tarasque). Made of the same metal as the Banshee (sfcabinscov.js) and shut
// like the Seraph (sfcabinscovshell.js), but built to be hit: plates in the shape of the hull's own hexagons on the walls and
// under his feet, a roof of lames that lap one over the next like the tail of a crab, a window of six corners sunk in three
// steps of armour, with two pillars through it. Fuel for the guns stands behind his elbows in jars that shine.

import { limb } from './sfcabinparts.js';
import { Clay, around as net, rounded, skin, sweep, tile, unseen } from './sfcabinsclay.js';
import { COVENANT, any, arc, bays, clear, edged, eight, metal, screens, tools, turned, warnings } from './sfcabinscov.js';
import { along, apron, around, basin, cove, even, hole, shell } from './sfcabinscovshell.js';
import { LAMP, SHEET } from './sfcockpitlook.js';
import { lightGrown } from './sfcockpitgrown.js';

const D = Math.PI / 180,
  TURN = Math.PI * 2,
  HALF = Math.PI / 2,
  lerp = (a, b, t) => a + (b - a) * t,
  plus = (a, b) => a.map((v, i) => v + b[i]);

const HULL = shell({ at: [0, -0.03, -0.1], r: [0.92, 0.62, 1.0], p: 3 }),
  SIX = [[-62, -8.5], [-26, -12.8], [26, -12.8], [62, -8.5], [77, 4], [51, 17.5], [21, 21.5], [-21, 21.5], [-51, 17.5], [-77, 4]],
  EDGE = even(rounded(SIX, 6, 60, 12), 1.7),
  DECK = -0.3, // (how high the ledges at his sides are)
  FLOOR = -0.585;
// The window's edge above and below, `a` degrees across.
const edgeAt = a => {
  const y = [];
  SIX.forEach(([x, u], i) => { const [q, w] = SIX[(i + 1) % SIX.length]; if (x !== q && (a - x) * (a - q) <= 0) y.push(lerp(u, w, (a - x) / (q - x))); });
  return [Math.min(...y), Math.max(...y)];
};
const ledge = z => 0.25 + 0.13 / (1 + Math.exp((z + 0.16) * 28));
const wallX = z => { const w = 1 - Math.min(1, Math.abs(z + 0.1)) ** 3; return 0.92 * Math.max(0, w - ((DECK + 0.03) / -0.62) ** 3) ** (1 / 3); };
const hexagon = (x, y, r, a = 0) => Array.from({ length: 6 }, (_, i) => [x + Math.cos(a + (i * TURN) / 6) * r, y + Math.sin(a + (i * TURN) / 6) * r]);

// A gauge that runs round five sides of a hexagon, `r` to its corners and `w` wide, four pieces to a side.
function sides(k, r, w, hex, name, level) {
  const s = { of: SHEET, c: [16, 8, 0].map(q => (((hex >> q) & 255) / 255) ** 2.2 + 0.02), metal: 0, rough: 0.3 },
    [u, v] = k.sheet.white,
    at = (t, q) => { const i = Math.floor(t), f = t - i, [a, b] = [(4 - i) * 60, (3 - i) * 60].map(g => g * D); return [lerp(Math.cos(a), Math.cos(b), f) * q, lerp(Math.sin(a), Math.sin(b), f) * q]; };
  for (let i = 0; i < 20; i++) {
    const [a, b] = [Math.floor(i / 4) + ((i % 4) + 0.09) / 4, Math.floor(i / 4) + ((i % 4) + 0.91) / 4 - 1e-6],
      first = k.out.count;
    for (const t of [a, b]) for (const q of [r - w, r]) { const p = at(t, q); k.v(p[0], p[1], 0, 0, 0, 1, u, v, s, (i + 0.5) / 20, LAMP[name], level); }
    k.tri(first, first + 3, first + 1);
    k.tri(first, first + 2, first + 3);
  }
}

export function heavy(k) {
  const M = COVENANT(0x3f3733, 0x1d1919, 0x8d7a63),
    { SHELL, DARK, BRIGHT, PLATE, PAD } = M,
    HUE = 0x5fe0bc,
    LIT = { on: 0xffc46a, good: 0x7ff0b8, cool: 0x62c8ff, bad: 0xff5040 },
    glow = [],
    c = new Clay({ most: 0.004 }),
    { line } = tools(k, c, M, HUE, glow),
    round = a => a * D * HULL.RR,
    // something set on the shell, `h` in from it, facing him
    put = (e, z, a, h, fn) => {
      const p = HULL.wall(e)(z, round(a), h),
        q = HULL.wall(e)(z, round(a), h + 0.01),
        n = q.map((v, i) => (v - p[i]) * 100);
      k.at(...p, 0, Math.atan2(n[0], n[2]), 0, () => k.at(0, 0, 0, -Math.asin(Math.max(-1, Math.min(1, n[1]))), 0, 0, fn));
    },
    boss = r => metal(k, BRIGHT, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[r * 1.4, -0.002], [r * 1.35, 0.002], [r * 1.15, 0.0034], [r * 0.95, 0.0016], [r * 0.85, 0.004], [r * 0.5, 0.005], [0, 0.0052]].map(([a, b]) => [a, b * (r / 0.011)]), any, { seg: 24, sharp: 0.3 })));
  // ---- the hull, the hole in it, the bulkhead and the floor
  c.form((x, y, z) => { const e = HULL.deep(x, y, z); return Math.max(e, -e - 0.07); }, SHELL, { k: 0.001 });
  c.form((x, y, z) => Math.max(0.52 - z, -HULL.deep(x, y, z) - 0.07), DARK, { k: 0.03 });
  c.form((x, y, z) => Math.max(y - FLOOR + 0.002, -HULL.deep(x, y, z) - 0.07), DARK, { k: 0.03 });
  const six = hole(SIX);
  c.form((x, y, z) => Math.max(six(x, y, z) - 0.006, Math.abs(HULL.deep(x, y, z)) - 0.16), null, { k: 0.01, cut: true });
  // ---- a ledge at each side, wide in front where his hands work and narrow behind
  // (its side draws back below the edge: the metal in front of it, apron(), is what is seen)
  c.form((x, y, z) => Math.max((wallX(z) - ledge(z) + 0.014 + Math.max(0, Math.min(0.09, (DECK - y) * 0.9)) - Math.abs(x)) * 0.7, y - DECK - 0.002, -HULL.deep(x, y, z) - 0.06, -0.74 - z), SHELL, { k: 0.015 });
  basin(k, M, HULL, FLOOR, -0.4);
  k.both(e => cove(k, M, HULL, e, DECK, -0.8, 0.5));
  k.both(e => apron(k, M, e, z => wallX(z) - ledge(z), DECK, FLOOR));
  // ---- what carries the screens
  c.block([0, -0.21, -0.65], [0.31, 0.11, 0.055], 0.03, SHELL, { k: 0.05 });
  c.rope([-0.74, -0.56, -0.4, -0.22, 0, 0.22, 0.4, 0.56, 0.74].map(x => [x, -0.178 - 0.05 * x * x, -0.635 - 0.3 * x * x * (1.5 - Math.abs(x))]), 0.076, SHELL, { k: 0.05 });
  c.block([0, -0.42, -0.72], [0.36, 0.2, 0.06], 0.03, DARK, { k: 0.04 });
  bays(c, DARK);
  const POD = [-0.12, 0.66],
    pod = (e, p) => plus([e * 0.392, -0.152, -0.462], turned(p, POD[0], -e * POD[1]));
  k.both(e => c.rope([[e * 0.62, -0.34, -0.56], [e * 0.54, -0.25, -0.56], pod(e, [e * 0.01, -0.02, -0.085]), pod(e, [0, 0, -0.058])], [0.09, 0.07, 0.05, 0.036], SHELL, { k: 0.03 }));
  // ---- last, what must stay clear
  const EYE = [-0.292, -0.026, -0.5],
    [erx, ery] = [-0.06, 0.48];
  c.rope([[-0.31, -0.13, -0.61], [-0.29, -0.085, -0.58], plus(EYE, turned([0, -0.02, -0.05], erx, ery))], [0.05, 0.036, 0.036], SHELL, { k: 0.02 });
  clear(c, DARK);
  skin(k, c, net({ out: 0.016, across: [-180, [-150, 9], [-108, 4.5], [-50, 2.2], [50, 1.2], [108, 2.2], [150, 4.5], [180, 9]] }));

  // ================ what is finer than the net
  // ---- the window's armour, in three steps, a line of light in the last
  around(k, HULL, EDGE, [
    [0.16, -0.004, DARK], [0.159, 0.012, SHELL], [0.154, 0.0175, BRIGHT], [0.148, 0.019, SHELL], [0.113, 0.021, SHELL], [0.109, 0.0195, BRIGHT], [0.106, 0.014, DARK], [0.105, 0.008, DARK],
    [0.1, 0.008, DARK], [0.0995, 0.032, SHELL], [0.095, 0.0385, BRIGHT], [0.089, 0.0405, SHELL], [0.061, 0.043, SHELL], [0.057, 0.0415, BRIGHT], [0.0545, 0.036, DARK], [0.054, 0.028, DARK],
    [0.04, 0.028, DARK], [0.0395, 0.051, SHELL], [0.036, 0.057, BRIGHT], [0.03, 0.059, SHELL], [0.008, 0.055, SHELL], [0.003, 0.051, BRIGHT], [0, 0.043, BRIGHT], [-0.002, 0.02, DARK], [-0.002, -0.08, DARK]
  ]);
  const n = EDGE.length,
    near = (a, u) => EDGE.reduce((b, p, i) => (Math.hypot(p[0] - a, p[1] - u) < Math.hypot(EDGE[b][0] - a, EDGE[b][1] - u) ? i : b), 0),
    [i0, i1] = [near(70, 7), near(-70, 7)];
  line(along(HULL, EDGE, 0.047, 0.0325, i0, i1 < i0 ? i1 + n : i1), 0.0065, { level: 1.4, strong: 0.001 });
  // ---- two pillars through it, that lean in towards the top
  k.both(e => {
    const S = 14,
      P = Array.from({ length: S + 1 }, (_, i) => { const t = i / S, a = lerp(39, 31.5, t), [lo, hi] = edgeAt(a); return [a, lerp(lo - 1.5, hi + 1.5, t), 1 + 0.9 * Math.abs(2 * t - 1) ** 6]; }),
      rows = [[-0.03, -0.05, DARK], [-0.03, 0.006, SHELL], [-0.0285, 0.0225, SHELL], [-0.025, 0.028, BRIGHT], [-0.0205, 0.0295, SHELL], [-0.0065, 0.031, SHELL], [-0.0045, 0.0295, BRIGHT], [-0.0036, 0.022, DARK], [0.0036, 0.022, DARK], [0.0045, 0.0295, BRIGHT], [0.0065, 0.031, SHELL], [0.0205, 0.0295, SHELL], [0.025, 0.028, BRIGHT], [0.0285, 0.0225, SHELL], [0.03, 0.006, SHELL], [0.03, -0.05, DARK]],
      far = Math.hypot(...HULL.look(35, 5)) * D;
    sweep(k, S + 1, i => { const [a, u, w] = P[i]; return rows.map(([g, h, m]) => [...HULL.look(e * a + (g * w) / far, u, h), m]); }, { closed: false });
    const l = P.slice(2, 8).map(([a, u]) => HULL.look(e * a, u, 0.0235));
    k.ribbon(l, 0.0035, 0.002, HUE, 'panel', 1.1);
  });
  // ---- the roof: lames, each lying over the tail of the one in front of it, light under the lip of every other
  const LAME = [[-0.735, 47], [-0.49, 32], [-0.235, 19], [0.02, 19], [0.275, 19]];
  LAME.forEach(([z0, from], i) => {
    const S = 44,
      row = [[0, -0.006, DARK], [0, 0.026, SHELL], [0.0035, 0.0335, BRIGHT], [0.009, 0.037, BRIGHT], [0.015, 0.0375, SHELL], [0.03, 0.036, SHELL], [0.034, 0.0325, DARK], [0.039, 0.0325, DARK], [0.043, 0.0352, i % 2 ? PLATE : SHELL], [0.16, 0.026, i % 2 ? PLATE : SHELL], [0.27, 0.014, i % 2 ? PLATE : SHELL], [0.275, -0.006, DARK]];
    sweep(k, S + 1, j => {
      const t = j / S,
        a = lerp(from, 180 - from, t),
        w = Math.min(1, Math.min(t, 1 - t) * 26) ** 0.5,
        // (its lip is drawn forward to a blunt point over his head)
        q = -0.05 * Math.max(0, 1 - Math.abs(t - 0.5) * 3.2) ** 2;
      return row.map(([z, h, m]) => [...HULL.wall(1)(z0 + z + q * (1 - z / 0.275), round(a), h * w - (1 - w) * 0.004), m]);
    }, { closed: false });
    if (i % 2) line(Array.from({ length: 23 }, (_, j) => { const t = lerp(0.1, 0.9, j / 22), q = -0.05 * Math.max(0, 1 - Math.abs(t - 0.5) * 3.2) ** 2; return HULL.wall(1)(z0 + q - 0.0045, round(lerp(180 - from, from, t)), 0.0245); }), 0.0042, { off: 0.02, strong: 0.0009, level: 1.2 });
    k.both(e => { for (const a of [62, 79]) put(e, z0 + 0.135, a, 0.0285, () => boss(0.0085)); });
  });
  // ---- the walls: hexagons, as on the hull outside; some are padded, some chased
  const R = 0.098,
    P2 = R * 1.075;
  k.both(e => {
    const on = HULL.wall(e);
    for (let i = -6; i < 6; i++) for (let j = -3; j < 4; j++) {
      const z = 0.05 + i * 1.5 * P2,
        v = round(-1.2) + (j + (i & 1 ? 0.5 : 0)) * Math.sqrt(3) * P2,
        p = on(z, v, 0);
      if (z > 0.46 || v > round(17) - R * 0.2 || v < round(-24) || six(...p) < 0.158 + R * 0.93) continue;
      const kind = (i * 5 + j * 3 + 40) % 4,
        H = hexagon(z, v, R),
        S = hexagon(z, v, R * 0.8);
      tile(k, on, rounded(H, 0.012, 0.05, 3), edged(M, SHELL, 0.014), { rings: 2 });
      if (kind === 1) tile(k, on, rounded(S, 0.01, 0.05, 3), [[0, 0.01, DARK], [0.0005, 0.017, PAD], [0.004, 0.0225, PAD], [0.011, 0.0255, PAD]], { rings: 2, dome: 0.004 });
      else tile(k, on, rounded(S, 0.01, 0.05, 3), [[0, 0.009, DARK], [0, 0.0168, SHELL], [0.0009, 0.0179, BRIGHT], [0.0018, 0.0182, kind === 3 ? SHELL : PLATE], [0.004, 0.0182, kind === 3 ? SHELL : PLATE]], { rings: 2 });
      if (kind === 3) put(e, z, v / D / HULL.RR, 0.0182, () => boss(0.013));
    }
    // ---- the top of the ledge, a plate with light along the edge towards him
    const top = (z, d, h) => [e * (wallX(z) - d), DECK + h, z],
      up = () => [0, 1, 0],
      Z = Array.from({ length: 23 }, (_, i) => -0.62 + i * 0.05);
    tile(k, top, rounded([...Z.map(z => [z, -0.004]), ...Z.slice().reverse().map(z => [z, ledge(z) - 0.034])], 0.015, 0.05, 2), edged(M, SHELL, 0.012), { rings: 1, face: up });
    const inner = Z.slice(1, -1).map(z => top(z, ledge(z) - 0.02, 0.0045));
    line(e > 0 ? inner : inner.reverse(), 0.0042, { off: 0, strong: 0.0008 });
    // ---- the jars
    for (const [i, z] of [[0, -0.03], [1, 0.19]]) {
      const x = e * (wallX(z) - 0.13);
      k.at(x, DECK + 0.012, z, () => {
        metal(k, SHELL, () => k.lathe([[0.098, -0.006], [0.0975, 0.008], [0.093, 0.0135], [0.083, 0.0145], [0.08, 0.012]], any, { seg: 44, sharp: 0.2 }));
        metal(k, DARK, () => k.lathe([[0.0705, 0.0], [0.0705, 0.16]], any, { seg: 32, sharp: 0.2 }));
        for (const [a, b] of [[0.012, 0.04], [0.112, 0.15]]) metal(k, SHELL, () => k.lathe([[0.072, a], [0.0795, a + 0.004], [0.081, a + 0.01], [0.081, b - 0.01], [0.0795, b - 0.004], [0.072, b]], any, { seg: 44, sharp: 0.2 }));
        for (const y of [0.044, 0.108]) metal(k, BRIGHT, () => k.lathe([[0.071, y - 0.0025], [0.0775, y - 0.002], [0.0785, y], [0.0775, y + 0.002], [0.071, y + 0.0025]], any, { seg: 44, sharp: 0.2 }));
        metal(k, SHELL, () => k.lathe([[0.0765, 0.149], [0.0778, 0.1535], [0.0772, 0.159], [0.0745, 0.1655], [0.0695, 0.1715], [0.0625, 0.177], [0.054, 0.1815], [0.0445, 0.1848], [0.034, 0.187], [0.032, 0.196], [0.027, 0.2], [0, 0.2]], any, { seg: 44, sharp: 0.3 }));
        metal(k, BRIGHT, () => k.lathe([[0.0345, 0.185], [0.0365, 0.1885], [0.0345, 0.192], [0.031, 0.193]], any, { seg: 36, sharp: 0.2 }));
        // (the fuel, seen through slots between six staves)
        for (let q = 0; q < 18; q++) k.at(0, 0, 0, 0, (q * TURN) / 18, 0, () => k.at(0, 0.076, 0.0708, () => (q % 3 ? k.lamp(0.014, 0.052, 0.003, HUE, 'panel', { level: 1.5 }) : metal(k, SHELL, () => k.box(0.012, 0.062, 0.016, any, 0.003)))));
        k.at(0, 0.2, 0, -HALF, 0, 0, () => k.lamp(0.026, 0.026, 0.002, LIT.on, 'heat', { round: true, level: 1.1 }));
      });
      glow.push([x * 0.86, DECK + 0.09, z - 0.05, 0.0014]);
      // (what it feeds: a pipe into the wall)
      metal(k, BRIGHT, () => limb(k, [[x + e * 0.02, DECK + 0.18, z + 0.02], [x + e * 0.07, DECK + 0.22, z + 0.03 + i * 0.01], [x + e * 0.15, DECK + 0.21, z + 0.04], [x + e * 0.2, DECK + 0.18, z + 0.045]], [0.012, 0.012, 0.012, 0.012], any, { seg: 14, steps: 5 }));
    }
  });
  // ---- the bulkhead: a hoop, and two leaves of a door that meet in a zigzag of three plates
  sweep(k, 90, i => [[0.44, -0.002, SHELL], [0.443, 0.03, SHELL], [0.449, 0.038, BRIGHT], [0.457, 0.041, SHELL], [0.49, 0.043, SHELL], [0.498, 0.04, BRIGHT], [0.503, 0.03, SHELL], [0.504, 0.01, DARK], [0.508, 0.01, DARK], [0.51, 0.03, SHELL], [0.51, 0.2, SHELL]].map(([z, h, m]) => [...HULL.wall(1)(z, i * 4 * D * HULL.RR, h), m]));
  k.both(e => {
    const on = (u, v, h) => [e * u, v, 0.515 - h],
      face = () => [0, 0, -1];
    tile(k, on, rounded([[0.012, -0.58], [0.4, -0.56], [0.7, -0.4], [0.76, 0.1], [0.6, 0.4], [0.3, 0.5], [0.012, 0.52]], 0.05), [[0, -0.02, DARK], [0, 0.018, SHELL], [0.0012, 0.0205, BRIGHT], [0.0035, 0.0215, BRIGHT], [0.0075, 0.0215, SHELL]], { rings: 3, face });
    for (const [a, b] of [[-0.5, -0.27], [-0.24, 0.05], [0.08, 0.34]]) tile(k, on, rounded([[0.05, a], [0.52, a + 0.02], [0.6, (a + b) / 2], [0.52, b - 0.02], [0.05, b]], 0.02), [[0, 0.015, DARK], [0, 0.024, SHELL], [0.0009, 0.0249, BRIGHT], [0.0018, 0.0252, PLATE], [0.004, 0.0252, PLATE]], { rings: 2, face });
  });
  // ---- under the screens: a plate each side of a grille whose slots shine
  k.both(e => {
    const on = (x, y, h) => [e * x, y, -0.6585 + h],
      face = () => [0, 0, 1];
    tile(k, on, rounded([[0.135, -0.285], [0.33, -0.285], [0.345, -0.42], [0.29, -0.565], [0.135, -0.565]], 0.02, 0.05), edged(M, SHELL, 0.018), { rings: 2, face });
    tile(k, on, rounded([[0.153, -0.303], [0.314, -0.303], [0.327, -0.417], [0.278, -0.547], [0.153, -0.547]], 0.012, 0.05), [[0, 0.013, DARK], [0, 0.0208, SHELL], [0.0009, 0.0219, BRIGHT], [0.0018, 0.0222, PLATE], [0.004, 0.0222, PLATE]], { rings: 2, face });
  });
  metal(k, DARK, () => k.at(0, -0.43, -0.665, () => k.box(0.276, 0.31, 0.014, any, 0.002)));
  for (let i = 0; i < 6; i++) k.at(0, -0.31 - i * 0.047, -0.648 + i * 0.002, -0.25, 0, 0, () => {
    metal(k, SHELL, () => k.box(0.236 - i * 0.004, 0.026, 0.03, any, 0.004));
    if (i < 5) k.at(0, -0.0245, -0.0245, 0.25, 0, 0, () => k.lamp(0.2 - i * 0.004, 0.0085, 0.004, HUE, 'panel', { level: 0.75 }));
  });
  glow.push([-0.06, -0.42, -0.6, 0.0014], [0.06, -0.42, -0.6, 0.0014], [0, -0.54, -0.6, 0.001]);
  // ---- the floor: the same hexagons, ribbed where he sets his feet
  for (let i = -3; i <= 3; i++) for (let j = 0; j < 5; j++) {
    const x = i * 1.5 * P2,
      z = -0.62 + (j + (i & 1 ? 0.5 : 0)) * Math.sqrt(3) * P2;
    if (z > 0.1) continue;
    const on = (u, v, h) => [u, FLOOR + h, v],
      face = () => [0, 1, 0],
      grip = Math.abs(i) === 1 || Math.abs(i) === 2;
    tile(k, on, rounded(hexagon(x, z, R), 0.012, 0.05, 3), edged(M, SHELL, 0.008), { rings: 1, face });
    tile(k, on, rounded(hexagon(x, z, R * 0.82), 0.01, 0.05, 3), grip ? [[0, 0.004, DARK], [0.0005, 0.0095, PAD], [0.004, 0.0125, PAD], [0.01, 0.0135, PAD]] : [[0, 0.003, DARK], [0, 0.0105, SHELL], [0.0009, 0.0113, BRIGHT], [0.0018, 0.0116, PLATE], [0.004, 0.0116, PLATE]], { rings: 1, face });
  }
  // (rolls of padding for his knees, under the ledges)
  k.both(e => metal(k, PAD, () => limb(k, [[0.44, -0.4, -0.6], [0.425, -0.39, -0.52], [0.425, -0.39, -0.3], [0.5, -0.39, -0.08], [0.56, -0.39, 0.16]].map(p => [p[0] * e, p[1], p[2]]), [0.03, 0.055, 0.058, 0.055, 0.03], any, { seg: 32, steps: 6, close: 'roll' })));
  // ---- the hood over the screens: a straight brow, broken back at each end as the window is
  const BROW = [];
  for (let i = -32; i <= 32; i++) { const x = i * 0.02, a = Math.max(0, Math.abs(x) - 0.25), b = Math.sqrt(a * a + 0.0009) - 0.03; BROW.push([x, -0.0868 - 0.34 * (a ? b : 0), -0.509 - 0.42 * (a ? b : 0) - 0.1 * x * x]); }
  sweep(k, BROW.length, i => {
    const [x, y, z] = BROW[i],
      q = Math.max(0, Math.min(1, (Math.abs(x) - 0.24) / 0.02)) * 0.032;
    return [[-0.004, -0.13, SHELL], [0.008, -0.07, SHELL], [0.0085, -0.034, SHELL], [0.0135, -0.031, BRIGHT], [0.0165, -0.027, SHELL], [0.0165, -0.006, SHELL], [0.0148, 0.001, BRIGHT], [0.0112, 0.0044, BRIGHT], [0.0066, 0.0056, SHELL], [-0.0062 - q * 0.9, 0.0052, SHELL], [-0.0078 - q, 0.0035, BRIGHT], [-0.0088 - q, 0.001, DARK], [-0.0088 - q, -0.06, DARK]].map(([u, w, m]) => [x, y + u - (u > 0 ? q * 0.3 : 0), z + w, m]);
  }, { closed: false, face: () => [0, 0.6, 1] });
  screens(k, M, HUE);
  glow.push([-0.163, -0.236, -0.51, 0.0006], [0, -0.236, -0.515, 0.0006], [0.163, -0.236, -0.51, 0.0006]);
  warnings(k, M, LIT, eight(0.0535, 0.0205, 0.0062));
  // ---- the sight: a square picture in a block of armour, its corners cut off
  k.at(...EYE, erx, ery, 0, () => {
    k.scopeScreen(0.098, false);
    metal(k, SHELL, () => k.at(0, 0, 0.0015, () => k.prism(eight(0.142, 0.142, 0.03), 0.032, any, 0.003, { holes: [eight(0.1115, 0.1115, 0.012)] })));
    metal(k, BRIGHT, () => k.at(0, 0, 0.0025, () => k.prism(eight(0.1105, 0.1105, 0.0115), 0.012, any, 0.0012, { holes: [eight(0.1002, 0.1002, 0.005)] })));
    metal(k, DARK, () => k.at(0, 0, -0.018, () => k.prism(eight(0.13, 0.13, 0.02), 0.012, any, 0.001)));
    for (const e of [-1, 1]) k.at(e * 0.0665, 0, 0.004, () => {
      metal(k, SHELL, () => k.prism(e > 0 ? [[-0.004, -0.044], [0.012, -0.031], [0.0165, 0], [0.012, 0.031], [-0.004, 0.044]] : [[0.004, 0.044], [-0.012, 0.031], [-0.0165, 0], [-0.012, -0.031], [0.004, -0.044]], 0.036, any, 0.003));
      k.at(e * 0.004, 0, 0.0006, () => k.lamp(0.0035, 0.034, 0.0015, HUE, 'panel', { level: 1.3 }));
    });
    for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) k.at(x * 0.0445, y * 0.0633, 0.0022, () => boss(0.0034));
  });
  glow.push([...plus(EYE, turned([0, 0, 0.03], erx, ery)), 0.0004]);
  // ---- the dials: hexagons too. The left one runs round its own sides; in the right one six cells stand for what is aboard
  k.both(e => k.at(...pod(e, [0, 0, 0]), POD[0], -e * POD[1], 0, () => {
    const H = r => rounded(hexagon(0, 0, r), r * 0.12, 1, 3);
    metal(k, SHELL, () => k.at(0, 0, -0.002, () => k.prism(H(0.112), 0.034, any, 0.003, { holes: [H(0.0965)] })));
    metal(k, BRIGHT, () => k.at(0, 0, 0.007, () => k.prism(H(0.101), 0.01, any, 0.0016, { holes: [H(0.0938)] })));
    metal(k, DARK, () => k.at(0, 0, -0.014, () => k.prism(H(0.106), 0.012, any, 0.001)));
    for (let i = 0; i < 6; i++) k.at(Math.cos(i * 60 * D) * 0.1035, Math.sin(i * 60 * D) * 0.1035, -0.0013, () => boss(0.003));
    glow.push([...pod(e, [0, 0, 0.03]), 0.0014]);
    k.at(0, 0, -0.0045, () => {
      if (e < 0) {
        [['shield', LIT.cool], ['hullLeft', LIT.good], ['thrust', LIT.on], ['heatNow', LIT.bad]].forEach(([name, h], i) => sides(k, 0.0865 - i * 0.0125, 0.0072, h, name, 0.95));
        [['shield', LIT.cool, -0.0235], ['shieldLow', LIT.bad, 0], ['ion', LIT.cool, 0.0235]].forEach(([name, h, x]) => k.at(x, -0.061, 0, () => arc(k, 0, 0.0088, 0, TURN, h, name, { steps: 6, gap: 0, level: 1.2 })));
        k.at(0, 0, 0.0005, () => arc(k, 0.022, 0.0235, 0, TURN, HUE, 'panel', { steps: 6, gap: 0, level: 0.8 }));
        metal(k, BRIGHT, () => k.at(0, 0, 0.002, () => k.prism(hexagon(0, 0, 0.0155), 0.012, any, 0.002)));
      } else {
        for (let i = 0; i < 6; i++) k.at(Math.cos((90 - i * 60) * D) * 0.0515, Math.sin((90 - i * 60) * D) * 0.0515, 0, () => {
          arc(k, 0, 0.0195, 0, TURN, LIT.good, 'arm' + (i + 1), { steps: 6, gap: 0, level: 0.85 });
          arc(k, 0.0225, 0.0242, 0, TURN, LIT.good, 'arm' + (i + 1), { steps: 6, gap: 0, level: 1 });
        });
        [['hull', LIT.bad], ['fire', LIT.bad], ['power', LIT.good]].forEach(([name, h], i) => k.at(Math.cos((90 + i * 120) * D) * 0.0125, Math.sin((90 + i * 120) * D) * 0.0125, 0, () => arc(k, 0, 0.0082, HALF, HALF + TURN, h, name, { steps: 6, gap: 0, level: 1.1 })));
      }
      k.at(0, 0, 0, () => arc(k, 0.0905, 0.0912, 0, TURN, HUE, 'panel', { steps: 6, gap: 0, level: 0.7 }));
    });
  }));
  // ---- on the ledges in front: at his left the slide that opens the drives, at his right seven cells to press
  k.at(-0.485, DECK + 0.012, -0.33, 0, -0.1, 0, () => {
    const on = (x, z, h) => [x, h, z],
      face = () => [0, 1, 0];
    tile(k, on, rounded([[-0.052, -0.13], [0.052, -0.13], [0.052, 0.13], [-0.052, 0.13]], 0.02, 0.05), edged(M, SHELL, 0.008), { rings: 1, face });
    tile(k, on, rounded([[-0.016, -0.108], [0.016, -0.108], [0.016, 0.108], [-0.016, 0.108]], 0.0155, 0.05), [[0, 0.0078, BRIGHT], [0.0008, 0.0098, BRIGHT], [0.0028, 0.0098, BRIGHT], [0.004, 0.0082, DARK]], { rings: 1, face });
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) k.at(s * 0.034, 0.0084, -0.09 + i * 0.0225, -HALF, 0, 0, () => k.lamp(0.016, i % 4 ? 0.0022 : 0.0045, 0.0012, HUE, 'panel', { level: 0.8 }));
  });
  k.at(0.485, DECK + 0.012, -0.33, 0, 0.1, 0, () => {
    const on = (x, z, h) => [x, h, z],
      face = () => [0, 1, 0],
      names = ['power', 'comms', 'panel', 'droid', 'alt', 'fire', 'panel'];
    tile(k, on, rounded(hexagon(0, 0, 0.095, HALF), 0.012, 0.05), edged(M, SHELL, 0.008), { rings: 1, face });
    for (let i = 0; i < 7; i++) {
      const [x, z] = i ? [Math.cos((i * TURN) / 6) * 0.05, Math.sin((i * TURN) / 6) * 0.05] : [0, 0];
      tile(k, on, rounded(hexagon(x, z, 0.0265, HALF), 0.004, 0.05, 2), [[0, 0.006, DARK], [0, 0.0125, SHELL], [0.0008, 0.0142, BRIGHT], [0.002, 0.0148, BRIGHT], [0.0042, 0.0135, DARK]], { rings: 1, face });
      k.at(x, 0.0137, z, -HALF, 0, HALF, () => arc(k, 0, 0.019, 0, TURN, [LIT.good, LIT.cool, HUE, LIT.on, LIT.cool, LIT.bad, HUE][i], names[i], { steps: 6, gap: 0, level: 0.8 }));
    }
  });
  // ---- what moves: a yoke like two horns on a column out of the floor, and the slide's grip
  // (its foot stands still, with the column free in it)
  metal(k, SHELL, () => k.at(0, FLOOR + 0.008, -0.4, () => k.lathe([[0.075, 0], [0.074, 0.012], [0.066, 0.02], [0.05, 0.028], [0.0455, 0.026], [0.0455, 0.002]], any, { seg: 40, sharp: 0.3 })));
  k.mover('stick', [0, FLOOR, -0.4], () => {
    // (a ball in the foot's ring, that it turns on)
    metal(k, PAD, () => k.at(0, FLOOR, -0.4, () => k.ball(0.0452, any, { seg: 32 })));
    metal(k, SHELL, () => k.at(0, FLOOR + 0.008, -0.4, () => k.lathe([[0.034, 0.012], [0.036, 0.05], [0.033, 0.1], [0.0335, 0.15], [0.041, 0.168], [0.043, 0.182], [0.036, 0.193], [0.018, 0.199], [0, 0.2]], any, { seg: 40, sharp: 0.3 })));
    for (const y of [0.066, 0.079, 0.092]) metal(k, BRIGHT, () => k.at(0, FLOOR + y, -0.4, () => k.lathe([[0.033, -0.003], [0.0375, -0.002], [0.0375, 0.002], [0.033, 0.003]], any, { seg: 32, sharp: 0.2 })));
    const Y = FLOOR + 0.182;
    for (const e of [-1, 1]) {
      const p = l => l.map(([x, y, z]) => [x * e, Y + y, -0.4 + z]);
      metal(k, SHELL, () => limb(k, p([[0.01, 0, 0], [0.05, -0.004, 0.004], [0.085, 0.004, 0.006], [0.104, 0.022, 0.006]]), [0.024, 0.0205, 0.0185, 0.0185], any, { seg: 20, steps: 6 }));
      metal(k, PAD, () => limb(k, p([[0.103, 0.02, 0.006], [0.112, 0.045, 0.004], [0.113, 0.075, -0.004], [0.106, 0.1, -0.012]]), [0.0195, 0.0225, 0.022, 0.0185], any, { seg: 24, steps: 6 }));
      metal(k, SHELL, () => limb(k, p([[0.1068, 0.098, -0.0112], [0.103, 0.11, -0.016], [0.096, 0.122, -0.0215]]), [0.021, 0.0215, 0.014], any, { seg: 24, steps: 5, close: 'roll' }));
      k.at(e * 0.1, Y + 0.121, -0.4 - 0.0165, -1.15, 0, e * 0.45, () => k.lamp(0.012, 0.012, 0.0026, e > 0 ? LIT.bad : LIT.on, 'panel', { round: true, level: 0.9 }));
    }
  }, false, 0.75);
  k.mover('throttle', [-0.485, DECK + 0.02, -0.33], () => k.at(-0.485, DECK + 0.018, -0.33, 0, -0.1, 0, () => {
    metal(k, SHELL, () => limb(k, [[0, -0.004, 0], [0, 0.03, -0.004], [0, 0.05, -0.006]], [0.012, 0.0105, 0.013], any, { seg: 18, steps: 5 }));
    metal(k, PAD, () => limb(k, [[-0.041, 0.052, -0.004], [-0.02, 0.056, -0.007], [0.02, 0.056, -0.007], [0.041, 0.052, -0.004]], [0.0165, 0.019, 0.019, 0.0165], any, { seg: 24, steps: 6, close: 'roll' }));
    for (const e of [-1, 1]) {
      metal(k, BRIGHT, () => k.at(e * 0.0405, 0.052, -0.004, 0, 0, -e * (HALF - 0.12), () => k.lathe([[0.016, -0.002], [0.0195, 0], [0.0195, 0.005], [0.015, 0.0085], [0, 0.009]], any, { seg: 28, sharp: 0.3 })));
    }
    k.at(0, 0.0745, -0.007, -HALF, 0, 0, () => k.lamp(0.02, 0.012, 0.002, LIT.good, 'boost', { round: true, level: 1.1 }));
  }));

  // ================ the glass, and the craft outside: its prow, and a great wing of shell on either hand
  const across = 26;
  for (let i = 0; i < across; i++) for (let j = 0; j < 3; j++) {
    const at = (u, v) => { const a = lerp(-76.8, 76.8, u / across), [lo, hi] = edgeAt(a); return HULL.look(a, lerp(lo, hi, v / 3), -0.012); };
    k.pane(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
  }
  k.outer(() => {
    const NIGHT = COVENANT(0x1d1b36, 0x121122, 0x6a6a70),
      h = new Clay({ most: 0.01 });
    h.rope([[0, -1.0, 0.6], [0, -0.95, -0.8], [0, -1.0, -1.9], [0, -1.15, -2.6]], [0.75, 0.62, 0.42, 0.12], NIGHT.SHELL, { k: 0.1 });
    k.both(e => {
      h.rope([[2.4, -1.35, 2.6], [4.2, -1.1, 1.2], [4.9, -1.1, -1.2], [4.3, -1.25, -3.2], [3.4, -1.35, -4.4]].map(p => [p[0] * e, p[1], p[2]]), [0.5, 0.72, 0.7, 0.42, 0.08], NIGHT.PLATE, { k: 0.08 });
      h.rope([[4.1, -0.42, 1.2], [4.75, -0.42, -1.1], [4.2, -0.86, -3.0]].map(p => [p[0] * e, p[1], p[2]]), [0.09, 0.1, 0.05], NIGHT.BRIGHT, { k: 0.02 });
    });
    skin(k, h, net({ across: [-125, [125, 2]], up: [-46, [2, 1.6]], from: 1.12, to: 6.5, out: 0.036, wrap: false }));
  });
  k.light = () => {
    lightGrown(k, glow);
    unseen(k.inside);
  };
}
