// The Underworld's cabins (sfcockpitcabins.js has the table).

import { along, board, bottle, cage, casting, caution, cheek, eject, flip, grip, HALF, KNOBS, latch, lerp, limb, loom, mask, materials, onePilot, onWall, pedals, pod, quilt, screens, seat, shelf, sight, skin, skirt, stick, wall, weld, under } from './sfcabinparts.js';
import { bare, paint, soft } from './sfcockpitkit.js';

// ---------------------------------------------------------------- Slave I

// Firespray-31: a police craft one hunter has made his own. It lands on its back and flies standing up, so the whole post
// hangs between two great bearings and turns with it; over the pilot goes one tall pane, bent back like a visor. Olive and
// dull red, everything worn where a gauntlet goes. What he carries for a living is close at hand: charges, tags, a cage.
export function slave1(k) {
  const s = materials({ shell: 0x5a6148, frame: 0x6e6f62, tub: 0x3d4136, trim: 0x7c2c1c, hull: 0x8d9484, mark: 0x3e5240, floor: 0x5b5c54, leather: 0x4a2f20, roll: 0x1d1b18, web: 0x7d7454, face: '#2a2c24', ink: '#d8d2b4', lit: { on: 0xff7a2a, good: 0xd8c04a, bad: 0xff2a18, cool: 0x7fb6c8 }, keys: { w: '#d8cfae', r: '#d6321c', g: '#a8a83a', a: '#e0862c', b: '#6f9db0' } });
  const red = paint(0x6d2015, 0.55),
    at = {
      a: [0.5, -0.15, -1.05],
      r0: [0.38, -0.15, -1.2],
      r1: [0.42, 0.13, -1.2],
      r2: [0.41, 0.41, -1.0],
      r3: [0.38, 0.63, -0.66],
      r4: [0.33, 0.75, -0.24],
      r5: [0.28, 0.76, 0.2],
      b: [0.68, -0.1, -0.45],
      p1: [0.71, 0.02, -0.32],
      p2: [0.7, 0.35, -0.14],
      p3: [0.58, 0.6, 0.02],
      p4: [0.43, 0.72, 0.2],
      c: [0.64, -0.06, 0.48],
      d: [0.6, 0.5, 0.48],
      t: [0.28, 0.74, 0.48]
    },
    sill = [at.a, at.b, at.c];
  cage(k, s, at, {
    to: [0, 0.05, 0],
    bars: [
      [['r0', 'r1', 'r2', 'r3', 'r4', 'r5'], 0.034, 0.046, { bolts: 0.09 }],
      [['a', 'p1', 'p2', 'p3', 'p4'], 0.05, 0.06, { bolts: 0.1, m: red }],
      [['-r2', 'r2'], 0.024, 0.032],
      [['r2', 'p2'], 0.024, 0.032],
      [['-r4', 'r4'], 0.034, 0.044],
      [['r4', 'p4'], 0.03, 0.04],
      // the seam where the side glass bends
      [['r1', 'p1'], 0.014, 0.018, { gasket: false, bolts: 0 }],
      [['-r0', 'r0', 'a'], 0.04, 0.04],
      [['-p4', '-r5', 'r5', 'p4'], 0.05, 0.05],
      [['a', 'b', 'c'], 0.05, 0.05, { gasket: false }],
      [['p2', 'd'], 0.03, 0.03, { gasket: false }],
      [['-a', 'a'], 0.03, 0.03, { gasket: false, bolts: 0 }]
    ],
    panes: [['-r0', 'r0', 'r1', '-r1'], ['-r1', 'r1', 'r2', '-r2'], ['-r2', 'r2', 'r3', '-r3'], ['-r3', 'r3', 'r4', '-r4'], ['-r4', 'r4', 'r5', '-r5'], ['r0', 'a', 'p1', 'r1'], ['r1', 'p1', 'p2', 'r2'], ['r2', 'p2', 'p3', 'r3'], ['r3', 'p3', 'p4', 'r4'], ['r4', 'p4', 'r5']],
    skins: [[['a', 'b', 'p1']], [['b', 'c', 'p1']], [['p1', 'c', 'd', 'p2']], [['p2', 'd', 'p3']], [['p3', 'd', 't', 'p4']], [['r5', 'p4', 't']], [['-r5', 'r5', 't', '-t']], [['-c', 'c', 'd', '-d']], [['-d', 'd', 't', '-t']], [['-a', 'a', 'r0', '-r0'], s.roll]]
  });
  onePilot(k, s, {
    sill,
    lip: { m: s.dark },
    warn: { w: 0.052, step: 0.058, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    face: { row: [[3, 'toggles', [['ENG 1', 1], ['ENG 2', 1], ['TURN', 0]]], [2, 'guards', '', ['CHARGE']], [3, 'studs', [['BLASTERS', 'on', 'panel'], ['BEAM', 'on', 'panel'], ['LINK', 'good', 'target']]], [2, 'guards', '', ['CAGE']]] },
    left: [[4, [[1, 'arms', 'ORDNANCE', { cols: 6 }]]], [3, [[2, 'text', 'SEISMIC', 0.6], [3, 'keys', '', ['rrw']]]]],
    right: [[5, [[2, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL'], ['thrust', 'good', 'ENG']]], [2, 'signs', [['SHIELD', 'bad', 'shieldLow'], ['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire'], ['ION', 'cool', 'ion']], 1]]], [2.6, [[1, 'keys', '', ['wwrww', 'wawwg']]]]],
    look: { x: -0.29, m: s.shell, trim: red, arm: [[-0.255, -0.035, -0.575], [-0.37, -0.1, -0.6], [-0.46, -0.13, -0.62]], armR: 0.009 },
    onLeft: [
      [-0.463, 0.142, [[2, [[1, 'text', 'JAMMER', 0.6]]], [5, [[1, 'knob', 'BAND'], [1, 'studs', [['ON', 'on', 'panel']]]]]]],
      [-0.26, 0.26, [[1, [[3, 'lever', 'ENGINES', 'throttle', ['FULL', 'IDLE'], KNOBS.tee(s), { long: 0.09, wide: 0.05 }], [1.6, 'dials', '', [['TEMP', 0.55]]]]]]],
      [-0.01, 0.2, [[3, [[1, 'speaker', 'COMMS'], [1, 'knob', 'CH']]], [2, [[1, 'signs', [['BOUNTY NET', 'on', 'comms']], 1]]]]],
      [0.21, 0.2, [[1, [[1, 'breakers', 'BREAKERS', ['E1', 'E2', 'G1', 'G2', 'SHD', 'TRN', 'JAM', 'CGE', 'LTS', 'AIR', 'NAV', 'COM']]]]]]
    ],
    onRight: [
      [-0.463, 0.142, [[2, [[1, 'text', 'TRACER', 0.6]]], [5, [[1, 'readout', '', 'on', 4]]]]],
      // three tags, each a name and a price
      [-0.26, 0.26, [[1, [[1, 'text', 'WARRANTS', 0.62]]], [2, [[1, 'card', '', '#a03420']]], [2, [[1, 'card', '', '#a87a28']]], [2, [[1, 'card', '', '#5d6a6e']]]]],
      [-0.01, 0.2, [[2, [[1, 'text', 'HOLD', 0.6]]], [4, [[1, 'dials', '', [['AIR', 0.5], ['BARS', 0.85]]]]], [2.6, [[1, 'signs', [['HELD', 'on', 'power']], 1]]]]],
      [0.21, 0.2, [[1, [[1, 'toggles', [['O2', 1], ['HTR', 0], ['PUMP', 1]]]]], [2, [[1, 'socket', 'SUIT', 2]]]]]
    ],
    sit: { wide: 0.46, ribs: 4, head: 0.05 }
  });
  k.both(e => {
    // the bearing the post hangs in: a toothed ring on the wall, a hub, a brake shoe above and below it
    k.at(e * 0.662, 0.16, 0.2, 0, 0, e * HALF, () => {
      k.lathe([[0.2, -0.012], [0.2, 0.026], [0.19, 0.036], [0.152, 0.036], [0.142, 0.026], [0.142, -0.012]], s.frame, { seg: 40 });
      k.lathe([[0.1, -0.012], [0.1, 0.044], [0.09, 0.054], [0.04, 0.054], [0.034, 0.064], [0, 0.064]], s.gun, { seg: 30 });
      for (let i = 0; i < 26; i++) k.at(Math.cos((i / 26) * Math.PI * 2) * 0.138, 0.012, Math.sin((i / 26) * Math.PI * 2) * 0.138, 0, -(i / 26) * Math.PI * 2, 0, () => k.box(0.014, 0.022, 0.014, s.steel, 0.002));
      for (let i = 0; i < 8; i++) k.at(Math.cos((i + 0.5) * HALF / 2) * 0.171, 0.036, Math.sin((i + 0.5) * HALF / 2) * 0.171, -HALF, 0, 0, () => k.bolt(0.0065, s.steel));
      for (let i = 0; i < 5; i++) k.at(Math.cos((i / 5) * Math.PI * 2) * 0.066, 0.054, Math.sin((i / 5) * Math.PI * 2) * 0.066, -HALF, 0, 0, () => k.bolt(0.006, s.steel));
      for (const q of [-1, 1]) k.at(0, 0.03, q * 0.145, () => k.box(0.08, 0.036, 0.04, red, 0.005));
    });
    // (and the arm from the hub down to the seat's frame: two rails, a ram between them, its hose)
    for (const z of [-0.026, 0.026]) k.beam([[e * 0.6, 0.13, 0.2 + z], [e * 0.57, -0.05, 0.22 + z], [e * 0.5, -0.3, 0.26 + z]], 0.016, 0.03, s.shell, { to: [0, 0, 0.2 + z], r: 0.004 });
    for (const [x, y, z] of [[0.594, 0.07, 0.207], [0.561, -0.085, 0.226], [0.512, -0.26, 0.254]]) k.at(e * x, y, z, () => k.box(0.03, 0.022, 0.056, s.gun, 0.004));
    k.tube([[e * 0.59, 0.06, 0.207], [e * 0.5617, -0.07, 0.2242]], 0.0085, s.steel);
    k.tube([[e * 0.567, -0.05, 0.221], [e * 0.514, -0.25, 0.253]], 0.0145, s.gun);
    k.tube([[e * 0.6, 0.09, 0.25], [e * 0.61, -0.02, 0.29], [e * 0.562, -0.135, 0.262], [e * 0.541, -0.15, 0.237]], 0.006, s.rubber, { ribs: 120 });
    loom(k, s, [[e * 0.665, -0.152, -0.6], [e * 0.636, -0.15, -0.5], [e * 0.636, -0.14, 0], [e * 0.612, -0.12, 0.46]], [[0.006, s.rubber], [0.0045, s.trim], [0.0045, s.rubber]], [0.18, 0.75, 0.93]);
  });
  // the left wall: charges, each in its cup with a strap over all of them
  k.at(-0.605, -0.212, -0.17, 0, 0.005, 0, () => {
    k.box(0.05, 0.03, 0.4, s.gun, 0.006);
    k.at(-0.02, 0.0375, 0, () => k.box(0.012, 0.105, 0.42, s.shell, 0.004));
    for (let i = 0; i < 4; i++) k.at(0.006, 0.05, -0.147 + i * 0.098, () => {
      k.lathe(Array.from({ length: 15 }, (_, j) => [0.0375 * Math.cos((j / 14 - 0.5) * Math.PI), 0.0372 * Math.sin((j / 14 - 0.5) * Math.PI)]), i === 3 ? red : s.steel, { seg: 28, sharp: -1 });
      k.torus(0.0372, 0.003, s.gun, { seg: 24, tube: 6 });
      k.at(0, 0.038, 0, () => k.cyl(0.008, 0.01, 0.008, red, 12));
      k.at(0, -0.032, 0, () => k.cyl(0.028, 0.032, 0.014, s.gun, 20));
    });
    k.beam([[0.049, 0.056, -0.204], [0.05, 0.056, 0], [0.049, 0.056, 0.204]], 0.018, 0.003, s.web, { to: [1, 0.056, 0], r: 0.001 });
    for (const z of [-0.2, 0.2]) k.at(0.016, 0.056, z, () => k.box(0.066, 0.026, 0.008, s.gun, 0.002));
  });
  // the right wall: a carbine in its clips, and binders on a hook behind it
  k.at(0.624, -0.165, -0.2, 0, 0, 0, () => {
    k.tube([[0, 0, -0.27], [0, 0, -0.02]], 0.0085, s.gun);
    k.tube([[0, 0, -0.29], [0, 0, -0.25]], 0.0125, s.gun);
    k.tube([[0, 0.034, -0.1], [0, 0.034, 0.05]], 0.0115, s.dark);
    k.at(0, -0.002, 0.03, () => k.box(0.026, 0.042, 0.17, s.gun, 0.006));
    k.at(0, -0.045, 0.062, -0.3, 0, 0, () => k.box(0.022, 0.06, 0.028, s.leather, 0.007));
    k.at(0, -0.008, 0.165, () => k.box(0.022, 0.06, 0.11, s.leather, 0.012));
    k.at(-0.0135, 0.004, 0.02, () => k.box(0.002, 0.01, 0.05, red, 0.0008));
    for (const z of [-0.13, 0.09]) {
      k.at(0.012, 0, z, () => k.box(0.034, 0.074, 0.02, s.shell, 0.004));
      k.at(-0.012, 0.014, z, () => k.box(0.006, 0.07, 0.014, s.web, 0.002));
    }
  });
  k.at(0.622, -0.18, 0.2, () => {
    k.at(0, 0.052, 0, () => k.box(0.03, 0.014, 0.02, s.steel, 0.004));
    for (const z of [-0.024, 0.028]) k.at(z > 0 ? -0.008 : 0.004, 0.004, z, 0.1, 0, HALF, () => k.torus(0.036, 0.007, s.steel, { seg: 28, tube: 8 }));
    k.at(-0.004, 0.036, 0.002, () => k.box(0.018, 0.02, 0.05, s.gun, 0.005));
    k.at(-0.0135, 0.036, 0.002, 0, -HALF, 0, () => k.lamp(0.012, 0.005, 0.003, 0xff3a20, 'power', { level: 0.8, body: s.dark }));
  });
  // on the left post, a scratch for every warrant paid
  // (it lies along the post, with the post's own slant)
  const post = [lerp(at.p1, at.p2, 0.3), lerp(at.p1, at.p2, 0.62)].map(([x, y, z]) => [-x + 0.031, y, z - 0.005]);
  k.on([0, 1, 1, 0].map((q, i) => { const [x, y, z] = post[i >> 1]; return [x + q * 0.034, y, z - q * 0.036]; }), () => k.at(0, 0, 0.008, () => k.panel(0.05, 0.11, p => {
    p.face('#4a2a20', { rough: 0.6 });
    for (let i = 0; i < 14; i++) {
      const c = i % 5 === 4,
        x = 0.9 + Math.floor(i / 5) * 1.35,
        n = i % 5;
      if (c) p.line([[x - 0.15, 8.6 - Math.floor(i / 15) * 3], [x + 1.05, 6.6]], 0.09, { color: '#c9b8a0', high: -0.4, rough: 0.4 });
      else p.line([[x + n * 0.27, 6.4], [x + n * 0.27 + 0.05, 8.8 - (n % 2) * 0.25]], 0.09, { color: '#c9b8a0', high: -0.4, rough: 0.4 });
    }
  }, red, { dots: 26 })));
  // overhead, on the hoop: the turn of the post, and the lamps
  k.at(0, 0.716, -0.215, 1.35, 0, 0, () => board(k, s, 0.36, 0.09, [[1, [[2, 'signs', [['UPRIGHT', 'good', 'power'], ['FLAT', 'on', 'open']]], [2, 'toggles', [['BRAKE', 1], ['LAMP', 1], ['BEACON', 0]]]]]], { body: 0.03, dots: 20 }));
  // ---- outside: the lip of the hull under the pane; the rest falls away under it
  k.outer(() => {
    const m = [[-0.55, -0.19, -1.08], [-0.4, -0.19, -1.26], [0.4, -0.19, -1.26], [0.55, -0.19, -1.08]],
      o = [[-1.2, -0.75, -1.3], [-0.7, -0.75, -1.9], [0.7, -0.75, -1.9], [1.2, -0.75, -1.3]];
    skin(k, m, o, s.hull, [0, -0.5, 0], { cell: 0.2 });
    skin(k, o, o.map(([x, , z]) => [x * 0.9, -4, z]), s.mark, [0, -2, 0], { cell: 0.5 });
  });
}

// ---------------------------------------------------------------- the StarViper

// StarViper: sold to one man's court and made to be seen arriving. Lacquer so dark a green it looks black, brass where
// others have steel, oxblood hide on every wall. One pane folded down the middle, and an armoured blade down its fold.
export function starviper(k) {
  const s = materials({ shell: 0x14241d, frame: 0x1c2b24, tub: 0x4a1a18, trim: 0xb08a3c, hull: 0x24382e, mark: 0xc79a1e, floor: 0x1a1613, leather: 0x451613, roll: 0x1a1412, web: 0x8c7038, face: '#101a15', ink: '#d9c48a', gloss: 0.62, lit: { on: 0xffb640, good: 0x7ce0a0, bad: 0xff3a2a, cool: 0x8fe0c8 }, keys: { w: '#e2d3a4', r: '#b3271c', g: '#4f9a72', b: '#6aa79a', a: '#c98d28' } });
  const brass = bare(0xc49a4c, 0.3),
    dull = bare(0x7d6433, 0.44),
    black = paint(0x0d1210, 0.22),
    at = {
      n: [0, -0.15, -1.3],
      a: [0.3, -0.146, -0.985],
      m: [0.68, -0.115, -0.5],
      b: [0.72, -0.085, 0],
      c: [0.66, -0.05, 0.49],
      N: [0, 0.5, -1.12],
      k: [0.34, 0.5, -0.86],
      K: [0.74, 0.13, -0.47],
      r0: [0, 0.58, -0.86],
      r1: [0.24, 0.6, -0.5],
      r2: [0.2, 0.61, -0.06],
      r3: [0, 0.61, 0.12],
      s1: [0.74, 0.13, -0.27],
      s2: [0.6, 0.36, -0.1],
      s3: [0.66, 0.2, 0.2],
      d: [0.6, 0.44, 0.49],
      t: [0.24, 0.62, 0.49]
    },
    sill = [at.a, at.m, at.b, at.c];
  s.trim = brass;
  cage(k, s, at, {
    to: [0, 0.05, 0],
    bars: [
      [['a', 'K'], 0.034, 0.05, { m: s.frame, bolts: 0 }],
      [['-k', 'N', 'k'], 0.05, 0.06, { bolts: 0.11 }],
      [['k', 'K'], 0.05, 0.06, { bolts: 0.11 }],
      [['-a', 'n', 'a'], 0.034, 0.036, { bolts: 0 }],
      [['a', 'm', 'b', 'c'], 0.054, 0.05, { gasket: false, bolts: 0 }],
      [['r0', 'r1', 'r2', 'r3'], 0.03, 0.04, { m: brass, bolts: 0 }],
      [['K', 's1', 's2'], 0.034, 0.044, { bolts: 0 }],
      [['s1', 's3', 's2'], 0.034, 0.044, { bolts: 0 }],
      [['m', 'K'], 0.045, 0.05, { bolts: 0 }]
    ],
    panes: [['n', 'a', 'k', 'N'], ['a', 'K', 'k'], ['a', 'm', 'K'], ['r0', 'r1', 'r2', 'r3', '-r2', '-r1'], ['s1', 's3', 's2']],
    skins: [
      [['N', 'k', 'r1', 'r0'], s.shell],
      [['k', 'K', 's2', 'r1'], s.shell],
      [['r1', 's2', 'r2'], s.shell],
      [['K', 's1', 's2'], s.shell],
      [['m', 'b', 's1', 'K'], s.shell],
      [['b', 'c', 's3', 's1'], s.leather],
      [['c', 'd', 's3'], s.leather],
      [['s2', 's3', 'd'], s.leather],
      [['r2', 's2', 'd', 't'], s.shell],
      [['-r2', 'r2', 't', '-t'], s.shell],
      [['-r2', 'r3', 'r2'], s.shell],
      [['-c', 'c', 'd', '-d'], s.tub],
      [['-d', 'd', 't', '-t'], s.tub]
    ]
  });
  // (the shelf's tip, in the point of the glass)
  wall(k, [[-0.32, -0.16, -0.96], [0.32, -0.16, -0.96], [0.02, -0.151, -1.31], [-0.02, -0.151, -1.31]], s.roll, [0, 9, 0]);
  // the bead at the foot of the fold, to steer by
  k.beam([[0, -0.1, -1.27], [0, -0.15, -1.285]], 0.012, 0.03, brass, { to: [0, 0, 0], r: 0.002 });
  onePilot(k, s, {
    sill,
    // a wing of black lacquer over the screens, swept back and up at its tips, a line of brass along its edge
    lip: { line: [[0, -0.084], [0.07, -0.0765], [0.2, -0.0735], [0.262, -0.077]], roll: black, thick: 0.036, tall: 0.012, r: 0.004, m: s.roll },
    plate: { line: [[-0.262, -0.231], [0.262, -0.231], [0.3, -0.175], [0.285, -0.1], [0.262, -0.0835], [-0.262, -0.0835], [-0.285, -0.1], [-0.3, -0.175]], m: black },
    warn: { split: 0.105, y: -0.081, z: -0.482, w: 0.05, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    cheeks: { x: 0.342, cut: [[-0.083, -0.04], [-0.03, -0.094], [0.055, -0.094], [0.1, -0.02], [0.055, 0.094], [-0.04, 0.094], [-0.083, 0.06]], m: black, w: 0.15 },
    face: { row: [[3, 'studs', [['NEAR', 'on', 'panel'], ['FAR', 'on', 'panel'], ['LINK', 'good', 'target']]], [2, 'guards', '', ['ARM']], [3, 'signs', [['ESCORT', 'good', 'comms'], ['BOOST', 'on', 'boost']]], [3, 'toggles', [['LAMPS', 1], ['TUNE', 1], ['IFF', 0]]]] },
    left: [[4, [[3, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']], 1], [2, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL']]]]], [3.4, [[1, 'dials', '', [['DRIVE', 0.62], ['CORE', 0.4]]]]]],
    right: [[3, [[1, 'arms', 'ORDNANCE', { cols: 6, round: true }]]], [3.4, [[1, 'dials', '', [['GUN L', 0.55], ['GUN R', 0.55]]]]], [2.2, [[1, 'signs', [['FIRE', 'bad', 'fire'], ['HULL', 'bad', 'hull']]]]]],
    look: { x: -0.29, round: true, m: black, trim: brass, arm: [[-0.25, -0.035, -0.575], [-0.34, -0.09, -0.6], [-0.42, -0.13, -0.62]], armR: 0.008 },
    floor: { lean: 0.04, lip: brass, top: black, side: black, wall: s.leather },
    rib: null,
    shelves: { x: 0.375, w: 0.19 },
    onLeft: [
      [-0.463, 0.142, [[2, [[1, 'text', 'TRIM', 0.6]]], [5, [[1, 'toggles', [['UPPER', 1], ['LOWER', 1], ['NOSE', 0]]]]]]],
      [-0.26, 0.26, [[1, [[3, 'lever', 'THROTTLE', 'throttle', ['FULL', 'IDLE'], KNOBS.ball(s), { long: 0.09, wide: 0.05 }], [1.6, 'dials', '', [['TEMP', 0.5]]]]]]],
      [-0.01, 0.2, [[3, [[1, 'speaker', 'COMMS'], [1, 'knob', 'CH']]], [2, [[1, 'signs', [['ESCORT', 'good', 'comms']], 1]]]]],
      [0.21, 0.2, [[1, [[1, 'breakers', 'BREAKERS', ['W1', 'W2', 'W3', 'W4', 'GUN', 'SHD', 'NAV', 'AIR', 'LTS', 'COM']]]]]]
    ],
    onRight: [
      [-0.463, 0.142, [[2, [[1, 'text', 'TARGETS', 0.6]]], [5, [[1, 'keys', '', ['wwrw', 'wgwa']]]]]],
      [-0.26, 0.26, [[1, [[3, 'lever', 'WINGS', 'foils', ['ATTACK', 'CRUISE'], KNOBS.tee(s), { long: 0.085, wide: 0.05 }], [2, 'signs', [['OPEN', 'good', 'open'], ['SHUT', 'on', 'shut']], 1]]]]],
      [-0.01, 0.2, [[2, [[1, 'text', 'CABIN', 0.6]]], [4, [[1, 'knob', 'AIR'], [1, 'knob', 'HEAT'], [1, 'knob', 'FILTER']]]]],
      [0.21, 0.2, [[1.4, [[1, 'guards', '', ['SCUTTLE']]]], [2, [[1, 'card', 'SEAL', '#7c1f1c']]]]]
    ],
    fly: { tall: 0.43 },
    sit: { wide: 0.48, ribs: 7, head: 0.06 },
    skirts: null
  });
  k.both(e => {
    // buttoned hide on the walls, in a frame of lacquer, a brass rail over it for the hand
    const face = (z, l) => {
      const p = along(sill, z),
        q = along(sill, z + 0.01),
        yaw = Math.atan2(q[0] - p[0], 0.01);
      k.at(e * (p[0] - 0.004), -0.21, z, 0, -e * HALF + e * yaw, 0, () => {
        k.pad(l, 0.17, 0.03, s.leather, 0.7);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) k.at(-l * 0.32 + i * l * 0.32 + (j ? l * 0.08 : -l * 0.08) * 0.5, -0.035 + j * 0.07, 0.0125, () => k.ball(0.0062, brass, { seg: 10 }));
      });
    };
    face(-0.33, 0.24);
    face(-0.08, 0.22);
    face(0.18, 0.26);
    k.tube([[e * 0.6, -0.1, -0.5], [e * 0.64, -0.088, -0.35], [e * 0.655, -0.075, 0], [e * 0.605, -0.045, 0.42]], 0.0095, brass, { seg: 12 });
    for (const [x, y, z] of [[0.614, -0.097, -0.45], [0.652, -0.076, -0.03], [0.61, -0.048, 0.38]]) k.at(e * x, y - 0.004, z, () => k.box(0.05, 0.022, 0.016, dull, 0.004));
    // the walls over the rail quilted the same way, in brass piping; the roof's lacquer on brass-edged ribs
    const q = p => [e * (p[0] - 0.006), p[1], p[2]];
    for (let i = 0; i < 9; i++) k.beam([q(lerp(at.b, at.c, (i + 0.5) / 9)), q(lerp(at.s3, at.d, (i + 0.5) / 9))].map(p => [p[0], p[1] + 0.012, p[2]]), 0.05, 0.026, s.leather, { to: [0, 0.2, 0.2], r: 0.012 });
    for (const [a, b] of [[at.b, at.s3], [at.s3, at.d]]) k.beam([q(a), q(b)], 0.012, 0.03, brass, { to: [0, 0.2, 0.2], r: 0.002 });
    k.beam([[e * 0.27, 0.578, -0.473], [e * 0.57, 0.35, -0.11]], 0.03, 0.022, black, { to: [0, 0, -0.2], r: 0.004 });
    k.beam([[e * 0.275, 0.561, -0.47], [e * 0.565, 0.338, -0.115]], 0.006, 0.006, brass, { to: [0, 0, -0.2], r: 0.001 });
    k.beam([[e * 0.22, 0.595, 0.1], [e * 0.58, 0.42, 0.42]], 0.03, 0.022, black, { to: [0, 0, 0], r: 0.004 });
    // a rest for the arm outboard of the panels, on a brass foot, and a drawer's front under it
    k.at(e * 0.565, -0.296, 0.06, () => {
      k.pad(0.12, 0.045, 0.4, s.leather, 0.65);
      k.at(0, -0.024, 0, () => k.box(0.1, 0.012, 0.37, brass, 0.003));
    });
    // a lamp in a brass cup on the post
    k.at(e * 0.69, 0.03, -0.4, 0, -e * 1.25, 0, () => k.at(0, 0, 0, HALF, 0, 0, () => {
      k.lathe([[0.022, 0], [0.03, 0.004], [0.031, 0.018], [0.026, 0.022], [0.023, 0.018], [0.02, 0.012], [0, 0.012]], brass, { seg: 24 });
      k.at(0, 0.013, 0, -HALF, 0, 0, () => k.lamp(0.034, 0.034, 0.006, 0xffc873, 'power', { round: true, level: 1.3, body: dull }));
    }));
    latch(k, s, e * 0.616, -0.055, 0.27, { m: brass });
  });
  // (and the wall behind the seat)
  quilt(k, s, [[0.62, -0.05, 0.476], [-0.62, -0.05, 0.476], [-0.56, 0.43, 0.476], [0.56, 0.43, 0.476]], 8, 4, { stud: brass });
  // the small safe in the right wall behind the arm: what is carried for the prince
  k.at(0.618, -0.215, 0.4, 0, -HALF - 0.12, 0, () => {
    k.box(0.15, 0.17, 0.05, black, 0.006);
    k.at(0, 0, 0.026, () => k.box(0.124, 0.144, 0.008, s.shell, 0.004));
    k.at(-0.01, 0.012, 0.032, HALF, 0, 0, () => k.lathe([[0, 0.012], [0.02, 0.012], [0.026, 0.004], [0.034, 0.002], [0.034, 0]].reverse(), brass, { seg: 28 }));
    k.at(0.043, 0.012, 0.034, () => k.box(0.01, 0.06, 0.012, brass, 0.003));
    k.at(0, -0.05, 0.031, () => k.lamp(0.012, 0.005, 0.002, 0x7ce0a0, 'power', { level: 0.9, body: dull }));
  });
  mask(k, s, [0.302, -0.305, 0.004], 0.58, 0.28);
  // over the head: a plate of brass with the four wings on it, each lit when it stands where it should
  k.at(0, 0.6, 0.24, HALF, 0, 0, () => board(k, s, 0.34, 0.16, [[1.4, [[1, 'signs', [['WING 1', 'good', 'open'], ['WING 2', 'good', 'open'], ['WING 3', 'good', 'open'], ['WING 4', 'good', 'open']]]]], [2, [[2, 'toggles', [['ROOF', 1], ['DOME', 0]]], [1, 'guards', '', ['EJECT']]]]], { body: 0.02, dots: 20 }));
  // ---- outside: a short brow under the glass, guns on both sides ringed yellow and black, four swept wings behind them
  k.outer(() => {
    const m = [[-0.68, -0.15, -0.5], [-0.3, -0.18, -1.01], [0, -0.185, -1.34], [0.3, -0.18, -1.01], [0.68, -0.15, -0.5]],
      o = [[-1.3, -0.55, -0.7], [-0.75, -0.6, -1.7], [0, -0.62, -2.4], [0.75, -0.6, -1.7], [1.3, -0.55, -0.7]];
    skin(k, m, o, s.hull, [0, -2, 0], { cell: 0.2 });
    skin(k, o, o.map(([x, , z]) => [x * 0.8, -2.2, z * 0.9]), s.tub, [0, -1, 0], { cell: 0.5 });
    k.both(e => {
      skin(k, [[0.7, -0.12, -0.5], [0.76, -0.1, 0], [0.7, -0.08, 0.9]].map(([x, y, z]) => [e * x, y, z]), [[1.4, -0.5, -0.7], [2, -0.35, 0.2], [2, -0.3, 1.6]].map(([x, y, z]) => [e * x, y, z]), s.hull, [0, -2, 0], { cell: 0.25 });
      for (const [dx, dy] of [[0, 0.09], [-0.09, -0.05], [0.09, -0.05]]) pod(k, e * 2.8 + dx, 0.8 + dy, -1.95, [[0, 0.02], [0.035, 0], [0.045, 0.02], [0.045, 1.4], [0.06, 1.42], [0.06, 2.4]], s.gun, 12);
      for (let i = 0; i < 6; i++) pod(k, e * 2.8, 0.8, -0.95 + i * 0.09, [[0.17, 0], [0.175, 0.004], [0.175, 0.086], [0.17, 0.09]], i % 2 ? s.gun : s.mark, 22);
      pod(k, e * 2.8, 0.8, -0.41, [[0.16, 0], [0.24, 0.12], [0.26, 0.7], [0.24, 2.1], [0.1, 2.4], [0, 2.4]], s.hull, 24);
      k.beam([[e * 0.75, 0.1, 1.2], [e * 2.7, 0.72, 0.9]], 0.5, 0.12, s.hull, { to: [0, 4, 1], r: 0.02 });
      for (const up of [1, -1]) k.at(e * 2.8, 0.8, 1.3, 0, 0, -e * up * 0.55, () => {
        const w = [[0, 0.1], [0.55, 0.5], [0.4, 2.4], [0.05, 3.5], [-0.35, 3.4], [-0.55, 1.6], [-0.5, 0.1]].map(([a, b]) => [a, up * b]);
        k.at(0, 0, 0, 0, HALF, 0, () => k.prism(up > 0 ? w : w.slice().reverse(), 0.09, s.hull, 0.012, { back: true }));
        k.at(0, up * 2.6, 0.1, () => k.box(0.1, 1.1, 0.1, s.mark, 0.01));
      });
    });
  });
}

// ---------------------------------------------------------------- the Hound's Tooth

// YV-666: a freighter's bridge, high at the front of a brick of a ship, bought by a hunter with claws. Everything a hand
// must hold was cut off and made again half as large; the rails are scored where he pulls himself up. Rust red and hide.
export function houndstooth(k) {
  const s = materials({ shell: 0x5a4030, frame: 0x6f4a33, tub: 0x33281f, trim: 0x9a5a1c, hull: 0x8a4a2b, mark: 0x5a2c1a, floor: 0x4a4139, leather: 0x4a3b22, roll: 0x231c16, web: 0x7a6a44, face: '#241d16', ink: '#d9b98a', lit: { on: 0xff8a26, good: 0xb8d048, bad: 0xff3418, cool: 0x5fc0b0 }, keys: { w: '#cdb98c', r: '#b8331c', g: '#7d9a3a', b: '#4f9a90', a: '#c97f22' } });
  const old = bare(0x8a7a66, 0.4),
    hide = soft(0x5d5a34, 0.7),
    at = {
      a: [0.52, -0.15, -1.22],
      A: [0.47, 0.5, -1.04],
      b: [0.93, -0.12, -0.72],
      B: [0.85, 0.5, -0.6],
      c: [0.98, -0.07, 0.49],
      C: [0.9, 0.56, 0.49],
      e: [0.97, -0.09, 0.02],
      E: [0.88, 0.53, 0.02]
    },
    sill = [at.a, at.b, at.c];
  cage(k, s, at, {
    to: [0, 0.05, 0],
    bars: [
      [['a', 'A'], 0.075, 0.1, { bolts: 0.1, r: 0.012 }],
      [['b', 'B'], 0.085, 0.1, { bolts: 0.1, r: 0.012 }],
      [['e', 'E'], 0.085, 0.08, { bolts: 0.12, r: 0.012 }],
      [['-B', '-A', 'A', 'B'], 0.13, 0.12, { bolts: 0.12, m: s.shell, r: 0.014 }],
      [['B', 'E', 'C'], 0.1, 0.09, { bolts: 0.14, m: s.shell, r: 0.012 }],
      [['a', 'b', 'c'], 0.08, 0.07, { gasket: false, bolts: 0.13, r: 0.012 }],
      [['-a', 'a'], 0.05, 0.04, { bolts: 0 }]
    ],
    panes: [['-a', 'a', 'A', '-A'], ['a', 'b', 'B', 'A'], ['b', 'e', 'E', 'B']],
    skins: [[['e', 'c', 'C', 'E'], s.shell], [['-A', 'A', 'B', '-B'], s.tub], [['-B', 'B', 'E', '-E'], s.tub], [['-E', 'E', 'C', '-C'], s.tub], [['-c', 'c', 'C', '-C'], s.tub]]
  });
  // ribs under the roof, deep as a hold's, and a lamp in a guard between two of them
  for (const [z, x] of [[-0.72, 0.71], [-0.3, 0.88], [0.2, 0.92]]) k.beam([[-x, 0.483, z], [0, 0.5, z], [x, 0.483, z]], 0.06, 0.05, s.frame, { to: [0, 0, z], r: 0.008 });
  // (the front one's ends stand in shoes on the windows' beam)
  k.both(e => k.at(e * 0.705, 0.478, -0.72, 0, 0, 0, () => k.box(0.085, 0.066, 0.082, s.frame, 0.008)));
  k.at(-0.42, 0.485, -0.5, HALF, 0, 0, () => {
    k.box(0.2, 0.11, 0.03, s.gun, 0.01);
    k.at(0, 0, 0.018, () => k.lamp(0.16, 0.07, 0.006, 0xffb060, 'power', { level: 1.1, body: s.dark }));
    for (let i = 0; i < 5; i++) k.at(-0.06 + i * 0.03, 0, 0.0265, () => k.box(0.005, 0.088, 0.005, s.steel, 0.002));
    for (const y of [-0.044, 0.044]) k.at(0, y, 0.0205, () => k.box(0.186, 0.006, 0.016, s.steel, 0.002));
    k.both(e => k.at(e * 0.09, 0, 0.0205, () => k.box(0.006, 0.094, 0.016, s.steel, 0.002)));
  });
  onePilot(k, s, {
    sill,
    // one slab of old plate with its corners torched off, and three hoods of rolled hide laced on
    lip: { line: [[0, -0.077], [0.215, -0.077], [0.246, -0.0815]], socket: 0.885, roll: hide, thick: 0.06, tall: 0.014, r: 0.006 },
    plate: { line: [[-0.268, -0.24], [0.268, -0.24], [0.305, -0.205], [0.305, -0.105], [0.268, -0.083], [-0.268, -0.083], [-0.305, -0.105], [-0.305, -0.205]], m: s.frame, deep: 0.06 },
    warn: { x: 0.163, y: -0.0815, z: -0.469 },
    cheeks: { x: 0.374, w: 0.16, h: 0.165, cut: [[-0.09, -0.095], [0.06, -0.095], [0.1, -0.055], [0.1, 0.07], [0.075, 0.095], [-0.09, 0.095]], m: s.frame, body: 0.045 },
    face: { row: [[3, 'toggles', [['ENG 1', 1], ['ENG 2', 1], ['ENG 3', 1]]], [2, 'guards', '', ['ARM']], [3, 'studs', [['QUAD', 'on', 'panel'], ['TURRET', 'on', 'panel'], ['ALT', 'cool', 'alt']]], [2, 'guards', '', ['CAGES']]] },
    left: [[4, [[3, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]], [2, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL']]]]], [3.6, [[1, 'dials', '', [['ENG', 0.6], ['COIL', 0.45]]]]]],
    right: [[4, [[1, 'arms', 'ORDNANCE', { cols: 3 }]]], [3, [[1, 'signs', [['LOCK', 'bad', 'lock'], ['HULL', 'bad', 'hull'], ['HEAT', 'on', 'heat'], ['FIRE', 'bad', 'fire']]]]]],
    look: { x: 0.292, m: s.frame, trim: s.trim, grips: true, arm: [[0.26, -0.035, -0.575], [0.42, -0.08, -0.6], [0.62, -0.13, -0.66]], armR: 0.013 },
    floor: { lean: 0.03, lip: s.frame, top: s.shell },
    rib: { w: 0.06, d: 0.03, zs: [-0.5, -0.05, 0.4] },
    shelves: { x: 0.4, w: 0.23 },
    onLeft: [
      [-0.457, 0.154, [[2, [[1, 'text', 'SCENT LOCK', 0.7]]], [5, [[2, 'knob', 'RANGE'], [2, 'studs', [['HUNT', 'on', 'panel']]]]]]],
      [-0.24, 0.25, [[1, [[1, 'text', '', 1]]]]],
      [0.02, 0.22, [[3, [[2, 'speaker', 'COMMS'], [2, 'knob', 'CH']]], [2, [[1, 'signs', [['GUILD', 'on', 'comms'], ['PUP', 'good', 'panel']]]]]]],
      [0.26, 0.22, [[1, [[1, 'breakers', 'BREAKERS', ['E1', 'E2', 'E3', 'QU', 'TUR', 'ION', 'SHD', 'CGE', 'LTS', 'AIR', 'DOR', 'COM']]]]]]
    ],
    onRight: [
      [-0.457, 0.154, [[2, [[1, 'text', 'BOUNTY', 0.7]]], [2.4, [[1, 'card', '', '#8a3a1c']]], [2.4, [[1, 'card', '', '#5c6a30']]]]],
      [-0.24, 0.25, [[1.2, [[1, 'text', 'CAGES 1 - 4', 0.72]]], [4, [[1, 'studs', [['1', 'good', 'power'], ['2', 'good', 'power'], ['3', 'bad', 'panel'], ['4', 'good', 'power']]]]], [3, [[1, 'guards', '', ['STUN', 'VENT', 'OPEN']]]]]],
      [0.02, 0.22, [[1, [[1, 'dials', 'HOLD', [['AIR', 0.5], ['WARM', 0.8]]]]]]],
      [0.26, 0.22, [[1, [[1, 'toggles', [['HUMID', 1], ['WARM', 1], ['DARK', 0]]]]], [2, [[1, 'socket', 'SUIT', 2]]]]]
    ],
    fly: { tall: 0.42, make: () => {
      // (a grip for a fist twice as wide as ours, wound with hide, with a guard over the knuckles)
      k.lathe([[0.02, -0.075], [0.029, -0.07], [0.031, -0.02], [0.027, 0.0], [0.033, 0.03], [0.034, 0.055], [0.022, 0.066], [0, 0.068]], hide, { seg: 18, sharp: 0.2 });
      for (let i = 0; i < 6; i++) k.at(0, -0.058 + i * 0.018, 0, HALF, 0.1, 0, () => k.torus(0.0315, 0.0028, s.roll, { seg: 20, tube: 6 }));
      k.tube([[0, 0.058, -0.02], [0, 0.066, -0.066], [0, 0.0, -0.082], [0, -0.066, -0.06], [0, -0.07, -0.02]], 0.0075, old, { seg: 10 });
      k.at(0.012, 0.068, 0.008, -0.5, 0, 0, () => k.lamp(0.016, 0.016, 0.008, s.lit.bad, 'arm1', { round: true, level: 1.2, body: s.dark }));
      k.at(-0.016, 0.066, 0.008, -0.5, 0, 0, () => k.knob(0.008, 0.01, s.gun));
    } },
    feet: [0.15, -0.7, -0.9],
    sit: { wide: 0.56, ribs: 4, head: 0.07, back: 0.42 },
    pull: false
  });
  // the engines' levers: two bars with the thickness of a wrist, standing in one long slot
  k.at(-0.4, -0.302, -0.24, () => {
    k.at(0, 0, 0, () => k.box(0.17, 0.02, 0.23, s.gun, 0.006));
    k.both(e => k.at(e * 0.038, 0.0105, 0, () => k.box(0.018, 0.002, 0.19, s.dark, 0.0008)));
    k.mover('throttle', [0, -0.06, 0], () => k.both(e => {
      k.tube([[e * 0.038, -0.04, 0], [e * 0.038, 0.122, 0.004]], 0.0095, old, { seg: 12 });
      k.at(e * 0.038, 0.125, 0.004, 0, 0, HALF, () => k.lathe([[0, -0.034], [0.012, -0.036], [0.026, -0.033], [0.022, -0.01], [0.025, 0.01], [0.022, 0.02], [0.026, 0.033], [0.012, 0.036], [0, 0.034]], e > 0 ? hide : s.leather, { seg: 16, sharp: 0.2 }));
    }), false, 0.65);
    for (let i = 0; i < 6; i++) k.at(-0.075, 0.0115, -0.085 + i * 0.034, () => k.box(0.012, 0.002, 0.004, s.trim, 0.0006));
  });
  // rails along both walls to pull a heavy body up by, bright where the claws go
  k.both(e => {
    k.tube([[e * 0.9, -0.07, -0.62], [e * 0.86, -0.02, -0.56], [e * 0.88, -0.005, 0.02], [e * 0.89, 0.0, 0.36], [e * 0.95, -0.05, 0.42]], 0.021, old, { seg: 14 });
    for (const z of [-0.36, 0.1]) for (let i = 0; i < 4; i++) k.at(e * 0.872, -0.008, z + i * 0.017, 0.35, 0, 0, () => k.torus(0.0215, 0.0016, s.dark, { seg: 16, tube: 5 }));
    for (const z of [-0.2, 0.24]) k.at(e * 0.918, -0.025, z, () => k.box(0.08, 0.05, 0.05, s.frame, 0.008));
    // outboard of the panels: plate with a lashed crate on one side and shells for the quad gun on the other
    k.at(e * 0.72, -0.312, 0.16, () => k.box(0.26, 0.02, 0.5, s.gun, 0.005));
    onWall(k, s, sill, e, -0.27, 0.146, 0.29, 0.12, e < 0 ? [[2, [[2, 'readout', 'TRAIL', 'on', 5], [2, 'keys', '', ['wwrw', 'wawg']]]], [1, [[1, 'text', 'QUARRY', 0.8]]]] : [[2, [[1, 'signs', [['CELL 1', 'good', 'power'], ['CELL 2', 'good', 'power'], ['CELL 3', 'bad', 'panel'], ['CELL 4', 'good', 'power']]]]], [2, [[2, 'dials', '', [['O2', 0.6]]], [2, 'guards', '', ['FLOOD']]]]], { dots: 18, lean: 0.03 });
    loom(k, s, [[e * 0.935, -0.247, -0.045], [e * 0.897, -0.243, 0.03], [e * 0.885, -0.235, 0.2], [e * 0.88, -0.225, 0.47]], [[0.011, s.rubber], [0.008, s.trim], [0.008, s.rubber]], [0.6, 0.92]);
    k.at(e * 0.94, -0.247, -0.05, () => k.box(0.075, 0.085, 0.05, s.gun, 0.005));
  });
  // hide with the scales still on it over the metal by his shoulders, and between the ribs overhead a lattice to hang things from
  k.both(e => quilt(k, s, flip(e, [[0.965, -0.02, 0.09], [0.965, -0.01, 0.46], [0.905, 0.5, 0.46], [0.89, 0.47, 0.09]]), 6, 7, { stud: null, out: 0.012, make: (q, w, h, i, j) => k.at((j % 2 ? 0.25 : -0.25) * w, 0, 0, -0.35, 0, 0, () => k.pad(w * 1.12, h * 1.35, 0.018, (i + j) % 3 ? hide : s.leather, 0.8, 4)) }));
  for (let i = 0; i < 9; i++) k.at(-0.68 + i * 0.17, 0.505, -0.05, () => k.box(0.02, 0.018, 0.5, s.gun, 0.003));
  for (const z of [-0.18, 0.08]) k.tube([[-0.8, 0.488, z], [0.8, 0.488, z]], 0.009, old, { straight: true });
  for (const [x, z] of [[-0.5, 0.08], [0.32, -0.18], [0.55, 0.08]]) k.at(x, 0.462, z, 0, 0.4, 0, () => (k.at(0, 0, 0, HALF, 0, 0, () => k.torus(0.022, 0.005, s.steel, { seg: 18, arc: [-1.5, 3] })), k.at(0, 0.024, 0, () => k.cyl(0.006, 0.006, 0.014, s.gun, 10))));
  // stun cuffs for something large, chained to an eye in the console
  k.at(0.73, -0.302, 0.02, () => {
    for (const x of [-0.05, 0.06]) k.at(x, 0.014, 0.03, 0, 0.2, 0, () => (k.torus(0.05, 0.014, old, { seg: 26, tube: 10 }), k.at(0, 0, 0.05, () => k.box(0.034, 0.03, 0.026, s.gun, 0.005)), k.at(0, 0.0165, 0.05, -HALF, 0, 0, () => k.lamp(0.012, 0.008, 0.004, s.lit.bad, 'panel', { level: 0.9, body: s.dark }))));
    for (let i = 0; i < 5; i++) k.at(-0.02 + i * 0.011, 0.012, 0.03, i % 2 ? HALF : 0, 0, 0.4, () => k.torus(0.009, 0.0025, s.gun, { seg: 12, tube: 5 }));
  });
  // cells for the big gun in their rack, one gone
  k.at(-0.73, -0.302, 0.16, () => {
    k.box(0.2, 0.03, 0.34, s.shell, 0.006);
    for (let i = 0; i < 8; i++) if (i !== 5) k.at(i % 2 ? 0.045 : -0.045, 0.02, -0.12 + Math.floor(i / 2) * 0.08, () => {
      k.lathe([[0.03, -0.01], [0.03, 0.055], [0.024, 0.064], [0.012, 0.066], [0.012, 0.074], [0, 0.074]], i % 3 ? old : s.trim, { seg: 18 });
      for (const y of [0.006, 0.044]) k.at(0, y, 0, () => k.torus(0.03, 0.0026, s.gun, { seg: 18, tube: 6 }));
    });
    k.beam([[-0.09, 0.01, -0.166], [-0.09, 0.045, -0.155], [-0.09, 0.045, 0.155], [-0.09, 0.01, 0.166]], 0.008, 0.02, s.web, { to: [1, 0.05, 0], r: 0.001 });
  });
  // braces on the wall behind, each side of the door
  k.both(e => {
    for (const x of [0.5, 0.72]) k.at(e * x, -0.13, 0.47, () => k.box(0.05, 1.28, 0.04, s.frame, 0.008));
    k.beam([[e * 0.46, -0.06, 0.462], [e * 0.86, 0.46, 0.462]], 0.04, 0.03, s.frame, { to: [0, 0, 0], r: 0.006 });
    k.at(e * 0.86, 0.1, 0.474, 0, Math.PI, 0, () => board(k, { ...s, big: 2.6 }, 0.13, 0.3, [[2, [[1, 'vent', '']]], [1, [[1, 'studs', [['HEAT', 'on', 'power']]]]]], { dots: 14, body: 0.02 }));
  });
  // the wall behind: a door for something seven feet tall, dogged shut
  k.at(0, 0.02, 0.48, 0, Math.PI, 0, () => {
    k.prism([[-0.36, -0.8], [0.36, -0.8], [0.36, 0.32], [0.26, 0.44], [-0.26, 0.44], [-0.36, 0.32]], 0.04, s.shell, 0.01);
    for (const y of [-0.5, 0.1]) k.at(0, y, 0.03, () => k.box(0.62, 0.07, 0.03, s.frame, 0.008));
    k.at(0.3, -0.1, 0.034, () => k.box(0.03, 0.5, 0.03, s.trim, 0.005));
    k.at(-0.26, 0.24, 0.026, () => k.sign('HOLD', 0.12, 0.04, s.lit.on, 'power', { size: 0.6 }));
  });
  // ---- outside: the front of the brick falls away under the windows; the wings' ends stand out far to the sides
  k.outer(() => {
    const m = [[-1.0, -0.17, -0.7], [-0.55, -0.19, -1.26], [0.55, -0.19, -1.26], [1.0, -0.17, -0.7]],
      o = [[-2.6, -0.62, -0.9], [-2.2, -0.68, -2.3], [2.2, -0.68, -2.3], [2.6, -0.62, -0.9]];
    skin(k, m, o, s.hull, [0, -3, 0], { cell: 0.3 });
    skin(k, o, o.map(([x, , z]) => [x, -9, z * 0.9]), s.mark, [0, -5, 0], { cell: 0.8 });
    k.both(e => {
      skin(k, [[1.02, -0.14, -0.7], [1.05, -0.1, 0], [1.05, -0.1, 2]].map(([x, y, z]) => [e * x, y, z]), [[2.6, -0.6, -0.9], [2.7, -0.55, 0], [2.7, -0.5, 4]].map(([x, y, z]) => [e * x, y, z]), s.hull, [0, -3, 0], { cell: 0.3 });
      for (let i = 0; i < 3; i++) k.at(e * (1.7 + i * 0.3), -0.36 - i * 0.06, -0.2, 0, 0, -e * 0.24, () => k.box(0.2, 0.05, 0.9, i === 1 ? s.gun : s.mark, 0.01));
      k.at(e * 1.6, -0.36, -1.35, () => (k.box(0.28, 0.16, 0.3, s.gun, 0.03), k.both(q => pod(k, q * 0.07, 0.02, -0.75, [[0, 0.01], [0.022, 0], [0.028, 0.02], [0.028, 0.6]], s.gun, 10))));
    });
  });
}

// ---------------------------------------------------------------- the syndicate's fighter

// A raider's craft: three wrecks welded into one. The tub is from a freighter's lifeboat, the canopy from something faster,
// and a pipe cut to length holds the right side of it up. Each panel is another craft's, in another craft's paint.
export function pirate(k) {
  const s = materials({ shell: 0x6d6f6a, frame: 0x5f625f, tub: 0x3a3d3b, trim: 0xa8561c, hull: 0x9aa29c, mark: 0xa8561c, floor: 0x54524c, leather: 0x3a3a30, roll: 0x1e1d1a, web: 0x86784e, face: '#2b2d2b', lit: { on: 0xffa030, cool: 0x6fd0c0 } });
  const green = paint(0x47604a, 0.56),
    blue = paint(0x3c5468, 0.55),
    rust = paint(0x6e3a22, 0.72),
    raw = bare(0x85857f, 0.46),
    slag = bare(0x565049, 0.5),
    at = {
      a: [0.44, -0.15, -1.04],
      T: [0.25, 0.47, -0.46],
      b: [0.57, -0.1, -0.14],
      c: [0.56, -0.05, 0.49],
      u: [0.25, 0.53, 0.12],
      v: [0.25, 0.53, 0.49]
    },
    sill = [at.a, at.b, at.c];
  cage(k, s, at, {
    to: [0, 0.05, -0.1],
    bars: [
      [['a', 'T'], 0.036, 0.05, { bolts: 0.1 }],
      [['-T', 'T'], 0.04, 0.05, { m: blue, bolts: 0.08 }],
      [['b', 'u'], 0.044, 0.044, { bolts: 0.1 }],
      [['T', 'u', 'v'], 0.034, 0.04, { bolts: 0.1 }],
      [['-u', 'u'], 0.04, 0.04, { bolts: 0.09 }],
      [['a', 'b', 'c'], 0.05, 0.05, { gasket: false, bolts: 0.12 }],
      [['-a', 'a'], 0.03, 0.03, { bolts: 0 }]
    ],
    panes: [['-a', 'a', 'T', '-T'], ['a', 'b', 'u', 'T'], ['-T', 'T', 'u', '-u']],
    skins: [[['b', 'c', 'v', 'u'], s.shell], [['-u', 'u', 'v', '-v'], blue], [['-c', 'c', 'v', '-v'], s.tub]]
  });
  // the pipe: from the sill up to the right post, where the old frame let go; pads and weld at both ends
  k.tube([[0.535, -0.09, -0.52], [0.33, 0.29, -0.62]], 0.0155, rust, { seg: 14 });
  k.at(0.535, -0.095, -0.52, 0, 0, 0.3, () => k.box(0.07, 0.022, 0.07, raw, 0.004));
  k.at(0.322, 0.3, -0.624, 0, 0, 0.36, () => k.box(0.022, 0.07, 0.06, raw, 0.004));
  // (run on with a hand torch: a thick, uneven fillet from the pad up on to the pipe)
  limb(k, [0.004, 0.012, 0.02, 0.029].map(t => [0.535 - 0.463 * t, -0.09 + 0.858 * t, -0.52 - 0.226 * t]), [0.027, 0.023, 0.0185, 0.0165], slag, { seg: 22, steps: 3, rough: 0.07 });
  onePilot(k, s, {
    sill,
    // three pieces: a green housing round the left screen, bare plate for the middle one, a blue one lower on the right
    lip: { line: [[0, -0.0775], [0.09, -0.0775], [0.262, -0.0795]], thick: 0.03, tall: 0.011, m: s.roll, roll: s.rubber },
    plate: { line: [[-0.265, -0.231], [0.265, -0.231], [0.285, -0.21], [0.275, -0.0865], [-0.268, -0.0835], [-0.29, -0.12]], m: raw },
    warn: { split: 0.163, step: 0.05, y: -0.0815, z: -0.484, w: 0.047, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    face: { row: [[4, 'toggles', [['PWR', 1], ['PUMP', 1], ['IFF', 0], ['VENT', 1]]], [2, 'guards', '', ['ORDNANCE']], [2, 'studs', [['GUNS', 'on', 'panel'], ['ALT', 'cool', 'alt']]], [3, 'toggles', [['LAMPS', 1], ['HAIL', 0], ['TRACK', 1]]]] },
    left: null,
    right: null,
    look: { x: -0.288, m: green, trim: s.trim, arm: [[-0.25, -0.035, -0.575], [-0.36, -0.09, -0.6], [-0.45, -0.13, -0.6]], armR: 0.01 },
    floor: { lean: 0.02, top: green },
    rib: null,
    onLeft: [
      [-0.463, 0.142, [[2, [[1, 'text', 'TRANSPONDER', 0.5]]], [4, [[1, 'knob', 'NAME'], [1, 'studs', [['MASKED', 'on', 'panel']]]]]]],
      [-0.26, 0.26, [[1, [[3, 'lever', 'THROTTLE', 'throttle', ['GO', 'STOP'], KNOBS.twin(s), { long: 0.095, wide: 0.06 }], [1.6, 'dials', '', [['TEMP', 0.72]]]]]]],
      [-0.01, 0.2, [[3, [[1, 'speaker', 'COMMS'], [1, 'knob', 'CH']]], [2, [[1, 'signs', [['CREW', 'good', 'comms']], 1]]]]],
      [0.21, 0.2, [[1, [[1, 'breakers', 'FUSES', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']]]]]]
    ],
    onRight: [
      [-0.463, 0.142, [[1, [[1, 'text', 'PUMPS', 0.5]]], [2.6, [[1, 'dials', '', [['L', 0.6], ['R', 0.55]]]]]]],
      [-0.26, 0.26, [[2, [[1, 'text', 'BOARDING', 0.62]]], [4, [[2, 'guards', '', ['CLAMP', 'CUT']], [1, 'studs', [['TOW', 'on', 'panel']]]]], [2.4, [[1, 'hazard']]]]],
      [-0.01, 0.2, [[3, [[1, 'socket', 'SUIT', 2], [1, 'toggles', [['O2', 1], ['FAN', 1]]]]], [2, [[1, 'card', 'MARK', '#6b6e50']]]]],
      [0.21, 0.2, [[1, [[1, 'vent', '']]]], { dots: 12 }]
    ],
    sit: { wide: 0.42, ribs: 3, head: 0.0 }
  });
  // the side panels were never a pair: a green one from a transport, bolted level; a blue one, taller, off a gunboat
  cheek(k, { ...s, shell: green }, -0.338, -0.166, -0.475, 0.155, 0.15, [
    [4, [[3, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]], [2, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL']]]]],
    [2.8, [[1, 'dials', 'TANKS', [['L', 0.7], ['R', 0.24]]]]],
    [3, [[1, 'toggles', [['TRIM', 1], ['PURGE', 0], ['HAIL', 0]]]]]
  ], { cut: [[-0.084, -0.082], [0.084, -0.082], [0.084, 0.06], [0.06, 0.083], [-0.084, 0.083]], m: green });
  cheek(k, { ...s, shell: blue }, 0.348, -0.18, -0.47, 0.145, 0.18, [
    [3, [[1, 'arms', 'ORDNANCE', { cols: 6, round: true }]]],
    [3, [[1, 'dials', '', [['GUN', 0.5], ['CORE', 0.8]]]]],
    [2.4, [[1, 'signs', [['FIRE', 'bad', 'fire'], ['HULL', 'bad', 'hull']]]]]
  ], { cut: [[-0.079, -0.1], [0.05, -0.1], [0.079, -0.07], [0.079, 0.1], [-0.079, 0.1]], m: blue });
  k.both(e => {
    weld(k, [[e * 0.258, -0.235, -0.518], [e * 0.262, -0.29, -0.52]], slag);
  });
  k.both(e => {
    // plates over the walls, no two alike, their seams run with a rod
    const p = e < 0 ? [[-0.42, 0.24, 0.13, green], [-0.12, 0.27, 0.16, rust], [0.24, 0.35, 0.13, s.shell]] : [[-0.4, 0.28, 0.135, s.shell], [-0.04, 0.32, 0.13, blue], [0.3, 0.27, 0.16, green]];
    for (const [z, l, h, m] of p) {
      const x = e * (along(sill, z)[0] - (z === -0.4 ? 0.016 : 0.004)); // (the wall draws in ahead of the foremost)
      k.at(x, z === -0.4 ? -0.214 : -0.2, z, 0, -e * HALF, 0, () => {
        k.box(l, h, 0.01, m, 0.002);
        k.bolts([-l / 2 + 0.018, h / 2 - 0.016, 0.006], [l / 2 - 0.018, h / 2 - 0.016, 0.006], 4, 0.0045, s.steel, [0, 0, 1]);
        weld(k, [[-l / 2, -h / 2, 0.005], [l / 2, -h / 2, 0.005]], slag, 0.0045);
        weld(k, [[l / 2, -h / 2, 0.005], [l / 2, h / 2, 0.005]], slag, 0.0045);
      });
    }
    loom(k, s, [[e * 0.42, -0.265, -0.62], [e * 0.53, -0.29, -0.3], [e * 0.55, -0.285, 0.1], [e * 0.54, -0.28, 0.46]], [[0.0075, s.rubber], [0.006, e < 0 ? s.trim : blue], [0.005, raw]], [0.3, 0.6, 0.9]);
    latch(k, s, e * 0.54, -0.07, 0.24);
  });
  bottle(k, s, 0.47, -0.31, 0.38, rust, { r: 0.042, h: 0.22 });
  mask(k, s, [-0.302, -0.305, 0.0], -0.52, 0.3);
  // overhead: a strip off a third craft, its lamp on a clip
  k.at(0, 0.515, 0.3, HALF, 0, 0, () => board(k, { ...s, shell: green }, 0.3, 0.17, [[2, [[2, 'toggles', [['LAMP', 1], ['VENT', 0], ['BEACON', 0]]], [1, 'guards', '', ['BLOW']]]], [1.4, [[1, 'text', 'KEEP HATCH CLEAR', 0.8]]]], { body: 0.02, dots: 18 }));
  // ---- outside: a long fat barrel ahead, plates at its shoulders, a blade of a wing each side and guns over it
  k.outer(() => {
    pod(k, 0, -1.32, -7.4, [[0.1, 0], [0.5, 0.12], [0.62, 0.5], [0.64, 2.6], [0.6, 2.64], [0.6, 2.9], [0.86, 3.2], [0.92, 3.5], [0.92, 5.6], [0.88, 5.7]], s.hull, 28);
    for (const z of [-3.6, -2.6]) pod(k, 0, -1.32, z, [[0.92, 0], [0.945, 0.01], [0.945, 0.09], [0.92, 0.1]], s.gun, 28);
    const m = [[-0.58, -0.13, -0.14], [-0.46, -0.18, -1.08], [0.46, -0.18, -1.08], [0.58, -0.13, -0.14]],
      o = [[-1.35, -0.72, -0.1], [-1.15, -0.76, -1.9], [1.15, -0.76, -1.9], [1.35, -0.72, -0.1]];
    skin(k, m, o, s.hull, [0, -3, 0], { cell: 0.22 });
    skin(k, o, o.map(([x, , z]) => [x * 0.7, -2.4, z]), s.tub, [0, -1, 0], { cell: 0.5 });
    k.both(e => {
      k.at(e * 0.86, -0.4, -0.95, 0.0, 0, -e * 0.62, () => k.box(0.11, 0.03, 0.95, s.gun, 0.008));
      skin(k, [[0.58, -0.13, -0.14], [0.57, -0.08, 1.4]].map(([x, y, z]) => [e * x, y, z]), [[1.35, -0.72, -0.1], [1.35, -0.66, 1.6]].map(([x, y, z]) => [e * x, y, z]), s.hull, [0, -3, 0], { cell: 0.22 });
      // the great blades to each side of the nose, down and out from its shoulders, a stripe of orange by their inner edge
      const on = (x, z, up = 0) => [e * x, -0.36 - (x - 1.2) * 0.62 + up, z];
      skin(k, [on(1.2, -1.7), on(1.2, -6.3), on(1.2, -9.4)], [on(2.9, -3.5), on(2.9, -6.3), on(1.24, -9.4)], s.hull, [0, -9, -4], { cell: 0.4 });
      skin(k, [on(1.2, -1.7), on(1.2, -9.4)], [[e * 1.36, -0.95, -1.7], [e * 1.3, -0.62, -9.4]], s.hull, [e * 9, 0, -4], { cell: 0.4 });
      skin(k, [on(1.36, -1.95, 0.012), on(1.36, -8.9, 0.012)], [on(1.52, -2.1, 0.012), on(1.44, -8.8, 0.012)], s.mark, [0, -9, -4], { cell: 0.4 });
      // and the short ones behind the shoulders
      skin(k, [[1.3, -0.64, 0.8], [1.3, -0.64, 2.9]].map(([x, y, z]) => [e * x, y, z]), [[2.9, -1.6, 0.9], [2.9, -1.6, 2.7]].map(([x, y, z]) => [e * x, y, z]), s.hull, [0, -9, 2], { cell: 0.4 });
      for (const q of [0, 0.22]) pod(k, e * (1.75 + q), -1.35, -4.4, [[0, 0.02], [0.05, 0], [0.06, 0.03], [0.06, 2], [0.09, 2.05], [0.09, 6.5]], s.gun, 12);
    });
  });
}

// ---------------------------------------------------------------- IG-2000

// IG-2000: built by a droid for a droid. There is nothing in it for a body: no seat, no stick, no air. A cradle takes the
// shoulders, two sockets take the arms, and what a pilot would read is printed only because the yard's rules asked for it.
export function ig2000(k) {
  const s = materials({ shell: 0x4c5156, frame: 0x62676b, tub: 0x2b2f33, trim: 0x8c1d14, hull: 0xb1aca3, mark: 0x6a6f70, floor: 0x3a3e42, leather: 0x1c1e20, roll: 0x16181a, web: 0x6a6d70, face: '#1b1e21', ink: '#b9c0c6', gloss: 0.36, lit: { on: 0xff3a26, good: 0xd8dee4, bad: 0xff1c10, cool: 0xa8c4e0 }, keys: { w: '#c8d0d8', r: '#ff2a18', g: '#8d9aa6', b: '#9ab8d8', a: '#ff5a30' } });
  const copper = bare(0xb0683c, 0.32),
    red = 0xff2414,
    at = {
      a: [0.46, -0.15, -1.28],
      h: [0.62, 0.02, -0.98],
      p: [0.6, 0.44, -0.36],
      q: [0.34, 0.62, -0.02],
      b: [0.72, -0.12, -0.6],
      c: [0.72, -0.08, 0.49],
      d: [0.62, 0.46, 0.49],
      t: [0.32, 0.66, 0.49],
      w: [0.72, 0.03, -0.4]
    },
    sill = [at.a, at.b, at.c];
  cage(k, s, at, {
    to: [0, 0.05, 0],
    bars: [
      [['a', 'h', 'p', 'q'], 0.06, 0.07, { bolts: 0, r: 0.003 }],
      [['-q', 'q'], 0.09, 0.07, { bolts: 0, r: 0.003 }],
      [['-p', 'p'], 0.05, 0.05, { bolts: 0, r: 0.003 }],
      [['-a', 'a'], 0.04, 0.04, { bolts: 0, r: 0.002 }],
      [['a', 'b', 'c'], 0.05, 0.05, { gasket: false, bolts: 0, r: 0.002 }]
    ],
    panes: [['-a', 'a', 'h', 'p', 'q', '-q', '-p', '-h']],
    skins: [[['a', 'b', 'h']], [['b', 'w', 'h'], s.shell], [['h', 'w', 'p'], s.shell], [['b', 'c', 'w'], s.shell], [['w', 'c', 'd', 'p'], s.shell], [['p', 'd', 't', 'q'], s.shell], [['-q', 'q', 't', '-t'], s.tub], [['-c', 'c', 'd', '-d'], s.tub], [['-d', 'd', 't', '-t'], s.tub]]
  });
  // the plates between window and rib are lined: a panel to each, its edge turned over and screwed down
  k.both(e => {
    for (const [names, f] of [[['h', 'w', 'p'], 0.74], [['b', 'w', 'h'], 0.6]]) {
      const P = names.map(n => [e * at[n][0], at[n][1], at[n][2]]),
        c = [0, 1, 2].map(i => P.reduce((a, p) => a + p[i], 0) / P.length),
        g = Math.hypot(c[0], c[1] - 0.05, c[2]),
        lift = p => [p[0] - (c[0] / g) * 0.012, p[1] - ((c[1] - 0.05) / g) * 0.012, p[2] - (c[2] / g) * 0.012],
        O = P.map(p => lift(lerp(c, p, f)));
      wall(k, [O[0], O[1], O[2], O[2]], s.tub, [0, 0.05, 0]);
      k.beam(O, 0.014, 0.016, s.frame, { closed: true, to: [0, 0.05, 0], r: 0.003 });
      O.forEach((p, i) => {
        const b = lerp(lerp(p, O[(i + 1) % 3], 0.5), c, 0.05);
        k.bolts(lerp(b, [0, 0.05, 0], 0.01), lerp(b, c, 0.02), 1, 0.005, s.steel, [-c[0], 0.05 - c[1], -c[2]]);
      });
    }
  });
  // the strip down the middle of the roof's panes, from the hood to the bar across them: a conductor
  k.beam([[0, 0.61, -0.03], [0, 0.442, -0.355]], 0.05, 0.03, s.frame, { to: [0, 0, 0], r: 0.002 });
  // red light in slots down both posts: how the craft tells the hangar that someone is home
  k.both(e => {
    k.at(0, 0, 0, () => {
      const A = [e * 0.585, 0.09, -0.875],
        B = [e * 0.572, 0.37, -0.462];
      k.beam([A, B], 0.03, 0.02, s.dark, { to: [0, 0, 0], r: 0.002 });
      for (let i = 0; i < 9; i++) {
        const p = lerp(A, B, 0.052 + i * 0.106); // (the last clear of the strip's end cap)
        k.at(p[0] - e * 0.011, p[1] - 0.004, p[2] + 0.012, -0.96 + HALF, 0, 0, () => k.at(0, 0, 0, 0, -e * 0.5, 0, () => k.lamp(0.0085, 0.036, 0.003, red, 'power', { level: 1.9, body: s.dark })));
      }
    });
  });
  onePilot(k, s, {
    sill,
    // a slab with square shoulders and slots milled through it; nothing on it is there for a hand
    lip: { line: [[0, -0.079], [0.304, -0.079]], socket: 0.668, thick: 0.022, tall: 0.006, r: 0.001, roll: s.frame, m: s.dark },
    plate: { line: [[-0.262, -0.24], [0.262, -0.24], [0.262, -0.225], [0.312, -0.225], [0.312, -0.0835], [-0.312, -0.0835], [-0.312, -0.225], [-0.262, -0.225]], m: s.shell, r: 0.0015 },
    warn: { step: 0.163, w: 0.07, h: 0.0105, y: -0.0815, z: -0.4995 },
    cheeks: { x: 0.35, turn: 0.7, w: 0.14, h: 0.15, cut: [[-0.078, -0.083], [0.078, -0.083], [0.078, 0.083], [-0.078, 0.083]] },
    face: { row: [[3, 'socket', '', 3], [3, 'signs', [['ARMED', 'on', 'arm1'], ['LINK', 'good', 'comms']]], [3, 'readout', '', 'good', 3], [3, 'socket', '', 3]] },
    left: [[4, [[2, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'good', 'HULL'], ['thrust', 'on', 'DRV']]], [2, 'readout', '', 'good', 8]]], [2.4, [[1, 'signs', [['SHIELD LOW', 'bad', 'shieldLow'], ['ION', 'cool', 'ion']]]]]],
    right: [[3, [[1, 'arms', 'ORDNANCE', { cols: 6 }]]], [3, [[1, 'readout', '', 'on', 6]]], [2.4, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]],
    look: { x: 0.292, round: true, m: s.dark, trim: s.trim, arm: [[0.26, -0.035, -0.575], [0.36, -0.08, -0.62]], armR: 0.012 },
    shelves: { x: 0.385 },
    floor: { lean: 0.0, lip: s.frame, top: s.shell },
    rib: { w: 0.02, d: 0.012 },
    onLeft: [
      [-0.46, 0.2, [[1, [[1, 'readout', 'MASS', 'good', 5]]]]],
      [0.08, 0.24, [[1, [[1, 'readout', 'COOLANT', 'on', 6]]], [1, [[1, 'socket', '', 3]]]]]
    ],
    onRight: [
      [-0.46, 0.2, [[1, [[1, 'readout', 'CONTRACT', 'on', 5]]]]],
      [0.08, 0.24, [[1, [[1, 'readout', 'SURVEY', 'good', 6]]], [1, [[1, 'socket', '', 3]]]]]
    ],
    fly: null,
    feet: null,
    sit: null,
    pull: false
  });
  k.both(e => {
    // a socket for each arm: a collar with its pins, turning as the craft is steered
    k.at(e * 0.36, -0.29, -0.2, 0.18, 0, 0, () => {
      k.lathe([[0.076, -0.02], [0.076, 0.012], [0.07, 0.02], [0.056, 0.02], [0.05, 0.012], [0.05, -0.05], [0, -0.05]], s.frame, { seg: 32, sharp: 0.9 });
      for (let i = 0; i < 8; i++) k.at(Math.cos((i / 8) * Math.PI * 2) * 0.063, 0.021, Math.sin((i / 8) * Math.PI * 2) * 0.063, -HALF, 0, 0, () => k.bolt(0.0045, s.steel));
      k.mover(e < 0 ? 'throttle' : 'stick', [0, -0.05, 0], () => {
        k.at(0, -0.02, 0, () => k.lathe([[0.036, -0.02], [0.036, 0.024], [0.032, 0.03], [0.024, 0.03], [0.022, 0.0], [0, 0.0]], s.gun, { seg: 28 }));
        for (let i = 0; i < 6; i++) k.at(Math.cos((i / 6) * Math.PI * 2) * 0.016, -0.012, Math.sin((i / 6) * Math.PI * 2) * 0.016, () => k.cyl(0.003, 0.003, 0.03, copper, 8));
        k.at(0, 0.0115, -0.029, -HALF, 0, 0, () => k.lamp(0.01, 0.006, 0.003, red, 'panel', { level: 1.6, body: s.dark }));
      }, false, 0.25);
    });
    // bus bars down the wall on their insulators, a guard of slats over the live ends
    [0, 1, 2].forEach(i => {
      const y = -0.165 - i * 0.042;
      k.beam([[e * 0.735, y, -0.49], [e * 0.692, y, -0.455], [e * 0.694, y, 0.47]], 0.006, 0.026, copper, { to: [0, y, 0], r: 0 });
      // (three sheds on a core, the bar let into the first)
      for (const z of [-0.36, -0.08, 0.2]) k.at(e * 0.714, y, z, 0, 0, HALF, () => {
        k.cyl(0.009, 0.009, 0.04, s.dark, 14);
        for (const x of [-0.008, 0.002, 0.012]) k.at(0, e * x, 0, () => k.cyl(0.0165, 0.0165, 0.005, s.dark, 18));
      });
    });
    // (and the block ahead that all three are clamped in)
    k.at(e * 0.712, -0.207, -0.472, () => {
      k.box(0.05, 0.135, 0.05, s.tub, 0.004);
      for (let i = 0; i < 3; i++) k.at(-e * 0.026, -0.165 - i * 0.042 + 0.207, 0, 0, -e * HALF, 0, () => k.bolt(0.0055, s.steel));
    });
    for (let i = 0; i < 9; i++) k.at(e * 0.676, -0.207, 0.24 + i * 0.022, () => k.box(0.008, 0.14, 0.007, s.shell, 0.0015));
    k.at(e * 0.676, -0.13, 0.33, 0, -e * HALF, 0, () => k.at(0, 0, 0.006, () => k.sign('LIVE', 0.05, 0.016, red, 'power', { size: 0.6 })));
    // upright cells of memory by the shoulder, one line of light each
    for (let i = 0; i < 6; i++) k.at(e * 0.655, 0.18, -0.02 + i * 0.075, 0, -e * HALF, 0, () => {
      k.box(0.058, 0.3, 0.05, s.tub, 0.002);
      k.at(0, 0.02, 0.026, () => k.lamp(0.006, 0.18, 0.003, i % 4 === 2 ? 0xd8dee4 : red, i % 3 ? 'power' : 'comms', { level: 1.2, body: s.dark }));
      k.at(0, -0.115, 0.027, () => k.grab(0.03, 0.016, 0.003, s.steel, s.gun));
    });
    loom(k, s, [[e * 0.4, -0.5, -0.9], [e * 0.24, -0.62, -0.5], [e * 0.2, -0.66, 0], [e * 0.16, -0.5, 0.34]], [[0.016, s.rubber], [0.012, s.gun], [0.012, s.rubber]], [0.3, 0.6]);
  });
  k.both(e => {
    // plates milled into fins, to take the heat out of what thinks: over the sill, and flat on the consoles
    quilt(k, s, flip(e, [[0.72, -0.03, -0.32], [0.72, -0.03, -0.06], [0.655, 0.3, -0.06], [0.665, 0.25, -0.32]]), 9, 1, { stud: null, out: 0.03, make: (q, w, h) => k.box(w * 0.42, h * 0.92, 0.026, s.frame, 0.001) });
    // (they stand on a plate of their own and in a rail at either end)
    k.on(flip(e, [[0.72, -0.03, -0.32], [0.72, -0.03, -0.06], [0.655, 0.3, -0.06], [0.665, 0.25, -0.32]]), (kit, W, H) => {
      k.at(0, 0, 0.004, () => k.box(W, H * 0.98, 0.036, s.tub, 0.001)); // (thick enough to stand clear of the wall, which bends behind it)
      for (const q of [-1, 1]) k.at(0, q * H * 0.465, 0.026, () => k.box(W + 0.004, 0.018, 0.046, s.dark, 0.002));
    });
    quilt(k, s, flip(e, [[0.722, -0.055, 0.0], [0.72, -0.055, 0.44], [0.715, 0.01, 0.44], [0.715, 0.01, 0.0]]), 4, 1, { stud: s.steel, out: 0.004, make: (q, w, h) => (k.box(w, h, 0.012, s.shell, 0.0015), k.at(0, 0, 0.007, () => k.box(w * 0.7, 0.008, 0.004, s.dark, 0.0008))) });
    k.at(e * 0.565, -0.316, -0.06, () => {
      k.box(0.15, 0.014, 0.8, s.tub, 0.0015);
      for (let i = 0; i < 26; i++) k.at(0, 0.017, -0.37 + i * 0.0296, () => k.box(0.13, 0.022, 0.007, i % 13 === 6 ? copper : s.frame, 0.001));
    });
    // a trough down the edge of the well with the arm's leads in it, from the block they are joined in
    k.at(e * 0.309, -0.314, -0.137, () => k.box(0.044, 0.024, 0.034, s.gun, 0.003));
    for (let i = 0; i < 3; i++) k.tube([[e * (0.3 + i * 0.011), -0.316, -0.13], [e * (0.29 + i * 0.012), -0.316, 0.05], [e * (0.29 + i * 0.012), -0.316, 0.42]], 0.0045, i === 1 ? copper : s.rubber, { straight: true });
  });
  quilt(k, s, [[0.66, -0.05, 0.482], [-0.66, -0.05, 0.482], [-0.58, 0.42, 0.482], [0.58, 0.42, 0.482]], 22, 1, { stud: null, out: 0.01, make: (q, w, h, i) => k.box(w * 0.45, h * (i % 5 === 2 ? 0.7 : 0.94), 0.028, i % 5 === 2 ? copper : s.frame, 0.001) });
  // the cradle: a back plate the shoulders lock to, its two claws, and a rail it slides out on
  k.at(0, 0, 0.3, () => {
    k.at(0, -0.4, 0.06, () => k.box(0.12, 0.86, 0.05, s.frame, 0.004));
    k.at(0, -0.2, 0.03, () => k.box(0.42, 0.09, 0.05, s.shell, 0.004));
    k.both(e => {
      k.beam([[e * 0.2, -0.2, 0.02], [e * 0.25, -0.17, -0.06], [e * 0.22, -0.16, -0.16]], 0.05, 0.022, s.gun, { to: [0, -0.2, -0.05], r: 0.004 });
      k.at(e * 0.21, -0.19, -0.15, () => k.box(0.03, 0.05, 0.03, s.rubber, 0.006));
      k.at(e * 0.2, -0.2, 0.06, HALF, 0, 0, () => k.cyl(0.03, 0.03, 0.08, s.steel, 20));
    });
    for (let i = 0; i < 9; i++) k.at(0, -0.74 + i * 0.085, 0.03, () => k.box(0.05, 0.03, 0.02, i % 2 ? copper : s.dark, 0.003));
  });
  // no floor to stand on: a grating, and what is under it
  for (let i = 0; i < 13; i++) k.at(0, -0.79, -1.0 + i * 0.11, () => k.box(0.5, 0.03, 0.012, s.gun, 0.002));
  k.at(0, -0.815, -0.6, -HALF, 0, 0, () => k.lamp(0.36, 0.05, 0.006, red, 'panel', { level: 0.6, body: s.dark }));
  // a cap of contacts over the head on its jointed arm, let down once the pilot is locked in
  k.at(0, 0.5, 0.26, 0.2, 0, 0, () => {
    k.lathe([[0.09, 0], [0.095, 0.03], [0.07, 0.07], [0.03, 0.085], [0, 0.085]], s.gun, { seg: 28 });
    for (let i = 0; i < 10; i++) k.at(Math.cos((i / 10) * Math.PI * 2) * 0.084, -0.012, Math.sin((i / 10) * Math.PI * 2) * 0.084, () => k.cyl(0.004, 0.003, 0.03, copper, 8));
    k.tube([[0, 0.08, 0], [0, 0.13, 0.03], [0, 0.14, 0.2]], 0.014, s.steel);
  });
  // ---- outside: the deck falls off ahead between two long prongs that stand higher than the window
  k.outer(() => {
    const m = [[-0.7, -0.15, -0.6], [-0.48, -0.18, -1.32], [0.48, -0.18, -1.32], [0.7, -0.15, -0.6]],
      o = [[-1.5, -0.42, -0.8], [-1.3, -0.62, -3.4], [1.3, -0.62, -3.4], [1.5, -0.42, -0.8]];
    skin(k, m, o, s.hull, [0, -3, 0], { cell: 0.25 });
    skin(k, o, o.map(([x, , z]) => [x * 0.9, -1.8, z]), s.mark, [0, -1, 0], { cell: 0.5 });
    k.both(e => {
      const q = (x, y, z) => [e * x, y, z];
      // (the prong: its inner face dark with machinery, its top pale plate, cut to a wedge at the end)
      wall(k, [q(1.75, -0.7, 1.5), q(1.75, 0.34, 1.5), q(1.75, 0.3, -5.2), q(1.75, -0.7, -6.4)], s.gun, [0, 0, -2], { cell: 0.4 });
      wall(k, [q(1.75, 0.34, 1.5), q(2.9, 0.4, 1.5), q(2.7, 0.3, -5.2), q(1.75, 0.3, -5.2)], s.hull, [0, 9, 0], { cell: 0.4 });
      wall(k, [q(1.75, 0.3, -5.2), q(2.7, 0.3, -5.2), q(2.5, -0.7, -6.4), q(1.75, -0.7, -6.4)], s.hull, [0, 9, -9], { cell: 0.4 });
      wall(k, [q(1.5, -0.42, -0.8), q(1.75, -0.4, -0.8), q(1.75, -0.6, -5), q(1.3, -0.62, -3.4)], s.tub, [0, 9, 0], { cell: 0.4 });
      wall(k, [q(0.72, -0.12, -0.6), q(0.74, -0.1, 1.4), q(1.75, 0.1, 1.4), q(1.75, -0.4, -0.8)], s.hull, [0, 9, 0], { cell: 0.3 });
      // (as thick as armour: a strake round its upper edge and down its cut end, a second along the foot of it)
      k.beam([q(1.72, 0.3, 1.5), q(1.72, 0.26, -5.17), q(1.72, -0.66, -6.27)], 0.12, 0.14, s.hull, { to: [0, -0.2, -2], r: 0.02 });
      k.beam([q(1.71, -0.36, -0.9), q(1.71, -0.6, -6.19)], 0.1, 0.1, s.mark, { to: [0, -0.2, -2], r: 0.015 });
      // (one duct let into the face of it, boxes along it that the duct feeds, a socket at its end)
      k.at(e * 1.72, 0.03, -2.4, () => k.box(0.08, 0.2, 4.5, s.tub, 0.015));
      for (let i = 0; i < 5; i++) k.at(e * 1.69, 0.03, -4.2 + i * 0.9, () => k.box(0.12, 0.26, 0.46, s.mark, 0.02));
      k.at(e * 1.69, 0.03, -2.4, () => k.box(0.05, 0.05, 4.4, copper, 0.02));
      k.at(e * 1.69, 0.03, -4.72, () => k.box(0.14, 0.24, 0.2, s.gun, 0.02));
      // (the gun under it: a bore in its muzzle, two brackets to the prong)
      pod(k, e * 1.5, -0.35, -6.0, [[0, 0.3], [0.034, 0.3], [0.036, 0], [0.062, 0], [0.066, 0.34], [0.05, 0.36], [0.05, 2.4], [0.1, 2.5], [0.1, 4.8]], s.gun, 18);
      for (const z of [-4.9, -3.7]) k.at(e * 1.61, -0.35, z, () => k.box(0.34, 0.15, 0.16, s.mark, 0.02));
    });
  });
}

// ---------------------------------------------------------------- the Skipray

// GAT-12 Skipray: the navy's gunboat for four, sold on without its papers. Two may sit abreast; the seat on the right, where
// someone should be laying the ion guns, is empty. The turret's ring comes down through the roof between them.
export function skipray(k) {
  const s = materials({ shell: 0x4f5254, frame: 0x5d6062, tub: 0x2f3234, trim: 0xb58a1e, hull: 0x7f7a72, mark: 0x5a4f46, floor: 0x44484b, leather: 0x2b2c2a, roll: 0x191a1b, web: 0x7c7a5a, face: '#25282a', ink: '#d2d0c0', lit: { on: 0xffb030, cool: 0x7fc0ff } }),
    CX = 0.38,
    cloth = soft(0x55584a, 0.8),
    at = {
      a: [0.93, -0.15, -1.48],
      h: [0.62, 0.6, -0.56],
      s: [1.07, -0.12, -1.02],
      S: [0.72, 0.58, -0.4],
      r: [1.17, -0.06, -0.06],
      R: [1.18, -0.05, 0.75],
      t: [0.72, 0.66, 0.3],
      T: [0.72, 0.66, 0.75],
      w: [1.0, 0.24, 0.05]
    },
    X = x => CX + x;
  k.at(CX, 0, 0, () => cage(k, s, at, {
    to: [0, 0.05, 0],
    bars: [
      [['a', 'h'], 0.036, 0.06, { bolts: 0.1 }],
      [['s', 'S'], 0.036, 0.06, { bolts: 0.1 }],
      [['r', 'w', 'S'], 0.045, 0.05, { bolts: 0.1 }],
      [['-S', '-h', 'h', 'S'], 0.06, 0.06, { bolts: 0.09 }],
      [['-a', 'a'], 0.04, 0.04, { bolts: 0 }],
      [['a', 's', 'r', 'R'], 0.055, 0.05, { gasket: false, bolts: 0.12 }],
      [['S', 't', 'T'], 0.05, 0.05, { bolts: 0.12 }]
    ],
    panes: [['-a', 'a', 'h', '-h'], ['s', 'r', 'w', 'S']],
    skins: [[['a', 's', 'S', 'h'], s.shell], [['r', 'R', 'w'], s.shell], [['w', 'R', 'T', 't'], s.shell], [['w', 't', 'S'], s.shell], [['-h', 'h', 'S', '-S'], s.shell], [['-S', 'S', 't', '-t'], s.shell], [['-t', 't', 'T', '-T'], s.shell], [['-R', 'R', 'T', '-T'], s.tub]]
  }));
  // ribs pressed in the broad plate between the windscreen and the side window
  k.both(e => {
    for (let i = 0; i < 6; i++) {
      const [p, q] = [lerp(at.a, at.h, 0.14 + i * 0.13), lerp(at.s, at.S, 0.14 + i * 0.13)];
      k.beam([0.26, 0.74].map(t => lerp(p, q, t)).map(([x, y, z]) => [CX + e * x * 0.985, y, z]), 0.016, 0.016, s.frame, { to: [CX, 0.05, 0], r: 0.004 });
    }
  });
  // ---- the dash, wall to wall, stepped: a low deck, and a raised block round the pilot's screens
  const y = -0.077,
    z = -0.53,
    L = X(-1.12),
    R = X(1.12);
  wall(k, [[L, y - 0.012, z], [R, y - 0.012, z], [X(0.94), -0.163, -1.49], [X(-0.94), -0.163, -1.49]], s.roll, [0, 1, 0]);
  k.beam([[L - 0.06, y - 0.0105, z + 0.012], [R + 0.06, y - 0.0105, z + 0.012]], 0.03, 0.014, s.rubber, { to: [CX, 2, z], r: 0.004 });
  // (its two ends lie in shoes on the inner faces of the sills)
  for (const x of [L + 0.04, R - 0.04]) k.at(x, y - 0.008, z + 0.012, () => k.box(0.05, 0.036, 0.052, s.frame, 0.005));
  k.beam([[-0.286, -0.112, z - 0.02], [-0.27, -0.083, z + 0.016], [-0.246, -0.0765, z + 0.026], [0.246, -0.0765, z + 0.026], [0.27, -0.083, z + 0.016], [0.286, -0.112, z - 0.02]], 0.05, 0.01, s.trim, { to: [0, 2, z], r: 0.002 });
  for (let i = 0; i < 6; i++) k.at(X(-0.75 + i * 0.3), -0.128, -0.98, -0.094, 0, 0, () => k.box(0.02, 0.014, 0.8, s.dark, 0));
  wall(k, [[L - 0.1, -0.09, -0.566], [R + 0.1, -0.09, -0.566], [R + 0.1, -0.35, -0.545], [L - 0.1, -0.35, -0.545]], s.tub, [0, 0, 1]);
  wall(k, [[L - 0.1, -0.34, -0.545], [R + 0.1, -0.34, -0.545], [R + 0.1, -0.37, -1.15], [L - 0.1, -0.37, -1.15]], s.dark, [0, -9, 0]);
  wall(k, [[L - 0.1, -0.36, -1.15], [R + 0.1, -0.36, -1.15], [R + 0.1, -0.84, -1.15], [L - 0.1, -0.84, -1.15]], s.dark, [0, -0.6, 0]);
  wall(k, [[X(-1.3), -0.83, 0.76], [X(1.3), -0.83, 0.76], [X(1.3), -0.83, -1.16], [X(-1.3), -0.83, -1.16]], s.floor, [0, 0, 0]);
  wall(k, [[X(-1.21), -0.04, 0.75], [X(1.21), -0.04, 0.75], [X(1.21), -0.84, 0.75], [X(-1.21), -0.84, 0.75]], s.tub, [0, 0, 0]);
  k.both(e => {
    for (const [p, q] of [[at.a, at.s], [at.s, at.r], [at.r, at.R]]) wall(k, [[X(e * p[0]), p[1], p[2]], [X(e * q[0]), q[1], q[2]], [X(e * (q[0] + 0.02)), -0.84, q[2]], [X(e * (p[0] + 0.02)), -0.84, p[2]]], s.tub, [CX, -0.4, 0]);
    for (const Z of [-0.75, -0.3, 0.2, 0.6]) k.at(X(e * (along([at.a, at.s, at.r, at.R], Z)[0] + 0.004)), -0.42, Z, () => k.box(0.036, 0.72, 0.05, s.frame, 0.006));
  });
  screens(k, s, [[-0.163, -0.1625, -0.538, 0.13, 0], [0, -0.1625, -0.547, 0, 1], [0.163, -0.1625, -0.538, -0.13, 2]]);
  casting(k, s, [[-0.27, -0.236], [0.27, -0.236], [0.3, -0.212], [0.3, -0.13], [0.262, -0.0835], [-0.262, -0.0835], [-0.3, -0.13], [-0.3, -0.212]], { deep: 0.07 });
  caution(k, s, [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']], { w: 0.052, step: 0.058, y: -0.0835, z: -0.4785 });
  k.at(0, under(-0.2505, -0.525, -0.42, 0.046), -0.525, -0.42, 0, 0, () => board(k, s, 0.5, 0.046, [[1, [[4, 'toggles', [['ENG L', 1], ['ENG R', 1], ['VANE', 1], ['LTS', 0]]], [3, 'guards', '', ['SAFE', 'ARM']], [3, 'signs', [['ALT', 'cool', 'alt'], ['TURRET', 'on', 'panel']]]]]], { pad: 0.2 }));
  const cut = [[-0.085, -0.092], [0.092, -0.092], [0.092, 0.04], [0.05, 0.092], [-0.085, 0.092]];
  cheek(k, s, -0.348, -0.176, -0.47, 0.15, 0.165, [
    [4, [[3, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]], [2, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL']]]]],
    [2.6, [[1, 'dials', 'REACTOR', [['CORE', 0.7], ['BANK', 0.6]]]]],
    [2.5, [[1, 'toggles', [['AFT', 1], ['TURRET', 1], ['DECK', 0]]]]]
  ], { cut });
  cheek(k, s, 0.348, -0.176, -0.47, 0.15, 0.165, [
    [4, [[1, 'arms', 'ORDNANCE', { cols: 3 }]]],
    [4.2, [[1, 'dials', 'ION', [['1', 0.6], ['2', 0.6], ['3', 0.35]]]]],
    [2.4, [[1, 'signs', [['FIRE', 'bad', 'fire'], ['HULL', 'bad', 'hull']]]]]
  ], { cut });
  sight(k, s, { x: 0.292, y: -0.0175, trim: s.trim, grips: true, arm: [[0.26, -0.035, -0.575], [0.4, -0.08, -0.6]], armR: 0.012 });
  // ---- the gunner's half: a hood to put a face to, a grip each side of it, the charge of the three ion guns
  k.at(0.78, -0.09, -0.52, () => {
    k.at(0, 0.0, -0.02, () => k.box(0.3, 0.17, 0.13, s.shell, 0.014));
    k.at(0, 0.012, 0.05, HALF, 0, 0, () => k.lathe([[0.075, -0.012], [0.082, 0.0], [0.082, 0.05], [0.074, 0.062], [0.062, 0.058], [0.06, 0.0], [0, 0.0]], s.rubber, { seg: 32 }));
    k.at(0, 0.012, 0.052, () => k.lamp(0.1, 0.1, 0.003, 0x7fc0ff, 'panel', { round: true, level: 0.7, body: s.dark }));
    k.both(e => {
      k.tube([[e * 0.15, -0.02, 0.0], [e * 0.2, -0.02, 0.03], [e * 0.2, -0.02, 0.09]], 0.011, s.gun);
      k.at(e * 0.2, -0.02, 0.11, HALF, 0, 0, () => k.lathe([[0.012, -0.04], [0.019, -0.034], [0.016, 0], [0.019, 0.034], [0.01, 0.04]], s.rubber, { seg: 14, sharp: 0.2 }));
      k.at(e * 0.2, -0.02, 0.152, () => k.lamp(0.012, 0.012, 0.005, s.lit.bad, 'alt', { round: true, level: 1.3, body: s.dark }));
    });
    k.at(0, 0.0935, 0.022, -0.5, 0, 0, () => k.sign('ION GUNS', 0.1, 0.02, s.lit.cool, 'alt', { size: 0.85 }));
  });
  k.at(0.78, -0.24, -0.525, -0.3, 0, 0, () => board(k, { ...s, big: 1.5 }, 0.36, 0.09, [[1, [[3, 'bars', [['power', 'cool', '1'], ['power', 'cool', '2'], ['power', 'cool', '3']]], [3, 'guards', '', ['SAFE', 'BURST']], [2, 'knob', 'GAIN']]]], { dots: 20 }));
  k.at(1.14, -0.185, -0.53, -0.1, -0.22, 0, () => board(k, { ...s, big: 1.6 }, 0.28, 0.17, [[3, [[1, 'speaker', '']]], [2, [[1, 'keys', '', ['wwrwwb', 'wawwgw']]]]], { body: 0.03, dots: 18 }));
  k.at(1.415, -0.19, -0.475, -0.1, -0.6, 0, () => board(k, { ...s, big: 1.4 }, 0.186, 0.16, [[3, [[1, 'readout', 'TARGET MASS', 'on', 9]]], [1, [[1, 'signs', [['LINK', 'on', 'comms']], 1]]]], { body: 0.03, dots: 18 }));
  // ---- consoles: along the left wall, and between the seats
  const box = (x0, x1, z1) => {
    wall(k, [[x0, -0.325, -0.56], [x1, -0.325, -0.56], [x1, -0.325, z1], [x0, -0.325, z1]], s.shell, [0, 9, 0]);
    wall(k, [[x0, -0.325, z1], [x1, -0.325, z1], [x1, -0.83, z1], [x0, -0.83, z1]], s.tub, [x0, -0.6, 3]);
    for (const [x, to] of [[x0, x0 - 1], [x1, x1 + 1]]) {
      wall(k, [[x, -0.325, -0.56], [x, -0.325, z1], [x, -0.83, z1], [x, -0.83, -0.56]], s.tub, [to, -0.6, 0]);
      k.beam([[x, -0.329, -0.56], [x, -0.329, z1]], 0.024, 0.024, s.frame, { to: [to, 0, 0], r: 0.006 });
    }
  };
  box(X(-1.17), -0.265, 0.45);
  box(0.268, 0.53, 0.35);
  box(1.02, 1.3, 0.25);
  skirt(k, s, -0.252, ['HYDRAULICS', 'FUSES'], { zb: 0.45 });
  skirt(k, s, 0.256, ['ION FEED', 'SHIELDS'], { zb: 0.35 });
  shelf(k, s, -0.385, 0.2, -0.325, [
    [-0.46, 0.17, [[2, [[1, 'text', 'VANES', 0.7]]], [5, [[1, 'toggles', [['UP', 1], ['LEVEL', 0], ['DOWN', 0]]]]]]],
    [-0.24, 0.24, [[1, [[3, 'lever', 'THROTTLE', 'throttle', ['FULL', 'STOP'], KNOBS.bar(s), { long: 0.1, wide: 0.06 }], [1.6, 'dials', '', [['TEMP', 0.5]]]]]]],
    [0.02, 0.24, [[3, [[2, 'speaker', 'COMMS'], [2, 'knob', 'CHANNEL']]], [2, [[1, 'signs', [['CREW', 'good', 'comms'], ['WING', 'cool', 'panel']]]]]]],
    [0.28, 0.24, [[1, [[1, 'breakers', 'BREAKERS', ['E1', 'E2', 'I1', 'I2', 'I3', 'L1', 'L2', 'TUR', 'SHD', 'NAV', 'AIR', 'LTS']]]]]]
  ], { dots: 18 });
  // (outboard: charts in their rack, a fire bottle, and the crew's breathing gear)
  k.at(-0.63, -0.315, -0.2, () => {
    k.box(0.2, 0.02, 0.36, s.gun, 0.004);
    for (let i = 0; i < 9; i++) k.at(-0.075 + i * 0.0185, 0.034, 0, 0, 0, 0.16, () => {
      k.box(0.006, 0.062, 0.22, i % 4 === 1 ? s.trim : s.shell, 0.0015);
      k.at(0, 0.036, -0.08 + (i % 5) * 0.038, () => k.box(0.007, 0.014, 0.03, i % 4 === 1 ? s.dark : s.trim, 0.0015));
    });
    for (const Z of [-0.13, 0.13]) k.at(0, 0.026, Z, () => k.box(0.2, 0.04, 0.008, s.gun, 0.002));
  });
  bottle(k, s, -0.68, -0.31, 0.22, paint(0x8a2014, 0.45), { r: 0.05, h: 0.26 });
  mask(k, s, [-0.485, -0.305, 0.1], -0.755, 0.42);
  shelf(k, s, 0.4, 0.21, -0.325, [
    [-0.44, 0.2, [[6, [[3, 'lever', '', 'foils', ['UP', 'DOWN'], KNOBS.tee(s), { long: 0.05, wide: 0.05, swing: 0.45, back: 0.045 }], [2, 'signs', [['UP', 'good', 'open'], ['DOWN', 'on', 'shut']], 1]]], [1, [[1, 'text', 'GEAR', 0.7]]]]],
    [-0.2, 0.24, [[1.4, [[1, 'text', 'TURRET', 0.7]]], [4, [[1, 'knob', 'TRAIN'], [1, 'knob', 'RAISE']]], [2.4, [[1, 'signs', [['LOCKED', 'on', 'power']]]]]]],
    [0.06, 0.24, [[3, [[1, 'dials', 'CABIN', [['AIR', 0.7], ['TEMP', 0.5]]]]], [2, [[1, 'socket', 'SUIT', 2]]]]]
  ], { dots: 18 });
  shelf(k, s, 1.16, 0.22, -0.325, [
    [-0.4, 0.28, [[1, [[1, 'keys', '', ['wwrww', 'wbwww', 'wwwgw']]]]]],
    [-0.06, 0.28, [[3, [[1, 'guards', '', ['', '', '']]]], [2, [[1, 'hazard']]]]]
  ], { dots: 16 });
  // ---- seats: his in use; hers turned a little away, the harness done up over nobody
  stick(k, [0, -0.825, -0.34], 0.43, s, () => grip(k, s));
  pedals(k, 0.12, -0.7, -0.93, s);
  seat(k, s, { wide: 0.46, ribs: 5, back: 0.38 });
  eject(k, 0.125);
  k.at(0.78, -0.02, 0.08, 0, -0.3, 0, () => {
    k.at(0, -0.72, 0, () => k.lathe([[0.2, -0.09], [0.2, -0.06], [0.07, -0.05], [0.07, 0.08], [0.16, 0.1]], s.gun, { seg: 28 }));
    seat(k, s, { wide: 0.44, ribs: 5, back: 0.3 });
  });
  // ---- overhead: the turret's ring with its teeth, the step up to it, and the switches ahead of it
  k.at(CX, 0.63, 0.16, () => {
    k.lathe([[0.3, 0.03], [0.3, -0.02], [0.31, -0.035], [0.35, -0.035], [0.36, -0.02], [0.36, 0.03]], s.frame, { seg: 48, sharp: 0.8 });
    for (let i = 0; i < 40; i++) k.at(Math.cos((i / 40) * Math.PI * 2) * 0.297, -0.012, Math.sin((i / 40) * Math.PI * 2) * 0.297, 0, -(i / 40) * Math.PI * 2, 0, () => k.box(0.016, 0.03, 0.022, s.steel, 0.002));
    k.at(0, 0.02, 0, -HALF, 0, 0, () => k.box(0.6, 0.6, 0.01, s.dark, 0.002));
    k.at(0.2, 0.0, -0.18, 0, 0.8, 0, () => (k.box(0.12, 0.06, 0.1, s.shell, 0.01), k.at(0, -0.04, 0, () => k.cyl(0.02, 0.02, 0.03, s.gun, 16))));
    k.tube([[-0.12, 0.0, 0.26], [-0.12, -0.14, 0.27], [-0.1, -0.17, 0.27], [0.1, -0.17, 0.27], [0.12, -0.14, 0.27], [0.12, 0.0, 0.26]], 0.011, s.trim, { seg: 10 });
  });
  k.at(X(-0.36), 0.579, -0.26, HALF + 0.114, 0, 0, () => board(k, s, 0.34, 0.14, [[2, [[1, 'toggles', [['LAMP', 1], ['BEACON', 0], ['WIPE', 0], ['DE-ICE', 1]]]]], [1.4, [[1, 'signs', [['HATCH', 'good', 'power'], ['TURRET', 'on', 'panel']]]]]], { body: 0.025, dots: 18 }));
  // blankets against the cold on the walls and the roof, laced to the ribs
  k.at(CX, 0, 0, () => {
    k.both(e => {
      quilt(k, s, flip(e, [[1.165, -0.03, 0.1], [1.165, -0.02, 0.72], [0.735, 0.61, 0.72], [0.8, 0.52, 0.24]]), 4, 4, { m: cloth, stud: s.gun, fine: 5 });
      quilt(k, s, flip(e, [[1.14, -0.36, -0.51], [1.165, -0.36, -0.34], [1.145, -0.14, -0.34], [1.122, -0.14, -0.51]]), 2, 2, { m: cloth, stud: s.gun, fine: 5 });
      quilt(k, s, flip(e, [[1.175, -0.36, -0.25], [1.18, -0.36, 0.15], [1.165, -0.1, 0.15], [1.155, -0.12, -0.25]]), 4, 2, { m: cloth, stud: s.gun, fine: 5 });
      quilt(k, s, flip(e, [[1.18, -0.36, 0.25], [1.18, -0.36, 0.56], [1.165, -0.09, 0.56], [1.165, -0.09, 0.25]]), 3, 2, { m: cloth, stud: s.gun, fine: 5 });
      k.at(e * 0.56, 0.64, 0.14, HALF, 0, 0, () => quilt(k, s, [[-0.13, -0.33, 0], [0.13, -0.33, 0], [0.13, 0.4, 0], [-0.13, 0.4, 0]], 2, 5, { m: cloth, stud: s.gun, fine: 5 }));
    });
  });
  // ---- the wall behind: the door aft, lockers each side
  k.at(CX, -0.06, 0.74, 0, Math.PI, 0, () => {
    k.prism([[-0.3, -0.74], [0.3, -0.74], [0.3, 0.42], [0.2, 0.56], [-0.2, 0.56], [-0.3, 0.42]], 0.03, s.shell, 0.008);
    k.at(0, 0.3, 0.018, () => k.box(0.26, 0.12, 0.01, s.dark, 0.02));
    k.at(0.2, -0.05, 0.03, () => k.grab(0.12, 0.04, 0.009, s.steel, s.gun));
    k.at(0, -0.4, 0.02, () => k.box(0.46, 0.05, 0.02, s.trim, 0.004));
  });
  k.both(e => k.at(X(e * 0.72), 0.02, 0.735, 0, Math.PI, 0, () => board(k, s, 0.46, 0.5, [[3, [[1, 'vent', '']]], [2, [[1, 'text', e < 0 ? 'SUITS' : 'TOOLS', 2]]], [1, [[1, 'hazard']]]], { dots: 8, body: 0.03 })));
  // ---- outside: a pointed nose, the shoulders, and the lower vanes standing off to the sides
  k.outer(() => {
    k.at(CX, 0, 0, () => {
      const m = [[-1.15, -0.17, -1.0], [-0.95, -0.2, -1.54], [0.95, -0.2, -1.54], [1.15, -0.17, -1.0]],
        o = [[-1.9, -0.75, -1.4], [-0.35, -0.62, -6.2], [0.35, -0.62, -6.2], [1.9, -0.75, -1.4]];
      skin(k, m, o, s.hull, [0, -3, 0], { cell: 0.3 });
      skin(k, o, o.map(([x, , Z]) => [x * 0.7, -2, Z * 0.95]), s.mark, [0, -1, -1], { cell: 0.5 });
      k.both(e => {
        const q = (x, yy, Z) => [e * x, yy, Z];
        wall(k, [q(1.15, -0.17, -1.0), q(1.9, -0.75, -1.4), q(3.0, -0.95, 2.6), q(1.28, -0.14, 2.6)], s.hull, [0, 9, 0], { cell: 0.3 });
        k.beam([q(1.3, -0.24, -0.7), q(2.0, -0.42, 2.4)], 0.09, 0.05, s.mark, { to: [0, 9, 0], r: 0.01 });
        k.at(e * 2.6, -0.95, 2.2, 0, 0, -e * 0.7, () => k.at(e * 1.2, 0, 0, () => k.box(2.6, 0.12, 1.9, s.hull, 0.02)));
        pod(k, e * 1.75, -0.62, -3.4, [[0, 0.03], [0.07, 0], [0.085, 0.05], [0.085, 1.6], [0.14, 1.75], [0.14, 3.4]], s.gun, 14);
      });
    });
  });
}
