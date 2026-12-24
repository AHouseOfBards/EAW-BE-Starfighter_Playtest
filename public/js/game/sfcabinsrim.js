// The chiss cabins (sfcockpitcabins.js has the table).

import { armRest, board, bottle, cage, caution, flip, framed, grip, HALF, KNOBS, latch, lerp, limb, loft, loom, mask, materials, nose, onePilot, pane, pod, port, quilt, rounded, skin, slab, strip, wall, weld } from './sfcabinparts.js';
import { bare, paint, soft } from './sfcockpitkit.js';

// ---------------------------------------------------------------- the clawcraft and its kin

// Csilla's work: a ball cut like a stone. Every wall is a facet, every joint a line of cold light, and there is not a screw
// to be seen, since asking how a thing is held is a question they expect. Power stands in columns of crystal by the arms.
export function chiss(k) {
  const s = materials({ shell: 0x2c3a52, frame: 0x51627e, tub: 0x1b2536, trim: 0x7f93b4, hull: 0x7d8aa0, mark: 0x33415c, floor: 0x2b3444, leather: 0x1d2940, roll: 0x141b29, web: 0x5a6a86, face: '#121a28', ink: '#a8c8ea', gloss: 0.26, lit: { on: 0x9fd4ff, good: 0x7fe6e0, cool: 0x4fb0ff, bad: 0xff4a3a }, glyphs: true }),
    plain = { ...s, glyphs: false },
    ice = 0x58b4ff,
    glass = paint(0x1a3a5e, 0.08),
    edge = bare(0x9fb2cc, 0.2),
    at = {
      a: [0.5, -0.145, -0.97],
      S: [0.63, 0.14, -0.93],
      T: [0.33, 0.5, -0.82],
      b: [0.72, -0.1, -0.32],
      Q: [0.8, 0.13, -0.26],
      R: [0.42, 0.66, -0.2],
      c: [0.66, -0.05, 0.49],
      U: [0.72, 0.13, 0.49],
      V: [0.36, 0.56, 0.49]
    },
    sill = [at.a, at.b, at.c],
    m = (e, p) => [e * p[0], p[1], p[2]],
    lr = (e, l) => (e > 0 ? l : l.map(p => m(-1, p)).reverse());
  cage(k, s, at, {
    to: [0, 0.1, 0],
    bolts: 0,
    bars: [
      [['a', 'S', 'T', '-T', '-S', '-a'], 0.034, 0.06, { gasket: false, r: 0.012 }],
      [['T', 'R'], 0.028, 0.05, { gasket: false, r: 0.012 }],
      [['S', 'Q'], 0.028, 0.05, { gasket: false, r: 0.012 }],
      [['Q', 'R'], 0.04, 0.05, { gasket: false, r: 0.012 }],
      [['a', 'b', 'c'], 0.05, 0.05, { gasket: false, r: 0.014 }],
      [['-R', 'R'], 0.04, 0.05, { gasket: false, r: 0.012 }],
      [['-a', 'a'], 0.03, 0.03, { gasket: false }]
    ],
    panes: [['-a', 'a', 'S', 'T', '-T', '-S'], ['S', 'Q', 'R', 'T'], ['-T', 'T', 'R', '-R']],
    skins: [[['a', 'b', 'Q', 'S'], s.shell], [['b', 'c', 'U', 'Q'], s.shell], [['Q', 'U', 'V', 'R'], s.tub], [['-R', 'R', 'V', '-V'], s.tub], [['-c', 'c', 'U', '-U'], s.tub], [['-U', 'U', 'V', '-V'], s.shell]]
  });
  k.both(e => {
    // the light in the joints
    const on = (path, h = 0.006, level = 1.2) => strip(k, lr(e, path), h, ice, { level, body: s.dark, d: 0.005 });
    on([[0.585, 0.108, -0.87], [0.762, 0.098, -0.29]]);
    on([[0.768, 0.1, -0.2], [0.695, 0.1, 0.45]]);
    on([[0.5, -0.108, -0.87], [0.685, -0.068, -0.33], [0.63, -0.018, 0.44]], 0.005, 0.8);
    // facets on the walls: a stone's face for every bay, some of them dark glass over what has to be looked at
    const cut = (A, B, C, D, i) => {
      const mid = [0, 1, 2].map(q => (A[q] + B[q] + C[q] + D[q]) / 4),
        up = [mid[0] - 0.042, mid[1] + (i % 2 ? 0.03 : -0.02), mid[2] + (i % 2 ? 0.03 : -0.03)];
      for (const [p, q] of [[A, B], [B, C], [C, D], [D, A]]) wall(k, [m(e, p), m(e, q), m(e, up), m(e, up)], i === 1 ? s.tub : s.shell, [0, 0.05, 0], { edge: 0.4 });
      if (i !== 1) return;
      k.at(e * (up[0] - 0.004), up[1], up[2], 0, -e * 1.42, 0, () => k.at(0, 0, 0, () => k.lathe([[0.03, -0.012], [0.024, 0.006], [0, 0.02]].map(p => p), glass, { seg: 6, sharp: 0.95 })));
    };
    const L = z => (z < at.b[2] ? lerp(at.a, at.b, (z - at.a[2]) / (at.b[2] - at.a[2])) : lerp(at.b, at.c, (z - at.b[2]) / (at.c[2] - at.b[2]))),
      H = z => (z < at.Q[2] ? lerp(at.S, at.Q, (z - at.S[2]) / (at.Q[2] - at.S[2])) : lerp(at.Q, at.U, (z - at.Q[2]) / (at.U[2] - at.Q[2])));
    [[-0.86, -0.6], [-0.6, -0.33], [-0.18, 0.13], [0.13, 0.44]].forEach(([p, q], i) => {
      const up = (v, d) => [v[0] - 0.012, v[1] + d, v[2]];
      cut(up(L(p), 0.055), up(L(q), 0.055), up(H(q), -0.05), up(H(p), -0.05), i);
    });
    // and under the sill, where a knee would be against bare plate
    [[-0.56, -0.33], [-0.3, 0.08], [0.09, 0.47]].forEach(([p, q], i) => cut(...[[p, -0.305], [q, -0.305], [q, -0.1], [p, -0.12]].map(([z, y]) => [L(z)[0] - 0.004, y, z]), i ? 0 : 2));
    // the columns: what the guns and engines draw from, a crystal in a claw of steel, brighter as it fills
    for (const [z, h] of [[0.02, 0.2], [0.16, 0.24], [0.3, 0.2]]) {
      const x = e * (L(z)[0] + 0.0);
      k.at(x, 0.2, z, () => {
        for (const q of [-1, 1]) k.at(0, q * (h / 2 + 0.004), 0, () => k.lathe(q > 0 ? [[0.03, -0.012], [0.036, 0.004], [0.022, 0.026], [0, 0.03]] : [[0, -0.03], [0.022, -0.026], [0.036, -0.004], [0.03, 0.012]], edge, { seg: 6, sharp: 0.95 }));
        k.lathe([[0.02, -h / 2], [0.027, -h / 2 + 0.03], [0.027, h / 2 - 0.03], [0.02, h / 2]], glass, { seg: 6, sharp: 0.95 });
        k.at(-e * 0.0255, 0, 0, 0, -e * HALF, 0, () => k.lamp(0.013, h - 0.07, 0.003, ice, 'power', { level: 1.5 }));
      });
    }
  });
  onePilot(k, s, {
    sill,
    lip: { line: [[0, -0.0785], [0.135, -0.0715], [0.262, -0.0855]], thick: 0.026, tall: 0.012, m: s.roll, roll: s.frame, r: 0.003 },
    plate: { line: [[-0.14, -0.248], [0.14, -0.248], [0.272, -0.226], [0.306, -0.17], [0.268, -0.0865], [-0.268, -0.0865], [-0.306, -0.17], [-0.272, -0.226]], m: s.shell, deep: 0.05, r: 0.0015 },
    warn: null,
    face: { row: [[3, 'studs', [['A', 'good', 'power'], ['B', 'cool', 'alt'], ['C', 'on', 'panel']]], [2, 'readout', '', 'cool', 6], [3, 'studs', [['D', 'good', 'comms'], ['E', 'cool', 'panel'], ['F', 'bad', 'fire']]]] },
    bezel: { bolts: false, m: s.dark },
    left: [
      [3.4, [[1, 'bars', [['shield', 'cool', 'S'], ['hullLeft', 'on', 'H'], ['thrust', 'good', 'D'], ['heatNow', 'bad', 'G']]]]],
      [2, [[1, 'signs', [['A', 'cool', 'shield'], ['B', 'bad', 'shieldLow'], ['C', 'cool', 'ion']], 3]]]
    ],
    right: [
      [2.2, [[1, 'arms', '', { cols: 6 }]]],
      [2.2, [[1, 'readout', '', 'cool', 13]]],
      [2, [[1, 'signs', [['A', 'bad', 'hull'], ['B', 'bad', 'fire'], ['C', 'good', 'power']], 3]]]
    ],
    cheeks: { x: 0.362, w: 0.142, h: 0.155, cut: [[-0.082, -0.06], [-0.05, -0.094], [0.055, -0.094], [0.098, -0.03], [0.06, 0.094], [-0.05, 0.094], [-0.082, 0.06]] },
    look: { round: true, x: 0.292, m: s.frame, trim: s.trim },
    floor: { lean: 0.01, top: s.shell, lip: s.trim },
    rib: null,
    shelves: { x: 0.37, w: 0.19 },
    onLeft: [
      [-0.3, 0.4, [[1, [[1.3, 'lever', 'DRIVE', 'throttle', ['', ''], k2 => {
        // a blade to push with the heel of the hand
        k2.at(0, 0.004, 0, 0.25, 0, 0, () => k2.prism([[-0.03, -0.012], [0.03, -0.012], [0.024, 0.024], [-0.012, 0.03]], 0.026, s.frame, 0.004, { back: true }));
        k2.at(0.004, 0.018, 0.02, 0.1, 0, 0, () => k2.lamp(0.026, 0.004, 0.003, ice, 'boost', { level: 1.8 }));
      }, { long: 0.08 }], [1, 'signs', [['A', 'good', 'comms'], ['B', 'cool', 'panel'], ['C', 'cool', 'droid'], ['D', 'on', 'panel']], 1]]]]],
      [0.17, 0.42, [[2, [[1, 'readout', 'CELLS', 'cool', 9]]], [1.4, [[1, 'speaker', '']]]]]
    ],
    onRight: [
      [-0.3, 0.4, [[1, [[1, 'signs', [['A', 'on', 'panel'], ['B', 'cool', 'panel'], ['C', 'cool', 'alt'], ['D', 'bad', 'hull']], 1], [1.2, 'guards', '', ['X', 'Y']]]]]],
      [0.17, 0.42, [[1.5, [[1, 'socket', 'BREATH', 2]]], [1.5, [[1, 'card', '', '#5f7ea8']]], [1.2, [[1, 'vent', '']]]]]
    ],
    fly: { make: () => {
      // cut, not moulded: a six-sided grip with its edges taken off
      k.lathe([[0.012, -0.078], [0.023, -0.066], [0.0205, -0.02], [0.0245, 0.03], [0.016, 0.052], [0, 0.056]], s.frame, { seg: 6, sharp: 0.95 });
      k.at(0, 0.03, 0.0235, () => k.lamp(0.009, 0.03, 0.003, ice, 'panel', { level: 1 }));
      k.at(0, 0.02, -0.026, 0.3, 0, 0, () => k.box(0.01, 0.036, 0.01, edge, 0.002));
    } },
    sit: { wide: 0.43, ribs: 2, head: 0.03 },
    back: { m: s.shell }
  });
  caution(k, plain, [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']], { split: 0.067, step: 0.052, y: -0.084, z: -0.4865, w: 0.048, m: s.dark });
  // his crest over the middle screen: a stone in the joint of the hood, lit while the shields hold
  k.at(0, -0.08, -0.486, HALF, 0, 0, () => k.lathe([[0.0125, -0.006], [0.0135, 0.003], [0.008, 0.01], [0, 0.012]], edge, { seg: 6, sharp: 0.95 }));
  k.at(0, -0.08, -0.4735, () => k.lamp(0.006, 0.006, 0.003, ice, 'shield', { round: true, level: 1.6 }));
  // behind: the lock, six wedges that draw apart, and the light round it
  k.at(0, 0.2, 0.476, 0, Math.PI, 0, () => {
    for (let i = 0; i < 6; i++) k.at(0, 0, 0, 0, 0, (i * Math.PI) / 3, () => {
      const c = Math.PI / 6;
      k.at(0, 0, 0.004, () => k.prism([[0.012, 0.004], [Math.cos(-c + 0.02) * 0.2, 0.004], [Math.cos(c) * 0.2, Math.sin(c) * 0.2 - 0.006], [0.02, 0.012]], 0.02, i % 2 ? s.shell : s.frame, 0.004));
    });
    for (let i = 0; i < 6; i++) k.at(Math.cos((i + 0.5) * (Math.PI / 3)) * 0.187, Math.sin((i + 0.5) * (Math.PI / 3)) * 0.187, 0.012, 0, 0, (i + 0.5) * (Math.PI / 3) + HALF, () => k.lamp(0.19, 0.005, 0.004, ice, 'panel', { level: 0.9, body: s.dark }));
  });
  // ---- outside: the ball's brow, and four arms that come round it, each to its gun
  k.outer(() => {
    const ring = (r, y, z) => [r * 1.18, y, z];
    const f = [[-0.6, -0.17, -0.3], [-0.5, -0.19, -1.0], [0.5, -0.19, -1.0], [0.6, -0.17, -0.3]],
      o = [ring(-0.95, -0.55, -0.1), ring(-0.55, -0.62, -1.18), ring(0.55, -0.62, -1.18), ring(0.95, -0.55, -0.1)];
    skin(k, f, o, s.hull, [0, -1, 0], { cell: 0.2 });
    skin(k, o, o.map(([x, , z]) => [x * 0.5, -1.05, z * 0.6]), s.mark, [0, 0, 0], { cell: 0.3 });
    k.both(e => {
      for (const q of [1, -1]) {
        const w = q > 0 ? 1 : 1.08;
        limb(k, [[0.95, q * 0.75, 0.9], [1.75, q * 1.5 * w, 1.0], [2.35, q * 2.1 * w, 0.0], [2.45, q * 2.2 * w, -1.8], [2.3, q * 2.05 * w, -3.6]].map(p => m(e, p)), [0.16, 0.24, 0.27, 0.17, 0.05], s.hull, { seg: 6, flat: 0.45, to: [0, 0, -1] });
        pod(k, e * 2.27, q * 2.03 * w, -4.9, [[0.02, 0], [0.05, 0.02], [0.05, 1.1], [0.09, 1.2], [0.09, 1.9]], s.gun, 6);
      }
    });
  });
}
