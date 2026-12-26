// The republic cabins (sfcockpitcabins.js has the table).

import { along, armRest, board, bottle, cage, caution, flip, framed, HALF, KNOBS, latch, lerp, limb, loom, mask, materials, nose, onePilot, onWall, pane, pod, quilt, shelf, skin, slab, smooth, strip } from './sfcabinparts.js';
import { bare, paint, soft } from './sfcockpitkit.js';

// ---------------------------------------------------------------- the Republic's heavy fighter

// ARC-170 and its kin: three soldiers in a row under one long greenhouse, the pilot in front. White enamel, maroon where a
// hand must not go wrong, a number on every part: a crew bred for the job mends it with four tools, so nothing is hidden.
export function republic(k, own = null) {
  const s = materials({ shell: 0x9b9d9c, frame: 0xa9aaa6, tub: 0x4a4f55, trim: 0x7a221f, hull: 0xb4b2aa, mark: 0x7a221f, floor: 0x50555b, leather: 0x23262b, roll: 0x1b1d21, web: 0xa9a392, face: '#2a2f36', lit: { on: 0xffc24a, cool: 0x5cc8ff }, ...own?.tint }),
    grey = paint(0x646b73, 0.52),
    at = {
      a: [0.41, -0.14, -1.09],
      T: [0.225, 0.43, -0.52],
      b: [0.56, -0.095, -0.16],
      u: [0.25, 0.51, -0.1],
      c: [0.555, -0.05, 0.49],
      v: [0.25, 0.51, 0.49]
    },
    // (`foils: false` in `own`: a craft with no wing vanes, so no lamp, sign or lever for them. `alone`: with no crew)
    vanes = own?.foils !== false,
    alone = own?.alone,
    sill = own?.frame ? own.frame(k, s) : [at.a, at.b, at.c];
  if (!own?.frame) {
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
      // (the front post runs into the sill at a slant: it stands in a block that takes the foot of the band too)
      k.beam([lerp(at.a, at.T, -0.05), lerp(at.a, at.T, 0.125)].map(([x, y, z]) => [e * x, y, z]), 0.056, 0.07, grey, { to: [0, 0.05, -0.1], r: 0.008 });
      band(at.b, at.u, 0.08, 0.1, 0.043, 0.053);
      band(at.b, at.u, 0.2, 0.025, 0.043, 0.053);
      // the rail each length of glass slides back on, and its rollers
      k.beam([[e * 0.533, -0.062, -0.1], [e * 0.528, -0.03, 0.47]], 0.014, 0.03, s.steel, { to: [0, 0, 0.2], r: 0.003 });
      // (a stop at each of its ends)
      for (const [x, y, z] of [[0.533, -0.062, -0.1], [0.512, -0.03, 0.47]]) k.at(e * x, y, z, -0.056, 0, 0, () => k.box(0.05, 0.036, 0.026, s.gun, 0.004));
      for (const z of [0.02, 0.3]) k.at(e * 0.514, -0.05 + z * 0.055, z, 0, 0, HALF, () => (k.cyl(0.027, 0.0255, 0.007, s.steel, 32), k.cyl(0.016, 0.0145, 0.018, s.gun, 28), k.at(0, 0.0095, 0, () => k.cyl(0.0075, 0.007, 0.005, s.steel, 6))));
      // grab rails on the hoop, to climb in by
      k.at(e * 0.36, 0.28, -0.092, 0, 0, e * 0.94 + HALF, () => k.at(0, 0, -0.003, () => k.grab(0.16, 0.034, 0.007, s.trim, s.gun)));
      latch(k, s, e * 0.53, -0.045, 0.16);
    });
  }
  onePilot(k, s, {
    sill,
    // two hoods with a gap between them for the middle screen: each lifts off by itself
    lip: { line: [[0, -0.0825], [0.082, -0.0825], [0.092, -0.0745], [0.258, -0.0745], [0.266, -0.081]], thick: 0.036, tall: 0.013, roll: s.rubber },
    plate: { line: [[-0.238, -0.238], [0.238, -0.238], [0.28, -0.205], [0.28, -0.12], [0.262, -0.0865], [-0.262, -0.0865], [-0.28, -0.12], [-0.28, -0.205]], m: s.shell, deep: 0.055 },
    warn: { split: 0.093, step: 0.051, y: -0.084, z: -0.479, w: 0.047, list: [vanes ? ['S-FOILS', 'good', 'open'] : ['DRIVE', 'good', 'panel'], ['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat']], m: s.trim },
    face: { row: [[3, 'toggles', [['MAIN', 1], ['PUMP', 1], ['LTS', 0]]], [2, 'guards', '', ['ARM']], [3, 'studs', [[alone ? 'GUN L' : 'NOSE', 'on', 'panel'], [alone ? 'GUN R' : 'TAIL', 'on', 'panel'], ['ALT', 'cool', 'alt']]], [3, 'toggles', [['IFF', 1], ['NAV', 1], ['REC', 0]]]] },
    left: [
      [3.4, [[1, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL'], ['thrust', 'good', 'DRV'], ['heatNow', 'bad', 'GUN']]]]],
      [2.3, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]]
    ],
    right: [
      [3, [[1, 'arms', own?.arms || 'PROTON', { cols: 3 }]]],
      [2, [[1, 'signs', [['GUNS OUT', 'bad', 'gunsLocked'], ['HULL', 'bad', 'hull']]]]],
      [1.6, [[1, 'signs', [...(vanes ? [['OPEN', 'good', 'open'], ['SHUT', 'on', 'shut']] : [['AIR', 'good', 'panel'], ['HEAT', 'on', 'heat']]), ['FIRE', 'bad', 'fire']], 3]]]
    ],
    cheeks: { cut: [[-0.083, -0.092], [0.083, -0.092], [0.083, 0.055], [0.05, 0.092], [-0.05, 0.092], [-0.083, 0.055]], x: 0.352, w: 0.148, h: 0.165 },
    look: { x: 0.29, trim: s.trim, m: grey, arm: [[0.25, -0.035, -0.575], [0.33, -0.085, -0.62], [0.42, -0.13, -0.66]], armR: 0.009, grips: true },
    floor: { lean: 0.03, top: grey, lip: s.trim },
    rib: { zs: [-0.5, -0.2, 0.1, 0.38], w: 0.036, m: s.frame },
    onLeft: [
      [-0.47, 0.19, [[2, [[1, 'text', vanes ? 'WING VANES' : 'DRIVE COOLANT', 0.62]]], [6, [[1, 'signs', vanes ? [['OPEN', 'good', 'open'], ['SHUT', 'on', 'shut']] : [['FLOW', 'good', 'panel'], ['HOT', 'on', 'heat']], 1], [1.2, 'dials', '', [['HYD', 0.7]]]]]]],
      [-0.24, 0.25, [[1, [[1, 'lever', 'THRUST', 'throttle', ['MAX', 'IDLE'], KNOBS.block(s), { long: 0.095 }], vanes ? [1, 'lever', 'VANES', 'foils', ['OPEN', 'SHUT'], KNOBS.tee(s), { long: 0.08 }] : [1, 'knob', 'TRIM', 4]]]]],
      [0.02, 0.22, [[2.4, [[1, 'speaker', alone ? 'VOICE' : 'CREW'], [1, 'knob', 'VOL']]], [2.4, [[1, 'signs', [[alone ? 'WING' : 'GUNNER', 'good', 'comms'], [alone ? 'BASE' : 'TAIL', 'good', 'panel']], 1]]]]],
      [0.27, 0.23, [[1, [[1, 'breakers', 'BUS A   BUS B', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']]]]]]
    ],
    onRight: [
      [-0.47, 0.19, [[1, [[1, 'guards', 'ORDNANCE', ['ARM', 'DROP']], [1, 'knob', 'SPREAD', 5]]]]],
      [-0.23, 0.25, [[3, [[1, 'readout', 'FLIGHT DROID', 'cool', 6, 'droid']]], [2, [[1, 'card', 'ORDERS', '#7a221f'], [1, 'studs', [['CALL', 'cool', 'droid']]]]]]],
      [0.03, 0.22, [[2.2, [[1, 'socket', 'SUIT  AIR  VOICE', 3]]], [2, [[1, 'toggles', [['O2', 1], ['HEAT', 1], ['FAN', 0]]]]]]],
      [0.28, 0.23, [[1, [[1, 'vent', '']]]], { dots: 12 }]
    ],
    skirts: [['PACK 1', 'AIR', 'PACK 2'], ['TOOLS', 'AIR', 'RATIONS']],
    sit: { wide: 0.43, ribs: 4, head: 0.01 }
  });
  k.both(e => {
    onWall(k, s, sill, e, -0.33, 0.105, 0.2, 0.1, e < 0 ? [[1, [[1, 'text', 'CANOPY', 0.7]]], [2.4, [[1, 'guards', '', ['BLOW']], [1, 'studs', [['SEALED', 'good', 'panel']]]]]] : [[1, [[1, 'text', 'FIRE', 0.7]]], [2.4, [[1, 'guards', '', ['ENG L', 'ENG R']]]]], { lean: 0.03 });
    // (on the ribs, not let into them)
    armRest(k, s, e * (alone ? 0.538 : 0.553), -0.17, 0.17, 0.42);
    // each colour is a system; each clamp the same clamp
    loom(k, s, [[e * 0.4, -0.27, -0.72], [e * 0.52, -0.285, -0.42], [e * 0.56, -0.28, -0.05], [e * 0.565, -0.27, 0.46]], [[0.0065, s.trim], [0.0065, s.rubber], [0.0065, grey]], [0.2, 0.42, 0.64, 0.88]);
  });
  // behind the seat: the hatch through to the gunner, dogged shut, with a pane in it, and what each side of it holds. A pilot
  // who flies alone has the way in to the drive there instead, screwed shut, with a slot to feel the heat at
  k.at(0, 0.13, 0.475, 0, Math.PI, 0, () => {
    // (the bulkhead narrows as the hoop over it does: square, its upper corners stood out past the glass)
    // `rear` in `own`: a round hoop's top and how square its curve is.
    const half = own?.rear
        ? y => 0.555 * Math.max(0, 1 - ((y + 0.18) / (own.rear[0] + 0.05)) ** own.rear[1]) ** (1 / own.rear[1]) - 0.012
        : y => at.c[0] + ((at.v[0] - at.c[0]) * (y + 0.13 - at.c[1])) / (at.v[1] - at.c[1]) - 0.008,
      edge = (own?.rear ? [-0.18, -0.06, 0.02, 0.1, 0.18] : [-0.18, 0.18]).map(y => [half(y), y]);
    k.at(0, 0, -0.016, () => k.prism([...edge, ...edge.slice().reverse().map(([x, y]) => [-x, y])], 0.02, s.tub, 0.004));
    k.prism([[-0.19, -0.15], [0.19, -0.15], [0.23, -0.1], [0.23, 0.12], [0.18, 0.17], [-0.18, 0.17], [-0.23, 0.12], [-0.23, -0.1]], 0.024, s.shell, 0.006);
    if (alone) k.at(0, 0.03, 0.024, () => board(k, s, 0.34, 0.2, [[1, [[1, 'text', 'DRIVE ACCESS', 0.9]]], [3, [[1, 'vent', '']]]], { dots: 14, body: 0.01 }));
    else {
      k.at(0, 0.02, 0.008, HALF, 0, 0, () => k.lathe([[0.056, 0.02], [0.074, 0.02], [0.082, 0.012], [0.082, -0.006], [0.056, -0.006], [0.056, 0.02]].reverse(), s.trim, { seg: 28, sharp: 0.85 }));
      for (let i = 0; i < 8; i++) k.at(Math.cos((i * Math.PI) / 4) * 0.069, 0.02 + Math.sin((i * Math.PI) / 4) * 0.069, 0.03, () => k.bolt(0.0045, s.steel));
      k.at(0, 0.02, 0.004, () => k.lamp(0.1, 0.1, 0.003, 0x5c8fb0, 'panel', { round: true, level: 0.22, body: s.dark }));
    }
    for (const x of [-0.19, 0.19]) for (const y of [-0.08, 0.1]) k.at(x, y, 0.02, 0, 0, x > 0 ? 0.5 : -0.5, () => k.box(0.018, 0.06, 0.016, s.steel, 0.004));
    k.at(0, -0.12, 0.014, () => k.grab(0.16, 0.03, 0.007, s.trim, s.gun));
    for (const e of [-1, 1]) k.at(e * 0.3135, -0.04, 0.012, () => board(k, s, 0.14, 0.22, e > 0 ? [[2, [[1, 'text', 'FIRST AID', 0.8]]], [3, [[1, 'card', 'KIT', '#a83226']]], [2, [[1, 'grab']]]] : [[3, [[1, 'breakers', alone ? 'BUS C' : 'GUNNER', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']]]], [3, [[1, 'dials', '', [['AIR', 0.8], ['CELL', 0.65]]]]]], { dots: 14, body: 0.02 }));
  });
  bottle(k, s, 0.46, -0.27, 0.4, s.trim, { r: 0.042, h: 0.2 });
  mask(k, s, [0.318, -0.315, 0.13], 0.52, 0.32);
  // ---- outside: the long nose dropping away, and the two great intakes level with the pilot's shoulders
  if (own) k.outer(() => own.outside(k, s));
  else k.outer(() => {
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

// ---------------------------------------------------------------- the hive's fighter

// Belbullab and its kin: cast in one pour by a hive that builds from the inside out, for an officer who pays well. Ribs
// like a breastbone's meet over his head; between them the walls are cells. Nothing is screwed on: what he needs sits in
// pits in the casting, and what must be reached is on the ends of the ribs.
export function separatist(k, own = null) {
  if (!own) k.blown = 0.2; // (its glass is one bubble under the ribs)
  const s = materials({ shell: 0x6b5f49, frame: 0x7d7056, tub: 0x3a3428, trim: 0x8a5a24, hull: 0x7b7a74, mark: 0x4d5a3c, floor: 0x3c372c, leather: 0x40392a, roll: 0x2a251c, web: 0x6d6446, face: '#29261d', ink: '#d6e6b0', gloss: 0.62, lit: { on: 0xffa838, good: 0x8cf04c, cool: 0x7fe0b0 }, ...own?.tint }),
    plain = { ...s, glyphs: false },
    bone = paint(0x978a6c, 0.6),
    old = paint(0x5d5340, 0.7),
    amber = paint(0x6e4a1c, 0.3),
    at = {
      a: [0.5, -0.15, -1.1],
      T: [0.27, 0.46, -0.56],
      b: [0.62, -0.1, -0.22],
      u: [0.28, 0.54, -0.02],
      c: [0.6, -0.05, 0.49],
      v: [0.28, 0.54, 0.49]
    },
    sill = own?.frame ? own.frame(k, s) : [at.a, at.b, at.c],
    to = [0, 0.05, -0.1],
    m = (e, p) => [e * p[0], p[1], p[2]];
  if (!own?.frame) {
    cage(k, s, at, {
      panes: [['-a', 'a', 'T', '-T'], ['a', 'b', 'u', 'T'], ['-T', 'T', 'u', '-u']],
      skins: [[['b', 'c', 'v', 'u'], s.tub], [['-u', 'u', 'v', '-v'], s.tub], [['-c', 'c', 'v', '-v'], s.tub]]
    });
    k.both(e => {
      const p = (...l) => l.map(q => m(e, q));
      // (they lie on the edges of the glass, a finger's bow in them: more, and its seam would show beside them)
      const bow = (a, b, t) => lerp(a, b, t).map((v, i) => (i ? v : v + 0.007));
      // the breast ribs: thick where they leave the sill, thin over the glass, swelling again where they join the spine
      limb(k, p([0.54, -0.3, -1.12], at.a, bow(at.a, at.T, 0.42), bow(at.a, at.T, 0.76), at.T, [0.13, 0.56, -0.5], [0, 0.585, -0.47]), [0.05, 0.034, 0.02, 0.0185, 0.024, 0.032, 0.036], bone, { flat: 1.25, to, seg: 24, steps: 9 });
      limb(k, p([0.622, -0.35, -0.22], at.b, bow(at.b, at.u, 0.38), bow(at.b, at.u, 0.74), at.u, [0.14, 0.61, 0], [0, 0.63, 0.01]), [0.055, 0.038, 0.024, 0.022, 0.028, 0.036, 0.04], bone, { flat: 1.2, to, seg: 24, steps: 9 });
      limb(k, p([0.612, -0.35, 0.3], [0.605, -0.05, 0.31], [0.505, 0.13, 0.31], [0.375, 0.37, 0.31], [0.27, 0.525, 0.31], [0.13, 0.55, 0.31], [0, 0.555, 0.31]), [0.06, 0.044, 0.034, 0.032, 0.036, 0.04, 0.044], bone, { flat: 1.1, to, seg: 24, steps: 9 });
      // the lip of the cast along the glass, a knuckle at each rib
      limb(k, p([0.4, -0.155, -1.12], at.a, [0.565, -0.125, -0.65], at.b, [0.615, -0.075, 0.14], at.c), [0.02, 0.03, 0.022, 0.034, 0.024, 0.034], s.frame, { flat: 0.9, to, seg: 22, steps: 9 });
      for (const [q, r] of [[at.a, 0.045], [at.b, 0.05], [[0.61, -0.05, 0.31], 0.047], [at.T, 0.032], [at.u, 0.036]]) k.at(...m(e, q), () => k.ball(r, bone, { seg: 32 }));
      // the light that runs in the lip's groove: it is how the hive marks an edge
      strip(k, (e > 0 ? l => l : l => l.reverse())(p([0.484, -0.13, -1.03], [0.555, -0.106, -0.62], [0.592, -0.082, -0.29])), 0.0032, 0x8cf04c, { level: 0.75, d: 0.0052 });
      strip(k, (e > 0 ? l => l : l => l.reverse())(p([0.484, -0.13, -1.035], [0.555, -0.106, -0.62], [0.592, -0.082, -0.28])), 0.0105, 0x14160e, { level: 0.05, d: 0.004 });
      // cells in the wall behind the glass, the deep ones closed with amber, a grub's lamp in one
      quilt(k, s, flip(e, [[0.584, -0.028, -0.15], [0.573, -0.012, 0.225], [0.316, 0.47, 0.225], [0.337, 0.435, 0.0]]), 4, 7, { stud: null, out: 0.006, make: (q, w, h, i, j) => {
        const r = Math.min(w, h) * 0.52;
        q.at((j % 2 ? 0.25 : -0.25) * w, 0, 0, HALF, 0, 0, () => q.lathe([[r * 1.04, -0.004], [r, 0.009], [r * 0.8, 0.007], [r * 0.7, -0.006]], s.frame, { seg: 6, sharp: 0.9 }));
        if ((i * 3 + j) % 5 === 1) q.at((j % 2 ? 0.25 : -0.25) * w, 0, 0, HALF, 0, 0, () => q.lathe([[r * 0.72, -0.004], [r * 0.715, 0.0035], [r * 0.62, 0.0066], [r * 0.38, 0.0092], [0, 0.0102]], amber, { seg: 6, sharp: 0.1 }));
      } });
    });
    // the spine overhead, where the ribs join, and a seam of light down it
    limb(k, [[0, 0.585, -0.47], [0, 0.6, -0.4], [0, 0.625, -0.1], [0, 0.63, 0.2], [0, 0.6, 0.5]], [0.034, 0.036, 0.042, 0.046, 0.05], bone, { flat: 1, to: [0, 0, 0], seg: 24, steps: 8 });
    // (a knuckle where the two halves of each rib meet under it, as at their sides)
    for (const [y, z, r] of [[0.583, -0.472, 0.049], [0.628, 0.01, 0.052], [0.553, 0.31, 0.053]]) k.at(0, y, z, () => k.ball(r, bone, { seg: 32 }));
    for (const z of [-0.32, -0.2, 0.1, 0.2]) k.at(0, z < -0.25 ? 0.567 : z < 0 ? 0.575 : 0.582, z, HALF, 0, 0, () => k.lamp(0.02, 0.05, 0.006, 0x8cf04c, 'panel', { round: true, level: 0.7, body: old }));
  }
  onePilot(k, s, {
    sill,
    lip: { line: [[0, -0.073], [0.06, -0.0755], [0.12, -0.0735], [0.2, -0.078], [0.266, -0.092]], thick: 0.04, tall: 0.018, m: old, roll: s.frame, r: 0.008 },
    // the pit the screens lie in: drawn down to a keel, like the front of a skull
    plate: { line: [[-0.05, -0.262], [0.05, -0.262], [0.215, -0.2455], [0.284, -0.229], [0.3, -0.16], [0.285, -0.096], [0.25, -0.0855], [-0.25, -0.0855], [-0.285, -0.096], [-0.3, -0.16], [-0.284, -0.229], [-0.215, -0.2455]], m: s.shell, deep: 0.05 },
    warn: null,
    face: { rowY: -0.262, row: [[2, 'studs', [['MAIN', 'good', 'power'], ['PUMP', 'good', 'panel']]], [3, 'studs', [['LAMPS', 'on', 'panel'], ['ALT', 'cool', 'alt'], ['COMMS', 'good', 'comms']]], [2, 'studs', [['HATCH', 'good', 'panel'], ['FIRE', 'bad', 'fire']]]] },
    bezel: { bolts: false, m: old },
    left: null,
    right: null,
    look: { round: true, x: -0.292, m: s.frame, trim: old },
    floor: { lean: 0.035, top: old, lip: s.frame },
    rib: null,
    fly: { make: () => {
      // a grip that fills the hand: a knot of bone, and a thumb's worth of light
      k.lathe([[0.012, -0.075], [0.024, -0.062], [0.02, -0.04], [0.026, -0.018], [0.021, 0.004], [0.03, 0.03], [0.034, 0.05], [0.022, 0.068], [0, 0.074]], own ? bone : old, { seg: 32, sharp: 0.1 });
      k.at(0, 0.058, 0.027, -0.5, 0, 0, () => k.lamp(0.016, 0.016, 0.006, s.lit.bad, 'panel', { round: true, level: 0.6, body: old }));
      k.at(0, 0.018, -0.03, 0.3, 0, 0, () => k.box(0.012, 0.04, 0.014, s.trim, 0.005));
    } },
    onLeft: [
      [-0.45, 0.19, [[2, [[1, 'text', 'CABIN', 0.7]]], [3, [[1, 'dials', '', [['AIR', 0.6], ['HEAT', 0.3]]]]]]],
      [-0.21, 0.25, [[1, [[1, 'lever', 'DRIVE', 'throttle', ['MAX', 'MIN'], KNOBS.ball(s), { long: 0.085, side: 0.4 }], [1, 'knob', 'FEED', 7]]]]],
      [0.06, 0.2, [[1, [[1, 'readout', 'STORES', 'good', 5]]]]],
      [0.31, 0.2, [[2, [[1, 'speaker', 'WING']]], [2, [[1, 'signs', [['CALL', 'good', 'comms'], ['DROID', 'on', 'droid']]]]]]]
    ],
    onRight: [
      [-0.45, 0.19, [[3, [[1, 'dials', '', [['FEED', 0.7], ['HEAT', 0.4]]]]], [2, [[1, 'text', 'GUNS', 0.7]]]]],
      [-0.21, 0.25, [[2, [[1, 'guards', '', ['CUT', 'EJECT']]]], [2, [[1, 'toggles', [['PUMP', 1], ['VENT', 0], ['TRIM', 1]]]]]]],
      [0.06, 0.2, [[2, [[1, 'socket', 'SUIT AIR', 2]]], [2, [[1, 'card', 'ORDERS']]]]],
      [0.31, 0.2, [[1, [[1, 'vent', '']]]], { dots: 12 }]
    ],
    sit: { wide: 0.42, ribs: 7, head: 0.03 },
    back: { m: old }
  });
  caution(k, plain, [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']], { split: 0.082, step: 0.052, y: -0.084, z: -0.486, w: 0.048, m: old });
  // the ends of two ribs, brought round to his hands, and a pit in each with what he has to read there
  k.both(e => {
    limb(k, [[0.6, -0.2, -0.62], [0.52, -0.23, -0.545], [0.405, -0.235, -0.505]].map(p => m(e, p)), [0.05, 0.036, 0.03], s.frame, { flat: 0.8, to: [0, 0, 0], seg: 20, steps: 8 });
    k.at(e * 0.355, -0.167, -0.456, -0.12, -e * 0.62, 0, () => {
      k.at(0, 0, -0.022, HALF, 0, 0, () => k.lathe([[0.107, -0.02], [0.107, 0.016], [0.098, 0.027], [0.0925, 0.022], [0.0925, 0.0]], s.shell, { seg: 6, sharp: 0.9 }));
      k.at(0, 0, 0, () => board(k, s, 0.112, 0.12, e < 0 ? [
        [4, [[1, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL'], ['heatNow', 'bad', 'GUN']]]]],
        [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['ION', 'cool', 'ion']], 3]]]
      ] : [
        [3, [[1, 'arms', '', { cols: 3, round: true }]]],
        [2, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire'], ['POWER', 'good', 'power']], 3]]],
        [2, [[1, 'readout', '', 'good', 9]]]
      ], { screws: false, body: 0.02, dots: 26 }));
    });
    // sinew: what a hive runs its power in, tied down with the same stuff
    const run = [[0.44, -0.25, -0.86], [0.57, -0.27, -0.5], [0.625, -0.265, -0.08], [0.63, -0.26, 0.46]].map(p => m(e, p)),
      bent = smooth(run, 24);
    loom(k, s, run, [[0.011, amber], [0.007, s.rubber, true], [0.009, amber]], [], {});
    // (a gland of the same bone where they go into the rib, and come out of it)
    for (const z of [-0.246, -0.163]) {
      const p = bent.reduce((a, p) => (Math.abs(p[2] - z) < Math.abs(a[2] - z) ? p : a));
      if (own) {
        // (no rib to go into: a clamp round all three, screwed to the wall)
        k.at(p[0], p[1], z, () => {
          k.box(0.034, 0.066, 0.03, s.frame, 0.004);
          for (const q of [-1, 1]) k.at(-e * 0.0175, q * 0.022, 0, 0, -e * HALF, 0, () => k.bolt(0.0042, s.steel));
        });
      } else k.at(p[0], p[1] + 0.0004, z, () => limb(k, [[0, -0.033, 0], [0, 0, 0], [0, 0.033, 0]], [0.017, 0.025, 0.017], bone, { seg: 20, steps: 6, close: 'roll', to: [0, 0, 9] }));
    }
    // (each tie is drawn tight about all three)
    for (const z of [-0.5, -0.3, -0.05, 0.12, 0.42]) {
      const [x, y] = bent.reduce((a, p) => (Math.abs(p[2] - z) < Math.abs(a[2] - z) ? p : a));
      const ends = k.ends.length;
      k.at(x, y, z, () => limb(k, Array.from({ length: 15 }, (_, i) => { const a = (i / 12) * Math.PI * 2, up = Math.sin(a); return [Math.cos(a) * (0.0135 + 0.001 * up), up * 0.0125 + (up > 0.01 ? 0.0201 : up < -0.01 ? -0.0193 : 0), 0.002 * Math.cos(a * 2)]; }), Array(15).fill(0.0042), bone, { seg: 7, steps: 3, close: false, to: [0, 0, 9] }));
      k.ends.length = ends; // (a ring has none)
    }
    armRest(k, s, e * 0.6, -0.165, 0.09, 0.31);
    // cells under the glass, too: shallow ones, a hand's width each
    for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) {
      const z = -0.86 + i * 0.094 + (j % 2) * 0.047,
        w = along(sill, z);
      k.at(e * (w[0] + 0.004), w[1] - 0.052 - j * 0.08, z, 0, -e * (z < -0.22 ? 1.44 : 1.6), 0, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0.051, -0.008], [0.047, 0.007], [0.038, 0.005], [0.033, -0.008]], s.frame, { seg: 6, sharp: 0.9 })));
    }
  });
  mask(k, s, [-0.305, -0.305, 0.17], -0.55, 0.36);
  // ---- outside: the long skull of a nose, and the two hulls it hangs between, their tips level with his feet
  if (own) k.outer(() => own.outside(k, s));
  else k.outer(() => {
    const g = [[-0.65, -0.19, 0.4], [-0.67, -0.18, -0.2], [-0.54, -0.2, -1.16], [0.54, -0.2, -1.16], [0.67, -0.18, -0.2], [0.65, -0.19, 0.4]],
      o = [[-1.0, -0.8, 0.6], [-1.02, -0.75, -0.4], [-0.72, -0.42, -2.3], [0.72, -0.42, -2.3], [1.02, -0.75, -0.4], [1.0, -0.8, 0.6]];
    skin(k, g, o, s.hull, [0, -2, 0], { cell: 0.2 });
    nose(k, [[-6.4, 0.1, -1.2, -1.5, 0.4], [-5.6, 0.42, -0.72, -1.6, 0.35], [-4, 0.7, -0.42, -1.7, 0.35], [-2.25, 0.8, -0.4, -1.8, 0.5], [-1.45, 0.9, -0.88, -1.85, 0.5], [-0.9, 1.1, -0.95, -1.9, 0.5], [0.4, 1.1, -0.95, -1.9, 0.5]], s.hull);
    limb(k, [[0, -0.46, -2.2], [0, -0.4, -3.4], [0, -0.62, -5], [0, -1.12, -6.3]], [0.05, 0.09, 0.08, 0.04], s.mark, { flat: 0.5, to: [0, 5, -4] });
    k.both(e => {
      skin(k, [[1.0, -0.95, 0.6], [1.0, -0.9, -2.6]].map(p => m(e, p)), [[1.6, -1.05, 0.4], [1.6, -1.0, -2.2]].map(p => m(e, p)), s.hull, [0, -6, 0], { cell: 0.3 });
      limb(k, [[1.95, -1.1, 1.4], [2.0, -1.0, -1], [1.95, -1.0, -3], [1.8, -1.15, -4.4], [1.75, -1.25, -5]].map(p => m(e, p)), [0.32, 0.4, 0.38, 0.2, 0.04], s.hull, { flat: 1.3, seg: 12, to: [0, 0, -3] });
      for (const z of [-3.2, -2.0]) pod(k, e * 1.42, -0.88, z - 1.4, [[0.02, 0], [0.05, 0.02], [0.05, 1.3], [0.11, 1.4], [0.12, 2.4], [0.05, 2.5]], s.gun, 12);
    });
  });
}

// ---------------------------------------------------------------- the droid fighters

// Vulture, Hyena, tri-fighter: nobody flies these, so this is the inside of a head. One lens looks ahead, a slit looks out
// to each side; what thinks is racked in cards round it, and the ball that knows which way is up hangs where a seat would.
export function droid(k) {
  const s = materials({ shell: 0x50545a, frame: 0x62676e, tub: 0x2c2f34, trim: 0x2f4f86, hull: 0x6d7076, mark: 0x2f4f86, floor: 0x3a3e44, roll: 0x1b1d20, web: 0x7d8288, face: '#1d2126', ink: '#a9c6da', lit: { on: 0xff3a26, bad: 0xff3a26, good: 0x8fd6ff, cool: 0x6fd0ff } }),
    plain = { ...s, glyphs: false },
    copper = bare(0xa8683c, 0.36),
    brass = bare(0x9d8648, 0.38),
    green = paint(0x23423a, 0.5),
    blue = paint(0x233457, 0.45),
    Z = -0.93,
    at = {
      p: [0.35, -0.15, Z],
      q: [0.475, -0.03, Z],
      r: [0.475, 0.34, Z],
      t: [0.34, 0.475, Z],
      A: [0.535, -0.12, -0.8],
      B: [0.6, -0.08, -0.22],
      C: [0.46, 0.4, -0.16],
      D: [0.47, 0.42, -0.6],
      c: [0.58, -0.05, 0.49],
      v: [0.4, 0.46, 0.49]
    },
    sill = [[0.36, -0.15, Z], at.A, at.B, at.c],
    to = [0, 0.05, -0.1],
    ring = [at.p, at.q, at.r, at.t].concat([at.t, at.r, at.q, at.p].map(([x, y, z]) => [-x, y, z]));
  cage(k, s, at, {
    to,
    bars: [
      [['A', 'D', 'C', 'B'], 0.03, 0.04, { closed: true, bolts: 0.08 }],
      [['B', 'c'], 0.04, 0.05, { gasket: false, bolts: 0.12 }],
      [['p', 'A'], 0.03, 0.04, { gasket: false, bolts: 0 }],
      [['-D', 'D'], 0.05, 0.05, { bolts: 0.09, gasket: false }],
      [['-C', 'C'], 0.05, 0.05, { bolts: 0.09, gasket: false }]
    ],
    panes: [['A', 'B', 'C', 'D']],
    skins: [[['p', 'q', 'A'], s.shell], [['q', 'r', 'D', 'A'], s.shell], [['r', 't', 'D'], s.shell], [['-t', 't', 'D', '-D'], s.shell], [['-D', 'D', 'C', '-C'], s.tub], [['-C', 'C', 'v', '-v'], s.tub], [['B', 'c', 'v', 'C'], s.tub], [['-c', 'c', 'v', '-v'], s.tub]]
  });
  k.pane(...ring);
  // the lens: its seat, a ring that turns to focus it, and the leaves that shut it when it looks at a sun, folded away
  const about = (f, z) => ring.map(([x, y]) => [x * f, 0.1625 + (y - 0.1625) * f, z]);
  framed(k, s, ring, { w: 0.036, h: 0.05, closed: true, bolts: 0.07, to: [0, 0.16, 0.6] });
  k.beam(about(1.0, Z + 0.062), 0.016, 0.02, s.steel, { closed: true, to: [0, 0.16, Z + 0.05], r: 0.004 });
  k.beam(about(0.98, Z + 0.032), 0.014, 0.016, s.trim, { closed: true, to: [0, 0.16, Z + 0.6], r: 0.004 });
  about(0.985, Z + 0.062).forEach((a, i, l) => {
    const b = l[(i + 1) % l.length],
      n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.017),
      w = Math.atan2(b[1] - a[1], b[0] - a[0]);
    for (let j = 0; j < n; j++) k.at(...lerp(a, b, (j + 0.5) / n), 0, 0, w, () => k.box(0.006, 0.007, 0.018, s.gun, 0.001));
  });
  // the motor that turns it, on the right, its pinion in the teeth
  k.at(0.4495, 0.24, Z + 0.118, HALF, 0, 0, () => {
    // (along it from the pinion back: +y is towards the droid, +x to the wall)
    k.cyl(0.0225, 0.0225, 0.072, s.gun, 28);
    for (let i = 0; i < 14; i++) k.at(0, 0.004, 0, 0, (i * Math.PI) / 7, 0, () => k.at(0, 0, 0.0225, () => k.box(0.0035, 0.044, 0.005, s.gun, 0.001)));
    k.at(0, -0.054, 0, () => k.cyl(0.013, 0.013, 0.019, brass, 20));
    for (let i = 0; i < 12; i++) k.at(0, -0.054, 0, 0, (i * Math.PI) / 6, 0, () => k.at(0, 0, 0.014, () => k.box(0.0036, 0.017, 0.0055, brass, 0.0008)));
    k.lathe([[0.0225, 0.034], [0.0225, 0.04], [0.019, 0.046], [0.008, 0.047], [0, 0.047]], s.steel, { seg: 28 });
    // (the plate it is flanged to and the saddle under it, both bolted to the wall)
    k.at(0.008, -0.037, 0, () => k.box(0.066, 0.006, 0.064, s.steel, 0.0015));
    for (const [x, z] of [[-0.018, 0.025], [-0.018, -0.025]]) k.at(x, -0.0335, z, () => k.bolt(0.004, s.gun));
    k.at(0.022, 0.004, 0, () => k.box(0.03, 0.056, 0.034, s.steel, 0.003));
    k.at(0.034, 0.004, 0, 0, 0, -0.04, () => k.box(0.012, 0.076, 0.1, s.frame, 0.003));
    k.both(q => k.both(j => k.at(0.0275, 0.004 + j * 0.028, q * 0.04, 0, -HALF, 0, () => k.bolt(0.0052, s.steel))));
    for (const y of [-0.018, 0.026]) k.at(0, y, 0, () => k.torus(0.0235, 0.0024, s.steel, { seg: 28, tube: 6 }));
  });
  // (what feeds it: out of its back, round, and through the wall)
  k.tube([[0.4495, 0.24, Z + 0.16], [0.4495, 0.238, Z + 0.182], [0.456, 0.222, Z + 0.196], [0.472, 0.2, Z + 0.19], [0.5, 0.188, Z + 0.18]], 0.0055, s.rubber);
  k.at(0.4495, 0.24, Z + 0.168, HALF, 0, 0, () => k.cyl(0.0085, 0.0085, 0.012, brass, 6));
  k.at(0.481, 0.194, Z + 0.186, 0, 0, HALF - 0.3, () => k.cyl(0.0095, 0.0095, 0.014, brass, 6));
  // the brow: what splits the lens in two eyes from outside, a rod with a gauge head that keeps it in focus
  k.beam([[0, 0.49, Z + 0.02], [0, 0.44, Z + 0.02]], 0.05, 0.03, s.frame, { to, r: 0.006 });
  k.at(0, 0.448, Z + 0.038, () => k.lamp(0.022, 0.012, 0.006, 0xff3a26, 'panel', { level: 1.1, body: s.gun }));
  // red under each slit and blue along the racks: the paths what it sees takes
  k.both(e => {
    const f = l => (e > 0 ? l : l.map(([x, y, z]) => [-x, y, z]).reverse());
    strip(k, f([[0.504, -0.091, -0.755], [0.56, -0.0565, -0.26]]), 0.009, 0xff2a18, { level: 1.5, body: s.dark });
    strip(k, f([[0.4473, 0.3833, -0.532], [0.44, 0.367, -0.2]]), 0.006, 0xff2a18, { level: 1.1, body: s.dark });
  });
  onePilot(k, s, {
    sill,
    lip: { line: [[0, -0.0745], [0.255, -0.0745], [0.268, -0.0845]], rail: 0.25, thick: 0.022, tall: 0.008, m: s.dark, roll: s.gun, r: 0.002 },
    // for the hive's fitters, not for it: three plates on one open frame, a foot at each corner
    plate: { line: [[-0.262, -0.2335], [0.262, -0.2335], [0.262, -0.0865], [-0.262, -0.0865]], m: s.gun, deep: 0.02 },
    warn: null,
    face: { rowW: 0.44, row: [[3, 'studs', [['MAIN', 'good', 'power'], ['ALT', 'cool', 'alt'], ['GUNS', 'on', 'panel']]], [3, 'readout', '', 'cool', 4], [3, 'studs', [['LINK', 'good', 'comms'], ['LEGS', 'cool', 'panel'], ['FIRE', 'bad', 'fire']]]] },
    bezel: { m: s.dark },
    left: null,
    right: null,
    look: { x: 0.292, m: s.gun, trim: s.trim, arm: [[0.26, -0.035, -0.575], [0.36, -0.06, -0.66], [0.47, -0.02, Z + 0.09]], armR: 0.008 },
    floor: { lean: 0.02, top: s.shell, lip: s.steel },
    rib: { zs: [-0.62, -0.2, 0.2], m: s.shell },
    fly: null,
    feet: null,
    sit: null,
    pull: false,
    back: { m: s.dark }
  });
  caution(k, plain, [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']], { y: -0.0795, z: -0.4865, w: 0.05, step: 0.056, m: s.gun });
  k.both(e => k.both(q => k.at(e * 0.252, q * 0.066 - 0.16, -0.5085, () => k.at(0, 0, 0, HALF, 0, 0, () => k.cyl(0.0075, 0.0075, 0.012, brass, 6)))));
  // what a cheek panel would be on another craft: two bare boards on stand-offs, their parts to be seen
  k.both(e => k.at(e * 0.352, -0.176, -0.468, -0.12, -e * 0.62, 0, () => {
    k.at(0, 0, -0.012, () => k.box(0.158, 0.176, 0.004, green, 0.0012));
    // (and the angle iron they are bolted to, out from the plate the screens are in)
    for (const y of [-0.055, 0.055]) k.at(-e * 0.06, y, -0.05, () => k.box(0.012, 0.018, 0.08, s.steel, 0.002));
    k.both(q => k.both(j => k.at(q * 0.071, j * 0.08, -0.018, HALF, 0, 0, () => k.cyl(0.005, 0.005, 0.03, brass, 8))));
    board(k, s, 0.125, 0.15, e < 0 ? [
      [4, [[1, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'good', 'HULL'], ['thrust', 'good', 'DRV'], ['heatNow', 'bad', 'GUN']]]]],
      [1.8, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['ION', 'cool', 'ion']], 3]]]
    ] : [
      [3, [[1, 'arms', '', { cols: 6 }]]],
      [2, [[1, 'readout', '', 'cool', 11]]],
      [1.8, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire'], ['LOGIC', 'cool', 'droid']], 3]]]
    ], { body: 0.012, dots: 26 });
    for (let i = 0; i < 9; i++) k.at(-0.066 + i * 0.0165, -0.085, -0.004, () => k.box(0.007, 0.01, 0.012, i % 4 ? s.dark : copper, 0.001));
  }));
  // ---- the racks: cards on edge in their slots, each with the tab it is drawn by and a light at its root
  const rack = (x, y, z, w, h, d, n, ry, live, open = false) => k.at(x, y, z, 0, ry, 0, () => {
    if (!open) k.at(0, h / 2 + 0.008, 0, () => k.box(w + 0.02, 0.012, d, s.frame, 0.002));
    else for (const q of [-1, 1]) k.at(0, h / 2 - 0.006, q * d * 0.46, () => k.box(w + 0.02, 0.01, 0.007, s.steel, 0.002));
    k.at(0, -h / 2 - 0.008, 0, () => k.box(w + 0.02, 0.012, d, s.frame, 0.002));
    k.both(e => k.at(e * (w / 2 + 0.006), 0, 0, () => k.box(0.01, h, d, s.frame, 0.002)));
    for (let i = 0; i < n; i++) {
      const u = -w / 2 + ((i + 0.5) * w) / n,
        c = [green, blue, green, s.dark][(i * 7 + n) % 4],
        out = (i * 5 + n) % 11 === 3 ? 0.012 : 0;
      k.at(u, 0, out, () => k.box((w / n) * 0.3, h - 0.004, d * 0.9, c, 0.001));
      k.at(u, h * 0.36, d * 0.45 + 0.006 + out, () => k.box((w / n) * 0.62, h * 0.16, 0.01, i % 6 === 2 ? s.trim : s.steel, 0.002));
      // (in the gap beside its card, on the shelf's front edge)
      if (i % 2 === 0 && i < n - 1) k.at(u + (w / n) * 0.5, -h / 2 + 0.0035, d * 0.46, () => k.lamp((w / n) * 0.5, 0.007, 0.018, i % 8 === 0 ? 0xff3a26 : 0x6fd0ff, live[i % live.length], { level: 1 }));
    }
  });
  k.both(e => {
    rack(e * 0.545, 0.15, 0.02, 0.3, 0.17, 0.08, 13, -e * (HALF + 0.02), ['droid', 'panel', 'comms']);
    rack(e * 0.52, 0.15, 0.36, 0.28, 0.17, 0.08, 12, -e * (HALF + 0.1), ['panel', 'power']);
    rack(e * 0.415, -0.268, -0.2, 0.4, 0.09, 0.17, 15, -e * HALF, ['power', 'panel', 'alt'], true);
    // bus bars from the racks to the eye, on china feet
    const china = paint(0xa9a596, 0.3);
    for (let i = 0; i < 3; i++) {
      const y = -0.105 - i * 0.034;
      k.beam([[e * 0.566, y + 0.015, 0.492], [e * 0.578, y, -0.2], [e * 0.535, y - 0.035, -0.72]], 0.02, 0.006, i === 1 ? brass : copper, { to: [0, -0.1, 0], r: 0.001 });
    }
    k.at(e * 0.564, -0.124, 0.488, () => k.box(0.03, 0.12, 0.018, china, 0.005));
    for (const z of [0.35, 0.05, -0.25, -0.5]) k.at(e * (along(sill, z)[0] - 0.012), (z < -0.2 ? -0.139 + (z + 0.2) * 0.067 : -0.139 + (z + 0.2) * 0.023), z, () => k.box(0.03, 0.12, 0.018, china, 0.005));
    // the rods to its legs and guns, one a side: they work as it steers
    k.mover(e > 0 ? 'pedalR' : 'pedalL', [e * 0.13, -0.68, 0.1], () => {
      k.tube([[e * 0.13, -0.62, -1.07], [e * 0.13, -0.62, -0.1]], 0.012, s.steel, { straight: true });
      k.at(e * 0.13, -0.62, -0.1, () => k.box(0.036, 0.036, 0.06, s.gun, 0.006));
      k.at(e * 0.13, -0.62, -0.56, HALF, 0, 0, () => k.cyl(0.021, 0.021, 0.26, s.gun, 16));
    });
    k.at(e * 0.13, -0.64, 0.0, () => k.box(0.06, 0.08, 0.2, s.shell, 0.008));
    k.tube([[e * 0.13, -0.6, 0.08], [e * 0.14, -0.5, 0.2], [e * 0.22, -0.32, 0.3], [e * 0.36, -0.29, 0.34]], 0.011, s.rubber, { ribs: 90 });
    // what cools it: a pipe in and a pipe out, lagged
    k.tube([[e * 0.3, -0.37, -0.52], [e * 0.29, -0.4, -0.2], [e * 0.29, -0.4, 0.45]], 0.014, copper, {});
    for (const z of [-0.35, -0.05, 0.25]) k.at(e * 0.29, -0.4, z, HALF, 0, 0, () => k.cyl(0.02, 0.02, 0.022, s.gun, 12));
  });
  // the ball in its rings: which way is up, and how fast that is changing; the inner ring leans as it turns
  k.at(0, -0.5, -0.33, () => {
    k.at(0, -0.17, 0, () => k.lathe([[0.15, -0.158], [0.15, -0.05], [0.12, -0.04], [0.1, 0], [0.085, 0.004], [0, 0.004]], s.shell, { seg: 28, sharp: 0.85 }));
    for (const q of [0, HALF]) k.at(0, 0, 0, 0, q + 0.78, 0, () => k.beam([[-0.13, -0.17, 0], [-0.142, 0, 0], [-0.1, 0.1, 0]], 0.024, 0.012, s.frame, { to: [0, 0, 0], r: 0.003 }));
    for (const q of [3.93, 5.5]) k.at(0, 0, 0, 0, q, 0, () => k.beam([[-0.13, -0.17, 0], [-0.142, 0, 0], [-0.1, 0.1, 0]], 0.024, 0.012, s.frame, { to: [0, 0, 0], r: 0.003 }));
    k.at(0, 0.1, 0, HALF * 0, 0, 0, () => k.at(0, 0, 0, () => k.torus(0.1, 0.007, s.steel, { seg: 32, tube: 8 })));
  });
  // (a cup on a post, that the rings turn in)
  k.at(0, -0.5, -0.33, () => k.lathe([[0.014, -0.168], [0.012, -0.137], [0.036, -0.108], [0.036, -0.0917], [0.02, -0.0964], [0, -0.0984]], s.gun, { seg: 24, sharp: 0.5 }));
  k.mover('stick', [0, -0.5, -0.33], () => k.at(0, -0.5, -0.33, () => {
    k.ball(0.078, blue, { seg: 26 });
    k.at(0, 0, 0, HALF, 0, 0, () => k.torus(0.093, 0.0055, brass, { seg: 30, tube: 8 }));
    k.at(0, 0, 0, 0, 0.6, 0, () => k.torus(0.105, 0.0055, copper, { seg: 30, tube: 8 }));
    k.at(0, 0.0, 0, HALF, 0, 0, () => k.torus(0.0785, 0.0025, s.web, { seg: 30, tube: 6 }));
    k.at(0, 0.078, 0, -HALF, 0, 0, () => k.lamp(0.016, 0.016, 0.004, 0x6fd0ff, 'droid', { round: true, level: 1.6, body: brass }));
  }));
  // the valve that feeds its drives and the cam that sets its legs, each on a motor
  const servo = m => () => {
    k.at(0, 0.004, 0, 0, 0, HALF, () => k.cyl(0.02, 0.02, 0.05, s.gun, 18));
    k.both(q => k.at(q * 0.027, 0.004, 0, 0, 0, HALF, () => k.cyl(0.013, 0.013, 0.008, m, 12)));
    k.at(0, 0.026, 0, -HALF, 0, 0, () => k.lamp(0.008, 0.008, 0.004, 0x6fd0ff, 'boost', { round: true, level: 1.4 }));
  };
  shelf(k, s, -0.41, 0.19, -0.325, [[0.17, 0.32, [[1, [[1, 'lever', 'FEED', 'throttle', ['OPEN', 'SHUT'], servo(copper), { long: 0.06 }], [1, 'lever', 'LEGS', 'foils', ['FLY', 'WALK'], servo(brass), { long: 0.06 }]]]]]], { dots: 18 });
  shelf(k, s, 0.41, 0.19, -0.325, [[0.17, 0.32, [[2, [[1, 'socket', 'ORDERS', 3]]], [2, [[1, 'readout', 'CELL', 'cool', 8, 'power']]]]]], { dots: 18 });
  // overhead: what it thinks with, a drum in a cage with its own lights, and the plaits that go into it
  k.at(0, 0.36, 0.2, HALF, 0, 0, () => {
    k.lathe([[0, -0.17], [0.07, -0.17], [0.085, -0.155], [0.085, 0.155], [0.07, 0.17], [0, 0.17]], s.shell, { seg: 24, sharp: 0.85 });
    for (const y of [-0.12, -0.06, 0, 0.06, 0.12]) k.at(0, y, 0, () => k.lathe([[0.086, -0.012], [0.094, -0.009], [0.094, 0.009], [0.086, 0.012]], y ? s.gun : s.trim, { seg: 24, sharp: 0.85 }));
    k.at(0, -0.173, 0, HALF, 0, 0, () => k.lamp(0.07, 0.07, 0.006, 0xff3a26, 'panel', { round: true, level: 0.8, body: s.gun }));
  });
  k.both(e => {
    // (these go no further than the crown's rear beam, into a box on it: the beams carry the rest, and the fins stand clear)
    loom(k, s, [[e * 0.07, 0.36, 0.06], [e * 0.13, 0.372, -0.02], [e * 0.18, 0.376, -0.08], [e * 0.19, 0.376, -0.13]], [[0.007, s.rubber], [0.005, copper], [0.007, blue], [0.005, s.rubber]], [0.5]);
    k.at(e * 0.19, 0.38, -0.131, () => {
      k.box(0.075, 0.044, 0.03, s.gun, 0.005);
      for (const x of [-0.027, 0.027]) k.at(x, -0.022, 0, HALF, 0, 0, () => k.bolt(0.0045, s.steel));
    });
    loom(k, s, [[e * 0.08, 0.36, 0.28], [e * 0.24, 0.36, 0.33], [e * 0.4, 0.3, 0.35], [e * 0.5, 0.25, 0.35]], [[0.006, blue], [0.006, copper], [0.006, s.rubber]], [0.5]);
  });
  // fins on what runs hot: the wall under the racks, and the crown between the slits
  k.both(e => {
    k.at(e * 0.602, -0.255, 0.204, () => k.box(0.018, 0.112, 0.456, s.frame, 0.004));
    for (const y of [-0.0475, 0.0475]) k.at(e * 0.584, -0.255 + y, 0.204, () => k.box(0.03, 0.008, 0.44, copper, 0.002));
    for (let i = 0; i < 13; i++) k.at(e * 0.585, -0.255, 0.0 + i * 0.034, () => k.box(0.03, 0.09, 0.007, s.gun, 0.0015));
    for (let i = 0; i < 9; i++) k.at(e * (0.05 + i * 0.042), 0.405, -0.38, 0, 0, 0, () => k.box(0.007, 0.03, 0.32, i % 4 === 1 ? copper : s.frame, 0.0015));
    k.at(e * 0.47, 0.1, Z + 0.085, 0, -e * 0.43, 0, () => {
      k.box(0.05, 0.13, 0.02, s.dark, 0.004);
      for (let i = 0; i < 4; i++) k.at(0, -0.045 + i * 0.03, 0.012, () => k.lamp(0.026, 0.008, 0.004, i ? 0x6fd0ff : 0xff3a26, 'droid', { level: 1 }));
    });
  });
  // the wall behind: the hatch a fitter comes in by, and the feed from the tank
  k.at(0, -0.1, 0.476, 0, Math.PI, 0, () => {
    k.prism([[-0.16, -0.24], [0.16, -0.24], [0.21, -0.18], [0.21, 0.17], [0.16, 0.23], [-0.16, 0.23], [-0.21, 0.17], [-0.21, -0.18]], 0.022, s.shell, 0.005);
    k.at(0, 0.05, 0.006, HALF, 0, 0, () => k.torus(0.07, 0.008, s.trim, { seg: 26, tube: 8 }));
    for (let i = 0; i < 3; i++) k.at(0, 0.05, 0.008, 0, 0, (i * Math.PI) / 3, () => k.box(0.13, 0.01, 0.008, s.steel, 0.002));
    k.at(0, -0.12, 0.004, () => board(k, s, 0.22, 0.09, [[1, [[2, 'text', 'HAOR CHALL', 0.9], [1, 'studs', [['HATCH', 'good', 'panel']]]]]], { dots: 18, body: 0.008 }));
  });
  // ---- outside: the disc it stands on, a mark on each side, and the wings, two blades to each
  k.outer(() => {
    const g = [[-0.6, -0.17, 0.49], [-0.62, -0.17, -0.22], [-0.55, -0.2, -0.84], [-0.36, -0.22, -0.98], [0.36, -0.22, -0.98], [0.55, -0.2, -0.84], [0.62, -0.17, -0.22], [0.6, -0.17, 0.49]],
      o = [[-1.7, -0.86, 0.9], [-1.65, -0.86, -0.5], [-1.2, -0.88, -1.5], [-0.5, -0.9, -1.95], [0.5, -0.9, -1.95], [1.2, -0.88, -1.5], [1.65, -0.86, -0.5], [1.7, -0.86, 0.9]];
    skin(k, g, o, s.hull, [0, -2, 0], { cell: 0.2 });
    skin(k, o, o.map(([x, , z]) => [x * 0.8, -1.25, z * 0.85]), s.tub, [0, -1, 0], { cell: 0.3 });
    k.both(e => {
      k.at(e * 0.95, -0.52, -0.95, 0.62, e * -0.6, 0, () => k.cyl(0.17, 0.17, 0.02, s.web, 26));
      for (const y of [0, 1]) {
        limb(k, [[1.6, -0.9, 0.3], [2.0, -0.7 - y * 0.55, -0.2], [2.12, -0.55 - y * 0.95, -1.6], [2.05, -0.7 - y * 0.7, -3.4]].map(p => [e * p[0], p[1], p[2]]), [0.16, 0.2, 0.17, 0.03], y ? s.tub : s.hull, { flat: 0.4, to: [e * 9, 0, -1], seg: 8 });
        pod(k, e * 2.0, -0.78 - y * 0.75, -3.0, [[0.02, 0], [0.045, 0.02], [0.045, 1.2], [0.07, 1.3], [0.07, 2]], s.gun, 10);
      }
      skin(k, [[1.0, -0.88, 1.2], [1.0, -0.88, -1.2]].map(([x, y, z]) => [e * x, y, z]), [[2.1, -0.95, 0.8], [2.1, -0.95, -0.4]].map(([x, y, z]) => [e * x, y, z]), s.hull, [0, -6, 0], { cell: 0.3 });
    });
  });
}

// ---------------------------------------------------------------- the royal fighter

// N-1: made by a guild of instrument makers for a crown that hoped never to use it. Curves, polished metal and pale hide;
// one of forty, and each part signed. What another yard would put in a box, they put in a case.
export function royal(k) {
  const s = materials({ shell: 0x7d6a45, frame: 0xb0b4b8, tub: 0x4a2622, trim: 0xb08a34, hull: 0xc29a22, mark: 0xb08a34, floor: 0x5a4a3c, leather: 0xb9a583, roll: 0x3a1c1a, web: 0x5c2a26, face: '#2a1f1b', ink: '#ecd9a4', gloss: 0.36, lit: { on: 0xffc860, good: 0x8fe0a0, cool: 0x7fd8e8 } }),
    chrome = bare(0xc4c9ce, 0.17),
    gold = bare(0xc39a48, 0.24),
    wood = paint(0x4b2415, 0.22),
    hide = s.leather,
    white = paint(0xd6d6d2, 0.4),
    blue = paint(0x28488e, 0.4),
    A = [[0.42, -0.14, -0.95], [0.465, 0.08, -0.88], [0.395, 0.29, -0.78], [0.225, 0.435, -0.7], [0, 0.48, -0.67]],
    F = [A[0], [0.365, -0.146, -1.07], [0.26, -0.156, -1.18], [0.135, -0.163, -1.25], [0, -0.166, -1.27]],
    B = [[0.565, -0.08, -0.05], [0.56, 0.16, -0.05], [0.46, 0.385, -0.03], [0.26, 0.535, 0], [0, 0.585, 0.01]],
    C = [[0.55, -0.05, 0.49], [0.51, 0.15, 0.49], [0.4, 0.32, 0.49], [0.22, 0.43, 0.49], [0, 0.46, 0.49]],
    sill = [A[0], B[0], C[0]],
    m = (e, p) => [e * p[0], p[1], p[2]],
    whole = l => [...l, ...l.slice(0, -1).reverse().map(p => m(-1, p))];
  // one bubble of glass in two arches, thin as a lute's ribs, and a third to shut it on
  k.both(e => {
    for (let i = 0; i < 4; i++) {
      pane(k, ...[A[i], A[i + 1], F[i + 1], F[i]].map(p => m(e, p)));
      pane(k, ...[A[i], B[i], B[i + 1], A[i + 1]].map(p => m(e, p)));
      pane(k, ...[B[i], C[i], C[i + 1], B[i + 1]].map(p => m(e, p)));
    }
  });
  pane(k, ...whole(C));
  limb(k, whole(A), [0.021, 0.0125, 0.0115, 0.0115, 0.013, 0.0115, 0.0115, 0.0125, 0.021], chrome, { flat: 1.5, seg: 36 });
  limb(k, whole(B), [0.024, 0.014, 0.0125, 0.0125, 0.015, 0.0125, 0.0125, 0.014, 0.024], chrome, { flat: 1.5, seg: 36 });
  limb(k, whole(C), Array(9).fill(0.018), chrome, { flat: 1.3, seg: 36 });
  limb(k, whole(F), Array(9).fill(0.012), chrome, { flat: 1, seg: 10 });
  k.both(e => {
    limb(k, sill.map(p => m(e, p)), [0.02, 0.022, 0.022], chrome, { flat: 1.2, seg: 12, to: [0, -0.1, 0] });
    // a rail of dark wood under it, let into the hide, with a thread of gold along the joint
    limb(k, sill.map(p => m(e, [p[0] - 0.012, p[1] - 0.042, p[2]])), [0.016, 0.02, 0.02], wood, { flat: 1.3, seg: 12, to: [0, -0.1, 0] });
    limb(k, sill.map(p => m(e, [p[0] - 0.013, p[1] - 0.068, p[2]])), [0.0032, 0.0032, 0.0032], gold, { flat: 1, seg: 8 });
    // the clasps the canopy closes in
    for (const z of [0.22]) k.at(e * (along(sill, z)[0] - 0.02), along(sill, z)[1] + 0.004, z, 0, -e * HALF, 0, () => k.lathe([...smooth([[0.024, -0.008, 0], [0.026, 0.004, 0], [0.02, 0.0105, 0], [0.009, 0.0125, 0]], 5).map(p => [p[0], p[1]]), ...smooth([[0.0085, 0.0125, 0], [0.0068, 0.0165, 0], [0, 0.018, 0]], 4).map(p => [Math.max(0, p[0]), p[1]])], gold, { seg: 40, sharp: 0.3 }));
    // (and a gold shoe where each arch stands on the rail)
    for (const P of [A, B, C]) limb(k, [-0.07, -0.02, 0.05, 0.12, 0.17].map(t => m(e, P[0].map((v, i) => v + (P[1][i] - v) * t))), [0.013, 0.026, 0.0305, 0.0265, 0.023], gold, { flat: 1.5, seg: 28, steps: 5, close: 'roll' });
    // (closed at its top by a ring that stands off the arch all round)
    for (const P of [A, B, C]) limb(k, [0.15, 0.157, 0.166, 0.173, 0.1745].map(t => m(e, P[0].map((v, i) => v + (P[1][i] - v) * t))), [0.0215, 0.0272, 0.0272, 0.0225, 0.0125], gold, { flat: 1.5, seg: 36, steps: 4, close: false });
  });
  onePilot(k, s, {
    sill,
    // a cloud's outline: one swell over each instrument
    lip: { line: [[0, -0.0715], [0.05, -0.0735], [0.085, -0.0785], [0.12, -0.0745], [0.17, -0.0725], [0.22, -0.0765], [0.264, -0.089]], thick: 0.036, tall: 0.013, m: s.roll, roll: hide, r: 0.0055 },
    plate: { line: [[-0.21, -0.2365], [0.21, -0.2365], [0.262, -0.231], [0.291, -0.205], [0.3, -0.16], [0.291, -0.115], [0.262, -0.0905], [0.21, -0.0865], [-0.21, -0.0865], [-0.262, -0.0905], [-0.291, -0.115], [-0.3, -0.16], [-0.291, -0.205], [-0.262, -0.231]], m: wood, deep: 0.04 },
    warn: { y: -0.0835, z: -0.4885, w: 0.045, step: 0.05, m: gold, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    face: { row: [[3, 'studs', [['MAIN', 'good', 'power'], ['LAMPS', 'on', 'panel'], ['PUMP', 'good', 'panel']]], [2, 'guards', '', ['ARM']], [3, 'studs', [['ALT', 'cool', 'alt'], ['AIM', 'on', 'panel'], ['BEACON', 'cool', 'comms']]]] },
    bezel: { m: gold, bolts: false },
    left: null,
    right: null,
    look: { round: true, x: 0.288, m: gold, trim: wood, arm: [[0.288, -0.08, -0.518], [0.284, -0.098, -0.562]], armR: 0.01 },
    floor: { lean: 0.03, top: wood, lip: gold, side: hide },
    rib: null,
    onLeft: [
      [-0.393, 0.15, [[3.4, [[1, 'dials', '', [['', 0.7]]]]], [1, [[1, 'text', 'FUEL', 0.6]]]]],
      [-0.19, 0.25, [[1, [[1.5, 'lever', 'SPEED', 'throttle', ['FAST', 'SLOW'], KNOBS.ball({ ...s, trim: hide }), { long: 0.09 }], [1, 'knob', 'TRIM', 11]]]]],
      [0.08, 0.2, [[2.2, [[1, 'speaker', 'BRAVO']]], [2, [[1, 'signs', [['SQUADRON', 'good', 'comms']], 1]]]]],
      [0.32, 0.2, [[1, [[1, 'breakers', '', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']]]]]]
    ],
    onRight: [
      [-0.393, 0.15, [[3.4, [[1, 'dials', '', [['', 0.45]]]]], [1, [[1, 'text', 'CABIN', 0.6]]]]],
      [-0.19, 0.25, [[2.6, [[1, 'readout', 'ASTROMECH', 'cool', 4, 'droid']]], [2, [[1, 'studs', [['CALL', 'cool', 'droid'], ['CHART', 'on', 'panel']]]]]]],
      [0.08, 0.2, [[2, [[1, 'socket', 'AIR  VOICE', 2]]], [2, [[1, 'card', 'THEED', '#c39a48']]]]],
      [0.32, 0.2, [[1, [[1, 'vent', '']]]], { dots: 12 }]
    ],
    fly: { make: () => {
      // turned wood in a silver collar, a jewel of a trigger
      k.lathe([[0.013, -0.078], [0.022, -0.068], [0.0185, -0.045], [0.0225, -0.02], [0.019, 0.01], [0.024, 0.036], [0.016, 0.046]], wood, { seg: 20, sharp: 0.1 });
      k.at(0, 0.052, 0, () => k.lathe([[0.012, -0.008], [0.022, -0.005], [0.024, 0.004], [0.018, 0.013], [0, 0.017]], chrome, { seg: 20, sharp: 0.3 }));
      k.at(0, 0.071, 0, -HALF, 0, 0, () => k.lamp(0.013, 0.013, 0.004, s.lit.bad, 'panel', { round: true, level: 0.6, body: gold }));
      k.at(0, 0.028, -0.029, 0.35, 0, 0, () => k.box(0.009, 0.034, 0.011, gold, 0.004));
    } },
    sit: { wide: 0.42, ribs: 9, head: 0.02 }
  });
  // a clock case each side, on a turned foot: what is written on is behind its own glass and ring
  k.both(e => k.at(e * 0.354, -0.163, -0.458, -0.12, -e * 0.62, 0, () => {
    const ring = (rx, ry, n = 72) => Array.from({ length: n }, (_, i) => [Math.cos(((i + 0.5) / n) * Math.PI * 2) * rx, 0.005 + Math.sin(((i + 0.5) / n) * Math.PI * 2) * ry]);
    k.at(0, 0, -0.004, () => k.prism(ring(0.0945, 0.1085), 0.036, wood, 0.007));
    k.beam(ring(0.0875, 0.1015).map(([x, y]) => [x, y, 0.001]), 0.007, 0.009, gold, { closed: true, to: [0, 0, 0], r: 0.003 });
    // (small enough that its corners stay well inside the ring from where he sits)
    k.at(0, 0.009, 0, () => board(k, s, 0.106, e < 0 ? 0.106 : 0.094, e < 0 ? [
      [3.4, [[1, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL'], ['thrust', 'good', 'DRV']]]]],
      [2.2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]]
    ] : [
      [2.7, [[1, 'arms', 'ORDNANCE', { cols: 3, round: true }]]],
      [2.9, [[1, 'dials', 'DRIVE', [['', 0.5]]], [1, 'dials', 'CORE', [['', 0.75]]]]],
      [1.4, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
    ], { screws: false, rim: gold, dots: 28 }));
    k.at(0, -0.13, -0.02, () => k.lathe([[0.03, -0.05], [0.017, -0.03], [0.012, 0.0], [0.02, 0.03]], gold, { seg: 18, sharp: 0.2 }));
  }));
  k.both(e => {
    // pale hide over the walls in long flutes, a bright stud in every seam's end
    quilt(k, s, flip(e, [[0.583, -0.305, -0.045], [0.569, -0.305, 0.475], [0.543, -0.12, 0.475], [0.558, -0.15, -0.045]]), 9, 1, { gap: 0, m: hide, stud: null, d: 0.02, fine: 9 });
    quilt(k, s, flip(e, [[0.488, -0.305, -0.62], [0.579, -0.305, -0.055], [0.554, -0.15, -0.055], [0.463, -0.178, -0.62]]), 10, 1, { gap: 0, m: hide, stud: null, d: 0.018, fine: 9 });
    // (the inner side of each ledge, beside his legs: the same hide in panels, a piped seam between them)
    const low = y => e * (0.2745 + 0.0378 * y),
      seam = soft(0x8c7651, 0.55);
    for (let i = 0; i < 11; i++) limb(k, [-0.336, -0.5, -0.66, -0.825].map(y => [low(y), y, -0.49 + i * 0.09]), Array(4).fill(0.0032), seam, { flat: 1, seg: 8, steps: 2 });
    armRest(k, s, e * 0.539, -0.176, 0.18, 0.4, { m: s.web });
    // the lamp a chart is read by, on its stalk
    if (e > 0) {
      // (it stands in a gold foot that is let into the rail)
      const [fx, fy] = along(sill, 0.05);
      k.at(fx - 0.012, fy + 0.016, 0.05, 0, 0, 0.35, () => k.lathe([[0.0165, -0.014], [0.0165, 0.0035], [0.0145, 0.006], [0.0085, 0.0085], [0.0072, 0.016], [0, 0.017]], gold, { seg: 36, sharp: 0.3 }));
      limb(k, [[fx - 0.017, fy + 0.028, 0.05], [0.55, 0.0, 0.03], [0.51, 0.055, 0.0], [0.46, 0.05, -0.03]], [0.0048, 0.0045, 0.0045, 0.0045], gold, { flat: 1, seg: 14, steps: 10 });
      k.at(0.456, 0.046, -0.033, 0.9, 0.7, 0, () => {
        k.lathe([[0, 0.011], [0.01, 0.01], [0.0185, -0.009], [0.0198, -0.0125], [0.021, -0.012], [0.0205, -0.006], [0.0125, 0.014], [0.0065, 0.02], [0, 0.0215]], gold, { seg: 36, sharp: 0.3 });
        k.at(0, 0.0035, 0, HALF, 0, 0, () => k.lamp(0.021, 0.021, 0.004, 0xffd9a0, 'panel', { round: true, level: 0.9 }));
      });
    }
  });
  quilt(k, s, [[0.5, -0.3, 0.482], [-0.5, -0.3, 0.482], [-0.5, -0.03, 0.482], [0.5, -0.03, 0.482]], 17, 1, { m: hide, stud: null, d: 0.02, gap: 0 });
  // behind the head: a shelf of hide, the hand wheel that lets the canopy go, and the droid's back through the glass
  k.at(0, -0.006, 0.455, () => k.pad(1.08, 0.075, 0.075, hide, 0.5));
  k.at(0.34, 0.064, 0.45, 0, 0, 0, () => {
    k.at(0, 0, 0, HALF, 0, 0, () => k.torus(0.034, 0.005, gold, { seg: 32, tube: 8 }));
    for (let i = 0; i < 3; i++) k.at(0, 0, 0, 0, 0, (i * Math.PI) / 3, () => k.box(0.064, 0.0055, 0.004, gold, 0.001));
    k.at(0, 0, 0.012, HALF, 0, 0, () => k.cyl(0.009, 0.011, 0.034, chrome, 16));
    k.at(0, -0.03, 0.026, () => k.box(0.022, 0.075, 0.012, chrome, 0.003));
  });
  bottle(k, s, -0.45, -0.28, 0.42, white, { r: 0.036, h: 0.17 });
  mask(k, s, [0.305, -0.305, 0.13], 0.52, 0.35);
  // ---- outside: the bright fore body, wide as a ray, an engine at each side on its wing, long tails behind
  k.outer(() => {
    pod(k, 0, -0.32, 0.72, [[0.36, 0], [0.38, 0.06], [0.38, 0.5]].map(([r, z]) => [r, z]), s.hull, 24);
    k.at(0, 0.1, 1.05, () => {
      k.lathe([[0.27, -0.3], [0.27, 0.02], [0.262, 0.03], [0.262, 0.05], [0.24, 0.13], [0.18, 0.21], [0.09, 0.26], [0, 0.275]], white, { seg: 26, sharp: 0.6 });
      k.lathe([[0.272, -0.06], [0.275, -0.05], [0.275, 0.01], [0.272, 0.02]], blue, { seg: 26, sharp: 0.8 });
      for (const a of [0.4, 1.3, 2.4]) k.at(Math.cos(a) * 0.235, 0.12, -Math.sin(a) * 0.235, -0.45, HALF - a + Math.PI, 0, () => k.box(0.08, 0.055, 0.02, blue, 0.004));
    });
    const g = [[-0.57, -0.13, 0.6], [-0.575, -0.12, -0.05], [-0.43, -0.18, -0.96], [-0.26, -0.2, -1.2], [0, -0.21, -1.3], [0.26, -0.2, -1.2], [0.43, -0.18, -0.96], [0.575, -0.12, -0.05], [0.57, -0.13, 0.6]],
      o = [[-1.15, -0.58, 0.8], [-1.35, -0.56, 0.0], [-1.45, -0.58, -1.2], [-0.8, -0.55, -2.3], [0, -0.5, -2.9], [0.8, -0.55, -2.3], [1.45, -0.58, -1.2], [1.35, -0.56, 0.0], [1.15, -0.58, 0.8]],
      t = o.map(([x, , z]) => [x * 1.1, -0.72, z * 1.18 - 0.1]);
    for (let i = 0; i < 8; i++) skin(k, g.slice(i, i + 2), o.slice(i, i + 2), i > 1 && i < 6 ? chrome : s.hull, [0, -2, 0], { cell: 0.2 });
    skin(k, o, t, chrome, [0, -2, 0], { cell: 0.2 });
    skin(k, t, t.map(([x, , z]) => [x * 0.5, -1.2, z * 0.6]), chrome, [0, 0, 0], { cell: 0.3 });
    k.both(e => {
      slab(k, [[e * 1.1, -1.1], [e * 2.75, -0.75], [e * 2.75, 0.25], [e * 1.1, 0.6]], -0.62, 0.07, s.hull);
      pod(k, e * 2.9, -0.6, -3.7, [[0, 0], [0.12, 0.12], [0.24, 0.5], [0.3, 1.0], [0.33, 1.6]], chrome, 26);
      pod(k, e * 2.9, -0.6, -2.1, [[0.335, 0], [0.345, 0.03], [0.345, 0.16], [0.335, 0.19]], gold, 26);
      pod(k, e * 2.9, -0.6, -1.91, [[0.335, 0], [0.33, 1.6], [0.22, 2.3], [0.1, 3], [0.03, 4.6], [0, 5.2]], s.hull, 26);
    });
  });
}
