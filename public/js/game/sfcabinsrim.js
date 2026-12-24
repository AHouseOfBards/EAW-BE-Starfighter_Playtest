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

// ---------------------------------------------------------------- the old hands' fighter

// Preybird, MorningStar: hulls built to hold air when everything else has gone, sold off, bought back and still flying. Thick
// round-cornered ports, canvas quilting gone shiny where backs have rubbed it, plates over old holes, and a hand pump for
// the day the good one stops.
export function veteran(k) {
  const s = materials({ shell: 0x5c5f5c, frame: 0x71746f, tub: 0x3b3d3b, trim: 0xb06a1c, hull: 0x8b8b84, mark: 0x6a5232, floor: 0x4a4b48, leather: 0x4b3a28, roll: 0x3b372d, web: 0x8d8262, face: '#292b2a', ink: '#d3cdb6', lit: { on: 0xff9a2e, good: 0x46d69a, cool: 0x7fc8d8 } }),
    canvas = soft(0x6b6450, 0.78),
    slag = bare(0x504c46, 0.5),
    brass = bare(0x9c8344, 0.34),
    red = paint(0x8a2a1e, 0.5),
    patch = paint(0x7d7a6c, 0.6),
    at = {
      a: [0.47, -0.15, -1.04],
      T: [0.37, 0.47, -0.72],
      A: [0.575, -0.105, -0.74],
      D: [0.47, 0.475, -0.52],
      b: [0.665, -0.06, 0.0],
      u: [0.52, 0.5, 0.02],
      c: [0.64, -0.04, 0.49],
      v: [0.5, 0.5, 0.49],
      M: [0.3, 0.55, -0.42],
      N: [0.3, 0.57, 0.02]
    },
    sill = [at.a, at.A, at.b, at.c],
    m = (e, p) => [e * p[0], p[1], p[2]];
  cage(k, s, at, {
    skins: [[['a', 'A', 'D', 'T'], s.shell], [['b', 'c', 'v', 'u'], s.tub], [['-T', 'T', 'M', '-M'], s.shell], [['T', 'D', 'M'], s.shell], [['D', 'u', 'N', 'M'], s.shell], [['-N', 'N', 'v', '-v'], s.tub], [['u', 'v', 'N'], s.tub], [['-c', 'c', 'v', '-v'], s.tub]]
  });
  const F = [m(-1, at.a), at.a, at.T, m(-1, at.T)];
  port(k, s, F, 0.13, { w: 0.066, h: 0.075, bolts: 0.07 });
  port(k, s, [m(-1, at.M), at.M, at.N, m(-1, at.N)], 0.08, { w: 0.05, h: 0.05, bolts: 0.09 });
  k.both(e => {
    port(k, s, [at.A, at.b, at.u, at.D].map(p => m(e, p)), 0.1, { w: 0.06, h: 0.065, bolts: 0.07 });
    limb(k, sill.map(p => m(e, p)), [0.024, 0.026, 0.026, 0.026], s.frame, { flat: 1, seg: 10, to: [0, -0.1, 0] });
    // a shutter over each side port, hinged up out of the way on its two arms: what it is for is painted under it
    k.beam([[e * 0.4, 0.5, -0.44], [e * 0.425, 0.525, -0.06]], 0.09, 0.012, s.shell, { to: [0, 0, -0.2], r: 0.003 });
    for (const z of [-0.38, -0.12]) k.at(e * 0.455, 0.492, z, 0, 0, 0, () => k.at(0, 0, 0, HALF, 0, 0, () => k.cyl(0.012, 0.012, 0.05, s.steel, 12)));
  });
  onePilot(k, s, {
    sill,
    lip: { line: [[0, -0.0735], [0.2, -0.0735], [0.246, -0.077], [0.268, -0.0885]], thick: 0.046, tall: 0.02, m: s.roll, roll: canvas, r: 0.009 },
    plate: { line: [[-0.255, -0.238], [0.255, -0.238], [0.281, -0.228], [0.293, -0.203], [0.293, -0.12], [0.281, -0.0955], [0.255, -0.0865], [-0.255, -0.0865], [-0.281, -0.0955], [-0.293, -0.12], [-0.293, -0.203], [-0.281, -0.228]], m: patch, deep: 0.06 },
    warn: { y: -0.0832, z: -0.4825, w: 0.048, step: 0.054, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    face: { row: [[4, 'toggles', [['MAIN', 1], ['PUMP', 1], ['VENT', 0], ['LTS', 1]]], [3, 'guards', '', ['MISSILE', 'ION']], [3, 'studs', [['GUNS', 'on', 'panel'], ['ION', 'cool', 'alt'], ['TAIL', 'good', 'panel']]]] },
    left: [
      [3.2, [[1, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL'], ['thrust', 'good', 'DRV']]], [1.1, 'dials', '', [['CORE', 0.62]]]]],
      [2.4, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]]
    ],
    right: [
      [2.4, [[1, 'arms', 'MISSILES', { cols: 6 }]]],
      [2.6, [[1, 'dials', '', [['L', 0.7], ['R', 0.66]]]]],
      [1.6, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
    ],
    cheeks: { x: 0.354, w: 0.148, h: 0.162, cut: [[-0.06, -0.092], [0.06, -0.092], [0.079, -0.085], [0.086, -0.066], [0.086, 0.066], [0.079, 0.085], [0.06, 0.092], [-0.06, 0.092], [-0.079, 0.085], [-0.086, 0.066], [-0.086, -0.066], [-0.079, -0.085]] },
    look: { x: -0.294, m: s.shell, trim: canvas, arm: [[-0.255, -0.035, -0.575], [-0.36, -0.07, -0.63], [-0.5, -0.1, -0.72]], armR: 0.012, grips: true },
    floor: { lean: 0.02, top: s.shell },
    rib: { zs: [-0.88, -0.02, 0.32], w: 0.045, d: 0.026 },
    shelves: { x: 0.375, w: 0.19 },
    onLeft: [
      [-0.43, 0.2, [[2, [[1, 'text', 'CABIN PRESSURE', 0.66]]], [5, [[1, 'dials', '', [['NOW', 0.72], ['LOSS', 0.12]]]]]]],
      [-0.18, 0.25, [[1, [[1.3, 'lever', 'THROTTLE', 'throttle', ['FULL', 'IDLE'], KNOBS.twin(s), { long: 0.1, wide: 0.056 }], [1, 'knob', 'MIX', 7]]]]],
      [0.09, 0.2, [[2.2, [[1, 'speaker', 'SQUADRON'], [1, 'knob', 'CH']]], [1.8, [[1, 'signs', [['TALK', 'good', 'comms'], ['HOLD', 'on', 'panel']]]]]]],
      [0.33, 0.2, [[1, [[1, 'breakers', 'PULL TO SAVE CELL', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']]]]]]
    ],
    onRight: [
      [-0.43, 0.2, [[1, [[1, 'guards', 'MISSILES', ['ARM', 'SAFE']], [1, 'knob', 'RANGE', 6]]]]],
      [-0.18, 0.25, [[2.6, [[1, 'readout', 'NAV', 'good', 5]]], [2.4, [[1, 'keys', '', ['www', 'wwa']], [1, 'card', 'CHART', '#7d5a2a']]]]],
      [0.09, 0.2, [[2, [[1, 'socket', 'SUIT  VOICE', 2]]], [2, [[1, 'toggles', [['O2', 1], ['HEAT', 1], ['DRY', 0]]]]]]],
      [0.33, 0.2, [[1, [[1, 'vent', '']]]], { dots: 12 }]
    ],
    skirts: [['CELL', 'AIR', 'PUMP'], ['TOOLS', 'AIR', 'KIT']],
    sit: { wide: 0.45, ribs: 5, head: 0.0 }
  });
  k.both(e => {
    // quilting: under the ports, and up the walls behind the shoulder
    quilt(k, s, flip(e, [[0.67, -0.3, -0.02 - 0.27], [0.675, -0.3, 0.47], [0.632, -0.085, 0.47], [0.645, -0.095, -0.29]]), 7, 2, { m: canvas, d: 0.026 });
    quilt(k, s, flip(e, [[0.64, 0.01, 0.07], [0.62, 0.01, 0.45], [0.505, 0.45, 0.45], [0.535, 0.45, 0.07]]), 3, 4, { m: canvas, d: 0.026 });
    k.at(e * 0.6, 0.12, 0.05, 0, 0, e * 0.24, () => k.at(0, 0, 0, 0, -e * HALF, HALF, () => k.grab(0.2, 0.038, 0.009, s.steel, s.gun)));
    armRest(k, s, e * 0.625, -0.165, 0.16, 0.34);
    loom(k, s, [[e * 0.45, -0.26, -0.92], [e * 0.57, -0.275, -0.66], [e * 0.655, -0.29, -0.2], [e * 0.65, -0.29, 0.1]], [[0.01, brass], [0.0065, s.rubber], [0.0065, s.trim]], [0.25, 0.5, 0.75]);
    latch(k, s, e * 0.625, -0.045, 0.24, { m: red });
  });
  // the pump: a long lever by the left knee, its cylinder and the pipe to the tank behind
  k.at(-0.555, -0.292, -0.6, 0, 0, 0, () => {
    k.cyl(0.03, 0.03, 0.07, brass, 20);
    k.at(0, 0.04, 0, () => k.cyl(0.02, 0.02, 0.016, s.steel, 6));
    k.at(0, 0.06, 0, () => k.cyl(0.006, 0.006, 0.05, s.steel, 10));
    k.beam([[-0.02, 0.085, -0.02], [0.02, 0.09, 0.02], [0.1, 0.12, 0.09]], 0.014, 0.01, red, { to: [0, 9, 0], r: 0.003 });
    k.at(0.112, 0.125, 0.102, 0.7, 0.8, 0, () => k.at(0, 0, 0, HALF, 0, 0, () => k.cyl(0.0125, 0.0125, 0.07, s.rubber, 12)));
  });
  // a plate over a hole that let him down once, and the date it did
  const plateOn = (x, y, z, ry, w, h, mm, turn = 0) => k.at(x, y, z, 0, ry, turn, () => {
    k.box(w, h, 0.009, mm, 0.002);
    weld(k, [[-w / 2, -h / 2, 0.003], [w / 2, -h / 2, 0.003], [w / 2, h / 2, 0.003], [-w / 2, h / 2, 0.003], [-w / 2, -h / 2, 0.003]], slag, 0.0045);
  });
  k.at(0.418 + 0.05, 0.12, -0.775, 0, -0.98, 0, () => k.at(0.02, 0, 0, -0.32, 0, 0, () => plateOn(0, 0, 0, 0, 0.12, 0.16, patch, 0.06)));
  k.at(-0.468, 0.14, -0.775, 0, 0.98, 0, () => k.at(-0.02, 0, 0, -0.32, 0, 0, () => board(k, s, 0.1, 0.15, [[2, [[1, 'text', 'PORT', 0.8]]], [3, [[1, 'guards', '', ['BLOW']]]], [1.6, [[1, 'signs', [['TIGHT', 'good', 'panel']], 1]]]], { dots: 20, body: 0.018 })));
  // how many, in chalk, where only he sees it
  k.at(0, 0.522, -0.565, 0, 0, 0, () => k.at(0, -0.018, 0, 1.0, 0, 0, () => k.panel(0.3, 0.07, p => {
    p.face('#4d504d').worn(15, 3.5, 6, 12);
    for (let g = 0; g < 4; g++) {
      const x = 3.6 + g * 6.4,
        n = g === 3 ? 2 : 4;
      for (let i = 0; i < n; i++) p.line([[x + i * 1.0, 1.7], [x + 0.25 + i * 1.0, 5.2]], 0.24, { color: '#cfc9b4', high: 0.05, rough: 0.9 });
      if (n === 4) p.line([[x - 0.7, 2.3], [x + 4.1, 4.7]], 0.24, { color: '#cfc9b4', high: 0.05, rough: 0.9 });
    }
  }, s.gun, { dots: 20 })));
  // behind: a door as thick as the hull, its wheel, and a tank each side of it
  k.at(0, 0.18, 0.476, 0, Math.PI, 0, () => {
    k.beam(rounded([[-0.24, -0.24, 0], [0.24, -0.24, 0], [0.24, 0.24, 0], [-0.24, 0.24, 0]], 0.09), 0.05, 0.04, s.frame, { closed: true, to: [0, 0, 1], r: 0.01 });
    k.at(0, 0, 0.006, () => k.prism(rounded([[-0.2, -0.2, 0], [0.2, -0.2, 0], [0.2, 0.2, 0], [-0.2, 0.2, 0]], 0.08).map(p => [p[0], p[1]]), 0.03, s.shell, 0.008));
    k.at(0, 0, 0.055, HALF, 0, 0, () => k.torus(0.095, 0.0095, red, { seg: 30, tube: 8 }));
    for (let i = 0; i < 4; i++) k.at(0, 0, 0.052, 0, 0, (i * Math.PI) / 4, () => k.box(0.185, 0.011, 0.008, red, 0.003));
    k.at(0, 0, 0.035, HALF, 0, 0, () => k.cyl(0.024, 0.03, 0.05, s.steel, 16));
    for (const [x, y] of [[-0.21, 0.13], [-0.21, -0.13], [0.21, 0.13], [0.21, -0.13]]) k.at(x, y, 0.028, () => k.box(0.06, 0.036, 0.024, s.steel, 0.006));
  });
  bottle(k, s, 0.52, -0.2, 0.42, brass, { r: 0.046, h: 0.26 });
  bottle(k, s, -0.52, -0.2, 0.42, red, { r: 0.04, h: 0.24 });
  mask(k, s, [0.32, -0.305, 0.12], 0.57, 0.3);
  // his mug, in the ring he made for it out of a hose clip
  k.at(-0.545, -0.286, 0.27, () => {
    k.lathe([[0.0, -0.03], [0.026, -0.03], [0.028, 0.026], [0.031, 0.03], [0.0265, 0.028], [0.024, -0.024], [0, -0.025]], brass, { seg: 20, sharp: 0.6 });
    k.at(0, 0.0, 0, () => k.torus(0.03, 0.004, s.gun, { seg: 20, tube: 6 }));
    k.tube([[0.028, 0.018, 0], [0.047, 0.012, 0], [0.047, -0.012, 0], [0.027, -0.018, 0]], 0.0035, patch);
  });
  // ---- outside: a blunt nose of plate, no two the same shade, an engine under each shoulder
  k.outer(() => {
    nose(k, [[-5.6, 0.36, -0.95, -1.4, 0.7], [-5.3, 0.62, -0.72, -1.5, 0.7], [-3.4, 0.9, -0.42, -1.6, 0.65], [-1.9, 0.95, -0.27, -1.7, 0.6], [-1.08, 0.88, -0.19, -1.7, 0.55]], s.hull, (i, j) => [s.hull, s.hull, s.mark, s.hull, s.gun][(i * 3 + j) % 5]);
    const f = [[0.5, -0.19, -1.08], [0.6, -0.15, -0.74], [0.69, -0.1, 0], [0.67, -0.08, 1.4]],
      o = [[0.88, -0.72, -1.08], [1.2, -0.7, -0.74], [1.45, -0.62, 0], [1.5, -0.6, 1.8]];
    k.both(e => {
      skin(k, f.map(p => m(e, p)), o.map(p => m(e, p)), s.hull, [0, -3, 0], { cell: 0.22 });
      slab(k, [[e * 1.3, -0.9], [e * 5.6, 0.9], [e * 5.9, 2.3], [e * 1.4, 2.6]], -0.68, 0.16, s.hull);
      slab(k, [[e * 2.6, -0.32], [e * 3.2, -0.07], [e * 3.2, 2.42], [e * 2.6, 2.48]], -0.67, 0.165, s.mark);
      pod(k, e * 2.0, -1.0, -1.9, [[0.3, 0.3], [0.44, 0.02], [0.48, 0], [0.52, 0.05], [0.55, 1.6], [0.48, 3.4]], s.gun, 24);
      pod(k, e * 4.4, -0.55, -2.5, [[0.02, 0], [0.05, 0.02], [0.05, 1.8], [0.1, 1.9], [0.1, 3.4]], s.gun, 12);
    });
  });
}

// ---------------------------------------------------------------- the cartel's fighters

// Dunelizard, Scyk, Kimogila: cheap plate bent round an engine, then dressed for the one who paid. The bronze is cast and
// heavy and does nothing the plate would not; his sign is where the pilot sees it whenever they look up, and the governor
// that keeps his engines from being worn out is under his seal.
export function hutt(k) {
  const s = materials({ shell: 0x5d6238, frame: 0x6a5a34, tub: 0x33331f, trim: 0x9a5a1e, hull: 0x77804a, mark: 0xa8a03a, floor: 0x4a4632, leather: 0x4a2430, roll: 0x2f1a20, web: 0x8a7440, face: '#25251a', ink: '#dcd3a0', lit: { on: 0xffa428, good: 0xa8e04a, cool: 0x7fd8b0 } }),
    bronze = bare(0x8a6432, 0.36),
    worn = bare(0xb58a48, 0.24),
    plum = soft(0x3a1a28, 0.7),
    jade = paint(0x3c7a5a, 0.2),
    lead = bare(0x6e6e70, 0.6),
    at = {
      a: [0.45, -0.145, -1.06],
      T: [0.33, 0.44, -0.62],
      b: [0.66, -0.09, -0.12],
      u: [0.37, 0.53, -0.02],
      c: [0.64, -0.05, 0.49],
      v: [0.37, 0.53, 0.49]
    },
    sill = [at.a, at.b, at.c],
    to = [0, 0.05, -0.1],
    m = (e, p) => [e * p[0], p[1], p[2]],
    curl = (x, y, r, t0, turns, w, mm, z = 0) => limb(k, Array.from({ length: 12 }, (_, i) => {
      const f = i / 11,
        a = t0 + turns * f * Math.PI * 2,
        q = r * (1 - f * 0.78);
      return [x + Math.cos(a) * q, y + Math.sin(a) * q, z + f * w * 0.5];
    }), Array.from({ length: 12 }, (_, i) => w * (0.55 + 0.45 * Math.sin((i / 11) * Math.PI))), mm, { seg: 7, steps: 2, flat: 0.8, to: [x, y, 9] });
  cage(k, s, at, {
    panes: [['-a', 'a', 'T', '-T'], ['a', 'b', 'T'], ['-T', 'T', 'u', '-u']],
    skins: [[['b', 'c', 'v', 'u'], s.shell], [['b', 'u', 'T'], s.shell], [['-u', 'u', 'v', '-v'], s.tub], [['-c', 'c', 'v', '-v'], s.tub]]
  });
  k.both(e => {
    const l = (...p) => p.map(q => m(e, q));
    // the castings: fat at the foot, ringed like a finger, and turned over at the top into the brow
    limb(k, l([0.47, -0.3, -1.1], at.a, [0.425, 0.06, -0.9], [0.375, 0.27, -0.745], at.T, [0.2, 0.52, -0.56], [0, 0.545, -0.55]), [0.05, 0.034, 0.022, 0.021, 0.03, 0.046, 0.055], bronze, { flat: 1.2, to });
    limb(k, l([0.68, -0.28, -0.12], at.b, [0.52, 0.18, -0.36], at.T), [0.05, 0.036, 0.022, 0.026], bronze, { flat: 1.2, to });
    limb(k, l(at.T, [0.36, 0.5, -0.32], at.u, at.v), [0.03, 0.024, 0.028, 0.03], bronze, { flat: 1.1, to });
    limb(k, l([0.36, -0.16, -1.09], at.a, [0.565, -0.115, -0.58], at.b, at.c), [0.024, 0.032, 0.026, 0.036, 0.03], bronze, { flat: 1, to: [0, -0.1, 0] });
    for (const [A, B, f, r] of [[at.a, at.T, 0.1, 0.034], [at.a, at.T, 0.17, 0.031], [at.a, at.T, 0.86, 0.034], [at.b, at.T, 0.12, 0.036], [at.b, at.T, 0.2, 0.032]]) {
      const p = m(e, lerp(A, B, f)),
        q = m(e, lerp(A, B, f + 0.01)),
        d = q.map((v, i) => v - p[i]);
      k.at(...p, 0, Math.atan2(d[0], d[2]), 0, () => k.at(0, 0, 0, -Math.asin(d[1] / Math.hypot(...d)), 0, 0, () => k.torus(r, 0.0055, worn, { seg: 20, tube: 8 })));
    }
    // cheap plate under it all: seams lapped and riveted, not one of them hidden
    const row = (p, q, n, f) => k.bolts(p, q, n, 0.0048, s.steel, f);
    k.at(e * 0.501, 0.235, 0.07, 0, 0, e * 0.43, () => k.box(0.012, 0.5, 0.06, s.frame, 0.002));
    row([e * 0.59, 0.03, 0.052], [e * 0.4, 0.44, 0.052], 8, [-e, 0.4, 0]);
    row([e * 0.59, 0.03, 0.088], [e * 0.4, 0.44, 0.088], 8, [-e, 0.4, 0]);
    // cushions, buttoned with his bronze, wherever an elbow or a shoulder might land
    quilt(k, s, flip(e, [[0.68, -0.29, -0.1], [0.665, -0.29, 0.47], [0.632, -0.09, 0.47], [0.65, -0.12, -0.1]]), 5, 2, { gap: -0.004, m: plum, stud: worn, d: 0.03, puff: 0.7 });
    quilt(k, s, flip(e, [[0.598, 0.005, 0.13], [0.592, 0.005, 0.47], [0.4, 0.44, 0.47], [0.405, 0.44, 0.13]]), 3, 4, { gap: -0.004, m: plum, stud: worn, d: 0.028, puff: 0.7 });
  });
  onePilot(k, s, {
    sill,
    lip: { line: [[0, -0.0705], [0.09, -0.0735], [0.18, -0.0805], [0.264, -0.0895]], thick: 0.05, tall: 0.016, m: s.roll, roll: bronze, r: 0.007 },
    // cast in one: broad at the shoulders, a belly under it
    plate: { line: [[-0.09, -0.262], [0.09, -0.262], [0.2, -0.246], [0.275, -0.232], [0.318, -0.19], [0.318, -0.13], [0.275, -0.0895], [0.2, -0.0865], [-0.2, -0.0865], [-0.275, -0.0895], [-0.318, -0.13], [-0.318, -0.19], [-0.275, -0.232], [-0.2, -0.246]], m: bronze, deep: 0.06 },
    warn: { split: 0.05, step: 0.052, y: -0.0823, z: -0.4785, w: 0.048, m: worn, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    face: { rowY: -0.271, rowW: 0.44, row: [[3, 'toggles', [['GO', 1], ['PUMP', 1], ['LTS', 0]]], [2, 'guards', '', ['ROCKET']], [3, 'studs', [['GUNS', 'on', 'panel'], ['ION', 'cool', 'alt'], ['HAIL', 'good', 'comms']]]] },
    bezel: { m: worn },
    left: [
      [3.2, [[1, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL'], ['heatNow', 'bad', 'GUN']]]]],
      [2.2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]]
    ],
    right: [
      [3, [[1, 'arms', 'ROCKETS', { cols: 3, round: true }]]],
      [2.2, [[1, 'dials', '', [['FUEL', 0.55], ['OWED', 0.9]]]]],
      [1.5, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
    ],
    cheeks: { x: 0.36, w: 0.142, h: 0.158, m: bronze, cut: [[-0.05, -0.1], [0.05, -0.1], [0.088, -0.07], [0.096, 0], [0.088, 0.07], [0.05, 0.1], [-0.05, 0.1], [-0.082, 0.07], [-0.086, 0], [-0.082, -0.07]] },
    look: { round: true, x: -0.292, m: bronze, trim: worn },
    floor: { lean: 0.02, top: s.shell, lip: bronze },
    rib: { zs: [-0.62, -0.36], m: s.frame },
    shelves: { x: 0.37, w: 0.19 },
    onLeft: [
      [-0.43, 0.2, [[1, [[1, 'dials', 'ENGINE', [['HOT', 0.66], ['OIL', 0.4]]]]]]],
      [-0.18, 0.25, [[1, [[1.4, 'lever', 'SPEED', 'throttle', ['RUN', 'CRAWL'], KNOBS.ball({ ...s, trim: jade }), { long: 0.095, wide: 0.056 }], [1, 'knob', 'FEED', 6]]]]],
      [0.09, 0.2, [[2.2, [[1, 'speaker', 'THE BOSS']]], [1.8, [[1, 'signs', [['HE CALLS', 'good', 'comms']], 1]]]]],
      [0.33, 0.2, [[1, [[1, 'breakers', '', ['1', '2', '3', '4', '5', '6', '7', '8']]]]]]
    ],
    onRight: [
      [-0.43, 0.2, [[1, [[1, 'guards', 'ROCKETS', ['ARM', 'DUMP']]]]]],
      [-0.18, 0.25, [[2, [[1, 'text', 'GOVERNOR', 0.8]]], [5, [[1, 'blank'], [1, 'knob', 'HIS SEAL', 5]]]]],
      [0.09, 0.2, [[2, [[1, 'socket', 'BREATH', 2]]], [2, [[1, 'toggles', [['AIR', 1], ['COOL', 1]]]]]]],
      [0.33, 0.2, [[1, [[1, 'vent', '']]]], { dots: 12 }]
    ],
    sit: { wide: 0.46, ribs: 4, head: 0.02 }
  });
  // flares in their clips, by the hand that would light one: green for his friends, red for everybody else
  k.both(e => {
    for (let i = 0; i < 4; i++) k.at(e * 0.575, 0.075, -0.075 + i * 0.03, 0, 0, e * 0.43, () => {
      k.cyl(0.0105, 0.0105, 0.12, i % 2 ? jade : s.trim, 14);
      k.at(0, 0.064, 0, () => k.cyl(0.0085, 0.0105, 0.012, worn, 14));
    });
    for (const y of [0.045, 0.105]) k.at(e * (0.594 - (y - 0.045) * 0.46), y, -0.03, 0, 0, e * 0.43, () => k.box(0.012, 0.012, 0.125, s.gun, 0.002));
  });
  // the seal: a bronze strap over the governor's knob, wire through its hasp and a slug of lead on the wire
  k.at(0.41, -0.298, -0.185, () => {
    k.beam([[0, 0, 0.062], [0, 0.03, 0.045], [0, 0.034, 0], [0, 0.03, -0.045], [0, 0, -0.062]], 0.016, 0.004, worn, { to: [0, -9, 0], r: 0.001 });
    k.tube([[0.004, 0.0, 0.066], [0.02, 0.018, 0.07], [0.03, 0.0, 0.074], [0.016, -0.002, 0.078]], 0.0016, s.steel);
    k.at(0.022, 0.0, 0.082, () => k.lathe([[0, -0.005], [0.011, -0.004], [0.012, 0.003], [0, 0.005]], lead, { seg: 14, sharp: 0.4 }));
  });
  // his sign, in the brow: a ring, an eye with a slit in it, and a tail that curls both ways
  k.at(0, 0.468, -0.585, 0.72, 0, 0, () => {
    k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0, 0.012], [0.056, 0.012], [0.066, 0.008], [0.07, -0.006], [0.0, -0.012]].reverse(), bronze, { seg: 30, sharp: 0.6 }));
    k.at(0, 0, 0.012, HALF, 0, 0, () => k.torus(0.058, 0.0045, worn, { seg: 32, tube: 8 }));
    k.at(0, 0.004, 0.012, () => k.ball(0.021, jade, { seg: 20 }));
    k.at(0, 0.004, 0.0335, () => k.lamp(0.0045, 0.026, 0.002, s.lit.on, 'panel', { level: 1.6 }));
    curl(0.031, -0.016, 0.022, 1.9, 0.9, 0.0055, worn, 0.014);
    k.at(0, 0, 0, 0, 0, 0, () => curl(-0.031, -0.016, 0.022, Math.PI - 1.9, -0.9, 0.0055, worn, 0.014));
  });
  // the same tail, larger, cast on the housings' lower corners, where another yard would have put a bolt
  k.both(e => k.at(e * 0.283, -0.158, -0.516, () => curl(0, 0, 0.026, e > 0 ? 2.6 : 0.5, e * 1.1, 0.0052, worn, 0.002)));
  k.both(e => {
    armRest(k, s, e * 0.628, -0.17, 0.0, 0.3, { m: plum });
    loom(k, s, [[e * 0.44, -0.26, -0.9], [e * 0.56, -0.28, -0.55], [e * 0.64, -0.29, -0.2]], [[0.008, s.rubber], [0.006, s.trim], [0.006, lead]], [0.3, 0.7]);
    latch(k, s, e * 0.625, -0.05, 0.03, { m: worn });
  });
  // his tag, on the chain of the key that starts it
  k.at(0.22, -0.29, -0.492, () => {
    for (let i = 0; i < 6; i++) k.at(0, -i * 0.0085, 0.002, 0, i % 2 ? HALF : 0, 0, () => k.torus(0.0048, 0.0011, worn, { seg: 10, tube: 5 }));
    k.at(0, -0.066, 0.002, () => k.box(0.03, 0.034, 0.004, worn, 0.0015));
    k.at(0, -0.064, 0.005, HALF, 0, 0, () => k.torus(0.009, 0.0016, bronze, { seg: 16, tube: 6 }));
  });
  bottle(k, s, 0.5, -0.24, 0.42, jade, { r: 0.045, h: 0.24 });
  mask(k, s, [-0.315, -0.305, 0.1], -0.58, 0.3);
  // behind: plate, his cushions again, and the panel he does not want opened
  quilt(k, s, [[0.6, -0.03, 0.478], [-0.6, -0.03, 0.478], [-0.37, 0.48, 0.478], [0.37, 0.48, 0.478]], 7, 4, { gap: -0.004, m: plum, stud: worn, d: 0.026, puff: 0.7 });
  // ---- outside: a long nose like a snout, green with a yellow blaze, wings that come forward of it on either side
  k.outer(() => {
    nose(k, [[-6.2, 0.16, -0.95, -1.2, 0.4], [-5.6, 0.4, -0.72, -1.35, 0.4], [-3.6, 0.66, -0.42, -1.5, 0.45], [-1.1, 0.84, -0.19, -1.6, 0.52]], s.hull, (i, j) => (j === 0 ? s.mark : s.hull));
    const f = [[0.48, -0.19, -1.1], [0.68, -0.14, -0.12], [0.67, -0.1, 1.4]],
      o = [[0.84, -0.72, -1.1], [1.12, -0.66, -0.12], [1.15, -0.6, 1.8]];
    k.both(e => {
      skin(k, f.map(p => m(e, p)), o.map(p => m(e, p)), s.hull, [0, -3, 0], { cell: 0.22 });
      k.at(e * 1.0, -0.72, 0.6, 0, 0, -e * 0.42, () => {
        slab(k, [[0, -1.4], [e * 2.7, 0.2], [e * 2.8, 1.7], [0, 2]], 0, 0.12, s.hull);
        slab(k, [[e * 0.7, -0.98], [e * 1.5, -0.5], [e * 1.5, 1.85], [e * 0.7, 1.92]], 0.004, 0.124, s.mark);
      });
      pod(k, e * 3.5, -1.9, -3.4, [[0.02, 0], [0.05, 0.02], [0.05, 2.2], [0.1, 2.3], [0.11, 4.5]], s.gun, 12);
      pod(k, e * 0.86, -0.34, -0.9, [[0.02, 0], [0.1, 0.12], [0.13, 0.4], [0.13, 1.6]], s.gun, 16);
    });
  });
}

// ---------------------------------------------------------------- the assault gunboat

// XG-1, missile boat: Cygnus builds the armour first and then looks for room for a pilot. The glass is set as deep as the
// plate is thick; the side windows are slits between two slabs; every bolt is one a trooper can turn in gloves.
export function gunboat(k) {
  const s = materials({ shell: 0x6d747d, frame: 0x828a94, tub: 0x383d44, trim: 0xa82a22, hull: 0x9099a4, mark: 0x8e2420, floor: 0x4a5058, leather: 0x24272c, roll: 0x17191d, web: 0x7b7f86, face: '#23272d', ink: '#d8dde4', lit: { on: 0xf2f6ff, good: 0x8fe0b8, cool: 0x7fc4ff } }),
    slabs = paint(0x59616b, 0.62),
    raw = bare(0x8d939a, 0.4),
    at = {
      a: [0.52, -0.15, -1.08],
      T: [0.4, 0.4, -0.76],
      H: [0.33, 0.6, -0.42],
      b: [0.7, -0.09, -0.36],
      B: [0.6, 0.42, -0.34],
      c: [0.7, -0.05, 0.49],
      C: [0.6, 0.45, 0.49],
      R: [0.36, 0.62, 0.49]
    },
    sill = [at.a, at.b, at.c],
    m = (e, p) => [e * p[0], p[1], p[2]],
    P = (f, g) => lerp(lerp(at.a, at.b, f), lerp(at.T, at.B, f), g);
  // a slab `d` thick over the four corners, in front of the wall, with its bolts
  const armour = (e, quad, d, mm, bolt = true) => k.on(flip(e, quad), (kit, W, H) => {
    k.at(0, 0, d / 2, () => k.box(W, H, d, mm, 0.007));
    if (bolt) for (const x of [-1, 1]) for (const y of [-1, 1]) k.at(x * (W / 2 - 0.024), y * (H / 2 - 0.024), d, HALF, 0, 0, () => k.cyl(0.0105, 0.0105, 0.009, raw, 6, 0.0015));
  });
  Object.assign(at, { p: P(0.2, 0.3), q: P(0.92, 0.3), r: P(0.92, 0.7), t: P(0.2, 0.7) });
  cage(k, s, at, {
    bars: [
      [['a', 'T'], 0.05, 0.11, { bolts: 0.11, r: 0.01 }],
      [['-T', 'T'], 0.055, 0.1, { bolts: 0.11, r: 0.01 }],
      [['-a', 'a'], 0.05, 0.05, { bolts: 0 }],
      [['T', 'H'], 0.05, 0.08, { bolts: 0.1, r: 0.01 }],
      [['-H', 'H'], 0.06, 0.08, { bolts: 0.1, r: 0.01 }],
      [['a', 'b', 'c'], 0.07, 0.07, { gasket: false, bolts: 0.14, r: 0.01 }],
      [['p', 'q', 'r', 't'], 0.032, 0.1, { closed: true, bolts: 0, r: 0.008 }],
      [['T', 'B', 'C'], 0.06, 0.07, { gasket: false, bolts: 0.13, r: 0.01 }],
      [['b', 'B'], 0.07, 0.07, { gasket: false, bolts: 0.12, r: 0.01 }]
    ],
    panes: [['-a', 'a', 'T', '-T'], ['-T', 'T', 'H', '-H'], ['p', 'q', 'r', 't']],
    skins: [[['a', 'b', 'q', 'p'], s.tub], [['t', 'r', 'B', 'T'], s.tub], [['a', 'p', 't', 'T'], s.tub], [['q', 'b', 'B', 'r'], s.tub], [['b', 'c', 'C', 'B'], s.tub], [['T', 'B', 'H'], s.shell], [['H', 'B', 'C', 'R'], s.tub], [['-H', 'H', 'R', '-R'], s.tub], [['-c', 'c', 'C', '-C'], s.tub], [['-C', 'C', 'R', '-R'], s.tub]]
  });
  // the beam down the middle of the upper glass, as on the hull
  framed(k, s, [[0, 0.4, -0.765], [0, 0.6, -0.42]], { w: 0.04, h: 0.08, bolts: 0.09 });
  k.both(e => {
    // slabs over the walls, lapped like scales: the sill's, the shoulder's and the one behind
    const W = (z, y0, y1, d) => {
      const x = z < at.b[2] ? null : 0.7,
        q = y => 0.7 - ((y + 0.07) / 0.5) * 0.1;
      return [[q(y0) - d, y0, z[0]], [q(y0) - d, y0, z[1]], [q(y1) - d, y1, z[1]], [q(y1) - d, y1, z[0]]];
    };
    armour(e, W([-0.29, 0.06], 0.0, 0.2, 0.004), 0.034, s.shell);
    armour(e, W([-0.29, 0.06], 0.21, 0.4, 0.004), 0.026, slabs);
    armour(e, W([0.075, 0.46], 0.0, 0.2, 0.004), 0.026, slabs);
    armour(e, W([0.075, 0.46], 0.21, 0.4, 0.004), 0.034, s.shell);
    armour(e, [[0.712, -0.31, -0.3], [0.712, -0.31, 0.08], [0.703, -0.105, 0.08], [0.703, -0.12, -0.3]], 0.03, slabs);
    armour(e, [[0.712, -0.31, 0.095], [0.712, -0.31, 0.47], [0.703, -0.09, 0.47], [0.703, -0.105, 0.095]], 0.022, s.shell);
    // the shutter of the slit: a slab on a screw, wound down when it gets bad
    const mid = lerp(P(0.2, 0.86), P(0.92, 0.86), 0.5);
    k.on(flip(e, [P(0.24, 0.745), P(0.9, 0.745), P(0.9, 0.95), P(0.24, 0.95)]), (kit, w, h) => {
      k.at(0, 0, 0.045, () => k.box(w, h, 0.03, s.trim, 0.006));
      for (const x of [-0.56, 0.56]) k.at(x * w, -0.09, 0.05, () => k.cyl(0.007, 0.007, 0.32, raw, 10));
      k.at(0, 0, 0.062, () => k.grab(0.12, 0.03, 0.007, raw, s.gun));
    });
    void mid;
    // steps let into the side, for boots
    for (const y of [-0.42, -0.6]) k.at(e * 0.262, y, 0.2, 0, -e * HALF, 0, () => k.grab(0.16, 0.03, 0.008, s.trim, s.gun));
  });
  onePilot(k, s, {
    sill,
    // a turret's mantlet: square shoulders, a step down to the middle
    lip: { line: [[0, -0.0805], [0.084, -0.0805], [0.09, -0.071], [0.252, -0.071], [0.266, -0.083]], thick: 0.044, tall: 0.018, m: s.shell, roll: slabs, r: 0.003 },
    plate: { line: [[-0.268, -0.246], [0.268, -0.246], [0.304, -0.21], [0.304, -0.0865], [-0.304, -0.0865], [-0.304, -0.21]], m: s.shell, deep: 0.08, r: 0.004 },
    warn: { split: 0.091, step: 0.053, y: -0.081, z: -0.4745, w: 0.049, h: 0.0135, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    face: { rowY: -0.268, rowW: 0.52, row: [[4, 'toggles', [['MAIN', 1], ['PUMP', 1], ['TRIM', 0], ['LTS', 1]]], [3, 'guards', '', ['MISSILE', 'TORP']], [3, 'studs', [['LASER', 'on', 'panel'], ['ION', 'cool', 'alt'], ['BEAM', 'on', 'panel']]]] },
    bezel: { m: raw, t: 0.006 },
    left: [
      [3.4, [[1, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL'], ['thrust', 'good', 'DRV'], ['heatNow', 'bad', 'GUN']]]]],
      [2.4, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]]
    ],
    right: [
      [2.6, [[1, 'arms', 'LAUNCHERS', { cols: 6 }]]],
      [2.4, [[1, 'keys', 'SALVO', ['wwrw', 'wwww']], [0.8, 'dials', '', [['BEAM', 0.7]]]]],
      [1.6, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
    ],
    cheeks: { x: 0.372, w: 0.158, h: 0.172, body: 0.05, cut: [[-0.085, -0.075], [-0.065, -0.095], [0.09, -0.095], [0.09, 0.075], [0.07, 0.095], [-0.085, 0.095]] },
    look: { x: 0.298, m: slabs, trim: s.trim, arm: [[0.26, -0.035, -0.575], [0.36, -0.08, -0.62], [0.5, -0.12, -0.78]], armR: 0.013, grips: true },
    floor: { lean: 0.02, inner: 0.275, top: slabs, lip: raw },
    rib: { zs: [-0.8, -0.55], w: 0.05, d: 0.04 },
    shelves: { x: 0.4, w: 0.2 },
    onLeft: [
      [-0.45, 0.19, [[1, [[1, 'dials', 'REACTOR', [['HOT', 0.6], ['LOAD', 0.75]]]]]]],
      [-0.2, 0.26, [[1, [[1.2, 'lever', 'THRUST', 'throttle', ['FULL', 'STOP'], KNOBS.bar(s), { long: 0.1, wide: 0.06 }], [1, 'signs', [['LASERS', 'on', 'power'], ['BEAM', 'cool', 'panel'], ['SHIELD', 'cool', 'shield']], 1]]]]],
      [0.08, 0.21, [[2, [[1, 'speaker', 'FLEET'], [1, 'knob', 'CH']]], [2, [[1, 'signs', [['LINK', 'good', 'comms'], ['CARRIER', 'on', 'panel']]]]]]],
      [0.33, 0.21, [[1, [[1, 'breakers', 'BUS 1   BUS 2', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']]]]]]
    ],
    onRight: [
      [-0.45, 0.19, [[1, [[1, 'guards', 'LAUNCHERS', ['PORT', 'STBD', 'ALL']]]]]],
      [-0.2, 0.26, [[1.4, [[1, 'text', 'LOADED', 0.7]]], [3, [[1, 'readout', '', 'on', 7]]], [2.4, [[1, 'toggles', [['HEAVY', 1], ['ADV', 0], ['BOMB', 0]]]]]]],
      [0.08, 0.21, [[2, [[1, 'socket', 'SUIT  VOICE', 2]]], [2, [[1, 'card', 'MISSION', '#a82a22']]]]],
      [0.33, 0.21, [[1, [[1, 'vent', '']]]], { dots: 12 }]
    ],
    skirts: [['CELLS', 'AIR', 'CELLS'], ['TOOLS', 'AIR', 'RATIONS']],
    fly: { make: () => {
      // a yoke's half, for two hands when the tubes are full
      grip(k, s);
    } },
    feet: [0.12, -0.7, -0.93],
    sit: { wide: 0.46, ribs: 3, head: 0.02 }
  });
  // stood beside the hood: the count of what is in the tubes, large, on its own armoured box
  k.both(e => {
    armRest(k, s, e * 0.665, -0.175, 0.12, 0.42);
    loom(k, s, [[e * 0.5, -0.265, -0.92], [e * 0.65, -0.285, -0.5], [e * 0.69, -0.29, -0.32]], [[0.011, s.rubber, true], [0.008, s.trim], [0.008, s.rubber]], [0.35, 0.75]);
  });
  // the crown: plate laid in strips, each lapped over the one ahead of it, and the main cable under its guard
  k.both(e => {
    [[-0.36, -0.2], [-0.185, -0.03]].forEach(([p, q], i) => k.at(e * 0.17, 0.592, (p + q) / 2, HALF - 0.02, 0, 0, () => {
      k.box(0.3, q - p, 0.03, i ? s.shell : slabs, 0.006);
      for (const x of [-0.12, 0.12]) for (const y of [-0.05, 0.05]) k.at(x, y, 0.015, HALF, 0, 0, () => k.cyl(0.0095, 0.0095, 0.009, raw, 6, 0.0015));
    }));
    loom(k, s, [[e * 0.34, 0.545, -0.4], [e * 0.36, 0.565, -0.1], [e * 0.37, 0.56, 0.46]], [[0.009, s.trim], [0.009, s.rubber]], [0.2, 0.5, 0.8]);
    armour(e, [[0.598, 0.448, 0.46], [0.598, 0.425, -0.3], [0.4, 0.585, -0.38], [0.4, 0.6, 0.46]], 0.02, slabs);
  });
  // overhead: the hatch with its counterweight, and the lamp in its cage
  k.at(0, 0.6, 0.06, HALF, 0, 0, () => {
    k.prism([[-0.25, -0.2], [0.25, -0.2], [0.27, -0.18], [0.27, 0.18], [0.25, 0.2], [-0.25, 0.2], [-0.27, 0.18], [-0.27, -0.18]], 0.03, s.shell, 0.006);
    for (const x of [-0.22, 0.22]) for (const y of [-0.13, 0, 0.13]) k.at(x, y, 0.003, HALF, 0, 0, () => k.cyl(0.013, 0.013, 0.014, raw, 6, 0.0015));
    k.at(0, 0.1, 0.0, () => k.grab(0.2, 0.045, 0.011, s.trim, s.gun));
    k.at(0, -0.04, 0.004, () => board(k, s, 0.24, 0.1, [[1, [[1, 'guards', '', ['BLOW']], [1.4, 'signs', [['SEALED', 'good', 'panel'], ['DECK', 'on', 'open']], 1]]]], { dots: 18, body: 0.01 }));
  });
  k.at(0.0, 0.575, 0.35, () => {
    k.at(0, 0, 0, HALF, 0, 0, () => k.lamp(0.05, 0.05, 0.012, 0xffe8c8, 'panel', { round: true, level: 0.8, body: s.gun }));
    for (let i = 0; i < 3; i++) k.at(0, 0, 0, 0, (i * Math.PI) / 3, 0, () => k.tube([[-0.036, 0.02, 0], [-0.03, -0.02, 0], [0, -0.032, 0], [0.03, -0.02, 0], [0.036, 0.02, 0]], 0.0022, raw));
  });
  // behind: the magazine's door, and what is written on it
  k.at(0, 0.17, 0.476, 0, Math.PI, 0, () => {
    k.at(0, 0, 0.004, () => k.prism([[-0.3, -0.21], [0.3, -0.21], [0.34, -0.17], [0.34, 0.17], [0.3, 0.21], [-0.3, 0.21], [-0.34, 0.17], [-0.34, -0.17]], 0.03, slabs, 0.006));
    k.at(0, -0.02, 0.02, () => board(k, s, 0.34, 0.2, [[1, [[1, 'hazard']]], [2.4, [[1, 'text', 'MAGAZINE', 2]]], [2.4, [[2, 'signs', [['LOADING', 'on', 'panel'], ['CLOSED', 'good', 'power']]], [1, 'guards', '', ['FLOOD']]]]], { dots: 14, body: 0.012 }));
    for (const x of [-0.27, 0.27]) for (const y of [-0.14, 0.14]) k.at(x, y, 0.02, 0, 0, 0, () => k.box(0.07, 0.04, 0.026, raw, 0.006));
  });
  bottle(k, s, 0.57, -0.2, 0.42, s.trim, { r: 0.046, h: 0.26 });
  mask(k, s, [-0.33, -0.305, 0.16], -0.63, 0.32);
  // ---- outside: a flat plank of a nose, and at each shoulder a rack of tubes standing higher than his head
  k.outer(() => {
    nose(k, [[-6, 0.72, -1.3, -1.5, 0.95], [-5.8, 0.78, -1.2, -1.55, 0.95], [-1.12, 0.92, -0.2, -1.6, 0.9]], s.hull, (i, j) => (i === 0 ? s.mark : s.hull));
    const f = [[0.54, -0.2, -1.12], [0.74, -0.14, -0.36], [0.74, -0.1, 1.2]],
      o = [[0.9, -0.62, -1.12], [1.05, -0.6, -0.36], [1.05, -0.58, 1.6]];
    k.both(e => {
      skin(k, f.map(p => m(e, p)), o.map(p => m(e, p)), s.hull, [0, -3, 0], { cell: 0.22 });
      k.at(e * 1.62, -0.3, 0.9, () => {
        k.box(1.05, 0.72, 2.6, s.hull, 0.05);
        k.at(0, 0, -1.301, () => k.box(0.94, 0.6, 0.02, s.gun, 0.01));
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) pod(k, (i - 1) * 0.31, (j - 0.5) * 0.29, -1.34, [[0.02, 0.03], [0.105, 0.03], [0.108, 0.0], [0.13, 0.0], [0.13, 0.05]], raw, 18);
        k.at(0, 0.37, 0, () => k.box(0.12, 0.02, 2.4, s.mark, 0.004));
      });
      k.at(e * 2.1, -0.6, 0.8, 0, 0, -e * 0.22, () => slab(k, [[0, -0.9], [e * 4.4, 0.4], [e * 4.4, 1.6], [0, 1.6]], 0, 0.12, s.hull));
      pod(k, e * 1.6, -0.88, -2.3, [[0.02, 0], [0.05, 0.02], [0.05, 1.6], [0.1, 1.7], [0.1, 3]], s.gun, 12);
    });
  });
}
