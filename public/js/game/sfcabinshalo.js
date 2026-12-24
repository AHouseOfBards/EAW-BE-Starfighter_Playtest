// The cabins of Humanity's Retaliation's craft (sfcockpitcabins.js has the table).

import { along, armRest, board, bottle, breakers, cage, cards, casting, caution, cheek, dashFace, deck, flip, framed, gauge, grip, guarded, HALF, keys, KNOBS, latch, lerp, lever, limb, loft, loom, mask, materials, nose, onePilot, onWall, pane, pedals, pod, quilt, rounded, screens, seat, shelf, shell, sight, skin, slab, stick, strip, wall } from './sfcabinparts.js';
import { bare, paint, plate, soft } from './sfcockpitkit.js';

const HAZ = paint(0xc79a1e, 0.5);

// ---------------------------------------------------------------- the UNSC Broadsword

// F-41: a wide bubble with one thin hoop across it, two warning boxes hung on the hoop, and a deep oval tub. The screens
// stand free on the coaming, each a separate box in its own hood, cyan; the rest is small amber lamps. Blue-grey service
// paint, stencils, stick at the right hand and throttle at the left, a clear floor between.
const U = {
  shell: paint(0x4b535d, 0.5),
  frame: paint(0x59626d, 0.45),
  dark: paint(0x1a1d21, 0.6),
  tub: paint(0x333a42, 0.58),
  steel: bare(0x969ba1, 0.34),
  gun: bare(0x4c5157, 0.42),
  floor: plate(0x565c63),
  leather: soft(0x2c3136, 0.62),
  roll: soft(0x15171a, 0.75),
  rubber: soft(0x101113, 0.7),
  web: soft(0x59604c, 0.85),
  ochre: paint(0xa9742a, 0.5),
  hull: paint(0x707a8a, 0.55),
  white: paint(0xb9bfc6, 0.6)
};
const U_KIT = { plate: U.gun, bolt: U.steel, rubber: U.rubber, shaft: U.gun, grip: U.rubber, head: U.dark, trigger: U.ochre, tread: U.floor, frame: U.gun, leather: U.leather, web: U.web, dark: U.dark };
const U_PANEL = '#262b31',
  U_INK = '#c6ccd2',
  U_KEYS = { a: '#ffab3d', w: '#dfe6ec', b: '#4cc4ff', r: '#ff4d32', g: '#54d98a' };

export function broadsword(k) {
  // ---- the bubble: an oval sill, the hoop, and the tail frame it closes on
  const hoopAt = a => [Math.cos(a) * 0.62, -0.115 + Math.sin(a) * 0.415, -0.63 - Math.sin(a) * 0.23], // (leans ahead, so it stands over the view as it does in the craft)
    tailAt = a => [Math.cos(a) * 0.6, -0.03 + Math.sin(a) * 0.52, 0.42 - Math.sin(a) * 0.06],
    M = 16,
    arc = f => Array.from({ length: M + 1 }, (_, i) => f((i / M) * Math.PI));
  const H = arc(hoopAt),
    B = arc(tailAt);
  // the front of the sill, from the right foot of the hoop round to the left
  const F = arc(a => [Math.cos(a) * 0.62, -0.115 - Math.sin(a) * 0.03, -0.63 - Math.sin(a) * 0.36]);
  const side = e => [[e * 0.62, -0.115, -0.63], [e * 0.665, -0.09, -0.3], [e * 0.66, -0.06, 0.05], [e * 0.6, -0.03, 0.42]];
  k.beam(H, 0.026, 0.034, U.frame, { to: [0, -0.1, -0.5], r: 0.006 });
  k.beam(H, 0.009, 0.005, U.dark, { to: [0, -0.1, -0.5], r: 0.0015, off: 0.0185 });
  k.beam(B, 0.07, 0.05, U.shell, { to: [0, 0, 0.4], r: 0.01 });
  k.beam(B, 0.03, 0.014, U.rubber, { to: [0, 0, 0.4], r: 0.004, off: 0.03 });
  k.beam(F, 0.045, 0.04, U.shell, { to: [0, 0.6, -0.6], r: 0.008 });
  for (let i = 2; i < M - 1; i += 2) k.bolts(H[i].map((v, q) => v - [0, 0.0, -0.0155][q]), H[i], 1, 0.0042, U.steel, [0, 0, 1]);
  k.both(e => {
    k.beam(side(e), 0.055, 0.045, U.shell, { to: [0, 0.6, -0.1], r: 0.009 });
    k.beam(side(e), 0.018, 0.012, U.rubber, { to: [0, 0.6, -0.1], r: 0.003, off: 0.026 });
    k.at(e * 0.608, -0.105, -0.63, 0, 0, e * 0.15, () => {
      k.box(0.05, 0.085, 0.07, U.shell, 0.009);
      for (const z of [-0.02, 0.02]) k.at(-e * 0.0255, 0.015, z, 0, -e * HALF, 0, () => k.bolt(0.0055, U.steel));
    });
  });
  // glass: the screen ahead of the hoop, and the hood behind it
  for (let i = 0; i < M; i++) {
    const m = (a, b) => a.map((v, q) => (v + b[q]) / 2 + (q === 1 ? 0.03 : q === 2 ? -0.045 : 0)),
      c = m(F[i], H[i]),
      d = m(F[i + 1], H[i + 1]);
    pane(k, F[i], F[i + 1], d, c);
    pane(k, c, d, H[i + 1], H[i]);
    pane(k, H[i], H[i + 1], B[i + 1], B[i]);
  }
  // (between the sill's sides and the hood's lowest edge)
  k.both(e => {
    const p = side(e);
    pane(k, p[0], p[1], p[2], p[3]);
  });

  // ---- the two boxes on the hoop: warnings to the left, missiles to the right, each on a clamp
  k.both(e => {
    const a = e > 0 ? 0.92 : Math.PI - 0.92,
      p = hoopAt(a);
    k.at(p[0] + e * 0.012, p[1] + 0.05, p[2] + 0.02, 0.36, -e * 0.45, -e * 0.2, () => {
      k.box(0.12, 0.05, 0.045, U.shell, 0.008);
      k.at(-e * 0.012, -0.034, -0.012, 0, 0, 0, () => k.box(0.034, 0.034, 0.03, U.gun, 0.004));
      k.both(q => k.at(q * 0.0545, 0, 0.023, () => k.bolt(0.0032, U.steel)));
      k.at(0, 0, 0.0232, () => {
        k.box(0.098, 0.04, 0.004, U.dark, 0.0015);
        if (e < 0) {
          k.at(-0.025, 0.0095, 0.002, () => k.sign('MISSILE', 0.043, 0.014, 0xff3a20, 'warn', { size: 0.62 }));
          k.at(0.025, 0.0095, 0.002, () => k.sign('GUNS HOT', 0.043, 0.014, 0xffa030, 'heat', { size: 0.62 }));
          k.at(-0.025, -0.0095, 0.002, () => k.sign('HULL', 0.043, 0.014, 0xff3a20, 'hull', { size: 0.62 }));
          k.at(0.025, -0.0095, 0.002, () => k.sign('SHIELD', 0.043, 0.014, 0xffa030, 'shieldLow', { size: 0.62 }));
        } else {
          for (let i = 0; i < 6; i++) k.at(-0.036 + (i % 3) * 0.0215, 0.0095 - Math.floor(i / 3) * 0.019, 0.002, () => k.lamp(0.016, 0.012, 0.004, 0xffa030, 'arm' + (i + 1), { level: 1.4, body: U.gun }));
          k.at(0.034, 0, 0.002, () => k.sign('LOCK', 0.02, 0.028, 0xff3a20, 'lock', { size: 0.5 }));
        }
      });
    });
    // its cable, down the hoop
    k.tube([0.92, 0.7, 0.45, 0.2, 0.05].map(b => {
      const q = hoopAt(e > 0 ? b : Math.PI - b);
      return [q[0] * 0.975, q[1] - 0.004, q[2] + 0.018];
    }), 0.0042, U.rubber);
  });

  // ---- the coaming: a deck of black cloth, lower than the sill, the screens standing on it
  const deck = [[-0.6, -0.15, -0.62], [-0.3, -0.155, -0.93], [0.3, -0.155, -0.93], [0.6, -0.15, -0.62]];
  wall(k, [[-0.42, -0.235, -0.53], [0.42, -0.235, -0.53], deck[2], deck[1]], U.roll, [0, 1, 0]);
  k.both(e => wall(k, [[e * 0.42, -0.235, -0.53], [e * 0.62, -0.17, -0.42], [e * 0.6, -0.15, -0.62], [e * 0.3, -0.155, -0.93]], U.roll, [0, 1, 0]));
  k.beam([[-0.62, -0.18, -0.4], [-0.42, -0.24, -0.515], [0.42, -0.24, -0.515], [0.62, -0.18, -0.4]], 0.05, 0.03, U.roll, { to: [0, 2, 0], r: 0.01 });
  // (and the skin under the front of the sill, down to the deck)
  for (let i = 0; i < M; i++) wall(k, [F[i], F[i + 1], [F[i + 1][0], -0.36, F[i + 1][2]], [F[i][0], -0.36, F[i][2]]], U.tub, [0, -0.2, -0.4]);
  // each screen's box: a hood, a bezel with its row of keys, a stalk
  for (const [x, z, ry, bay, name] of [[-0.1745, -0.524, 0.2, 0, 'SENSORS'], [0, -0.545, 0, 1, 'TARGET'], [0.1745, -0.524, -0.2, 2, 'SHIP']])
    k.at(x, -0.159, z, -0.11, ry, 0, () => {
      const w = bay === 1 ? 0.1545 : 0.1438,
        h = 0.1178;
      k.screen(bay);
      k.at(0, -0.004, -0.031, () => k.box(w + 0.014, h + 0.02, 0.06, U.shell, 0.009, { no: '+z' }));
      for (const e of [-1, 1]) k.at(e * (w / 2 + 0.0035), 0, 0.003, () => k.box(0.0075, h + 0.012, 0.02, U.shell, 0.0025));
      k.at(0, h / 2 + 0.003, 0.012, () => k.box(w + 0.015, 0.006, 0.042, U.dark, 0.002));
      k.at(0, -h / 2 - 0.0065, 0.004, () => {
        k.panel(w + 0.008, 0.012, p => {
          p.face(U_PANEL);
          for (let i = 0; i < 6; i++) p.key(1.1 + i * 1.55, 0.32, 1.05, 0.55, i === 2 || i === 5 ? '#ffab3d' : '#30363d', { lit: i === 2 || i === 5 ? 0.6 : 0 });
          p.text(name, p.w - 2.4, 0.62, 0.42, U_INK);
        }, U.shell);
      });
      for (const e of [-1, 1]) k.at(e * (w / 2 + 0.0035), h / 2 - 0.006, 0.0132, () => k.bolt(0.0026, U.steel));
      k.at(0, -0.085, -0.045, () => k.cyl(0.018, 0.024, 0.05, U.gun, 14));
      k.tube([[0.03, -0.03, -0.06], [0.036, -0.07, -0.085], [0.02, -0.1, -0.07]], 0.005, U.rubber);
    });
  // under the coaming: the main switches
  wall(k, [[-0.42, -0.245, -0.508], [0.42, -0.245, -0.508], [0.38, -0.36, -0.55], [-0.38, -0.36, -0.55]], U.shell);
  k.at(0, -0.29, -0.521, -0.35, 0, 0, () => {
    k.panel(0.6, 0.065, p => {
      p.face(U_PANEL).corners(0.45, 0.2).worn(20, 3, 3).worn(44, 3, 3);
      ['BATT', 'APU', 'FUEL L', 'FUEL R', 'REACT', 'SHLD', 'AVION', 'DATA'].forEach((n, i) => p.text(n, 3 + i * 3.3, 1.2, 0.42, U_INK));
      p.seam([[28.4, 0.4], [28.4, 6.1]]).hazard(29.4, 5.2, 12.4, 0.6);
      p.text('MASTER ARM', 32.2, 1.2, 0.42, U_INK).text('JETTISON', 38.6, 1.2, 0.42, U_INK).seam([[42.8, 0.4], [42.8, 6.1]]);
      p.dial(46, 3.4, 1.9, { at: 0.7, label: 'PSI', lit: 0.5 }).dial(51, 3.4, 1.9, { at: 0.55, label: 'AMP', lit: 0.5 }).dial(56, 3.4, 1.9, { at: 0.35, label: 'TEMP', lit: 0.5 });
    }, U.gun);
    for (let i = 0; i < 8; i++) k.at((3 + i * 3.3 - 30) / 100, 0.004, 0.004, () => k.toggle(U.steel, i !== 1));
    k.at(0.022, 0.002, 0.004, () => guarded(k, false));
    k.at(0.086, 0.002, 0.004, () => guarded(k, true));
  });

  // ---- the sight: a square box on an arm from the right of the coaming
  k.at(0.292, -0.03, -0.5, -0.06, -0.48, 0, () => {
    k.scopeScreen(0.097);
    k.at(0, 0, -0.026, () => k.box(0.114, 0.114, 0.046, U.shell, 0.012, { no: '+z' }));
    for (const e of [-1, 1]) {
      k.at(e * 0.0528, 0, 0.002, () => k.box(0.0085, 0.114, 0.014, U.dark, 0.0025));
      k.at(0, e * 0.0528, 0.002, () => k.box(0.098, 0.0085, 0.014, U.dark, 0.0025));
      for (const q of [-0.03, 0, 0.03]) k.at(e * 0.0528, q, 0.01, () => k.box(0.005, 0.012, 0.003, U.gun, 0.001));
    }
    k.at(0, 0.0585, 0.008, () => k.box(0.116, 0.005, 0.034, U.ochre, 0.0015));
  });
  k.tube([[0.31, -0.05, -0.545], [0.33, -0.1, -0.575], [0.335, -0.18, -0.6]], 0.011, U.gun);
  k.at(0.335, -0.185, -0.6, () => k.cyl(0.026, 0.022, 0.02, U.steel, 16));
  // on the left, where the sight is on the right: the radio
  k.at(-0.33, -0.165, -0.475, -0.2, 0.55, 0, () => {
    k.box(0.12, 0.13, 0.06, U.shell, 0.009);
    k.at(0, 0, 0.0305, () => {
      k.panel(0.104, 0.112, p => {
        p.face(U_PANEL).corners(0.38, 0.17).text('COMMS', 3, 10.2, 0.5, U_INK);
        p.rect(0.9, 7, 8.6, 2.4, { color: '#041219', high: -0.6, rough: 0.25, r: 0.12 }).text('SQD CH 07', 5.2, 8.2, 0.85, '#6fdcff', { lit: 0.9, family: 'Consolas, monospace' });
        keys(p, 1.1, 1, 1.25, 0.32, ['wwa', 'www', 'www'], U_KEYS, { lit: 0.35 });
        p.text('SQD', 7.9, 5.7, 0.4, U_INK);
      }, U.gun);
      k.at(0.027, -0.016, 0.003, () => k.knob(0.0115, 0.013, U.dark, U.white));
      k.at(0.027, -0.043, 0.003, () => k.lamp(0.022, 0.008, 0.004, 0x54d98a, 'comms', { level: 1.6, body: U.dark }));
    });
  });

  // ---- the tub: padded sides, a step under the sill, consoles with a rounded lip
  k.both(e => {
    const S = side(e);
    const low = S.map(p => [p[0] * 0.965, -0.33, p[2]]);
    for (let i = 0; i < 3; i++) wall(k, [S[i], S[i + 1], low[i + 1], low[i]], U.tub, [0, -0.2, 0]);
    wall(k, [[e * 0.6, -0.13, -0.64], [e * 0.62, -0.13, -0.4], [e * 0.6, -0.34, -0.4], [e * 0.4, -0.34, -0.56]], U.tub);
    // the hull's frames, an arm rest on its tray between two of them, and the looms aft to the reactor
    for (const [z, x] of [[-0.23, 0.655], [0.0, 0.652], [0.24, 0.62]]) k.beam([[e * x, -0.1, z], [e * x * 0.965, -0.325, z]], 0.032, 0.022, U.frame, { to: [0, -0.2, z], r: 0.005 });
    for (const [z, l] of [[-0.115, 0.19], [0.12, 0.2]])
      k.at(e * 0.632, -0.175, z, 0, 0, e * 0.06, () => {
        k.box(0.016, 0.1, l, U.gun, 0.004);
        k.at(-e * 0.02, 0.003, 0, () => k.pad(0.032, 0.076, l - 0.022, U.leather, 0.3));
        for (const q of [-1, 1]) k.at(-e * 0.0085, -0.043, q * (l / 2 - 0.012), 0, -e * HALF, 0, () => k.bolt(0.0038, U.steel));
      });
    [[0.009, U.rubber, 0], [0.0065, U.ochre, 0.02], [0.0065, U.gun, 0.036]].forEach(([r, c, d]) =>
      k.tube([[e * 0.6, -0.262 - d, -0.36], [e * 0.612, -0.262 - d, -0.23], [e * 0.618, -0.264 - d, 0], [e * 0.612, -0.262 - d, 0.24], [e * 0.565, -0.25 - d, 0.45]], r, c, c === U.rubber ? { ribs: 90 } : {})
    );
    k.at(e * 0.6, -0.28, -0.365, 0, 0, 0, () => k.box(0.05, 0.075, 0.04, U.gun, 0.006));
    for (const z of [-0.12, 0.12]) k.at(e * 0.617, -0.28, z, 0, 0, e * 0.05, () => k.box(0.02, 0.066, 0.022, U.gun, 0.004));
    k.at(e * 0.616, -0.185, -0.32, 0, -e * (HALF - 0.12), 0, () =>
      k.panel(0.12, 0.1, p => {
        p.face('#39414a').corners(0.4, 0.2);
        if (e < 0) p.hazard(0.8, 7.6, 10.4, 1.3).text('EJECT', 6, 5.9, 1.3, '#e9b23c').text('CANOPY FIRST', 6, 4, 0.75, U_INK).poly([[6, 3], [4.8, 1], [7.2, 1]], { color: '#e9b23c', high: 0, rough: 0.5 });
        else p.text('UNSC', 6, 6.4, 2, '#aeb6bf').text('F-41  BROADSWORD', 6, 4.2, 0.75, U_INK).text('MISRIAH ARMORY', 6, 2.9, 0.6, U_INK).rect(2, 1.2, 8, 0.8, { color: '#a9742a', high: 0, rough: 0.6 });
      }, U.gun, { dots: 24 })
    );
    wall(k, [[e * 0.31, -0.345, -0.54], [e * 0.31, -0.335, 0.4], [e * 0.66, -0.325, 0.42], [e * 0.66, -0.335, -0.6]], U.shell, [0, 0.5, 0]);
    k.beam([[e * 0.308, -0.352, -0.55], [e * 0.308, -0.342, 0.42]], 0.035, 0.03, U.frame, { to: [0, 0, 0], r: 0.011 });
    wall(k, [[e * 0.306, -0.35, -0.55], [e * 0.306, -0.34, 0.42], [e * 0.3, -0.84, 0.42], [e * 0.3, -0.84, -0.55]], U.tub, [0, -0.6, 0]);
    for (const z of [-0.38, -0.08]) {
      k.at(e * 0.3015, -0.59, z, 0, -e * HALF, 0, () =>
        k.panel(0.24, 0.3, p => p.face('#2f353c').corners(0.8, 0.35).seam([[2, 15], [22, 15]], 0.12).text(z < -0.2 ? 'AVIONICS BAY' : 'STOWAGE', 12, 19, 1.3, '#9ba3ab').vent(4, 4, 16, 8, 7, '#434b54'), U.gun, { dots: 11 })
      );
    }
    k.tube([[e * 0.282, -0.8, 0.4], [e * 0.282, -0.8, -0.5], [e * 0.26, -0.79, -1.05]], 0.0125, U.gun);
    // the well
    wall(k, [[e * 0.31, -0.34, -0.54], [e * 0.25, -0.38, -1.12], [e * 0.25, -0.84, -1.12], [e * 0.305, -0.845, -0.54]], U.dark, [0, -0.6, -0.7]);
  });
  wall(k, [[-0.39, -0.345, -0.548], [0.39, -0.345, -0.548], [0.25, -0.38, -1.12], [-0.25, -0.38, -1.12]], U.dark, [0, -0.7, -0.7]);
  wall(k, [[-0.25, -0.38, -1.12], [0.25, -0.38, -1.12], [0.25, -0.84, -1.12], [-0.25, -0.84, -1.12]], U.dark, [0, -0.6, -0.7]);
  wall(k, [[-0.34, -0.83, 0.45], [0.34, -0.83, 0.45], [0.31, -0.825, -1.13], [-0.31, -0.825, -1.13]], U.floor, [0, 0, 0]);
  k.both(e => k.at(e * 0.125, -0.828, -0.45, () => k.box(0.1, 0.008, 0.3, U.roll, 0.003)));
  pedals(k, 0.125, -0.69, -0.88, U_KIT);
  // between the knees: a post with the reactor's readings and the gun's round counter
  k.at(0, -0.62, -0.62, -0.5, 0, 0, () => {
    k.box(0.13, 0.36, 0.08, U.shell, 0.01);
    // (its bars: the engines' power, the hull, the guns' heat)
    [['thrust', 0x4cc4ff], ['hullLeft', 0x54d98a], ['heatNow', 0xffab3d]].forEach(([n, c], i) => k.at((2.5 + i * 3 - 5.6) / 100, 0.02 + 0.017, 0.0447, () => k.bar(0.01, 0.07, c, n)));
    k.at(0, 0.02, 0.0405, () =>
      k.panel(0.112, 0.28, p => {
        p.face(U_PANEL).corners(0.45, 0.2).text('M1075  35MM', 5.6, 26.4, 0.75, U_INK);
        p.rect(1, 22.6, 9.2, 2.8, { color: '#170b02', high: -0.6, rough: 0.25, r: 0.12 }).text('FEED OK', 5.6, 24, 1.2, '#ffab3d', { lit: 0.9, family: 'Consolas, monospace' });
        p.seam([[0.6, 21.6], [10.6, 21.6]]).text('REACTOR', 5.6, 20.4, 0.75, U_INK);
        gauge(p, 2, 12.2, 1, 7, 'PWR', U_INK);
        gauge(p, 5, 12.2, 1, 7, 'HULL', U_INK);
        gauge(p, 8, 12.2, 1, 7, 'GUN', U_INK);
        p.seam([[0.6, 10.6], [10.6, 10.6]]);
        cards(p, 1.6, 7.4, 8, 'MISSION DATA', '#2c7fb0', U_INK);
        breakers(p, 1.7, 5, 5, 1.95, ['1', '2', '3', '4', '5'], U_INK);
        breakers(p, 1.7, 2.4, 5, 1.95, ['6', '7', '8', '9', '10'], U_INK);
      }, U.gun, { dots: 22 })
    );
  });

  // ---- left console: throttle, engines, flaps of the nozzles; right: the stick, countermeasures, life support
  k.at(-0.485, -0.332, -0.25, -HALF - 0.01, 0, 0, () =>
    k.panel(0.27, 0.42, p => {
      p.face(U_PANEL).corners(0.6, 0.26).worn(9, 24, 7, 26);
      p.text('THRUST', 6, 19.4, 0.8, U_INK).text('MAX', 10.6, 36.5, 0.55, U_INK, { align: 'left' }).text('IDLE', 10.6, 23.5, 0.55, U_INK, { align: 'left' });
      for (let i = 0; i <= 6; i++) p.line([[9.4, 23.5 + i * 2.17], [10.1, 23.5 + i * 2.17]], 0.08, { color: U_INK, high: 0, rough: 0.6 });
      p.seam([[14, 18.6], [14, 41]]).seam([[0.8, 18.4], [26.2, 18.4]]);
      p.text('ENGINES', 20.4, 40, 0.65, U_INK).dial(17.8, 36, 2, { at: 0.62, label: 'L', lit: 0.5 }).dial(23, 36, 2, { at: 0.6, label: 'R', lit: 0.5 });
      p.rect(15.4, 26, 10, 6.4, { color: '#041219', high: -0.6, rough: 0.25, r: 0.15 });
      for (let i = 0; i < 6; i++) p.line([[16.2, 27 + i * 0.9], [18 + ((i * 7) % 5) * 1.35, 27 + i * 0.9]], 0.3, { color: '#58ccff', high: -0.6, rough: 0.3, lit: 0.8 });
      p.text('NOZZLE', 20.4, 24.6, 0.55, U_INK);
      keys(p, 15.8, 20, 1.3, 0.4, ['wwbwb', 'bw.w.'], U_KEYS, { lit: 0.4 });
      p.text('SHIELD EMITTERS', 7, 17, 0.6, U_INK);
      for (let i = 0; i < 4; i++) gauge(p, 2.2 + i * 3, 8.6, 1, 6.6, ['FWD', 'AFT', 'L', 'R'][i], U_INK);
      p.text('LIGHTS', 20.4, 17, 0.6, U_INK);
      ['FORM', 'NAV', 'CABIN'].forEach((n, i) => p.text(n, 17 + i * 3.4, 12.2, 0.42, U_INK));
      p.seam([[0.8, 7.2], [26.2, 7.2]]);
      breakers(p, 2.4, 5.4, 12, 2.02, ['L1', 'L2', 'E1', 'E2', 'SHD', 'NAV', 'COM', 'APU', 'O2', 'GUN', 'MSL', 'HUD'], U_INK);
      breakers(p, 2.4, 2.8, 12, 2.02, ['L3', 'L4', 'E3', 'E4', 'TGT', 'IFF', 'LTS', 'HTR', 'FAN', 'CAM', 'JMR', 'EJC'], U_INK);
    }, U.gun, { dots: 22 })
  );
  for (let i = 0; i < 4; i++) k.at(-0.62 + (2.7 + i * 3) / 100, -0.3258, -0.25 + 0.21 - 0.119, -HALF - 0.01, 0, 0, () => k.bar(0.01, 0.066, 0x4cc4ff, 'shield'));
  for (let i = 0; i < 3; i++) k.at(-0.62 + (17 + i * 3.4) / 100, -0.3275, -0.25 + 0.21 - 0.146, -HALF, 0, 0, () => k.toggle(U.steel, i !== 1));
  lever(k, [-0.56, -0.326, -0.335], 'throttle', U_KIT, {
    long: 0.08,
    wide: 0.06,
    deep: 0.16,
    knob: () => {
      k.at(0.008, 0.012, 0, 0.1, 0, 0, () => k.box(0.062, 0.046, 0.07, U.dark, 0.014));
      k.at(0.028, 0.03, 0.024, -0.6, 0, 0, () => k.knob(0.008, 0.008, U.rubber));
      k.at(-0.006, 0.0355, 0.012, -HALF + 0.1, 0, 0, () => k.lamp(0.018, 0.009, 0.004, 0x4cc4ff, 'boost', { level: 1.8 }));
      k.at(0.0395, 0.014, -0.006, 0, HALF, 0, () => k.lamp(0.012, 0.012, 0.005, 0xffab3d, 'alt', { round: true, level: 1.2, body: U.gun }));
    }
  });
  k.at(0.485, -0.332, -0.25, -HALF - 0.01, 0, 0, () =>
    k.panel(0.27, 0.42, p => {
      p.face(U_PANEL).corners(0.6, 0.26).worn(20, 24, 6, 20);
      p.rect(1.2, 34, 9.4, 5.6, { color: '#041219', high: -0.6, rough: 0.25, r: 0.15 });
      p.text('NAV COMP', 5.9, 38.6, 0.7, '#6fdcff', { lit: 0.8 });
      p.line([[2, 35], [4, 36.6], [6.4, 35.8], [9.8, 37.4]], 0.14, { color: '#58ccff', high: -0.6, rough: 0.3, lit: 0.9 }).round(6.4, 35.8, 0.25, { color: '#ffab3d', high: -0.6, rough: 0.3, lit: 0.9 });
      keys(p, 1.4, 27, 1.4, 0.42, ['wwwbb', 'www.a', 'www.a'], U_KEYS, { lit: 0.35 });
      p.seam([[11.8, 18.6], [11.8, 41]]).seam([[0.8, 18.4], [26.2, 18.4]]);
      p.text('CHAFF', 3.4, 24.6, 0.5, U_INK).text('FLARE', 8.4, 24.6, 0.5, U_INK);
      p.text('LIFE SUPPORT', 6.6, 17, 0.6, U_INK).dial(4, 12.4, 2.2, { at: 0.8, red: 2, label: 'O2', lit: 0.5 }).dial(9.6, 12.4, 2.2, { at: 0.5, label: 'TEMP', lit: 0.5 });
      p.text('SUIT LINK', 20, 17, 0.6, U_INK).round(17, 12.6, 1.9, { color: '#6d7278', high: 0.4, rough: 0.35, metal: 0.8 }).round(17, 12.6, 1.3, { color: '#08090a', high: -1.2, rough: 0.8 });
      p.round(22.6, 12.6, 1.4, { color: '#6d7278', high: 0.4, rough: 0.35, metal: 0.8 }).round(22.6, 12.6, 0.9, { color: '#08090a', high: -1.2, rough: 0.8 });
      p.seam([[0.8, 8.6], [26.2, 8.6]]).vent(2, 1.6, 23, 6, 7, '#3a424a');
    }, U.gun, { dots: 22 })
  );
  for (const x of [3.4, 8.4]) k.at(0.35 + x / 100, -0.3275, -0.25 + 0.21 - 0.222, -HALF, 0, 0, () => guarded(k, x > 5));
  k.at(0.52, -0.33, -0.36, () => {
    k.at(0, 0.008, 0, () => k.box(0.1, 0.016, 0.12, U.gun, 0.004));
    k.lathe([[0.04, 0.016], [0.034, 0.026], [0.037, 0.034], [0.028, 0.044], [0.03, 0.052], [0.018, 0.06]], U.rubber, { seg: 20, sharp: 0.2 });
    k.mover('stick', [0, 0.016, 0], () => {
      k.at(0, 0.05, 0, () => k.cyl(0.011, 0.011, 0.06, U.gun, 12));
      k.at(0, 0.145, 0, -0.18, 0, 0, () => grip(k, U_KIT));
    });
  });
  k.at(0.505, -0.33, -0.16, 0, 0, 0, () => k.pad(0.12, 0.05, 0.14, U.leather, 0.45));
  k.tube([[0.52, -0.325, -0.126], [0.55, -0.29, -0.08], [0.58, -0.24, 0.02], [0.56, -0.25, 0.18], [0.46, -0.32, 0.3]], 0.0135, U.rubber, { ribs: 110 });

  // ---- the seat, its handles, and the wall behind
  seat(k, U_KIT, { y: -0.63, back: 0.37, wide: 0.46, ribs: 4, head: 0.03 });
  k.both(e => k.at(e * 0.2, -0.57, -0.02, () => k.tube([[0, 0, 0.05], [0, 0.045, 0.045], [0, 0.05, -0.01], [0, 0.01, -0.03]], 0.0085, HAZ)));
  const back = B.map(p => [p[0], p[1], 0.44]);
  for (let i = 0; i < M; i++) {
    wall(k, [[0, -0.05, 0.47], back[i], back[i + 1], back[i + 1]], U.tub, [0, 0, 0]);
    wall(k, [B[i], B[i + 1], back[i + 1], back[i]].map((p, q) => (q > 1 ? [p[0] * 0.98, p[1] * 0.98, p[2] + 0.005] : p)), U.tub, [0, 0, 0]);
  }
  wall(k, [[-0.64, -0.03, 0.44], [0.64, -0.03, 0.44], [0.64, -0.84, 0.44], [-0.64, -0.84, 0.44]], U.tub, [0, 0, 0]);
  k.both(e => {
    k.beam([[e * 0.3, -0.8, 0.42], [e * 0.3, 0.38, 0.42]], 0.05, 0.03, U.frame, { to: [0, 0, 0], r: 0.008 });
    k.at(e * 0.43, 0.02, 0.425, 0, Math.PI, 0, () => k.panel(0.18, 0.2, p => p.face('#39414a').corners(0.7, 0.3).text(e < 0 ? 'FIRE' : 'O2', 9, 15, 2, e < 0 ? '#d8452c' : '#6fb7dd').vent(3, 3, 12, 8, 7, '#434b54'), U.gun, { dots: 10 }));
    k.at(e * 0.47, -0.24, 0.39, () => {
      k.cyl(0.042, 0.042, 0.24, e < 0 ? paint(0x55170f, 0.45) : U.white, 20, 0.014);
      for (const y of [-0.07, 0.07]) k.at(0, y, 0, () => k.torus(0.0435, 0.0035, U.gun, { seg: 20, tube: 6 }));
    });
  });

  // ---- outside: a nose that falls away steeply, a back that climbs from the canopy's own rear frame, wide shoulders and
  // the wings far out behind them. Its guns and missiles hang below the sill, out of the pilot's sight.
  k.outer(() => {
    const arch = (z, w, t, b) => Array.from({ length: 21 }, (_, i) => {
      const a = (i / 20) * Math.PI;
      return [Math.cos(a) * w, b + Math.sin(a) ** 0.8 * (t - b), z];
    });
    loft(k, [arch(-0.95, 0.72, -0.19, -1.3), arch(-1.5, 0.78, -0.42, -1.4), arch(-2.6, 0.78, -0.95, -1.7), arch(-3.8, 0.55, -1.55, -2), arch(-4, 0.2, -1.8, -2)], U.hull, { closed: false });
    loft(k, [arch(0.45, 0.74, 0.55, -0.12), arch(1.1, 0.95, 0.74, -0.2), arch(2, 1.25, 1.0, -0.35), arch(3.4, 1.6, 1.45, -0.45), arch(6, 1.6, 1.5, -0.5)], U.hull, { closed: false });
    k.at(0, 0.86, 1.55, -0.26, 0, 0, () => k.box(0.5, 0.05, 0.5, U.shell, 0.015));
    k.both(e => {
      const w = (x, y, z) => [e * x, y, z];
      const over = [
        [w(0.62, -0.15, -1), w(0.95, -0.6, -1), w(1.1, -1.4, -1)],
        [w(0.7, -0.14, -0.62), w(1.15, -0.55, -0.6), w(1.45, -1.3, -0.6)],
        [w(0.72, -0.11, -0.1), w(1.3, -0.52, 0), w(1.8, -1.2, 0)],
        [w(0.74, -0.06, 0.45), w(1.5, -0.5, 0.6), w(2.1, -1.1, 0.8)],
        [w(1.22, -0.3, 2), w(2.2, -0.72, 2.1), w(3.4, -1.15, 2.4)],
        [w(1.6, -0.45, 3.4), w(3, -0.85, 3.5), w(4.5, -1.25, 3.9)],
        [w(1.6, -0.5, 6), w(3, -0.9, 6), w(4.6, -1.3, 7)]
      ];
      for (let i = 0; i < over.length - 1; i++) for (let j = 0; j < 2; j++) wall(k, [over[i][j], over[i + 1][j], over[i + 1][j + 1], over[i][j + 1]], U.hull, [e * 6, 9, over[i][0][2]], { cell: 0.25 });
      // the wing: out, then its tip swept forward
      const top = [w(4.4, -1.05, 3.9), w(7.5, -1.12, 4.2), w(9.6, -1.2, 3.4), w(9.6, -1.2, 5.1), w(6.2, -1.1, 7.9), w(4.4, -1.05, 7.9)];
      for (const [i, j, l, m] of [[0, 1, 4, 5], [1, 2, 3, 4]]) wall(k, [top[i], top[j], top[l], top[m]], U.hull, [e * 6, 9, 5], { cell: 0.4 });
      for (const [i, j] of [[0, 1], [1, 2], [2, 3]]) wall(k, [top[i], top[j], [top[j][0], top[j][1] - 0.22, top[j][2]], [top[i][0], top[i][1] - 0.22, top[i][2]]], U.shell, [e * (i === 2 ? 20 : 7), -1, -9], { cell: 0.4 });
      wall(k, [w(6.3, -1.092, 4.5), w(6.7, -1.1, 4.5), w(6.7, -1.09, 7.2), w(6.3, -1.085, 7.2)].map(p => [p[0], p[1] + 0.02, p[2]]), U.ochre, [e * 6, 9, 5], { cell: 0.4 });
      // on the shoulder: a vent for the reactor, and the lamp that marks the side
      k.at(e * 1.75, -0.58, 1.2, -0.05, 0, -e * 0.42, () => {
        k.box(0.42, 0.04, 0.7, U.shell, 0.012);
        for (let i = 0; i < 7; i++) k.at(0, 0.024, -0.26 + i * 0.086, 0.5, 0, 0, () => k.box(0.34, 0.008, 0.06, U.dark, 0.002));
      });
    });
  });
}
