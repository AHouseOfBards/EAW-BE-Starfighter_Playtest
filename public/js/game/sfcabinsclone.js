// The republic cabins (sfcockpitcabins.js has the table).

import { along, armRest, board, bottle, cage, caution, flip, framed, HALF, KNOBS, latch, lerp, limb, loom, mask, materials, nose, onePilot, onWall, pane, pod, quilt, shelf, skin, slab, strip } from './sfcabinparts.js';
import { bare, paint } from './sfcockpitkit.js';

// ---------------------------------------------------------------- the Republic's heavy fighter

// ARC-170 and its kin: three soldiers in a row under one long greenhouse, the pilot in front. White enamel, maroon where a
// hand must not go wrong, a number on every part: a crew bred for the job mends it with four tools, so nothing is hidden.
export function republic(k) {
  const s = materials({ shell: 0x9b9d9c, frame: 0xa9aaa6, tub: 0x4a4f55, trim: 0x7a221f, hull: 0xb4b2aa, mark: 0x7a221f, floor: 0x50555b, leather: 0x23262b, roll: 0x1b1d21, web: 0xa9a392, face: '#2a2f36', lit: { on: 0xffc24a, cool: 0x5cc8ff } }),
    grey = paint(0x646b73, 0.52),
    at = {
      a: [0.41, -0.14, -1.09],
      T: [0.225, 0.43, -0.52],
      b: [0.56, -0.095, -0.16],
      u: [0.25, 0.51, -0.1],
      c: [0.555, -0.05, 0.49],
      v: [0.25, 0.51, 0.49]
    },
    sill = [at.a, at.b, at.c];
  cage(k, s, at, {
    bars: [
      [['a', 'T'], 0.036, 0.05, { bolts: 0.09 }],
      [['-T', 'T'], 0.036, 0.05, { bolts: 0.08 }],
      [['b', 'u'], 0.04, 0.05, { bolts: 0.09 }],
      [['-u', 'u'], 0.04, 0.05, { bolts: 0.08 }],
      [['c', 'v'], 0.05, 0.05, { bolts: 0.09 }],
      [['-v', 'v'], 0.05, 0.05, { bolts: 0.08 }],
      [['T', 'u', 'v'], 0.034, 0.044, { bolts: 0.1 }],
      [['a', 'b', 'c'], 0.05, 0.05, { gasket: false, bolts: 0.11, m: grey }],
      [['-a', 'a'], 0.03, 0.03, { bolts: 0, m: grey }]
    ],
    panes: [['-a', 'a', 'T', '-T'], ['a', 'b', 'u', 'T'], ['b', 'c', 'v', 'u'], ['-T', 'T', 'u', '-u'], ['-u', 'u', 'v', '-v']],
    skins: [[['-c', 'c', 'v', '-v'], s.tub]]
  });
  // maroon bands low on the front posts and round the hoops: where to take hold, and where to cut from outside
  k.both(e => {
    const band = (a, b, t, l, w, h) => {
      const p = lerp(a, b, t),
        q = lerp(a, b, t + l);
      k.beam([p, q].map(([x, y, z]) => [e * x, y, z]), w, h, s.trim, { to: [0, 0.05, -0.1], r: 0.006 });
    };
    band(at.a, at.T, 0.1, 0.13, 0.039, 0.053);
    band(at.b, at.u, 0.08, 0.1, 0.043, 0.053);
    band(at.b, at.u, 0.2, 0.025, 0.043, 0.053);
    // the rail each length of glass slides back on, and its rollers
    k.beam([[e * 0.533, -0.062, -0.1], [e * 0.528, -0.03, 0.47]], 0.014, 0.03, s.steel, { to: [0, 0, 0.2], r: 0.003 });
    for (const z of [0.02, 0.3]) k.at(e * 0.514, -0.05 + z * 0.055, z, 0, 0, HALF, () => k.cyl(0.016, 0.016, 0.012, s.gun, 16));
    // grab rails on the hoop, to climb in by
    k.at(e * 0.36, 0.28, -0.092, 0, 0, e * 0.94 + HALF, () => k.at(0, 0, 0.03, () => k.grab(0.16, 0.034, 0.007, s.trim, s.gun)));
    latch(k, s, e * 0.53, -0.045, 0.16);
  });
  onePilot(k, s, {
    sill,
    // two hoods with a gap between them for the middle screen: each lifts off by itself
    lip: { line: [[0, -0.0825], [0.082, -0.0825], [0.092, -0.0745], [0.258, -0.0745], [0.266, -0.081]], thick: 0.036, tall: 0.013, roll: s.rubber },
    plate: { line: [[-0.238, -0.238], [0.238, -0.238], [0.28, -0.205], [0.28, -0.12], [0.262, -0.0865], [-0.262, -0.0865], [-0.28, -0.12], [-0.28, -0.205]], m: s.shell, deep: 0.055 },
    warn: { split: 0.093, step: 0.051, y: -0.084, z: -0.479, w: 0.047, list: [['S-FOILS', 'good', 'open'], ['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat']], m: s.trim },
    face: { row: [[3, 'toggles', [['MAIN', 1], ['PUMP', 1], ['LTS', 0]]], [2, 'guards', '', ['PROTON']], [3, 'studs', [['NOSE', 'on', 'panel'], ['TAIL', 'on', 'panel'], ['ION', 'cool', 'alt']]], [3, 'toggles', [['IFF', 1], ['NAV', 1], ['REC', 0]]]] },
    left: [
      [3.4, [[1, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL'], ['thrust', 'good', 'DRV'], ['heatNow', 'bad', 'GUN']]]]],
      [2.3, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]]
    ],
    right: [
      [3, [[1, 'arms', 'PROTON', { cols: 3 }]]],
      [2, [[1, 'signs', [['GUNS OUT', 'bad', 'gunsLocked'], ['HULL', 'bad', 'hull']]]]],
      [1.6, [[1, 'signs', [['OPEN', 'good', 'open'], ['SHUT', 'on', 'shut'], ['FIRE', 'bad', 'fire']], 3]]]
    ],
    cheeks: { cut: [[-0.083, -0.092], [0.083, -0.092], [0.083, 0.055], [0.05, 0.092], [-0.05, 0.092], [-0.083, 0.055]], x: 0.352, w: 0.148, h: 0.165 },
    look: { x: 0.29, trim: s.trim, m: grey, arm: [[0.25, -0.035, -0.575], [0.33, -0.085, -0.62], [0.42, -0.13, -0.66]], armR: 0.009, grips: true },
    floor: { lean: 0.03, top: grey, lip: s.trim },
    rib: { zs: [-0.5, -0.2, 0.1, 0.38], w: 0.036, m: s.frame },
    onLeft: [
      [-0.47, 0.19, [[2, [[1, 'text', 'WING VANES', 0.62]]], [6, [[1, 'signs', [['OPEN', 'good', 'open'], ['SHUT', 'on', 'shut']], 1], [1.2, 'dials', '', [['HYD', 0.7]]]]]]],
      [-0.24, 0.25, [[1, [[1, 'lever', 'THRUST', 'throttle', ['MAX', 'IDLE'], KNOBS.block(s), { long: 0.095 }], [1, 'lever', 'VANES', 'foils', ['OPEN', 'SHUT'], KNOBS.tee(s), { long: 0.08 }]]]]],
      [0.02, 0.22, [[2.4, [[1, 'speaker', 'CREW'], [1, 'knob', 'VOL']]], [2.4, [[1, 'signs', [['GUNNER', 'good', 'comms'], ['TAIL', 'good', 'panel']], 1]]]]],
      [0.27, 0.23, [[1, [[1, 'breakers', 'BUS A   BUS B', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']]]]]]
    ],
    onRight: [
      [-0.47, 0.19, [[1, [[1, 'guards', 'TORPEDO', ['ARM', 'DROP']], [1, 'knob', 'SPREAD', 5]]]]],
      [-0.23, 0.25, [[3, [[1, 'readout', 'FLIGHT DROID', 'cool', 6, 'droid']]], [2, [[1, 'card', 'ORDERS', '#7a221f'], [1, 'studs', [['CALL', 'cool', 'droid']]]]]]],
      [0.03, 0.22, [[2.2, [[1, 'socket', 'SUIT  AIR  VOICE', 3]]], [2, [[1, 'toggles', [['O2', 1], ['HEAT', 1], ['DRY', 0]]]]]]],
      [0.28, 0.23, [[1, [[1, 'vent', '']]]], { dots: 12 }]
    ],
    skirts: [['PACK 1', 'AIR', 'PACK 2'], ['TOOLS', 'AIR', 'RATIONS']],
    sit: { wide: 0.43, ribs: 4, head: 0.01 }
  });
  // the number each craft is known by, on enamel, and the one who sits here
  k.at(-0.352, -0.274, -0.462, -0.12, 0.62, 0, () => board(k, s, 0.13, 0.024, [[1, [[1, 'text', 'NO 7', 1.1], [2, 'text', 'PILOT SEAT 1 OF 3', 0.62]]]], { pad: 0.1, dots: 40, screws: false }));
  k.both(e => {
    onWall(k, s, sill, e, -0.33, 0.105, 0.2, 0.1, e < 0 ? [[1, [[1, 'text', 'CANOPY', 0.7]]], [2.4, [[1, 'guards', '', ['BLOW']], [1, 'studs', [['SEALED', 'good', 'panel']]]]]] : [[1, [[1, 'text', 'FIRE', 0.7]]], [2.4, [[1, 'guards', '', ['ENG L', 'ENG R']]]]], { lean: 0.03 });
    armRest(k, s, e * 0.553, -0.17, 0.17, 0.42);
    // each colour is a system; each clamp the same clamp
    loom(k, s, [[e * 0.4, -0.27, -0.72], [e * 0.52, -0.285, -0.42], [e * 0.56, -0.28, -0.05], [e * 0.565, -0.27, 0.46]], [[0.0065, s.trim], [0.0065, s.rubber], [0.0065, grey]], [0.2, 0.42, 0.64, 0.88]);
  });
  // behind the seat: the hatch through to the gunner, dogged shut, with a pane in it, and what each side of it holds
  k.at(0, 0.13, 0.475, 0, Math.PI, 0, () => {
    k.at(0, 0, -0.006, () => k.box(1.12, 0.36, 0.02, s.tub, 0.004));
    k.prism([[-0.19, -0.15], [0.19, -0.15], [0.23, -0.1], [0.23, 0.12], [0.18, 0.17], [-0.18, 0.17], [-0.23, 0.12], [-0.23, -0.1]], 0.024, s.shell, 0.006);
    k.at(0, 0.02, 0.008, HALF, 0, 0, () => k.lathe([[0.056, 0.02], [0.074, 0.02], [0.082, 0.012], [0.082, -0.006], [0.056, -0.006], [0.056, 0.02]].reverse(), s.trim, { seg: 28, sharp: 0.85 }));
    for (let i = 0; i < 8; i++) k.at(Math.cos((i * Math.PI) / 4) * 0.069, 0.02 + Math.sin((i * Math.PI) / 4) * 0.069, 0.03, () => k.bolt(0.0045, s.steel));
    k.at(0, 0.02, 0.004, () => k.lamp(0.1, 0.1, 0.003, 0x5c8fb0, 'panel', { round: true, level: 0.22, body: s.dark }));
    for (const x of [-0.19, 0.19]) for (const y of [-0.08, 0.1]) k.at(x, y, 0.02, 0, 0, x > 0 ? 0.5 : -0.5, () => k.box(0.018, 0.06, 0.016, s.steel, 0.004));
    k.at(0, -0.12, 0.014, () => k.grab(0.16, 0.03, 0.007, s.trim, s.gun));
    for (const e of [-1, 1]) k.at(e * 0.39, 0, 0.012, () => board(k, s, 0.2, 0.26, e > 0 ? [[2, [[1, 'text', 'FIRST AID', 0.8]]], [3, [[1, 'card', 'KIT', '#a83226']]], [2, [[1, 'grab']]]] : [[3, [[1, 'breakers', 'GUNNER', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']]]], [3, [[1, 'dials', '', [['AIR', 0.8], ['CELL', 0.65]]]]]], { dots: 14, body: 0.02 }));
  });
  bottle(k, s, 0.46, -0.27, 0.4, s.trim, { r: 0.042, h: 0.2 });
  mask(k, s, [0.31, -0.305, 0.07], 0.52, 0.32);
  // ---- outside: the long nose dropping away, and the two great intakes level with the pilot's shoulders
  k.outer(() => {
    nose(k, [[-5.3, 0.34, -1.25, -1.9, 0.5], [-5.05, 0.44, -0.95, -1.95, 0.6], [-3.4, 0.62, -0.5, -1.8, 0.6], [-1.12, 0.85, -0.17, -1.7, 0.54]], s.hull, (i, j) => (i === 0 || (i === 1 && j === 0) ? s.mark : s.hull));
    const f = [[-1.12, -0.17], [-0.2, -0.15], [1.6, -0.12]].map(([z, y], i) => [[0.46, 0.575, 0.575][i], y, z]),
      o = [[0.85, -0.85, -1.12], [1.05, -0.8, -0.2], [1.1, -0.8, 1.6]];
    k.both(e => {
      const m = l => l.map(([x, y, z]) => [x * e, y, z]);
      skin(k, m(f), m(o), s.hull, [0, -3, 0], { cell: 0.22 });
      // an engine: a wide oval mouth with a blade across it, a grille round its waist
      k.at(e * 2.35, -0.55, 0, () => {
        pod(k, 0, 0, -0.35, [[0.52, 0.5], [0.8, 0.02], [0.86, 0], [0.92, 0.06], [0.94, 0.9], [0.8, 1.05]], s.hull, 30);
        pod(k, 0, 0, 0.68, [[0.72, 0], [0.72, 1.5], [0.82, 1.55], [0.82, 2.6], [0.6, 3]], s.gun, 30);
        k.at(0, 0, 0.12, () => k.box(1.5, 0.16, 0.1, s.gun, 0.03));
        k.at(0, 0, 0.16, HALF, 0, 0, () => k.cyl(0.8, 0.8, 0.02, s.dark, 24));
        pod(k, 0, 0, -0.13, [[0.945, 0], [0.955, 0.02], [0.955, 0.2], [0.945, 0.22]], s.mark, 30);
        for (let i = 0; i < 7; i++) pod(k, 0, 0, 0.8 + i * 0.2, [[0.72, 0], [0.76, 0.02], [0.76, 0.08], [0.72, 0.1]], s.steel, 24);
      });
      // the wing past it, and its gun
      slab(k, [[e * 3.1, -0.1], [e * 10.6, 1.1], [e * 10.6, 1.9], [e * 3.1, 2.6]], -0.6, 0.16, s.hull);
      slab(k, [[e * 4.2, 0.25], [e * 5.0, 0.36], [e * 5.0, 2.42], [e * 4.2, 2.5]], -0.59, 0.165, s.mark);
      pod(k, e * 10.8, -0.6, -2.9, [[0.02, 0], [0.09, 0.02], [0.09, 0.3], [0.06, 0.34], [0.06, 2.8], [0.2, 3], [0.22, 5.2]], s.gun, 14);
    });
  });
}
