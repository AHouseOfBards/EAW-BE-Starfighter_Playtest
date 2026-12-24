// The Underworld's cabins (sfcockpitcabins.js has the table).

import { along, board, bottle, cage, casting, caution, cheek, eject, flip, grip, HALF, KNOBS, latch, lerp, loom, mask, materials, onePilot, onWall, pedals, pod, quilt, screens, seat, shelf, sight, skin, skirt, stick, wall, weld } from './sfcabinparts.js';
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
      [['-r0', 'r0', 'a'], 0.04, 0.04],
      [['-p4', '-r5', 'r5', 'p4'], 0.05, 0.05],
      [['a', 'b', 'c'], 0.05, 0.05, { gasket: false }],
      [['p2', 'd'], 0.03, 0.03, { gasket: false }]
    ],
    panes: [['-r0', 'r0', 'r1', '-r1'], ['-r1', 'r1', 'r2', '-r2'], ['-r2', 'r2', 'r3', '-r3'], ['-r3', 'r3', 'r4', '-r4'], ['-r4', 'r4', 'r5', '-r5'], ['r0', 'a', 'p1', 'r1'], ['r1', 'p1', 'p2', 'r2'], ['r2', 'p2', 'p3', 'r3'], ['r3', 'p3', 'p4', 'r4'], ['r4', 'p4', 'r5']],
    skins: [[['a', 'b', 'p1']], [['b', 'c', 'p1']], [['p1', 'c', 'd', 'p2']], [['p2', 'd', 'p3']], [['p3', 'd', 't', 'p4']], [['r5', 'p4', 't']], [['-r5', 'r5', 't', '-t']], [['-c', 'c', 'd', '-d']], [['-d', 'd', 't', '-t']], [['-a', 'a', 'r0', '-r0'], s.roll]]
  });
  onePilot(k, s, {
    sill,
    lip: { m: s.dark },
    face: { row: [[3, 'toggles', [['ENG 1', 1], ['ENG 2', 1], ['TURN', 0]]], [2, 'guards', '', ['CHARGE']], [3, 'studs', [['BLASTERS', 'on', 'panel'], ['BEAM', 'on', 'panel'], ['LINK', 'good', 'target']]], [2, 'guards', '', ['CAGE']]] },
    left: [[4, [[1, 'arms', 'MISSILES', { cols: 6 }]]], [4, [[1, 'signs', [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']]]]], [3, [[2, 'text', 'SEISMIC', 0.6], [3, 'keys', '', ['rrw']]]]],
    right: [[5, [[2, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL'], ['thrust', 'good', 'ENG']]], [2, 'signs', [['SHIELD', 'bad', 'shieldLow'], ['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire'], ['ION', 'cool', 'ion']], 1]]], [2.6, [[1, 'keys', '', ['wwrww', 'wawwg']]]]],
    look: { x: -0.29, m: s.shell, trim: red, arm: [[-0.255, -0.035, -0.575], [-0.37, -0.1, -0.6], [-0.46, -0.13, -0.62]], armR: 0.009 },
    onLeft: [
      [-0.485, 0.17, [[2, [[1, 'text', 'JAMMER', 0.6]]], [5, [[1, 'knob', 'BAND'], [1, 'studs', [['ON', 'on', 'panel']]]]]]],
      [-0.26, 0.26, [[1, [[3, 'lever', 'ENGINES', 'throttle', ['FULL', 'IDLE'], KNOBS.tee(s), { long: 0.09, wide: 0.05 }], [1.6, 'dials', '', [['TEMP', 0.55]]]]]]],
      [-0.01, 0.2, [[3, [[1, 'speaker', 'COMMS'], [1, 'knob', 'CH']]], [2, [[1, 'signs', [['BOUNTY NET', 'on', 'comms']], 1]]]]],
      [0.21, 0.2, [[1, [[1, 'breakers', 'BREAKERS', ['E1', 'E2', 'G1', 'G2', 'SHD', 'TRN', 'JAM', 'CGE', 'LTS', 'AIR', 'NAV', 'COM']]]]]]
    ],
    onRight: [
      [-0.485, 0.17, [[2, [[1, 'text', 'TRACER', 0.6]]], [5, [[1, 'readout', '', 'on', 4]]]]],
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
    k.tube([[e * 0.59, 0.06, 0.207], [e * 0.567, -0.05, 0.221]], 0.0085, s.steel);
    k.tube([[e * 0.567, -0.05, 0.221], [e * 0.514, -0.25, 0.253]], 0.0145, s.gun);
    k.tube([[e * 0.6, 0.09, 0.25], [e * 0.61, -0.02, 0.29], [e * 0.57, -0.13, 0.27], [e * 0.545, -0.15, 0.24]], 0.006, s.rubber, { ribs: 120 });
    loom(k, s, [[e * 0.52, -0.16, -0.75], [e * 0.655, -0.15, -0.45], [e * 0.655, -0.14, 0], [e * 0.625, -0.12, 0.46]], [[0.006, s.rubber], [0.0045, s.trim], [0.0045, s.rubber]], [0.25, 0.55, 0.85]);
  });
  // the left wall: charges, each in its cup with a strap over all of them
  k.at(-0.628, -0.212, -0.17, 0, 0.02, 0, () => {
    k.box(0.05, 0.03, 0.4, s.gun, 0.006);
    k.at(-0.02, 0.05, 0, () => k.box(0.012, 0.13, 0.4, s.shell, 0.004));
    for (let i = 0; i < 4; i++) k.at(0.006, 0.05, -0.147 + i * 0.098, () => {
      k.lathe([[0, -0.037], [0.022, -0.03], [0.034, -0.014], [0.0372, -0.004], [0.0372, 0.004], [0.034, 0.014], [0.022, 0.03], [0, 0.037]], i === 3 ? red : s.steel, { seg: 24 });
      k.torus(0.0372, 0.003, s.gun, { seg: 24, tube: 6 });
      k.at(0, 0.038, 0, () => k.cyl(0.008, 0.01, 0.008, red, 12));
      k.at(0, -0.032, 0, () => k.cyl(0.028, 0.032, 0.014, s.gun, 20));
    });
    k.beam([[0.047, 0.056, -0.205], [0.049, 0.056, 0], [0.047, 0.056, 0.205]], 0.018, 0.003, s.web, { to: [1, 0.056, 0], r: 0.001 });
    for (const z of [-0.2, 0.2]) k.at(0.024, 0.056, z, () => k.box(0.05, 0.026, 0.006, s.gun, 0.002));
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
  k.at(-0.655, 0.16, -0.235, 0, 0.9, 0, () => k.at(0, 0, 0, 0, 0.2, 0, () => k.panel(0.05, 0.11, p => {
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
  k.at(0, 0.715, -0.14, 1.35, 0, 0, () => board(k, s, 0.36, 0.09, [[1, [[2, 'signs', [['UPRIGHT', 'good', 'power'], ['FLAT', 'on', 'open']]], [2, 'toggles', [['BRAKE', 1], ['LAMP', 1], ['BEACON', 0]]]]]], { body: 0.03, dots: 20 }));
  // ---- outside: the lip of the hull under the pane; the rest falls away under it
  k.outer(() => {
    const m = [[-0.55, -0.19, -1.08], [-0.4, -0.19, -1.26], [0.4, -0.19, -1.26], [0.55, -0.19, -1.08]],
      o = [[-1.2, -0.75, -1.3], [-0.7, -0.75, -1.9], [0.7, -0.75, -1.9], [1.2, -0.75, -1.3]];
    skin(k, m, o, s.hull, [0, -0.5, 0], { cell: 0.2 });
    skin(k, o, o.map(([x, , z]) => [x * 0.9, -4, z]), s.mark, [0, -2, 0], { cell: 0.5 });
  });
}
