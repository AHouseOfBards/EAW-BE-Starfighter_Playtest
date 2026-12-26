// Craft that share a cockpit's inside but not its canopy (sfcockpitcabins.js: OWN says which). Each has a `frame`, what
// stands between the pilot and the outside, which gives back its sill, and an `outside`, what of the craft can be seen.

import { along, armRest, board, bottle, bubble, cage, caution, flip, HALF, holed, KNOBS, latch, lerp, limb, loom, mask, materials, nose, onePilot, pod, port, quilt, rounded, skin, slab, strip, wall } from './sfcabinparts.js';
import { republic, separatist } from './sfcabinsclone.js';
import { chiss, corporate, gunboat, hutt, stone, veteran } from './sfcabinsrim.js';
import { bare, paint, soft } from './sfcockpitkit.js';

const m = (e, p) => [e * p[0], p[1], p[2]];
// A piece of the wall under the sill on side `e`, from z0 back to z1 and from y0 up to y1, for k.on, a board or a quilt.
const below = (sill, e, z0, z1, y0, y1, d = 0.004) => flip(e, [[z0, y0], [z1, y0], [z1, y1], [z0, y1]].map(([z, y]) => [along(sill, z)[0] - d, y, z]));
// Where cables and pipes along that wall start and end: a box with its lid screwed down.
const junction = (k, s, sill, e, z, y, { w = 0.06, h = 0.085, d = 0.036, m = s.gun } = {}) => {
  const a = along(sill, z - 0.03),
    b = along(sill, z + 0.03);
  k.at(e * ((a[0] + b[0]) / 2 - d / 2 + 0.002), y, z, 0, e * Math.atan2(b[0] - a[0], 0.06), 0, () => {
    k.box(d, h, w, m, 0.005);
    k.both(q => k.both(j => k.at(-e * (d / 2), j * (h / 2 - 0.011), q * (w / 2 - 0.011), 0, -e * HALF, 0, () => k.bolt(0.0036, s.steel))));
  });
};

// ---------------------------------------------------------------- V-19 Torrent and NTB-630

// The Torrent: one long drop of glass on the back of a flat wing, a hoop behind the head and no other frame.
export const torrent = k =>
  republic(k, {
    foils: false,
    alone: true,
    rear: [0.5, 2.3],
    arms: 'ORDNANCE',
    tint: { trim: 0xa87a18, mark: 0xa87a18, web: 0x8d8a80 },
    frame(k, s) {
      const sill = bubble(k, [{ x: 0.42, y: -0.14, z: -0.94, top: 0.34, lean: 0.34, p: 2.2 }, { x: 0.565, y: -0.09, z: -0.1, top: 0.56, lean: 0.06, p: 2.3 }, { x: 0.555, y: -0.05, z: 0.49, top: 0.5, p: 2.3 }], s.frame, { foot: { y: -0.165, z: -1.24 }, arches: [[0, 0.0105], [1, 0.02], [2, 0.03]], skin: s.tub });
      k.both(e => {
        latch(k, s, e * 0.53, -0.045, 0.16);
      });
      return sill;
    },
    outside(k, s) {
      const f = [[-0.6, -0.12, 1.6], [-0.6, -0.15, -0.1], [-0.46, -0.19, -1.0], [-0.3, -0.21, -1.22], [0.3, -0.21, -1.22], [0.46, -0.19, -1.0], [0.6, -0.15, -0.1], [0.6, -0.12, 1.6]],
        o = [[-1.7, -0.5, 2.2], [-1.6, -0.5, 0], [-1.35, -0.52, -1.4], [-0.6, -0.56, -1.9], [0.6, -0.56, -1.9], [1.35, -0.52, -1.4], [1.6, -0.5, 0], [1.7, -0.5, 2.2]];
      skin(k, f, o, s.hull, [0, -3, 0], { cell: 0.22 });
      skin(k, o, o.map(([x, , z]) => [x * 0.96, -0.85, z * 0.94]), s.mark, [0, -0.6, 0], { cell: 0.3 });
      k.both(e => {
        pod(k, e * 1.55, -0.55, -2.0, [[0.12, 0.3], [0.24, 0.02], [0.27, 0], [0.29, 0.05], [0.3, 1.8], [0.22, 3.6]], s.hull, 22);
        // the wings hang from the shoulders, the guns out at their tips
        skin(k, [[1.7, -0.62, -1.5], [1.9, -0.62, 1.6]].map(p => m(e, p)), [[5.2, -2.9, -1.1], [5.2, -2.9, 0.9]].map(p => m(e, p)), s.hull, [0, -9, 0], { cell: 0.3 });
        pod(k, e * 5.3, -2.95, -4.0, [[0.02, 0], [0.045, 0.02], [0.045, 1.9], [0.09, 2], [0.1, 3.4]], s.gun, 12);
      });
    }
  });
// The NTB: a round bubble behind a bomber's long square snout, an engine by each shoulder.
export const ntb = k =>
  republic(k, {
    foils: false,
    rear: [0.46, 2],
    tint: { trim: 0x47613c, mark: 0x47613c, leather: 0x34372c, web: 0x7d7f60 },
    frame(k, s) {
      const sill = bubble(k, [{ x: 0.46, y: -0.14, z: -0.86, top: 0.42, lean: 0.2, p: 2 }, { x: 0.565, y: -0.09, z: -0.24, top: 0.58, lean: 0.08, p: 2 }, { x: 0.555, y: -0.05, z: 0.49, top: 0.46, p: 2 }], s.frame, { foot: { y: -0.165, z: -1.12 }, arches: [[0, 0.015], [1, 0.017], [2, 0.03]], spine: [0, 2, 0.016], skin: s.tub });
      k.both(e => {
        latch(k, s, e * 0.53, -0.045, 0.16);
      });
      return sill;
    },
    outside(k, s) {
      nose(k, [[-4.7, 0.5, -0.95, -1.7, 0.6], [-4.2, 0.8, -0.55, -2.0, 0.6], [-1.2, 0.95, -0.24, -2.1, 0.62]], s.hull, (i, j) => (j === 1 ? s.hull : i ? s.hull : s.mark));
      const f = [[0.48, -0.19, -1.2], [0.6, -0.15, -0.24], [0.6, -0.12, 1.6]];
      k.both(e => {
        skin(k, f.map(p => m(e, p)), [[0.95, -0.7, -1.2], [1.2, -0.7, -0.24], [1.3, -0.7, 1.8]].map(p => m(e, p)), s.hull, [0, -3, 0], { cell: 0.22 });
        k.at(e * 1.95, -0.35, 0, () => {
          pod(k, 0, 0, -1.3, [[0.4, 0.4], [0.62, 0.03], [0.66, 0], [0.7, 0.06], [0.74, 1.6], [0.62, 3.8]], s.hull, 28);
          k.at(0, 0, -0.95, HALF, 0, 0, () => k.cyl(0.6, 0.6, 0.02, s.dark, 24));
          k.at(0, 0, -1.2, () => k.box(1.2, 0.1, 0.08, s.gun, 0.02));
        });
        slab(k, [[e * 2.6, 0.2], [e * 8, 1.2], [e * 8, 2.4], [e * 2.6, 3]], -0.42, 0.14, s.hull);
      });
    }
  });

// The Eta-2: a bubble hardly wider than its pilot, held by two slim bars that run from its brow to its crown, on a hull that
// splits ahead into two prongs, a long cannon along the inside of each. The droid rides in the left wing.
export const actis = k =>
  republic(k, {
    alone: true,
    rear: [0.5, 2.3],
    arms: 'ORDNANCE',
    tint: { shell: 0x85888a, frame: 0x8f9294, trim: 0x6e2a24, mark: 0x6e2a24, hull: 0xa3a19b, leather: 0x3a2d24, web: 0x8d8371 },
    frame(k, s) {
      const sill = bubble(k, [{ x: 0.38, y: -0.145, z: -0.9, top: 0.3, lean: 0.36, p: 2.2 }, { x: 0.55, y: -0.09, z: -0.2, top: 0.52, lean: 0.12, p: 2.3 }, { x: 0.55, y: -0.05, z: 0.49, top: 0.5, p: 2.3 }], s.frame, { foot: { y: -0.165, z: -1.16 }, arches: [[2, 0.036]], skin: s.tub });
      k.both(e => {
        limb(k, [[0.225, -0.158, -1.105], [0.225, 0.225, -0.6], [0.24, 0.475, -0.12], [0.24, 0.47, 0.48]].map(p => m(e, p)), [0.013, 0.0125, 0.014, 0.018], s.frame, { flat: 1.4, seg: 12, to: [0, 0.05, -0.1] });
        latch(k, s, e * 0.53, -0.045, 0.16);
        // (the wall draws in here ahead of the cables along it: they leave through one block)
        junction(k, s, sill, e, -0.46, -0.279, { w: 0.07, h: 0.066, d: 0.05 });
      });
      return sill;
    },
    outside(k, s) {
      const top = [[0.42, -0.2, -1.05], [0.58, -0.15, -0.2], [0.58, -0.11, 1.0]],
        low = [[0.62, -0.62, -1.25], [0.95, -0.62, -0.2], [0.95, -0.62, 1.3]];
      // the brow falls to the round window ahead of the pilot's feet
      skin(k, [[-0.42, -0.2, -1.05], [-0.2, -0.21, -1.2], [0.2, -0.21, -1.2], [0.42, -0.2, -1.05]], [[-0.4, -0.75, -1.3], [-0.2, -0.75, -1.42], [0.2, -0.75, -1.42], [0.4, -0.75, -1.3]], s.hull, [0, 0, 0], { cell: 0.2 });
      k.both(e => {
        skin(k, top.map(p => m(e, p)), low.map(p => m(e, p)), s.hull, [0, -3, 0], { cell: 0.22 });
        // prong and wing in one, seen from above
        slab(k, [[e * 0.62, 1.4], [e * 0.44, -1.0], [e * 0.4, -3.3], [e * 0.7, -3.6], [e * 1.12, -2.1], [e * 1.15, -1.5], [e * 2.15, -0.85], [e * 2.15, 0.6], [e * 1.0, 1.6]], -0.7, 0.16, s.hull);
        slab(k, [[e * 0.5, -1.7], [e * 0.48, -2.9], [e * 0.66, -3.1], [e * 0.8, -2.2]], -0.695, 0.165, s.mark);
        // the long cannon inside each prong
        pod(k, e * 0.3, -0.72, -3.7, [[0.02, 0], [0.05, 0.02], [0.05, 0.9], [0.075, 0.95], [0.075, 1.9], [0.11, 2], [0.11, 2.3], [0, 2.32]], s.gun, 14);
        // the plate at the wing's tip, which opens: a radiator, ribbed on both faces inside its rim
        k.at(e * 2.2, -0.6, -0.1, 0, 0, e * 0.24, () => k.on([[0, -0.75, 0.5], [0, -0.75, -0.35], [0, 0.85, -0.05], [0, 0.85, 0.5]], (kit, W, H) => {
          k.box(W, H, 0.04, s.gun, 0.01);
          for (const q of [-1, 1]) k.at(0, q * (H / 2 - 0.05), 0, () => k.box(W, 0.1, 0.09, s.hull, 0.012));
          for (const q of [-1, 1]) k.at(q * (W / 2 - 0.04), 0, 0, () => k.box(0.08, H - 0.2, 0.09, s.hull, 0.012));
          for (let i = 0; i < 9; i++) k.at(0, -H / 2 + 0.1 + ((i + 0.5) * (H - 0.2)) / 9, 0, () => k.box(W - 0.16, 0.03, 0.07, s.steel, 0.006));
        }));
      });
      // the droid, sunk to its brow in the left wing
      k.at(-0.92, -0.62, -1.15, () => {
        k.lathe([[0.24, -0.05], [0.24, 0.04], [0.222, 0.06], [0.215, 0.12], [0.17, 0.2], [0.09, 0.255], [0, 0.265]], s.steel, { seg: 26, sharp: -1 });
        k.at(0, 0.07, 0, () => k.torus(0.222, 0.008, s.mark, { seg: 26, tube: 6 }));
        k.at(0, 0.13, -0.19, () => k.box(0.09, 0.07, 0.05, s.dark, 0.008));
      });
    }
  });

// ---------------------------------------------------------------- MorningStar

// A cowl like a diver's helmet: one great window wrapped round its front with nothing across it, and a thick hull after that.
export const morningStar = k =>
  veteran(k, {
    // yellow like the hull's hood, and its own dash: one round casting, as on the front of a diver's helmet
    tint: { shell: 0x55604c, frame: 0x6e7566, tub: 0x353b32, trim: 0xa08a30, leather: 0x3a3226, roll: 0x2c2a22, web: 0x7c7648, face: '#262b26', ink: '#dcd6b4' },
    canvas: 0x4c5640,
    dash(s) {
      const yellow = paint(0x8a7c30, 0.55),
        round = [];
      for (let i = 0; i < 28; i++) {
        const a = ((i + 0.5) / 28) * 2 * Math.PI,
          [c, d] = [Math.cos(a), Math.sin(a)];
        round.push([0.318 * Math.sign(c) * Math.abs(c) ** 0.55, Math.min(-0.0865, -0.166 + 0.098 * Math.sign(d) * Math.abs(d) ** 0.62)]);
      }
      return {
        lip: { line: [[0, -0.0725], [0.12, -0.0735], [0.2, -0.076], [0.25, -0.083], [0.28, -0.096]], thick: 0.034, tall: 0.024, m: s.roll, roll: s.leather, r: 0.011 },
        plate: { line: round, m: yellow, deep: 0.06 },
        warn: { split: 0.1, step: 0.053, y: -0.0835, z: -0.4865, w: 0.048, m: s.steel, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
        left: [
          [2.4, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]],
          [3.2, [[1, 'dials', '', [['UPR', 0.62], ['LWR', 0.58]]], [1, 'knob', 'ENGINES', 5]]],
          [1.8, [[1, 'toggles', [['1', 1], ['2', 1], ['3', 1], ['4', 1]]]]]
        ],
        right: [
          [2.4, [[1, 'arms', 'ORDNANCE', { cols: 3, round: true }]]],
          [1.6, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]],
          [2.4, [[1, 'dials', '', [['SPAR', 0.4], ['OIL', 0.7], ['AIR', 0.75]]]]]
        ],
        cheeks: { x: 0.372, w: 0.15, h: 0.165, m: s.shell, cut: [...Array(20)].map((_, i) => {
          const a = ((i + 0.5) / 20) * 2 * Math.PI,
            [c, d] = [Math.cos(a), Math.sin(a)];
          return [0.09 * Math.sign(c) * Math.abs(c) ** 0.5, 0.099 * Math.sign(d) * Math.abs(d) ** 0.5];
        }) },
        look: { x: 0.296, m: yellow, trim: s.steel, arm: [[0.255, -0.035, -0.575], [0.36, -0.07, -0.63], [0.5, -0.1, -0.72]], armR: 0.012, round: true }
      };
    },
    frame(k, s) {
      const yellow = paint(0x8a7c30, 0.55);
      const sill = bubble(k, [{ x: 0.5, y: -0.15, z: -0.9, top: 0.42, lean: 0.42, p: 3.2 }, { x: 0.65, y: -0.08, z: -0.2, top: 0.56, lean: 0.06, p: 3.2 }, { x: 0.64, y: -0.04, z: 0.49, top: 0.54, p: 3.2 }], s.frame, { foot: { y: -0.17, z: -1.16 }, r: 0.02, sill: 0.03, arches: [[1, 0.042, yellow, 1.7]], solid: 1, skin: s.shell });
      // bolts all round the arch: the glass is changed from outside, by two people and a hoist
      for (let i = 1; i < 14; i++) {
        const a = (i / 14) * Math.PI,
          at = [0.59 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.625, -0.06 + 0.555 * Math.sin(a) ** 0.625, -0.158 + 0.06 * Math.sin(a)];
        k.at(...at, HALF, 0, 0, () => k.cyl(0.0075, 0.0075, 0.008, s.steel, 6));
      }
      return sill;
    },
    outside(k, s) {
      const green = paint(0x5f7f3c, 0.55),
        yellow = paint(0xa8983a, 0.5);
      nose(k, [[-2.9, 0.06, -0.95, -1.1, 0.03], [-2.3, 0.4, -0.55, -1.3, 0.28], [-1.12, 0.8, -0.2, -1.6, 0.5]], green, i => (i ? green : s.gun));
      k.both(e => {
        skin(k, [[0.52, -0.2, -1.1], [0.68, -0.13, -0.2], [0.68, -0.1, 1.4]].map(p => m(e, p)), [[1.0, -0.8, -1.1], [1.4, -0.8, -0.2], [1.5, -0.8, 1.6]].map(p => m(e, p)), green, [0, -3, 0], { cell: 0.24 });
        // the engines, two above the shoulders and two below, a spike in the mouth of each
        for (const [x, y] of [[1.9, 0.62], [1.6, -1.35]]) pod(k, e * x, y, 1.3, [[0.02, -0.7], [0.3, 0], [0.46, 0.02], [0.62, 0.06], [0.72, 0.9], [0.72, 3.6]], yellow, 26);
      });
    }
  });

// ---------------------------------------------------------------- T-wing and H-wing

// Flat glass in a white frame, as a yard makes it that has no oven to bend it in: a narrow pane ahead, a long one each side.
const flatPanes = (k, s, roof) => {
  const at = { a: [0.34, -0.165, -1.13], b: [0.68, -0.115, -0.24], c: [0.66, -0.06, 0.49], T: [0.24, roof, -0.42], u: [0.33, roof + 0.05, 0.02], w: [0.55, 0.28, 0.02], v: [0.33, roof + 0.05, 0.49], x: [0.54, 0.28, 0.49] },
    white = paint(0xc6c8c2, 0.3);
  cage(k, s, at, {
    bars: [
      [['a', 'T'], 0.034, 0.05, { m: white, bolts: 0.09 }],
      [['-T', 'T'], 0.036, 0.05, { m: white, bolts: 0.08 }],
      [['T', 'u', 'v'], 0.036, 0.046, { m: white, bolts: 0.1 }],
      [['b', 'w', 'u'], 0.042, 0.05, { m: white, bolts: 0.09 }],
      [['-u', 'u'], 0.044, 0.05, { m: white, bolts: 0.08 }],
      [['a', 'b', 'c'], 0.05, 0.05, { m: white, gasket: false, bolts: 0.12 }],
      [['-a', 'a'], 0.03, 0.03, { m: white, bolts: 0 }]
    ],
    panes: [['-a', 'a', 'T', '-T'], ['a', 'b', 'w', 'T'], ['T', 'w', 'u'], ['-T', 'T', 'u', '-u']],
    skins: [[['b', 'c', 'x', 'w'], s.shell], [['w', 'x', 'v', 'u'], s.shell], [['-u', 'u', 'v', '-v'], s.shell], [['-c', 'c', 'x', '-x'], s.shell], [['-x', 'x', 'v', '-v'], s.shell]]
  });
  k.both(e => {
    // the shell behind the shoulder: a soft step pressed in it, a lamp, and the way out
    const f = (z, t) => lerp([0.668, -0.075, z], [0.545, 0.28, z], t);
    k.beam(rounded([f(0.12, 0.16), f(0.42, 0.16), f(0.42, 0.9), f(0.12, 0.9)], 0.06, 5).map(p => m(e, [p[0] - 0.004, p[1], p[2]])), 0.02, 0.018, white, { closed: true, to: [0, 0.1, 0.25], r: 0.007 });
    k.on(flip(e, [f(0.17, 0.3), f(0.37, 0.3), f(0.37, 0.8), f(0.17, 0.8)]), (kit, W, H) => k.at(0, 0, 0.012, () => board(k, s, W, H, e > 0 ? [[1.2, [[1, 'text', 'HOURS FLOWN', 0.8]]], [2, [[1, 'readout', '', 'good', 3]]]] : [[1.2, [[1, 'text', 'CANOPY', 0.9]]], [2.6, [[1, 'guards', '', ['BLOW']]]]], { dots: 20, body: 0.012, screws: false })));
    latch(k, s, e * 0.61, -0.045, 0.06);
  });
  return [at.a, at.b, at.c];
};
export const tWing = k =>
  corporate(k, {
    tint: { trim: 0x2f63a0, web: 0x2f63a0, leather: 0x26344e, tub: 0x474e55 },
    moulding: 0x8b949c,
    // nothing in it that does not make it fly: the hull's own frames, with the rods of the throttles and the wiring run over them
    desk: {
      // (a pressed plate with its corners cut off, and a round sight: Incom's yard, not the firm's)
      plate: { line: [[-0.2, -0.254], [0.2, -0.254], [0.262, -0.236], [0.3, -0.2], [0.3, -0.12], [0.272, -0.0865], [-0.272, -0.0865], [-0.3, -0.12], [-0.3, -0.2], [-0.262, -0.236]], m: paint(0x5c666f, 0.5), deep: 0.05, r: 0.0035 },
      look: { x: -0.294, round: true, m: paint(0x5c666f, 0.5), trim: paint(0x2f63a0, 0.45), arm: [[-0.255, -0.035, -0.575], [-0.36, -0.07, -0.62], [-0.52, -0.115, -0.72]], armR: 0.011 },
      rib: { zs: [-0.5, -0.33, -0.05, 0.22], w: 0.03, d: 0.02, m: paint(0x8d9298, 0.4) },
      onRight: [
        [-0.38, 0.22, [[2, [[1, 'dials', 'ENGINES', [['L', 0.7], ['R', 0.68]]]]]]],
        [-0.09, 0.28, [[2.6, [[1, 'guards', 'MISSILES', ['ARM', 'DROP']]]], [2, [[1, 'toggles', [['PUMP L', 1], ['PUMP R', 1], ['CROSS', 0]]]]]]],
        [0.25, 0.32, [[2, [[1, 'socket', 'AIR  VOICE', 2]]], [2, [[1, 'breakers', '', ['1', '2', '3', '4', '5']]]], [2, [[1, 'vent', '']]]]]
      ]
    },
    side(k, s, e, sill) {
      const p = (z, y, d) => [e * (along(sill, z)[0] - d), y, z];
      junction(k, s, sill, e, 0.41, -0.2);
      loom(k, s, [p(-0.66, -0.172, 0.036), p(-0.24, -0.176, 0.034), p(0.1, -0.182, 0.032), p(0.4, -0.19, 0.022)], [[0.0075, s.rubber, true], [0.005, s.trim]], [0.36, 0.72]);
      k.tube([p(-0.66, -0.212, 0.034), p(-0.24, -0.214, 0.03), p(0.4, -0.214, 0.022)], 0.0055, s.steel);
      armRest(k, s, e * (along(sill, 0.08)[0] - 0.012), -0.268, 0.08, 0.36, { h: 0.056 });
    },
    frame: (k, s) => flatPanes(k, s, 0.4),
    outside(k, s) {
      nose(k, [[-6.2, 0.2, -1.0, -1.25, 0.1], [-3.4, 0.48, -0.55, -1.35, 0.3], [-1.18, 0.72, -0.2, -1.4, 0.42]], s.mark, (i, j) => (i === 0 && j === 1 ? s.hull : s.mark));
      k.both(e => {
        skin(k, [[0.36, -0.2, -1.16], [0.71, -0.15, -0.24], [0.7, -0.1, 1.4]].map(p => m(e, p)), [[0.74, -0.7, -1.16], [1.1, -0.7, -0.24], [1.15, -0.7, 1.8]].map(p => m(e, p)), s.mark, [0, -3, 0], { cell: 0.22 });
        slab(k, [[e * 1.1, 1.2], [e * 3.6, 2.8], [e * 3.6, 4], [e * 1.1, 4]], -0.6, 0.14, s.mark);
        pod(k, e * 3.8, -0.6, 1.6, [[0.2, 0.2], [0.3, 0], [0.34, 0.05], [0.36, 2.6]], s.hull, 20);
      });
    }
  });
// The H-wing's pilot sits in the left of two hulls: the gunner's stands to the right, and the turret between them behind.
export const hWing = k =>
  corporate(k, {
    tint: { trim: 0xc09a1c, web: 0x8d7a3a, leather: 0x4c3d29, shell: 0x92968f, frame: 0xa7aaa2, tub: 0x4f514b, face: '#25271f', ink: '#e2dcc4' },
    moulding: 0xaeb0a4,
    // a heavy craft on long patrols: padded sides, an air pipe, a drinking bottle, and a line to the gunner in the other hull
    slate: {
      cut: [[-0.084, -0.093], [0.06, -0.093], [0.088, -0.066], [0.088, 0.066], [0.06, 0.093], [-0.084, 0.093]],
      m: paint(0xa7aaa2, 0.36),
      left: [
        [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]],
        [2.8, [[1, 'dials', 'ENGINES', [['LEFT', 0.62], ['RIGHT', 0.6]]]]],
        [2, [[1, 'toggles', [['CROSS', 1], ['DE-ICE', 1], ['LINE', 1]]]]]
      ],
      right: [
        [2.4, [[1, 'arms', 'ORDNANCE', { cols: 6 }]]],
        [2.2, [[1, 'dials', '', [['HYD', 0.6], ['OIL', 0.45], ['CABIN', 0.7]]]]],
        [1.7, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
      ]
    },
    desk: {
      onRight: [
        [-0.38, 0.22, [[1.6, [[1, 'signs', [['GUNNER', 'good', 'comms']], 1]]], [2, [[1, 'toggles', [['CALL', 1], ['HOLD', 0]]]]]]],
        [-0.09, 0.28, [[2.6, [[1, 'guards', 'TORPEDOES', ['ARM', 'DROP']]]], [2.4, [[1, 'readout', 'ROUTE', 'good', 6]]]]],
        [0.25, 0.32, [[2, [[1, 'socket', 'AIR  VOICE', 2]]], [2, [[1, 'toggles', [['AIR', 1], ['WARM', 0]]]]], [2, [[1, 'vent', '']]]]]
      ]
    },
    side(k, s, e, sill) {
      const p = (z, y, d) => [e * (along(sill, z)[0] - d), y, z];
      quilt(k, s, below(sill, e, -0.53, -0.25, -0.318, -0.192), 3, 2);
      quilt(k, s, below(sill, e, -0.22, 0.47, -0.318, -0.192), 6, 2);
      k.tube([p(-0.66, -0.163, 0.022), p(-0.24, -0.166, 0.02), p(0.42, -0.166, 0.02)], 0.0115, s.gun);
      for (const z of [-0.38, -0.02, 0.24]) k.at(...p(z, -0.165, 0.016), () => k.box(0.036, 0.034, 0.016, s.dark, 0.003));
      junction(k, s, sill, e, 0.42, -0.165, { h: 0.05, w: 0.05, d: 0.044 });
      if (e < 0) {
        // (held to the wall by a clip, so that it stays there when he rolls)
        bottle(k, s, -0.612, -0.262, 0.05, paint(0x6d6a58, 0.4), { r: 0.03, h: 0.15 });
        k.at(-0.652, -0.24, 0.05, () => k.box(0.04, 0.03, 0.05, s.dark, 0.004));
      }
    },
    frame: (k, s) => flatPanes(k, s, 0.46),
    outside(k, s) {
      const hull = (x, near) => {
        k.at(x, 0, 0, () => {
          if (near) nose(k, [[-4.6, 0.3, -0.95, -1.3, 0.2], [-4.0, 0.66, -0.6, -1.5, 0.45], [-1.18, 0.86, -0.2, -1.6, 0.42]], s.mark);
          else nose(k, [[-4.6, 0.3, -0.95, -1.3, 0.2], [-4.0, 0.66, -0.6, -1.5, 0.45], [-1.18, 0.86, -0.2, -1.6, 0.7], [-0.5, 0.86, 0.36, -1.6, 0.3], [1.8, 0.86, 0.36, -1.6, 0.4]], s.mark, (i, j) => (i === 2 && j === 1 ? s.dark : s.mark));
        });
      };
      hull(0, true);
      hull(3.5, false);
      k.both(e => skin(k, [[0.36, -0.2, -1.16], [0.71, -0.15, -0.24], [0.7, -0.1, 1.4]].map(p => m(e, p)), [[0.88, -0.7, -1.16], [1.1, -0.7, -0.24], [1.15, -0.7, 1.8]].map(p => m(e, p)), s.mark, [0, -3, 0], { cell: 0.22 }));
      slab(k, [[1.0, -0.2], [2.7, -0.2], [2.7, 4], [1.0, 4]], -0.72, 0.4, s.hull);
      slab(k, [[-1.0, 0.4], [-1.9, 1.2], [-1.9, 4], [-1.0, 4]], -0.72, 0.4, s.hull);
    }
  });

// The K-Wing: a flying bomb rack. Its crew sit apart, each under a hump of plate with one long raked window that a slanting
// bar parts in two; between the humps runs the hull's own back, with the gunner's turret aft of it.
export const kWing = k =>
  corporate(k, {
    tint: { trim: 0xb08a1c, web: 0x8d8456, leather: 0x35302a, shell: 0x8b8d86, frame: 0x9b9d96, hull: 0xb9b5aa, mark: 0xb9b5aa, tub: 0x4c5052, face: '#22231d', ink: '#e4ddc0' },
    moulding: 0x85877c,
    // a bomber's desk: the racks have a board to themselves on the slab beside the window, its release cables run aft from there
    slate: {
      cut: [[-0.084, -0.093], [0.084, -0.093], [0.088, -0.089], [0.088, 0.089], [0.084, 0.093], [-0.084, 0.093]],
      m: paint(0x6d6f66, 0.5),
      left: [
        [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]],
        [2.6, [[1, 'dials', 'ENGINES', [['1', 0.62], ['2', 0.6], ['3', 0.66]]]]],
        [2, [[1, 'toggles', [['FEED', 1], ['CROSS', 0], ['VENT', 0], ['TEST', 0]]]]]
      ],
      right: [
        [3, [[1, 'arms', 'RACKS', { cols: 6 }]]],
        [2.2, [[1, 'guards', '', ['ARM', 'SALVO']]]],
        [1.7, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
      ]
    },
    desk: { rib: { zs: [-0.5, -0.28, 0.02, 0.26], w: 0.034, d: 0.022 } },
    side(k, s, e, sill) {
      const p = (z, y, d) => [e * (along(sill, z)[0] - d), y, z],
        red = paint(0x7c2a20, 0.5);
      junction(k, s, sill, e, -0.39, -0.2, { h: 0.12, w: 0.09, d: 0.046 });
      loom(k, s, [p(-0.38, -0.2, 0.034), p(-0.2, -0.2, 0.036), p(0.2, -0.2, 0.036), p(0.52, -0.2, 0.034)], [[0.006, red], [0.006, red], [0.006, red], [0.0085, s.rubber, true]], [0.42, 0.75]);
      armRest(k, s, e * (along(sill, 0.14)[0] - 0.012), -0.283, 0.14, 0.34, { h: 0.05 });
    },
    frame(k, s) {
      const at = { a: [0.42, -0.155, -1.2], b: [0.66, -0.11, -0.2], c: [0.66, -0.07, 0.49], T: [0.37, 0.36, -0.03], R: [0.37, 0.37, 0.49], p: [0.13, 0.36, -0.03] };
      cage(k, s, at, {
        bars: [
          [['a', 'T'], 0.046, 0.056, { bolts: 0.1 }],
          [['-a', '-p'], 0.032, 0.046, { bolts: 0.1 }],
          [['b', 'T'], 0.05, 0.05, { bolts: 0.1 }],
          [['T', 'R'], 0.044, 0.05, { gasket: false, bolts: 0.1 }],
          [['c', 'R'], 0.05, 0.05, { gasket: false, bolts: 0.1 }],
          [['-T', '-p', 'T'], 0.05, 0.056, { bolts: 0.09 }],
          [['a', 'b', 'c'], 0.05, 0.05, { gasket: false, bolts: 0.12 }],
          [['-a', 'a'], 0.034, 0.036, { bolts: 0 }]
        ],
        panes: [['-a', 'a', 'T', '-p'], ['-a', '-p', '-T']],
        skins: [[['a', 'b', 'T'], s.shell], [['b', 'c', 'R', 'T'], s.shell], [['-T', 'T', 'R', '-R'], s.shell], [['-c', 'c', 'R', '-R'], s.shell]]
      });
      // the hump is thin plate: a frame pressed in each side of it, and the roof's padding where a head may strike it
      k.both(e => {
        const f = (z, t) => lerp([0.628 + z * 0.044, -0.09, z], [0.37, 0.37, z], t);
        k.beam(rounded([f(0.08, 0.2), f(0.41, 0.2), f(0.41, 0.84), f(0.08, 0.84)], 0.045, 5).map(p => m(e, [p[0] - 0.004, p[1], p[2]])), 0.02, 0.016, s.frame, { closed: true, to: [0, 0.1, 0.25], r: 0.006 });
        k.on(flip(e, [f(0.12, 0.3), f(0.37, 0.3), f(0.37, 0.74), f(0.12, 0.74)]), (kit, W, H) => k.at(0, 0, 0.012, () => board(k, s, W, H, e > 0 ? [[1.2, [[1, 'text', 'CREW', 0.9]]], [2, [[2, 'studs', [['NAV', 'good', 'comms'], ['GUN', 'good', 'power']]]]]] : [[1.2, [[1, 'text', 'HATCH', 0.9]]], [2.6, [[1, 'guards', '', ['BLOW']]]]], { body: 0.016, pad: 0.35 })));
      });
      for (const x of [-0.17, 0.17]) k.at(x, 0.352, 0.235, 0.02, 0, 0, () => k.pad(0.27, 0.024, 0.36, s.leather, 0.3));
      // the slab beside the window: the ribs that carry it, padding low down where a shoulder rubs, and the board for the racks
      k.both(e => {
        const q = (t, h) => lerp(lerp(at.a, at.b, t), lerp(at.a, at.T, t), h).map((v, i) => (i ? v : v - 0.004));
        // (square to the slab: it leans in, and a rib that did not would sink into it along one edge)
        const [u, v] = [at.b, at.T].map(p => p.map((x, i) => x - at.a[i])),
          n = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]],
          f = -Math.sign(n[0]) / Math.hypot(...n);
        const kept = k.ends.length;
        for (const [t, turn] of [[0.3, 0.14], [0.52, 0.14], [0.86, 0]]) {
          // (sunk in the slab but for a few millimetres, so that no end stands out over the sill rail or the post)
          // (from the upper edge of the sill rail to the edge of the post, by length: a share of the height would leave the short ones short)
          const long = Math.hypot(...q(t, 1).map((x, i) => x - q(t, 0)[i])),
            [a, b] = [q(t, 0.0435 / long), q(t, 1 - 0.023 / long)].map(p => p.map((x, i) => x - n[i] * f * 0.0105));
          // (the two ahead are turned a little to him, and sharp: seen from along the slab, a rounded far edge is a hair of light)
          k.beam([a, b].map(p => m(e, p)), 0.036, 0.024, s.frame, { to: m(e, lerp(a, b, 0.5).map((x, i) => x + n[i] * f + (i === 2 ? turn : 0))), r: 0, caps: false });
        }
        k.ends.length = kept; // (they end under the beams)
        k.on(flip(e, [q(0.6, 0.22), q(0.885, 0.14), q(0.885, 0.55), q(0.6, 0.76)]), (kit, W, H) => k.at(0, 0, 0.032, () => board(k, s, W, H, e < 0 ? [
          [1, [[1, 'text', 'BOMB BAY', 1]]],
          [3, [[1, 'dials', '', [['DOORS', 0.1], ['HYD', 0.7], ['TEMP', 0.4]]]]],
          [2, [[1, 'signs', [['SHUT', 'good', 'power'], ['WARM', 'on', 'panel']]]]]
        ] : [
          [1, [[1, 'text', 'RELEASE', 1]]],
          [2.6, [[1, 'toggles', [['INNER', 1], ['MIDDLE', 1], ['OUTER', 1]]]]],
          [2, [[1, 'signs', [['TRAIN', 'good', 'panel'], ['ALL', 'on', 'alt']]]]]
        ], { dots: 20, body: 0.024 })));
      });
      return [at.a, at.b, at.c];
    },
    outside(k, s) {
      const dark = paint(0x14161a, 0.12);
      // the back between the humps, falling away to the nose; the left flank drops at once
      skin(k, [[0.42, -0.2, -1.28], [0.66, -0.16, -0.2], [0.68, -0.12, 2.2]], [[1.2, -0.26, -1.28], [1.2, -0.2, -0.2], [1.2, -0.14, 2.2]], s.hull, [0, 9, 0], { cell: 0.25 });
      skin(k, [[-0.62, -0.26, -1.28], [2.4, -0.26, -1.28]], [[-0.5, -0.78, -3.4], [2.3, -0.78, -3.4]], s.hull, [0, 9, 0], { cell: 0.3 });
      skin(k, [[-0.5, -0.78, -3.4], [2.3, -0.78, -3.4]], [[-0.1, -1.25, -4.6], [1.9, -1.25, -4.6]], s.hull, [0, 9, 0], { cell: 0.3 });
      skin(k, [[-0.46, -0.2, -1.28], [-0.66, -0.16, -0.2], [-0.68, -0.12, 2.2]], [[-1.5, -0.72, -1.6], [-1.7, -0.7, -0.2], [-1.8, -0.62, 2.4]], s.hull, [0, 9, 0], { cell: 0.3 });
      // the other hump, and its window
      k.at(1.86, 0, 0, () => {
        nose(k, [[-1.3, 0.44, -0.22, -0.4, 0.9], [-0.05, 0.62, 0.36, -0.4, 0.62], [2.0, 0.62, 0.34, -0.4, 0.62]], s.hull);
        k.at(0, 0, 0, () => wall(k, [[-0.36, -0.17, -1.22], [0.36, -0.17, -1.22], [0.33, 0.37, -0.1], [-0.33, 0.37, -0.1]], dark, [0, 9, -9]));
        k.beam([[-0.37, -0.165, -1.22], [0.1, 0.385, -0.09]], 0.03, 0.03, s.frame, { to: [0, 9, -9], r: 0.004 });
      });
      // the turret behind them, and the wing with its engines and racks
      k.at(0.95, 0.1, 2.3, () => {
        k.lathe([[0.72, -0.3], [0.7, 0.1], [0.46, 0.55], [0.3, 0.6], [0, 0.6]], s.hull, { seg: 8, sharp: 0.99 });
        for (const x of [-0.12, 0.12]) k.at(x, 0.62, 0.35, 0.5, 0, 0, () => k.cyl(0.05, 0.05, 1.1, s.gun, 10));
      });
      for (const [x, y] of [[-2.0, 0.05], [3.9, 0.05]]) pod(k, x, y, 2.6, [[0.3, 0], [0.42, 0.05], [0.42, 1.2], [0.3, 1.4]], s.gun, 14);
      slab(k, [[2.4, 2.9], [7.4, 3.6], [7.4, 4.6], [2.4, 5.0]], 0.15, 0.24, s.hull);
      slab(k, [[-0.6, 2.9], [-5.5, 3.6], [-5.5, 4.6], [-0.6, 5.0]], 0.15, 0.24, s.hull);
      for (const x of [-4.6, -3.6, 5.5, 6.5]) pod(k, x, -0.18, 2.3, [[0.01, 0], [0.14, 0.4], [0.14, 2.2], [0.05, 2.5]], s.gun, 12);
    }
  });

// The Pursuer, a police ship of Mandal's yards: a tall slab of a hull, and low on its right bow a six-sided pod no wider than
// the pilot's two arms, open at the mouth. The hull's side stands over the pilot's left shoulder, the guns under its bow.
export const pursuer = k =>
  corporate(k, {
    tint: { trim: 0x4d6a4c, web: 0x6d6a4a, leather: 0x2c2a24, shell: 0x5f6d5c, frame: 0x7d8a76, hull: 0x6d715d, mark: 0x6d715d, tub: 0x3f4740, face: '#1c231d', ink: '#d6dcb8' },
    moulding: 0x66735f,
    // built to be shot at from close by: plates of armour bolted over the sides, each hung from the frame above it
    slate: {
      cut: [[-0.084, -0.093], [0.05, -0.093], [0.088, -0.05], [0.088, 0.093], [-0.05, 0.093], [-0.084, 0.06]],
      m: paint(0x59665a, 0.42),
      left: [
        [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]],
        [2.4, [[1, 'readout', 'WARRANT', 'on', 7]]],
        [2.6, [[1, 'keys', 'JAMMER', ['wwrw.w', 'w.wbww'], 0.8]]]
      ],
      right: [
        [2.6, [[1, 'arms', 'ORDNANCE', { cols: 3 }]]],
        [2.4, [[1, 'guards', '', ['ION', 'TUBES']]]],
        [1.7, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
      ]
    },
    side(k, s, e, sill) {
      const plate = (z0, z1) => k.on(below(sill, e, z0, z1, -0.316, -0.182, 0), (kit, W, H) => {
        k.at(0, 0, 0.01, () => k.box(W, H, 0.024, s.shell, 0.006));
        k.both(i => k.both(j => k.at(i * (W / 2 - 0.018), j * (H / 2 - 0.018), 0.023, () => k.bolt(0.006, s.steel))));
      });
      for (const [a, b] of [[-0.53, -0.275], [-0.225, 0.02], [0.03, 0.245], [0.255, 0.47]]) plate(a, b);
      const p = (z, y, d) => [e * (along(sill, z)[0] - d), y, z];
      // a rail to hold on by over them, its feet on the plates
      k.tube([p(-0.18, -0.21, 0.02), p(-0.16, -0.21, 0.06), p(-0.02, -0.21, 0.064), p(0.12, -0.21, 0.06), p(0.14, -0.21, 0.02)], 0.009, s.rubber);
      for (const z of [-0.18, 0.14]) k.at(...p(z, -0.21, 0.026), () => k.box(0.01, 0.036, 0.036, s.steel, 0.003));
    },
    clear: true, // (the roof is padded: a lining under that would only stick out of it)
    frame(k, s) {
      const at = { a: [0.46, -0.145, -1.15], b: [0.7, -0.115, -0.25], c: [0.7, -0.08, 0.49], T: [0.27, 0.43, -1.08], U: [0.42, 0.52, -0.25], V: [0.42, 0.52, 0.49] };
      cage(k, s, at, {
        bars: [
          [['a', 'b', 'c'], 0.05, 0.05, { gasket: false, bolts: 0.12 }],
          [['-a', 'a'], 0.034, 0.036, { bolts: 0 }],
          [['T', 'U', 'V'], 0.044, 0.05, { bolts: 0.11 }],
          [['a', 'T'], 0.044, 0.054, { bolts: 0.1 }],
          [['b', 'U'], 0.05, 0.054, { bolts: 0.1 }],
          [['c', 'V'], 0.05, 0.05, { gasket: false, bolts: 0.1 }],
          [['-T', 'T'], 0.05, 0.056, { bolts: 0.09 }],
          [['-U', 'U'], 0.05, 0.05, { gasket: false, bolts: 0.1, shoe: false }]
        ],
        panes: [['-a', 'a', 'T', '-T'], ['a', 'b', 'U', 'T']],
        skins: [[['b', 'c', 'V', 'U'], s.shell], [['-T', 'T', 'U', '-U'], s.shell], [['-U', 'U', 'V', '-V'], s.shell], [['-c', 'c', 'V', '-V'], s.shell]]
      });
      k.both(e => {
        const f = (z, t) => lerp([0.7, -0.1, z], [0.42, 0.52, z], t);
        k.on(flip(e, [f(-0.05, 0.3), f(0.4, 0.3), f(0.4, 0.72), f(-0.05, 0.72)]), (kit, W, H) => k.at(0, 0, 0.012, () => board(k, s, W, H, e > 0 ? [[1.2, [[1, 'text', 'BOARDING', 0.9]]], [2.4, [[1, 'toggles', [['CLAMP', 0], ['TUBE', 0], ['HAIL', 1]]]]]] : [[1.2, [[1, 'text', 'HOLD', 0.9]]], [2.4, [[1, 'dials', '', [['AIR', 0.8], ['TEMP', 0.5]]]]]], { body: 0.02, dots: 22 })));
      });
      for (const x of [-0.19, 0.19]) k.at(x, 0.502, 0.12, () => k.pad(0.3, 0.024, 0.5, s.leather, 0.3));
      // overhead: what is seldom touched in flight, on one board, and a rib of the roof each side of it
      const over = (z, d) => 0.43 + (z + 1.08) * 0.1084 - d;
      for (const z of [-0.76, -0.33]) k.beam([-1, 1].map(e => [e * (0.226 + (z + 1.08) * 0.181), over(z, -0.001), z]), 0.04, 0.026, s.frame, { to: [0, -1, z], r: 0.005 });
      k.at(0, over(-0.545, 0.018), -0.545, HALF - 0.108, 0, 0, () => board(k, { ...s, big: 1.4 }, 0.42, 0.24, [
        [3, [[2, 'dials', 'AIR LOCK', [['HERE', 0.8], ['TUBE', 0.1]]], [3, 'signs', [['CLAMPS', 'on', 'alt'], ['SEALED', 'good', 'panel'], ['HOLD', 'cool', 'comms'], ['LIGHTS', 'on', 'panel']]]]],
        [2, [[1, 'signs', [['EXTEND', 'cool', 'comms'], ['HAIL', 'on', 'comms'], ['BEACON', 'on', 'panel'], ['PURGE', 'bad', 'alt']], 4]]]
      ], { body: 0.03, dots: 14 }));
      return [at.a, at.b, at.c];
    },
    outside(k, s) {
      // the hull: its flat side and bottom start over the pod and go back; ahead of the pilot its bow slopes up and away
      wall(k, [[0.02, 0.6, -1.3], [-3.4, 0.6, -1.3], [-3.4, 0.6, 6], [0.02, 0.6, 6]], s.hull, [0, -9, 0], { cell: 0.3 });
      wall(k, [[0.02, 0.6, -1.3], [0.02, 3.9, 1.4], [0.02, 3.9, 6], [0.02, 0.6, 6]], s.hull, [9, 0, 0], { cell: 0.3 });
      wall(k, [[0.02, 0.6, -1.3], [-3.4, 0.6, -1.3], [-3.4, 3.9, 1.4], [0.02, 3.9, 1.4]], s.hull, [0, 0, -9], { cell: 0.3 });
      // the gun mount under it, and its barrels
      k.at(-2.8, 0.06, 0, () => k.box(1.15, 1.08, 3.2, s.hull, 0.03));
      // (black, as on the ship: a pierced muzzle, a thin barrel, collars, and the sleeve it slides back into)
      const black = paint(0x1b1c1e, 0.42),
        bare = paint(0x55584f, 0.5);
      for (const [x, y, l] of [[-2.45, 0.2, 3.4], [-2.7, 0.0, 4.4], [-3.0, 0.1, 4.0], [-3.3, -0.05, 4.8]]) pod(k, x, y, -1.4 - l, [[0.03, 0.02], [0.05, 0], [0.066, 0.03], [0.066, 0.11], [0.05, 0.13], [0.066, 0.15], [0.066, 0.23], [0.05, 0.25], [0.066, 0.27], [0.066, 0.35], [0.042, 0.4], [0.042, l * 0.5], [0.062, l * 0.5 + 0.03], [0.062, l * 0.5 + 0.12], [0.05, l * 0.5 + 0.15], [0.05, l * 0.72], [0.085, l * 0.72 + 0.04], [0.085, l * 0.82], [0.076, l * 0.82 + 0.02], [0.076, l * 0.88], [0.085, l * 0.88 + 0.02], [0.085, l]], black, 14);
      // the mount's side: a door with its hinges, a grille over the feed's motor, and a conduit clipped along its foot
      const at = (x, y, z, f) => k.at(x, y, z, f);
      at(-2.225, 0.12, -0.72, () => {
        k.box(0.02, 0.56, 0.74, s.shell, 0.008);
        for (const z of [-0.2, 0.2]) k.at(0.012, 0.29, z, () => k.box(0.03, 0.05, 0.13, bare, 0.006));
        for (const [y, z] of [[-0.24, -0.33], [-0.24, 0.33], [0.24, -0.33], [0.24, 0.33], [-0.24, 0], [0, -0.33], [0, 0.33]]) k.at(0.012, y, z, 0, HALF, 0, () => k.bolt(0.014, s.steel));
        k.at(0.02, -0.12, 0, () => k.box(0.022, 0.03, 0.16, s.steel, 0.005));
      });
      at(-2.224, 0.2, 0.08, () => {
        k.box(0.018, 0.4, 0.44, black, 0.005);
        for (let i = 0; i < 7; i++) k.at(0.014, -0.15 + i * 0.05, 0, 0, 0, -0.5, () => k.box(0.03, 0.008, 0.4, bare, 0));
      });
      k.tube([[-2.2, -0.36, -1.5], [-2.2, -0.36, 1.5]], 0.028, black, { straight: true });
      for (const z of [-1.2, -0.6, 0, 0.6, 1.2]) at(-2.215, -0.36, z, () => k.box(0.05, 0.09, 0.05, bare, 0.006));
      // the hull's flat underside over the pod: two hatches let into it, a run of pipe between them, and lamps for a boarding
      for (const [x, z, w, d] of [[-0.75, -0.35, 0.8, 0.9], [-1.5, 1.2, 0.9, 1.1]]) {
        k.beam([[x - w / 2, 0.594, z - d / 2], [x + w / 2, 0.594, z - d / 2], [x + w / 2, 0.594, z + d / 2], [x - w / 2, 0.594, z + d / 2]], 0.05, 0.03, bare, { closed: true, to: [x, -9, z], r: 0.006 });
        for (const e of [-1, 1]) k.at(x + e * w * 0.28, 0.588, z - d / 2 + 0.06, () => k.box(0.12, 0.03, 0.05, black, 0.005));
        k.at(x, 0.585, z + d * 0.3, () => k.box(0.2, 0.03, 0.035, s.steel, 0.006));
      }
      for (const [x, r] of [[-1.42, 0.03], [-1.52, 0.02]]) k.tube([[x, 0.572, -1.25], [x, 0.572, 0.45]], r, black, { straight: true });
      k.at(-1.47, 0.578, -1.22, () => k.box(0.24, 0.09, 0.12, bare, 0.01));
      for (const z of [-0.9, -0.4, 0.2]) k.at(-1.46, 0.58, z, () => k.box(0.22, 0.05, 0.05, bare, 0.006));
    }
  });

// The Cutlass: the same yards again, with money this time. A long drop of dark glass, sharp at the front, on a hull like a
// tongue: two prongs run out ahead of the pilot with the guns' cooling slots between them.
export const cutlass = k =>
  corporate(k, {
    tint: { trim: 0xa88238, web: 0x6f5a3c, leather: 0x4d211d, shell: 0x8c8278, frame: 0x7d746b, tub: 0x4a433d, face: '#241c17', ink: '#ecd9b4' },
    moulding: 0x877b70,
    // an old hull made good by hand: the makers' lining is gone, red hide is laced over the frames and the pipes show
    slate: {
      cut: [[-0.084, -0.07], [-0.06, -0.093], [0.084, -0.093], [0.088, -0.089], [0.088, 0.06], [0.056, 0.093], [-0.084, 0.093]],
      m: paint(0x57504a, 0.5),
      left: [
        [3, [[2, 'dials', '', [['CELL', 0.7], ['DRIVE', 0.55]]]]],
        [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]],
        [2, [[1, 'toggles', [['FEED', 1], ['COOL', 1], ['QUIET', 0], ['RUN', 1]]]]]
      ],
      right: [
        [2.6, [[1, 'arms', 'ORDNANCE', { cols: 3 }]]],
        [2.2, [[1, 'keys', '', ['ww.wrw', 'wbww.w'], 0.7]]],
        [1.7, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
      ]
    },
    side(k, s, e, sill) {
      const p = (z, y, d) => [e * (along(sill, z)[0] - d), y, z],
        copper = bare(0x9a6a3c, 0.42);
      quilt(k, s, below(sill, e, -0.53, -0.25, -0.32, -0.245), 3, 1, { d: 0.026 });
      quilt(k, s, below(sill, e, -0.21, 0.27, -0.32, -0.245), 5, 1, { d: 0.026 });
      junction(k, s, sill, e, 0.36, -0.225, { h: 0.13, w: 0.1, d: 0.05, m: s.frame });
      for (const [y, r, c] of [[-0.207, 0.008, copper], [-0.227, 0.005, s.steel]]) k.tube([p(-0.66, y, 0.022), p(-0.22, y - 0.004, 0.022), p(0.2, y - 0.006, 0.022), p(0.38, y - 0.006, 0.026)], r, c);
      for (const z of [-0.4, -0.05, 0.2, 0.304]) k.at(...p(z, -0.216, 0.017), () => k.box(0.036, 0.046, 0.014, s.dark, 0.003));
    },
    clear: true, // (glass all the way over: nothing to line)
    frame(k, s) {
      const grey = paint(0x9a979e, 0.36);
      const sill = bubble(k, [{ x: 0.42, y: -0.145, z: -0.98, top: 0.35, lean: 0.36, p: 2 }, { x: 0.68, y: -0.105, z: -0.22, top: 0.56, lean: 0.12, p: 2.1 }, { x: 0.66, y: -0.06, z: 0.49, top: 0.52, p: 2.2 }], grey, { foot: { y: -0.165, z: -1.32 }, r: 0.02, arches: [[0, 0.011], [1, 0.024], [2, 0.032]], spine: [1, 2, 0.02], skin: s.tub });
      k.both(e => {
        // a lip along the foot of the glass, as deep as a hand, where the pilot's arm lies in a long flight
        limb(k, [[0.655, -0.09, -0.16], [0.655, -0.076, 0.1], [0.638, -0.052, 0.46]].map(p => m(e, p)), [0.02, 0.028, 0.026], s.leather, { flat: 0.7, seg: 12, to: [0, 1, 0] });
        latch(k, s, e * 0.638, -0.168, -0.32);
      });
      return sill;
    },
    outside(k, s) {
      const pale = paint(0x8f8c95, 0.45),
        drab = paint(0x5c5f58, 0.6),
        f = [[0.24, -0.21, -1.34], [0.4, -0.19, -1.02], [0.7, -0.16, -0.22], [0.69, -0.13, 1.4]],
        o = [[0.42, -0.34, -1.9], [0.7, -0.46, -1.2], [1.05, -0.5, -0.2], [1.1, -0.45, 1.6]];
      // the deck between the prongs falls away; the slots are for the heat of the guns under it
      skin(k, [[-0.24, -0.21, -1.34], [0.24, -0.21, -1.34]], [[-0.42, -0.62, -3.0], [0.42, -0.62, -3.0]], pale, [0, -4, 0], { cell: 0.2 });
      for (const x of [-0.18, -0.06, 0.06, 0.18]) k.at(x, -0.35, -1.9, 0.25, 0, 0, () => k.box(0.05, 0.02, 0.26, s.gun, 0.008));
      k.both(e => {
        skin(k, f.map(p => m(e, p)), o.map(p => m(e, p)), pale, [0, -3, 0], { cell: 0.22 });
        k.beam([[0.44, -0.36, -1.8], [0.5, -0.6, -3.2], [0.52, -0.95, -5.4]].map(p => m(e, p)), 0.24, 0.2, pale, { to: [0, 9, 0], r: 0.04 });
        // flanks like a folded wing, drab under the dust
        skin(k, o.map(p => m(e, p)), [[1.5, -1.3, -2.2], [2.3, -1.4, -1.2], [2.0, -1.2, 0.2], [1.5, -1.1, 1.8]].map(p => m(e, p)), drab, [0, -4, 0], { cell: 0.3 });
        pod(k, e * 2.8, -0.55, -2.4, [[0.03, 0], [0.06, 0.02], [0.06, 1.6], [0.11, 1.7], [0.12, 3.2]], s.gun, 14);
      });
    }
  });

// ---------------------------------------------------------------- Janah

// A bomber cut from one stone: the same people's instruments, but under a long roof of flat facets on a wing's back.
export const janah = k =>
  chiss(k, {
    // a bomber: the charge of its cells, and which of them is fed
    left: [
      [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['ION', 'cool', 'ion']], 3]]],
      [2.7, [[1, 'dials', '', [['CELL 1', 0.62], ['CELL 2', 0.62], ['CELL 3', 0.36]]]]],
      [2, [[1, 'toggles', [['FEED 1', 1], ['FEED 2', 1], ['FEED 3', 0]]]]]
    ],
    frame(k, s) {
      const at = { f: [0.22, -0.165, -1.24], a: [0.5, -0.145, -0.95], b: [0.72, -0.1, -0.32], c: [0.66, -0.05, 0.49], T: [0.17, 0.4, -0.66], S: [0.44, 0.24, -0.6], Q: [0.58, 0.27, -0.16], R: [0.27, 0.52, -0.12], U: [0.55, 0.3, 0.49], V: [0.27, 0.53, 0.49] },
        bar = { gasket: false, r: 0.01, bolts: 0 };
      cage(k, s, at, {
        to: [0, 0.1, 0],
        bars: [
          [['f', 'T'], 0.026, 0.05, bar],
          [['a', 'S'], 0.028, 0.05, bar],
          [['-S', '-T', 'T', 'S'], 0.028, 0.05, bar],
          [['T', 'R'], 0.026, 0.05, bar],
          [['S', 'Q'], 0.026, 0.05, bar],
          [['b', 'Q', 'R', '-R', '-Q', '-b'], 0.044, 0.055, bar],
          [['a', 'b', 'c'], 0.05, 0.05, bar],
          [['-a', '-f', 'f', 'a'], 0.03, 0.03, bar]
        ],
        panes: [['-f', 'f', 'T', '-T'], ['f', 'a', 'S', 'T'], ['a', 'b', 'Q', 'S'], ['S', 'Q', 'R', 'T'], ['-T', 'T', 'R', '-R']],
        skins: [[['b', 'c', 'U', 'Q'], s.shell], [['Q', 'U', 'V', 'R'], s.tub], [['-R', 'R', 'V', '-V'], s.tub], [['-c', 'c', 'U', '-U'], s.tub], [['-U', 'U', 'V', '-V'], s.shell], [['-a', '-f', 'f', 'a'], s.dark]]
      });
      k.both(e => {
        const ice = 0x58b4ff,
          p = [[0.692, -0.05, -0.26], [0.642, -0.01, 0.42]].map(q => m(e, q)),
          q = [[0.575, 0.235, -0.1], [0.54, 0.26, 0.44]].map(q => m(e, q));
        for (const l of [p, q]) strip(k, e > 0 ? l : l.reverse(), 0.006, ice, { level: 1, body: s.dark });
        // the wall under the sill is cut like the canopy, in facets, with a cold line where two meet
        for (const [z0, z1] of [[-0.24, -0.02], [0.0, 0.22], [0.24, 0.43]]) k.on(flip(e, [[0.7 - z0 * 0.06, -0.29, z0], [0.7 - z1 * 0.06, -0.29, z1], [0.69 - z1 * 0.06, -0.1, z1], [0.69 - z0 * 0.06, -0.12, z0]]), (kit, W, H) => {
          const mid = [W * 0.12, H * 0.1, 0.034],
            c = [[-W / 2, -H / 2, 0.004], [W / 2, -H / 2, 0.004], [W / 2, H / 2, 0.004], [-W / 2, H / 2, 0.004]];
          stone(k, s, c, mid, [s.tub, s.shell], { lamp: z0 === 0 ? 'power' : null, to: [0, 0, 9] });
        });
        // ahead of them, by his knee: how each bomb's charge stands
        k.on(flip(e, [[0.655, -0.285, -0.56], [0.71, -0.285, -0.29], [0.7, -0.115, -0.29], [0.645, -0.135, -0.56]]), (kit, W, H) => k.at(0, -0.004, 0.012, () => board(k, s, W * 0.8, H * 0.72, [[1.8, [[1, 'bars', [['power', 'cool', 'PWR'], ['thrust', 'good', 'DRV'], ['heatNow', 'bad', 'GUN']]], [1.5, 'readout', '', 'cool', 6]]], [1.15, [[1, 'signs', [['FEED', 'cool', 'panel'], ['BAY', 'good', 'panel'], ['VENT', 'bad', 'warn']], 3]]]], { screws: false, body: 0.02, dots: 28 })));
        // three cells for the bombs' charge, let into the wall behind the shoulder
        for (const z of [0.0, 0.17, 0.34]) k.on(flip(e, [[0.655 - z * 0.05, 0.0, z - 0.06], [0.647 - z * 0.05, 0.0, z + 0.08], [0.558, 0.22, z + 0.08], [0.566, 0.22, z - 0.06]]), (kit, W, H) => {
          k.at(0, 0, 0.006, () => k.prism([[-W * 0.36, -H / 2], [W * 0.36, -H / 2], [W / 2, -H * 0.3], [W / 2, H * 0.3], [W * 0.36, H / 2], [-W * 0.36, H / 2], [-W / 2, H * 0.3], [-W / 2, -H * 0.3]], 0.018, s.shell, 0.006));
          k.at(0, 0, 0.018, () => k.lamp(0.016, H * 0.6, 0.004, ice, z ? 'power' : 'panel', { level: 1.3, body: s.dark }));
        });
      });
      return [at.a, at.b, at.c];
    },
    outside(k, s) {
      // the wing it sits on, flat and wide, its edge a dull violet
      const f = [[-0.74, -0.16, 1.4], [-0.74, -0.15, -0.3], [-0.52, -0.2, -1.0], [-0.24, -0.215, -1.29], [0.24, -0.215, -1.29], [0.52, -0.2, -1.0], [0.74, -0.15, -0.3], [0.74, -0.16, 1.4]],
        o = [[-6, -0.95, 3], [-4.2, -0.9, 0.4], [-2.2, -0.88, -2.4], [-0.3, -0.92, -5.2], [0.3, -0.92, -5.2], [2.2, -0.88, -2.4], [4.2, -0.9, 0.4], [6, -0.95, 3]];
      skin(k, f, o, s.mark, [0, -5, 0], { cell: 0.32 });
      skin(k, o, o.map(([x, y, z]) => [x * 1.05, y - 0.1, z * 1.05]), paint(0x4a3a72, 0.45), [0, -2, 0], { cell: 0.3 });
    }
  });

// ---------------------------------------------------------------- Ginivex

// A solar sailer's fighter: the pilot hangs in a ball at the root of the fan, its front half one curve of glass.
export const ginivex = k =>
  separatist(k, {
    frame(k, s) {
      const bone = paint(0x978a6c, 0.6);
      const sill = bubble(k, [{ x: 0.5, y: -0.15, z: -0.92, top: 0.38, lean: 0.3, p: 2 }, { x: 0.63, y: -0.1, z: -0.36, top: 0.6, lean: 0.12, p: 2 }, { x: 0.6, y: -0.05, z: 0.49, top: 0.5, p: 2 }], s.frame, { n: 6, foot: { y: -0.17, z: -1.18 }, r: 0.016, sill: 0.028, arches: [[0, 0.013, bone, 1.4], [1, 0.036, bone, 1.5]], solid: 1, skin: s.tub });
      // the fan's ribs, where they come through the shell to the shaft that turns them
      // (`t` from the front arch to the back wall, `q` how far out: each rib starts inside the arch)
      const on = (a, t, q) => [lerp([0.63, 0], [0.6, 0], t)[0] * Math.cos(a) * q, lerp([-0.1, 0], [-0.05, 0], t)[0] + (0.7 - 0.15 * t) * Math.sin(a) * q, -0.36 + 0.12 * Math.sin(a) + t * (0.85 - 0.12 * Math.sin(a))];
      k.both(e => {
        for (const [a, w] of [[0.32, 0.024], [0.72, 0.028], [1.14, 0.028]]) limb(k, [[0.01, 1], [0.5, 0.985], [0.97, 0.95]].map(([t, q]) => m(e, on(a, t, q))), [w, w * 1.25, w * 1.6], bone, { flat: 1.1, to: [0, 0, 0], rough: 0.04 });
        for (const a of [0.52, 0.93]) {
          const l = [0.1, 0.45, 0.9].map(t => m(e, on(a, t, a < 0.6 ? 0.994 : 0.986)));
          strip(k, e > 0 ? l : l.reverse(), 0.007, 0x8cf04c, { level: 0.9 });
        }
      });
      k.at(0, 0.53, 0.06, HALF, 0, 0, () => k.lathe([[0.1, -0.03], [0.11, 0], [0.085, 0.022], [0.05, 0.03], [0, 0.034]], bone, { seg: 24, sharp: 0.35 }));
      return sill;
    },
    outside(k, s) {
      const f = [[-0.64, -0.16, 0.6], [-0.66, -0.15, -0.36], [-0.52, -0.2, -0.98], [-0.3, -0.21, -1.18], [0.3, -0.21, -1.18], [0.52, -0.2, -0.98], [0.66, -0.15, -0.36], [0.64, -0.16, 0.6]],
        o = f.map(([x, , z]) => [x * 1.04, -0.98, z * 1.05]);
      skin(k, f, o, s.hull, [0, -0.6, 0], { cell: 0.2 });
      skin(k, o, o.map(([x, , z]) => [x * 0.55, -1.28, z * 0.6]), s.hull, [0, -0.4, 0], { cell: 0.2 });
      k.both(e => limb(k, [[0.62, -0.5, -0.5], [1.0, -0.7, -1.2], [1.12, -0.86, -2.1]].map(p => m(e, p)), [0.15, 0.1, 0.02], s.hull, { seg: 12 }));
      pod(k, 0, -1.22, -2.9, [[0.02, 0], [0.06, 0.02], [0.06, 1.2], [0.13, 1.3], [0.15, 2.4]], s.gun, 14);
    }
  });

// ---------------------------------------------------------------- the missile boat

// The same yard's missile boat: twice the ship for one pilot, a long house of glass on its back and racks as high as a room
// out on both sides.
export const missileBoat = k =>
  gunboat(k, {
    long: true,
    at: { a: [0.56, -0.15, -1.16], T: [0.46, 0.37, -0.72], H: [0.38, 0.58, -0.2], b: [0.7, -0.09, -0.32], B: [0.6, 0.42, -0.31] },
    racks: [3.3, 0.4, 0.2, 1.7, 1.35, 3.4, 5, 4]
  });

// ---------------------------------------------------------------- Kimogila

// The Kimogila: a neck stuck out of a great domed hull, and one tall round-cornered pane let into the end of it. Plate all
// round but there: whoever flies it is told what is behind, and by whom. (The pane is wider here than on the hull, where
// it is hardly as broad as a face.)
export const kimogila = k =>
  hutt(k, {
    frame(k, s) {
      const bronze = bare(0x8a6432, 0.46),
        worn = bare(0xb58a48, 0.24),
        at = { a: [0.6, -0.145, -0.98], T: [0.46, 0.45, -0.6], b: [0.67, -0.09, -0.12], u: [0.37, 0.53, -0.02], c: [0.64, -0.05, 0.49], v: [0.37, 0.53, 0.49] };
      cage(k, s, at, {
        bars: [
          [['a', 'b', 'c'], 0.05, 0.05, { gasket: false, bolts: 0.12, m: bronze }],
          [['a', 'T', 'u', 'v'], 0.045, 0.05, { gasket: false, bolts: 0.1, m: bronze }],
          [['b', 'u'], 0.045, 0.05, { gasket: false, bolts: 0.1, m: bronze }],
          [['-T', 'T'], 0.05, 0.05, { gasket: false, bolts: 0.1, m: bronze }],
          [['-u', 'u'], 0.045, 0.05, { gasket: false, bolts: 0.1, m: bronze }],
          [['-a', 'a'], 0.034, 0.036, { bolts: 0, m: bronze }]
        ],
        skins: [[['a', 'b', 'u', 'T'], s.shell], [['b', 'c', 'v', 'u'], s.shell], [['-T', 'T', 'u', '-u'], s.shell], [['-u', 'u', 'v', '-v'], s.tub], [['-c', 'c', 'v', '-v'], s.tub]]
      });
      // the pane: a casting like a ship's port, as deep as the plate it is let into
      port(k, s, [m(-1, at.a), at.a, at.T, m(-1, at.T)], 0.26, { w: 0.06, h: 0.09, m: bronze, fill: s.shell, bolts: 0.07, n: 12, in: 0.4 });
      k.both(e => {
        const P = (u, v) => lerp(lerp(at.a, at.b, u), lerp(at.T, at.u, u), v);
        // plate beside the pilot, riveted on; the shell clips and what is left in them; his cushions behind
        k.on(flip(e, [P(0.16, 0.2), P(0.84, 0.2), P(0.84, 0.52), P(0.16, 0.52)]), (kit, W, H) => k.at(0, 0, 0.004, () => board(k, { ...s, big: 1.4 }, W, H, e > 0 ? [[0.9, [[1, 'text', 'TORPEDO HOLD', 0.8]]], [1.9, [[1, 'dials', '', [['COLD', 0.3], ['LOAD', 0.8], ['AIR', 0.6]]]]], [2.1, [[1.3, 'toggles', [['HOIST', 0], ['TRAY', 1], ['LAMP', 1]]], [0.7, 'signs', [['STOWED', 'good', 'panel']], 1]]]] : [[0.9, [[1, 'text', 'ESCAPE HATCH', 0.8]]], [2.2, [[1, 'guards', '', ['BLOW', 'FLOOD']], [1, 'dials', '', [['OUT', 0.08]]]]], [1.5, [[1, 'signs', [['SHUT', 'good', 'panel'], ['HELD', 'good', 'power']]], [0.6, 'toggles', [['BLEED', 0]]]]]], { body: 0.018, dots: 14 })));
        quilt(k, s, flip(e, [P(0.12, 0.58), P(0.88, 0.58), P(0.88, 0.92), P(0.16, 0.92)]), 4, 2, { gap: -0.004, m: soft(0x5c2a34, 0.66), stud: worn, d: 0.026, puff: 0.7, fine: 7 });
        quilt(k, s, flip(e, [[0.68, -0.29, -0.1], [0.665, -0.29, 0.47], [0.632, -0.09, 0.47], [0.65, -0.12, -0.1]]), 5, 2, { gap: -0.004, m: soft(0x5c2a34, 0.66), stud: worn, d: 0.03, puff: 0.7, fine: 6 });
        quilt(k, s, flip(e, [[0.598, 0.005, 0.13], [0.592, 0.005, 0.47], [0.4, 0.44, 0.47], [0.405, 0.44, 0.13]]), 3, 4, { gap: -0.004, m: soft(0x5c2a34, 0.66), stud: worn, d: 0.028, puff: 0.7, fine: 6 });
      });
      // ribs under the roof plate, and the lamp he reads by: there is no window up there to help
      for (const z of [-0.45, -0.12]) {
        const y = 0.437 + ((z + 0.6) / 0.58) * 0.08,
          x = 0.46 - ((z + 0.6) / 0.58) * 0.09;
        k.beam([[-0.4, y, z], [0.4, y, z]], 0.03, 0.022, s.frame, { to: [0, 0, 0], r: 0.004 });
        // (each end stands in a shoe on the long beam: let straight into its slanted side, it ran out in a point)
        k.both(e => k.at(e * (x - 0.02), y - 0.001, z, 0.137, 0, 0, () => (k.box(0.074, 0.044, 0.056, bronze, 0.007), k.both(q => k.at(q * 0.012 - e * 0.014, -0.022, 0, HALF, 0, 0, () => k.bolt(0.0045, s.steel))))));
      }
      k.both(e => k.at(e * 0.19, 0.462, -0.36, HALF - 0.137, 0, 0, () => {
        k.prism(rounded([[-0.09, -0.022, 0], [0.09, -0.022, 0], [0.09, 0.022, 0], [-0.09, 0.022, 0]], 0.014, 4).map(p => [p[0], p[1]]), 0.02, bronze, 0.004);
        k.at(0, 0, 0.011, () => k.lamp(0.15, 0.024, 0.003, 0xffd9a0, 'panel', { level: 0.8 }));
      }));
      return [at.a, at.b, at.c];
    },
    clips: 0.03,
    sign: [0, 0.482, -0.26, HALF - 0.137],
    tint: { shell: 0x7a7c52, tub: 0x46452e, face: '#2c2a20', ink: '#efe2b4' },
    pads: soft(0x5c2a34, 0.66),
    desk: () => ({
      left: [
        [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]],
        [2.7, [[1, 'dials', 'REACTORS', [['1', 0.72], ['2', 0.66], ['3', 0.7]]]]],
        [2, [[1, 'guards', '', ['BLEED', 'PRIME']]]]
      ],
      right: [
        [2.8, [[1, 'arms', 'TORPEDOES', { cols: 3, round: true }]]],
        [2.5, [[1, 'dials', '', [['FUEL', 0.55], ['CELL', 0.9]]]]],
        [1.5, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
      ]
    }),
    outside(k, s) {
      // the lip under the pane and the neck's two cheeks; the guns lie along its foot
      nose(k, [[-2.5, 0.3, -0.95, -1.4, 0.28], [-1.9, 0.52, -0.62, -1.5, 0.4], [-1.02, 0.7, -0.2, -1.6, 0.5]], s.hull);
      k.both(e => {
        skin(k, [[0.62, -0.2, -1.02], [0.69, -0.14, -0.12], [0.68, -0.1, 1.4]].map(p => m(e, p)), [[1.0, -0.8, -1.1], [1.2, -0.75, -0.12], [1.5, -0.7, 1.8]].map(p => m(e, p)), s.hull, [0, -3, 0], { cell: 0.22 });
        // a gun in a trough to each side of the neck, and the trough's own wall outside it
        pod(k, e * 1.02, -0.62, -3.1, [[0.02, 0], [0.045, 0.02], [0.05, 1.3], [0.13, 1.5], [0.17, 1.75], [0.17, 3]], s.gun, 14);
        k.beam([[1.38, -0.62, -1.7], [1.5, -0.6, -0.4], [1.6, -0.58, 1.4]].map(p => m(e, p)), 0.14, 0.55, s.hull, { to: [0, 9, 0], r: 0.03 });
      });
    }
  });

// ---------------------------------------------------------------- Scyk

// The Scyk: a round bubble like a helmet's in the middle of a flat dart, bronze round its foot.
export const scyk = k =>
  hutt(k, {
    frame(k, s) {
      const bronze = bare(0x7c7a72, 0.42);
      const sill = bubble(k, [{ x: 0.47, y: -0.145, z: -0.88, top: 0.42, lean: 0.26, p: 2 }, { x: 0.66, y: -0.09, z: -0.18, top: 0.62, lean: 0.06, p: 2 }, { x: 0.64, y: -0.05, z: 0.49, top: 0.5, p: 2 }], bronze, { n: 6, foot: { y: -0.165, z: -1.16 }, r: 0.015, sill: 0.034, arches: [[0, 0.014, bronze, 1.2], [1, 0.03, bronze, 1.3]], solid: 1, skin: s.shell });
      k.both(e => {
        // hoops over the shell behind the glass, a boss where each meets the rail
        for (const z of [0.02, 0.44]) {
          const w = 0.655 - (z + 0.18) * 0.03,
            h = 0.67 - (z + 0.18) * 0.18;
          limb(k, [0, 0.3, 0.62, 0.95, 1.25, 1.52].map(a => [e * w * Math.cos(a) * 0.985, -0.055 + h * Math.sin(a) * 0.975, z]), [0.024, 0.017, 0.015, 0.015, 0.017, 0.02], bronze, { seg: 10, steps: 5, flat: 0.8 });
        }
        quilt(k, s, flip(e, [[0.68, -0.29, -0.1], [0.665, -0.29, 0.47], [0.632, -0.09, 0.47], [0.65, -0.12, -0.1]]), 5, 2, { gap: -0.004, m: soft(0x7a5228, 0.7), stud: bare(0x9a968a, 0.3), d: 0.03, puff: 0.7, fine: 8 });
        if (e < 0) {
          // the fuel comes through the cabin: a pipe along the shell with a wheel for each tank
          const w = q => (0.655 - (q + 0.18) * 0.03) * Math.cos(0.36) * 0.985 - 0.03,
            y = q => -0.055 + (0.67 - (q + 0.18) * 0.18) * Math.sin(0.36) * 0.975;
          k.tube([-0.0, 0.2, 0.42].map(q => [-w(q), y(q), q]), 0.012, s.gun);
          for (const [q, m] of [[0.1, 0xa8361c], [0.2, 0xb8902a], [0.3, 0x4a6e8a]]) k.at(-w(q), y(q), q, 0, HALF, 0.0, () => {
            k.box(0.034, 0.034, 0.034, s.dark, 0.005);
            k.at(0, 0, 0.026, HALF, 0, 0, () => k.cyl(0.0055, 0.0055, 0.03, s.steel, 10));
            k.at(0, 0, 0.04, HALF, 0, 0, () => k.torus(0.03, 0.0055, paint(m, 0.4), { seg: 24, tube: 8 }));
            for (const a of [0, 2.094, 4.189]) k.at(0, 0, 0.04, 0, 0, a, () => k.at(0.015, 0, 0, () => k.box(0.032, 0.008, 0.006, paint(m, 0.4), 0.001)));
          });
          for (const q of [0.0, 0.42]) k.at(-w(q) - 0.012, y(q), q, () => k.box(0.05, 0.034, 0.03, s.dark, 0.004));
        } else {
          // what he mends it with: a box in a bracket, its lid held by two clips
          k.at(0.565, 0.17, 0.22, 0, -HALF, 0, () => k.at(0, 0, 0, -0.38, 0, 0, () => {
            k.box(0.24, 0.13, 0.05, paint(0x8a3a1c, 0.5), 0.008);
            k.at(0, 0.03, 0.026, () => k.box(0.242, 0.003, 0.003, s.dark, 0.001));
            for (const x of [-0.075, 0.075]) k.at(x, 0.03, 0.029, () => k.box(0.018, 0.034, 0.008, s.steel, 0.002));
            k.at(0, -0.02, 0.026, HALF, 0, 0, () => k.at(0, 0, 0, () => k.grab(0.07, 0.016, 0.0045, s.gun, s.dark)));
            k.at(0, -0.069, 0.004, () => k.box(0.26, 0.01, 0.066, s.gun, 0.002));
            for (const x of [-0.126, 0.126]) k.at(x, -0.02, 0.004, () => k.box(0.01, 0.1, 0.066, s.gun, 0.002));
          }));
        }
      });
      return sill;
    },
    // a cheap light fighter: raw steel, tan hide and red lead, and none of the cartel's bronze but its sign
    plain: true,
    sign: [0, 0.4075, -0.602, 0.6],
    tint: { shell: 0x6f6a58, frame: 0x7c7a72, tub: 0x3c3a34, trim: 0x9a3a1c, leather: 0x7a5228, roll: 0x3a2a1a, floor: 0x45423a, face: '#23211d', ink: '#e6dcc4', lit: { on: 0xffa428, good: 0x8fd86a, cool: 0x7fc8d8 } },
    cast: bare(0x7c7a72, 0.42),
    worn: bare(0x9a968a, 0.3),
    pads: soft(0x7a5228, 0.7),
    desk: (s, { bronze, worn }) => ({
      plate: { line: [[-0.29, -0.25], [0.29, -0.25], [0.318, -0.226], [0.318, -0.112], [0.29, -0.0865], [-0.29, -0.0865], [-0.318, -0.112], [-0.318, -0.226]], m: s.shell, deep: 0.05 },
      lip: { line: [[0, -0.0745], [0.24, -0.0765], [0.29, -0.09]], thick: 0.036, tall: 0.014, m: s.roll, roll: s.leather, r: 0.007 },
      cheeks: { x: 0.36, w: 0.142, h: 0.158, m: s.trim, cut: [[-0.088, -0.1], [0.05, -0.1], [0.096, -0.06], [0.096, 0.1], [-0.05, 0.1], [-0.088, 0.066]] },
      look: { x: 0.292, m: s.trim, trim: s.gun },
      left: [
        [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]],
        [2.7, [[2, 'dials', 'TANKS', [['1', 0.72], ['2', 0.5], ['3', 0.3]]]]],
        [2, [[1, 'toggles', [['PUMP', 1], ['SPARE', 0], ['CROSS', 0]]]]]
      ],
      right: [
        [2.6, [[1, 'arms', 'ORDNANCE', { cols: 6 }]]],
        [2.4, [[1, 'dials', '', [['BUS', 0.6], ['CELL', 0.9]]], [1, 'knob', 'GAIN']]],
        [1.7, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
      ]
    }),
    outside(k, s) {
      const f = [[-0.68, -0.13, 1.4], [-0.7, -0.14, -0.18], [-0.5, -0.19, -0.94], [-0.3, -0.21, -1.17], [0.3, -0.21, -1.17], [0.5, -0.19, -0.94], [0.7, -0.14, -0.18], [0.68, -0.13, 1.4]],
        o = [[-4.6, -0.8, 1.6], [-2.4, -0.7, -0.2], [-1.0, -0.62, -1.5], [-0.4, -0.62, -1.9], [0.4, -0.62, -1.9], [1.0, -0.62, -1.5], [2.4, -0.7, -0.2], [4.6, -0.8, 1.6]];
      skin(k, f, o, s.hull, [0, -4, 0], { cell: 0.28 });
      k.both(e => {
        // the two long points of the dart, one each side
        slab(k, [[e * 1.0, -1.4], [e * 1.5, -5.4], [e * 1.7, -5.4], [e * 2.7, -0.2], [e * 2.4, 0.4]], -0.74, 0.14, s.hull);
        slab(k, [[e * 1.5, -2.2], [e * 1.64, -3.6], [e * 1.86, -3.6], [e * 2.06, -2.2]], -0.735, 0.142, s.mark);
      });
    }
  });

// ---------------------------------------------------------------- A-9 Vigilance

// Kuat's answer to Sienar: the Empire's own instruments and drill, but a pilot who sees upward through a high bubble with
// two rails over it. White enamel, black panels, red lamps; everything a plain TIE left out is still left out.
export function vigilance(k) {
  const s = materials({ shell: 0x7f8488, frame: 0xa4a8aa, tub: 0x303439, trim: 0xa8701c, hull: 0xb9b8b2, mark: 0x8f9296, floor: 0x3d4146, leather: 0x1c1e21, roll: 0x15171a, web: 0x5e6266, face: '#1b1e22', ink: '#cfd4da', lit: { on: 0xff5a3a, good: 0x9fd8b0, cool: 0x9fd0ff, bad: 0xff2a1c } }),
    enamel = paint(0xa3a7a9, 0.36),
    raw = bare(0x8d939a, 0.36);
  const sill = bubble(k, [{ x: 0.4, y: -0.145, z: -0.98, top: 0.36, lean: 0.4, p: 2.3 }, { x: 0.56, y: -0.09, z: -0.16, top: 0.6, lean: 0.08, p: 2.3 }, { x: 0.56, y: -0.05, z: 0.49, top: 0.62, p: 2.3 }], enamel, { foot: { y: -0.165, z: -1.24 }, r: 0.013, sill: 0.027, arches: [[1, 0.021]], solid: 1, skin: s.shell });
  k.both(e => {
    // the two rails the hood slides on, from its sill ahead up over the pilot
    limb(k, [[0.25, -0.161, -1.183], [0.25, 0.277, -0.646], [0.25, 0.551, -0.086]].map(p => m(e, p)), [0.013, 0.0125, 0.017], enamel, { flat: 1.3, seg: 12, to: [0, 0.05, -0.1] });
    // the hood over the glass, its two hinges, and the handle a hand finds in the dark
    k.at(e * 0.371, 0.429, -0.103, 0, 0, e * -0.73, () => k.at(0, 0, 0, HALF, 0, 0, () => k.grab(0.15, 0.036, 0.008, s.trim, s.gun)));
    latch(k, s, e * 0.53, -0.045, 0.14);
    // plates screwed over the shell behind the shoulder: the flask for the mask, and the wires to the wing
    k.on(flip(e, [[0.518, 0.04, 0.02], [0.518, 0.05, 0.42], [0.432, 0.36, 0.42], [0.43, 0.36, 0.02]]), (kit, W, H) => {
      k.at(0, 0, 0.006, () => holed(k, s, W, H, 4, s.shell));
      for (const y of [-0.05, 0.05]) k.at(0, y, 0.03, 0, 0, HALF, () => k.cyl(0.013, 0.013, W * 0.86, y > 0 ? s.trim : raw, 14));
      for (const x of [-0.12, 0.12]) k.at(x, 0, 0.029, () => k.box(0.022, 0.16, 0.042, s.gun, 0.004));
    });
  });
  // (the rubber it shuts on: one bead in the corner behind the hoop, all the way round)
  const hood = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 10) * Math.PI,
      [c, d] = [Math.cos(a), Math.max(0, Math.sin(a)) ** (2 / 2.3)];
    return [0.545 * Math.sign(c) * Math.abs(c) ** (2 / 2.3), -0.085 + 0.671 * d, -0.124 + 0.08 * d];
  });
  limb(k, hood, hood.map(() => 0.0125), s.dark, { seg: 10, to: [0, 0.05, -0.1] });
  strip(k, [[-0.13, 0.592, 0.12], [0.13, 0.592, 0.12]], 0.02, 0xffd8c0, { level: 0.7, body: s.gun });
  onePilot(k, s, {
    sill,
    lip: { line: [[0, -0.0765], [0.2, -0.0745], [0.24, -0.0795], [0.262, -0.0895]], thick: 0.03, tall: 0.012, m: s.roll, roll: s.rubber },
    // one narrow slab, pointed at its ends: there is no room for more between his knees and the glass
    plate: { line: [[-0.245, -0.244], [0.245, -0.244], [0.28, -0.224], [0.312, -0.16], [0.28, -0.096], [0.256, -0.0855], [-0.256, -0.0855], [-0.28, -0.096], [-0.312, -0.16], [-0.28, -0.224]], m: enamel, deep: 0.045 },
    warn: { split: 0.05, step: 0.05, y: -0.0825, z: -0.486, w: 0.046, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    face: { rowW: 0.44, row: [[3, 'toggles', [['ENG L', 1], ['ENG R', 1], ['LTS', 0]]], [2, 'guards', '', ['GUNS']], [3, 'studs', [['CANNON', 'on', 'panel'], ['ALT', 'cool', 'alt'], ['LINK', 'good', 'comms']]]] },
    bezel: { m: s.dark },
    left: [
      [3.6, [[1.4, 'bars', [['hullLeft', 'on', 'HULL'], ['thrust', 'good', 'DRV'], ['heatNow', 'bad', 'GUN']]], [1, 'dials', '', [['CORE', 0.62]]]]],
      [2.2, [[1, 'signs', [['POWER', 'good', 'power'], ['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['ION', 'cool', 'ion']]]]]
    ],
    right: [
      [2.4, [[1, 'arms', 'AMMUNITION', { cols: 6 }]]],
      [2.6, [[1, 'dials', '', [['GUN L', 0.5], ['GUN R', 0.52]]]]],
      [1.6, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
    ],
    cheeks: { x: 0.35, w: 0.146, h: 0.165, m: enamel, cut: [[-0.082, -0.05], [-0.05, -0.092], [0.082, -0.092], [0.082, 0.05], [0.05, 0.092], [-0.082, 0.092]] },
    look: { x: 0.292, m: s.gun, trim: s.trim, arm: [[0.255, -0.035, -0.575], [0.335, -0.08, -0.64], [0.41, -0.13, -0.8]], armR: 0.009 },
    floor: { lean: 0.02, top: s.shell, lip: raw },
    rib: { zs: [-0.62, -0.3, 0.02, 0.36], w: 0.024, d: 0.03, m: raw },
    onLeft: [
      [-0.46, 0.18, [[1, [[1, 'dials', 'ENGINES', [['L', 0.66], ['R', 0.64]]]]]]],
      [-0.22, 0.26, [[1, [[1.2, 'lever', 'THRUST', 'throttle', ['FULL', 'CUT'], KNOBS.ball(s), { long: 0.1, wide: 0.05 }], [1, 'signs', [['BOOST', 'on', 'boost'], ['TRIM', 'good', 'panel']], 1]]]]],
      [0.06, 0.24, [[1.4, [[1, 'speaker', 'COMMAND'], [1, 'knob', 'NET']]], [1, [[1, 'toggles', [['TALK', 1], ['IFF', 1], ['REC', 1]]]]]]]
    ],
    onRight: [
      [-0.46, 0.18, [[1, [[1, 'guards', 'CANNON', ['L', 'R']]]]]],
      [-0.22, 0.26, [[2.4, [[1, 'readout', 'ORDERS', 'on', 5]]], [2, [[1, 'keys', '', ['wwrw', 'wwww']]]]]],
      [0.06, 0.24, [[1.4, [[1, 'socket', 'AIR  VOICE', 2]]], [1, [[1, 'breakers', 'BUS', ['1', '2', '3', '4', '5', '6', '7', '8']]]]]]
    ],
    skirts: [['CELL', 'AIR', 'CELL'], ['FUSES', 'AIR', 'KIT']],
    sit: { wide: 0.4, ribs: 4, head: 0.02 }
  });
  k.both(e => {
    armRest(k, s, e * 0.52, -0.17, 0.16, 0.36);
    loom(k, s, [[e * 0.4, -0.27, -0.72], [e * 0.502, -0.285, -0.42], [e * 0.538, -0.28, 0], [e * 0.538, -0.27, 0.46]], [[0.0075, s.rubber], [0.0055, s.trim], [0.0075, raw]], [0.2, 0.45, 0.7]);
  });
  mask(k, s, [0.34, -0.305, 0.1], 0.5, 0.3);
  bottle(k, s, -0.5, -0.19, 0.4, paint(0x8f1d16, 0.5), { r: 0.036, h: 0.2 });
  // ---- outside: a chin that falls away, two long guns slung low, a wing down each side
  k.outer(() => {
    nose(k, [[-2.9, 0.2, -1.0, -1.3, 0.12], [-2.4, 0.5, -0.66, -1.6, 0.34], [-1.25, 0.78, -0.21, -1.7, 0.4]], s.hull);
    const mm = (e, l) => l.map(p => m(e, p));
    k.both(e => {
      skin(k, mm(e, [[0.44, -0.2, -1.22], [0.6, -0.14, -0.16], [0.6, -0.1, 1.4]]), mm(e, [[0.82, -0.7, -1.22], [1.1, -0.7, -0.16], [1.1, -0.7, 1.8]]), s.hull, [0, -3, 0], { cell: 0.22 });
      // the wings go down from the shoulders to the two great engines
      skin(k, [[1.0, -0.8, 0.3], [1.0, -0.8, 2.8]].map(p => m(e, p)), [[3.9, -3.4, 0.9], [3.9, -3.4, 3.0]].map(p => m(e, p)), s.hull, [0, -9, 0], { cell: 0.3 });
      pod(k, e * 4.2, -3.7, -2.6, [[0.3, 0.3], [0.52, 0.02], [0.56, 0], [0.6, 0.06], [0.62, 4.6], [0.4, 6]], s.hull, 24);
      pod(k, e * 4.2, -3.7, 1.4, [[0.625, 0], [0.632, 0.02], [0.632, 0.22], [0.625, 0.24]], s.trim, 24);
      // and the guns in pairs under the chin
      pod(k, e * 0.34, -1.55, -3.9, [[0.02, 0], [0.05, 0.02], [0.05, 1.4], [0.1, 1.5], [0.12, 2.8]], s.gun, 14);
    });
  });
}

// ---------------------------------------------------------------- the Umbarans' fighter

// Made by people of a sunless world, who see more by a glow than others do by a lamp: the pilot hangs in a ball of glass at
// the tip of a great arch, in the dark, with both hands on globes that light where they are held. Nothing here is lettered
// brightly, nothing has a corner that could be felt for: rings, lenses and one long seam of light.
export const umbaran = k => {
  const s = materials({ shell: 0x39404a, frame: 0x59636b, tub: 0x1c2229, trim: 0x2f8f86, hull: 0x70716c, mark: 0xa07a20, floor: 0x22282e, leather: 0x20262c, roll: 0x14181c, web: 0x3e4a4c, face: '#0e1418', ink: '#a8e8d0', gloss: 0.3, lit: { on: 0xa8f070, good: 0x6af0c0, cool: 0x58c8ff, bad: 0xff4a50 } }),
    plain = { ...s, glyphs: false },
    rim = bare(0x7d8890, 0.42),
    teal = 0x58e8d0;
  // the ball: two thin hoops hold it ahead, a broad collar where it goes into the arch behind
  const sill = bubble(k, [{ x: 0.52, y: -0.15, z: -0.86, top: 0.46, lean: 0.24, p: 2 }, { x: 0.66, y: -0.1, z: -0.3, top: 0.62, lean: 0.14, p: 2 }, { x: 0.63, y: -0.05, z: 0.49, top: 0.56, p: 2 }], rim, { n: 7, foot: { y: -0.17, z: -1.14 }, r: 0.012, sill: 0.02, arches: [[0, 0.009], [1, 0.02], [2, 0.036]], solid: 1, skin: s.shell });
  const on = (a, z, q = 0.97) => { const w = 0.66 - Math.max(0, z + 0.3) * 0.038, h = 0.7 - Math.max(0, z + 0.3) * 0.13; return [w * Math.cos(a) * q, -0.08 + h * Math.sin(a) * q, z + 0.14 * Math.sin(a) * Math.max(0, 1 - (z + 0.3) / 0.79)]; };
  k.both(e => {
    // the arch's ribs come forward over the pilot's head and run into its front hoop, a seam of light between two of them
    for (const [a, w] of [[0.3, 0.02], [0.72, 0.026], [1.14, 0.026]]) limb(k, [[-0.292, 0.985], [0.02, 0.965], [0.24, 0.955], [0.56, 0.94]].map(([z, q]) => m(e, on(a, z, q))), [w * 0.7, w * 0.85, w, w * 1.1], s.frame, { flat: 0.9, seg: 14, to: [0, 0, 0.1] });
    // (each held on the hoop by a shoe with two screws)
    for (const a of [0.3, 0.72, 1.14]) k.at(...m(e, on(a, -0.296, 0.968)), 0, 0, e * (a - HALF), () => {
      k.box(0.062, 0.05, 0.05, s.dark, 0.008);
      for (const q of [-1, 1]) k.at(q * 0.021, -0.025, 0, HALF, 0, 0, () => k.bolt(0.0045, s.steel));
    });
    for (const a of [0.51, 0.93]) {
      const l = [-0.12, 0.08, 0.26, 0.44].map(z => m(e, on(a, z, a > 0.9 ? 0.996 : 0.99)));
      strip(k, e > 0 ? l : l.reverse(), 0.006, teal, { level: 1.1, body: s.dark });
    }
    // lenses in the wall: what the pilot looks into when the glass goes dark
    for (const [a, z, r] of [[0.3, 0.12, 0.034], [0.3, 0.3, 0.026]]) {
      const p = m(e, on(a - 0.14, z, 0.95));
      k.at(...p, 0, -e * HALF, 0, () => k.at(0, 0, 0, HALF - 0.2, 0, 0, () => {
        k.lathe([[r * 1.35, -0.01], [r * 1.3, 0.008], [r * 1.05, 0.014], [r, 0.008], [0, 0.004]], rim, { seg: 24, sharp: 0.3 });
      }));
      k.at(p[0] - e * 0.012, p[1], p[2], 0, -e * HALF, 0, () => k.lamp(r * 1.5, r * 1.5, 0.004, z > 0.2 ? 0x58c8ff : teal, z > 0.2 ? 'comms' : 'power', { round: true, level: 0.8 }));
    }
    latch(k, s, e * 0.6, -0.055, 0.16);
  });
  // a globe for each hand, held in a claw
  const globe = (r, name) => {
    k.ball(r, paint(0x1d5a52, 0.1), { seg: 24 });
    for (let i = 0; i < 3; i++) k.at(0, 0, 0, 0, (i / 3) * Math.PI * 2, 0, () => limb(k, [[r * 0.5, -r * 1.25, 0], [r * 1.12, -r * 0.5, 0], [r * 1.12, r * 0.25, 0], [r * 0.8, r * 0.58, 0]], [0.008, 0.007, 0.006, 0.003], rim, { seg: 8, steps: 4, close: 'roll' }));
    k.at(0, r * 1.0, 0, -HALF, 0, 0, () => k.lamp(r * 0.7, r * 0.7, 0.003, teal, name, { round: true, level: 1.5 }));
  };
  onePilot(k, s, {
    sill,
    lip: { line: [[0, -0.074], [0.12, -0.0745], [0.22, -0.078], [0.265, -0.0905]], thick: 0.026, tall: 0.01, m: s.roll, roll: rim, r: 0.0028 },
    // one lens-shaped plate, thin at its ends
    plate: { line: rounded([[0, -0.262, 0], [0.24, -0.246, 0], [0.345, -0.165, 0], [0.262, -0.0855, 0], [0, -0.0845, 0], [-0.262, -0.0855, 0], [-0.345, -0.165, 0], [-0.24, -0.246, 0]], 0.03, 4).map(p => [p[0], p[1]]), m: s.shell, deep: 0.05 },
    warn: null,
    face: { rowW: 0.3, row: [[3, 'studs', [['MAIN', 'good', 'power'], ['FIELD', 'on', 'panel'], ['ALT', 'cool', 'alt']]], [3, 'studs', [['COMMS', 'cool', 'comms'], ['TRACK', 'on', 'droid'], ['HULL', 'bad', 'hull']]]] },
    bezel: { m: rim, bolts: false },
    left: [
      [3.6, [[1, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'good', 'HULL'], ['thrust', 'on', 'DRV'], ['heatNow', 'bad', 'GUN']]]]],
      [1.6, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['ION', 'cool', 'ion']], 3]]]
    ],
    right: [
      [2.6, [[1, 'arms', '', { cols: 3 }]]],
      [2, [[1, 'readout', '', 'good', 3]]],
      [1.4, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']], 2]]]
    ],
    cheeks: { x: 0.366, w: 0.158, h: 0.172, m: s.shell, cut: rounded([[-0.08, -0.09, 0], [0.08, -0.09, 0], [0.08, 0.09, 0], [-0.08, 0.09, 0]], 0.05, 6).map(p => [p[0], p[1]]) },
    look: { x: 0.292, m: s.gun, trim: rim, arm: [[0.255, -0.035, -0.575], [0.34, -0.09, -0.62], [0.4, -0.13, -0.7]], armR: 0.008, round: true },
    floor: { lean: 0.02, top: s.shell, lip: rim },
    rib: null,
    fly: { tall: 0.4, make: () => globe(0.038, 'fire') },
    onLeft: [
      [-0.3, 0.3, [[1, [[1.2, 'lever', 'THRUST', 'throttle', ['FULL', 'IDLE'], () => globe(0.026, 'boost'), { long: 0.1, wide: 0.05 }], [1, 'signs', [['BOOST', 'on', 'boost'], ['TRIM', 'good', 'panel']], 1]]]]],
      [0.05, 0.24, [[1, [[1, 'readout', '', 'good', 4]]]]]
    ],
    onRight: [
      [-0.3, 0.3, [[1.6, [[1, 'readout', '', 'cool', 5]]], [1, [[1, 'studs', [['PODS', 'on', 'panel'], ['WING', 'good', 'comms'], ['ALT', 'cool', 'alt'], ['AIM', 'on', 'droid']]]]]]],
      [0.05, 0.24, [[1, [[1, 'dials', '', [['AIR', 0.6], ['CELL', 0.5]]]]]]]
    ],
    skirts: null,
    sit: { wide: 0.42, ribs: 5, head: 0.02 }
  });
  caution(k, plain, [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']], { y: -0.0825, z: -0.486, w: 0.046, step: 0.05, m: s.dark });
  k.both(e => {
    armRest(k, s, e * 0.605, -0.28, 0.12, 0.32);
    // gills down the wall under the sill, where the cabin's air goes out: dark plates, each lapped over the next, a screw in each
    quilt(k, s, flip(e, [[0.654, -0.305, -0.26], [0.632, -0.305, 0.44], [0.632, -0.13, 0.44], [0.654, -0.13, -0.26]]), 9, 1, { stud: null, out: 0.014, make: (q, w, h) => {
      k.at(0, 0, 0, 0, e * 0.16, 0, () => (k.box(w * 1.12, h * 0.98, 0.007, s.tub, 0.003), k.at(e * w * 0.38, h * 0.4, 0.0035, () => k.bolt(0.0032, s.steel))));
    } });
    // (and two leads along it, which go in behind the first gill)
    loom(k, s, [[e * 0.42, -0.27, -0.74], [e * 0.54, -0.28, -0.52], [e * 0.622, -0.28, -0.34], [e * 0.7, -0.28, -0.2]], [[0.008, s.rubber], [0.006, s.trim]], [0.24, 0.6]);
  });
  k.outer(() => {
    // the shoe the ball stands in and the gun slung under it; the arch comes down behind on both sides, bent like a wishbone
    const f = [[-0.7, -0.17, 0.6], [-0.72, -0.16, -0.3], [-0.55, -0.2, -0.93], [-0.3, -0.21, -1.16], [0.3, -0.21, -1.16], [0.55, -0.2, -0.93], [0.72, -0.16, -0.3], [0.7, -0.17, 0.6]];
    skin(k, f, f.map(([x, , z]) => [x * 0.95, -1.0, z * 1.04]), s.hull, [0, -0.5, 0], { cell: 0.2 });
    pod(k, 0, -1.16, -2.9, [[0.02, 0], [0.07, 0.02], [0.07, 1.2], [0.15, 1.3], [0.17, 2.6]], s.gun, 16);
    k.both(e => {
      limb(k, [[0.4, -0.6, 0.9], [1.6, -2.4, 2.4], [3.4, -5.2, 3.8], [5.2, -6.4, 4.2], [6.6, -5.2, 4.4], [7.0, -3.0, 4.2], [6.2, -0.4, 4.6]].map(p => m(e, p)), [0.5, 0.75, 0.8, 0.55, 0.6, 0.62, 0.1], s.hull, { flat: 0.3, seg: 14, to: [e * 3.6, -2.6, 4] });
      limb(k, [[6.98, -3.9, 3.7], [7.1, -3.0, 3.6], [6.95, -2.1, 3.7]].map(p => m(e, p)), [0.1, 0.36, 0.1], s.mark, { flat: 0.4, seg: 10, to: [e * 3.6, -3, 4] });
    });
  });
};

// ---------------------------------------------------------------- hulls of Republic at War's craft

// The NTB as that mod has it: the pilot at the very tip of a wide wedge, white and red, its engines out behind.
export const ntbWedge = k =>
  republic(k, {
    foils: false,
    outside(k, s) {
      const red = paint(0x8c2f26, 0.5);
      nose(k, [[-2.3, 0.3, -0.62, -0.95, 0.3], [-1.9, 0.6, -0.42, -1.2, 0.45], [-1.2, 0.72, -0.2, -1.3, 0.62]], s.hull, (i, j) => (i === 0 ? red : s.hull));
      k.both(e => {
        const a = [[0.52, -0.2, -1.2], [0.64, -0.15, -0.3], [0.64, -0.12, 2.4]].map(p => m(e, p)),
          b = [[0.95, -0.5, -1.2], [1.25, -0.5, -0.3], [1.75, -0.5, 2.4]].map(p => m(e, p));
        skin(k, a, b, red, [0, -3, 0], { cell: 0.24 });
        skin(k, b, b.map(([x, , z]) => [x * 0.97, -0.95, z]), s.hull, [0, -0.7, 0], { cell: 0.3 });
        pod(k, e * 3.8, -0.75, 7.4, [[0.3, 0.2], [1.0, 0.02], [1.1, 0], [1.15, 0.2], [1.15, 5]], red, 24);
      });
    }
  });
// The Porax-38: a blade of a wing with a long engine half way out on each side, spiked, and the pilot between them.
export const porax = k =>
  separatist(Object.assign(k, { blown: 0.2 }), {
    tint: { shell: 0x525a70, frame: 0x6b7389, tub: 0x292d3b, trim: 0x3f7f8a, leather: 0x2a3040, roll: 0x1c2029, web: 0x5b6478 },
    outside(k, s) {
      const blue = paint(0x5a5f78, 0.5);
      nose(k, [[-2.5, 0.2, -0.86, -1.1, 0.2], [-1.9, 0.48, -0.52, -1.25, 0.4], [-1.18, 0.66, -0.21, -1.35, 0.5]], blue);
      k.both(e => {
        skin(k, [[0.52, -0.2, -1.18], [0.66, -0.17, -0.2], [0.66, -0.17, 2.2]].map(p => m(e, p)), [[0.8, -0.75, -1.18], [0.95, -0.75, -0.2], [0.95, -0.75, 2.2]].map(p => m(e, p)), blue, [0, -3, 0], { cell: 0.22 });
        slab(k, [[e * 0.6, -0.9], [e * 3.7, -0.2], [e * 3.7, 4], [e * 0.6, 4.4]], -0.62, 0.16, blue);
        pod(k, e * 4.1, -0.62, -3.9, [[0.02, -1.6], [0.2, 0], [0.42, 0.02], [0.52, 0.2], [0.55, 3], [0.4, 8]], blue, 20);
        pod(k, e * 4.1, -1.2, -3.7, [[0.02, -1.2], [0.18, 0], [0.36, 0.02], [0.42, 0.2], [0.42, 4]], blue, 18);
        pod(k, e * 5.7, -0.5, -1.6, [[0.02, -0.5], [0.14, 0.1], [0.2, 0.6], [0.2, 4], [0.08, 6]], blue, 14);
      });
    }
  });
// The Sabaoth bomber: a white beak, and two long wings that hang from its shoulders like a hunting bird's.
export const hexBomber = k =>
  separatist(Object.assign(k, { blown: 0.2 }), {
    tint: { shell: 0x86837b, frame: 0xa19d94, tub: 0x35343d, trim: 0x474596, leather: 0x2d2c40, roll: 0x201f28, web: 0x6d6a86 },
    outside(k, s) {
      const white = paint(0xa6a4a0, 0.46),
        blue = paint(0x3f3d86, 0.5);
      nose(k, [[-1.9, 0.34, -0.72, -1.1, 0.3], [-1.18, 0.66, -0.21, -1.4, 0.5]], white);
      k.both(e => {
        skin(k, [[0.52, -0.2, -1.18], [0.66, -0.17, -0.2], [0.66, -0.17, 1.6]].map(p => m(e, p)), [[0.8, -0.8, -1.18], [0.95, -0.8, -0.2], [0.95, -0.8, 1.6]].map(p => m(e, p)), white, [0, -3, 0], { cell: 0.22 });
        const a = [[1.0, -1.0, 1.4], [3.4, -2.7, 1.2], [5.4, -4.2, 2.6]].map(p => m(e, p)),
          b = [[1.0, -1.0, 3.9], [3.4, -2.7, 3.5], [5.4, -4.2, 3.0]].map(p => m(e, p));
        skin(k, a.slice(0, 2), b.slice(0, 2), white, [0, -9, 2], { cell: 0.4 });
        skin(k, a.slice(1), b.slice(1), blue, [0, -9, 2], { cell: 0.4 });
        for (const x of [1.7, 2.2]) pod(k, e * x, -1.75 - (x - 1.7) * 0.7, 0.2, [[0.02, 0], [0.1, 0.3], [0.11, 1.6]], s.gun, 12);
      });
      k.both(e => pod(k, e * 0.2, -1.2, -3.1, [[0.02, 0], [0.035, 0.02], [0.035, 1.6], [0.06, 1.7], [0.06, 2.2]], s.gun, 10));
    }
  });

// ---------------------------------------------------------------- the clans' fighters

// Fang and Gauntlet: made by smiths, not by a yard. Plate hammered to an edge and left bare, a clan's paint rubbed on by
// hand, and a window cut like the eyes of their helmets: broad across the brow, drawn in to a slot below. What a pilot has
// to have in a fight on foot hangs within reach, and each craft beaten is a notch in the sill.
// `shape`: the same smiths' other canopies: `at`, corners of its own; `bars`, `panes` and `skins` in place of these; `plates`, what is hammered
// on to its walls instead (it is given the hand that lays them).
const clanCabin = (k, outside, tint = {}, shape = null) => {
  const s = materials({ shell: 0x646b72, frame: 0x7d868e, tub: 0x33383e, trim: 0xa07a22, hull: 0x8d959c, mark: 0x5f7488, floor: 0x474c52, leather: 0x4a3426, roll: 0x1f2226, web: 0x6f5a3c, face: '#22272c', ink: '#d9d3bd', gloss: 0.42, lit: { on: 0xffb63a, good: 0x7fd6b4, cool: 0x7fc8f0, bad: 0xff4028 }, glyphs: false, ...tint }),
    steel = bare(0x949ca3, 0.3),
    dark = bare(0x4b5157, 0.42),
    clan = paint(tint.clan ?? 0x3f5f7a, 0.6),
    hide = s.leather,
    at = {
      f: [0.24, -0.16, -1.2],
      a: [0.52, -0.14, -0.95],
      S: [0.56, 0.24, -0.66],
      T: [0.2, 0.36, -0.72],
      b: [0.66, -0.09, -0.28],
      Q: [0.6, 0.3, -0.12],
      R: [0.24, 0.54, -0.16],
      c: [0.63, -0.05, 0.5],
      U: [0.56, 0.32, 0.49],
      V: [0.24, 0.56, 0.49],
      ...shape?.at
    },
    sill = [at.a, at.b, at.c],
    bar = { gasket: false, bolts: 0, r: 0.007 };
  cage(k, s, at, {
    to: [0, 0.08, 0],
    bars: shape?.bars?.({ steel, dark, bar }) || [
      [['f', 'T'], 0.034, 0.06, { ...bar, m: steel }],
      [['a', 'S'], 0.044, 0.06, { ...bar, m: steel }],
      [['-S', '-T', 'T', 'S'], 0.046, 0.075, { ...bar, m: dark }],
      [['T', 'R'], 0.03, 0.05, { ...bar, m: steel }],
      [['S', 'Q'], 0.04, 0.055, { ...bar, m: dark }],
      [['b', 'Q', 'R', '-R', '-Q', '-b'], 0.052, 0.06, { ...bar, m: steel }],
      [['a', 'b', 'c'], 0.05, 0.05, { ...bar, m: steel }],
      [['-a', '-f', 'f', 'a'], 0.032, 0.034, { ...bar, m: dark }]
    ],
    panes: shape?.panes || [['-f', 'f', 'T', '-T'], ['f', 'a', 'S', 'T'], ['a', 'b', 'Q', 'S'], ['-T', 'T', 'R', '-R']],
    skins: shape?.skins?.(s) || [[['T', 'S', 'Q', 'R'], s.shell], [['b', 'c', 'U', 'Q'], s.tub], [['Q', 'U', 'V', 'R'], s.tub], [['-R', 'R', 'V', '-V'], s.tub], [['-c', 'c', 'U', '-U'], s.tub], [['-U', 'U', 'V', '-V'], s.tub], [['-a', '-f', 'f', 'a'], s.dark]]
  });
  const RIVET = [[0.0062, 0], [0.0056, 0.0014], [0.0036, 0.0025], [0, 0.0029]];
  // hammered plate over the walls, each lapped on the last and pinned, a corner cut from every one
  const plateOn = (e, quad, mm) => k.on(flip(e, quad), (kit, W, H) => {
    const c = Math.min(W, H) * 0.24;
    k.at(0, 0, 0.004, () => k.prism([[-W / 2 + c, -H / 2], [W / 2, -H / 2], [W / 2, H / 2 - c], [W / 2 - c, H / 2], [-W / 2, H / 2], [-W / 2, -H / 2 + c]], 0.016, mm, 0.005));
    // a second sheet beaten on to the first, so that it does not ring
    if (H > 0.16) {
      const w = W / 2 - 0.036,
        h = H / 2 - 0.036,
        q = c * 0.8;
      k.at(0, 0, 0.016, () => k.prism([[-w + q, -h], [w, -h], [w, h - q], [w - q, h], [-w, h], [-w, -h + q]], 0.01, mm, 0.004));
    }
    // (low heads, well in from the edge: seen along the plate a tall one near it stood out over the edge)
    const o = 0.018,
      n = c / 2 + o * 0.71;
    for (const [x, y] of [[-W / 2 + n, -H / 2 + n], [W / 2 - o, -H / 2 + o], [-W / 2 + o, H / 2 - o], [W / 2 - n, H / 2 - n]]) k.at(x, y, 0.0115, HALF, 0, 0, () => k.lathe(RIVET, dark, { seg: 12 }));
  });
  // the same, but of the wall's own shape where that is no rectangle: `quad`'s corners, two of them cut
  const cutOn = (e, quad, mm) => k.on(flip(e, quad), () => {
    const q = flip(e, quad),
      sub = (a, b) => a.map((v, i) => v - b[i]),
      dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      unit = v => v.map(c => c / Math.hypot(...v)),
      mid = [0, 1, 2].map(i => (q[0][i] + q[1][i] + q[2][i] + q[3][i]) / 4),
      x = unit([0, 1, 2].map(i => q[1][i] + q[2][i] - q[0][i] - q[3][i])),
      up = [0, 1, 2].map(i => q[2][i] + q[3][i] - q[0][i] - q[1][i]),
      y = unit(up.map((v, i) => v - x[i] * dot(up, x))),
      p = q.map(c => [dot(sub(c, mid), x), dot(sub(c, mid), y)]),
      far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
      c = 0.2 * Math.min(far(p[0], p[1]), far(p[1], p[2])),
      go = (a, b, d) => a.map((v, i) => v + ((b[i] - v) * d) / far(a, b)),
      // the plate's outline, `d` further in from its edge all round
      line = d => {
        const v = p.map((o, i) => {
            const [a, b] = [p[(i + 3) % 4], p[(i + 1) % 4]].map(n => [(n[0] - o[0]) / far(n, o), (n[1] - o[1]) / far(n, o)]);
            return [0, 1].map(j => o[j] + ((a[j] + b[j]) * d) / Math.abs(a[0] * b[1] - a[1] * b[0]));
          }),
          n = c - d * 0.586;
        return [go(v[0], v[1], n), v[1], go(v[2], v[1], n), go(v[2], v[3], n), v[3], go(v[0], v[3], n)];
      },
      rim = Math.min(0.036, 0.16 * Math.min(far(p[0], p[1]), far(p[1], p[2])));
    k.at(0, 0, 0.004, () => k.prism(line(0), 0.016, mm, 0.005));
    k.at(0, 0, 0.016, () => k.prism(line(rim), 0.01, mm, 0.004));
    // (where a corner is cut, nearer the second sheet than the edge: overhead the plate is seen at a slant, and a head hides what is past it)
    const mids = line(rim - 0.0085);
    for (const i of [0, 1, 2, 3]) {
      const [a, b] = i % 2 ? mids[i === 1 ? 1 : 4] : [0, 1].map(j => (i ? mids[2][j] + mids[3][j] : mids[0][j] + mids[5][j]) / 2);
      k.at(a, b, 0.0115, HALF, 0, 0, () => k.lathe(RIVET, dark, { seg: 12 }));
    }
  });
  k.both(e => {
    const f = (z, t) => lerp(lerp(at.b, at.c, (z + 0.28) / 0.77), lerp(at.Q, at.U, (z + 0.12) / 0.61), t).map((v, i) => (i === 0 ? v - 0.012 : i === 2 ? z : v));
    if (!shape?.glazed) {
      plateOn(e, [f(-0.13, 0.13), f(0.12, 0.13), f(0.12, 0.94), f(-0.06, 0.94)], e > 0 ? s.shell : clan);
      plateOn(e, [f(0.13, 0.13), f(0.46, 0.13), f(0.46, 0.52), f(0.13, 0.52)], s.shell);
      plateOn(e, [f(0.13, 0.55), f(0.46, 0.55), f(0.46, 0.94), f(0.13, 0.94)], e > 0 ? clan : s.shell);
    }
    plateOn(e, [[0.655, -0.3, -0.24], [0.655, -0.3, 0.06], [0.638, -0.105, 0.06], [0.645, -0.12, -0.24]], s.shell);
    plateOn(e, [[0.655, -0.3, 0.08], [0.65, -0.3, 0.46], [0.622, -0.09, 0.46], [0.634, -0.105, 0.08]], dark);
    // the brow over the slot, two plates that meet in a point like a helmet's
    if (shape?.plates) shape.plates(e, plateOn, { s, clan, dark, steel, at, cutOn });
    else plateOn(e, [[0.24, 0.34, -0.66], [0.53, 0.232, -0.6], [0.572, 0.27, -0.2], [0.27, 0.465, -0.23]], e > 0 ? s.shell : clan);
    latch(k, s, e * 0.585, -0.045, 0.3, { m: s.trim });
    // cloth-bound grips on the posts: it is flown hard, and he is not always strapped in
    const post = (t, off) => m(e, lerp(...(shape?.post || [at.b, at.Q]), t).map((v, i) => v + off * [-0.94, 0, 0.34][i]));
    k.tube([post(0.3, 0.02), post(0.32, 0.055), post(0.38, 0.068), post(0.68, 0.068), post(0.74, 0.055), post(0.76, 0.02)], 0.008, dark, { seg: 10 });
    limb(k, [0.38, 0.53, 0.68].map(t => post(t, 0.068)), [0.0125, 0.0145, 0.0125], hide, { seg: 14, close: 'roll' });
  });
  onePilot(k, s, {
    ...{
    sill,
    lip: { line: [[0, -0.0705], [0.03, -0.0735], [0.2, -0.0765], [0.262, -0.0915]], thick: 0.036, tall: 0.016, m: s.roll, roll: steel, r: 0.0035 },
    // the breastplate the screens are let into: cut square at the top, drawn down to a slot
    plate: { line: [[-0.09, -0.262], [0.09, -0.262], [0.12, -0.244], [0.262, -0.236], [0.318, -0.18], [0.3, -0.0935], [0.255, -0.0855], [-0.255, -0.0855], [-0.3, -0.0935], [-0.318, -0.18], [-0.262, -0.236], [-0.12, -0.244]], m: s.shell, deep: 0.05 },
    warn: { split: 0.06, step: 0.051, y: -0.083, z: -0.4865, w: 0.047, m: dark, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    face: { rowY: -0.284, rowW: 0.4, row: [[3, 'toggles', [['DRIVE', 1], ['PUMP', 1], ['LAMP', 0]]], [2, 'guards', '', ['ARM']], [3, 'studs', [['GUNS', 'on', 'panel'], ['ALT', 'cool', 'alt'], ['CLAN', 'good', 'comms']]]] },
    bezel: { m: dark },
    left: [
      [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]],
      [2.7, [[1, 'dials', 'RESERVE', [['1', 0.8], ['2', 0.74], ['3', 0.42]]]]],
      [2, [[1, 'toggles', [['FEED', 1], ['CROSS', 0], ['TRIM', 1]]]]]
    ],
    right: [
      [2.6, [[1, 'arms', 'ORDNANCE', { cols: 3 }]]],
      [2.4, [[1, 'dials', '', [['L', 0.5], ['R', 0.5]]]]],
      [1.6, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
    ],
    cheeks: { x: 0.362, w: 0.148, h: 0.165, m: s.shell, cut: [[-0.05, -0.105], [0.04, -0.105], [0.083, -0.07], [0.083, 0.095], [-0.06, 0.095], [-0.083, 0.07], [-0.083, -0.07]] },
    look: { x: -0.29, m: dark, trim: s.trim, arm: [[-0.255, -0.035, -0.575], [-0.36, -0.09, -0.62], [-0.48, -0.13, -0.78]], armR: 0.01 },
    floor: { lean: 0.02, top: s.shell, lip: steel },
    rib: { zs: [-0.62, -0.42], w: 0.04, m: steel },
    onLeft: [
      [-0.455, 0.16, [[1, [[1, 'dials', 'DRIVES', [['L', 0.62], ['R', 0.6]]]]]]],
      [-0.23, 0.26, [[1, [[1.2, 'lever', 'THRUST', 'throttle', ['FULL', 'CUT'], KNOBS.tee(s), { long: 0.1, wide: 0.05 }], [1, 'signs', [['BOOST', 'on', 'boost'], ['TRIM', 'good', 'panel']], 1]]]]],
      [0.05, 0.22, [[1, [[1, 'speaker', 'CLAN'], [1, 'knob', 'CH']]], [1, [[1, 'breakers', '', ['1', '2', '3', '4', '5', '6', '7', '8']]]]]]
    ],
    onRight: [
      [-0.455, 0.16, [[1, [[1, 'guards', 'ORDNANCE', ['ARM', 'DROP']]]]]],
      [-0.23, 0.26, [[1, [[1, 'signs', [['SET', 'good', 'open'], ['FOLD', 'on', 'shut']], 1], [1.2, 'lever', 'WINGS', 'foils', ['FIGHT', 'LAND'], KNOBS.bar(s), { long: 0.09, wide: 0.05 }]]]]],
      [0.05, 0.22, [[1, [[1, 'socket', 'AIR  VOICE', 2]]], [1, [[1, 'toggles', [['O2', 1], ['WARM', 1], ['SEAL', 1]]]]]]]
    ],
    skirts: null,
    sit: { wide: 0.44, ribs: 3, head: 0.02 }
    },
    ...shape?.desk?.(s, { steel, dark, clan })
  });
  // the tally: a notch for each, filed in the sill where the left hand rests, the big ones filled with brass
  if (!shape?.bare) k.at(-0.628, -0.06, 0.08, 0, 0.03, 0, () => {
    for (let i = 0; i < 11; i++) k.at(0.012, 0.012, 0.26 - i * 0.035, 0, 0, 0.5, () => k.box(0.012, 0.03, i % 4 === 2 ? 0.012 : 0.005, i % 4 === 2 ? s.trim : s.dark, 0.0015));
  });
  // under the right arm: a pistol in its clip, and a coil of line on a hook
  k.at(0.632, -0.19, 0.16, 0, -HALF, 0, () => {
    for (const x of [-0.07, 0.07]) k.at(x, 0, 0.016, () => k.box(0.018, 0.09, 0.03, dark, 0.004));
    k.at(0.02, 0.012, 0.04, 0, 0, 0, () => {
      k.box(0.13, 0.034, 0.024, s.gun, 0.005);
      k.at(0.11, 0.004, 0, 0, 0, HALF, () => k.cyl(0.008, 0.008, 0.1, s.gun, 12));
      k.at(-0.052, -0.042, 0, 0, 0, -0.3, () => k.box(0.03, 0.065, 0.02, hide, 0.007));
      k.at(0.0, 0.027, 0, 0, 0, HALF, () => k.cyl(0.007, 0.007, 0.07, dark, 12));
    });
    k.strap([[-0.03, -0.05, 0.01], [-0.03, 0.0, 0.058], [-0.03, 0.05, 0.01]], 0.02, s.web, [0, 0, 1]);
  });
  if (!shape?.bare) k.at(-0.628, -0.2, 0.3, 0, HALF, 0, () => {
    k.at(0, 0.058, 0.02, HALF, 0, 0, () => k.cyl(0.009, 0.009, 0.05, steel, 12));
    for (const [r, z] of [[0.06, 0.012], [0.063, 0.021], [0.059, 0.03], [0.062, 0.039]]) k.at(0, 0, z, HALF, 0, 0, () => k.torus(r, 0.0052, s.web, { seg: 30, tube: 7 }));
    k.at(0, -0.062, 0.026, () => k.box(0.03, 0.022, 0.044, hide, 0.004));
  });
  k.both(e => {
    armRest(k, s, e * 0.6, -0.285, 0.12, 0.34, { m: hide });
    loom(k, s, [[e * 0.42, -0.27, -0.72], [e * 0.562, -0.285, -0.42], [e * 0.604, -0.28, -0.2], [e * 0.604, -0.275, 0.05]], [[0.0085, s.rubber], [0.0065, s.trim]], [0.3, 0.7]);
  });
  // behind: the hatch he drops in by, its two dogs, and the sign of the house over it, beaten out of one sheet
  k.at(0, 0.12, 0.476, 0, Math.PI, 0, () => {
    k.prism([[-0.2, -0.16], [0.2, -0.16], [0.26, -0.1], [0.26, 0.14], [0.2, 0.2], [-0.2, 0.2], [-0.26, 0.14], [-0.26, -0.1]], 0.03, s.shell, 0.01);
    for (const e of [1, -1]) k.at(e * 0.2, 0.02, 0.026, () => k.box(0.05, 0.14, 0.022, dark, 0.005));
    k.at(0, 0.03, 0.02, () => k.prism([[0, -0.11], [0.034, -0.05], [0.03, 0.02], [0.08, 0.06], [0.05, 0.085], [-0.05, 0.085], [-0.08, 0.06], [-0.03, 0.02], [-0.034, -0.05]], 0.012, s.trim, 0.004));
  });
  k.outer(() => outside(s));
};

export const fang = k =>
  clanCabin(k, s => {
    const f = [[-0.68, -0.14, 1.4], [-0.7, -0.14, -0.28], [-0.55, -0.19, -0.98], [-0.26, -0.21, -1.25], [0.26, -0.21, -1.25], [0.55, -0.19, -0.98], [0.7, -0.14, -0.28], [0.68, -0.14, 1.4]],
      o = [[-0.92, -0.5, 1.6], [-0.9, -0.5, -0.3], [-0.68, -0.52, -1.8], [-0.24, -0.56, -2.8], [0.24, -0.56, -2.8], [0.68, -0.52, -1.8], [0.9, -0.5, -0.3], [0.92, -0.5, 1.6]];
    skin(k, f, o, s.hull, [0, -3, 0], { cell: 0.22 });
    skin(k, o, o.map(([x, , z]) => [x * 0.7, -1.0, z * 0.85]), s.hull, [0, -0.6, 0], { cell: 0.3 });
    k.both(e => {
      // the wings: two broad blades that run on past the nose
      slab(k, [[e * 1.0, 1.8], [e * 1.0, -2.6], [e * 1.12, -4.4], [e * 1.42, -4.4], [e * 1.8, -0.9], [e * 2.7, 0.5], [e * 2.7, 1.8]], -0.52, 0.12, s.hull);
      slab(k, [[e * 1.14, -2.2], [e * 1.2, -3.6], [e * 1.36, -3.6], [e * 1.5, -2.2]], -0.515, 0.122, s.mark);
      pod(k, e * 1.22, -0.68, -3.4, [[0.02, 0], [0.05, 0.02], [0.05, 1.6], [0.1, 1.7], [0.11, 3.4]], s.gun, 12);
    });
  }, { trim: 0xa8841e, shell: 0x6f757c, frame: 0x858b92, tub: 0x3a3f45, leather: 0x33363a, web: 0x7d6a34, clan: 0x7a6420 }, {
    // a wedge of flat panes, as on the hull: one wide sheet ahead, raked right back, a three-cornered one beside it, an upright
    // one behind that, and a small one over his head; from there back it is plate
    glazed: true,
    bare: true,
    at: { a: [0.44, -0.15, -1.13], b: [0.665, -0.09, -0.3], T: [0.3, 0.44, -0.36], d: [0.655, -0.07, 0.1], R: [0.32, 0.53, 0.06], V: [0.32, 0.54, 0.49] },
    bars: ({ steel, dark, bar }) => [
      [['a', 'T'], 0.044, 0.062, { ...bar, m: steel }],
      [['b', 'T'], 0.036, 0.055, { ...bar, m: dark }],
      [['T', 'R'], 0.04, 0.055, { ...bar, m: steel }],
      [['d', 'R', '-R', '-d'], 0.055, 0.062, { ...bar, m: steel }],
      [['-T', 'T'], 0.044, 0.055, { ...bar, m: dark }],
      [['a', 'b', 'd', 'c'], 0.05, 0.05, { ...bar, m: steel }],
      [['-a', 'a'], 0.034, 0.036, { ...bar, m: dark }]
    ],
    panes: [['-a', 'a', 'T', '-T'], ['a', 'b', 'T'], ['b', 'd', 'R', 'T'], ['-T', 'T', 'R', '-R']],
    skins: s => [[['d', 'c', 'V', 'R'], s.shell], [['-R', 'R', 'V', '-V'], s.shell], [['-c', 'c', 'V', '-V'], s.tub]],
    post: [[0.665, -0.09, -0.3], [0.3, 0.44, -0.36]],
    plates(e, plateOn, { s, clan, at, cutOn }) {
      const f = (u, v) => lerp(lerp(at.d, at.c, u), lerp(at.R, at.V, u), v);
      cutOn(e, [f(0.16, 0.12), f(0.95, 0.12), f(0.95, 0.52), f(0.16, 0.52)], s.shell);
      cutOn(e, [f(0.16, 0.56), f(0.95, 0.56), f(0.95, 0.94), f(0.16, 0.94)], e > 0 ? clan : s.shell);
      if (e < 0) return;
      k.at(0, 0.525, 0.27, HALF - 0.02, 0, 0, () => board(k, s, 0.4, 0.2, [[1, [[1, 'text', 'WINGS TURN - KEEP CLEAR', 0.7]]], [2.4, [[1, 'guards', '', ['BLOW']], [2, 'toggles', [['LAMP', 1], ['SEAL', 1], ['BEACON', 0]]]]]], { body: 0.016, dots: 18 }));
    },
    // the wings turn on their roots: what turns them, and which way they stand, has the board at his right hand
    desk: (s, { steel, dark, clan }) => ({
      lip: { line: [[0, -0.0765], [0.13, -0.0765], [0.15, -0.0725], [0.235, -0.0725], [0.262, -0.0915]], thick: 0.03, tall: 0.02, m: s.roll, roll: dark, r: 0.0035 },
      plate: { line: [[-0.262, -0.25], [0.262, -0.25], [0.31, -0.215], [0.31, -0.115], [0.262, -0.0855], [-0.262, -0.0855], [-0.31, -0.115], [-0.31, -0.215]], m: s.shell, deep: 0.05 },
      warn: { y: -0.084, z: -0.4865, w: 0.05, step: 0.054, m: dark, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
      look: { x: 0.292, round: true, m: dark, trim: s.trim, arm: [[0.255, -0.035, -0.575], [0.35, -0.08, -0.63], [0.43, -0.13, -0.76]], armR: 0.01 },
      cheeks: { x: 0.362, w: 0.148, h: 0.165, m: s.shell, cut: [[-0.083, -0.095], [0.045, -0.095], [0.083, -0.055], [0.083, 0.055], [0.045, 0.095], [-0.083, 0.095]] },
      left: [
        [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]],
        [3, [[1, 'dials', 'WING ROOTS', [['LEFT', 0.5], ['RIGHT', 0.5]]]]],
        [2, [[1, 'toggles', [['LOCK L', 1], ['LOCK R', 1], ['OIL', 1]]]]]
      ],
      right: [
        [2.6, [[1, 'arms', 'TUBES', { cols: 6 }]]],
        [2.6, [[1, 'keys', 'SQUAD', ['ww.wbw', 'wrw.ww'], 0.75]]],
        [1.6, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
      ]
    })
  });
// The clans' other fighters: a long nose like a spade ahead, a groove down each side of it and two guns under its tip.
export const clanFighter = k =>
  clanCabin(k, s => {
    nose(k, [[-7.6, 0.5, -1.2, -1.45, 0.7], [-3.6, 0.95, -0.72, -1.6, 0.62], [-1.22, 1.05, -0.21, -1.7, 0.5]], s.hull);
    k.both(e => {
      k.beam([[0.62, -0.42, -1.6], [0.62, -0.72, -3.6], [0.36, -1.18, -7.3]].map(p => m(e, p)), 0.12, 0.07, s.gun, { to: [0, 9, 0], r: 0.02 });
      k.beam([[0.3, -0.36, -1.7], [0.3, -0.7, -3.6], [0.16, -1.18, -7.2]].map(p => m(e, p)), 0.16, 0.05, s.mark, { to: [0, 9, 0], r: 0.02 });
      skin(k, [[0.28, -0.21, -1.26], [0.56, -0.19, -0.98], [0.71, -0.14, -0.28], [0.69, -0.14, 1.4]].map(p => m(e, p)), [[1.0, -0.62, -1.26], [1.25, -0.7, -0.98], [1.6, -0.75, -0.28], [2.1, -0.8, 1.6]].map(p => m(e, p)), s.hull, [0, -3, 0], { cell: 0.25 });
      pod(k, e * 0.3, -1.62, -8.8, [[0.02, 0], [0.05, 0.02], [0.05, 1.6], [0.1, 1.7], [0.11, 3]], s.gun, 12);
      slab(k, [[e * 1.9, 2.0], [e * 3.8, 4.4], [e * 3.8, 6.2], [e * 1.9, 6.6]], -0.85, 0.2, s.hull);
    });
  }, { clan: 0x4a6a48, mark: 0x4a6a48, trim: 0xa8a29a, shell: 0x595e5a, frame: 0x737a74, leather: 0x2c2f2a, web: 0x4d5648 });
// The Davaab: a round head of glass on the front of a tall blade of a ship, faceted, three panes a side, with the ship's own
// spine run forward over the pilot's head. (On the hull the spine goes down the windscreen to the nose. Here it forks above
// the line of sight, or a pilot would aim at the back of it.)
export const davaab = k =>
  clanCabin(k, s => {
    nose(k, [[-3.0, 0.08, -1.15, -1.3, 0.08], [-2.3, 0.34, -0.74, -1.4, 0.28], [-1.22, 0.5, -0.21, -1.5, 0.36]], s.hull);
    k.both(e => {
      skin(k, [[0.5, -0.2, -1.2], [0.56, -0.19, -0.98], [0.71, -0.14, -0.28], [0.69, -0.14, 1.2]].map(p => m(e, p)), [[0.5, -0.9, -1.35], [0.66, -0.95, -0.98], [0.82, -0.95, -0.28], [0.85, -0.95, 1.3]].map(p => m(e, p)), s.hull, [0, -0.5, 0], { cell: 0.22 });
      // the lower blade's edge, going down and forward under him
      k.beam([[0.5, -1.0, 0.6], [0.56, -2.2, -0.5], [0.5, -3.4, -1.0]].map(p => m(e, p)), 0.16, 0.6, s.hull, { to: [e * 9, -2, 0], r: 0.03 });
    });
  }, { clan: 0x5a5f68, mark: 0x5a5f68, trim: 0x9a8f78, shell: 0x656a72, frame: 0x7b818a, hull: 0x8b8d92, leather: 0x35302a, web: 0x55524a }, {
    glazed: true,
    desk: () => ({
      left: [
        [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]],
        [2.7, [[1.2, 'dials', 'TAIL', [['L', 0.52], ['R', 0.5]]], [1, 'knob', 'SWING', 6]]],
        [2.5, [[1, 'toggles', [['VENT', 1], ['PUMP', 1], ['TRIM', 0]]]]]
      ]
    }),
    at: { f: [0.2, -0.165, -1.24], T: [0.12, 0.36, -0.74], S: [0.54, 0.24, -0.66], R: [0.13, 0.54, -0.16], V: [0.13, 0.55, 0.49], Q: [0.6, 0.3, -0.12], U: [0.56, 0.32, 0.49] },
    bars: ({ steel, dark, bar }) => [
      [['f', 'T'], 0.03, 0.056, { ...bar, m: steel }],
      [['a', 'S'], 0.036, 0.056, { ...bar, m: steel }],
      [['-S', '-T', 'T', 'S'], 0.04, 0.066, { ...bar, m: dark }],
      [['T', 'R', 'V'], 0.04, 0.066, { ...bar, m: steel }],
      [['S', 'Q', 'U'], 0.034, 0.05, { ...bar, m: dark }],
      [['b', 'Q', 'R'], 0.046, 0.06, { ...bar, m: steel }],
      [['c', 'U', 'V'], 0.05, 0.05, { ...bar, m: steel }],
      [['a', 'b', 'c'], 0.05, 0.05, { ...bar, m: steel }],
      [['-a', '-f', 'f', 'a'], 0.032, 0.034, { ...bar, m: dark }]
    ],
    panes: [['-f', 'f', 'T', '-T'], ['f', 'a', 'S', 'T'], ['a', 'b', 'Q', 'S'], ['T', 'S', 'Q', 'R'], ['b', 'c', 'U', 'Q'], ['R', 'Q', 'U', 'V']],
    skins: s => [[['-T', 'T', 'R', '-R'], s.shell], [['-R', 'R', 'V', '-V'], s.shell], [['-c', 'c', 'U', '-U'], s.tub], [['-U', 'U', 'V', '-V'], s.tub], [['-a', '-f', 'f', 'a'], s.dark]],
    plates(e, plateOn, { s, clan, dark }) {
      if (e < 0) return;
      // the spine from below: a plate over its cables, the hatch's two dogs behind it
      const y = z => 0.36 + ((z + 0.74) / 0.58) * 0.18 - 0.012;
      k.on([[-0.078, y(-0.66), -0.66], [0.078, y(-0.66), -0.66], [0.086, y(-0.22), -0.22], [-0.086, y(-0.22), -0.22]], (kit, W, H) => k.at(0, 0, 0.004, () => board(k, s, W, H, [[1, [[1, 'text', 'SPINE', 0.8]]], [2, [[2, 'studs', [['UP', 'good', 'power'], ['DN', 'good', 'comms']]]]], [2, [[1, 'guards', 'BLOW', ['']]]]], { body: 0.014, dots: 22 })));
      for (const z of [0.05, 0.32]) k.at(0, 0.535, z, () => {
        k.box(0.17, 0.016, 0.13, z < 0.2 ? clan : s.shell, 0.004);
        k.at(0, -0.016, 0, () => k.box(0.05, 0.022, 0.09, dark, 0.004));
      });
    }
  });
// The Bes'uliik: a ship drawn like a visor. One narrow pane, raked hard back into the hull; plate on both sides of the
// pilot and over the head.
export const besuliik = k =>
  clanCabin(k, s => {
    nose(k, [[-2.7, 0.24, -0.86, -1.1, 0.2], [-1.9, 0.6, -0.52, -1.25, 0.4], [-1.12, 0.78, -0.2, -1.4, 0.5]], s.hull);
    k.both(e => {
      // shoulders that run back from the chin, stepped, a slot of vents in each
      skin(k, [[0.6, -0.2, -1.1], [0.67, -0.18, -0.8], [0.71, -0.14, -0.28], [0.69, -0.14, 1.4]].map(p => m(e, p)), [[0.95, -0.55, -1.3], [1.2, -0.55, -0.98], [1.6, -0.5, -0.28], [2.0, -0.45, 1.6]].map(p => m(e, p)), s.hull, [0, -3, 0], { cell: 0.25 });
      for (let i = 0; i < 4; i++) k.at(e * (1.0 + i * 0.12), -0.42, -0.9 + i * 0.28, 0, -e * 0.4, 0, () => k.box(0.2, 0.1, 0.05, s.gun, 0.01));
      slab(k, [[e * 1.6, 2.0], [e * 2.4, 0.6], [e * 4.2, 3.2], [e * 4.2, 5]], -0.75, 0.2, s.hull);
    });
  }, { clan: 0x4a5a68, mark: 0x39424a, trim: 0xa88c4c, shell: 0x6c747b, frame: 0x838b92, tub: 0x3a3f45, hull: 0x5c6064, leather: 0x3a2c24, web: 0x453f38 }, {
    desk: () => ({
      left: [
        [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]],
        [2.7, [[1, 'knob', 'DAMPER', 6], [1.7, 'dials', '', [['FORE', 0.4], ['AFT', 0.62]]]]],
        [2.5, [[1, 'toggles', [['SHUT', 0], ['BLEED', 1], ['FAN', 1]]]]]
      ]
    }),
    at: { f: [0.55, -0.155, -1.08], a: [0.64, -0.13, -0.78], T: [0.34, 0.43, -0.44], S: [0.56, 0.3, -0.42], R: [0.3, 0.52, -0.12], Q: [0.6, 0.32, -0.08] },
    bars: ({ steel, dark, bar }) => [
      [['f', 'T'], 0.05, 0.07, { ...bar, m: steel }],
      [['-T', 'T'], 0.05, 0.075, { ...bar, m: dark }],
      [['b', 'Q', 'R', '-R', '-Q', '-b'], 0.052, 0.06, { ...bar, m: steel }],
      [['f', 'a', 'b', 'c'], 0.05, 0.05, { ...bar, m: steel }],
      [['-f', 'f'], 0.034, 0.036, { ...bar, m: dark }]
    ],
    panes: [['-f', 'f', 'T', '-T']],
    skins: s => [[['f', 'a', 'S', 'T'], s.tub], [['a', 'b', 'Q', 'S'], s.tub], [['T', 'S', 'Q', 'R'], s.shell], [['-T', 'T', 'R', '-R'], s.shell], [['b', 'c', 'U', 'Q'], s.tub], [['Q', 'U', 'V', 'R'], s.tub], [['-R', 'R', 'V', '-V'], s.tub], [['-c', 'c', 'U', '-U'], s.tub], [['-U', 'U', 'V', '-V'], s.tub]],
    plates(e, plateOn, { s, clan, dark, steel, at, cutOn }) {
      // three plates a side beside the pane, each on its own face of the wall and cut to that face's rake
      const P = (u, v) => lerp(lerp(at.a, at.b, u), lerp(at.S, at.Q, u), v),
        F = (u, v) => lerp(lerp(at.f, at.a, u), lerp(at.T, at.S, u), v);
      cutOn(e, [P(0.05, 0.13), P(0.88, 0.13), P(0.9, 0.5), P(0.06, 0.5)], e > 0 ? s.shell : clan);
      cutOn(e, [P(0.06, 0.55), P(0.9, 0.55), P(0.93, 0.93), P(0.08, 0.93)], s.shell);
      // (this face twists: three short plates up it, each flat, lie closer than one long one)
      for (const v of [0.12, 0.39, 0.66]) cutOn(e, [F(0.31, v), F(0.94, v), F(0.93, v + 0.24), F(0.315, v + 0.24)], dark);
      if (e < 0) return;
      // overhead, where others have glass: the hatch's own board, and the two bars that hold the roof plates down
      const Y = z => 0.43 + ((z + 0.44) / 0.32) * 0.09;
      k.on([[-0.17, Y(-0.39), -0.39], [0.17, Y(-0.39), -0.39], [0.17, Y(-0.17), -0.17], [-0.17, Y(-0.17), -0.17]], (kit, W, H) => k.at(0, 0, 0.004, () => board(k, s, W, H, [[1, [[1, 'text', 'HATCH', 0.8]]], [2.4, [[1, 'studs', [['SHUT', 'good', 'panel'], ['LOCK', 'good', 'power']]], [1, 'guards', '', ['BLOW']], [1, 'toggles', [['LAMP', 1]]]]]], { body: 0.014, dots: 22 })));
      for (const z of [0.06, 0.33]) k.at(0, 0.527, z, () => {
        k.box(0.5, 0.016, 0.2, z < 0.2 ? clan : s.shell, 0.004);
        for (const x of [-0.17, 0.17]) k.at(x, -0.013, 0, () => k.box(0.045, 0.014, 0.23, steel, 0.004));
      });
    }
  });
export const gauntlet = k =>
  clanCabin(k, s => {
    nose(k, [[-7.4, 0.3, -1.5, -1.8, 0.2], [-4.2, 0.7, -0.95, -1.9, 0.45], [-1.22, 0.95, -0.21, -2.0, 0.55]], s.hull, (i, j) => (j === 1 ? s.mark : s.hull));
    k.both(e => {
      skin(k, [[0.28, -0.21, -1.26], [0.56, -0.19, -0.98], [0.71, -0.14, -0.28], [0.69, -0.14, 1.4]].map(p => m(e, p)), [[0.97, -0.8, -1.26], [1.2, -0.8, -0.98], [1.5, -0.8, -0.28], [1.7, -0.8, 1.6]].map(p => m(e, p)), s.hull, [0, -3, 0], { cell: 0.25 });
      for (const x of [0.36]) pod(k, e * x, -1.7, -9.4, [[0.04, 0], [0.09, 0.03], [0.09, 1.8], [0.16, 2], [0.18, 3.4]], s.gun, 14);
      // the great wings, each with a deck of its own and an edge turned down
      slab(k, [[e * 2.4, 6], [e * 2.4, -1.4], [e * 4.6, -7.4], [e * 8.2, -9.6], [e * 11.5, 3], [e * 11, 6]], -1.15, 0.34, s.hull);
      slab(k, [[e * 4.4, 2], [e * 5.4, -4.2], [e * 7.4, -5.6], [e * 8.6, 2]], -1.13, 0.345, s.mark);
    });
  }, { clan: 0x7d3324, mark: 0x7d3324, trim: 0xb08a34, shell: 0x5a5551, frame: 0x7a736c, tub: 0x2f2b28, leather: 0x1f1c1b, web: 0x5a2a22 }, {
    // one band of glass, as on the hull: a narrow pane ahead down to the chin, wider at the height of the eyes, and from
    // there back along both sides over a belt of plate; the roof's middle is solid. (The belt is lower than the hull's.)
    glazed: true,
    desk: () => ({
      left: [
        [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]],
        [2.7, [[1, 'dials', 'WINGS', [['TILT', 0.5], ['SPAN', 0.9]]]]],
        [2, [[1, 'guards', '', ['FOLD', 'SPREAD']]]]
      ]
    }),
    at: { f: [0.3, -0.16, -1.2], a: [0.5, -0.145, -0.98], M: [0.46, 0.01, -0.94], T: [0.24, 0.34, -0.74], b: [0.66, -0.09, -0.28], Q: [0.62, 0.06, -0.14], R: [0.26, 0.5, -0.12], c: [0.63, -0.05, 0.5], U: [0.6, 0.08, 0.49], V: [0.26, 0.53, 0.49] },
    bars: ({ steel, dark, bar }) => [
      [['f', 'M', 'T'], 0.036, 0.056, { ...bar, m: steel }],
      [['M', 'Q', 'U'], 0.036, 0.05, { ...bar, m: dark }],
      [['-T', 'T'], 0.05, 0.075, { ...bar, m: dark }],
      [['T', 'R', 'V'], 0.04, 0.06, { ...bar, m: steel }],
      [['b', 'Q', 'R'], 0.04, 0.056, { ...bar, m: steel }],
      [['c', 'U', 'V'], 0.04, 0.05, { ...bar, m: steel }],
      [['a', 'b', 'c'], 0.05, 0.05, { ...bar, m: steel }],
      [['-a', '-f', 'f', 'a'], 0.032, 0.034, { ...bar, m: dark }]
    ],
    panes: [['-f', 'f', 'M', '-M'], ['-M', 'M', 'T', '-T'], ['M', 'Q', 'R', 'T'], ['Q', 'U', 'V', 'R']],
    skins: s => [[['f', 'a', 'M'], s.tub], [['a', 'b', 'Q', 'M'], s.shell], [['b', 'c', 'U', 'Q'], s.shell], [['-T', 'T', 'R', '-R'], s.shell], [['-R', 'R', 'V', '-V'], s.tub], [['-c', 'c', 'U', '-U'], s.tub], [['-U', 'U', 'V', '-V'], s.tub], [['-a', '-f', 'f', 'a'], s.dark]],
    post: [[0.62, 0.06, -0.14], [0.26, 0.5, -0.12]],
    plates(e, plateOn, { s, clan, dark, at, cutOn }) {
      const W = (p, q, r, t) => (u, v) => lerp(lerp(at[p], at[q], u), lerp(at[r], at[t], u), v),
        A = W('a', 'b', 'M', 'Q'),
        B = W('b', 'c', 'Q', 'U');
      // the belt, in red on one side as it left the yard, and patched on the other
      k.on(flip(e, [A(0.12, 0.26), A(0.9, 0.26), A(0.9, 0.82), A(0.12, 0.82)]), (kit, w, h) => {
        k.at(0, 0, 0.006, () => k.box(w, h, 0.014, clan, 0.004));
        for (const x of [-0.44, -0.15, 0.15, 0.44]) k.at(x * w, 0, 0.013, () => k.bolt(0.0042, dark));
      });
      k.on(flip(e, [B(0.56, 0.26), B(0.95, 0.26), B(0.95, 0.82), B(0.56, 0.82)]), (kit, w, h) => {
        k.at(0, 0, 0.006, () => k.box(w, h, 0.014, e > 0 ? clan : s.shell, 0.004));
        for (const x of [-0.42, 0.42]) k.at(x * w, 0, 0.013, () => k.bolt(0.0042, dark));
      });
      if (e < 0) return;
      // two plates over his head, the sign of the wing on the first
      const R = W('T', 'R', 'T', 'R'),
        over = (u, x) => {
          const p = R(u, 0);
          return [x, p[1], p[2]];
        };
      cutOn(1, [over(0.9, 0.2), over(0.9, -0.2), over(0.14, -0.18), over(0.14, 0.18)], clan);
      cutOn(1, [[0.21, 0.524, 0.42], [-0.21, 0.524, 0.42], [-0.21, 0.506, -0.04], [0.21, 0.506, -0.04]], s.shell);
    }
  });
