// The chiss cabins (sfcockpitcabins.js has the table).

import { along, armRest, board, bottle, cage, caution, flip, framed, grip, HALF, hoop, KNOBS, latch, lerp, limb, loft, loom, mask, materials, nose, onePilot, pane, pod, port, quilt, rounded, skin, slab, strip, wall } from './sfcabinparts.js';
import { bare, paint, soft } from './sfcockpitkit.js';

// ---------------------------------------------------------------- the clawcraft and its kin

// Csilla's work: a ball cut like a stone. Every wall is a facet, every joint a line of cold light, and there is not a screw
// to be seen, since asking how a thing is held is a question they expect. Power stands in columns of crystal by the arms.
// One cut stone of a wall: four faces up to a point `up`, a fine setting of steel round it, and on every other face the
// lines it was cut by. With a `lamp`, a cold light sits in the point.
export function stone(k, s, corners, up, faces, { lamp = null, to = [0, 0.05, 0] } = {}) {
  const mid = [0, 1, 2].map(q => corners.reduce((a, p) => a + p[q] / 4, 0)),
    steel = bare(0x9fb2cc, 0.24),
    n = [0, 1, 2].map(q => up[q] - mid[q]),
    l = Math.hypot(...n) || 1,
    off = (p, d) => p.map((v, q) => v + (n[q] / l) * d);
  const ends = k.ends.length;
  corners.forEach((p, i) => {
    const q = corners[(i + 1) % 4];
    wall(k, [p, q, up, up], faces[i % 2], to, { edge: 0.4 });
    k.beam([p, q].map(v => off(lerp(v, up, 0.02), 0.002)), 0.006, 0.005, steel, { to: off(mid, 9), r: 0 }); // (no rounding: so thin, it is a dotted line of light)
    if (i % 2) return;
    for (const t of [0.22, 0.4, 0.62]) k.beam([off(lerp(p, up, t), 0.0012), off(lerp(q, up, t), 0.0012)], 0.0028, 0.0024, t === 0.4 ? steel : s.trim, { to: off(mid, 9), r: 0 });
  });
  k.ends.length = ends; // (its lines stop on its edges: sfcabinfit.js is not to draw them out to a wall)
  k.at(...up, () => k.ball(0.0055, steel, { seg: 8 }));
  for (const p of corners) k.at(...off(lerp(p, up, 0.02), 0.001), () => k.ball(0.0072, steel, { seg: 6 }));
  if (lamp) for (const i of [1, 3]) {
    const line = [i, (i + 1) % 4].map(j => off(lerp(corners[j], up, 0.3), 0.003)),
      along = line[1].map((v, q) => v - line[0][q]);
    // (a line of light has a front: from its left to its right as he sees it)
    if (along[0] * n[2] - along[2] * n[0] < 0) line.reverse();
    strip(k, line, 0.0035, 0x58b4ff, { name: 'panel', level: 0.9, body: s.dark });
  }
}
export function chiss(k, own = null) {
  const s = materials({ shell: 0x2c3a52, frame: 0x51627e, tub: 0x1b2536, trim: 0x7f93b4, hull: 0x7d8aa0, mark: 0x33415c, floor: 0x2b3444, leather: 0x1d2940, roll: 0x141b29, web: 0x5a6a86, face: '#121a28', ink: '#a8c8ea', gloss: 0.26, lit: { on: 0x9fd4ff, good: 0x7fe6e0, cool: 0x4fb0ff, bad: 0xff4a3a } }),
    plain = { ...s, glyphs: false },
    ice = 0x58b4ff,
    glass = paint(0x1a3a5e, 0.08),
    edge = bare(0x9fb2cc, 0.2),
    at = { a: [0.5, -0.145, -0.86], b: [0.7, -0.1, -0.32], c: [0.66, -0.05, 0.47] },
    sill = own ? own.frame(k, s) : [at.a, at.b, at.c],
    m = (e, p) => [e * p[0], p[1], p[2]],
    lr = (e, l) => (e > 0 ? l : l.map(p => m(-1, p)).reverse());
  if (!own) {
    // the ball: rings [z, r, y], twelve faces round, each of them a cut stone set in steel
    const N = 12,
      ball = [[-0.9, 0.745, 0.03], [-0.68, 0.87, 0.015], [-0.25, 0.985, 0], [0.18, 0.985, 0], [0.49, 0.87, 0]],
      pt = (j, i, r = 0) => [Math.cos((i * Math.PI * 2) / N) * (ball[j][1] - r), ball[j][2] + Math.sin((i * Math.PI * 2) / N) * (ball[j][1] - r), ball[j][0]],
      seen = Array.from({ length: N }, (_, i) => i).filter(i => pt(2, i + 0.5)[1] > -0.3);
    for (let j = 0; j < 4; j++)
      for (const i of seen) {
        const c = [pt(j, i), pt(j, i + 1), pt(j + 1, i + 1), pt(j + 1, i)],
          to = [0, 0, (ball[j][0] + ball[j + 1][0]) / 2],
          mid = c.reduce((a, p) => a.map((v, q) => v + p[q] / 4), [0, 0, 0]),
          low = mid[1] < 0;
        wall(k, c, j ? s.tub : s.shell, to);
        if (!j || low) continue;
        const flat = Math.abs(mid[0]) < 0.4,
          up = lerp(mid, to, flat ? 0.026 : 0.045);
        up[2] += (i + j) % 2 ? 0.03 : -0.03;
        stone(k, s, c.map(p => lerp(lerp(mid, p, 0.86), to, 0.002)), up, (i + j) % 2 ? [s.shell, s.frame] : [s.tub, s.shell], { to, lamp: j === 2 && !flat && Math.abs(mid[1]) < 0.4 ? 'shield' : null });
      }
    // (the wall behind)
    for (let i = 0; i < N; i++) wall(k, [[0, 0, 0.49], pt(4, i), pt(4, i + 1), pt(4, i + 1)], s.tub, [0, 0, 0]);
    for (const j of [1, 2, 3]) hoop(k, 0, ball[j][2], ball[j][0], ball[j][1] - 0.008, N, 0.034, 0.03, s.frame, { to: [0, 0, ball[j][0]] });
    for (const i of seen) k.beam(ball.map((_, j) => pt(j, i, 0.01)), 0.028, 0.026, s.frame, { to: [0, 0, -0.05], r: 0.005 });
    // the window: a round frame, a wheel of eight thin spokes in it, and the glass
    const [cy, R, Z, hub] = [0.03, 0.7, -0.92, 0.35],
      dot = (a, r, z = Z) => [Math.cos(a) * r, cy + Math.sin(a) * r, z];
    hoop(k, 0, cy, Z + 0.012, R + 0.03, 80, 0.052, 0.06, s.frame);
    // (a round bead, half in the frame: on a square one the far corner, thinner than a pixel, broke up into dots)
    const kept = k.ends.length;
    k.tube(Array.from({ length: 97 }, (_, i) => dot((i / 96) * Math.PI * 2, R + 0.012, Z + 0.042)), 0.0065, edge, { seg: 10 });
    k.ends.length = kept; // (closed on itself: no ends)
    hoop(k, 0, cy, Z, hub, 64, 0.017, 0.02, s.shell);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      k.beam([dot(a, hub + 0.003), dot(a, R + 0.03)], 0.0145, 0.02, s.shell, { to: [0, cy, 0], r: 0.0025 });
      // (each held in the frame by a shoe)
      k.at(...dot(a, R + 0.012, Z + 0.016), 0, 0, a, () => k.box(0.05, 0.034, 0.03, s.frame, 0.005));
    }
    pane(k, ...Array.from({ length: 32 }, (_, i) => dot((i / 32) * Math.PI * 2, R + 0.01, Z - 0.012)));
    k.beam([m(-1, at.a), at.a], 0.03, 0.03, s.frame, { to: [0, 0.4, -0.4], r: 0.004 });
    const L = z => (z < at.b[2] ? lerp(at.a, at.b, (z - at.a[2]) / (at.b[2] - at.a[2])) : lerp(at.b, at.c, (z - at.b[2]) / (at.c[2] - at.b[2]))),
      out = (z, y) => {
        const j = Math.max(1, ball.findIndex(b => b[0] >= z)),
          r = lerp(ball[j - 1], ball[j], (z - ball[j - 1][0]) / (ball[j][0] - ball[j - 1][0]))[1];
        return Math.sqrt(r * r - y * y) + 0.01;
      };
    k.both(e => {
      // the sill, and the ledge from it out to the ball
      k.beam([at.a, at.b, at.c].map(p => m(e, p)), 0.05, 0.05, s.frame, { to: [0, 0.4, 0], r: 0.014 });
      const zs = [-0.86, -0.68, -0.32, 0.18, 0.47];
      zs.slice(1).forEach((q, i) => {
        const [A, B] = [L(zs[i]), L(q)];
        wall(k, [A, B, [out(q, B[1]), B[1], q], [out(zs[i], A[1]), A[1], zs[i]]].map(p => m(e, p)), s.shell, [0, 9, 0]);
      });
      wall(k, [at.a, [out(-0.86, at.a[1]), at.a[1], -0.86], [0.72, at.a[1], -0.9], [0.5, at.a[1], -0.9]].map(p => m(e, p)), s.shell, [0, 9, 0]);
      // the light in the joints
      const on = (path, h = 0.006, level = 1.2) => strip(k, lr(e, path), h, ice, { level, body: s.dark, d: 0.005 });
      // (it keeps to the sill's own edge all the way: bent through three places it sank into the sill between them)
      on([-0.78, -0.63, -0.48, -0.36, -0.32, -0.28, -0.13, 0.06, 0.25, 0.44].map(z => [L(z)[0] - 0.0245, L(z)[1] + 0.0205, z]), 0.005, 0.8);
      // and under the sill, where a knee would be against bare plate
      const cut = (A, B, C, D, i) => {
        const mid = [0, 1, 2].map(q => (A[q] + B[q] + C[q] + D[q]) / 4);
        stone(k, s, [A, B, C, D].map(p => m(e, p)), m(e, [mid[0] - 0.042, mid[1] + (i % 2 ? 0.03 : -0.02), mid[2] + (i % 2 ? 0.03 : -0.03)]), [s.shell, s.frame], { lamp: i === 0 ? 'shield' : null });
      };
      [[-0.56, -0.33], [-0.3, 0.08], [0.09, 0.47]].forEach(([p, q], i) => cut(...[[p, -0.305], [q, -0.305], [q, -0.1], [p, -0.12]].map(([z, y]) => [L(z)[0] - 0.004, y, z]), i ? 0 : 2));
      // set in the wall by his elbow: how the crystals are filled, and what they give
      k.at(e * (L(-0.1)[0] - 0.052), -0.207, -0.1, 0, -e * HALF, 0, () => board(k, s, 0.2, 0.105, [[1.7, [[1.5, 'readout', '', 'cool', 6], [1, 'bars', [['power', 'cool', 'PWR'], ['thrust', 'good', 'DRV'], ['heatNow', 'bad', 'GUN']]]]], [1.15, [[1, 'signs', [['FEED', 'cool', 'panel'], ['LINK', 'good', 'comms'], ['ALT', 'on', 'alt'], ['VENT', 'bad', 'warn']], 4]]]], { screws: false, body: 0.05, dots: 28 }));
      // the columns on the ledge: what the guns and engines draw from, a crystal in a claw of steel, brighter as it fills
      for (const [z, h] of [[-0.1, 0.17], [0.04, 0.21], [0.18, 0.17]]) {
        const x = e * (L(z)[0] + 0.12),
          y = L(z)[1] + h / 2 + 0.034;
        k.at(x, y, z, () => {
          for (const q of [-1, 1]) k.at(0, q * (h / 2 + 0.004), 0, () => k.lathe(q > 0 ? [[0, -0.012], [0.03, -0.012], [0.036, 0.004], [0.022, 0.026], [0, 0.03]] : [[0, -0.03], [0.046, -0.03], [0.036, -0.004], [0.03, 0.012], [0, 0.012]], edge, { seg: 6, sharp: 0.95 }));
          k.lathe([[0.02, -h / 2], [0.027, -h / 2 + 0.03], [0.027, h / 2 - 0.03], [0.02, h / 2]], glass, { seg: 6, sharp: 0.95 });
          k.at(0, 0, 0, 0, Math.atan2(-e * Math.abs(x), -z), 0, () => k.at(0, 0, 0.0285, () => k.lamp(0.013, h - 0.09, 0.003, ice, 'power', { level: 1.5 })));
        });
      }
    });
  }
  onePilot(k, s, {
    sill,
    lip: { line: [[0, -0.0785], [0.135, -0.0715], [0.262, -0.0855]], thick: 0.026, tall: 0.012, m: s.roll, roll: s.frame, r: 0.003 },
    plate: { line: [[-0.14, -0.248], [0.14, -0.248], [0.272, -0.226], [0.306, -0.17], [0.268, -0.0865], [-0.268, -0.0865], [-0.306, -0.17], [-0.272, -0.226]], m: s.shell, deep: 0.05, r: 0.0015 },
    warn: null,
    face: { row: [[3, 'studs', [['MAIN', 'good', 'power'], ['ALT', 'cool', 'alt'], ['LAMPS', 'on', 'panel']]], [2, 'readout', '', 'cool', 6], [3, 'studs', [['COMMS', 'good', 'comms'], ['BEACON', 'cool', 'panel'], ['FIRE', 'bad', 'fire']]]] },
    bezel: { bolts: false, m: s.dark },
    left: own?.left || [
      [3.4, [[1, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL'], ['thrust', 'good', 'DRV'], ['heatNow', 'bad', 'GUN']]]]],
      [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['ION', 'cool', 'ion']], 3]]]
    ],
    right: [
      [2.2, [[1, 'arms', '', { cols: 6 }]]],
      [2.2, [[1, 'readout', '', 'cool', 13]]],
      [2, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire'], ['POWER', 'good', 'power']], 3]]]
    ],
    cheeks: { x: 0.362, w: 0.142, h: 0.155, cut: [[-0.082, -0.06], [-0.05, -0.094], [0.055, -0.094], [0.098, -0.03], [0.06, 0.094], [-0.05, 0.094], [-0.082, 0.06]] },
    look: { round: true, x: 0.292, m: s.frame, trim: s.trim, arm: [[0.292, -0.08, -0.518], [0.286, -0.098, -0.566]], armR: 0.011 },
    floor: { lean: 0.01, top: s.shell, lip: s.trim },
    rib: null,
    shelves: { x: 0.37, w: 0.19 },
    onLeft: [
      [-0.3, 0.4, [[1, [[1.3, 'lever', 'DRIVE', 'throttle', ['FULL', 'IDLE'], k2 => {
        // a blade to push with the heel of the hand
        k2.at(0, 0.006, 0.0135, 0.25, 0, 0, () => k2.prism([[-0.03, -0.012], [0.03, -0.012], [0.024, 0.024], [-0.012, 0.03]], 0.026, s.frame, 0.004, { back: true }));
        k2.at(0.004, 0.02, 0.018, 0.25, 0, 0, () => k2.lamp(0.026, 0.004, 0.003, ice, 'boost', { level: 1.8 }));
      }, { long: 0.08 }], [1, 'signs', [['WING', 'good', 'comms'], ['BEACON', 'cool', 'panel'], ['TRACK', 'cool', 'droid'], ['LAMPS', 'on', 'panel']], 1]]]]],
      [0.17, 0.42, [[2, [[1, 'readout', 'CELLS', 'cool', 9]]], [1.4, [[1, 'speaker', 'COMMS']]]]]
    ],
    onRight: [
      [-0.3, 0.4, [[1, [[1, 'signs', [['GUNS', 'on', 'panel'], ['CELLS', 'cool', 'panel'], ['ALT', 'cool', 'alt'], ['HULL', 'bad', 'hull']], 1], [1.2, 'guards', '', ['ARM', 'EJECT']]]]]],
      [0.17, 0.42, [[1.5, [[1, 'socket', 'SUIT AIR', 2]]], [1.5, [[1, 'card', 'CHART', '#5f7ea8']]], [1.2, [[1, 'vent', '']]]]]
    ],
    fly: { make: () => {
      // cut, not moulded: a six-sided grip with its edges taken off
      k.lathe([[0.012, -0.078], [0.023, -0.066], [0.0205, -0.02], [0.0245, 0.03], [0.016, 0.052], [0, 0.056]], s.frame, { seg: 6, sharp: 0.95 });
      k.at(0, 0.03, 0.0235, () => k.lamp(0.009, 0.03, 0.003, ice, 'panel', { level: 1 }));
      k.at(0, 0.02, -0.026, 0.3, 0, 0, () => k.box(0.01, 0.036, 0.01, edge, 0.002));
    } },
    sit: { wide: 0.43, ribs: 2, head: 0.03 },
    back: { m: s.shell, z: 0.482 }, // (a finger ahead of the ball's own back)
    feet: own ? undefined : [0.105, -0.67, -0.782] // (short of the window's frame; a bomber's stand on its floor)
  });
  caution(k, plain, [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']], { split: 0.067, step: 0.052, y: -0.084, z: -0.4865, w: 0.048, m: s.dark });
  // his crest over the middle screen: a stone in the joint of the hood, lit while the shields hold
  k.at(0, -0.08, -0.5005, HALF, 0, 0, () => k.lathe([[0.0125, -0.006], [0.0135, 0.003], [0.008, 0.01], [0, 0.012]], edge, { seg: 6, sharp: 0.95 }));
  k.at(0, -0.08, -0.4885, () => k.lamp(0.006, 0.006, 0.003, ice, 'shield', { round: true, level: 1.6 }));
  // behind: the lock, six wedges that draw apart, and the light round it
  k.at(0, 0.2, 0.476, 0, Math.PI, 0, () => {
    for (let i = 0; i < 6; i++) k.at(0, 0, 0, 0, 0, (i * Math.PI) / 3, () => {
      const c = Math.PI / 6;
      k.at(0, 0, 0.004, () => k.prism([[0.012, 0.004], [Math.cos(-c + 0.02) * 0.2, 0.004], [Math.cos(c) * 0.2, Math.sin(c) * 0.2 - 0.006], [0.02, 0.012]], 0.02, i % 2 ? s.shell : s.frame, 0.004));
    });
    for (let i = 0; i < 6; i++) k.at(Math.cos((i + 0.5) * (Math.PI / 3)) * 0.187, Math.sin((i + 0.5) * (Math.PI / 3)) * 0.187, 0.012, 0, 0, (i + 0.5) * (Math.PI / 3) + HALF, () => k.lamp(0.19, 0.005, 0.004, ice, 'panel', { level: 0.9, body: s.dark }));
  });
  // ---- outside: four arms that come round it, each to its gun
  if (own) k.outer(() => own.outside(k, s));
  else k.outer(() => {
    k.both(e => {
      for (const q of [1, -1]) {
        const w = q > 0 ? 1 : 1.08;
        limb(k, [[0.95, q * 0.75, 0.9], [1.75, q * 1.5 * w, 1.0], [2.35, q * 2.1 * w, 0.0], [2.45, q * 2.2 * w, -1.8], [2.3, q * 2.05 * w, -3.6]].map(p => m(e, p)), [0.16, 0.24, 0.27, 0.17, 0.05], s.hull, { seg: 6, flat: 0.45, to: [0, 0, -1] });
        pod(k, e * 2.27, q * 2.03 * w, -4.2, [[0.02, 0], [0.05, 0.02], [0.05, 0.6], [0.09, 0.7], [0.09, 1.3]], s.gun, 6);
      }
    });
  });
}

// ---------------------------------------------------------------- the old hands' fighter

// Preybird, MorningStar: hulls built to hold air when everything else has gone, sold off, bought back and still flying. Thick
// round-cornered ports, canvas quilting gone shiny where backs have rubbed it, plates over old holes, and a hand pump for
// the day the good one stops.
export function veteran(k, own = null) {
  const s = materials({ shell: 0x5c5f5c, frame: 0x71746f, tub: 0x3b3d3b, trim: 0xb06a1c, hull: 0x8b8b84, mark: 0x6a5232, floor: 0x4a4b48, leather: 0x4b3a28, roll: 0x3b372d, web: 0x8d8262, face: '#292b2a', ink: '#d3cdb6', lit: { on: 0xff9a2e, good: 0x46d69a, cool: 0x7fc8d8 }, ...own?.tint }),
    canvas = soft(own?.canvas || 0x6b6450, 0.78),
    slag = bare(0x77736a, 0.46),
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
    sill = own ? own.frame(k, s) : [at.a, at.A, at.b, at.c],
    m = (e, p) => [e * p[0], p[1], p[2]];
  if (!own) {
    cage(k, s, at, {
      skins: [[['a', 'A', 'D', 'T'], s.shell], [['b', 'c', 'v', 'u'], s.tub], [['-T', 'T', 'M', '-M'], s.shell], [['T', 'D', 'M'], s.shell], [['D', 'u', 'N', 'M'], s.shell], [['-N', 'N', 'v', '-v'], s.tub], [['u', 'v', 'N'], s.tub], [['-c', 'c', 'v', '-v'], s.tub]]
    });
    const F = [m(-1, at.a), at.a, at.T, m(-1, at.T)];
    port(k, s, F, 0.13, { w: 0.066, h: 0.075, bolts: 0.07, n: 10 });
    port(k, s, [m(-1, at.M), at.M, at.N, m(-1, at.N)], 0.08, { w: 0.05, h: 0.05, bolts: 0.09, n: 8 });
    k.both(e => {
      port(k, s, [at.A, at.b, at.u, at.D].map(p => m(e, p)), 0.1, { w: 0.06, h: 0.065, bolts: 0.07, n: 9 });
      limb(k, sill.map(p => m(e, p)), [0.024, 0.026, 0.026, 0.026], s.frame, { flat: 1, seg: 10, to: [0, -0.1, 0] });
      // a shutter over each side port, hinged up out of the way on its two arms: what it is for is painted under it
      const roof = (q, t) => lerp(lerp(at.D, at.u, t), lerp(at.M, at.N, t), q);
      k.on(flip(e, [roof(0.24, 0.16), roof(0.24, 0.84), roof(0.7, 0.84), roof(0.7, 0.16)]), (kit, W, H) => {
        k.at(0, 0, 0.016, () => k.box(W, H, 0.012, s.frame, 0.003));
        for (const x of [-0.33, 0.33]) {
          k.at(x * W, -H / 2 - 0.013, 0.012, 0, 0, HALF, () => k.cyl(0.011, 0.011, 0.05, s.gun, 18));
          k.at(x * W, -H * 0.225 - 0.006, 0.0235, () => k.box(0.02, H * 0.55 + 0.014, 0.005, s.steel, 0.0015));
        }
      });
    });
  }
  const kit = {
    sill,
    lip: { line: [[0, -0.0735], [0.2, -0.0735], [0.246, -0.077], [0.268, -0.0885]], thick: 0.046, tall: 0.02, m: s.roll, roll: canvas, r: 0.009, socket: 0.588, drop: 0.036 },
    plate: { line: [[-0.255, -0.238], [0.255, -0.238], [0.281, -0.228], [0.293, -0.203], [0.293, -0.12], [0.281, -0.0955], [0.255, -0.0865], [-0.255, -0.0865], [-0.281, -0.0955], [-0.293, -0.12], [-0.293, -0.203], [-0.281, -0.228]], m: patch, deep: 0.06 },
    warn: { y: -0.0832, z: -0.4825, w: 0.048, step: 0.054, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    face: { row: [[4, 'toggles', [['MAIN', 1], ['PUMP', 1], ['VENT', 0], ['LTS', 1]]], [3, 'guards', '', ['ARM', 'ION']], [3, 'studs', [['GUNS', 'on', 'panel'], ['ALT', 'cool', 'alt'], ['TAIL', 'good', 'panel']]]] },
    left: [
      [3.2, [[1, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL'], ['thrust', 'good', 'DRV']]], [1.1, 'dials', '', [['CORE', 0.62]]]]],
      [2.4, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]]
    ],
    right: [
      [2.4, [[1, 'arms', 'ORDNANCE', { cols: 6 }]]],
      [2.6, [[1, 'dials', '', [['L', 0.7], ['R', 0.66]]]]],
      [1.6, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
    ],
    cheeks: { x: 0.354, w: 0.148, h: 0.162, cut: [[-0.06, -0.092], [0.06, -0.092], [0.079, -0.085], [0.086, -0.066], [0.086, 0.066], [0.079, 0.085], [0.06, 0.092], [-0.06, 0.092], [-0.079, 0.085], [-0.086, 0.066], [-0.086, -0.066], [-0.079, -0.085]] },
    look: { x: -0.294, m: s.shell, trim: canvas, arm: [[-0.255, -0.035, -0.575], [-0.36, -0.07, -0.63], [-0.5, -0.1, -0.72]], armR: 0.012, grips: true },
    floor: { lean: 0.02, top: s.shell, knee: 0.022 },
    rib: { zs: [-0.62], w: 0.045, d: 0.026 },
    shelves: { x: 0.375, w: 0.19 },
    onLeft: [
      [-0.43, 0.2, [[2, [[1, 'text', 'CABIN PRESSURE', 0.66]]], [5, [[1, 'dials', '', [['NOW', 0.72], ['LOSS', 0.12]]]]]]],
      [-0.18, 0.25, [[1, [[1.3, 'lever', 'THROTTLE', 'throttle', ['FULL', 'IDLE'], KNOBS.twin(s), { long: 0.1, wide: 0.056 }], [1, 'knob', 'MIX', 7]]]]],
      [0.09, 0.2, [[2.2, [[1, 'speaker', 'SQUADRON'], [1, 'knob', 'CH']]], [1.8, [[1, 'signs', [['TALK', 'good', 'comms'], ['HOLD', 'on', 'panel']]]]]]],
      [0.33, 0.2, [[1, [[1, 'breakers', 'PULL TO CUT', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']]]]]]
    ],
    onRight: [
      [-0.43, 0.2, [[1, [[1, 'guards', 'ORDNANCE', ['ARM', 'SAFE']], [1, 'knob', 'RANGE', 6]]]]],
      [-0.18, 0.25, [[2.6, [[1, 'readout', 'NAV', 'good', 5]]], [2.4, [[1, 'keys', '', ['www', 'wwa']], [1, 'card', 'CHART', '#7d5a2a']]]]],
      [0.09, 0.2, [[2, [[1, 'socket', 'SUIT  VOICE', 2]]], [2, [[1, 'toggles', [['O2', 1], ['WARM', 1], ['FAN', 0]]]]]]],
      [0.33, 0.2, [[1, [[1, 'vent', '']]]], { dots: 12 }]
    ],
    skirts: [['CELL', 'AIR', 'PUMP'], ['TOOLS', 'AIR', 'KIT']],
    sit: { wide: 0.45, ribs: 5, head: 0.0 }
  };
  onePilot(k, s, { ...kit, ...own?.dash?.(s) });
  k.both(e => {
    // quilting: under the ports, and up the walls behind the shoulder
    quilt(k, s, flip(e, [[0.641, -0.3, -0.29], [0.668, -0.3, 0.47], [0.632, -0.085, 0.47], [0.641, -0.095, -0.29]]), 7, 2, { m: canvas, d: 0.026, fine: 8 });
    quilt(k, s, flip(e, [[0.64, 0.01, 0.07], [0.62, 0.01, 0.45], [0.505, 0.45, 0.45], [0.535, 0.45, 0.07]]), 3, 4, { m: canvas, d: 0.026, fine: 8 });
    k.at(e * 0.6, 0.12, 0.05, 0, 0, e * 0.24, () => k.at(0, 0, 0, 0, -e * HALF, HALF, () => k.grab(0.2, 0.038, 0.009, s.steel, s.gun)));
    armRest(k, s, e * 0.625, -0.165, 0.16, 0.34);
    loom(k, s, [[e * 0.45, -0.26, -0.92], [e * 0.55, -0.275, -0.66], [e * 0.622, -0.285, -0.2], [e * 0.618, -0.28, 0.1], [e * 0.614, -0.275, 0.47]], [[0.01, brass], [0.0065, s.rubber], [0.0065, s.trim]], [0.25, 0.5, 0.75]);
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
  if (!own) {
    // a plate over a hole that let him down once, and the date it did
    const side = (u, v) => lerp(lerp(at.a, at.A, u), lerp(at.T, at.D, u), v),
      wallAt = (e, u, v, h, fn) => k.on(flip(e, [side(u - 0.1, v - h), side(u + 0.1, v - h), side(u + 0.1, v + h), side(u - 0.1, v + h)]), fn);
    // (the wall narrows upward and leans: what is screwed to it stands level with the ports beside it)
    const plateOn = (w, h, mm) => k.at(0, 0, 0.003, 0, 0, -0.3, () => {
      k.box(w, h, 0.007, mm, 0.0025);
      for (const [x, y] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) k.at(x * (w / 2 - 0.012), y * (h / 2 - 0.012), 0.0035, () => k.bolt(0.0045, slag));
    });
    wallAt(1, 0.5, 0.42, 0.1, () => plateOn(0.12, 0.16, patch));
    wallAt(-1, 0.5, 0.58, 0.1, () => k.at(0, 0, 0.012, 0, 0, 0.36, () => board(k, s, 0.1, 0.15, [[2, [[1, 'text', 'EJECT HATCH', 0.7]]], [3, [[1, 'guards', '', ['']]]], [1.6, [[1, 'signs', [['SHUT', 'good', 'panel']], 1]]]], { dots: 20, body: 0.018 })));
    // how many, in chalk, where only he sees it
    k.at(0, 0.5065, -0.575, HALF - 0.26, 0, 0, () => k.at(0, 0, 0.002, () => k.panel(0.3, 0.07, p => {
      p.face('#4d504d').worn(15, 3.5, 6, 12);
      for (let g = 0; g < 4; g++) {
        const x = 3.6 + g * 6.4,
          n = g === 3 ? 2 : 4;
        for (let i = 0; i < n; i++) p.line([[x + i * 1.0, 1.7], [x + 0.25 + i * 1.0, 5.2]], 0.24, { color: '#cfc9b4', high: 0.05, rough: 0.9 });
        if (n === 4) p.line([[x - 0.7, 2.3], [x + 4.1, 4.7]], 0.24, { color: '#cfc9b4', high: 0.05, rough: 0.9 });
      }
    }, s.gun, { dots: 20 })));
  }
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
  mask(k, s, [0.32, -0.315, 0.185], 0.57, 0.32);
  // his mug, in the ring he made for it out of a hose clip
  k.at(-0.545, -0.286, 0.27, () => {
    k.lathe([[0.0, -0.03], [0.026, -0.03], [0.028, 0.026], [0.031, 0.03], [0.0265, 0.028], [0.024, -0.024], [0, -0.025]], brass, { seg: 20, sharp: 0.6 });
    k.at(0, 0.0, 0, () => k.torus(0.03, 0.004, s.gun, { seg: 20, tube: 6 }));
    k.tube([[0.028, 0.018, 0], [0.047, 0.012, 0], [0.047, -0.012, 0], [0.027, -0.018, 0]], 0.0035, patch);
  });
  // ---- outside: a blunt nose of plate, no two the same shade, an engine under each shoulder
  if (own) k.outer(() => own.outside(k, s));
  else k.outer(() => {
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
export function hutt(k, own = null) {
  const s = materials({ shell: 0x5d6238, frame: 0x6a5a34, tub: 0x33331f, trim: 0x9a5a1e, hull: 0x77804a, mark: 0xa8a03a, floor: 0x4a4632, leather: 0x4a2430, roll: 0x2f1a20, web: 0x8a7440, face: '#25251a', ink: '#dcd3a0', lit: { on: 0xffa428, good: 0xa8e04a, cool: 0x7fd8b0 }, ...own?.tint }),
    bronze = own?.cast || bare(0x8a6432, 0.36),
    worn = own?.worn || bare(0xb58a48, 0.24),
    plum = own?.pads || soft(0x3a1a28, 0.7),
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
    sill = own ? own.frame(k, s) : [at.a, at.b, at.c],
    to = [0, 0.05, -0.1],
    m = (e, p) => [e * p[0], p[1], p[2]],
    curl = (x, y, r, t0, turns, w, mm, z = 0) => limb(k, Array.from({ length: 12 }, (_, i) => {
      const f = i / 11,
        a = t0 + turns * f * Math.PI * 2,
        q = r * (1 - f * 0.78);
      return [x + Math.cos(a) * q, y + Math.sin(a) * q, z + f * w * 0.5];
    }), Array.from({ length: 12 }, (_, i) => w * (0.55 + 0.45 * Math.sin((i / 11) * Math.PI))), mm, { seg: 7, steps: 2, flat: 0.8, to: [x, y, 9] });
  if (!own) {
    cage(k, s, at, {
      panes: [['-a', 'a', 'T', '-T'], ['a', 'b', 'T'], ['-T', 'T', 'u', '-u']],
      skins: [[['b', 'c', 'v', 'u'], s.shell], [['b', 'u', 'T'], s.shell], [['-u', 'u', 'v', '-v'], s.tub], [['-c', 'c', 'v', '-v'], s.tub]]
    });
    k.both(e => {
      const l = (...p) => p.map(q => m(e, q));
      // the castings: fat at the foot, ringed like a finger, and turned over at the top into the brow
      limb(k, l([0.47, -0.3, -1.1], at.a, [0.425, 0.06, -0.9], [0.375, 0.27, -0.745], at.T), [0.05, 0.034, 0.022, 0.021, 0.03], bronze, { flat: 1.2, to });
      if (e > 0) limb(k, [[-0.375, 0.27, -0.745], m(-1, at.T), [-0.2, 0.52, -0.56], [0, 0.545, -0.55], [0.2, 0.52, -0.56], at.T, [0.375, 0.27, -0.745]], [0.021, 0.03, 0.046, 0.055, 0.046, 0.03, 0.021], bronze, { flat: 1.2, to });
      limb(k, l([0.665, -0.345, -0.12], at.b, [0.497, 0.18, -0.373], at.T), [0.05, 0.036, 0.022, 0.026], bronze, { flat: 1.2, to });
      limb(k, l(at.T, [0.36, 0.5, -0.32], at.u, at.v), [0.03, 0.024, 0.028, 0.03], bronze, { flat: 1.1, to });
      if (e > 0) limb(k, [m(-1, at.u), [-0.18, 0.545, -0.02], [0.18, 0.545, -0.02], at.u], [0.028, 0.024, 0.024, 0.028], bronze, { flat: 1.1, to });
      limb(k, l([0.36, -0.16, -1.09], at.a, [0.565, -0.115, -0.58], at.b, at.c), [0.024, 0.032, 0.026, 0.036, 0.03], bronze, { flat: 1, to: [0, -0.1, 0] });
      // (they sit where the casting is thinnest, square to it there: it is bent, and rings threaded on a straight line from
      // its foot to its head hang beside it)
      for (const [A, M, B, f] of [[at.a, [0.425, 0.06, -0.9], [0.375, 0.27, -0.745], -0.06], [at.a, [0.425, 0.06, -0.9], [0.375, 0.27, -0.745], 0.06], [at.b, [0.497, 0.18, -0.373], at.T, -0.05], [at.b, [0.497, 0.18, -0.373], at.T, 0.05]]) {
        const d = m(e, B.map((v, i) => v - A[i])),
          p = m(e, M).map((v, i) => v + f * d[i]),
          r = 0.0265;
        k.at(...p, 0, Math.atan2(d[0], d[2]), 0, () => k.at(0, 0, 0, HALF - Math.asin(d[1] / Math.hypot(...d)), 0, 0, () => k.torus(r, 0.0055, worn, { seg: 44, tube: 10 })));
      }
      // cheap plate under it all: seams lapped and riveted, not one of them hidden
      const row = (p, q, n, f) => k.bolts(p, q, n, 0.0048, s.steel, f);
      k.at(e * 0.501, 0.235, 0.07, 0, 0, e * 0.43, () => k.box(0.012, 0.5, 0.06, s.frame, 0.002));
      row([e * 0.59, 0.03, 0.052], [e * 0.4, 0.44, 0.052], 8, [-e, 0.4, 0]);
      row([e * 0.59, 0.03, 0.088], [e * 0.4, 0.44, 0.088], 8, [-e, 0.4, 0]);
      // cushions, buttoned with his bronze, wherever an elbow or a shoulder might land
      quilt(k, s, flip(e, [[0.68, -0.29, -0.1], [0.665, -0.29, 0.47], [0.632, -0.09, 0.47], [0.65, -0.12, -0.1]]), 5, 2, { gap: -0.004, m: plum, stud: worn, d: 0.03, puff: 0.7, fine: 8 });
      quilt(k, s, flip(e, [[0.598, 0.005, 0.13], [0.592, 0.005, 0.47], [0.4, 0.44, 0.47], [0.405, 0.44, 0.13]]), 3, 4, { gap: -0.004, m: plum, stud: worn, d: 0.028, puff: 0.7, fine: 8 });
    });
  }
  onePilot(k, s, {
    sill,
    lip: { line: [[0, -0.0705], [0.09, -0.0735], [0.18, -0.0805], [0.264, -0.0895]], thick: 0.05, tall: 0.016, m: s.roll, roll: bronze, r: 0.007 },
    // cast in one: broad at the shoulders, a belly under it
    plate: { line: [[-0.09, -0.262], [0.09, -0.262], [0.2, -0.246], [0.275, -0.232], [0.318, -0.19], [0.318, -0.13], [0.275, -0.0895], [0.2, -0.0865], [-0.2, -0.0865], [-0.275, -0.0895], [-0.318, -0.13], [-0.318, -0.19], [-0.275, -0.232], [-0.2, -0.246]], m: bronze, deep: 0.06 },
    warn: { split: 0.05, step: 0.052, y: -0.0823, z: -0.4785, w: 0.048, m: worn, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    face: { rowY: -0.271, rowW: 0.44, row: [[3, 'toggles', [['GO', 1], ['PUMP', 1], ['LTS', 0]]], [2, 'guards', '', ['ORDNANCE']], [3, 'studs', [['GUNS', 'on', 'panel'], ['ALT', 'cool', 'alt'], ['HAIL', 'good', 'comms']]]] },
    bezel: { m: worn },
    left: [
      [2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]],
      [2.7, [[1, 'dials', 'BURNERS', [['L', 0.62], ['R', 0.7], ['MIX', 0.45]]]]],
      [2.5, [[1, 'toggles', [['STARTER', 1], ['CROSS', 0], ['DRAIN', 0]]]]]
    ],
    right: [
      [2.8, [[1, 'arms', 'ORDNANCE', { cols: 3, round: true }]]],
      [2.5, [[1, 'dials', '', [['FUEL', 0.55], ['CELL', 0.9]]]]],
      [1.5, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
    ],
    cheeks: { x: 0.36, w: 0.142, h: 0.158, m: bronze, cut: [[-0.05, -0.1], [0.05, -0.1], [0.088, -0.07], [0.096, 0], [0.088, 0.07], [0.05, 0.1], [-0.05, 0.1], [-0.082, 0.07], [-0.086, 0], [-0.082, -0.07]] },
    look: { round: true, x: -0.292, m: bronze, trim: worn },
    floor: { lean: 0.02, top: s.shell, lip: bronze },
    rib: { zs: [-0.62, -0.36], m: s.frame },
    shelves: { x: 0.37, w: 0.19 },
    onLeft: [
      [-0.43, 0.2, [[1, [[1, 'dials', 'ENGINE', [['HOT', 0.66], ['OIL', 0.4]]]]]]],
      [-0.18, 0.25, [[1, [[1.4, 'lever', 'SPEED', 'throttle', ['FAST', 'SLOW'], KNOBS.ball({ ...s, trim: jade }), { long: 0.095, wide: 0.056 }], [1, 'knob', 'FEED', 6]]]]],
      [0.09, 0.2, [[2.2, [[1, 'speaker', 'KAJIDIC']]], [1.8, [[1, 'signs', [['CALL', 'good', 'comms']], 1]]]]],
      [0.33, 0.2, [[1, [[1, 'breakers', '', ['1', '2', '3', '4', '5', '6', '7', '8']]]]]]
    ],
    onRight: [
      [-0.43, 0.2, [[1, [[1, 'guards', 'ORDNANCE', ['ARM', 'DUMP']]]]]],
      [-0.18, 0.25, [[2, [[1, 'text', 'GOVERNOR', 0.8]]], [5, [[1, 'blank'], [1, 'knob', 'LIMIT', 5]]]]],
      [0.09, 0.2, [[2, [[1, 'socket', 'MASK', 2]]], [2, [[1, 'toggles', [['AIR', 1], ['COOL', 1]]]]]]],
      [0.33, 0.2, [[1, [[1, 'vent', '']]]], { dots: 12 }]
    ],
    sit: { wide: 0.46, ribs: 4, head: 0.02 },
    ...own?.desk?.(s, { bronze, worn, jade, plum })
  });
  const FLARE = { green: paint(0x1c2f25, 0.75), red: paint(0x45251a, 0.75), band: paint(0x564e3b, 0.88) };
  // flares in their clips, by the hand that would light one: green for his friends, red for everybody else
  const clips = own?.clips || -0.03;
  if (!own?.plain) k.both(e => {
    for (let i = 0; i < 4; i++) k.at(e * 0.575, 0.075, clips - 0.045 + i * 0.03, 0, 0, e * 0.43, () => {
      k.cyl(0.0105, 0.0105, 0.12, i % 2 ? FLARE.green : FLARE.red, 26);
      // (the maker's band round each, rubbed brown by the clip)
      k.at(0, 0.012 + 0.005 * (i % 3), 0, () => k.cyl(0.0108, 0.0108, 0.026, FLARE.band, 26));
      k.at(0, 0.064, 0, () => k.cyl(0.0085, 0.0105, 0.012, worn, 26));
    });
    for (const y of [0.045, 0.105]) k.at(e * (0.594 - (y - 0.045) * 0.46), y, clips, 0, 0, e * 0.43, () => (k.box(0.012, 0.012, 0.125, s.gun, 0.002), k.both(q => k.at(e * 0.032, 0, q * 0.05, () => k.box(0.06, 0.009, 0.014, s.gun, 0.002)))));
  });
  // the seal: a bronze strap over the governor's knob, wire through its hasp and a slug of lead on the wire
  k.at(0.41, -0.298, -0.185, () => {
    k.beam([[0, 0, 0.062], [0, 0.03, 0.045], [0, 0.034, 0], [0, 0.03, -0.045], [0, 0, -0.062]], 0.016, 0.004, worn, { to: [0, -9, 0], r: 0.001 });
    k.tube([[0.004, 0.0, 0.066], [0.02, 0.018, 0.07], [0.03, 0.0, 0.074], [0.016, -0.002, 0.078]], 0.0016, s.steel);
    k.at(0.022, 0.0, 0.082, () => k.lathe([[0, -0.005], [0.011, -0.004], [0.012, 0.003], [0, 0.005]], lead, { seg: 14, sharp: 0.4 }));
  });
  // his sign, in the brow, or wherever this hull has room for it: a ring, an eye with a slit in it, and a tail that curls both ways
  k.at(...(own?.sign || [0, 0.503, -0.508, 0.78]), 0, 0, () => {
    k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0, 0.012], [0.056, 0.012], [0.066, 0.008], [0.07, -0.006], [0.0, -0.012]].reverse(), bronze, { seg: 56, sharp: 0.6 }));
    k.at(0, 0, 0.012, HALF, 0, 0, () => k.torus(0.058, 0.0045, worn, { seg: 56, tube: 8 }));
    k.at(0, 0.004, 0.012, () => k.ball(0.021, jade, { seg: 20 }));
    k.at(0, 0.004, 0.0335, () => k.lamp(0.0045, 0.026, 0.002, s.lit.on, 'panel', { level: 1.6 }));
    curl(0.031, -0.016, 0.022, 1.9, 0.9, 0.0055, worn, 0.014);
    k.at(0, 0, 0, 0, 0, 0, () => curl(-0.031, -0.016, 0.022, Math.PI - 1.9, -0.9, 0.0055, worn, 0.014));
  });
  // the same tail, larger, cast on the housings' lower corners, where another yard would have put a bolt
  if (!own?.plain) k.both(e => k.at(e * 0.283, -0.158, -0.516, () => curl(0, 0, 0.026, e > 0 ? 2.6 : 0.5, e * 1.1, 0.0052, worn, 0.002)));
  k.both(e => {
    armRest(k, s, e * 0.628, -0.17, 0.0, 0.3, { m: plum });
    loom(k, s, [[e * 0.44, -0.26, -0.9], [e * 0.56, -0.28, -0.55], [e * 0.655, -0.295, -0.11]], [[0.008, s.rubber], [0.006, s.trim], [0.006, lead]], [0.3, 0.7]);
    k.at(e * 0.657, -0.296, -0.1, () => k.box(0.04, 0.062, 0.032, s.gun, 0.004));
    latch(k, s, e * 0.625, -0.05, 0.03, { m: worn });
  });
  // his tag, on the chain of the key that starts it
  k.at(0.22, -0.29, -0.492, () => {
    for (let i = 0; i < 6; i++) k.at(0, -i * 0.0085, 0.002, 0, i % 2 ? HALF : 0, 0, () => k.at(0, 0, 0, HALF, 0, 0, () => k.torus(0.0048, 0.0011, worn, { seg: 10, tube: 5 })));
    k.at(0, -0.0635, 0.002, () => k.box(0.03, 0.034, 0.004, worn, 0.0015));
    k.at(0, -0.064, 0.005, HALF, 0, 0, () => k.torus(0.009, 0.0016, bronze, { seg: 16, tube: 6 }));
  });
  bottle(k, s, 0.5, -0.24, 0.42, jade, { r: 0.045, h: 0.24 });
  mask(k, s, [-0.315, -0.305, 0.1], -0.58, 0.3);
  // behind: plate, his cushions again, and the panel he does not want opened
  quilt(k, s, [[0.6, -0.03, 0.478], [-0.6, -0.03, 0.478], [-0.37, 0.48, 0.478], [0.37, 0.48, 0.478]], 7, 4, { gap: -0.004, m: plum, stud: worn, d: 0.026, puff: 0.7, fine: 8 });
  // ---- outside: a long nose like a snout, green with a yellow blaze, wings that come forward of it on either side
  if (own) k.outer(() => own.outside(k, s));
  else k.outer(() => {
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
// `own`: a later boat of the same yard: `at`, corners that differ, `long`, glass over most of its side and on over the pilot's
// head, `racks`, where its tubes are and how many ([x, y, z, wide, tall, long, across, up]).
export function gunboat(k, own = null) {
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
      R: [0.36, 0.62, 0.49],
      ...own?.at
    },
    long = own?.long,
    sill = [at.a, at.b, at.c],
    m = (e, p) => [e * p[0], p[1], p[2]],
    P = (f, g) => lerp(lerp(at.a, at.b, f), lerp(at.T, at.B, f), g);
  // a slab `d` thick over the four corners, in front of the wall, with its bolts
  const armour = (e, quad, d, mm, bolt = true) => k.on(flip(e, quad), (kit, W, H) => {
    k.at(0, 0, d / 2, () => k.box(W, H, d, mm, 0.007));
    if (bolt) for (const x of [-1, 1]) for (const y of [-1, 1]) k.at(x * (W / 2 - 0.024), y * (H / 2 - 0.024), d, HALF, 0, 0, () => k.cyl(0.0105, 0.0105, 0.009, raw, 6, 0.0015));
  });
  const [f0, f1, g0, g1] = long ? [0.1, 0.92, 0.13, 0.86] : [0.2, 0.92, 0.3, 0.7];
  Object.assign(at, { p: P(f0, g0), q: P(f1, g0), r: P(f1, g1), t: P(f0, g1) });
  cage(k, s, at, {
    bars: [
      [['a', 'T'], 0.05, 0.11, { bolts: 0.11, r: 0.01 }],
      [['-T', 'T'], 0.055, 0.1, { bolts: 0.11, r: 0.01 }],
      [['-a', 'a'], 0.05, 0.05, { bolts: 0 }],
      [['T', 'H'], 0.05, 0.08, { bolts: 0.1, r: 0.01 }],
      [['-H', 'H'], 0.06, 0.08, { bolts: 0.1, r: 0.01 }],
      [['a', 'b', 'c'], 0.07, 0.07, { gasket: false, bolts: 0.14, r: 0.01 }],
      [['p', 'q', 'r', 't'], 0.032, 0.1, { closed: true, square: true, bolts: 0, r: 0.008 }],
      [['T', 'B', 'C'], 0.06, 0.07, { gasket: false, bolts: 0.13, r: 0.01 }],
      [['b', 'B'], 0.07, 0.07, { gasket: false, bolts: 0.12, r: 0.01 }]
    ],
    panes: [['-a', 'a', 'T', '-T'], ['-T', 'T', 'H', '-H'], ['p', 'q', 'r', 't']],
    skins: [[['a', 'b', 'q', 'p'], s.tub], [['t', 'r', 'B', 'T'], s.tub], [['a', 'p', 't', 'T'], s.tub], [['q', 'b', 'B', 'r'], s.tub], [['b', 'c', 'C', 'B'], s.tub], [['T', 'B', 'H'], s.shell], [['H', 'B', 'C', 'R'], s.tub], [['-H', 'H', 'R', '-R'], s.tub], [['-c', 'c', 'C', '-C'], s.tub], [['-C', 'C', 'R', '-R'], s.tub]]
  });
  // the beam down the middle of the upper glass, as on the hull
  if (!long) framed(k, s, [[0, 0.4, -0.765], [0, 0.585, -0.446]], { w: 0.04, h: 0.08, bolts: 0.09 });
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
    if (!long) k.on(flip(e, [P(0.24, 0.745), P(0.9, 0.745), P(0.9, 0.95), P(0.24, 0.95)]), (kit, w, h) => {
      k.at(0, 0, 0.045, () => k.box(w, h, 0.03, s.trim, 0.006));
      k.at(0, 0, 0.062, () => k.grab(0.12, 0.03, 0.007, raw, s.gun));
    });
    // the two screws it runs down on, one each side of the glass, a nut at both ends
    if (!long) k.on(flip(e, [P(0.13, 0.27), P(0.985, 0.27), P(0.985, 0.95), P(0.13, 0.95)]), (kit, w, h) => {
      for (const x of [-0.5, 0.5]) {
        k.at(x * w, 0, 0.058, () => k.cyl(0.007, 0.007, h, raw, 10));
        for (const y of [-0.5, 0.5]) k.at(x * w, y * h, 0.034, () => k.box(0.034, 0.03, 0.062, s.gun, 0.004));
      }
      k.at(0, 0.36 * h, 0.05, () => k.box(w, 0.022, 0.014, raw, 0.003));
    });
    // steps let into the side, for boots
    for (const y of [-0.5, -0.66]) k.at(e * 0.262, y, 0.2, 0, -e * HALF, 0, () => k.grab(0.16, 0.03, 0.008, s.trim, s.gun));
  });
  onePilot(k, s, {
    sill,
    // a turret's mantlet: square shoulders, a step down to the middle
    lip: { line: [[0, -0.0805], [0.084, -0.0805], [0.09, -0.071], [0.252, -0.071], [0.266, -0.083]], thick: 0.044, tall: 0.018, m: s.shell, roll: slabs, r: 0.003 },
    plate: { line: [[-0.268, -0.246], [0.268, -0.246], [0.304, -0.21], [0.304, -0.0865], [-0.304, -0.0865], [-0.304, -0.21]], m: s.shell, deep: 0.08, r: 0.004 },
    warn: { split: 0.091, step: 0.053, y: -0.081, z: -0.4745, w: 0.049, h: 0.0135, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    face: { rowY: -0.268, rowW: 0.52, row: [[4, 'toggles', [['MAIN', 1], ['PUMP', 1], ['TRIM', 0], ['LTS', 1]]], [3, 'guards', '', ['SAFE', 'ARM']], [3, 'studs', [['LASER', 'on', 'panel'], ['ALT', 'cool', 'alt'], ['BEAM', 'on', 'panel']]]] },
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
    loom(k, s, [[e * 0.5, -0.265, -0.92], [e * 0.605, -0.285, -0.5], [e * 0.652, -0.262, -0.25], [e * 0.655, -0.186, -0.06]], [[0.011, s.rubber, true], [0.008, s.trim], [0.008, s.rubber]], [0.25, 0.55]);
  });
  // the crown: plate laid in strips, each lapped over the one ahead of it, and the main cable under its guard
  k.both(e => {
    (long ? [[-0.16, -0.03]] : [[-0.36, -0.2], [-0.185, -0.03]]).forEach(([p, q], i) => k.at(e * 0.17, 0.592, (p + q) / 2, HALF - 0.02, 0, 0, () => {
      k.box(0.3, q - p, 0.03, i ? s.shell : slabs, 0.006);
      for (const x of [-0.12, 0.12]) for (const y of [-0.05, 0.05]) k.at(x, y, 0.015, HALF, 0, 0, () => k.cyl(0.0095, 0.0095, 0.009, raw, 6, 0.0015));
    }));
    loom(k, s, [...(long ? [[e * 0.35, 0.665, -0.17], [e * 0.355, 0.572, -0.12], [e * 0.36, 0.565, 0]] : [[e * 0.34, 0.665, -0.36], [e * 0.35, 0.57, -0.3], [e * 0.36, 0.565, -0.1]]), [e * 0.37, 0.56, 0.46]], [[0.009, s.trim], [0.009, s.rubber]], [0.2, 0.5, 0.8]);
    armour(e, long ? [[0.598, 0.448, 0.46], [0.598, 0.435, -0.1], [0.4, 0.588, -0.14], [0.4, 0.6, 0.46]] : [[0.598, 0.448, 0.46], [0.598, 0.425, -0.3], [0.4, 0.585, -0.38], [0.4, 0.6, 0.46]], 0.02, slabs);
  });
  // overhead: the hatch with its counterweight, and the lamp in its cage
  k.at(0, 0.588, 0.06, HALF + 0.0575, 0, 0, () => {
    k.prism([[-0.25, -0.2], [0.25, -0.2], [0.27, -0.18], [0.27, 0.18], [0.25, 0.2], [-0.25, 0.2], [-0.27, 0.18], [-0.27, -0.18]], 0.03, s.shell, 0.006);
    for (const x of [-0.22, 0.22]) for (const y of [-0.13, 0, 0.13]) k.at(x, y, 0.003, HALF, 0, 0, () => k.cyl(0.013, 0.013, 0.014, raw, 6, 0.0015));
    k.at(0, 0.1, 0.0, () => k.grab(0.2, 0.045, 0.011, s.trim, s.gun));
    k.at(0, -0.032, 0.004, () => board(k, s, 0.24, 0.1, [[1, [[1, 'guards', '', ['BLOW']], [1.4, 'signs', [['SEALED', 'good', 'panel'], ['DECK', 'on', 'open']], 1]]]], { dots: 18, body: 0.01 }));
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
      const [x, y, z, w, h, l, nx, ny] = own?.racks || [1.62, -0.3, 0.9, 1.05, 0.72, 2.6, 3, 2];
      k.at(e * x, y, z, () => {
        k.box(w, h, l, s.hull, 0.05);
        k.at(0, 0, -l / 2 - 0.001, () => k.box(w - 0.11, h - 0.12, 0.02, s.gun, 0.01));
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) pod(k, (i - (nx - 1) / 2) * 0.31, (j - (ny - 1) / 2) * 0.29, -l / 2 - 0.04, [[0.02, 0.03], [0.105, 0.03], [0.108, 0.0], [0.13, 0.0], [0.13, 0.05]], raw, 18);
        k.at(0, h / 2 + 0.01, 0, () => k.box(0.12, 0.02, l - 0.2, s.mark, 0.004));
      });
      k.at(e * 2.1, -0.6, 0.8, 0, 0, -e * 0.22, () => slab(k, [[0, -0.9], [e * 4.4, 0.4], [e * 4.4, 1.6], [0, 1.6]], 0, 0.12, s.hull));
      pod(k, e * 1.6, -0.88, -2.3, [[0.02, 0], [0.05, 0.02], [0.05, 1.6], [0.1, 1.7], [0.1, 3]], s.gun, 12);
    });
  });
}

// ---------------------------------------------------------------- the leased fighter

// IRDA, T-wing, H-wing: built by firms, by the thousand, for whoever signs. One sheet of glass bent from ear to ear, shells
// moulded so a wet cloth cleans them, a counter on each thing that is charged for by the hour, and a slot for the licence.
export function corporate(k, own = null) {
  const s = materials({ shell: 0xa9aca8, frame: 0xbfc1bc, tub: 0x5d6468, trim: 0xc8641e, hull: 0xa85a3c, mark: 0xd8d4c8, floor: 0x565c60, leather: 0x2f4a4e, roll: 0x2a2f32, web: 0xc8641e, face: '#1d2a2e', ink: '#cfe6e2', gloss: 0.36, lit: { on: 0xffb040, good: 0x46e0c0, cool: 0x5ad0e8 }, ...own?.tint }),
    white = paint(own?.moulding ?? 0x9fa19a, own?.moulding ? 0.42 : 0.46),
    dark = paint(0x33393d, 0.42),
    teal = 0x35d8c0,
    A = [0, 0.33, 0.62, 0.92, 1.25, 1.6],
    low = A.map((a, i) => [Math.sin(a) * [1.12, 1.08, 0.98, 0.84, 0.74, 0.68][i], [-0.165, -0.16, -0.15, -0.13, -0.11, -0.09][i], -Math.cos(a) * [1.12, 1.08, 0.98, 0.84, 0.7, 0.6][i]]),
    top = A.map((a, i) => [Math.sin(a) * [0.8, 0.77, 0.7, 0.62, 0.57, 0.55][i], [0.4, 0.4, 0.395, 0.385, 0.375, 0.365][i], -Math.cos(a) * [0.8, 0.77, 0.7, 0.62, 0.55, 0.5][i]]),
    end = low[5],
    c = [0.66, -0.06, 0.49],
    v = [0.54, 0.37, 0.49],
    sill = own ? own.frame(k, s) : [low[2], low[3], low[4], end, c],
    m = (e, p) => [e * p[0], p[1], p[2]],
    whole = l => [...l.slice(1).reverse().map(p => m(-1, p)), ...l],
    to = [0, 0.05, 0];
  if (!own) {
    // the glass, in one piece as far as the eye can tell; two thin ribs stand inside it, where the shutter runs
    for (const e of [1, -1]) for (let i = 0; i < 5; i++) pane(k, m(e, low[i]), m(e, low[i + 1]), m(e, top[i + 1]), m(e, top[i]));
    const bow = l => limb(k, l, l.map(() => 0.02), white, { flat: 1.3, seg: 16, steps: 7, to });
    bow(whole(low));
    bow(whole(top));
    k.both(e => {
      limb(k, [low[2], lerp(low[2], top[2], 0.5).map((x, i) => x * (i === 1 ? 1 : 1.02)), top[2]].map(p => m(e, p)), [0.02, 0.0115, 0.017], white, { flat: 1.4, seg: 12, to });
      limb(k, [end, lerp(end, top[5], 0.5), top[5]].map(p => m(e, p)), [0.034, 0.028, 0.032], white, { flat: 1.2, seg: 12, to });
      limb(k, [end, [0.675, -0.075, 0.2], c].map(p => m(e, p)), [0.024, 0.026, 0.026], white, { flat: 1.2, seg: 12, to: [0, -0.1, 0] });
      // where one length of the frame is pushed into the next: a square collar round both, and a steel clip round the collar
      const unit = v => v.map(x => x / Math.hypot(...v)),
        cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const collar = (at, way, half, w, d) => {
        const o = m(e, at),
          y = unit(m(e, way)),
          x = unit(cross(y, o.map((v, i) => to[i] - v))),
          corner = (a, b) => o.map((v, i) => v + (x[i] * a * w) / 2 + y[i] * b * half);
        k.on([corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], () => {
          k.box(w, half * 2, d, dark, 0.005);
          k.box(w + 0.004, half * 0.5, d + 0.004, s.steel, 0.002);
        });
      };
      const less = (a, b) => a.map((v, i) => v - b[i]),
        mid = lerp(low[2], top[2], 0.5).map((x, i) => x * (i === 1 ? 1 : 1.02)),
        high = lerp(end, top[5], 0.5);
      collar(lerp(low[2], mid, 0.2), less(mid, low[2]), 0.016, 0.047, 0.064);
      // the post stands in a shoe that the rail runs through, so its round end is never seen
      collar(end, less(high, end), 0.05, 0.09, 0.104);
      collar(low[3], less(low[4], low[2]), 0.018, 0.05, 0.062);
      collar(lerp(end, [0.675, -0.075, 0.2], 0.32), less([0.675, -0.075, 0.2], end), 0.02, 0.061, 0.072);
      // the shell behind: one moulding from the glass back, a soft step pressed round it
      wall(k, [end, c, v, top[5]].map(p => m(e, p)), s.shell, to);
      const f = (z, t) => {
        const a = lerp(end, c, (z + 0.02) / 0.51),
          b = lerp(top[5], v, (z + 0.02) / 0.51);
        return lerp(a, b, t);
      };
      const step = rounded([f(0.09, 0.14), f(0.42, 0.14), f(0.42, 0.86), f(0.09, 0.86)], 0.07, 10).map(p => m(e, [p[0] - 0.004, p[1], p[2]]));
      k.beam(step, 0.02, 0.018, white, { closed: true, to: [0, 0.15, 0.25], r: 0.007 });
      strip(k, (e > 0 ? [f(0.13, 0.25), f(0.38, 0.25)] : [f(0.38, 0.25), f(0.13, 0.25)]).map(p => m(e, [p[0] - 0.012, p[1], p[2]])), 0.007, teal, { level: 1.1, body: dark });
      k.on(flip(e, [f(0.15, 0.34), f(0.36, 0.34), f(0.36, 0.78), f(0.15, 0.78)]), (kit, W, H) => k.at(0, 0, 0.012, () => board(k, s, W, H, e > 0 ? [
        [1.4, [[1, 'text', 'UNIT 4417', 0.9]]],
        [2.4, [[1, 'readout', 'HOURS FLOWN', 'good', 5]]],
        [1.6, [[1, 'signs', [['SERVICE', 'on', 'panel']], 1]]]
      ] : [
        [1.4, [[1, 'text', 'IN AN EMERGENCY', 0.7]]],
        [3, [[1, 'guards', '', ['CANOPY']], [1, 'guards', '', ['BEACON']]]]
      ], { dots: 20, body: 0.014, screws: false })));
    });
    // the roof and the back, moulded as one
    const R = [[0.36, 0.5, 0.0], [0.36, 0.5, 0.49]];
    for (let i = 0; i < 5; i++) k.both(e => wall(k, [top[i], top[i + 1], lerp(R[0], [0, 0.52, -0.05], 1 - (i + 1) / 5), lerp(R[0], [0, 0.52, -0.05], 1 - i / 5)].map(p => m(e, p)), s.shell, to));
    k.both(e => {
      wall(k, [top[5], v, R[1], R[0]].map(p => m(e, p)), s.shell, to);
      wall(k, [[0, 0.52, -0.05], [0, 0.52, -0.05], R[0], R[0]].map(p => m(e, p)), s.shell, to);
      wall(k, [[0, 0.52, -0.05], R[0], R[1], [0, 0.52, 0.49]].map(p => m(e, p)), s.shell, to);
      wall(k, [[0, -0.06, 0.49], c, v, [0, 0.37, 0.49]].map(p => m(e, p)), s.shell, to);
      wall(k, [[0, 0.37, 0.49], v, R[1], [0, 0.52, 0.49]].map(p => m(e, p)), s.shell, to);
    });
  }
  onePilot(k, s, {
    sill,
    lip: { line: [[0, -0.0745], [0.15, -0.0745], [0.22, -0.0765], [0.262, -0.0835], [0.268, -0.0925]], thick: 0.04, tall: 0.016, m: s.roll, roll: white, r: 0.0078, dip: 0.012 },
    // one moulding, its lower edge a smile, no fastening to be seen
    plate: { line: [[-0.13, -0.254], [0, -0.258], [0.13, -0.254], [0.22, -0.242], [0.27, -0.228], [0.296, -0.2], [0.3, -0.165], [0.294, -0.125], [0.275, -0.1], [0.24, -0.0865], [-0.24, -0.0865], [-0.275, -0.1], [-0.294, -0.125], [-0.3, -0.165], [-0.296, -0.2], [-0.27, -0.228], [-0.22, -0.242]], m: white, deep: 0.05, r: 0.0035 },
    warn: { y: -0.083, z: -0.4825, w: 0.056, step: 0.061, m: dark, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    face: { rowY: -0.266, rowW: 0.4, row: [[2, 'studs', [['START', 'good', 'power'], ['LIGHTS', 'on', 'panel']]], [2, 'studs', [['SEEKER', 'on', 'panel'], ['ALT', 'cool', 'alt']]], [2, 'studs', [['HAIL', 'good', 'comms'], [own ? 'RESCUE' : 'DISTRESS', 'bad', 'fire']]]] },
    bezel: { m: dark, bolts: false },
    left: null,
    right: null,
    look: { x: -0.296, m: white, trim: dark, arm: [[-0.255, -0.035, -0.575], [-0.36, -0.07, -0.62], [-0.52, -0.115, -0.72]], armR: 0.011 },
    floor: { lean: 0.0, top: own?.top ?? s.tub, lip: dark, side: s.shell },
    rib: null,
    shelves: { x: 0.375, w: 0.19 },
    onLeft: [
      [-0.38, 0.22, [[1, [[1, 'lever', 'THRUST', 'throttle', ['MAX', 'MIN'], KNOBS.block({ ...s, dark: white }), { long: 0.055, wide: 0.05, swing: 0.45, back: 0.035 }], [1, 'signs', [[own ? 'CRUISE' : 'CRUISE', 'good', 'panel'], ['BOOST', 'on', 'boost']], 1]]]]],
      [-0.09, 0.28, [[2, [[1, 'text', 'CHARGED', 0.8]]], [3, [[1, 'readout', 'FUEL USED', 'on', 4]]], [3, [[1, 'readout', 'SHOTS FIRED', 'on', 9]]]]],
      [0.25, 0.32, [[2, [[1, 'speaker', 'DISPATCH']]], [2, [[1, 'signs', [['LINE OPEN', 'good', 'comms']], 1]]], [2, [[1, 'breakers', '', ['1', '2', '3', '4', '5']]]]]]
    ],
    onRight: [
      [-0.38, 0.22, [[2.2, [[1, 'card', own ? 'ORDERS' : 'LICENSE', '#c8641e']]], [2, [[1, 'signs', [[own ? 'SEALED' : 'VALID', 'good', 'panel']], 1]]]]],
      [-0.09, 0.28, [[2.6, [[1, 'guards', 'ORDNANCE', ['ARM', 'DROP']]]], [2.4, [[1, 'readout', 'ROUTE', 'good', 6]]]]],
      [0.25, 0.32, [[2, [[1, 'socket', 'AIR  VOICE', 2]]], [2, [[1, 'toggles', [['AIR', 1], ['WARM', 0]]]]], [2, [[1, 'vent', '']]]]]
    ],
    fly: { make: () => {
      // one moulding for either hand
      limb(k, [[0, -0.075, 0], [0, -0.03, 0.004], [0, 0.02, -0.002], [0, 0.055, -0.016]], [0.018, 0.021, 0.019, 0.022], dark, { seg: 14, flat: 1.25, close: 'roll' });
      k.at(0, 0.074, -0.006, -0.9, 0, 0, () => k.lamp(0.018, 0.01, 0.004, s.lit.bad, 'panel', { level: 0.6, body: white }));
      k.at(0, 0.03, -0.031, 0.3, 0, 0, () => k.box(0.012, 0.034, 0.012, s.trim, 0.005));
    } },
    sit: null,
    back: { m: s.shell, y: -0.05 },
    ...own?.desk
  });
  // cheek panels: slates of glass on one stalk each, clipped in, swapped at the depot
  k.both(e => {
    k.at(e * 0.358, -0.174, -0.468, -0.12, -e * 0.62, 0, () => {
      const o = own?.slate?.cut.map(([x, y]) => [e * x, y]) ?? rounded([[-0.084, -0.093, 0], [0.084, -0.093, 0], [0.084, 0.093, 0], [-0.084, 0.093, 0]], 0.03, 5).map(p => [p[0], p[1]]);
      if (own?.slate && e < 0) o.reverse();
      k.at(0, 0, -0.002, () => k.prism(o, 0.02, own?.slate?.m ?? white, 0.005));
      board(k, s, 0.14, 0.158, own?.slate ? own.slate[e < 0 ? 'left' : 'right'] : e < 0 ? [
        [3.4, [[1, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'good', 'HULL'], ['thrust', 'on', 'DRV']]]]],
        [2.2, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]]
      ] : [
        [2.6, [[1, 'arms', 'ORDNANCE', { cols: 3 }]]],
        [2, [[1, 'readout', '', 'good', 12]]],
        [1.7, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
      ], { screws: false, rim: dark });
    });
    k.tube([[e * 0.37, -0.2, -0.5], [e * 0.4, -0.27, -0.52], [e * 0.4, -0.33, -0.5]], 0.013, dark);
    if (own?.side) return;
    limb(k, [[0.62, -0.185, -0.12], [0.63, -0.18, 0.1], [0.62, -0.185, 0.4]].map(p => m(e, p)), [0.03, 0.036, 0.03], s.leather, { seg: 12, flat: 1.2, to: [0, -0.1, 0.1], close: 'roll' });
    limb(k, [[0.655, -0.24, -0.16], [0.66, -0.235, 0.1], [0.655, -0.24, 0.45]].map(p => m(e, p)), [0.02, 0.022, 0.02], white, { seg: 10, to: [0, -0.1, 0.1], close: 'roll' });
  });
  // the seat: one bucket, a liner that unclips, and a belt in the firm's colour
  k.at(0, -0.6, 0, () => {
    const ring = (y, z, w, d) => [[-w, y + d, z], [-w * 0.8, y + d * 0.25, z], [-w * 0.35, y, z], [w * 0.35, y, z], [w * 0.8, y + d * 0.25, z], [w, y + d, z]];
    const up = (y, z, w, d) => [[-w, y, z - d], [-w * 0.8, y, z - d * 0.25], [-w * 0.35, y, z], [w * 0.35, y, z], [w * 0.8, y, z - d * 0.25], [w, y, z - d]];
    const rows = [ring(0.0, -0.16, 0.21, 0.03), ring(-0.02, 0.0, 0.23, 0.08), ring(-0.03, 0.2, 0.235, 0.12), up(0.03, 0.33, 0.24, 0.13), up(0.25, 0.385, 0.24, 0.12), up(0.5, 0.42, 0.21, 0.08), up(0.66, 0.43, 0.13, 0.04), up(0.74, 0.43, 0.1, 0.02)];
    loft(k, rows, s.leather, { closed: false, inside: true });
    loft(k, rows.map(r => r.map(([x, y, z]) => [x * 1.06, y - 0.03, z + 0.03])), white, { closed: false });
    // (the piping goes round it in one piece)
    const top = rows[rows.length - 1];
    k.tube([...rows[0].slice(2), ...rows.slice(1, -1).map(r => r[5]), ...[...top].reverse(), ...rows.slice(1, -1).map(r => r[0]).reverse(), ...rows[0].slice(0, 3)], 0.013, white);
    for (const [x, y, z, w, h, a] of [[0, 0.32, 0.375, 0.17, 0.2, -0.12], [0, 0.1, 0.33, 0.18, 0.16, -0.25], [0, 0.6, 0.405, 0.15, 0.13, 0]]) k.at(x, y, z, a, Math.PI, 0, () => k.pad(w, h, 0.03, dark, 0.4));
    k.both(e => k.strap([[e * 0.07, 0.52, 0.385], [e * 0.08, 0.4, 0.33], [e * 0.09, 0.18, 0.3], [e * 0.12, 0.02, 0.26]], 0.04, s.web, [0, 0, -1]));
    k.at(0, -0.12, 0.14, () => k.cyl(0.07, 0.11, 0.2, dark, 20));
  });
  // under the sill: a grille in one moulded surround, where the cabin's air goes back, and a pocket for what he brought with him
  if (own?.side) k.both(e => own.side(k, s, e, sill));
  else k.both(e => {
    const q = [[-0.54, -0.292], [-0.2, -0.292], [-0.2, -0.158], [-0.54, -0.158]].map(([z, y]) => [along(sill, z)[0] - 0.004, y, z]);
    k.on(flip(e, q), (kit, W, H) => {
      const o = rounded([[-W / 2, -H / 2, 0], [W / 2, -H / 2, 0], [W / 2, H / 2, 0], [-W / 2, H / 2, 0]], 0.026, 5),
        t = rounded([[-W / 2 + 0.014, -H / 2 + 0.014, 0], [W / 2 - 0.014, -H / 2 + 0.014, 0], [W / 2 - 0.014, H / 2 - 0.014, 0], [-W / 2 + 0.014, H / 2 - 0.014, 0]], 0.016, 5);
      k.at(0, 0, 0.007, () => k.prism(o.map(p => [p[0], p[1]]), 0.016, white, 0.004, { holes: [t.map(p => [p[0], p[1]])] }));
      k.at(0, 0, 0.002, () => k.box(W - 0.02, H - 0.02, 0.004, dark, 0.001));
      for (let i = 0; i < 7; i++) k.at(0, -H / 2 + 0.024 + (i * (H - 0.048)) / 6, 0.007, 0.6, 0, 0, () => k.box(W - 0.02, 0.003, 0.016, s.shell, 0.001));
    });
    k.at(e * 0.672, -0.21, 0.3, 0, -e * HALF, 0, () => {
      k.prism(rounded([[-0.13, -0.075, 0], [0.13, -0.075, 0], [0.13, 0.05, 0], [-0.13, 0.05, 0]], 0.03, 5).map(p => [p[0], p[1]]), 0.03, dark, 0.006);
      if (e > 0) k.at(0.02, 0.052, -0.012, 0.0, 0, 0.05, () => k.box(0.15, 0.05, 0.006, s.trim, 0.001));
      else k.at(-0.03, 0.055, -0.012, 0, 0, -0.04, () => k.box(0.09, 0.06, 0.008, s.leather, 0.001));
    });
  });
  // the lining: pierced sheet, clipped in, that keeps the noise of the engines down
  const pierced = (w, h, dots = 15) => k.panel(w, h, p => {
    p.face('#8f938f');
    for (let x = 1.1; x < p.w - 0.8; x += 1.5) for (let y = 1.1 + ((x / 1.5) | 0) % 2 * 0.75; y < p.h - 0.8; y += 1.5) p.round(x, y, 0.36, { color: '#17191a', high: -0.8, rough: 0.9 });
  }, white, { dots }) && k.both(i => k.both(j => k.at(i * (w / 2 - 0.02), j * (h / 2 - 0.02), -0.022, HALF, 0, 0, () => k.cyl(0.005, 0.005, 0.044, s.steel, 8))));
  if (!own?.clear) k.both(e => k.at(e * (own ? 0.155 : 0.2), 0.505, 0.24, 0, 0, own ? 0 : -e * 0.0555, () => k.at(0, 0, 0, HALF, 0, 0, () => pierced(0.28, 0.34))));
  if (!own) k.at(0, 0.437, -0.4, HALF - 0.159, 0, 0, () => pierced(0.52, 0.24));
  // overhead: the shutter's housing, and the light that shows him the small print
  if (!own) k.at(0, 0.49, -0.1, HALF - 0.14, 0, 0, () => {
    k.prism(rounded([[-0.17, -0.07, 0], [0.17, -0.07, 0], [0.17, 0.07, 0], [-0.17, 0.07, 0]], 0.05, 5).map(p => [p[0], p[1]]), 0.02, white, 0.005);
    board(k, s, 0.27, 0.09, [[1, [[1, 'studs', [['SHADE', 'good', 'panel']]], [2, 'text', 'RETURN TO DEPOT', 0.7], [1, 'studs', [['LAMP', 'on', 'panel']]]]]], { dots: 22, screws: false });
  });
  // behind: the locker for his bag, with the depot's strip across its door
  k.at(0, 0.16, 0.478, 0, Math.PI, 0, () => {
    k.at(0, 0, 0.0, () => k.prism(rounded([[-0.3, -0.17, 0], [0.3, -0.17, 0], [0.3, 0.17, 0], [-0.3, 0.17, 0]], 0.08, 6).map(p => [p[0], p[1]]), 0.024, white, 0.006));
    k.at(0, 0.05, 0.004, () => board(k, s, 0.36, 0.06, [[1, [[1, 'text', 'DEPOT 12', 1.3], [1, 'text', 'SECURE ALL LOADS', 0.8]]]], { dots: 14, screws: false }));
    k.at(0, -0.07, 0.002, () => k.grab(0.12, 0.024, 0.008, dark, dark));
  });
  mask(k, s, [0.31, -0.305, 0.16], 0.6, 0.36, { m: dark });
  // ---- outside: a short snub under the glass, stub wings with a drum at the end of each
  if (own) k.outer(() => own.outside(k, s));
  else k.outer(() => {
    const g = whole(low).map(([x, y, z]) => [x * 1.02, y - 0.035, z * 1.02]),
      h = g.map(([x, , z]) => [x * 1.12, -0.95, z * 1.1]);
    skin(k, g, h, s.hull, [0, -0.4, 0], { cell: 0.2 });
    skin(k, h, h.map(([x, , z]) => [x * 0.6, -1.35, z * 0.65]), s.tub, [0, -0.6, 0], { cell: 0.3 });
    k.both(e => {
      skin(k, [end, c, [0.7, -0.05, 1.8]].map(([x, y, z]) => [e * x * 1.02, y - 0.035, z]), [end, c, [0.7, -0.05, 1.8]].map(([x, , z]) => [e * x * 1.2, -0.62, z]), s.hull, [0, -0.4, 0], { cell: 0.2 });
      slab(k, [[e * 0.75, 0.2], [e * 3.3, 0.6], [e * 3.3, 1.8], [e * 0.75, 2.2]], -0.42, 0.13, s.hull);
      slab(k, [[e * 1.6, 0.33], [e * 2.1, 0.41], [e * 2.1, 2.02], [e * 1.6, 2.1]], -0.417, 0.135, s.mark);
      pod(k, e * 3.45, -0.42, -0.6, [[0.05, 0.1], [0.2, 0], [0.24, 0.2], [0.24, 2.4], [0.18, 2.6]], s.hull, 8);
      pod(k, e * 0.42, -0.72, -3.2, [[0.02, 0], [0.045, 0.02], [0.045, 1.6], [0.08, 1.7], [0.08, 2.4]], s.gun, 12);
    });
  });
}
