// The living ships' cabins (sfcockpitcabins.js has the table). These were grown and not built: no plate, bolt or seam in them.

import { caution, HALF, limb, loft, materials, screens, smooth, wall } from './sfcabinparts.js';
import { paint, soft } from './sfcockpitkit.js';

const TURN = Math.PI * 2,
  m = (e, p) => [e * p[0], p[1], p[2]];

// A smooth lumpiness from -1 to 1, the same for the same place each time.
const hash = (x, y, z) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return (n - Math.floor(n)) * 2 - 1;
  },
  lumps = p => {
    const i = p.map(Math.floor),
      f = p.map((v, q) => { const t = v - i[q]; return t * t * (3 - 2 * t); }),
      at = (a, b, c) => hash(i[0] + a, i[1] + b, i[2] + c),
      mix = (a, b, t) => a + (b - a) * t;
    return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), f[0]), mix(at(0, 1, 0), at(1, 1, 0), f[0]), f[1]), mix(mix(at(0, 0, 1), at(1, 0, 1), f[0]), mix(at(0, 1, 1), at(1, 1, 1), f[0]), f[1]), f[2]);
  };

// The hollow the pilot is in. `rows`, front to back: [z, half its width, top, bottom]. `eyes` are the windows grown in its
// sides, on both: { t: which row it is at (2.5 is between two), a: how high round (radians), rt, ra: half its size }. Returns
// `on(t, a, in)`, a place on the wall.
function hollow(k, rows, wallM, rimM, { lump = 0.02, size = 6, eyes = [], n = 80, per = 10, veinM = null } = {}) {
  const last = rows.length - 1,
    cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t),
    row = t => {
      const i = Math.min(last - 1, Math.floor(t)),
        r = j => rows[Math.max(0, Math.min(last, i + j))];
      return rows[0].map((_, q) => cr(r(-1)[q], r(0)[q], r(1)[q], r(2)[q], t - i));
    },
    on = (t, a, inward = 0) => {
      const [z, w, top, low] = row(t),
        c = Math.cos(a),
        s = Math.sin(a),
        x = w * Math.sign(c) * Math.abs(c) ** 0.92,
        y = (top + low) / 2 + ((top - low) / 2) * Math.sign(s) * Math.abs(s) ** 0.92,
        // (the same lumps on both sides: what is laid on the right wall and mirrored lies on the left one too)
        g = Math.abs(x) * size,
        f = 1 - inward + (lump * Math.min(1, t * 1.6) * lumps([g, y * size, z * size]) + lump * 0.4 * lumps([g * 2.7, y * size * 2.7 + 9, z * size * 2.7])) / Math.hypot(w, top);
      return [x * f, (top + low) / 2 + (y - (top + low) / 2) * f, z];
    },
    // (the left side's eyes are the right side's, seen in a mirror)
    looks = (t, a, f = 1) => eyes.find(e => {
      const b = Math.atan2(Math.sin(a), Math.abs(Math.cos(a)));
      return Math.hypot((t - e.t) / e.rt, (b - e.a) / e.ra) < f;
    }),
    // (a corner of the wall that lies near an eye's edge is drawn on to it, so that the hole is round and not a stair)
    edge = (t, a) => {
      const c = Math.cos(a),
        b = Math.atan2(Math.sin(a), Math.abs(c));
      for (const e of eyes) {
        const d = Math.hypot((t - e.t) / e.rt, (b - e.a) / e.ra);
        if (Math.abs(d - 1) > 0.71 * Math.max(1 / per / e.rt, TURN / n / e.ra)) continue;
        const v = e.a + (b - e.a) / d;
        return [e.t + (t - e.t) / d, c < 0 ? Math.PI - v : v];
      }
      return [t, a];
    },
    N = last * per,
    at = (j, i) => (j % N ? edge(j / per, ((i + 0.5) / n) * TURN) : [j / per, ((i + 0.5) / n) * TURN]),
    R = Array.from({ length: N + 1 }, (_, j) => Array.from({ length: n }, (_, i) => on(...at(j, i)))),
    seen = (j, i) => {
      const e = looks((j + 0.5) / per, ((i + 1) / n) * TURN);
      return !!e && [[0, 0], [0, 1], [1, 0], [1, 1]].every(([u, v]) => looks(...at(j + u, i + v), 1.001) === e);
    };
  loft(k, R, wallM, { inside: true, skip: seen });
  for (let j = 0; j < N; j++) for (let i = 0; i < n; i++) if (seen(j, i)) k.pane(R[j][i], R[j][(i + 1) % n], R[j + 1][(i + 1) % n], R[j + 1][i]);
  k.pane(...R[0]);
  // the skin of a window is alive too: veins come in from its edge and thin out before they are in the pilot's way
  const c0 = R[0].reduce((a, p) => a.map((v, q) => v + p[q] / n), [0, 0, 0]),
    vein = (p, c, len, r, seed) => {
      const at = f => p.map((v, q) => v + (c[q] - v) * f + (q < 2 ? 0.022 * hash(seed, q + f * 3, 5) * Math.sin(f * 9) : 0));
      limb(k, [0, 0.35, 0.7, 1].map(f => at(f * len)), [r, r * 0.6, r * 0.4, r * 0.15], veinM || rimM, { close: 'roll', seg: 6, steps: 3, to: [0, 0, 0] });
      const f = at(len * 0.35);
      limb(k, [f, f.map((v, q) => v + (c[q] - v) * len * 0.35 + (q < 2 ? 0.05 * hash(seed, q, 11) : 0))], [r * 0.5, r * 0.12], veinM || rimM, { close: 'roll', seg: 6, steps: 3, to: [0, 0, 0] });
    };
  for (let i = 0; i < 11; i++) {
    const p = R[0][Math.floor(((-0.02 + (i / 10) * 1.04) / 2) * n + n) % n];
    vein([p[0], p[1], p[2] + 0.004], c0, 0.26 + 0.12 * Math.abs(hash(i, 2, 9)), 0.0075, i);
  }
  for (const e of eyes) k.both(q => {
    const c = m(q, on(e.t, e.a, 0));
    for (let i = 0; i < 5; i++) {
      const b = i * 1.26 + 0.5 * e.t;
      vein(m(q, on(e.t + Math.cos(b) * e.rt, e.a + Math.sin(b) * e.ra, 0.01)), c, 0.5 + 0.35 * Math.abs(hash(i, 4, e.a * 9)), 0.007, i + 20);
    }
  });
  const back = R[N],
    mid = [0, 1, 2].map(q => back.reduce((a, p) => a + p[q] / n, 0));
  for (let i = 0; i < n; i++) wall(k, [back[i], back[(i + 1) % n], mid, mid], wallM, [mid[0], mid[1], mid[2] - 1]);
  // a rim round every eye, thick as a thumb here and as a wrist there
  for (const e of eyes) k.both(q => {
    // (one more place at each end than goes round, so that the two ends lie in each other)
    const path = Array.from({ length: 22 }, (_, i) => { const b = ((i - 1) / 18) * TURN; return m(q, on(e.t + Math.cos(b) * e.rt * 1.02, e.a + Math.sin(b) * e.ra * 1.02, 0.02)); }),
      r = path.map((_, i) => (e.r || 0.03) * (0.85 + 0.42 * Math.abs(Math.sin(((i + 17) % 18) * 1.7 + e.t))) * ([0.3, 0.8][Math.min(i, 21 - i)] || 1));
    limb(k, path, r, rimM, { seg: 10, steps: 4, flat: 0.9, close: false, rough: e.rough || 0, to: [0, 0, 0] });
  });
  on.looks = looks;
  return on;
}

// The shelf the ship's sight lies in: three pits in one swell of flesh, its brow, and what hangs down under it.
function brood(k, s, on, { top, sag, front, half, lipR = 0.0105 }) {
  const X = Array.from({ length: 25 }, (_, i) => (i / 12 - 1) * half),
    high = x => -0.0755 - 0.012 * (x / 0.3) ** 2 * (Math.abs(x) < 0.3 ? 1 : 0) - (Math.abs(x) < 0.3 ? 0 : 0.012 - Math.min(0.022, (Math.abs(x) - 0.3) * 0.09)) - 0.004 * Math.abs(lumps([x * 14, 3, 1])),
    // (past the screens it draws back, to go in behind the two pods)
    back = x => Math.max(0, Math.min(0.055, (Math.abs(x) - 0.27) * 0.9)),
    // (it falls away behind its brow: a skin that lay along his line of sight would show as a few long streaks)
    row = f => X.map(x => { const u = x * (1 - f * (1 - front.w / half)), z = -0.5 + (front.z + 0.5) * f + 0.03 * (x / half) ** 2 * (1 - f) - back(x); return [u, Math.min(high(x) + (front.y - high(x)) * f + 0.012 * lumps([x * 9, f * 5, 7]) * Math.sin(f * Math.PI), f ? (high(x) * -z) / 0.5 - 0.012 - Math.min(0.04, Math.max(0, Math.abs(x) - 0.255) * 0.8) - (f > 0.2 ? 0.03 : 0) : 9), z]; });
  loft(k, [0, 0.12, 0.3, 0.55, 0.8, 1].map(row), top, { closed: false });
  limb(k, X.filter((_, i) => i % 2 === 0).map(x => [x, high(x) - 0.006, -0.503 + 0.03 * (x / half) ** 2 - back(x)]), X.filter((_, i) => i % 2 === 0).map(x => lipR * (0.8 + 0.35 * Math.abs(lumps([x * 11, 1, 2]))) * (1 + 12 * Math.max(0, Math.abs(x) / half - 0.78) + 60 * Math.max(0, Math.abs(x) / half - 0.78) ** 2)), sag, { seg: 14, steps: 5, flat: 0.8, to: [0, 3, 0] });
  // round the pits: the plate they are let into, uneven all the way about
  const N = 46,
    line = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * TURN,
        c = Math.cos(a),
        d = Math.sin(a);
      return [0.315 * Math.sign(c) * Math.abs(c) ** 0.42 * (1 + 0.02 * lumps([c * 4, d * 4, 5])), Math.max(-0.262, Math.min(-0.0845, -0.171 + 0.0905 * Math.sign(d) * Math.abs(d) ** 0.36 * (d < 0 ? 1 + 0.12 * lumps([c * 5, 2, 8]) : 1)))];
    });
  k.at(0, 0, -0.52, () => k.prism(line, 0.05, top, 0.004, { holes: [[-0.2425, -0.0885], [-0.0795, 0.0795], [0.0885, 0.2425]].map(([a, b]) => [[a, -0.2225], [b, -0.2225], [b, -0.0965], [a, -0.0965]]) }));
  screens(k, s, [[-0.163, -0.1625, -0.538, 0.13, 0], [0, -0.1625, -0.547, 0, 1], [0.163, -0.1625, -0.538, -0.13, 2]], { bolts: false, m: s.dark, deep: 0.02 });
  // (a lip round all three, and between them a cord on each side of the middle one: no nearer to a screen than he sees past)
  const round = [[-0.236, -0.2305], [-0.08, -0.232], [0.08, -0.2315], [0.236, -0.2305], [0.2475, -0.212], [0.249, -0.16], [0.2475, -0.105], [0.236, -0.0925], [0.08, -0.0915], [-0.08, -0.092], [-0.236, -0.0925], [-0.2475, -0.105], [-0.249, -0.16], [-0.2475, -0.212]];
  limb(k, [...round, round[0], round[1]].map(([x, y]) => [x, y, -0.512]), [...round, 0, 0].map((_, i) => (i && i < 15 ? [0.0048, 0.004, 0.0044, 0.0038][(i % 14) % 4] : 0.003)), sag, { seg: 8, steps: 4, flat: 0.8, to: [0, 0, 9] });
  for (const e of [1, -1]) limb(k, [[0.0815, -0.229, -0.514], [0.0803, -0.2, -0.512], [0.0808, -0.16, -0.512], [0.0803, -0.12, -0.512], [0.0815, -0.0915, -0.514]].map(p => m(e, p)), [0.0052, 0.0036, 0.004, 0.0036, 0.0052], sag, { seg: 8, steps: 4, flat: 0.8, to: [0, 0, 9] });
  // what is under it: a dark throat, and cords that hang into it
  wall(k, [[-0.6, -0.12, -0.6], [0.6, -0.12, -0.6], [0.5, -0.8, -0.72], [-0.5, -0.8, -0.72]], s.tub, [0, 0, 9]);
  for (let i = 0; i < 9; i++) {
    const x = -0.36 + i * 0.09 + 0.02 * hash(i, 1, 2);
    // (they are roots: down to the floor, and along it until they are gone into it)
    const run = (t, w, h) => on(t, -HALF + x * w + 0.05 * hash(i, t, 3), h);
    limb(k, [[x, -0.245, -0.525], [x * 1.05 + 0.012 * hash(i, 4, 1), -0.36, -0.52 + 0.02 * hash(i, 2, 2)], run(1.42, 1.5, 0.05), run(1.75, 1.6, 0.008), run(2.05 + 0.15 * hash(i, 6, 1), 1.8, 0.002), run(2.4 + 0.2 * hash(i, 6, 1), 1.9, -0.014)], [0.017, 0.011, 0.0135, 0.0105, 0.007, 0.002], i % 3 ? sag : top, { seg: 9, steps: 5 });
  }
}

// An organ by the shelf that shows how the ship is: a lobed pod on a stalk, open in front.
function organ(k, e, body, rim, dark, fill) {
  limb(k, [[0.42, -0.42, -0.58], [0.425, -0.32, -0.54], [0.4, -0.21, -0.505]].map(p => m(e, p)), [0.055, 0.03, 0.045], body, { seg: 12 });
  k.at(e * 0.392, -0.152, -0.462, -0.12, -e * 0.66, 0, () => {
    const loop = (r, z, f) => Array.from({ length: 15 }, (_, i) => { const a = ((i - 1) / 12) * TURN; return [Math.cos(a) * r * 0.9 * (1 + f * lumps([Math.cos(a) * 2 + e, Math.sin(a) * 2, 3])), Math.sin(a) * r * (1 + f * lumps([Math.cos(a) * 2, Math.sin(a) * 2 + e, 6])), z]; });
    k.at(0, 0, -0.016, HALF, 0, 0, () => k.lathe([[0.02, -0.05], [0.07, -0.035], [0.1, -0.012], [0.102, 0.01], [0.09, 0.016], [0, 0.016]], body, { seg: 26, sharp: 0.3 }));
    k.at(0, 0, 0.0015, HALF, 0, 0, () => k.cyl(0.088, 0.088, 0.003, dark, 28));
    limb(k, loop(0.099, 0.004, 0.09), Array.from({ length: 15 }, (_, i) => 0.0125 * (1 + 0.3 * Math.sin(((i + 11) % 12) * 2.1)) * (i % 14 ? 1 : 0.5)), rim, { seg: 10, steps: 4, close: false, to: [0, 0, 9] });
    fill();
  });
}

// Which way the wall looks at (t, a), as a place off `p`: its lumps lean this way and that.
function off(on, t, a, p) {
  const [u, v, w, x] = [on(t - 0.05, a), on(t + 0.05, a), on(t, a - 0.05), on(t, a + 0.05)],
    b = v.map((c, i) => c - u[i]),
    d = x.map((c, i) => c - w[i]),
    n = [b[1] * d[2] - b[2] * d[1], b[2] * d[0] - b[0] * d[2], b[0] * d[1] - b[1] * d[0]],
    l = Math.hypot(...n) * (n[0] * p[0] + n[1] * (p[1] + 0.05) > 0 ? -1 : 1);
  return p.map((c, i) => c + n[i] / l);
}
// Where a rib that starts at `t` runs, `i` twelfths of the way round.
const stem = (t, i) => t + 0.05 * lumps([i * 0.7, t * 3, 1]);
// Something that stands on the wall at `p` and looks to `q`.
function facing(k, p, q, fn) {
  const d = q.map((v, u) => v - p[u]);
  k.at(...p, 0, Math.atan2(d[0], d[2]), 0, () => k.at(0, 0, 0, -Math.asin(d[1] / Math.hypot(...d)), 0, 0, fn));
}

function living(k, o) {
  const s = materials({ shell: o.flesh, frame: o.rib, tub: o.deep, trim: o.rib, floor: o.deep, leather: o.hide, roll: o.deep, face: o.pit, ink: o.ink, gun: o.deep, steel: o.rib, lit: o.lit }),
    flesh = soft(o.flesh, o.wet),
    hide = soft(o.hide, 0.55),
    rib = o.boneM,
    cord = soft(o.cord, 0.4),
    vein = soft(o.vein, 0.42),
    stone = o.wallM,
    dark = paint(o.pit, 0.22);
  s.dark = dark;
  const on = hollow(k, o.rows, stone, rib, { lump: o.lump, size: o.size, eyes: o.eyes });
  // ribs, grown and not cut: from the floor up the wall and over, no two the same thickness
  const last = o.rows.length - 1,
    arch = (t, r, rough) => limb(k, Array.from({ length: 13 }, (_, i) => on(stem(t, i), -0.75 + (i / 12) * (Math.PI + 1.5), i % 12 ? 0.025 : -0.03)), Array.from({ length: 13 }, (_, i) => (i % 12 ? r : r * 0.3) * (0.8 + 0.45 * Math.abs(lumps([i * 1.3, t * 7, 4])))), rib, { seg: 11, steps: 4, flat: 1, rough });
  for (const [t, r] of o.ribs) arch(t, r, o.rough);
  limb(k, Array.from({ length: 9 }, (_, i) => on((i / 8) * last * 0.96 + 0.02, HALF, 0.03)), Array.from({ length: 9 }, (_, i) => o.spine * (i % 2 ? 1.2 : 0.8)), rib, { seg: 11, steps: 4, rough: o.rough });
  o.wall(k, { on, s, rib, flesh, cord, vein, last, ribs: o.ribs });
  brood(k, s, on, { top: flesh, sag: cord, half: o.rows[1][1] * 1.2, front: { w: o.rows[0][1] * 0.86, y: -0.175, z: o.rows[0][0] + 0.01 } });
  caution(k, s, [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']], { y: -0.0845, z: -0.4865, w: 0.046, h: 0.0115, step: 0.0535, m: dark });
  // ---- the eye it lends its pilot to aim with, on a stalk, lidded
  k.at(-0.292, -0.026, -0.5, -0.06, 0.48, 0, () => {
    k.scopeScreen(0.098, true);
    k.at(0, 0, -0.024, HALF, 0, 0, () => k.lathe([[0, -0.05], [0.032, -0.044], [0.053, -0.02], [0.06, 0.004], [0.057, 0.026], [0.0505, 0.028], [0.049, 0.02]], flesh, { seg: 30, sharp: 0.3 }));
    o.lids(k, { rib, cord, flesh });
  });
  limb(k, [[-0.31, -0.03, -0.54], [-0.38, -0.05, -0.62], [-0.46, -0.13, -0.66], [-0.52, -0.24, -0.62]], [0.02, 0.017, 0.022, 0.04], cord, { seg: 11 });
  // ---- how it is, and what it has to throw
  organ(k, -1, flesh, cord, dark, () => {
    // (the bars on the side of the screens: the lower left corner of his view is the map's)
    [['shield', o.lit.cool], ['hullLeft', o.lit.good], ['thrust', o.lit.on], ['heatNow', o.lit.bad]].forEach(([n, c], i) => k.at(0.0035 + i * 0.0142, 0.047 + [-0.004, 0, 0.002, 0.003][i], 0.006, 0, 0, [0.06, 0.02, -0.02, -0.05][i], () => k.bar(0.0105, 0.034, c, n, { n: 8 })));
    [['shield', o.lit.cool], ['shieldLow', o.lit.bad], ['ion', o.lit.cool]].forEach(([n, c], i) => k.at(-0.055 + i * 0.0172, 0.046 + i * 0.003, 0.004, () => k.lamp(0.0125, 0.0125, 0.006, c, n, { round: true, level: 1.6, body: cord })));
    // (its lower half is closed: folds of the same flesh, one over the next)
    for (let i = 0; i < 4; i++) limb(k, [[-0.068 + i * 0.006, 0.016 - i * 0.022, 0.002], [0, 0.008 - i * 0.023, 0.011], [0.068 - i * 0.006, 0.016 - i * 0.022, 0.002]], [0.008, 0.0145, 0.008], i % 2 ? cord : flesh, { seg: 9, flat: 0.7, to: [0, 0, 9], close: 'roll' });
  });
  organ(k, 1, flesh, cord, dark, () => {
    for (let i = 0; i < 6; i++) k.at(-0.036 + (i % 3) * 0.036 + (i > 2 ? 0.004 : -0.002), 0.046 - Math.floor(i / 3) * 0.037 + (i % 3 === 1 ? 0.008 : 0), 0.004, () => k.lamp(0.027 - (i % 2) * 0.003, 0.027, 0.006, o.lit.on, 'arm' + (i + 1), { round: true, level: 1.5, body: cord }));
    [['hull', o.lit.bad], ['fire', o.lit.bad], ['power', o.lit.good]].forEach(([n, c], i) => k.at(-0.034 + i * 0.034, -0.031 - (i === 1 ? 0.004 : 0), 0.004, () => k.lamp(0.016, 0.016, 0.006, c, n, { round: true, level: 1.6, body: cord })));
  });
  // ---- where he lies: lobes that close round him, warm to the hand
  k.at(0, -0.6, 0.1, 0.06, 0, 0, () => k.pad(0.4, 0.13, 0.46, hide, 0.8));
  k.both(e => {
    limb(k, [[0.2, -0.6, -0.16], [0.245, -0.55, 0.08], [0.25, -0.42, 0.3], [0.2, -0.16, 0.4]].map(p => m(e, p)), [0.05, 0.075, 0.08, 0.05], hide, { close: 'roll', seg: 12 });
    limb(k, [[0.09, -0.58, 0.3], [0.1, -0.36, 0.38], [0.09, -0.08, 0.4], [0.06, 0.1, 0.36]].map(p => m(e, p)), [0.09, 0.095, 0.085, 0.05], flesh, { close: 'roll', seg: 12 });
    // ledges the arms rest on, that run back into the wall
    limb(k, [[0.42, -0.36, -0.42], [0.5, -0.33, -0.2], [0.52, -0.31, 0.08], on(3.6, -0.5, -0.02)].map(p => m(e, p)), [0.05, 0.085, 0.09, 0.07], flesh, { seg: 13, flat: 0.75, to: [0, 4, 0], rough: o.rough * 0.5 });
  });
  // the hand goes into this: a cuff on a stalk, with fingers of its own that close over his
  k.mover('stick', [0, -0.78, -0.3], () => {
    limb(k, [[0, -0.82, -0.28], [0.01, -0.62, -0.32], [-0.004, -0.5, -0.33], [0, -0.43, -0.32]], [0.055, 0.03, 0.028, 0.045], cord, { seg: 12 });
    for (let i = 0; i < 5; i++) {
      const a = 0.5 + i * 0.95;
      limb(k, [[Math.sin(a) * 0.036, -0.43, -0.32 - Math.cos(a) * 0.036], [Math.sin(a) * 0.056, -0.385, -0.32 - Math.cos(a) * 0.056], [Math.sin(a) * 0.045, -0.335, -0.32 - Math.cos(a) * 0.045], [Math.sin(a) * 0.012, -0.31, -0.325 - Math.cos(a) * 0.012]], [0.017, 0.0135, 0.0115, 0.006], flesh, { close: 'roll', seg: 8, steps: 4 });
    }
    k.at(0, -0.385, -0.32, () => k.ball(0.026, cord, { seg: 14 }));
  });
  // and this one is pressed, to make it run
  k.mover('throttle', [-0.47, -0.36, -0.3], () => {
    limb(k, [[-0.47, -0.32, -0.3], [-0.468, -0.27, -0.305], [-0.466, -0.235, -0.31]], [0.024, 0.014, 0.024], cord, { seg: 11 });
    k.at(-0.466, -0.217, -0.306, -HALF, 0, 0, () => k.lamp(0.026, 0.026, 0.006, o.lit.on, 'boost', { round: true, level: 1.2, body: flesh }));
  });
  o.more?.(k, { on, s, rib, flesh, cord, dark, hide });
  k.outer(() => o.outside(k, { on, s, rib, flesh, cord }));
}

// ---------------------------------------------------------------- the coral ships

const vong = (more = {}) => ({
  flesh: 0x5c3a35,
  hide: 0x4a2723,
  cord: 0x7a4238,
  vein: 0x3d2822,
  rib: 0xa89476,
  deep: 0x20120f,
  pit: '#170b0a',
  ink: '#f0b890',
  wet: 0.36,
  wallM: paint(0x54443c, 0.72),
  boneM: paint(0xa08c6e, 0.5),
  lit: { on: 0xff9a3c, good: 0x8fe0b0, cool: 0xffd08a, bad: 0xff4228 },
  lump: 0.05,
  size: 7,
  rough: 0.14,
  rows: [[-1.02, 0.5, 0.45, -0.42], [-0.76, 0.63, 0.55, -0.56], [-0.38, 0.72, 0.61, -0.72], [0.06, 0.7, 0.6, -0.8], [0.46, 0.52, 0.44, -0.62]],
  eyes: [{ t: 1.02, a: 0.4, rt: 0.66, ra: 0.3, r: 0.027, rough: 0.12 }, { t: 1.2, a: 1.02, rt: 0.62, ra: 0.2, r: 0.024, rough: 0.12 }],
  ribs: [[0.02, 0.03], [2.05, 0.044], [2.9, 0.05], [3.6, 0.05]],
  spine: 0.034,
  wall(k, { on, cord, vein, last, ribs }) {
    // cords in the wall that carry what it feels to him
    const cords = [];
    k.both(e => {
      for (let i = 0; i < 4; i++) limb(k, Array.from({ length: 19 }, (_, j) => { const p = on(0.7 + (j / 18) * (last - 0.8), -0.12 - i * 0.1 + 0.042 * lumps([j * 0.3, i * 3, e]), j % 18 ? 0.022 - 0.03 * Math.max(0, 1 - Math.min(j, 18 - j) / 4) - 0.024 * Math.max(...ribs.map(r => Math.exp(-(((0.7 + (j / 18) * (last - 0.8) - r[0]) / 0.22) ** 2)))) : -0.03); (e > 0 ? cords : []).push(p); return m(e, p); }), Array.from({ length: 19 }, (_, j) => (j % 18 ? (0.013 - i * 0.0015) * Math.min(1, 0.25 + 0.25 * j) * (1 + 0.4 * lumps([j / 3, i, 2])) : 0.0025)), i % 2 ? cord : vein, { seg: 8, steps: 4 });
    });
    // polyps in the coral: little mouths, some shut, some with a light in them
    const mouths = [],
      lines = cords.flatMap((p, i) => (i % 19 ? [[0, 1, 2].map(u => (p[u] + cords[i - 1][u]) / 2), p] : [p]));
    for (let i = 0; i < 260; i++) {
      const t = 1.9 + 1.95 * Math.abs(hash(i, 3, 1)),
        side = i % 2 ? 1 : -1,
        a = -0.4 + 1.75 * Math.abs(hash(i, 5, 2)),
        q = side > 0 ? a : Math.PI - a,
        p = on(t, q, 0.009),
        c = off(on, t, q, p),
        r = 0.008 + 0.017 * Math.abs(hash(i, 7, 4)) ** 2,
        near = (u, far) => Math.hypot(...u.map((v, w) => v - p[w])) < far + r * 1.5;
      // (none grows into another, nor half under a rib, a rim or a cord)
      if (on.looks(t, q, 1.5) || mouths.some(([u, v]) => near(u, v * 1.5)) || lines.some(u => near([side * u[0], u[1], u[2]], 0.03))) continue;
      if (ribs.some(([v, w]) => near(on(stem(v, ((q + 0.75) / (Math.PI + 1.5)) * 12), q, 0.02), w * 1.25)) || (q > 1 && q < 2.1 && Math.abs(p[0]) < 0.05 + r * 1.5)) continue;
      mouths.push([p, r]);
      facing(k, p, c, () => {
        k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[r * 1.55, -0.016], [r * 1.45, -0.004], [r * 1.1, r * 0.5], [r * 0.72, r * 0.62], [r * 0.4, -r * 0.1], [0, -r * 0.3]], i % 5 ? paint(0x6d5a4c, 0.66) : cord, { seg: 16, sharp: 0.2 }));
        if (i % 6 === 0 && r > 0.011) k.at(0, 0, r * 0.1, () => k.lamp(r * 0.9, r * 0.9, 0.003, i % 12 ? 0xff9a3c : 0x8fe0b0, ['panel', 'comms', 'power'][i % 3], { round: true, level: 0.9 }));
      });
    }
  },
  lids(k, { rib, cord }) {
    for (const d of [1, -1]) limb(k, Array.from({ length: 7 }, (_, i) => { const a = (i / 6) * Math.PI; return [Math.cos(a) * 0.06, d * Math.sin(a) * 0.0575, 0.008]; }), [0.004, 0.006, 0.0075, 0.0085, 0.0075, 0.006, 0.004], cord, { seg: 9, steps: 4, to: [0, 0, 9] });
    for (let i = 0; i < 7; i++) {
      const a = 0.35 + (i / 6) * 2.44;
      limb(k, [[Math.cos(a) * 0.06, Math.sin(a) * 0.057, 0.004], [Math.cos(a) * 0.076, Math.sin(a) * 0.075, 0.012], [Math.cos(a) * 0.084, Math.sin(a) * 0.09, 0.006]], [0.005, 0.0035, 0.001], rib, { close: 'roll', seg: 6, steps: 3 });
    }
  },
  more(k, { on, flesh, cord, rib, hide }) {
    // the hood that thinks with him, drawn up over his head for now, its cords gone into the roof
    for (const i of [0, 1, 2, 4, 5, 6]) {
      const x = -0.18 + i * 0.06;
      limb(k, [on(2.5 + 0.25 * hash(i, 1, 1), HALF - x * 1.6, -0.03), [x * 0.95, 0.5, 0.1 + 0.03 * hash(i, 2, 1)], [x * 0.75, 0.43, 0.2]], [0.036, 0.012, 0.018], i % 2 ? cord : hide, { seg: 14 });
    }
    limb(k, [[-0.2, 0.36, 0.26], [-0.1, 0.42, 0.2], [0, 0.44, 0.18], [0.1, 0.42, 0.2], [0.2, 0.36, 0.26]], [0.03, 0.05, 0.058, 0.05, 0.03], flesh, { close: 'roll', seg: 13, flat: 0.8 });
    // villips on the left ledge: each is one voice, turned out to a face when it speaks
    for (const [x, z, r] of [[-0.56, -0.06, 0.042], [-0.575, 0.05, 0.036]]) k.at(x, -0.228, z, 0, 0.9, 0, () => {
      k.at(0, -0.02, 0, () => k.lathe([[r * 0.8, -0.03], [r * 1.25, -0.012], [r * 1.12, 0.004], [r * 0.6, 0.0]], cord, { seg: 16, sharp: 0.2 }));
      k.at(0, r * 0.3, 0, () => k.ball(r, hide, { seg: 18 }));
      limb(k, [[-r * 0.75, r * 0.3, r * 0.66], [0, r * 0.22, r * 1.02], [r * 0.75, r * 0.3, r * 0.66]], [0.002, 0.006, 0.002], flesh, { close: 'roll', seg: 8 });
      k.at(0, r * 0.95, r * 0.78, -0.6, 0, 0, () => k.lamp(0.009, 0.009, 0.003, 0xffb060, 'comms', { round: true, level: 1.1 }));
    });
    // and a row of claws in the right wall that hold what he carries: a staff, asleep and stiff
    limb(k, [[0.6, -0.2, -0.3], [0.63, -0.19, -0.02], [0.62, -0.17, 0.24], [0.57, -0.15, 0.42]], [0.012, 0.0165, 0.0155, 0.02], paint(0x2e2a24, 0.3), { close: 'roll', seg: 10, rough: 0.05 });
    for (const z of [-0.16, 0.06, 0.26]) for (const u of [1, -1]) limb(k, [[1.02, -0.185 + u * 0.05, z], [0.67, -0.185 + u * 0.05, z], [0.61, -0.185 + u * 0.045, z], [0.59, -0.18 + u * 0.012, z + 0.006]], [0.02, 0.018, 0.012, 0.004], rib, { seg: 8 });
  },
  outside(k, { rib }) {
    const coral = paint(0x5d4660, 0.78);
    limb(k, [[0, -1.95, 2.2], [0, -1.85, 0.2], [0, -1.5, -1.05], [0, -1.02, -1.9], [0, -1.12, -2.9], [0, -1.3, -3.7]], [1.25, 1.2, 0.95, 0.74, 0.5, 0.12], coral, { seg: 18, steps: 5, flat: 0.75, rough: 0.1, to: [0, 9, 0] });
    k.both(e => {
      limb(k, [[1.35, -1.1, 0.9], [1.5, -0.95, -0.6], [1.15, -1.0, -2.0]].map(p => m(e, p)), [0.55, 0.42, 0.08], coral, { seg: 14, rough: 0.12, flat: 0.7, to: [0, 9, 0] });
      for (const [x, z, h] of [[0.75, -1.7, 0.22], [1.45, -0.5, 0.26], [0.45, -2.3, 0.16]]) limb(k, [[x, -0.75, z], [x + 0.06, -0.55 - (0.26 - h), z - 0.03], [x + 0.13, -0.4 - (0.26 - h) * 2, z - 0.12]].map(p => m(e, p)), [0.07, 0.04, 0.006], rib, { seg: 8, rough: 0.1 });
    });
  },
  ...more
});
export const vongSkipper = k => living(k, vong());

// The larger ones: a chamber in the dark of the hull, two rows of eyes down each side of it.
export const vongChamber = k =>
  living(k, vong({
    flesh: 0x54303e,
    hide: 0x3a1c2a,
    cord: 0x76384a,
    vein: 0x3a2434,
    deep: 0x190d14,
    wallM: paint(0x4a4250, 0.74),
    boneM: paint(0x96867c, 0.52),
    lit: { on: 0xff7a4a, good: 0x8ad0d8, cool: 0xffc49a, bad: 0xff3428 },
    lump: 0.06,
    size: 5.5,
    rows: [[-1.02, 0.56, 0.44, -0.42], [-0.76, 0.74, 0.56, -0.56], [-0.34, 0.88, 0.66, -0.74], [0.14, 0.88, 0.68, -0.84], [0.66, 0.62, 0.5, -0.66]],
    eyes: [{ t: 0.78, a: 0.42, rt: 0.42, ra: 0.27, r: 0.037, rough: 0.12 }, { t: 1.62, a: 0.38, rt: 0.36, ra: 0.23, r: 0.027, rough: 0.12 }, { t: 2.36, a: 0.35, rt: 0.27, ra: 0.18, r: 0.026, rough: 0.12 }, { t: 0.95, a: 1.0, rt: 0.42, ra: 0.18, r: 0.023, rough: 0.12 }, { t: 1.76, a: 0.98, rt: 0.32, ra: 0.17, r: 0.024, rough: 0.12 }],
    ribs: [[0.02, 0.034], [2.02, 0.036], [2.8, 0.056], [3.5, 0.06]],
    outside(k, { rib }) {
      const red = paint(0x7a3a30, 0.7);
      limb(k, [[0, -2.3, 3], [0, -2.05, 0.2], [0, -1.6, -1.1], [0, -1.12, -2.1], [0, -1.35, -4.4], [0, -1.7, -6]], [1.7, 1.45, 1.05, 0.84, 0.5, 0.1], red, { seg: 18, steps: 5, flat: 0.72, rough: 0.1, to: [0, 9, 0] });
      k.both(e => {
        limb(k, [[1.5, -1.3, 1], [2.6, -0.9, -0.4], [3.4, -1.3, -2.6], [2.7, -1.9, -4.8]].map(p => m(e, p)), [0.4, 0.34, 0.26, 0.05], rib, { seg: 12, rough: 0.12 });
        limb(k, [[1.5, -1.5, 0], [1.7, -1.5, -2], [1.3, -1.9, -4]].map(p => m(e, p)), [0.4, 0.3, 0.06], red, { seg: 12, rough: 0.12 });
      });
    }
  }));

// ---------------------------------------------------------------- the ship from Zonama Sekot

// Grown too, but from a seed that chose its pilot: smooth stems for ribs, leaves for walls, buds that open when it is glad of
// him. Nothing in it is dead, and nothing has a tooth.
export const sekotan = k => {
  const leaf = paint(0x5d8a50, 0.34);
  living(k, {
    flesh: 0x4d6b48,
    hide: 0x33503c,
    cord: 0x7d9a58,
    vein: 0x2f4a34,
    rib: 0xa9bd84,
    deep: 0x16261c,
    pit: '#0b1810',
    ink: '#d6f0c0',
    wet: 0.3,
    wallM: paint(0x3f5e46, 0.42),
    boneM: paint(0x8aa468, 0.34),
    lit: { on: 0xffe07a, good: 0x8dffb0, cool: 0x8fe8ff, bad: 0xff6a5a },
    lump: 0.012,
    size: 4,
    rough: 0,
    rows: [[-1.04, 0.5, 0.45, -0.42], [-0.76, 0.64, 0.56, -0.56], [-0.36, 0.72, 0.63, -0.72], [0.08, 0.69, 0.6, -0.8], [0.48, 0.5, 0.42, -0.6]],
    eyes: [{ t: 1.15, a: 0.44, rt: 0.8, ra: 0.33, r: 0.019 }, { t: 1.3, a: 1.08, rt: 0.76, ra: 0.2, r: 0.017 }],
    ribs: [[0.02, 0.022], [2.3, 0.03], [3.1, 0.032]],
    spine: 0.026,
    wall(k, { on, rib, last }) {
      // leaves on the wall, each folded along its vein, growing back from the stem in front of it
      k.both(e => {
        for (let i = 0; i < 11; i++) {
          const low = i < 6,
            t = low ? 1.5 + i * 0.38 : 2.5 + (i - 6) * 0.29,
            a = low ? (i ? -0.34 : -0.5) + 0.06 * (i % 2) - (i === 1 ? 0.06 : 0) : 0.42 + 0.02 * i,
            l = 0.62,
            rise = low ? 0.3 : 0.52,
            // (in front of a stem it grows from the stem)
            on2 = [2.3, 3.1].some(r => r > t - 0.05 && r < t + 0.62) ? 0.036 : 0,
            path = [0, 0.33, 0.66, 1].map(q => m(e, on(Math.min(last - 0.05, t + q * l * 0.6), a + Math.sin(q * 1.4) * rise, (q ? 0.07 + on2 + 0.025 * Math.sin(q * Math.PI) : [2.3, 3.1].some(r => Math.abs(r - t) < 0.1) ? 0.06 : -0.01)))),
            w = low ? 0.075 : 0.07;
          limb(k, path, [0.012, w, w * 0.85, 0.004], i % 2 ? leaf : paint(0x4c7548, 0.36), { seg: 12, steps: 5, flat: 0.13 });
          limb(k, path.map((p, i) => p.map((v, u) => (u < 2 && i ? v * 0.985 : v))), [0.007, 0.005, 0.004, 0.002], rib, { seg: 7, steps: 5 });
        }
        // and the veins that feed them, that fork as they climb
        for (const [t, a] of [[2.42, -0.2], [2.78, -0.25], [3.22, -0.2], [3.55, -0.25]]) for (const f of [-0.17, 0.02, 0.2]) {
          const q = [0, 0.3, 0.62, 1].map(u => [Math.min(last - 0.08, t + f * u * u * 1.6), a + u * (1.45 - Math.abs(f))]);
          if (q.some(p => on.looks(...p, 1.15))) continue;
          limb(k, q.map(([u, b], i) => m(e, on(u, b, i === 3 ? -0.004 : 0.006))), [0.009, 0.0065, 0.0045, 0.002], f > 0.1 ? rib : leaf, { seg: 7, steps: 5 });
        }
        // buds along the stems, a light in each
        for (let i = 0; i < 9; i++) {
          const up = -0.35 + i * 0.2 + (i === 2 ? 0.08 : 0),
            b = e > 0 ? up : Math.PI - up,
            t = stem(2.3, ((b + 0.75) / (Math.PI + 1.5)) * 12);
          facing(k, on(t, b, 0.062), on(t, b, 0.3), () => {
            k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0.004, -0.014], [0.013, 0], [0.0145, 0.008], [0.0115, 0.0125], [0, 0.0125]], leaf, { seg: 16, sharp: 0.2 }));
            k.at(0, 0, 0.012, () => k.lamp(0.015, 0.015, 0.004, i % 3 ? 0x8dffb0 : 0xffe07a, ['panel', 'power', 'comms'][i % 3], { round: true, level: 0.9 }));
          });
        }
      });
    },
    lids(k, { cord }) {
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TURN + 0.2,
          g = Math.sin(a) < -0.45 ? 0.5 : 1, // (short below, where they would lie over what he reads)
          q = (r, d) => [Math.cos(a + d) * r, Math.sin(a + d) * r];
        limb(k, [[...q(0.05, 0), 0.0], [...q(0.05 + 0.012 * g, 0.04), 0.01], [...q(0.05 + 0.025 * g, 0.1), 0.011], [...q(0.05 + 0.039 * g, 0.19), 0.001]], [0.01, 0.0135, 0.01, 0.0012], i % 2 ? leaf : cord, { close: 'roll', seg: 12, steps: 5, flat: 0.25, to: [0, 0, 9] });
      }
    },
    more(k, { on, cord, flesh }) {
      // tendrils let down from the roof, that touch his hair and know him
      for (let i = 0; i < 6; i++) {
        const x = -0.15 + i * 0.06;
        limb(k, [on(2.7 + 0.2 * hash(i, 1, 1), HALF - x * 1.6, -0.03), [x + 0.02 * hash(i, 3, 1), 0.48, 0.14], [x * 0.9, 0.39 + 0.03 * hash(i, 2, 2), 0.18], [x * 0.9 + 0.025, 0.37 + 0.03 * hash(i, 2, 2), 0.2]], [0.02, 0.007, 0.006, 0.003], cord, { close: 'roll', seg: 10 });
      }
      // the seed it was grown from, kept in a cup of moss by his left hand
      k.at(-0.55, -0.225, -0.02, () => {
        k.lathe([[0.03, -0.03], [0.062, -0.016], [0.066, 0.004], [0.052, 0.006], [0.02, -0.006], [0, -0.008]], flesh, { seg: 20, sharp: 0.15 });
        k.at(0, 0.02, 0, 0.3, 0, 0.2, () => k.lathe(Array.from({ length: 13 }, (_, i) => [i % 12 ? 0.028 * Math.sin((i / 12) * Math.PI) ** 0.9 : 0, -0.035 * Math.cos((i / 12) * Math.PI)]), paint(0x8a6a3a, 0.28), { seg: 26, sharp: 0.5 }));
        for (let i = 0; i < 5; i++) k.at(Math.cos(i * 1.26) * 0.05, 0.007, Math.sin(i * 1.26) * 0.05, -HALF, 0, 0, () => k.lamp(0.01, 0.01, 0.003, 0x8dffb0, 'panel', { round: true, level: 1 }));
      });
      // and a gourd of water on its own stem by the other
      k.at(0.57, -0.2, 0.04, 0, 0, -0.1, () => k.lathe([...smooth([[0, -0.07, 0], [0.034, -0.062, 0], [0.047, -0.03, 0], [0.034, 0.008, 0], [0.016, 0.03, 0], [0.014, 0.046, 0], [0.018, 0.052, 0]], 2).map(p => [p[0], p[1]]), [0.011, 0.053], [0.009, 0.03]], paint(0x9a8a4c, 0.3), { seg: 30, sharp: 0.5 }));
      limb(k, [[0.62, -0.28, -0.04], [0.57, -0.255, -0.03], [0.52, -0.24, 0.04], [0.57, -0.235, 0.1], [0.63, -0.25, 0.08]], [0.012, 0.01, 0.009, 0.008, 0.004], cord, { seg: 8 });
    },
    outside(k) {
      const plum = paint(0x5a4666, 0.36);
      limb(k, [[0, -1.9, 2], [0, -1.75, 0.1], [0, -1.45, -1.05], [0, -0.99, -1.8], [0, -1.1, -2.7], [0, -1.25, -3.3]], [1.2, 1.1, 0.92, 0.7, 0.4, 0.06], plum, { seg: 20, steps: 5, flat: 0.72, to: [0, 9, 0] });
      k.both(e => {
        for (const [r, y] of [[0.42, -0.8], [0.3, -1.25]]) limb(k, [[1.3, y, 1], [1.5, y + 0.08, -0.4], [1.5, y - 0.05, -1.7], [0.95, y - 0.25, -2.8]].map(p => m(e, p)), [r, r * 0.8, r * 0.6, 0.03], y > -1 ? leaf : plum, { seg: 14, flat: 0.45, to: [0, 9, 0] });
      });
    }
  });
};
