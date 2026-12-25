// The Empire's cabins (sfcockpitcabins.js has the table).

import { board, breakers, cards, casting, caution, cheek, gauge, HALF, hoop, keys, KNOBS, lerp, lever, pane, pedals, pod, screens, seat, shelf, sight, slots, under, wall } from './sfcabinparts.js';
import { bare, paint, plate, soft } from './sfcockpitkit.js';

// ---------------------------------------------------------------- what every TIE has

// One yard's balls: ribs and flat plate, a round window on eight spokes, a hatch overhead with slits in it, wings bolted on
// at the sides. What is in a ball, and what it is lit by, is each craft's own. `T`: its materials (works()).
function works(c) {
  const T = {
    shell: paint(0x3b3f44, 0.52),
    frame: paint(0x565b61, 0.5),
    dark: paint(0x17181a, 0.55),
    tub: paint(0x303338, 0.56),
    steel: bare(0x8f9296, 0.32),
    gun: bare(0x46494d, 0.4),
    floor: plate(0x4a4d51),
    leather: soft(0x141415, 0.42),
    rubber: soft(0x0e0e0f, 0.7),
    web: soft(0x3a3b3d, 0.8),
    red: paint(0x7c1a14, 0.5),
    hull: paint(0x74797f, 0.6),
    cell: paint(0x15171b, 0.35),
    face: '#1e2023',
    ink: '#b9bcc0',
    keys: { r: '#ff3a22', w: '#d9dde2', g: '#3fd07a', b: '#4aa0ff', a: '#ffb040' },
    lamp: 0xff3a22,
    slot: '#ff2f1c',
    card: '#8c1a14',
    ...c
  };
  // (and as the parts for any craft ask for them)
  return Object.assign(T, { plate: T.gun, bolt: T.steel, shaft: T.gun, grip: T.rubber, head: T.dark, trigger: T.red, trim: T.red, tread: T.floor, roll: T.dark, lit: { on: T.lamp, bad: 0xff3a22, good: T.lamp, cool: 0x8fd0ff, ...c?.lit } });
}

const BALL = [[-0.93, 0.725, 0.04], [-0.7, 0.86, 0.02], [-0.28, 0.98, 0], [0.2, 0.98, 0], [0.52, 0.82, 0], [0.7, 0.56, 0]];
// `glass(j, i)`: which plates are panes from rib to rib instead; such a ball is turned so that a rib runs along its top.
function tieBall(k, T, slits = [1, 2, 4, 5], ring = BALL, foot = null, glass = null, shut = []) {
  // ---- the ball: rings of flat plate, sixteen round it, on ribs. In the roof over the pilot are the hatch's four slits.
  const N = 16;
  const at = (j, i) => {
    const [z, r, y] = ring[j],
      a = ((i + (glass ? 1 : 0.5)) / N) * Math.PI * 2;
    return [Math.cos(a) * r, y + Math.sin(a) * r, z];
  };
  const window = (j, i) => j === 2 && slits.includes(i);
  for (let j = 0; j < ring.length - 1; j++)
    for (let i = 0; i < N; i++) {
      const c = [at(j, i), at(j, (i + 1) % N), at(j + 1, (i + 1) % N), at(j + 1, i)];
      if (glass?.(j, i)) {
        pane(k, ...c);
        continue;
      }
      if (!window(j, i)) {
        wall(k, c, (i + j) % 3 ? T.shell : T.tub, [0, 0, (ring[j][0] + ring[j + 1][0]) / 2]);
        continue;
      }
      // a window: the plate cut to a smaller four-sided hole, with a lip round it
      const m = c.reduce((a, p) => a.map((v, q) => v + p[q] / 4), [0, 0, 0]),
        h = c.map(p => lerp(m, p, 0.76));
      for (let q = 0; q < 4; q++) wall(k, [c[q], c[(q + 1) % 4], h[(q + 1) % 4], h[q]], T.shell, [0, 0, 0]);
      k.beam(h, 0.02, 0.03, T.frame, { closed: true, to: [0, 0, 0], r: 0.004 });
      for (const p of h.map((p, q) => lerp(p, h[(q + 1) % 4], 0.5))) k.bolts(lerp(p, m, -0.12), p, 1, 0.006, T.steel, [-m[0], -m[1], -m[2]]);
      pane(k, ...h);
    }
  // ribs: round it, and along it
  for (const j of glass ? [2, 3, 4] : [1, 2, 3, 4]) hoop(k, 0, ring[j][2], ring[j][0], ring[j][1] - 0.008, N, 0.03, 0.028, T.frame, { turn: glass ? 0 : Math.PI / N, to: [0, 0, ring[j][0]] });
  for (let i = glass ? 1 : 0; i < N; i += 2) {
    // (`shut`: ribs that lie behind the doors of a wing's root)
    if (shut.includes(i)) continue;
    const line = [];
    // (`foot`, [z, r, y]: where the ribs come down on, if a window's collar begins short of the ball)
    if (foot) line.push([Math.cos(((i + (glass ? 1 : 0.5)) / N) * Math.PI * 2) * foot[1], foot[2] + Math.sin(((i + (glass ? 1 : 0.5)) / N) * Math.PI * 2) * foot[1], foot[0]]);
    for (let j = 0; j < ring.length; j++) line.push(lerp(at(j, i), [0, 0, ring[j][0]], 0.012));
    k.beam(line, 0.026, 0.024, T.frame, { to: [0, 0, -0.05], r: 0.005 });
    // (under glass a rib shows from both sides where it crosses a hoop: a plate with two screws lies over the crossing)
    if (glass) for (const j of [2, 3]) k.at(...lerp(at(j, i), [0, 0, ring[j][0]], 0.024), 0, 0, ((i + 1) / N) * Math.PI * 2 - HALF, () => {
      k.box(0.052, 0.016, 0.062, T.frame, 0.004);
      for (const q of [-1, 1]) k.at(0, 0.0085, q * 0.02, -HALF, 0, 0, () => k.bolt(0.0045, T.steel));
    });
  }
  // (one in the middle of each piece of a hoop)
  for (const j of glass ? [2, 3] : [1, 2, 3])
    for (let i = 0; i < N; i++) {
      if (glass?.(j, i) || (j === 1 && glass?.(0, i))) continue;
      const a = lerp(at(j, i), at(j, (i + 1) % N), 0.5);
      k.bolts(lerp(a, [0, 0, ring[j][0]], 0.028), a, 1, 0.0055, T.steel, [-a[0], -a[1], 0]);
    }
}

// The window: a heavy round frame bolted all round, a thin wheel of spokes inside it. `hub`: how far out the wheel's own
// ring lies, of `sides`, turned by `turn`; `spoke`: how thick; `rim`: what the frame and its inner lip are made of.
function tieWindow(k, T, { hub = 0.47, sides = 8, turn = 0, spoke = 0.013, bar = T.gun, rim = T.frame, lip = T.gun, shoes = true } = {}) {
  const cy = 0.04,
    R = 0.68,
    Z = -0.93,
    r = R * hub;
  hoop(k, 0, cy, Z + 0.01, R + 0.03, 80, 0.05, 0.06, rim);
  hoop(k, 0, cy, Z + 0.043, R + 0.014, 80, 0.018, 0.016, lip);
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * Math.PI * 2;
    k.at(Math.cos(a) * (R + 0.04), cy + Math.sin(a) * (R + 0.04), Z + 0.0355, () => k.bolt(0.0065, T.steel));
  }
  hoop(k, 0, cy, Z, r, sides, spoke * 1.23, 0.018, bar, { turn });
  // (how far out the hub's ring is where a spoke meets it)
  const flat = Math.PI / sides,
    meet = a => (r * Math.cos(flat)) / Math.cos(((((a - turn) % (2 * flat)) + 2 * flat) % (2 * flat)) - flat);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2,
      h = meet(a),
      d = r => [Math.cos(a) * r, cy + Math.sin(a) * r, Z];
    k.beam([d(h + 0.002), d(R + 0.01)], spoke, 0.018, bar, { to: [0, cy, 0], r: 0.0025 });
    const foot = shoes ? 1 : 0.7;
    k.at(...d(R - 0.014), 0, 0, a, () => k.box(0.036, (0.034 + spoke * 0.6) * foot, 0.026, rim, 0.005));
    k.at(Math.cos(a) * h, cy + Math.sin(a) * h, Z + 0.0095, () => k.bolt(0.004 + spoke * 0.1, T.steel));
  }
  const glass = [];
  for (let i = 0; i < 32; i++) glass.push([Math.cos((i / 32) * Math.PI * 2) * (R + 0.01), cy + Math.sin((i / 32) * Math.PI * 2) * (R + 0.01), Z - 0.01]);
  pane(k, ...glass);
}

function tiePipes(k, T, turn = 0) {
  // ---- pipes and cables, clamped to the ribs: power from the wings, coolant round the window
  // (`turn`: how far up the ball's side they start, where a wing's bus bars come in below)
  k.both(e => {
    const round = (r, a0, a1, z, n = 9) => Array.from({ length: n }, (_, i) => [e * Math.cos(a0 + ((a1 - a0) * i) / (n - 1)) * r, 0.02 + Math.sin(a0 + ((a1 - a0) * i) / (n - 1)) * r, z]);
    k.tube(round(0.765, -0.45 + turn, HALF, -0.83), 0.0125, T.gun, { steps: 48 });
    k.tube(round(0.795, -0.45 + turn, 1.42, -0.795), 0.009, T.red, { steps: 48 });
    k.tube(round(0.806, -0.55 + turn, 1.4, -0.755), 0.0125, T.rubber, { ribs: 95 });
    for (const a of [-0.2, 0.2, 0.6, 1.0].filter(a => a > turn - 0.3)) k.at(e * Math.cos(a) * 0.79, 0.02 + Math.sin(a) * 0.79, -0.795, 0, 0, e > 0 ? a : Math.PI - a, () => k.at(0, 0, 0, 0, 0.7 * 1, 0, () => k.box(0.088, 0.02, 0.034, T.gun, 0.004)));
    // (started so far up, they would hang: they come out of a box on the ball's side)
    if (turn) k.at(e * Math.cos(turn - 0.52) * 0.795, 0.02 + Math.sin(turn - 0.52) * 0.795, -0.79, 0, 0, e > 0 ? turn - 0.52 : Math.PI - turn + 0.52, () => {
      k.box(0.075, 0.15, 0.13, T.shell, 0.008);
      for (const y of [-0.055, 0.055]) for (const z of [-0.045, 0.045]) k.at(-0.0375, y, z, 0, -HALF, 0, () => k.bolt(0.0055, T.steel));
    });
    // the junction they come from, with its red telltales
    k.at(0, 0, 0, 0, 0, e * turn, () => k.at(e * 0.76, -0.3, -0.53, 0.25, -e * 1.0, 0, () => {
      k.box(0.15, 0.11, 0.07, T.tub, 0.007);
      k.at(0, 0, 0.0355, () =>
        k.panel(0.13, 0.09, p => {
          p.face(T.face).corners(0.35, 0.15).text(e < 0 ? 'SOLAR FEED L' : 'SOLAR FEED R', 6.5, 8, 0.72, T.ink, { lit: 0.5 });
          slots(p, 1, 4.2, 6, 4, e < 0 ? 55 : 66, T.slot);
          p.dial(10, 5.4, 1.5, { at: 0.66, ink: '#e0e2e4' });
          breakers(p, 1.6, 2.1, 6, 1.95, ['A', 'B', 'C', 'D', 'E', 'F'], T.ink);
        }, T.gun)
      );
    }));
  });
}

function tieRoots(k, T, { cells = true, open = true, bench = true, sides = [1, -1] } = {}) {
  // where a wing's pylon meets the ball: a bolted flange, the bus bars that bring its power in, and the drum they feed
  if (open) sides.forEach(e => {
    // (it stands clear of the ball's flat plates on a skirt, so that no plate cuts through the ring)
    k.at(e * 0.872, 0.06, -0.04, 0, 0, e * HALF, () => {
      k.lathe([[0.335, -0.12], [0.335, 0.018], [0.323, 0.03], [0.255, 0.03], [0.243, 0.018], [0.243, -0.01]], T.frame, { seg: 36 });
      k.cyl(0.245, 0.245, 0.012, T.tub, 36);
      for (let i = 0; i < 16; i++) k.at(Math.cos((i + 0.5) * HALF / 4) * 0.289, 0.03, Math.sin((i + 0.5) * HALF / 4) * 0.289, -HALF, 0, 0, () => k.bolt(0.0085, T.steel));
      for (let i = 0; i < 4; i++) k.at(0, 0.008, 0, 0, i * HALF + HALF / 2, 0, () => k.at(0.182, 0, 0, () => k.box(0.146, 0.022, 0.03, T.frame, 0.005)));
    });
    k.at(e * 0.857, 0.06, -0.04, 0, -e * HALF, 0, () => {
      k.box(0.2, 0.2, 0.03, T.shell, 0.012);
      k.at(0, 0.0, 0.0155, () =>
        k.panel(0.17, 0.17, p => {
          p.face(T.face).corners(0.6, 0.24).text(e < 0 ? 'PYLON L' : 'PYLON R', 8.5, 15, 0.9, T.ink).text('LIVE - KEEP SHUT', 8.5, 1.4, 0.7, T.ink);
          p.dial(4.8, 11, 2.2, { at: 0.62, label: 'VOLTS', ink: '#e0e2e4' }).dial(12.2, 11, 2.2, { at: 0.48, label: 'TEMP', ink: '#e0e2e4' });
          slots(p, 1.6, 3, 13.8, 7, e < 0 ? 141 : 242, T.slot);
        }, T.gun, { dots: 22 })
      );
    });
    // the bus bars forward, each in its clamps
    [[0.14, T.red], [0.06, T.gun], [-0.02, T.red]].forEach(([y, c]) =>
      k.beam([[e * 0.92, y, -0.36], [e * 0.893, y, -0.45], [e * 0.815, y - 0.01, -0.66], [e * 0.775, y - 0.015, -0.76]], 0.034, 0.012, c, { to: [0, y, -0.4], r: 0.003 })
    );
    for (const [x, z, a] of [[0.897, -0.42, 0.3], [0.822, -0.63, 0.38]]) k.at(e * x, 0.06, z, 0, -e * (HALF - a), 0, () => {
      k.box(0.035, 0.24, 0.036, T.gun, 0.005);
      for (const y of [-0.105, 0.105]) k.at(0, y, 0.018, () => k.bolt(0.005, T.steel));
    });
  });
  if (bench) sides.forEach(e => {
    // the bench behind the consoles, and the cells on it that carry the craft through a shadow
    wall(k, [[e * 0.53, -0.43, -0.42], [e * 0.86, -0.43, -0.42], [e * 0.91, -0.43, 0.32], [e * 0.53, -0.43, 0.32]], T.shell, [0, 9, 0]);
    wall(k, [[e * 0.53, -0.43, -0.42], [e * 0.53, -0.7, -0.42], [e * 0.53, -0.7, 0.32], [e * 0.53, -0.43, 0.32]], T.tub, [0, -0.5, 0]);
    wall(k, [[e * 0.53, -0.43, -0.42], [e * 0.86, -0.43, -0.42], [e * 0.7, -0.72, -0.42], [e * 0.53, -0.72, -0.42]], T.tub, [0, 0, -9]);
    k.beam([[e * 0.9, -0.43, -0.42], [e * 0.53, -0.43, -0.42], [e * 0.53, -0.43, 0.3]], 0.016, 0.016, T.frame, { to: [0, 0, -0.1], r: 0.004 });
    // (its edging is let into a bracket on the ball's side)
    k.at(e * 0.815, -0.428, -0.418, 0, e * 0.3, 0, () => {
      k.box(0.05, 0.05, 0.046, T.gun, 0.006);
      for (const y of [-0.013, 0.013]) k.at(-e * 0.012, y, 0.0232, () => k.bolt(0.0042, T.steel));
    });
    if (cells) for (const z of [-0.33, -0.19, 0.0, 0.14]) {
      k.at(e * 0.72, -0.37, z, 0, 0, HALF, () => {
        k.cyl(0.058, 0.058, 0.27, T.gun, 40, 0.012);
        for (const y of [-0.09, 0.09]) k.at(0, y, 0, () => k.torus(0.0595, 0.005, T.frame, { seg: 40, tube: 7 }));
      });
      k.at(e * 0.72, -0.309, z, -HALF, 0, 0, () => k.lamp(0.05, 0.007, 0.004, T.lamp, 'power', { level: 1.1, body: T.dark }));
      k.tube([[e * 0.86, -0.36, z], [e * 0.9, -0.3, z], [e * 0.935, -0.2, z * 0.7 - 0.02]], 0.009, T.rubber, { ribs: 90 });
    }
  });
}

function tieHatch(k, T) {
  // the hatch overhead: two dogs that hold it, each with its lever, and the shaft that turns both
  k.beam([[-0.3, 0.862, -0.33], [0.3, 0.862, -0.33]], 0.05, 0.05, T.frame, { to: [0, 0, -0.33], r: 0.008 });
  k.tube([[-0.36, 0.83, -0.375], [0.36, 0.83, -0.375]], 0.011, T.steel, { straight: true });
  k.both(e => {
    k.at(e * 0.2, 0.822, -0.38, 0.35, 0, 0, () => {
      k.box(0.09, 0.06, 0.09, T.gun, 0.008);
      for (const x of [-0.03, 0.03]) k.at(x, -0.031, 0.025, HALF, 0, 0, () => k.bolt(0.005, T.steel));
      k.at(0, -0.03, -0.01, 0.5, 0, 0, () => {
        k.at(0, -0.035, 0, () => k.box(0.018, 0.08, 0.012, T.steel, 0.003));
        k.at(0, -0.08, 0, 0, 0, HALF, () => k.cyl(0.011, 0.011, 0.06, T.red, 14));
      });
    });
    k.tube([[e * 0.33, 0.6, -0.76], [e * 0.36, 0.72, -0.62], [e * 0.38, 0.8, -0.45], [e * 0.38, 0.86, -0.25], [e * 0.37, 0.87, 0.1]], 0.014, T.rubber, { ribs: 90 });
  });
  // the panel before it hangs from the same beam, on two arms
  k.both(e => k.beam([[e * 0.13, 0.852, -0.34], [e * 0.13, 0.735, -0.622]], 0.022, 0.012, T.frame, { to: [e * 0.13, 0, -0.33], r: 0.003 }));
  k.at(0, 0.7, -0.66, 0.95, 0, 0, () => {
    k.box(0.34, 0.1, 0.05, T.shell, 0.007);
    k.at(0, 0, 0.0255, () => {
      k.panel(0.32, 0.084, p => {
        p.face(T.face).corners(0.4, 0.17);
        slots(p, 1, 4.4, 8, 4, 818, T.slot);
        slots(p, 23, 4.4, 8, 4, 919, T.slot);
        for (const [t, x] of [['CABIN', 5], ['HATCH SEAL', 16], ['BEACON', 27]]) p.text(t, x, 1, 0.62, T.ink, { lit: 0.5 });
        p.hazard(11, 7.1, 10, 0.6, T.card, '#141416');
      }, T.gun);
      for (const x of [-0.13, -0.11, -0.09, 0.09, 0.11, 0.13]) k.at(x, -0.018, 0.003, () => k.toggle(T.steel, x !== 0.11));
      k.at(0, 0.004, 0.003, () => k.grab(0.08, 0.026, 0.0055, T.red, T.gun));
    });
  });
}

// (`top` is half the knee plate's width where it goes up behind the desk: less than the desk's own foot)
function tieFloor(k, T, top) {
  // ---- floor, pedals, yoke
  wall(k, [[-0.5, -0.7, -0.58], [0.5, -0.7, -0.58], [0.7, -0.7, -0.05], [-0.7, -0.7, -0.05]], T.floor, [0, 0, 0]);
  wall(k, [[-0.7, -0.7, -0.05], [0.7, -0.7, -0.05], [0.6, -0.7, 0.5], [-0.6, -0.7, 0.5]], T.floor, [0, 0, 0]);
  k.beam([[-0.56, -0.69, -0.575], [0.56, -0.69, -0.575]], 0.04, 0.03, T.frame, { to: [0, 0, -0.5] });
  wall(k, [[-top, -0.29, -0.55], [top, -0.29, -0.55], [0.24, -0.72, -0.66], [-0.24, -0.72, -0.66]], T.tub, [0, -0.4, 0]);
  for (const x of [-0.15, 0, 0.15]) k.beam([[x, -0.29, -0.545], [x * 0.85, -0.7, -0.65]], 0.03, 0.02, T.frame, { to: [0, -0.4, 0] });
  k.at(0, -0.4, -0.558, 0.25, 0, 0, () => k.at(0.075, 0, 0, () => k.panel(0.1, 0.1, p => p.face(T.face).vent(1, 1, 8, 8, 9).corners(0.4, 0.15), T.gun)));
  pedals(k, 0.13, -0.56, -0.5, T);
}

function tieYoke(k, T, swing = 1) {
  k.at(0, -0.7, -0.33, () => {
    k.at(0, 0.02, 0, () => k.box(0.16, 0.04, 0.16, T.gun, 0.008));
    k.mover('stick', [0, 0.04, 0], () => {
      // (its boot leans with it, and reaches down into the block)
      k.lathe([[0.056, 0.022], [0.058, 0.04], [0.05, 0.052], [0.055, 0.062], [0.045, 0.074], [0.05, 0.084], [0.038, 0.098], [0.026, 0.104]], T.rubber, { seg: 22, sharp: 0.2 });
      k.tube([[0, 0.05, 0], [0, 0.2, -0.012], [0, 0.31, 0.005]], 0.019, T.gun, { seg: 14 });
      k.at(0, 0.325, 0.008, -0.35, 0, 0, () => {
        k.box(0.12, 0.05, 0.045, T.shell, 0.009);
        k.at(0, 0.0, 0.0235, () => k.panel(0.07, 0.03, p => (p.face(T.face), slots(p, 0.6, 0.6, 5.8, 3, 303, T.slot)), T.gun));
        k.both(e => {
          k.tube([[e * 0.055, 0, 0], [e * 0.1, 0.006, 0], [e * 0.13, 0.03, 0.004]], 0.0125, T.gun, { seg: 12 });
          k.at(e * 0.135, 0.055, 0.006, 0, 0, -e * 0.18, () => {
            k.lathe([[0.012, -0.055], [0.019, -0.05], [0.02, -0.03], [0.0178, -0.02], [0.0205, -0.008], [0.0178, 0.004], [0.0205, 0.016], [0.019, 0.034], [0.012, 0.04]], T.rubber, { seg: 14, sharp: 0.1 });
            k.at(0, 0.045, 0, () => k.cyl(0.0205, 0.018, 0.014, T.dark, 14));
            k.at(0, 0.053, 0.002, -HALF, 0, 0, () => k.lamp(0.013, 0.013, 0.006, T.lamp, 'panel', { round: true, level: 0.9 }));
            k.at(0, 0.02, -0.024, 0.3, 0, 0, () => k.box(0.01, 0.028, 0.012, T.red, 0.003));
          });
        });
      });
    }, false, swing);
  });
}

function tieAft(k, T, o = {}) {
  seat(k, T, { y: -0.53, back: 0.36, wide: 0.44, ribs: 4, head: 0.05, foot: -0.7, ...o });
  // behind: a round hatch in a flat wall, and its wheel
  k.at(0, 0, 0.6, 0, Math.PI, 0, () => {
    k.at(0, 0, 0, () => wall(k, [[-0.76, -0.76, 0], [0.76, -0.76, 0], [0.76, 0.76, 0], [-0.76, 0.76, 0]], T.tub, [0, 0, 9]));
    hoop(k, 0, 0.05, 0.02, 0.34, 44, 0.05, 0.04, T.frame);
    k.at(0, 0.2, 0.03, HALF, 0, 0, () => k.torus(0.08, 0.009, T.steel, { seg: 44, tube: 10 }));
  });
}

// What closes a desk's shoulders to the panels at its sides: a plate behind both, no lower than the casting before it.
function tieShoulders(k, T, casting, { y, h }) {
  const low = y - h / 2 + 0.008,
    foot = casting.filter(p => p[0] > 0.2 && p[1] < low).sort((a, b) => a[1] - b[1]).map(p => [p[0] - 0.005, p[1] + 0.004]);
  k.both(e => k.at(0, 0, -0.546, () => k.prism([[0.24, foot[0][1]], ...foot, [0.4, low], [0.4, -0.13], [0.27, -0.0785], [0.24, -0.0785]].map(([x, y]) => [e * x, y]), 0.03, T.shell, 0.003)));
}
// A desk under the window: a casting of the outline `casting`, the screens sunk in it, a row of switches, a panel on each side.
function tieDesk(k, T, { casting: plate, holes = true, warn = {}, row, left, right, cheeks = {}, bays = [[-0.1665, -0.1625, -0.536, 0.04, 0], [0, -0.1625, -0.538, 0, 1], [0.1665, -0.1625, -0.536, -0.04, 2]], lip = -0.0755, cloth = T.dark, rowY = -0.256, far = 0.52 }) {
  const c = { x: 0.352, y: -0.182, z: -0.47, w: 0.15, h: 0.16, ...cheeks };
  casting(k, T, plate, { holes });
  if (warn) caution(k, T, warn.list, { y: -0.0855, z: -0.5145, ...warn });
  screens(k, { ...T, shell: T.dark }, bays, { t: 0.004, deep: 0.012, out: -0.0035, bolts: false });
  wall(k, [[-0.255, lip, -0.523], [0.255, lip, -0.523], [far, -0.15, -0.93], [-far, -0.15, -0.93]], cloth, [0, 1, 0]);
  k.both(e => wall(k, [[e * 0.255, lip - 0.004, -0.55], [e * 0.36, -0.122, -0.55], [e * 0.6, -0.3, -0.9], [e * far, -0.15, -0.93]], cloth, [e * 3, 1, 0]));
  // (and what closes the desk's shoulders to the panels at its sides)
  tieShoulders(k, T, plate, c);
  k.at(0, under(rowY, -0.5185, 0, 0.042), -0.5185, () => board(k, T, 0.44, 0.042, [[1, row]], { pad: 0.2, dots: 30 }));
  cheek(k, T, -c.x, c.y, c.z, c.w, c.h, left, c);
  cheek(k, T, c.x, c.y, c.z, c.w, c.h, right, c);
}
// A wing's plate, black cells in a frame: its corners from the tip round it.
function tieBlade(k, T, q) {
  const m = q.reduce((a, p) => a.map((v, i) => v + p[i] / 4), [0, 0, 0]),
    inn = q.map(p => lerp(m, p, 0.93));
  for (const side of [1, -1]) {
    const to = m.map((v, i) => v + (i === 0 ? side * 30 : 0));
    wall(k, inn, T.cell, to, { cell: 0.5 });
    // (rows of cells, a hair proud, so they catch the light by turns)
    for (let i = 0; i < 9; i++) wall(k, [lerp(inn[0], inn[1], (i + 0.12) / 9), lerp(inn[0], inn[1], (i + 0.88) / 9), lerp(inn[3], inn[2], (i + 0.88) / 9), lerp(inn[3], inn[2], (i + 0.12) / 9)].map(p => [p[0] + side * 0.015, p[1], p[2]]), T.cell, to, { cell: 0.6 });
  }
  k.beam(q, 0.09, 0.11, T.hull, { closed: true, to: m, r: 0.02 });
}
// The plate of the ball's side just over a wing's root, `a` up and `r` out from its middle: `fn(wide)` with its face to the pilot.
function tieSide(k, e, a, r, fn) {
  k.at(e * Math.cos(a) * r, Math.sin(a) * r, -0.04, 0, 0, e * a, () => k.at(0, 0, 0, 0, -e * HALF, 0, () => fn(0.42)));
}

// ---------------------------------------------------------------- the TIE Fighter

// TIE/ln: the inside of a ball, bare plate bolted to ribs, near black, lit by red slots and little else. All of the view is
// one round window on eight spokes. No shields, no seat to fire, no air but the suit's: hoses instead. It is steered with
// a yoke of two grips. It is as every other one is: numbers, no names, nothing of the pilot's own.
export function tieFighter(k) {
  const T = works();
  tieBall(k, T);
  tieWindow(k, T);
  // ---- the console under it: one casting with its corners cut, the screens sunk in it
  const lip = -0.0715;
  k.at(0, 0, -0.52, () => {
    const o = [[-0.29, -0.3], [0.29, -0.3], [0.3, -0.14], [0.255, lip - 0.004], [-0.255, lip - 0.004], [-0.3, -0.14]];
    const hole = (x0, x1) => [[x0, -0.2225], [x1, -0.2225], [x1, -0.0965], [x0, -0.0965]];
    k.prism(o, 0.05, T.shell, 0.0035, { holes: [hole(-0.2415, -0.0915), hole(-0.0815, 0.0815), hole(0.0915, 0.2415)] });
    for (const [x, y] of [[-0.272, -0.15], [0.272, -0.15], [-0.247, -0.087], [0.247, -0.087], [-0.0865, -0.087], [0.0865, -0.087], [-0.272, -0.282], [0.272, -0.282]]) k.at(x, y, 0.0005, () => k.bolt(0.0042, T.steel));
  });
  screens(k, { ...T, shell: T.dark }, [[-0.1665, -0.1625, -0.536, 0.04, 0], [0, -0.1625, -0.538, 0, 1], [0.1665, -0.1625, -0.536, -0.04, 2]], { t: 0.004, deep: 0.012, out: -0.0035, bolts: false });
  caution(k, T, undefined, { y: -0.086, z: -0.5145 });
  wall(k, [[-0.255, lip - 0.005, -0.523], [0.255, lip - 0.005, -0.523], [0.52, -0.15, -0.93], [-0.52, -0.15, -0.93]], T.dark, [0, 1, 0]);
  k.both(e => wall(k, [[e * 0.255, lip - 0.008, -0.55], [e * 0.36, -0.122, -0.55], [e * 0.6, -0.3, -0.9], [e * 0.52, -0.15, -0.93]], T.dark, [e * 3, 1, 0]));
  // (and what closes the desk's shoulders to the panels at its sides)
  tieShoulders(k, T, [[0.29, -0.3], [0.3, -0.14]], { y: -0.182, h: 0.155 });
  // a rail along its brow, with the craft's number
  k.at(0, under(-0.252, -0.5185, 0, 0.042), -0.5185, () => {
    k.panel(0.5, 0.042, p => {
      p.face(T.face).corners(0.4, 0.17);
      ['ION L', 'ION R', 'SOLAR', 'LASER', 'TRACK', 'COMMS'].forEach((n, i) => p.text(n, 6.6 + i * 6.05 + (i > 2 ? 6.6 : 0), 0.75, 0.42, T.ink));
      p.text('UNIT 12', 24.9, 2.65, 0.8, '#ff5a3c', { lit: 0.8 });
      p.text('TIE/LN', 24.9, 1.1, 0.7, T.ink);
      slots(p, 0.95, 1.1, 3, 4, 77, T.slot);
      slots(p, 46, 1.1, 3, 4, 93, T.slot);
    }, T.gun);
    for (let i = 0; i < 6; i++) k.at((6.6 + i * 6.05 + (i > 2 ? 6.6 : 0) - 25) / 100, 0.006, 0.004, () => k.toggle(T.steel, true));
  });

  // ---- a wing of controls each side, bent round to the pilot, its outer corner cut
  const wing = { turn: 0.66, tip: -0.2, body: 0.04, cut: [[-0.085, -0.09], [0.09, -0.09], [0.09, 0.05], [0.055, 0.088], [-0.085, 0.088]] };
  cheek(k, T, -0.375, -0.182, -0.478, 0.15, 0.155, [
    [4, [[2, 'bars', [['hullLeft', 'bad', 'HULL'], ['thrust', 'bad', 'DRIVE']]], [2, 'signs', [['LOW', 'bad', 'hull'], ['FIRE', 'bad', 'fire']], 1]]],
    [2, [[1, 'signs', [['POWER', 0xe8ecf0, 'power'], ['ION HIT', 0x8fd0ff, 'ion']]]]],
    [3, [[1, 'keys', 'ALARMS', ['w.wr.w', 'ww.wrw']]]]
  ], wing);
  cheek(k, T, 0.375, -0.182, -0.478, 0.15, 0.155, [
    [4, [[1, 'arms', 'ORDNANCE', { cols: 3, color: 'bad' }]]],
    [1.8, [[1, 'signs', [['GUNS OUT', 'bad', 'gunsLocked']]]]],
    [3, [[1, 'keys', '', ['ww.w.r', '.w.www']]]]
  ], wing);

  // ---- the sight: a round screen on a stalk, right of the window
  k.at(0.286, -0.03, -0.5, -0.06, -0.48, 0, () => {
    k.scopeScreen(0.098, true);
    k.at(0, 0, -0.026, HALF, 0, 0, () => k.lathe([[0, -0.034], [0.03, -0.034], [0.05, -0.012], [0.057, -0.006], [0.057, 0.036], [0.053, 0.04], [0.049, 0.04], [0.049, 0.026]], T.shell, { seg: 36, sharp: 0.8 }));
    for (let i = 0; i < 8; i++) k.at(Math.cos((i + 0.5) * (HALF / 2)) * 0.053, Math.sin((i + 0.5) * (HALF / 2)) * 0.053, 0.0142, () => k.bolt(0.0024, T.steel));
    k.at(0.0, 0.058, -0.01, () => k.box(0.05, 0.006, 0.044, T.dark, 0.002));
    k.at(0, -0.06, -0.015, 0, 0, 0, () => k.cyl(0.014, 0.012, 0.02, T.steel, 12));
  });
  k.tube([[0.292, -0.09, -0.515], [0.296, -0.13, -0.525], [0.3, -0.2, -0.54]], 0.01, T.steel);
  k.tube([[0.3, -0.05, -0.545], [0.325, -0.1, -0.57], [0.33, -0.2, -0.56]], 0.0045, T.rubber);

  tiePipes(k, T);
  tieRoots(k, T);
  tieHatch(k, T);
  tieFloor(k, T, 0.28);
  tieYoke(k, T);
  // side consoles, low: throttle to the left, comms to the right
  k.both(e => {
    k.at(e * 0.45, -0.44, -0.08, 0, 0, 0, () => {
      k.box(0.19, 0.05, 0.42, T.shell, 0.008);
      k.at(0, -0.14, 0, () => k.box(0.15, 0.24, 0.36, T.tub, 0.006));
      k.at(0, 0.0255, 0, -HALF, 0, 0, () =>
        k.panel(0.17, 0.39, p => {
          p.face(T.face).corners(0.5, 0.2).worn(8, 26, 6, 18);
          if (e < 0) {
            p.text('THRUST', 4.4, 22.4, 0.7, T.ink).seam([[8.4, 21.5], [8.4, 38]]).seam([[0.6, 21.2], [16.4, 21.2]]);
            for (let i = 0; i <= 5; i++) p.line([[6.9, 24.8 + i * 2.2], [7.5, 24.8 + i * 2.2]], 0.08, { color: T.ink, high: 0, rough: 0.6 });
            p.text('ION DRIVE', 12.6, 37, 0.55, T.ink).dial(10.8, 34, 1.5, { at: 0.6, label: 'L' }).dial(14.5, 34, 1.5, { at: 0.63, label: 'R' });
            slots(p, 9.2, 24, 6.8, 9, 505, T.slot);
            breakers(p, 1.8, 18.9, 8, 1.9, ['L1', 'L2', 'D1', 'D2', 'TRK', 'COM', 'LTS', 'HTR'], T.ink, 0.52);
            p.vent(1.6, 2, 13.8, 13, 14, '#2e3135');
          } else {
            p.text('COMMS', 8.5, 37, 0.6, T.ink);
            p.vent(1.4, 30, 6, 6, 7, '#2e3135');
            keys(p, 8.8, 30, 1.3, 0.35, ['w.wr', 'ww.w', '.www', 'w.w.'], T.keys, { lit: 0.45 });
            p.seam([[0.6, 28.6], [16.4, 28.6]]).text('SUIT AIR', 4.6, 27.4, 0.55, T.ink).text('SUIT POWER', 12.4, 27.4, 0.55, T.ink);
            p.dial(4.6, 19, 2, { at: 0.8, red: 2, label: 'AIR' }).dial(12.4, 19, 2, { at: 0.7, label: 'VOLTS' });
            cards(p, 2, 13, 13, 'ORDERS', T.card, T.ink);
            slots(p, 1.4, 2, 14.2, 13, 606, T.slot);
          }
        }, T.gun, { dots: 26 })
      );
    });
  });
  lever(k, [-0.495, -0.411, -0.185], 'throttle', T, {
    long: 0.085,
    wide: 0.05,
    deep: 0.13,
    swing: 0.8,
    knob: () => {
      k.at(0, 0.004, 0, () => k.box(0.05, 0.026, 0.034, T.dark, 0.007));
      k.at(0, 0.0175, 0, -HALF, 0, 0, () => k.lamp(0.03, 0.007, 0.003, T.lamp, 'boost', { level: 2 }));
    }
  });
  // the suit's hoses, coupled in
  for (const [x, c] of [[0.412, T.rubber], [0.49, T.rubber]]) {
    k.at(x, -0.402, -0.022, () => k.cyl(0.02, 0.017, 0.028, T.steel, 14));
    k.tube([[x, -0.4, -0.022], [x + 0.005, -0.34, -0.01], [x + 0.03, -0.3, 0.07], [x + 0.02, -0.33, 0.13], [x - 0.02, -0.43, 0.095]], 0.0145, c, { ribs: 105 });
  }
  tieAft(k, T);

  // ---- outside: the pylons and the two great panels, black cells in a frame of six spokes
  k.outer(() =>
    k.both(e => {
      // (from the seat only the wings' upper halves show, through the hatch's outer slits: no more of them is made)
      const H = [[-2.42, 4.4], [-3.55, 0], [-2.42, -4.4], [2.42, -4.4], [3.55, 0], [2.42, 4.4]].map(([z, y]) => [e * 3.2, y, z]);
      for (const i of [4, 5, 0]) {
        const a = H[i],
          b = H[(i + 1) % 6],
          m = [e * 3.2, 0, 0];
        // (each cell in strips, a hair apart, so they catch the light by turns)
        for (let q = 0; q < 6; q++) wall(k, [lerp(m, a, 0.14 + q * 0.143), lerp(m, b, 0.14 + q * 0.143), lerp(m, b, 0.14 + (q + 0.93) * 0.143), lerp(m, a, 0.14 + (q + 0.93) * 0.143)].map(p => [p[0] + e * 0.02 * (q % 2), p[1], p[2]]), T.cell, [0, 0, 0.1], { cell: 0.4 });
        wall(k, [m, a, b, b].map(p => [p[0] + e * 0.03, p[1], p[2]]), T.dark, [0, 0, 0.1], { cell: 1 });
        k.beam([a, b], 0.16, 0.1, T.hull, { to: [0, 0, 0] });
        k.beam([m, a], 0.14, 0.12, T.hull, { to: [0, 0.01, 0] });
      }
    })
  );
}

// ---------------------------------------------------------------- the TIE Interceptor

// TIE/IN: the same ball, all of it given over to speed. A console cut like an arrowhead, a drive on each hand with its own
// throttle, overload gauges up both sides of the window; and at the window's edges the tips of the wings, one to each side.
// The parts these desks share: `tieDesk`.
export function tieInterceptor(k) {
  const T = works({ shell: paint(0x41464d, 0.46), frame: paint(0x5d646c, 0.44), red: paint(0x8c1c14, 0.42) });
  tieBall(k, T);
  tieWindow(k, T);
  tieDesk(k, T, {
    casting: [[-0.24, -0.31], [0.24, -0.31], [0.335, -0.09], [0.31, -0.072], [0.1, -0.0755], [-0.1, -0.0755], [-0.31, -0.072], [-0.335, -0.09]],
    row: [[3, 'signs', [['OVERLOAD', 'bad', 'boost']], 1], [4, 'toggles', [['DRIVE L', 1], ['DRIVE R', 1], ['SOLAR', 1], ['TRACK', 1]]], [3, 'studs', [['UPPER', 'on', 'panel'], ['LOWER', 'on', 'panel']]], [2, 'guards', '', ['LINK']]],
    // (blades of plate, each with one thing on it)
    left: [[3, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire'], ['ION', 'cool', 'ion'], ['PWR', 'on', 'power']]]]], [5, [[2, 'bars', [['hullLeft', 'bad', 'HULL'], ['thrust', 'on', 'DRV'], ['speed', 'on', 'SPD']]], [2, 'dials', '', [['HEAT', 0.7]]]]]],
    right: [[3, [[1, 'arms', 'ORDNANCE', { cols: 6, color: 'bad' }]]], [3, [[1, 'signs', [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']]]]], [2.6, [[1, 'keys', '', ['w.wrw.w', 'ww.ww.r']]]]],
    cheeks: { x: 0.345, y: -0.177, z: -0.462, w: 0.145, h: 0.145, turn: 0.72 }
  });
  sight(k, T, { x: 0.286, round: true, m: T.shell, trim: T.dark, arm: [[0.292, -0.08, -0.518], [0.294, -0.102, -0.53]], armR: 0.012 });
  tiePipes(k, T);
  tieRoots(k, T, { cells: false });
  tieHatch(k, T);
  tieFloor(k, T, 0.23);
  tieYoke(k, T);
  // up both sides of the window, what the drives are asked for beyond what they were built for
  k.both(e => {
    k.at(e * 0.71, 0.3, -0.72, 0.2, -e * 0.95, -e * 0.32, () => {
      k.box(0.07, 0.3, 0.05, T.shell, 0.01);
      k.at(0, 0, 0.0255, () => board(k, T, 0.05, 0.27, [[7, [[1, 'bars', [['boost', 'bad', '']]]]], [2, [[1, 'signs', [[e < 0 ? 'L' : 'R', 'on', 'heat']], 1]]]], { dots: 20 }));
    });
    // capacitors where the common ball has its cells: fewer, larger, on springs
    for (const z of [-0.27, 0.05]) {
      k.at(e * 0.73, -0.33, z, () => {
        k.cyl(0.088, 0.088, 0.17, T.gun, 48, 0.02);
        for (let i = 0; i < 4; i++) k.at(0, -0.055 + i * 0.037, 0, () => k.torus(0.0885, 0.005, i % 2 ? T.red : T.frame, { seg: 48, tube: 7 }));
        k.at(0, 0.1, 0, () => k.cyl(0.03, 0.036, 0.04, T.steel, 28));
        k.at(-e * 0.088, 0.0, 0, 0, -e * HALF, 0, () => k.lamp(0.012, 0.09, 0.004, T.lamp, 'boost', { level: 1.4, body: T.dark }));
      });
      // (each up into a gland on the pylon's flange)
      const a = z < 0 ? -2.2 : -0.94,
        at = [e * 0.842, 0.06 + Math.sin(a) * 0.289, -0.04 + Math.cos(a) * 0.289];
      k.tube([[e * 0.73, -0.215, z], [e * 0.745, -0.17, z], [e * 0.79, at[1], z + (at[2] - z) * 0.8], [at[0] + e * 0.004, at[1], at[2]]], 0.012, T.rubber, { ribs: 90 });
      k.at(...at, 0, 0, HALF, () => k.cyl(0.02, 0.023, 0.026, T.steel, 6));
    }
    k.at(e * 0.45, -0.44, -0.1, () => {
      k.box(0.19, 0.05, 0.46, T.shell, 0.008);
      k.at(0, -0.14, 0, () => k.box(0.15, 0.24, 0.4, T.tub, 0.006));
    });
  });
  // a throttle to each hand's side: both go together
  shelf(k, T, -0.45, 0.17, -0.415, [
    [-0.2, 0.22, [[1, [[3, 'lever', 'DRIVES', 'throttle', ['FULL', 'IDLE'], KNOBS.twin(T), { long: 0.09, wide: 0.06 }], [2, 'dials', '', [['L', 0.6]]]]]]],
    [0.03, 0.2, [[2, [[1, 'breakers', '', ['L1', 'L2', 'L3', 'L4', 'D1', 'D2', 'TRK', 'COM', 'LTS']]]], [2, [[1, 'vent', '']]]]]
  ]);
  shelf(k, T, 0.45, 0.17, -0.415, [
    [-0.2, 0.22, [[2, [[1, 'speaker', 'COMMS'], [1, 'signs', [['WING', 'on', 'comms']], 1]]], [2, [[1, 'card', 'ORDERS', '#8c1a14']]]]],
    [0.03, 0.2, [[3, [[1, 'dials', 'SUIT', [['AIR', 0.8], ['VOLTS', 0.7]]]]], [2, [[1, 'socket', '', 2]]]]]
  ]);
  tieAft(k, T, { ribs: 6, wide: 0.42 });

  // ---- outside: four wings like daggers, their tips far ahead of the window
  k.outer(() =>
    k.both(e => {
      tieBlade(k, T, [[e * 3.42, 1.1, -5.2], [e * 4.3, 1.15, 2.2], [e * 2.7, 3.7, 1.6], [e * 2.75, 3.5, -0.3]]);
      tieBlade(k, T, [[e * 3.42, -1.1, -5.2], [e * 4.3, -1.15, 2.2], [e * 2.7, -3.7, 1.6], [e * 2.75, -3.5, -0.3]]);
      for (const y of [1.1, -1.1]) pod(k, e * 3.42, y, -5.9, [[0, 0], [0.035, 0.01], [0.035, 0.5], [0.06, 0.54], [0.06, 1.1]], T.gun, 10);
    })
  );
}

// ---------------------------------------------------------------- the TIE Bomber

// TIE/sa: a bombardier's room. The ball is the right-hand of two hulls, so the left wall has no wing behind it but the hatch
// to the ordnance pod; the rack's state, the bay doors and the release handle are what the hands lie on.
// `own`: another hull's cabin in this one's place, with its `window(k, T)` and what lies outside, and no pod beside it.
export function tieBomber(k, own = null) {
  const amber = 0xffa42c,
    T = works({ shell: paint(0x474a45, 0.56), frame: paint(0x62655c, 0.54), tub: paint(0x363932, 0.6), red: paint(0xa8741a, 0.5), lamp: amber, slot: '#ffa038', ink: '#c9c6b4', face: '#23241f' });
  const yellow = paint(0xb98a1a, 0.5);
  tieBall(k, T);
  // (a slow craft has thicker bars in its window, set square to the horizon, and a rail to hold on to at each side of it)
  if (own) own.window(k, T);
  else tieWindow(k, T, { hub: 0.5, turn: HALF / 4, spoke: 0.021, bar: T.shell });
  k.both(e => k.at(e * 0.735, 0.04, -0.86, 0, -e * 0.7, HALF, () => k.grab(0.3, 0.05, 0.0105, yellow, T.gun)));
  tieDesk(k, T, {
    casting: [[-0.27, -0.31], [0.27, -0.31], [0.3, -0.27], [0.3, -0.105], [0.272, -0.0755], [-0.272, -0.0755], [-0.3, -0.105], [-0.3, -0.27]],
    row: [[3, 'toggles', [['BAY 1', 1], ['BAY 2', 1], ['WARM', 1]]], [3, 'signs', [['BAY OPEN', 'on', 'open'], ['BAY SHUT', 'on', 'shut']]], [3, 'toggles', [['LEVEL', 1], ['TRACK', 1], ['LAMP', 1]]], [2, 'guards', '', ['ALL']]],
    // the rack: a lamp for each warhead that can be dropped, and what the pod says of itself
    left: [[4, [[1, 'arms', 'RACK', { cols: 3 }]]], [2.6, [[1, 'signs', [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['PWR', 'on', 'power'], ['ION', 'cool', 'ion']]]]], [2.2, [[1, 'readout', '', 'on', 5]]]],
    right: [[4, [[0.55, 'blank'], [2, 'bars', [['hullLeft', 'bad', 'HULL'], ['thrust', 'on', 'DRV'], ['heatNow', 'on', 'GUN']]], [1.8, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire'], ['HEAT', 'on', 'heat']], 1]]], [2.4, [[1, 'keys', 'FUZE', ['wwwaww', 'wwwwwr']]]]],
    cheeks: { x: 0.36, y: -0.178, z: -0.478, w: 0.15, h: 0.16, turn: 0.6, edge: 'vent', foot: [[2.2, 'dials', '', [['AIR', 0.62], ['HEAT', 0.4]]], [2, 'vent', ''], [0.5, 'blank']] }
  });
  sight(k, T, { x: 0.292, round: true, m: T.shell, trim: yellow, arm: [[0.292, -0.08, -0.518], [0.294, -0.102, -0.53]], armR: 0.012 });
  tiePipes(k, T);
  tieRoots(k, T, own ? { cells: false, open: false } : { cells: false, sides: [1] });
  tieHatch(k, T);
  tieFloor(k, T, 0.26);
  tieYoke(k, T, 0.8); // (the release stands close by its left grip)
  // the left wall: the round door to the ordnance pod, its hand wheel, its dogs, and a gauge of what is on the other side
  if (!own) k.at(-0.9, 0.06, -0.04, 0, HALF, 0, () => {
    k.at(0, 0, 0, HALF, 0, 0, () => {
      k.lathe([[0.36, -0.01], [0.36, 0.03], [0.345, 0.044], [0.3, 0.044], [0.29, 0.03], [0.29, -0.01]], T.frame, { seg: 72 });
      k.lathe([[0.288, -0.01], [0.288, 0.006], [0.26, 0.018], [0.12, 0.03], [0, 0.03]], T.shell, { seg: 72 });
    });
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * Math.PI * 2;
      k.at(Math.cos(a) * 0.323, Math.sin(a) * 0.323, 0.045, () => k.bolt(0.009, T.steel));
      if (i % 3 === 1) k.at(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0.052, 0, 0, a, () => (k.box(0.1, 0.04, 0.018, T.gun, 0.004), k.at(0.03, 0, 0.0095, () => k.bolt(0.007, T.steel))));
    }
    k.cyl(0.03, 0.03, 0.05, T.gun, 18);
    k.at(0, 0, 0.055, HALF, 0, 0, () => k.cyl(0.026, 0.026, 0.06, T.steel, 18));
    k.at(0, 0, 0.085, HALF, 0, 0, () => k.torus(0.13, 0.012, yellow, { seg: 60, tube: 12 }));
    for (let i = 0; i < 3; i++) k.at(0, 0, 0.085, 0, 0, (i / 3) * Math.PI * 2 + 0.3, () => k.at(0.068, 0, 0, () => k.box(0.13, 0.016, 0.012, T.steel, 0.004)));
    k.at(0, 0.41, 0.03, 0.2, 0, 0, () => board(k, T, 0.3, 0.075, [[1, [[3, 'text', 'ORDNANCE POD', 1.5], [2, 'signs', [['SEALED', 'good', 'power']], 1]]]], { body: 0.02, dots: 20 }));
  });
  // two bay-door levers and the release: long handles that cannot be mistaken in the dark
  shelf(k, T, -0.45, 0.18, -0.415, [
    [-0.24, 0.24, [[1, [[3, 'lever', 'DRIVE', 'throttle', ['FULL', 'IDLE'], KNOBS.block(T), { long: 0.085, wide: 0.05 }], [2, 'bars', [['speed', 'on', 'SPD']]]]]]],
    [0.03, 0.24, [[3, [[1, 'breakers', '', ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'FZ', 'DR', 'LT', 'HT']]]], [0.8, [[1, 'hazard']]], [2, [[1, 'card', 'TARGETS', '#a8741a']]]]]
  ]);
  shelf(k, T, 0.45, 0.18, -0.415, [
    [-0.24, 0.24, [[1, [[2, 'text', 'BAY DOORS', 0.8]]], [5, [[1, 'blank']]]]],
    [0.03, 0.24, [[3, [[1, 'dials', own ? 'BAY' : 'POD', [['TEMP', 0.45], ['PRESS', 0.7]]]]], [2.4, [[1, 'speaker', 'COMMS'], [1, 'signs', [['FLIGHT', 'on', 'comms']], 1]]]]]
  ]);
  for (const [x, up] of [[0.415, -0.5], [0.485, -0.5]])
    k.at(x, -0.4, -0.225, () => {
      k.box(0.036, 0.022, 0.15, T.gun, 0.004);
      k.at(0, 0.005, 0.02, up, 0, 0, () => {
        k.at(0, 0.055, 0, () => k.box(0.012, 0.11, 0.018, T.steel, 0.003));
        k.at(0, 0.115, 0, 0, 0, HALF, () => k.cyl(0.013, 0.013, 0.056, yellow, 16));
      });
    });
  k.both(e =>
    k.at(e * 0.45, -0.44, -0.1, () => {
      k.box(0.2, 0.05, 0.52, T.shell, 0.008);
      k.at(0, -0.14, 0, () => k.box(0.16, 0.24, 0.46, T.tub, 0.006));
    })
  );
  // the release: a striped handle on its cable, down from the console's left corner
  k.at(-0.215, -0.36, -0.5, () => {
    k.box(0.07, 0.07, 0.05, T.gun, 0.006);
    k.at(0, 0, 0.0255, () => k.panel(0.06, 0.06, p => p.face(T.face).hazard(0.3, 0.3, 5.4, 1.1).hazard(0.3, 4.6, 5.4, 1.1), T.gun));
    k.at(0, 0, 0.027, () => k.grab(0.05, 0.036, 0.0075, yellow, T.gun));
  });
  if (!own) k.at(-0.875, -0.255, -0.045, () => k.box(0.05, 0.06, 0.06, T.gun, 0.006)); // (it goes through the door's rim to the rack)
  k.tube([[-0.215, -0.395, -0.51], [-0.215, -0.5, -0.53], ...(own ? [[-0.215, -0.66, -0.5], [-0.215, -0.9, -0.42]] : [[-0.3, -0.6, -0.5], [-0.52, -0.62, -0.3], [-0.74, -0.5, -0.1], [-0.87, -0.36, -0.05], [-0.885, -0.27, -0.045]])], 0.009, T.steel);
  // a cradle of spare fuses on the right, under the wing's root: twelve, each in its clip
  k.at(0.8, -0.36, 0.05, 0.0, -HALF + 0.1, 0, () => {
    k.at(0, 0, -0.0, () => k.box(0.34, 0.16, 0.03, T.tub, 0.006));
    for (let i = 0; i < 12; i++) k.at(-0.1375 + (i % 6) * 0.055, i < 6 ? 0.04 : -0.036, 0.028, () => {
      k.cyl(0.017, 0.017, 0.055, i === 8 ? T.dark : T.steel, 14);
      if (i !== 8) k.at(0, 0.03, 0, () => k.cyl(0.011, 0.017, 0.008, yellow, 14));
      k.at(0, 0, 0.0, () => k.torus(0.0178, 0.003, T.gun, { seg: 14, tube: 5 }));
    });
  });
  tieAft(k, T, { ribs: 3, wide: 0.46 });
  if (own) k.at(-0.215, -0.7, -0.4867, () => k.lathe([[0.024, 0], [0.024, 0.006], [0.017, 0.016], [0.0085, 0.02]], T.gun, { seg: 18 })); // (where it goes through the floor)
  if (own) return own.rest?.(k, T);
  // ---- outside: the wings bent in over the hulls: the right one near, the left one beyond the pod, and the pod's own back
  k.outer(() => {
    tieBlade(k, T, [[3.1, 1.3, -4.1], [3.1, 1.3, 4.1], [1.75, 3.0, 3.3], [1.75, 3.0, -3.3]]);
    tieBlade(k, T, [[-6.8, 1.3, -4.1], [-6.8, 1.3, 4.1], [-5.45, 3.0, 3.3], [-5.45, 3.0, -3.3]]);
    pod(k, -3.7, -0.05, -2.2, [[0, 0], [0.55, 0], [1.15, 0.8], [1.25, 1.4], [1.25, 6], [0.9, 7]], T.hull, 18);
  });
}

// The Scimitar: one long hull with the bay in its belly, its wings far behind the pilot. The nose is a blunt cone of glass:
// eight flat panes that run in to a small one dead ahead. Each side wall has what the crew of a bomb bay reads.
export const scimitar = k =>
  tieBomber(k, {
    window(k, T) {
      const cy = 0.04,
        [R, r, Z, tip] = [0.68, 0.27, -0.93, -1.3],
        on = (i, q, z) => [Math.cos(((i + 0.5) / 8) * Math.PI * 2) * q, cy + Math.sin(((i + 0.5) / 8) * Math.PI * 2) * q, z],
        ring = (q, z) => Array.from({ length: 8 }, (_, i) => on(i, q, z));
      hoop(k, 0, cy, Z + 0.01, R + 0.03, 80, 0.05, 0.06, T.frame);
      hoop(k, 0, cy, Z + 0.043, R + 0.014, 80, 0.018, 0.016, T.gun);
      for (let i = 0; i < 24; i++) k.at(Math.cos(((i + 0.5) / 12) * Math.PI) * (R + 0.04), cy + Math.sin(((i + 0.5) / 12) * Math.PI) * (R + 0.04), Z + 0.0355, () => k.bolt(0.0065, T.steel));
      for (let i = 0; i < 8; i++) {
        k.beam([lerp(on(i, r, tip), on(i, R, Z), 0.012), on(i, R + 0.008, Z)], 0.026, 0.022, T.shell, { to: [0, cy, 0], r: 0.004 });
        k.at(...on(i, R - 0.012, Z + 0.004), 0, 0, ((i + 0.5) / 4) * Math.PI, () => k.box(0.04, 0.05, 0.034, T.frame, 0.005));
        k.at(...on(i, r, tip + 0.0145), () => k.bolt(0.006, T.steel));
        // (so far out that the middle of its straight edge is behind the round frame too)
        pane(k, on(i, r, tip - 0.008), on(i + 1, r, tip - 0.008), on(i + 1, R + 0.068, Z - 0.014), on(i, R + 0.068, Z - 0.014));
      }
      k.beam(ring(r, tip), 0.03, 0.028, T.shell, { closed: true, to: [0, cy, 0], r: 0.004 });
      pane(k, ...ring(r, tip - 0.008));
    },
    rest(k, T) {
      k.both(e => k.at(e * 0.905, 0.09, -0.04, 0, -e * HALF, 0, () => {
        k.at(0, 0, -0.035, () => k.box(0.46, 0.3, 0.07, T.tub, 0.008));
        board(k, T, 0.42, 0.26, e > 0 ? [
          [1.2, [[1, 'text', 'BOMB BAY', 1]]],
          [4, [[1, 'dials', '', [['HOIST', 0.3], ['LATCH', 0.7], ['TEMP', 0.45]]]]],
          [2, [[1, 'toggles', [['WARM', 1], ['LAMP', 1], ['VENT', 0], ['PUMP', 1]]]]]
        ] : [
          [1.2, [[1, 'text', 'WING FEED', 1]]],
          [4, [[1, 'dials', '', [['VOLTS L', 0.6], ['VOLTS R', 0.62]]], [1, 'readout', '', 'on', 5]]],
          [2.4, [[1, 'breakers', '', ['W1', 'W2', 'W3', 'W4', 'E1', 'E2', 'E3', 'E4']]]]
        ], { dots: 22 });
      }));
    }
  });

// ---------------------------------------------------------------- the TIE Defender

// TIE/D: the yard's best, for its best. The same ball with everything the others lack: shields with their own controls, a
// hyperdrive, a tractor beam; a padded chair and a console that curves round it, under cold white and blue light.
export function tieDefender(k) {
  const blue = 0x7cc8ff,
    T = works({ shell: paint(0x68717b, 0.38), frame: paint(0x8a949e, 0.36), tub: paint(0x434a53, 0.5), dark: paint(0x1b2027, 0.42), red: paint(0x2b5a86, 0.4), leather: soft(0x20262e, 0.45), lamp: blue, slot: '#8fd4ff', ink: '#d6dde4', face: '#20262d', card: '#2b5a86', keys: { r: '#ff4a32', w: '#e6edf4', g: '#58e090', b: '#5cb4ff', a: '#ffc050' } });
  tieBall(k, T);
  // (thin bright bars round a wide clear middle: this window was paid for)
  tieWindow(k, T, { hub: 0.66, sides: 64, spoke: 0.0095, bar: T.steel, rim: T.shell, lip: T.steel, shoes: false });
  // a hood of padding along the console's edge, and over the window a curved bar that shows the shields, fore and aft
  k.beam([[-0.267, -0.112, -0.55], [-0.262, -0.095, -0.515], [-0.245, -0.081, -0.5], [0.245, -0.081, -0.5], [0.262, -0.095, -0.515], [0.267, -0.112, -0.55]], 0.034, 0.02, T.leather, { to: [0, -0.4, -0.5], r: 0.007 });
  const over = i => [Math.sin(i) * 0.62, 0.05 + Math.cos(i) * 0.62, -0.8];
  k.beam([-0.62, -0.31, 0, 0.31, 0.62].map(over), 0.05, 0.075, T.shell, { to: [0, 0.05, 0.6], r: 0.012 });
  for (let i = 0; i < 14; i++) {
    const a = -0.55 + (i / 13) * 1.1,
      p = over(a);
    k.at(p[0] * 0.956, 0.05 + (p[1] - 0.05) * 0.956, -0.788, 0.42, 0, -a, () => k.at(0, 0, 0.026, () => k.lamp(0.034, 0.011, 0.004, blue, i % 13 ? 'shield' : 'shieldLow', { level: 1.4, body: T.dark })));
  }
  k.both(e => k.beam([over(e * 0.6), [e * 0.44, 0.7, -0.76]], 0.02, 0.02, T.steel, { to: [0, 0, 0] }));
  tieDesk(k, T, {
    casting: [[-0.26, -0.305], [0.26, -0.305], [0.335, -0.23], [0.34, -0.16], [0.318, -0.112], [0.262, -0.0755], [-0.262, -0.0755], [-0.318, -0.112], [-0.34, -0.16], [-0.335, -0.23]],
    row: [[3, 'studs', [['LASER', 'on', 'panel'], ['ION', 'on', 'panel'], ['LINK', 'on', 'target']]], [3, 'signs', [['SHIELD LOW', 'bad', 'shieldLow'], ['OVERDRIVE', 'on', 'boost']]], [4, 'toggles', [['WING 1', 1], ['WING 2', 1], ['WING 3', 1], ['TRACTOR', 1]]]],
    left: [[4, [[3, 'bars', [['shield', 'cool', 'SHLD'], ['hullLeft', 'good', 'HULL'], ['thrust', 'on', 'DRV'], ['speed', 'on', 'SPD']]]]], [2.6, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire'], ['ION', 'cool', 'ion'], ['PWR', 'on', 'power']]]]]],
    right: [[3, [[1, 'arms', 'WARHEADS', { cols: 6 }]]], [2.6, [[1, 'signs', [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'bad', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']]]]], [2, [[1, 'keys', '', ['wwbwwa', 'wbwwwr']]]]],
    cheeks: { x: 0.375, y: -0.17, z: -0.46, w: 0.15, h: 0.135, turn: 0.82 },
    warn: { y: -0.0815, z: -0.4815 }
  });
  sight(k, T, { x: 0.292, round: true, m: T.shell, trim: T.frame, arm: [[0.292, -0.08, -0.518], [0.294, -0.102, -0.53]], armR: 0.012 });
  tiePipes(k, T, 0.4);
  // (three wings: the two at the sides are set low, the third stands behind the hatch)
  k.both(e => k.at(0, 0, 0, 0, 0, -e * (HALF / 4), () => tieRoots(k, T, { cells: false, bench: false, sides: [e] })));
  tieHatch(k, T);
  tieFloor(k, T, 0.25);
  tieYoke(k, T);
  // the consoles come round the seat: shields under the left hand, the hyperdrive under the right
  shelf(k, T, -0.44, 0.19, -0.4, [
    [-0.26, 0.24, [[1, [[3, 'lever', 'DRIVE', 'throttle', ['FULL', 'IDLE'], KNOBS.block(T), { long: 0.085, wide: 0.05 }], [2, 'dials', '', [['OUTPUT', 0.7]]]]]]],
    [0.0, 0.24, [[1, [[1, 'text', 'SHIELDS', 0.9]]], [5, [[1, 'blank']]], [1.6, [[1, 'signs', [['FORE', 'cool', 'shield'], ['AFT', 'cool', 'shield']]]]]]]
  ]);
  // (how the shield lies round the craft: a ring in four parts round its outline)
  k.at(-0.44, -0.3915, 0.0, -HALF, 0, 0, () => {
    for (let i = 0; i < 4; i++) k.at(0, 0.0, 0.002, 0, 0, i * HALF + HALF / 2, () => k.torus(0.05, 0.006, T.gun, { seg: 12, tube: 8, arc: [0.12, HALF - 0.12] }));
    for (let i = 0; i < 4; i++) k.at(Math.cos(i * HALF) * 0.05, Math.sin(i * HALF) * 0.05, 0.007, 0, 0, i * HALF, () => k.lamp(0.01, 0.026, 0.005, blue, 'shield', { level: 1.6, body: T.dark }));
    k.ball(0.014, T.frame, { cut: 0.5 });
    for (let i = 0; i < 3; i++) k.at(0, 0, 0.004, 0, 0, (i / 3) * Math.PI * 2 + HALF, () => k.at(0.02, 0, 0, () => k.box(0.022, 0.006, 0.006, T.frame, 0.002)));
  });
  shelf(k, T, 0.44, 0.19, -0.4, [
    [-0.26, 0.24, [[1, [[2, 'text', 'HYPERDRIVE', 0.72]]], [2.6, [[1, 'readout', '', 'cool', 9]]], [3, [[1, 'guards', '', ['JUMP', 'ABORT']], [1, 'knob', 'RANGE']]]]],
    [0.0, 0.24, [[3, [[1, 'dials', 'TRACTOR BEAM', [['GRIP', 0.3], ['LOAD', 0.5]]]]], [2.4, [[1, 'speaker', 'COMMS'], [1, 'signs', [['WING', 'cool', 'comms']], 1]]]]]
  ]);
  k.both(e => {
    k.at(e * 0.44, -0.435, -0.13, () => {
      k.box(0.21, 0.06, 0.52, T.shell, 0.016);
      k.at(0, -0.145, 0, () => k.box(0.16, 0.24, 0.46, T.tub, 0.012));
    });
    // a padded rest for the forearm, and a line of light along the console's foot
    k.at(e * 0.44, -0.385, 0.235, () => (k.at(0, -0.18, 0, () => k.box(0.07, 0.28, 0.12, T.tub, 0.006)), k.pad(0.12, 0.05, 0.2, T.leather, 0.6), k.at(0, -0.03, 0, () => k.box(0.1, 0.03, 0.17, T.frame, 0.006))));
    k.at(e * 0.3345, -0.445, -0.13, 0, -e * HALF, 0, () => k.lamp(0.44, 0.006, 0.004, blue, 'power', { level: 0.9, body: T.dark }));
    // the roll of padding round the window's upper edge
    const pad = Array.from({ length: 9 }, (_, i) => [e * Math.sin(0.12 + i * 0.15) * 0.8, 0.05 + Math.cos(0.12 + i * 0.15) * 0.8, -0.79]);
    k.tube(pad, 0.026, T.leather, { steps: 22, seg: 10 });
  });
  // over the low roots the walls are quilted, four rolls to a side, with a line of light along the top
  k.both(e =>
    tieSide(k, e, 0.21, 0.945, w => {
      for (let i = 0; i < 4; i++) k.at(0, -0.12 + i * 0.09, 0.03, () => k.pad(w - 0.05, 0.094, 0.06, T.leather, 0.5));
      k.at(0, 0.185, 0.02, () => k.box(w - 0.03, 0.018, 0.03, T.frame, 0.004));
      k.at(0, -0.185, 0.02, () => k.box(w - 0.03, 0.018, 0.03, T.frame, 0.004));
      k.at(0, 0.185, 0.036, () => k.lamp(0.16, 0.007, 0.004, blue, 'power', { level: 1.2, body: T.dark }));
    })
  );
  tieAft(k, T, { ribs: 6, wide: 0.48, head: 0.1 });
  // ---- outside: three pairs of blades. The top one's tips stand over the window, the side ones' at its edges
  k.outer(() =>
    k.both(e => {
      tieBlade(k, T, [[e * 0.75, 2.6, -4.3], [e * 0.75, 2.5, 2.6], [e * 2.3, 3.5, 1.6], [e * 2.3, 3.5, -0.4]]);
      tieBlade(k, T, [[e * 2.8, -0.63, -4.3], [e * 2.6, -0.7, 2.6], [e * 4.2, 0.15, 1.6], [e * 4.2, 0.15, -0.4]]);
      for (const [x, y] of [[0.75, 2.6], [2.8, -0.63]]) pod(k, e * x, y, -4.9, [[0, 0], [0.03, 0.01], [0.03, 0.4], [0.055, 0.44], [0.055, 1]], T.gun, 10);
    })
  );
}

// ---------------------------------------------------------------- the TIE Advanced

// The commander's own: black gloss, nothing on show that is not needed, thin red lines where an edge has to be found. One
// board is for the squadron that follows it, and the chair has a coupling no other has: it feeds the suit of who sits there.
export function tieAdvanced(k) {
  const red = 0xff2418,
    T = works({ shell: paint(0x2d2f36, 0.24), frame: paint(0x4a4e56, 0.28), tub: paint(0x33363e, 0.34), dark: paint(0x08090a, 0.25), red: paint(0x6e100c, 0.28), leather: soft(0x0b0b0c, 0.3), gun: bare(0x55585e, 0.26), lamp: red, slot: '#ff2a1a', ink: '#c3c6ca', face: '#0f1012', keys: { r: '#ff2a1c', w: '#cfd3d8', g: '#cfd3d8', b: '#cfd3d8', a: '#ff6a3a' } });
  // the window: not round but eight-sided, at the end of a deep collar of eight black plates with a red line down each edge
  const cy = 0.04,
    oct = (r, z) => Array.from({ length: 8 }, (_, i) => [Math.cos(((i + 0.5) / 8) * Math.PI * 2) * r, cy + Math.sin(((i + 0.5) / 8) * Math.PI * 2) * r, z]),
    near = oct(0.8, -0.78),
    far = oct(0.755, -1.02),
    ball = Array.from({ length: 16 }, (_, i) => [Math.cos(((i + 0.5) / 16) * Math.PI * 2) * 0.835, 0.03 + Math.sin(((i + 0.5) / 16) * Math.PI * 2) * 0.835, -0.76]);
  // (the ball and its ribs stop where the collar begins, under the flange: ribs that went on would come through its plates)
  tieBall(k, T, undefined, [[-0.76, 0.835, 0.03], ...BALL.slice(1)], null, null, [0, 8]);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8,
      m = lerp(near[i], near[j], 0.5);
    wall(k, [near[i], near[j], far[j], far[i]], T.tub, [0, cy, -0.85]);
    wall(k, [near[i], near[j], ball[(i * 2 + 2) % 16], ball[(i * 2 + 1) % 16]], T.shell, [0, cy, 0]);
    wall(k, [near[j], ball[(i * 2 + 3) % 16], ball[(i * 2 + 2) % 16], lerp(near[j], near[i], 0.02)], T.shell, [0, cy, 0]);
    k.beam([near[i], lerp(near[i], far[i], 1.02)], 0.034, 0.03, T.frame, { to: [0, cy, -0.9], r: 0.006 });
    // (a spoke to each corner, broad at the foot, and a small hub: this one is aimed, not looked out of)
    const hub = lerp([0, cy, -1.02], far[i], 0.44);
    k.beam([lerp(hub, far[i], 0.014), lerp(hub, far[i], 0.55), far[i]], 0.018, 0.02, T.frame, { to: [0, cy, 0], r: 0.004 });
    k.at(...hub, 0, 0, 0, () => k.at(0, 0, 0.014, () => k.bolt(0.007, T.steel)));
    k.beam([lerp(m, lerp(near[i], near[j], 0.08), 1), lerp(near[i], near[j], 0.92)], 0.012, 0.012, T.gun, { to: [0, cy, 0], r: 0.003 });
  }
  k.beam(oct(0.8, -0.78), 0.05, 0.04, T.frame, { closed: true, to: [0, cy, 0], r: 0.008 });
  k.beam(oct(0.755, -1.02), 0.036, 0.04, T.frame, { closed: true, to: [0, cy, 0], r: 0.007 });
  // the flange the collar is bolted on by: it covers the seam where eight sides meet sixteen
  k.beam(oct(0.838, -0.764), 0.04, 0.1, T.frame, { closed: true, to: [0, cy, -0.764], r: 0.006 });
  k.beam(oct(0.755 * 0.44, -1.02), 0.022, 0.028, T.frame, { closed: true, to: [0, cy, 0], r: 0.004 });
  pane(k, ...oct(0.755, -1.03));
  tieDesk(k, T, {
    casting: [[-0.21, -0.32], [0.21, -0.32], [0.355, -0.2], [0.355, -0.13], [0.285, -0.0755], [-0.285, -0.0755], [-0.355, -0.13], [-0.355, -0.2]],
    row: [[2, 'studs', [['GUNS', 'bad', 'panel'], ['LINK', 'bad', 'target']]], [3, 'signs', [['SHIELD LOW', 'bad', 'shieldLow'], ['OVERDRIVE', 'bad', 'boost']]], [2, 'studs', [['SEAL', 'bad', 'power'], ['HAIL', 'bad', 'comms']]]],
    left: [[2, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire'], ['ION', 'cool', 'ion'], ['POWER', 'bad', 'power']]]]], [3.6, [[1, 'dials', 'SUIT', [['AIR', 0.8], ['CELL', 0.7]]]]], [3, [[1, 'toggles', [['MASK', 1], ['WARM', 1], ['PURGE', 0]]]]]],
    right: [[3, [[1, 'arms', 'ORDNANCE', { cols: 3, color: 'bad' }]]], [3.4, [[1.3, 'dials', 'ENGINES', [['1', 0.62], ['2', 0.62]]], [0.8, 'knob', 'TRIM', 7]]], [1.8, [[1, 'signs', [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'bad', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']]]]]],
    cheeks: { x: 0.38, y: -0.166, z: -0.462, w: 0.15, h: 0.135, turn: 0.78 }
  });
  sight(k, T, { x: 0.286, round: true, m: T.shell, trim: T.red, arm: [[0.292, -0.08, -0.518], [0.294, -0.102, -0.53]], armR: 0.012 });
  tieRoots(k, T, { cells: false, open: false });
  tieHatch(k, T);
  tieFloor(k, T, 0.2);
  tieYoke(k, T);
  // the wings' roots are shut away: a lacquered door of two leaves, eight-sided like the window, with the one line that says
  // there is power behind it, and a smooth cover over the bars that run forward from there
  const door = r => Array.from({ length: 8 }, (_, i) => [Math.cos(((i + 0.5) / 8) * Math.PI * 2) * r, Math.sin(((i + 0.5) / 8) * Math.PI * 2) * r]);
  k.both(e => {
    k.at(e * 0.955, 0.06, -0.04, 0, -e * HALF, 0, () => {
      k.prism(door(0.37), 0.03, T.frame, 0.008);
      k.at(0, 0, 0.026, () => {
        for (const q of [1, -1]) {
          const leaf = (q > 0 ? [6, 7, 0, 1] : [2, 3, 4, 5]).map(i => door(0.315)[i]);
          k.prism([[q * 0.007, leaf[0][1]], ...leaf, [q * 0.007, leaf[3][1]]], 0.03, T.shell, 0.007);
        }
        k.at(0, 0, 0.004, 0, 0, HALF, () => k.lamp(0.44, 0.006, 0.004, red, 'power', { level: 1.1, body: T.dark }));
        // hinges at the outer edges, and the turn-lock across the seam
        for (const q of [1, -1]) for (const y of [-0.09, 0.09]) k.at(q * 0.302, y, 0.012, () => k.cyl(0.011, 0.011, 0.07, T.gun, 14));
        k.at(0, -0.01, 0.0145, HALF, 0, 0, () => k.lathe([[0, 0.022], [0.03, 0.022], [0.036, 0.016], [0.04, -0.006]].reverse(), T.gun, { seg: 28 }));
        k.at(0, -0.01, 0.0405, () => k.box(0.058, 0.011, 0.01, T.steel, 0.003));
      });
    });
    // (it keeps the same way off the wall as far as the ball's own hoop, and stops against that)
    const run = o => [[0.925 + o, -0.38], [0.898 + o, -0.45], [0.834 + o, -0.685]].map(([x, z]) => [e * x, 0.06, z]);
    k.beam(run(0), 0.3, 0.036, T.shell, { to: [0, 0.06, -0.4], r: 0.01 });
    k.beam(run(-0.018), 0.012, 0.012, T.red, { to: [0, 0.06, -0.4], r: 0.002 });
  });
  k.both(e => {
    // red lines: one in the middle of each plate of the window's collar, and along each console's edge
    for (const a of [0, HALF / 2, HALF]) if (a < HALF || e > 0) k.at(e * Math.cos(a) * 0.722, cy + Math.sin(a) * 0.722, -0.915, 0, 0, e > 0 ? a : Math.PI - a, () => k.at(0, 0, 0, 0, -HALF, 0, () => k.at(0, 0, 0.001, 0, 0, HALF, () => k.lamp(0.25, 0.007, 0.004, red, 'power', { level: 1.1, body: T.dark }))));
    k.at(e * 0.45, -0.44, -0.1, () => {
      k.box(0.2, 0.06, 0.54, T.shell, 0.02);
      k.at(0, -0.15, 0, () => k.box(0.15, 0.25, 0.48, T.tub, 0.012));
      k.at(-e * 0.1005, 0.008, 0, 0, -e * HALF, 0, () => k.lamp(0.47, 0.004, 0.003, red, 'power', { level: 1.1, body: T.dark }));
    });
    // shoulders: the hull is wide here, so the wall behind each hand is a deep bay with the drive's coolers in it
    k.at(e * 0.8, -0.34, -0.1, 0, -e * HALF, 0, () => {
      k.box(0.46, 0.2, 0.05, T.shell, 0.014);
      for (let i = 0; i < 11; i++) k.at(-0.19 + i * 0.038, 0, 0.034, 0, 0.35, 0, () => k.box(0.004, 0.155, 0.03, T.frame, 0.001));
    });
  });
  shelf(k, T, -0.45, 0.17, -0.408, [
    [-0.25, 0.22, [[1, [[3, 'lever', '', 'throttle', ['', ''], KNOBS.bar(T), { long: 0.085, wide: 0.05 }], [2, 'bars', [['speed', 'bad', 'SPD']]]]]]],
    // the squadron: who flies where, and one key to call each
    [0.0, 0.24, [[1, [[1, 'text', 'SQUADRON', 0.7]]], [4, [[1, 'keys', '', ['.w.', 'w.w', '...', 'w.w']]]], [1.4, [[1, 'signs', [['SENT', 'bad', 'comms']], 1]]]]]
  ]);
  shelf(k, T, 0.45, 0.17, -0.408, [
    [-0.25, 0.22, [[1, [[1, 'text', 'HYPERDRIVE', 0.62]]], [2.4, [[1, 'readout', '', 'bad', 6]]], [2.4, [[1, 'guards', '', ['JUMP']], [1, 'knob', 'RANGE']]]]],
    [0.0, 0.24, [[1, [[1, 'text', 'SUIT', 0.7]]], [3, [[1, 'dials', '', [['BREATH', 0.62], ['POWER', 0.8]]]]], [3, [[1, 'socket', '', 1]]]]]
  ]);
  // the suit's coupling: a jointed arm from the wall to a plug at the chair's side
  k.at(0.45, -0.398, 0.072, () => k.cyl(0.024, 0.021, 0.03, T.gun, 18));
  k.tube([[0.45, -0.39, 0.072], [0.45, -0.32, 0.08], [0.41, -0.27, 0.17], [0.32, -0.27, 0.24], [0.26, -0.3, 0.26]], 0.017, T.rubber, { ribs: 80 });
  k.at(0.25, -0.305, 0.262, 0, 0, 0.9, () => (k.cyl(0.022, 0.026, 0.05, T.gun, 18), k.at(0, 0.026, 0, () => k.torus(0.02, 0.004, T.red, { seg: 18, tube: 6 }))));
  // over the roots: what the squadron says to each other, heard here whether it knows or not
  tieSide(k, 1, 0.52, 0.965, () => k.at(0.02, 0, 0.012, () => board(k, T, 0.3, 0.2, [[1, [[1, 'text', 'ALL FLIGHTS', 0.7]]], [4, [[2, 'speaker', ''], [2, 'readout', '', 'bad', 13]]], [1.6, [[1, 'studs', [['A', 'bad', 'comms'], ['B', 'bad', 'panel'], ['C', 'bad', 'panel'], ['D', 'bad', 'panel']]]]]], { body: 0.03, dots: 18 })));
  tieAft(k, T, { ribs: 2, wide: 0.52, head: 0.1 });
  // ---- outside: the wings stand up from wide shoulders and bend in over the ball
  k.outer(() => k.both(e => tieBlade(k, T, [[e * 3.45, 0.95, -2.9], [e * 3.45, 0.95, 4.4], [e * 2.0, 2.45, 3.4], [e * 2.0, 2.45, -1.9]])));
}

// ---------------------------------------------------------------- the TIE Phantom

// V38: not a ball but a cone, and most of what is in it hides it. The cloak's coils go right round the cabin, fed from a case
// of crystal at the pilot's right; every other thing is as small as it can be, and nothing shines that need not.
const CONE = [[-0.93, 0.725, 0.04], [-0.6, 0.79, 0.03], [-0.24, 0.86, 0.02], [0.2, 0.93, 0], [0.52, 0.82, 0], [0.7, 0.56, 0]];
function phantomWindow(k, T) {
  tieBall(k, T, [], CONE, [-0.955, 0.722, 0.04]);
  // the window: one clear round pane ahead, and glass over it with three bars, run up under the hull's own plates. From the
  // horizon down it is shut: six plates of armour, lapped, with the bow's coil behind them
  const cy = 0.02,
    Z = -0.93,
    R = 0.7,
    r = 0.4,
    on = (a, q, z = Z) => [Math.cos(a) * q, cy + Math.sin(a) * q, z];
  hoop(k, 0, cy, Z + 0.005, r, 64, 0.034, 0.05, T.frame);
  hoop(k, 0, cy, Z + 0.032, r - 0.006, 64, 0.01, 0.01, T.steel);
  for (let i = 0; i < 20; i++) k.at(...on(((i + 0.5) / 20) * Math.PI * 2, r + 0.004, Z + 0.031), () => k.bolt(0.0045, T.steel));
  for (const a of [HALF / 2, HALF, HALF * 1.5]) k.beam([on(a, r + 0.016), on(a, R + 0.02)], 0.026, 0.026, T.frame, { to: [0, cy, 0], r: 0.004 });
  k.both(e => k.beam([[e * (r + 0.012), cy, Z + 0.004], [e * (R + 0.02), cy, Z + 0.004]], 0.05, 0.04, T.frame, { to: [0, cy, 0], r: 0.006 }));
  for (let i = 0; i < 6; i++) {
    const a = -(i / 6) * Math.PI,
      b = -((i + 1) / 6) * Math.PI,
      z = Z + (i % 2 ? 0.0 : 0.012);
    wall(k, [on(b, r, z), on(a, r, z), on(a, R + 0.04, z), on(b, R + 0.04, z)], i % 2 ? T.shell : T.tub, [0, 0, 0]);
    k.beam([on(a, r + 0.02, Z + 0.016), on(a, R - 0.03, Z + 0.016), on(a, R + 0.01, Z - 0.03)], 0.022, 0.014, T.gun, { to: [0, cy, 0], r: 0.003 });
    for (const q of [0.3, 0.7]) k.at(...on(a + (b - a) * 0.15, r + (R - r) * q, z + 0.001), () => k.bolt(0.006, T.steel));
  }
  // (the hull's edge over the glass)
  k.beam(Array.from({ length: 41 }, (_, i) => on((i / 40) * Math.PI, R + 0.025, Z + 0.01)), 0.045, 0.05, T.shell, { to: [0, cy, 0], r: 0.008 });
  // (and the ribs under it, each in a shoe on the armour's rim)
  for (let i = 8; i < 16; i += 2) {
    const a = ((i + 0.5) / 16) * Math.PI * 2;
    k.at(Math.cos(a) * 0.716, 0.04 + Math.sin(a) * 0.716, -0.945, 0, 0, a, () => k.box(0.05, 0.046, 0.05, T.frame, 0.006));
  }
  // (where it comes down on the armour, a block holds both)
  k.both(e => k.at(e * (R + 0.02), cy - 0.004, Z + 0.022, () => {
    k.box(0.085, 0.09, 0.07, T.frame, 0.007);
    for (const y of [-0.028, 0.028]) k.at(0, y, 0.0352, () => k.bolt(0.0065, T.steel));
  }));
  const upper = Array.from({ length: 17 }, (_, i) => on((i / 16) * Math.PI, R + 0.03, Z - 0.012));
  pane(k, ...upper);
  pane(k, ...Array.from({ length: 13 }, (_, i) => on(Math.PI + (i / 12) * Math.PI, r, Z - 0.012)));
}
export function tiePhantom(k, own = null) {
  const violet = 0x9a7cff,
    T = works({ shell: paint(0x2b2d3c, 0.4), frame: paint(0x44475a, 0.38), tub: paint(0x20222d, 0.5), dark: paint(0x121319, 0.4), red: paint(0x4a3a86, 0.36), steel: bare(0x9a9cab, 0.28), lamp: violet, slot: '#a68cff', ink: '#c6c6dc', face: '#171822', card: '#4a3a86', keys: { r: '#ff4a5a', w: '#d8d6f0', g: '#8f7cff', b: '#6aa4ff', a: '#c48cff' }, hull: paint(0x2a2748, 0.5), cell: paint(0x191538, 0.32) });
  const copper = bare(0xa8683a, 0.3);
  if (own) {
    tieBall(k, T, [], CONE, null, (j, i) => j < 2 && (i < 7 || i === 15));
    tieWindow(k, T, { spoke: 0.016, bar: T.frame, rim: T.shell });
    // (the ribs between the panes stand on the window's frame, each in a shoe)
    for (let i = 1; i < 16; i += 2) {
      const a = ((i + 1) / 16) * Math.PI * 2;
      k.at(Math.cos(a) * 0.712, 0.04 + Math.sin(a) * 0.712, -0.905, 0, 0, a, () => k.box(0.05, 0.05, 0.052, T.shell, 0.006));
    }
  } else phantomWindow(k, T);
  tieDesk(k, T, {
    casting: [[-0.17, -0.33], [0.17, -0.33], [0.32, -0.245], [0.345, -0.16], [0.262, -0.0755], [-0.262, -0.0755], [-0.345, -0.16], [-0.32, -0.245]],
    row: [[3, 'signs', [['SHIELD LOW', 'bad', 'shieldLow'], ['OVERDRIVE', 'on', 'boost']]], [2, 'studs', [['SILENT', 'on', 'panel'], ['COOL', 'on', 'panel']]], [2, 'toggles', [['TRACK', 1], ['LAMPS', 1]]]],
    left: [[4, [[3, 'bars', [['shield', 'cool', 'SHLD'], ['hullLeft', 'on', 'HULL'], ['thrust', 'on', 'DRV'], ['speed', 'on', 'SPD']]]]], [2.6, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire'], ['ION', 'cool', 'ion'], ['PWR', 'on', 'power']]]]]],
    right: [[3, [[1, 'arms', 'ORDNANCE', { cols: 6 }]]], [2.6, [[1, 'signs', [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'bad', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']]]]], [2, [[1, 'keys', '', ['wggwwr']]]]],
    cloth: T.shell,
    far: 0.36, // (no wider than the desk looks from the seat, or its corners show past it as blades)
    cheeks: { x: 0.368, y: -0.172, z: -0.462, w: 0.145, h: 0.135, turn: 0.72 }
  });
  sight(k, T, { x: 0.286, round: true, m: T.shell, trim: T.frame, arm: [[0.292, -0.08, -0.518], [0.294, -0.102, -0.53]], armR: 0.012 });
  tieFloor(k, T, 0.16);
  tieYoke(k, T);
  // ---- the coils: four, each a ring of windings held off the hull by clamps, open where the console and the floor are
  // (with glass over the pilot they stand close together behind it)
  const COILS = own ? [[-0.17, 0.816, 0.018], [-0.02, 0.838, 0.012], [0.13, 0.861, 0.004], [0.3, 0.84, 0]] : [[-0.7, 0.718, 0.031], [-0.41, 0.776, 0.024], [-0.06, 0.832, 0.014], [0.3, 0.84, 0]];
  COILS.forEach(([z, r, y], n) => {
    const ring = q => Array.from({ length: 25 }, (_, i) => {
      const a = -0.42 + (i / 24) * (Math.PI + 0.84);
      return [Math.cos(a) * (r + q), y + Math.sin(a) * (r + q), z];
    });
    k.tube(ring(0), 0.021, copper, { steps: 72, seg: 12 });
    k.tube(ring(0.004).map(p => [p[0], p[1], p[2] + 0.03]), 0.007, T.rubber, { steps: 48 });
    for (let i = 0; i < 7; i++) {
      const a = -0.42 + (i / 6) * (Math.PI + 0.84);
      k.at(Math.cos(a) * (r + 0.004), y + Math.sin(a) * (r + 0.004), z + 0.004, 0, 0, a + HALF, () => {
        k.box(0.05, 0.075, 0.074, T.frame, 0.007);
        // (its lamp towards the pilot: which coil is charged)
        k.at(0, 0.0385, 0, -HALF, 0, 0, () => k.lamp(0.026, 0.006, 0.003, violet, n === 1 ? 'boost' : 'power', { level: 1.3, body: T.dark }));
        for (const q of [-1, 1]) k.at(q * 0.016, 0.038, 0.025, -HALF, 0, 0, () => k.bolt(0.005, T.steel));
      });
    }
  });
  // bus bars from coil to coil, along both sides
  k.both(e => {
    for (const [a, m] of [[0.02, T.gun], [0.1, copper]]) {
      // (laid over the windings and screwed down on each)
      const on = ([z, r, y], o = 0.024) => [e * Math.cos(a) * (r - o), y + Math.sin(a) * (r - o), z],
        // (from the frame ahead of the first to the frame behind the last: short of its far edge, or from the seat the ends show in the glass)
        ends = own ? [[-0.232, 0.828, 0.02], [0.512, 0.793, 0]] : [[-0.77, 0.735, 0.035], [0.512, 0.793, 0]];
      const kept = k.ends.length;
      k.beam([on(ends[0], 0), ...COILS.map(c => on(c)), on(ends[1], 0.03)], 0.03, 0.01, m, { to: [0, 0, 0], r: 0.003 });
      if (own) k.ends.length = kept; // (they lie on the frames and are screwed to them: no shoe)
      for (const p of [...COILS.map(c => on(c, 0.03)), on([0.496, 0.796, 0], 0.036), ...(own ? [on([-0.22, 0.828, 0.02], 0.012)] : [])]) k.at(...p, 0, -e * HALF, 0, () => k.bolt(0.006, T.steel));
      // (where each goes into the hull, a gland round it)
      if (!own) k.at(...on([-0.755, 0.738, 0.035], 0.004), 0, -e * (HALF + 0.12), -a * e, () => k.box(0.05, 0.052, 0.022, T.frame, 0.006));
    }
    k.at(e * 0.45, -0.44, -0.1, () => {
      k.box(0.19, 0.05, 0.52, T.shell, 0.01);
      k.at(0, -0.14, 0, () => k.box(0.15, 0.24, 0.46, T.tub, 0.006));
    });
  });
  shelf(k, T, -0.45, 0.17, -0.415, [
    [-0.24, 0.22, [[1, [[3, 'lever', 'DRIVE', 'throttle', ['FULL', 'IDLE'], KNOBS.ball(T), { long: 0.085, wide: 0.05 }], [2, 'dials', '', [['HEAT', 0.35]]]]]]],
    [0.0, 0.24, [[1, [[1, 'text', 'CLOAK', 0.9]]], [3, [[1, 'dials', '', [['COIL', 0.8], ['PHASE', 0.55]]]]], [3, [[1, 'guards', '', ['FIELD']], [1, 'knob', 'TUNE']]]]]
  ]);
  shelf(k, T, 0.45, 0.17, -0.415, [[-0.24, 0.22, [[2, [[1, 'speaker', 'COMMS'], [1, 'signs', [['RECEIVE', 'on', 'comms']], 1]]], [2, [[1, 'readout', '', 'on', 8]]], [1.6, [[1, 'card', 'ORDERS', '#4a3a86']]]]]]);
  // the crystal: a rough violet spar in a cage of glass and rods, lit from its foot
  k.at(0.45, -0.413, 0.0, () => {
    k.cyl(0.062, 0.056, 0.03, T.gun, 26);
    k.at(0, 0.016, 0, -HALF, 0, 0, () => k.lamp(0.07, 0.07, 0.004, violet, 'panel', { round: true, level: 0.7, body: T.dark }));
    for (let i = 0; i < 5; i++) k.at(Math.cos((i / 5) * Math.PI * 2) * 0.05, 0.085, Math.sin((i / 5) * Math.PI * 2) * 0.05, () => k.cyl(0.0045, 0.0045, 0.15, T.steel, 8));
    k.at(0, 0.165, 0, () => k.cyl(0.056, 0.062, 0.02, T.gun, 26));
    const spar = paint(0x7a5cff, 0.12);
    for (const [x, z, l, r, t] of [[0, 0, 0.12, 0.016, 0.08], [0.014, 0.01, 0.085, 0.011, -0.25], [-0.015, 0.008, 0.07, 0.01, 0.3], [0.004, -0.016, 0.06, 0.009, 0.1]])
      k.at(x, 0.02, z, t * 0.6, 0.5, -t, () => k.lathe([[r * 0.8, 0], [r, l * 0.2], [r * 0.85, l * 0.75], [0.0005, l]], spar, { seg: 6, sharp: 0.1 }));
    // (what it gives goes up a hose to the coil beside it, through a gland)
    const [z, r, y] = COILS[own ? 1 : 2],
      to = q => [Math.cos(-0.075) * q - 0.45, y + Math.sin(-0.075) * q + 0.413, z];
    k.tube([[0.0, 0.175, 0], [0.02, 0.23, 0.02], [0.14, 0.27, 0.04], [0.27, 0.3, z + 0.03], to(r - 0.07), to(r - 0.02)], 0.012, T.rubber, { ribs: 90 });
    k.at(...to(r - 0.027), 0, 0, HALF - 0.075, () => k.cyl(0.021, 0.021, 0.03, T.steel, 6, 0.002));
  });
  // overhead: what the pilot switches when it is time not to be seen
  k.at(0, 0.62, -0.62, 1.0, 0, 0, () => board(k, T, 0.3, 0.09, [[1, [[1, 'text', 'COILS', 0.9]]], [1.6, [[3, 'toggles', [['', 1], ['', 1], ['', 1], ['', 1]]], [1, 'signs', [['CHARGE', 'on', 'power']]]]]], { body: 0.04, dots: 22 }));
  if (own) k.both(e => k.beam([[e * 0.11, 0.66, -0.6], [e * 0.006, 0.797, -0.665]], 0.02, 0.012, T.frame, { to: [0, 0.5, -0.4], r: 0.003 }));
  else k.both(e => k.tube([[e * 0.12, 0.655, -0.61], [e * 0.13, 0.71, -0.64], [e * 0.13, 0.74, -0.69]], 0.008, T.rubber));
  tieAft(k, T, { ribs: 5, wide: 0.42 });
  // ---- outside: three long blades. One over the window, its tip dead ahead of the pilot and high; two low at the sides
  k.outer(() => {
    tieBlade(k, T, [[0, 2.4, -5.5], [0, 1.9, 1.5], [0, 4.6, 2.5], [0, 4.2, 1]]);
    k.both(e => tieBlade(k, T, [[e * 2.0, -1.2, -5.4], [e * 1.9, -1.1, 1.5], [e * 4, -2.4, 2.5], [e * 3.8, -2.3, 1]]));
    pod(k, 0, 2.8, -6.1, [[0, 0], [0.035, 0.01], [0.035, 0.4], [0.06, 0.44], [0.06, 1.1]], T.gun, 10);
    k.both(e => pod(k, e * 2, -1.2, -6.0, [[0, 0], [0.035, 0.01], [0.035, 0.4], [0.06, 0.44], [0.06, 1.1]], T.gun, 10));
  });
}
// The V38 of the last years of the war: the same craft with a long nose of glass. A round window of eight panes, and from its
// rim four long ones run back over the pilot: two overhead, one down each side to the horizon.
export const tieV38 = k => tiePhantom(k, true);
