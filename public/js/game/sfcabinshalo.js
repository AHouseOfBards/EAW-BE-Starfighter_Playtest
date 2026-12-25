// The cabins of Humanity's Retaliation's craft (sfcockpitcabins.js has the table).

import { along, armRest, board, bottle, breakers, cage, cards, casting, caution, cheek, dashFace, deck, flip, framed, gauge, grip, guarded, HALF, keys, KNOBS, latch, lerp, lever, limb, loft, ring, loom, mask, materials, nose, onePilot, onWall, pane, pedals, pod, quilt, rounded, screens, seat, shelf, shell, sight, skin, slab, stick, strip, under, wall } from './sfcabinparts.js';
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
  U_INK = '#e9edf0',
  U_LIT = { lit: 0.35 },
  U_KEYS = { a: '#ffab3d', w: '#dfe6ec', b: '#4cc4ff', r: '#ff4d32', g: '#54d98a' };

export function broadsword(k) {
  // ---- the bubble: an oval sill, the hoop, and the tail frame it closes on
  const hoopAt = a => [Math.cos(a) * 0.62, -0.115 + Math.sin(a) * 0.415, -0.63 - Math.sin(a) * 0.23], // (leans ahead, so it stands over the view as it does in the craft)
    tailAt = a => [Math.cos(a) * 0.6, -0.03 + Math.sin(a) * 0.52, 0.42 - Math.sin(a) * 0.06],
    M = 32,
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
  for (let i = 4; i < M - 1; i += 4) k.bolts(H[i].map((v, q) => v - [0, 0.0, -0.0155][q]), H[i], 1, 0.0042, U.steel, [0, 0, 1]);
  k.both(e => {
    k.beam(side(e), 0.055, 0.045, U.shell, { to: [0, 0.6, -0.1], r: 0.009 });
    k.beam(side(e), 0.018, 0.012, U.rubber, { to: [0, 0.6, -0.1], r: 0.003, off: 0.026 });
    k.at(e * 0.608, -0.105, -0.63, 0, 0, e * 0.15, () => {
      k.box(0.05, 0.085, 0.07, U.shell, 0.009);
      for (const z of [-0.02, 0.02]) k.at(-e * 0.0255, 0.015, z, 0, -e * HALF, 0, () => k.bolt(0.0055, U.steel));
    });
  });
  // glass: the screen ahead of the hoop, and the hood behind it
  // (it is the blown glass's own curve, a hand outside the hoop: the boxes on the hoop are under it)
  const G = arc(a => hoopAt(a).map((v, q) => v + Math.sin(a) * [Math.cos(a) * 0.08, 0.085, 0][q]));
  for (let i = 0; i < M; i++) {
    const m = (a, b) => a.map((v, q) => (v + b[q]) / 2 + (q === 1 ? 0.03 : q === 2 ? -0.045 : 0)),
      c = m(F[i], G[i]),
      d = m(F[i + 1], G[i + 1]);
    pane(k, F[i], F[i + 1], d, c);
    pane(k, c, d, G[i + 1], G[i]);
    pane(k, G[i], G[i + 1], B[i + 1], B[i]);
  }
  // (between the sill's sides and the hood's lowest edge)
  k.both(e => {
    const p = side(e);
    pane(k, p[0], p[1], p[2], p[3]);
  });

  // ---- the two boxes on the hoop: what must reach him with his eyes outside
  k.both(e => {
    const a = e > 0 ? 0.92 : Math.PI - 0.92,
      p = hoopAt(a);
    // (seated on it, at its slope there)
    k.at(p[0] + e * 0.021, p[1] + 0.041, p[2] + 0.008, 0.3, -e * 0.3, -e * 0.44, () => {
      k.box(0.13, 0.062, 0.036, U.shell, 0.008);
      k.both(q => k.at(q * 0.042, -0.034, -0.002, () => k.box(0.022, 0.016, 0.034, U.gun, 0.003)));
      k.both(q => k.at(q * 0.0605, 0, 0.0185, () => k.bolt(0.0032, U.steel)));
      k.at(0, 0, 0.0187, () => {
        k.box(0.112, 0.052, 0.004, U.dark, 0.0015);
        (e < 0 ? [['MISSILE', 0xff3a20, 'warn'], ['GUNS HOT', 0xffa030, 'heat']] : [['LOCK', 0xff3a20, 'lock'], ['SHIELD LOW', 0xffa030, 'shieldLow']]).forEach(([t, c, n], i) => k.at(0, 0.012 - i * 0.024, 0.002, () => k.sign(t, 0.1, 0.019, c, n, { size: 0.95 })));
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
  k.both(e => wall(k, [[e * 0.42, -0.235, -0.53], [e * 0.66, -0.17, -0.42], [e * 0.64, -0.15, -0.62], [e * 0.3, -0.155, -0.93]], U.roll, [0, 1, 0]));
  k.beam([[-0.655, -0.185, -0.41], [-0.42, -0.248, -0.515], [0.42, -0.248, -0.515], [0.655, -0.185, -0.41]], 0.05, 0.026, U.roll, { to: [0, 2, 0], r: 0.01 });
  // (and the skin under the front of the sill, down to the deck)
  for (let i = 0; i < M; i++) wall(k, [F[i], F[i + 1], [F[i + 1][0], -0.36, F[i + 1][2]], [F[i][0], -0.36, F[i][2]]], U.tub, [0, -0.2, -0.4]);
  // the rack the three stand in, bolted to the deck
  casting(k, { ...U_KIT, steel: U.steel }, [[-0.27, -0.24], [0.27, -0.24], [0.27, -0.13], [0.25, -0.108], [-0.25, -0.108], [-0.27, -0.13]], { z: -0.572, deep: 0.03, holes: false, m: U.frame });
  // each screen's box: a hood, a bezel with its row of keys, a stalk
  for (const [x, z, ry, bay, name] of [[-0.1745, -0.524, 0.2, 0, 'SENSORS'], [0, -0.545, 0, 1, 'TARGET'], [0.1745, -0.524, -0.2, 2, 'SHIP']])
    k.at(x, -0.159, z, -0.11, ry, 0, () => {
      const w = bay === 1 ? 0.1545 : 0.1438,
        h = 0.1178;
      k.screen(bay);
      k.at(0, -0.004, -0.031, () => k.box(w + 0.014, h + 0.02, 0.06, U.shell, 0.009, { no: '+z' }));
      for (const e of [-1, 1]) k.at(e * (w / 2 + 0.0035), 0, 0.003, () => k.box(0.0075, h + 0.012, 0.02, U.shell, 0.0025));
      k.at(0, h / 2 + 0.0046, 0.012, () => k.box(w + 0.015, 0.006, 0.042, U.dark, 0.002));
      k.at(0, -h / 2 - 0.0058, 0.004, () => {
        k.panel(w + 0.008, 0.0105, p => {
          p.face(U_PANEL);
          for (let i = 0; i < 6; i++) p.key(1.1 + i * 1.55, 0.32, 1.05, 0.55, i === 2 || i === 5 ? '#ffab3d' : '#30363d', { lit: i === 2 || i === 5 ? 0.6 : 0 });
          p.text(name, p.w - 2.4, 0.62, 0.48, U_INK, U_LIT);
        }, U.shell);
      });
      for (const e of [-1, 1]) k.at(e * (w / 2 + 0.0035), h / 2 - 0.006, 0.0132, () => k.bolt(0.0026, U.steel));
      k.at(0, -0.085, -0.045, () => k.cyl(0.018, 0.024, 0.05, U.gun, 14));
      k.tube([[0.03, -0.045, -0.05], [0.036, -0.07, -0.085], [0.024, -0.098, -0.065], [0.01, -0.1, -0.048]], 0.005, U.rubber);
    });
  // under the coaming: the main switches
  wall(k, [[-0.42, -0.245, -0.508], [0.42, -0.245, -0.508], [0.38, -0.36, -0.55], [-0.38, -0.36, -0.55]], U.shell);
  k.at(0, under(-0.29, -0.521, -0.35, 0.065), -0.521, -0.35, 0, 0, () => {
    k.panel(0.6, 0.065, p => {
      p.face(U_PANEL).corners(0.45, 0.2).worn(20, 3, 3).worn(44, 3, 3);
      ['BATT', 'APU', 'FUEL L', 'FUEL R', 'REACT', 'SHLD', 'AVION', 'DATA'].forEach((n, i) => p.text(n, 3 + i * 3.3, 1.2, 0.48, U_INK, U_LIT));
      p.seam([[28.4, 0.4], [28.4, 6.1]]).hazard(29.4, 5.2, 12.4, 0.6);
      p.text('MASTER ARM', 32.2, 1.2, 0.48, U_INK, U_LIT).text('JETTISON', 38.6, 1.2, 0.48, U_INK, U_LIT).seam([[42.8, 0.4], [42.8, 6.1]]);
      p.dial(45, 2.8, 1.5, { at: 0.7, label: 'PSI', lit: 0.5 }).dial(49, 2.8, 1.5, { at: 0.55, label: 'AMP', lit: 0.5 }).dial(53, 2.8, 1.5, { at: 0.35, label: 'TEMP', lit: 0.5 });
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
  k.tube([[0.297, -0.034, -0.526], [0.33, -0.1, -0.575], [0.335, -0.215, -0.6]], 0.011, U.gun);
  k.at(0.335, -0.212, -0.6, () => k.cyl(0.026, 0.022, 0.03, U.steel, 16));
  // on the left, where the sight is on the right: the radio
  k.at(-0.335, -0.158, -0.475, -0.2, 0.55, 0, () => {
    k.box(0.12, 0.13, 0.06, U.shell, 0.009);
    k.at(0, -0.075, -0.012, () => k.box(0.07, 0.04, 0.036, U.gun, 0.004));
    k.at(0, 0, 0.0305, () => {
      k.panel(0.104, 0.112, p => {
        p.face(U_PANEL).corners(0.38, 0.17).text('COMMS', 3, 10.2, 0.5, U_INK, U_LIT);
        p.rect(0.9, 7, 8.6, 2.4, { color: '#041219', high: -0.6, rough: 0.25, r: 0.12 }).text('SQD CH 07', 5.2, 8.2, 0.85, '#6fdcff', { lit: 0.9, family: 'Consolas, monospace' });
        keys(p, 1.1, 2.6, 1.25, 0.32, ['wwa', 'www'], U_KEYS, { lit: 0.35 });
      }, U.gun);
      k.at(0.027, -0.016, 0.003, () => k.knob(0.0115, 0.013, U.dark, U.white));
      k.at(0.027, 0.0465, 0.003, () => k.lamp(0.022, 0.008, 0.004, 0x54d98a, 'comms', { level: 1.6, body: U.dark }));
    });
  });

  // and on the right, under the sight: what hangs in the bays, and the hull's own warning
  k.at(0.352, -0.166, -0.462, -0.2, -0.55, 0, () => {
    k.box(0.12, 0.122, 0.05, U.shell, 0.009);
    k.at(-0.01, -0.07, -0.01, () => k.box(0.07, 0.04, 0.034, U.gun, 0.004));
    k.at(0, 0, 0.0255, () => {
      k.panel(0.104, 0.104, p => {
        p.face(U_PANEL).corners(0.38, 0.17).text('ORDNANCE', 5.2, 9.5, 0.55, U_INK, U_LIT);
        p.seam([[0.6, 5.5], [9.8, 5.5]]).text('BAY', 5.9, 4, 0.45, U_INK, U_LIT);
      }, U.gun);
      for (let i = 0; i < 6; i++) k.at(-0.031 + (i % 3) * 0.031, 0.0285 - Math.floor(i / 3) * 0.0165, 0.003, () => k.lamp(0.024, 0.0105, 0.004, 0xffa030, 'arm' + (i + 1), { level: 1.4, body: U.gun }));
      k.at(-0.031, -0.012, 0.003, () => k.sign('HULL', 0.032, 0.016, 0xff3a20, 'hull', { size: 0.75 }));
      k.at(0.031, -0.0115, 0.003, () => k.knob(0.0092, 0.013, U.dark, U.white));
    });
  });

  // ---- the tub: padded sides, a step under the sill, consoles with a rounded lip
  k.both(e => {
    const S = side(e);
    const low = S.map(p => [p[0] * 0.965, -0.33, p[2]]);
    for (let i = 1; i < 3; i++) wall(k, [S[i], S[i + 1], low[i + 1], low[i]], U.tub, [0, -0.2, 0]);
    // (and forward of the consoles it draws in to the feet, from the side's own edge; a welt closes it to the coaming)
    wall(k, [[e * 0.61, -0.1, -0.65], S[1], low[1], [e * 0.4, -0.33, -0.56]], U.tub);
    k.tube([[e * 0.632, -0.172, -0.375], [e * 0.617, -0.168, -0.411], [e * 0.594, -0.16, -0.495], [e * 0.5625, -0.151, -0.63], [e * 0.55, -0.15, -0.68]], 0.0085, U.rubber);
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
        if (e < 0) p.hazard(0.8, 7.6, 10.4, 1.3).text('EJECT', 6, 5.9, 1.3, '#e9b23c').text('CANOPY FIRST', 6, 4, 0.75, U_INK, U_LIT).poly([[6, 3], [4.8, 1], [7.2, 1]], { color: '#e9b23c', high: 0, rough: 0.5 });
        else p.text('UNSC', 6, 6.4, 2, '#aeb6bf').text('F-41  BROADSWORD', 6, 4.2, 0.75, U_INK, U_LIT).text('MISRIAH ARMORY', 6, 2.9, 0.6, U_INK, U_LIT).rect(2, 1.2, 8, 0.8, { color: '#a9742a', high: 0, rough: 0.6 });
      }, U.gun, { dots: 24 })
    );
    wall(k, [[e * 0.31, -0.345, -0.54], [e * 0.31, -0.335, 0.4], [e * 0.66, -0.325, 0.42], [e * 0.66, -0.335, -0.6]], U.shell, [0, 0.5, 0]);
    k.beam([[e * 0.308, -0.352, -0.569], [e * 0.308, -0.342, 0.42]], 0.035, 0.03, U.frame, { to: [0, 0, 0], r: 0.011 });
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
        p.face(U_PANEL).corners(0.45, 0.2).text('M1075  35MM', 5.6, 26.4, 0.75, U_INK, U_LIT);
        p.rect(1, 22.6, 9.2, 2.8, { color: '#170b02', high: -0.6, rough: 0.25, r: 0.12 }).text('FEED OK', 5.6, 24, 1.2, '#ffab3d', { lit: 0.9, family: 'Consolas, monospace' });
        p.seam([[0.6, 21.6], [10.6, 21.6]]).text('REACTOR', 5.6, 20.4, 0.75, U_INK, U_LIT);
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
      p.text('THRUST', 6, 19.4, 0.8, U_INK, U_LIT).text('MAX', 10.6, 36.5, 0.55, U_INK, { lit: 0.35, align: 'left' }).text('IDLE', 10.6, 23.5, 0.55, U_INK, { lit: 0.35, align: 'left' });
      for (let i = 0; i <= 6; i++) p.line([[9.4, 23.5 + i * 2.17], [10.1, 23.5 + i * 2.17]], 0.08, { color: U_INK, high: 0, rough: 0.6 });
      p.seam([[14, 18.6], [14, 41]]).seam([[0.8, 18.4], [26.2, 18.4]]);
      p.text('ENGINES', 20.4, 40, 0.65, U_INK, U_LIT).dial(17.8, 36, 2, { at: 0.62, label: 'L', lit: 0.5 }).dial(23, 36, 2, { at: 0.6, label: 'R', lit: 0.5 });
      p.rect(15.4, 26, 10, 6.4, { color: '#041219', high: -0.6, rough: 0.25, r: 0.15 });
      for (let i = 0; i < 6; i++) p.line([[16.2, 27 + i * 0.9], [18 + ((i * 7) % 5) * 1.35, 27 + i * 0.9]], 0.3, { color: '#58ccff', high: -0.6, rough: 0.3, lit: 0.8 });
      p.text('NOZZLE', 20.4, 24.6, 0.55, U_INK, U_LIT);
      keys(p, 15.8, 20, 1.3, 0.4, ['wwbwb', 'bw.w.'], U_KEYS, { lit: 0.4 });
      p.text('SHIELD EMITTERS', 7, 17, 0.6, U_INK, U_LIT);
      for (let i = 0; i < 4; i++) gauge(p, 2.2 + i * 3, 8.6, 1, 6.6, ['FWD', 'AFT', 'L', 'R'][i], U_INK);
      p.text('LIGHTS', 20.4, 17, 0.6, U_INK, U_LIT);
      ['FORM', 'NAV', 'CABIN'].forEach((n, i) => p.text(n, 17 + i * 3.4, 12.2, 0.48, U_INK, U_LIT));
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
      p.text('CHAFF', 3.4, 20, 0.5, U_INK, U_LIT).text('FLARE', 8.4, 20, 0.5, U_INK, U_LIT);
      p.text('LIFE SUPPORT', 6.6, 17, 0.6, U_INK, U_LIT).dial(4, 12.4, 2.2, { at: 0.8, red: 2, label: 'O2', lit: 0.5 }).dial(9.6, 12.4, 2.2, { at: 0.5, label: 'TEMP', lit: 0.5 });
      p.text('SUIT LINK', 20, 17, 0.6, U_INK, U_LIT).round(17, 12.6, 1.9, { color: '#6d7278', high: 0.4, rough: 0.35, metal: 0.8 }).round(17, 12.6, 1.3, { color: '#08090a', high: -1.2, rough: 0.8 });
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
  k.at(0.53, -0.33, -0.15, 0, 0, 0, () => k.pad(0.11, 0.05, 0.14, U.leather, 0.45));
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

// ---------------------------------------------------------------- the UNSC Sabre

// YSS-1000: a craft that is not on any list, half trainer, half interceptor. Two in line under one long glass, the frame
// opening outward as it rises. Everything still has its test number on it, a recorder watches the pilot's hands, and the
// pins pulled before the launch hang where he can count them.
export function sabre(k) {
  const s = materials({ shell: 0x4c5340, frame: 0x565d4a, tub: 0x2c3127, trim: 0xb8601a, hull: 0x62675c, mark: 0x3a3f36, floor: 0x474c42, leather: 0x2c2f27, roll: 0x181a16, web: 0x6b6a4c, face: '#1f241d', ink: '#c9d4b8', lit: { on: 0xffa838, good: 0x6cff8e, cool: 0x7fe8c0 } }),
    white = paint(0xb8bab0, 0.6),
    ribbon = soft(0xa82418, 0.8),
    at = {
      a: [0.4, -0.15, -1.14],
      T: [0.43, 0.4, -0.66],
      b: [0.6, -0.115, -0.44],
      u: [0.45, 0.47, -0.2],
      c: [0.61, -0.05, 0.49],
      v: [0.44, 0.48, 0.49],
      f: [0.12, 0.485, -0.6],
      g: [0.12, 0.56, -0.18],
      h: [0.12, 0.56, 0.49]
    },
    sill = [at.a, at.b, at.c];
  cage(k, s, at, {
    bars: [
      [['a', 'T'], 0.034, 0.05, { bolts: 0.09 }],
      [['T', 'f', '-f', '-T'], 0.034, 0.05, { bolts: 0.09 }],
      [['b', 'u'], 0.036, 0.05, { bolts: 0.09 }],
      [['u', 'g'], 0.036, 0.05, { bolts: 0.09 }],
      [['T', 'u', 'v'], 0.03, 0.044, { bolts: 0.1 }],
      [['f', 'g', 'h'], 0.028, 0.05, { bolts: 0.1, gasket: false }],
      [['a', 'b', 'c'], 0.05, 0.05, { gasket: false, bolts: 0.11 }],
      [['-a', 'a'], 0.03, 0.03, { bolts: 0 }],
      [['c', 'v', 'h', '-h', '-v', '-c'], 0.036, 0.04, { bolts: 0, gasket: false }]
    ],
    panes: [['-a', 'a', 'T', 'f', '-f', '-T'], ['a', 'b', 'u', 'T'], ['b', 'c', 'v', 'u'], ['T', 'u', 'g', 'f'], ['u', 'v', 'h', 'g']],
    skins: [[['-f', 'f', 'g', '-g'], s.shell], [['-g', 'g', 'h', '-h'], s.shell], [['-c', 'c', 'v', '-v'], s.tub], [['-v', 'v', 'h', '-h'], s.tub]]
  });
  onePilot(k, s, {
    sill,
    // three flat boxes side by side in a tray: each slides out on its own runners when the next trial wants another
    lip: { line: [[0, -0.076], [0.258, -0.076], [0.268, -0.0865]], thick: 0.034, tall: 0.007, roll: s.gun, r: 0.002 },
    plate: { line: [[-0.262, -0.24], [0.262, -0.24], [0.29, -0.24], [0.29, -0.0865], [-0.29, -0.0865], [-0.29, -0.24]].filter((_, i) => i !== 1), m: s.shell, deep: 0.045, r: 0.002 },
    warn: { y: -0.0835, z: -0.4865, w: 0.046, step: 0.0495, m: s.trim, list: [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    face: { rowY: -0.263, row: [[4, 'toggles', [['BATT', 1], ['PUMP', 1], ['RCS', 1], ['LTS', 0]]], [2, 'guards', '', ['ARM']], [2, 'studs', [['GUN', 'on', 'panel'], ['ION', 'cool', 'alt']]], [3, 'toggles', [['IFF', 0], ['TX', 0], ['REC', 1]]]] },
    left: [
      [3.4, [[1, 'bars', [['shield', 'good', 'SHD'], ['hullLeft', 'good', 'HULL'], ['thrust', 'good', 'DRV'], ['heatNow', 'bad', 'GUN']]]]],
      [2.4, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]]
    ],
    right: [
      [2.6, [[1, 'arms', 'MEDUSA', { cols: 6, color: 'good' }]]],
      [2.6, [[1, 'readout', 'TEST 4', 'good', 8]]],
      [1.6, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
    ],
    cheeks: { x: 0.352, y: -0.166, w: 0.15, h: 0.168, cut: [[-0.083, -0.092], [0.083, -0.092], [0.083, 0.07], [0.061, 0.092], [-0.083, 0.092]] },
    look: { x: -0.29, m: s.gun, trim: s.trim, arm: [[-0.255, -0.035, -0.575], [-0.35, -0.08, -0.65], [-0.43, -0.125, -0.8]], armR: 0.0095 },
    floor: { lean: 0.025, lip: s.gun },
    rib: { zs: [-0.62, -0.3, 0.02, 0.34], w: 0.028 },
    onLeft: [
      [-0.45, 0.19, [[2, [[1, 'text', 'BOOSTER', 0.7]]], [5, [[1, 'guards', '', ['LIGHT', 'DROP']], [1, 'signs', [['GONE', 'good', 'panel'], ['ON', 'on', 'open']], 1]]]]],
      [-0.2, 0.26, [[1, [[1.2, 'lever', 'THRUST', 'throttle', ['MAX', 'CUT'], KNOBS.twin(s), { long: 0.1, wide: 0.056 }], [1, 'knob', 'RCS', 9]]]]],
      [0.08, 0.2, [[2.2, [[1, 'speaker', 'ANCHOR'], [1, 'knob', 'NET']]], [1.8, [[1, 'signs', [['SILENT', 'on', 'panel'], ['TALK', 'good', 'comms']]]]]]],
      [0.32, 0.21, [[1, [[1, 'breakers', 'BUS A   BUS B', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']]]]]]
    ],
    onRight: [
      [-0.45, 0.19, [[1, [[1, 'guards', 'MEDUSA', ['SEEK', 'DUMP']], [1, 'knob', 'RIPPLE', 4]]]]],
      [-0.2, 0.26, [[1.5, [[1, 'text', 'RECORDER', 0.75]]], [2.5, [[1, 'signs', [['RUNNING', 'bad', 'panel']], 1], [1, 'dials', '', [['TAPE', 0.35]]]]], [2.4, [[1, 'card', 'FLIGHT 4', '#d8d4c4']]]]],
      [0.08, 0.2, [[2, [[1, 'socket', 'SUIT  VOICE', 2]]], [2, [[1, 'toggles', [['O2', 1], ['SUIT', 1], ['DEFOG', 0]]]]]]],
      [0.32, 0.21, [[1, [[1, 'vent', '']]]], { dots: 12 }]
    ],
    skirts: [['AVIONICS', 'AIR', 'BATTERY'], ['RECORDER', 'AIR', 'SURVIVAL']],
    sit: { wide: 0.43, ribs: 5, head: 0.015 }
  });
  k.both(e => {
    armRest(k, s, e * 0.603, -0.17, 0.17, 0.4);
    loom(k, s, [[e * 0.41, -0.26, -0.98], [e * 0.55, -0.28, -0.6], [e * 0.612, -0.285, -0.2], [e * 0.615, -0.28, 0.46]], [[0.007, s.trim], [0.007, s.rubber], [0.007, white]], [0.18, 0.42, 0.66, 0.9]);
    latch(k, s, e * 0.59, -0.05, 0.3);
    // what each panel is called in the test plan, on tape
    onWall(k, s, sill, e, -0.12, 0.085, 0.13, 0.034, [[1, [[1, 'text', e < 0 ? 'ITEM 31' : 'ITEM 32', 1.3]]]], { lean: 0.025, body: 0.006, dots: 22 });
  });
  // the pins, seven of them, each with its ribbon, on their board: all here, or he does not go
  onWall(k, s, sill, 1, -0.42, 0.09, 0.24, 0.05, [[1, [[1, 'text', 'PINS  7', 1], [3.6, 'blank']]]], { lean: 0.025, dots: 24 });
  for (let i = 0; i < 7; i++) {
    const z = -0.475 + i * 0.024,
      p = along(sill, z);
    k.at(p[0] - 0.034, p[1] - 0.092, z, () => {
      k.torus(0.0085, 0.0016, s.steel, { seg: 12, tube: 6 });
      k.at(0.008, 0, 0, 0, 0, HALF, () => k.cyl(0.0025, 0.0025, 0.03, s.steel, 8));
      k.strap([[0, -0.009, 0], [-0.003, -0.04, 0.002 * (i % 3)], [0.0, -0.075, 0.004 * ((i % 2) - 0.5)]], 0.015, ribbon, [-1, 0, 0], 0.0012);
    });
  }
  // the recorder's eye, on the left rib, looking down at his hands
  k.at(-0.49, 0.1, -0.415, 0.55, -2.35, 0, () => {
    k.box(0.045, 0.04, 0.07, s.shell, 0.006);
    k.at(0, 0, 0.042, HALF, 0, 0, () => k.lathe([[0.017, -0.012], [0.017, 0.008], [0.013, 0.012], [0.011, 0.003], [0, 0.001]], s.gun, { seg: 20, sharp: 0.7 }));
    k.at(0.014, 0.022, 0.022, -HALF, 0, 0, () => k.lamp(0.006, 0.006, 0.003, s.lit.bad, 'panel', { round: true, level: 1.4 }));
  });
  k.tube([[-0.5, 0.095, -0.38], [-0.54, 0.05, -0.36], [-0.555, 0.0, -0.36], [-0.585, -0.085, -0.36]], 0.005, s.rubber);
  k.at(-0.583, -0.088, -0.36, () => k.box(0.018, 0.024, 0.024, s.gun, 0.003)); // (where its lead goes into the sill)
  // the spine overhead: the hatch bolts' fuse, the boost's own warning, and a lamp on a lead
  k.at(0, 0.532, -0.33, HALF - 0.17, 0, 0, () => board(k, s, 0.19, 0.24, [[1.3, [[1, 'text', 'CANOPY', 1.1]]], [3, [[1, 'guards', '', ['BLOW']], [1, 'guards', '', ['REAR']]]], [2, [[1, 'signs', [['SEALED', 'good', 'panel']], 1]]], [2, [[1, 'studs', [['CREW 2', 'good', 'comms'], ['LAMP', 'on', 'panel']]]]]], { dots: 20, body: 0.022 }));
  k.at(0, 0.548, 0.12, HALF, 0, 0, () => board(k, s, 0.19, 0.3, [[2, [[1, 'breakers', 'LAUNCH', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']]]], [2, [[1, 'vent', '']]]], { dots: 14, body: 0.018 }));
  // behind: a coaming with the second crewman's screen glowing over it, and his handrail
  k.at(0, 0.02, 0.46, () => k.box(1.14, 0.06, 0.06, s.shell, 0.01));
  k.at(0, 0.18, 0.476, 0, Math.PI, 0, () => {
    k.at(0, 0, 0.002, () => k.box(0.7, 0.24, 0.02, s.shell, 0.008));
    k.at(-0.18, 0, 0.016, () => board(k, s, 0.26, 0.17, [[3, [[1, 'readout', 'CREW 2', 'good', 5]]], [1.4, [[1, 'signs', [['STATION SET', 'good', 'panel']], 1]]]], { dots: 14, body: 0.008 }));
    k.at(0.17, 0, 0.016, () => board(k, s, 0.26, 0.17, [[1.2, [[1, 'text', 'NOT FOR ISSUE', 1.4]]], [2, [[1, 'socket', 'GROUND POWER', 2]]]], { dots: 14, body: 0.008 }));
    k.at(0, 0.145, 0.02, () => k.grab(0.5, 0.034, 0.008, s.trim, s.gun));
  });
  bottle(k, s, 0.48, -0.25, 0.41, white, { r: 0.04, h: 0.22 });
  mask(k, s, [-0.31, -0.305, 0.08], -0.57, 0.32);
  // ---- outside: a long dark beak, a body that swells on both sides behind it, engines far out on the wings
  k.outer(() => {
    nose(k, [[-6.4, 0.12, -1.0, -1.25, 0.4], [-5, 0.36, -0.66, -1.35, 0.4], [-3, 0.6, -0.4, -1.5, 0.4], [-1.18, 0.74, -0.19, -1.6, 0.5]], s.hull, (i, j) => (j === 0 ? s.mark : s.hull));
    const f = [[0.42, -0.19, -1.18], [0.63, -0.16, -0.44], [0.64, -0.1, 1.4]],
      o = [[0.74, -0.7, -1.18], [1.3, -0.62, -0.44], [2.0, -0.5, 2.4]];
    k.both(e => {
      const m = l => l.map(([x, y, z]) => [e * x, y, z]);
      skin(k, m(f), m(o), s.hull, [0, -3, 0], { cell: 0.24 });
      slab(k, [[e * 1.2, -0.2], [e * 7.6, 3.4], [e * 7.8, 5], [e * 1.6, 4.6]], -0.72, 0.18, s.hull);
      pod(k, e * 7.4, -0.95, 1.6, [[0.4, 0.3], [0.62, 0.05], [0.68, 0], [0.74, 0.08], [0.78, 2.4], [0.6, 4.6]], s.gun, 16);
      pod(k, e * 1.15, -0.92, -3.4, [[0.02, 0], [0.055, 0.02], [0.055, 2], [0.11, 2.1], [0.12, 4]], s.gun, 12);
    });
  });
}

// ---------------------------------------------------------------- the UNSC Longsword

// C-709: a bomber older than the war, with a deck you can stand on. Two sit side by side behind four upright panes with a
// chart table of a console between them. Every edge that a boot or a sleeve can reach has gone through its paint, and the
// other seat is folded, since there are never enough crews.
export function longsword(k) {
  const s = materials({ shell: 0x5c5c50, frame: 0x68685c, tub: 0x4b4c41, trim: 0xb8861e, hull: 0x55584f, mark: 0x3d4038, floor: 0x4d4e48, leather: 0x3c3a30, roll: 0x1c1c18, web: 0x8a8054, face: '#25251e', ink: '#d8cfae', lit: { on: 0xffa726, good: 0xffc35a, cool: 0x8fd0e0 } }),
    CX = 0.43,
    red = paint(0x8f2a1c, 0.55),
    raw = bare(0x8a8a84, 0.36),
    paper = paint(0xc9c2a6, 0.85),
    X = x => CX + x,
    N = [[0, -0.16, -1.27], [0.82, -0.155, -1.17], [1.42, -0.12, -0.6]],
    U = [[0, 0.56, -1.1], [0.78, 0.56, -1.01], [1.28, 0.56, -0.52]],
    P = (p, e) => [X(e * p[0]), p[1], p[2]],
    to = [0, 0.1, 0],
    CEIL = 0.62;
  // ---- the glass: four panes, their posts as thick as a wrist
  for (const e of [1, -1]) {
    for (let i = 0; i < 2; i++) pane(k, P(N[i], e), P(N[i + 1], e), P(U[i + 1], e), P(U[i], e));
    for (let i = e > 0 ? 0 : 1; i < 3; i++) framed(k, s, [P(N[i], e), lerp(P(N[i], e), P(U[i], e), 1.03)], { w: i === 2 ? 0.09 : 0.046, h: 0.075, bolts: 0.08, to });
    // ---- the side behind it: ribs, a bench of consoles, a hatch
    const w = e * 1.44;
    wall(k, [P(N[2], e), [X(w), -0.1, 0.9], [X(e * 1.28), CEIL, 0.9], P(U[2], e)], s.tub, to);
    wall(k, [P(N[2], e), [X(w), -0.1, 0.9], [X(w), -0.86, 0.9], [X(w), -0.86, -0.5]], s.tub, to);
    wall(k, [P(N[1], e), P(N[2], e), [X(w), -0.86, -0.5], [X(e * 1.0), -0.86, -1.2]], s.tub, to);
    wall(k, [P(U[1], e), P(U[2], e), [X(e * 1.28), CEIL, 0.9], [X(0), CEIL, 0.9]], s.shell, to);
    wall(k, [P(U[0], e), P(U[1], e), [X(0), CEIL, 0.9], [X(0), CEIL, 0.9]], s.shell, to);
    for (const z of [-0.1, 0.3, 0.7]) {
      k.beam([[X(w), -0.86, z], [X(w), -0.1, z], [X(e * 1.28), 0.6, z], [X(e * 1.0), CEIL - 0.005, z], [X(e * 0.37), 0.574 + (z + 0.5) * 0.043, z]], 0.06, 0.05, s.frame, { to: [X(0), 0, z], r: 0.008 });
      k.bolts([X(e * 1.417), -0.06, z - 0.018], [X(e * 1.27), 0.52, z - 0.018], 7, 0.006, raw, [-e, 0.2, 0]);
    }
  }
  const row = l => [...l.slice(1).reverse().map(p => P(p, -1)), ...l.map(p => P(p, 1))];
  framed(k, s, row(N), { w: 0.055, h: 0.06, bolts: 0.12, gasket: false, to });
  framed(k, s, row(U), { w: 0.07, h: 0.08, bolts: 0.12, gasket: false, to });
  wall(k, [[X(-1.6), -0.86, 0.9], [X(1.6), -0.86, 0.9], [X(1.46), CEIL + 0.02, 0.9], [X(-1.46), CEIL + 0.02, 0.9]], s.tub, to);
  wall(k, [[X(-1.5), -0.85, 0.92], [X(1.5), -0.85, 0.92], [X(1.5), -0.85, -1.2], [X(-1.5), -0.85, -1.2]], s.floor, to);
  // ---- the coaming, right across, and the dash under it
  const zl = -0.53;
  wall(k, [[X(-1.36), -0.09, zl], [X(1.36), -0.09, zl], P([0.82, -0.18, -1.17], 1), P([0.82, -0.18, -1.17], -1)], s.roll, [0, 9, 0]);
  k.both(e => wall(k, [[X(e * 1.36), -0.09, zl], P([1.43, -0.15, -0.6], e), P([0.82, -0.18, -1.17], e), P([0.82, -0.18, -1.17], e)], s.roll, [0, 9, 0]));
  wall(k, [P([0.82, -0.179, -1.17], -1), P([0.82, -0.179, -1.17], 1), P([0, -0.185, -1.27], 1), P([0, -0.185, -1.27], 1)], s.roll, [0, 9, 0]);
  k.beam([[X(-1.405), -0.092, zl + 0.012], [-0.32, -0.092, zl + 0.012], [-0.268, -0.0755, zl + 0.022], [0.268, -0.0755, zl + 0.022], [0.32, -0.092, zl + 0.012], [X(1.405), -0.092, zl + 0.012]], 0.042, 0.015, s.rubber, { to: [CX, 3, zl], r: 0.006 });
  wall(k, [[X(-1.42), -0.09, -0.562], [X(1.42), -0.09, -0.562], [X(1.42), -0.4, -0.545], [X(-1.42), -0.4, -0.545]], s.shell, [0, 0, 1]);
  wall(k, [[X(-1.42), -0.4, -0.545], [X(1.42), -0.4, -0.545], [X(1.42), -0.42, -1.18], [X(-1.42), -0.42, -1.18]], s.dark, [0, -9, 0]);
  wall(k, [[X(-1.42), -0.41, -1.18], [X(1.42), -0.41, -1.18], [X(1.42), -0.86, -1.18], [X(-1.42), -0.86, -1.18]], s.dark, [0, -0.6, 0]);
  screens(k, s, [[-0.163, -0.1625, -0.538, 0.13, 0], [0, -0.1625, -0.547, 0, 1], [0.163, -0.1625, -0.538, -0.13, 2]], { m: s.gun });
  // the plate they are in: steel, folded, drawn in at the bottom, its paint gone along every edge
  casting(k, s, [[-0.262, -0.252], [0.262, -0.252], [0.284, -0.226], [0.284, -0.1], [0.27, -0.0865], [-0.27, -0.0865], [-0.284, -0.1], [-0.284, -0.226]], { m: raw, deep: 0.05 });
  caution(k, s, [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']], { y: -0.083, z: -0.4865, w: 0.05, step: 0.054, m: s.trim });
  k.at(0, -0.2745, -0.525, -0.42, 0, 0, () => board(k, s, 0.52, 0.046, [[1, [[4, 'toggles', [['ENG 1', 1], ['ENG 2', 1], ['ENG 3', 1], ['ENG 4', 1]]], [3, 'guards', '', ['BAY', 'ARM']], [3, 'studs', [['CANNON', 'on', 'panel'], ['ION', 'cool', 'alt'], ['PODS', 'on', 'panel']]]]]], { pad: 0.2, dots: 32 }));
  const cut = [[-0.088, -0.095], [0.088, -0.095], [0.088, 0.095], [-0.066, 0.095], [-0.088, 0.073]];
  cheek(k, s, -0.36, -0.19, -0.47, 0.155, 0.17, [
    [3.4, [[1, 'bars', [['shield', 'cool', 'SHD'], ['hullLeft', 'on', 'HULL'], ['thrust', 'good', 'DRV'], ['heatNow', 'bad', 'GUN']]]]],
    [2.4, [[1, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]]]]
  ], { cut });
  cheek(k, s, 0.36, -0.19, -0.47, 0.155, 0.17, [
    [3, [[1, 'arms', 'BAY', { cols: 3 }]]],
    [2.4, [[1, 'dials', '', [['FUEL', 0.6], ['OIL', 0.7], ['BUS', 0.5]]]]],
    [1.6, [[1, 'signs', [['HULL', 'bad', 'hull'], ['FIRE', 'bad', 'fire']]]]]
  ], { cut });
  sight(k, s, { x: -0.292, y: -0.0135, m: s.shell, trim: s.trim, arm: [[-0.255, -0.035, -0.575], [-0.34, -0.07, -0.64], [-0.36, -0.13, -0.86]], armR: 0.011, grips: true });
  // ---- the console between the seats: four throttles, the chart under its clip, the bay's doors
  k.at(CX, -0.5, -0.13, () => k.box(0.3, 0.52, 0.86, s.shell, 0.014));
  shelf(k, s, CX, 0.27, -0.236, [
    [-0.44, 0.24, [[1, [[1, 'speaker', 'FLEET'], [1, 'knob', 'NET'], [1, 'signs', [['TALK', 'good', 'comms']], 1]]], [1.3, [[1, 'breakers', 'BUS 1   BUS 2', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14']]]]]],
    [-0.16, 0.24, [[1, [[1, 'lever', 'THRUST', 'throttle', ['MAX', 'CUT'], KNOBS.twin(s), { long: 0.08, wide: 0.06 }], [1, 'lever', 'BAY', 'foils', ['OPEN', 'SHUT'], KNOBS.tee(s), { long: 0.07 }]]]]],
    [0.12, 0.34, [[1, [[1, 'blank']]]]]
  ], { dots: 18 });
  k.at(CX + 0.0, -0.216, 0.12, () => {
    k.at(0, 0, 0, 0, 0.06, 0, () => k.at(0, 0, 0, -HALF, 0, 0, () => k.panel(0.23, 0.3, p => {
      p.face('#c9c2a4').worn(12, 14, 8, 12, 'rgba(90,80,50,0.12)');
      for (let i = 1; i < 6; i++) p.line([[i * 3.8, 1], [i * 3.8, 28]], 0.05, { color: '#8f957f', high: 0 }).line([[1, i * 4.8], [22, i * 4.8]], 0.05, { color: '#8f957f', high: 0 });
      p.line([[3, 4], [8, 11], [14, 13], [19, 23]], 0.16, { color: '#9c2c1c', high: 0 });
      for (const [x, y] of [[3, 4], [8, 11], [14, 13], [19, 23]]) p.round(x, y, 0.55, { color: '#9c2c1c', high: 0 });
      p.round(14, 21, 3, { color: '#a9ab8c', high: 0 }).round(6, 20, 1.6, { color: '#b0a07c', high: 0 });
    }, s.gun, { dots: 16, d: 0.002, r: 0.0005 })));
    k.at(0, 0.006, -0.145, () => k.box(0.12, 0.01, 0.022, raw, 0.003));
    k.at(0.07, 0.008, 0.02, 0, 0.7, HALF, () => k.cyl(0.0042, 0.0042, 0.13, red, 8));
  });
  void paper;
  // ---- his seat, and the other one with its back folded down and the belt made fast over it
  seat(k, s, { wide: 0.46, ribs: 4, head: 0.01, foot: -0.85 });
  stick(k, [0, -0.845, -0.34], 0.45, s, () => grip(k, s));
  pedals(k, 0.12, -0.72, -0.93, s);
  k.at(X(CX), 0, 0, () => {
    k.at(0, -0.64, 0.12, () => {
      k.at(0, -0.055, 0, () => k.box(0.5, 0.05, 0.5, s.frame, 0.01));
      k.pad(0.42, 0.09, 0.44, s.leather, 0.3);
      k.at(0, 0.1, 0.0, 0.04, 0, 0, () => {
        k.box(0.5, 0.05, 0.56, s.frame, 0.012);
        k.both(e => k.at(e * 0.1, 0.03, 0, () => k.box(0.05, 0.012, 0.5, raw, 0.003)));
        k.strap([[-0.26, -0.05, 0.04], [-0.252, 0.034, 0.04], [0, 0.042, 0.03], [0.252, 0.034, 0.04], [0.26, -0.05, 0.04]], 0.045, s.web, [0, 1, 0]);
        k.at(0.03, 0.047, 0.03, HALF, 0, 0, () => k.box(0.06, 0.04, 0.008, raw, 0.002));
      });
    });
    // what he would have had in front of him: a bomb sight's hood, and a keyboard under a cloth cover
    k.at(0, -0.2, -0.505, -0.1, 0, 0, () => board(k, s, 0.4, 0.17, [[3, [[2, 'readout', 'BOMB AIMER', 'on', 5], [1, 'dials', '', [['HGT', 0.4]]]]], [2.4, [[2, 'keys', '', ['wwwwaaww', 'wwrwwwww']], [1, 'guards', '', ['SALVO']]]]], { dots: 16, body: 0.03 }));
    k.at(0, -0.05, -0.56, -0.25, 0, 0, () => {
      k.box(0.17, 0.09, 0.16, s.shell, 0.016);
      k.at(0, 0, 0.09, HALF, 0, 0, () => k.lathe([[0.058, -0.02], [0.062, 0.012], [0.054, 0.024], [0.046, 0.014], [0.044, -0.02]], s.rubber, { seg: 24, sharp: 0.4 }));
    });
  });
  // ---- the left wall, under his elbow: the consoles, their lids scuffed
  k.at(X(-1.19), -0.6, 0.2, () => k.box(0.5, 0.52, 1.34, s.shell, 0.014));
  shelf(k, s, -0.62, 0.22, -0.334, [
    [-0.33, 0.24, [[1, [[1, 'dials', 'ENGINES', [['1', 0.66], ['2', 0.63]]]]], [1, [[1, 'dials', '', [['3', 0.65], ['4', 0.4]]]]]]],
    [-0.06, 0.24, [[1, [[1, 'socket', 'SUIT  VOICE', 2]]], [1, [[1, 'toggles', [['O2', 1], ['HEAT', 1], ['DRY', 0]]]]]]],
    [0.24, 0.28, [[1, [[1, 'card', 'MISSION', '#b8861e']]], [2, [[1, 'vent', '']]]], { dots: 12 }]
  ]);
  const wx = () => X(-1.44) + 0.036,
    onL = (z, y, w, h, rows, o) => k.at(wx(z), y, z, 0, HALF, 0, () => board(k, s, w, h, rows, { dots: 16, body: 0.02, ...o }));
  onL(-0.29, -0.2, 0.3, 0.2, [[1, [[1, 'text', 'BAY DOORS', 1]]], [2.6, [[1, 'guards', '', ['OPEN', 'JAM']], [1, 'signs', [['SHUT', 'good', 'shut'], ['OPEN', 'on', 'open']], 1]]]]);
  onL(0.1, -0.2, 0.3, 0.2, [[1, [[1, 'text', 'GUNS', 1]]], [1.5, [[1, 'breakers', '', ['1', '2', '3', '4', '5', '6', '7', '8']]]], [1.5, [[1, 'breakers', '', ['9', '10', '11', '12', '13', '14', '15', '16']]]]]);
  onL(0.5, -0.2, 0.3, 0.2, [[1, [[1, 'speaker', 'DECK'], [1, 'grab', true]]]]);
  // blankets laced between the ribs, against the cold and the noise
  const cloth = soft(0x7a7252, 0.92),
    sewn = { m: cloth, d: 0.018, puff: 0.6, make: (k, w, h) => k.pad(w, h, 0.018, cloth, 0.6, 7) };
  k.both(e => {
    for (const [a, b] of [[-0.06, 0.26], [0.34, 0.66]]) {
      const [lo, hi] = [[1.382, 0.1], [1.292, 0.5]];
      quilt(k, s, flip(1, e > 0 ? [[X(lo[0]), lo[1], a], [X(lo[0]), lo[1], b], [X(hi[0]), hi[1], b], [X(hi[0]), hi[1], a]] : [[X(-lo[0]), lo[1], b], [X(-lo[0]), lo[1], a], [X(-hi[0]), hi[1], a], [X(-hi[0]), hi[1], b]]), 2, 3, { ...sewn, out: 0.02 });
      const roof = z => 0.575 + (z + 0.5) * 0.043;
      quilt(k, s, [[X(e * 0.62 - 0.32), roof(a), a], [X(e * 0.62 + 0.32), roof(a), a], [X(e * 0.62 + 0.32), roof(b), b], [X(e * 0.62 - 0.32), roof(b), b]], 4, 2, { ...sewn, out: 0.012 });
    }
  });
  k.both(e => quilt(k, s, [[X(e * 0.68 - 0.27), 0.576, -0.46], [X(e * 0.68 + 0.27), 0.576, -0.46], [X(e * 0.68 + 0.27), 0.59, -0.15], [X(e * 0.68 - 0.27), 0.59, -0.15]], 4, 2, { ...sewn, out: 0.012 }));
  // two stringers under the roof, from the window's head back
  for (const x of [-0.36, 0.36]) k.beam([[X(x), 0.545, -1.065], [X(x), 0.6, 0.88]], 0.05, 0.05, s.frame, { to: [X(x), -3, 0], r: 0.008 });
  // pipes and their colours along the wall, and a rail to hold on to when it turns
  k.both(e => {
    loom(k, s, [[X(e * 1.44), 0.02, -0.485], [X(e * 1.385), 0.02, -0.455], [X(e * 1.365), 0.02, -0.4], [X(e * 1.375), 0.03, 0.3], [X(e * 1.375), 0.03, 0.88]], [[0.013, red], [0.013, s.trim], [0.013, raw]], [0.57, 0.74, 0.9]);
    // (where they go through the wall)
    k.at(X(e * 1.386), 0.018, -0.45, 0, 0, e * 0.21, () => k.box(0.108, 0.134, 0.12, s.gun, 0.006));
    // (and the shoe on the window post that holds the end of the padded bar)
    k.at(X(e * 1.395), -0.108, zl - 0.002, () => (k.box(0.075, 0.082, 0.082, s.gun, 0.007), k.bolts([-e * 0.012, 0.026, 0.041], [-e * 0.012, -0.026, 0.041], 2, 0.006, raw, [0, 0, 1])));
    k.tube([[X(e * 1.18), 0.5, -0.34], [X(e * 1.18), 0.47, -0.3], [X(e * 1.18), 0.47, 0.76], [X(e * 1.18), 0.5, 0.8]], 0.014, raw);
    for (const z of [0.1, 0.5]) k.tube([[X(e * 1.18), 0.47, z], [X(e * 1.18), 0.62, z]], 0.009, s.gun);
  });
  // ---- overhead: a tray of switches between the two of them
  k.at(CX, CEIL - 0.045, -0.22, HALF - 0.12, 0, 0, () => board(k, s, 0.5, 0.5, [
    [1, [[1, 'text', 'FIRE HANDLES', 1.4]]],
    [3, [[1, 'guards', '', ['1', '2', '3', '4']]]],
    [3, [[1, 'toggles', [['FUEL 1', 1], ['FUEL 2', 1], ['FUEL 3', 1], ['FUEL 4', 1], ['XFEED', 0], ['PUMP', 1]], 6]]],
    [3, [[1, 'dials', '', [['CABIN', 0.7], ['BUS 1', 0.55], ['BUS 2', 0.55]]]]],
    [3, [[1, 'breakers', '', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20', '21', '22', '23', '24', '25', '26']]]]
  ], { dots: 13, body: 0.05 }));
  k.at(CX, CEIL - 0.03, 0.4, HALF, 0, 0, () => k.lamp(0.3, 0.06, 0.02, 0xffd9a0, 'panel', { level: 0.5, body: s.gun }));
  // the roof ahead of the tray: frames across it, the roof hatch's own box, an air duct each side, and what feeds the tray
  const under = z => 0.56 + (z + 1.1) * 0.03;
  for (const z of [-0.82, -0.52]) {
    k.beam([[X(-0.985 - (z + 0.82) * 0.98), under(z) - 0.012, z], [X(0.985 + (z + 0.82) * 0.98), under(z) - 0.012, z]], 0.06, 0.04, s.frame, { to: [CX, -3, z], r: 0.008 });
    k.bolts([X(-0.8), under(z) - 0.034, z], [X(0.8), under(z) - 0.034, z], 15, 0.006, raw, [0, -1, 0]);
  }
  k.at(CX, under(-0.67) - 0.02, -0.67, HALF - 0.03, 0, 0, () => board(k, s, 0.5, 0.2, [
    [1, [[1, 'text', 'ROOF HATCH', 1.3]]],
    [2.4, [[1, 'guards', 'BLOW', ['']], [1, 'signs', [['SHUT', 'good', 'shut'], ['FIRE', 'bad', 'fire']], 1], [1, 'dials', '', [['AIR', 0.8]]]]]
  ], { dots: 14, body: 0.03 }));
  k.both(e => {
    k.at(X(e * 0.6), under(-0.67) - 0.012, -0.67, HALF - 0.03, 0, 0, () => board(k, s, 0.34, 0.18, [[1, [[1, 'vent', '']]]], { dots: 14, body: 0.022 }));
    loom(k, s, [[X(e * 0.3), under(-0.98) - 0.02, -0.99], [X(e * 0.3), under(-0.9) - 0.05, -0.82], [X(e * 0.3), under(-0.6) - 0.055, -0.6], [X(e * 0.3), under(-0.45) - 0.055, -0.45]], [[0.009, s.rubber], [0.009, red], [0.009, s.trim]], [0.12, 0.7]);
    // (the box beside the tray that they end in)
    k.at(X(e * 0.296), under(-0.45) - 0.045, -0.44, () => {
      k.box(0.078, 0.11, 0.07, s.gun, 0.005);
      for (const z of [-0.022, 0.022]) k.at(0, -0.057, z, -HALF, 0, 0, () => k.bolt(0.005, raw));
    });
  });
  // ---- behind: the way aft, dogged, a ladder's rails, and a rack for four helmets with one in it
  k.at(CX, -0.1, 0.885, 0, Math.PI, 0, () => {
    k.beam(rounded([[-0.34, -0.66, 0], [0.34, -0.66, 0], [0.34, 0.6, 0], [-0.34, 0.6, 0]], 0.12, 5), 0.06, 0.05, s.frame, { closed: true, to: [0, 0, 1], r: 0.01 });
    k.at(0, 0, 0.0, () => k.prism(rounded([[-0.3, -0.62, 0], [0.3, -0.62, 0], [0.3, 0.56, 0], [-0.3, 0.56, 0]], 0.1, 5).map(p => [p[0], p[1]]), 0.03, s.shell, 0.008));
    k.at(0, 0.2, 0.045, HALF, 0, 0, () => k.torus(0.11, 0.011, red, { seg: 28, tube: 8 }));
    for (const q of [0, HALF]) k.at(0, 0.2, 0.04, 0, 0, q, () => k.box(0.21, 0.014, 0.01, red, 0.003));
    k.at(0, 0.42, 0.012, () => board(k, s, 0.36, 0.08, [[1, [[1, 'text', 'CREW DECK', 2.4]]]], { dots: 10, screws: false }));
  });
  k.at(-0.55, 0.2, 0.86, () => {
    k.box(0.36, 0.03, 0.09, s.frame, 0.004);
    k.at(0, 0.09, 0.0, () => {
      k.ball(0.105, s.mark, { seg: 20 });
      k.at(0, -0.01, -0.052, 0.1, 0, 0, () => k.ball(0.075, s.dark, { seg: 18 }));
      k.at(0, -0.07, 0, () => k.torus(0.085, 0.012, s.rubber, { seg: 22, tube: 7 }));
    });
  });
  bottle(k, s, -0.62, -0.18, 0.82, red, { r: 0.05, h: 0.32 });
  // ---- outside: the prow, a chine down each side, and wings as wide as a hall behind it
  k.outer(() => {
    const F = [[1.46, -0.2, -0.58], [0.84, -0.21, -1.21], [0, -0.22, -1.31]],
      G = [[1.9, -0.75, -0.6], [1.5, -0.95, -2.6], [0, -1.1, -5.6]],
      line = l => [...l.map(p => P(p, 1)), ...l.slice(0, -1).reverse().map(p => P(p, -1))];
    skin(k, line(F), line(G), s.hull, [CX, -4, -0.5], { cell: 0.35 });
    skin(k, line(G), line(G.map(([x, , z]) => [x * 0.7, -2.2, z * 0.8])), s.mark, [CX, -1.5, -0.5], { cell: 0.5 });
    k.beam([[CX, -0.225, -1.3], [CX, -1.02, -5.5]], 0.16, 0.05, s.mark, { to: [CX, 9, -3], r: 0.01 });
    k.both(e => {
      skin(k, [P(F[0], e), P([1.46, -0.16, 1.4], e)], [P([3.4, -0.9, -0.4], e), P([4.2, -0.9, 3], e)], s.hull, [CX, -6, 0], { cell: 0.4 });
      slab(k, [[X(e * 3.4), -0.4], [X(e * 6), 1.6], [X(e * 22), 12], [X(e * 22), 16], [X(e * 4), 14]], -0.98, 0.3, s.hull);
      pod(k, X(e * 2.7), -1.25, -5.2, [[0.03, 0], [0.09, 0.03], [0.09, 2.6], [0.2, 2.8], [0.22, 5]], s.gun, 14);
    });
  });
}

// ---------------------------------------------------------------- the Banshee

// One rider, lying down, shut in a shell like a beetle's wing case. No seat, no floor, no stick: a cradle takes his chest,
// two grips stand under the shell's edge where his hands fall, and everything he has to know is in the curve ahead of his eyes.
export function banshee(k) {
  const s = materials({ shell: 0x4a2f78, frame: 0x6a4aa0, tub: 0x2a1c46, trim: 0x8f6ad0, hull: 0x5b3f94, mark: 0x35235c, leather: 0x231a38, roll: 0x1a1230, face: '#150e26', ink: '#cdb6ff', gloss: 0.2, gun: 0x4d4668, steel: 0x9f94c8, lit: { on: 0xc98aff, good: 0x7affd8, cool: 0x58c8ff, bad: 0xff4a78 }, glyphs: true }),
    plain = { ...s, glyphs: false },
    violet = 0xb070ff,
    skinM = paint(0x3d2866, 0.34),
    rim = bare(0x7a62b4, 0.2),
    m = (e, p) => [e * p[0], p[1], p[2]],
    n = 28;
  const R = shell(k, [[-1.02, 0.52, 0.43, -0.4, 2.7], [-0.78, 0.62, 0.52, -0.5, 2.5], [-0.42, 0.7, 0.58, -0.58, 2.4], [0.02, 0.72, 0.58, -0.62, 2.4], [0.4, 0.6, 0.48, -0.55, 2.3]], skinM, { n, glass: (j, i) => j < 2 && ((i >= 1 && i <= 3) || (i >= n / 2 - 5 && i <= n / 2 - 3)) });
  // the mouth of the shell: a thick lip, and light laid in the groove behind it
  ring(k, R[0], 0.022, rim, { flat: 1.5, seg: 10, steps: 3, to: [0, 0, 0.4] });
  const lit = R[0].slice(0, n / 2).map(([x, y]) => [x * 0.985, 0.015 + (y - 0.015) * 0.985, -0.985]);
  strip(k, lit.slice().reverse(), 0.007, violet, { level: 1.2 });
  k.both(e => {
    const g = (j, q) => R[j][e > 0 ? q : n / 2 - 1 - q];
    // the ribs of the wing case: they run back from the mouth and meet behind his head
    const past = q => lerp(g(3, q), g(4, q), 1.25),
      near = q => lerp(g(0, q), g(1, q), 0.14);
    limb(k, [near(0), g(1, 0), g(2, 0), g(3, 0), past(0)].map(p => [p[0] * 0.985, p[1], p[2]]), [0.017, 0.034, 0.038, 0.036, 0.024], s.frame, { flat: 0.9, seg: 10 });
    limb(k, [near(4), g(1, 4), g(2, 4), g(3, 4), past(4)].map(p => [p[0] * 0.985, p[1] * 0.985, p[2]]), [0.018, 0.022, 0.028, 0.028, 0.016], s.frame, { flat: 0.9, seg: 10 });
    limb(k, [g(1, 1), lerp(g(1, 2), g(1, 3), 0.5), g(1, 4)].map(p => [p[0] * 0.99, p[1] * 0.99, p[2]]), [0.007, 0.0095, 0.014], rim, { flat: 1.4, seg: 10 });
    // (and the frame round the glass at the side)
    limb(k, [g(0, 1), g(1, 1), g(2, 1)].map(p => [p[0] * 0.99, p[1] * 0.99, p[2]]), [0.016, 0.014, 0.018], rim, { flat: 1.2, seg: 10 });
    limb(k, [g(2, 1), lerp(g(2, 2), g(2, 3), 0.5), g(2, 4)].map(p => [p[0] * 0.99, p[1] * 0.99, p[2]]), [0.007, 0.014, 0.018], rim, { flat: 1.2, seg: 10 });
    // veins of light under the skin, from the core behind him to the mouth
    for (const q of [6, 8]) strip(k, (e > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0]).map(j => g(j, q === 6 ? 5 : 6)).map(p => [p[0] * 0.988, p[1] * 0.985, p[2]]), 0.005, violet, { level: 0.8 });
    // plates let into the wall, long ones, each lapped over the one behind it as a beetle's are, a light under each lip
    const at = (t, q) => { const j = Math.min(3, Math.floor(t)), i = ((e > 0 ? q : n / 2 - 1 - q) + n) % n; return lerp(R[j][i], R[j + 1][i], t - j); },
      on = (t, q, f) => { const i = Math.floor(q), p = lerp(at(t, i), at(t, i + 1), q - i); return [p[0] * f, p[1] * f, p[2]]; };
    [[-1, 0.075, 0], [-2, 0.085, 0.3], [-3, 0.09, 0.1], [2, 0.05, 1.9]].forEach(([q, w, d], c) => {
      for (let i = 2; i >= 0; i--) {
        const t = 0.35 + d + i * 0.95;
        if (t > 3.2) continue;
        limb(k, [on(t, q, 0.955), on(t + 0.3, q, 0.965), on(t + 0.75, q, 0.98), on(Math.min(3.9, t + 1.2), q, 0.995)], [0.013, w, w * 0.95, 0.004], (i + c) % 2 ? s.shell : s.frame, { seg: 13, steps: 5, flat: 0.26 });
        // two chased lines down its back, and the smith's beads where they end
        for (const o of [-0.17, 0.17]) limb(k, [0.2, 0.5, 0.8].map((v, u) => on(Math.min(3.95, t + v), q + o * [0.5, 1, 0.8][u], [0.934, 0.931, 0.946][u] + [0.008, 0, 0, 0.02][c])), [0.0012, 0.0024, 0.0012], rim, { seg: 6, steps: 5, close: 'roll' });
        for (const v of [0.86, 0.93]) k.at(...on(Math.min(3.95, t + v), q, 0.95 + (c === 3 ? 0.012 : 0)), () => k.ball(0.0055 - (v - 0.86) * 0.02, rim, { seg: 10 }));
        if (c < 3) {
          const f = c === 1 ? 0.9 : 0.906,
            [a, b] = [on(t + 0.18, q, f + 0.012), on(t + 0.4, q, f)];
          strip(k, e > 0 ? [a, b] : [b, a], 0.0065, c === 1 ? 0x58c8ff : violet, { name: ['power', 'panel', 'panel'][c], level: 1 });
        }
      }
    });
    // the wall over the ribs' lower run: scales, small and close, that open to cool what is behind them, and the rider's tablet
    for (let r = 0; r < 4; r++) for (let i = 0; i < 12; i++) {
      const t = 1.05 + i * 0.24 + (r % 2) * 0.12,
        q = [-0.62, -0.34, 0.42, 0.72][r];
      if (t > 3.6 || (r > 1 && t < 2.1) || (r < 2 && t > 1.95 && t < 2.6)) continue;
      limb(k, [on(t, q, 0.975), on(t + 0.11, q, 0.968), on(Math.min(3.95, t + 0.3), q, 0.99)], [0.006, 0.03, 0.014], (i + r) % 3 ? s.shell : s.frame, { seg: 11, steps: 4, flat: 0.3 });
      if (r === 1 && i % 2 === 0) k.at(...on(t + 0.12, q, 0.951), 0, -e * HALF, 0, () => k.lamp(0.009, 0.009, 0.003, violet, 'panel', { round: true, level: 0.9, body: rim }));
    }
    k.at(...on(2.36, -0.42, 0.93), 0, -e * HALF, 0, () => k.at(0, 0, 0, 0.0, 0, 0, () => {
      k.at(0, 0, -0.012, () => k.prism([[-0.082, -0.03], [-0.06, -0.052], [0.06, -0.052], [0.082, -0.03], [0.082, 0.03], [0.06, 0.052], [-0.06, 0.052], [-0.082, 0.03]], 0.016, s.frame, 0.004));
      k.at(0, 0, 0.0065, () => board(k, s, 0.118, 0.08, [[2, [[1, 'readout', '', 'on', 5]]], [1.4, [[1, 'signs', [['A', 'good', 'comms'], ['B', 'cool', 'shield'], ['C', 'on', 'boost']], 3]]]], { screws: false, dots: 32, rim: s.dark }));
    }));
    // ---- a grip each side on its stalk; they work with his wrists
    limb(k, [[0.62, -0.42, -0.5], [0.52, -0.45, -0.42], [0.42, -0.43, -0.38], [0.355, -0.385, -0.37]].map(p => m(e, p)), [0.07, 0.045, 0.034, 0.03], s.frame, { seg: 12 });
  });
  // the wing case's two halves meet over his back, plate behind plate
  for (const i of [-1, 0, 1]) for (const [a, b, u] of [[-0.62, -0.1, 0.545], [-0.18, 0.36, 0.55]]) limb(k, [[i * 0.17, u - Math.abs(i) * 0.02, a], [i * 0.18, u + 0.014 - Math.abs(i) * 0.02, lerp([a], [b], 0.4)[0]], [i * 0.165, u - 0.02 - Math.abs(i) * 0.015, b]], [0.02, 0.082, 0.03], (i + (a < -0.5)) % 2 ? s.shell : s.frame, { seg: 13, flat: 0.22, to: [0, -0.5, 0] });
  const hand = e => {
    k.at(e * 0.345, -0.365, -0.37, 0, 0, e * 0.35, () => {
      limb(k, [[0, -0.02, 0], [0, 0.03, -0.004], [0, 0.085, 0.004], [0, 0.125, 0.022]], [0.02, 0.0235, 0.0215, 0.014], s.leather, { seg: 14, close: 'roll' });
      for (let i = 0; i < 4; i++) k.at(0, 0.012 + i * 0.02, 0, HALF, 0, 0, () => k.at(0, 0, 0, HALF, 0, 0, () => k.torus(0.0245, 0.0034, rim, { seg: 22, tube: 8 })));
      k.at(0, 0.118, 0.034, -0.7, 0, 0, () => k.lamp(0.013, 0.013, 0.004, e > 0 ? s.lit.bad : 0x7affd8, e > 0 ? 'panel' : 'boost', { round: true, level: 1.1, body: rim }));
      // the guard over the knuckles
      limb(k, [[0, -0.03, -0.012], [0, 0.0, -0.055], [0, 0.07, -0.066], [0, 0.13, -0.03]], [0.013, 0.015, 0.014, 0.01], s.shell, { seg: 10, flat: 0.5, to: [0, 0.05, 0], close: 'roll' });
    });
  };
  k.mover('stick', [0.38, -0.45, -0.37], () => hand(1));
  k.mover('throttle', [-0.38, -0.45, -0.37], () => hand(-1));
  // ---- the cradle: chin, breast and arms, hide over a shaped frame, and the clasp at the small of his back
  k.at(0, -0.33, -0.08, 0.16, 0, 0, () => {
    k.pad(0.34, 0.1, 0.42, s.leather, 0.7);
    k.both(e => k.at(e * 0.2, 0.03, -0.02, 0, 0, e * 0.6, () => k.pad(0.12, 0.09, 0.4, s.leather, 0.7)));
    k.at(0, 0.035, -0.235, 0.5, 0, 0, () => k.pad(0.18, 0.07, 0.1, s.leather, 0.8));
    k.at(0, -0.07, 0, () => k.box(0.44, 0.05, 0.46, s.frame, 0.018));
    k.at(0, 0.052, 0.05, () => k.box(0.03, 0.012, 0.3, rim, 0.004));
  });
  for (const e of [1, -1]) limb(k, [[0.12, -0.42, -0.02], [0.3, -0.5, 0], [0.52, -0.46, 0.02], [0.66, -0.34, 0.02]].map(p => m(e, p)), [0.04, 0.036, 0.04, 0.06], s.frame, { seg: 12 });
  // ---- the brow of light: the three screens hang in one crescent, its horns turned up to the mouth of the shell
  const sill = [[0.46, -0.155, -0.98], [0.62, -0.13, -0.5], [0.7, -0.12, 0.1]];
  deck(k, s, sill, { line: [[0, -0.079], [0.1, -0.0775], [0.2, -0.0725], [0.25, -0.0755], [0.283, -0.087]], wide: 0.2, socket: 0.612, thick: 0.05, tall: 0.016, m: s.shell, roll: rim, r: 0.0078 });
  dashFace(k, s, { w: 0.33, y: -0.08, low: -0.33, row: [[3, 'studs', [['A', 'good', 'power'], ['B', 'cool', 'alt'], ['C', 'on', 'panel']]], [2, 'readout', '', 'on', 7], [3, 'studs', [['D', 'good', 'comms'], ['E', 'on', 'panel'], ['F', 'bad', 'fire']]]], rowY: -0.271, rowW: 0.38 });
  screens(k, s, [[-0.163, -0.1625, -0.538, 0.13, 0], [0, -0.1625, -0.547, 0, 1], [0.163, -0.1625, -0.538, -0.13, 2]], { bolts: false, m: s.dark });
  casting(k, s, [[-0.06, -0.272], [0.06, -0.272], [0.18, -0.252], [0.27, -0.232], [0.33, -0.18], [0.35, -0.105], [0.335, -0.07], [0.3, -0.092], [0.255, -0.0865], [-0.255, -0.0865], [-0.3, -0.092], [-0.335, -0.07], [-0.35, -0.105], [-0.33, -0.18], [-0.27, -0.232], [-0.18, -0.252]], { m: s.shell, deep: 0.05 });
  caution(k, plain, [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']], { y: -0.0835, z: -0.4855, w: 0.05, step: 0.054, m: s.dark });
  sight(k, s, { round: true, x: -0.292, m: s.frame, trim: rim, arm: [[-0.292, -0.08, -0.55], [-0.3, -0.112, -0.56]], armR: 0.012 });
  // what would be panels elsewhere are two petals at the crescent's ends
  k.both(e => k.at(e * 0.376, -0.176, -0.462, -0.12, -e * 0.66, 0, () => {
    k.at(0, 0, -0.016, HALF, 0, 0, () => k.lathe([[0.108, -0.03], [0.112, 0], [0.105, 0.014], [0.092, 0.017], [0.086, 0.01], [0.084, -0.004]], s.frame, { seg: 34, sharp: 0.4 }));
    k.at(0, 0, -0.016, HALF, 0, 0, () => k.lathe([[0.0855, -0.004], [0.066, -0.014], [0, -0.0145]], s.dark, { seg: 34, sharp: 0.2 }));
    // (small enough that its corners lie inside the petal's mouth from where the pilot sits)
    k.at(0, 0, -0.0055, () => k.prism([[-0.057, -0.036], [-0.036, -0.06], [0.036, -0.06], [0.057, -0.036], [0.057, 0.036], [0.036, 0.06], [-0.036, 0.06], [-0.057, 0.036]].map(([x, y]) => [x * 1.17, y * 1.17]), 0.012, s.frame, 0.003));
    board(k, s, 0.1, 0.106, e < 0 ? [
      [3.4, [[1, 'bars', [['shield', 'cool', 'S'], ['hullLeft', 'good', 'H'], ['thrust', 'on', 'D'], ['heatNow', 'bad', 'G']]]]],
      [2, [[1, 'signs', [['A', 'cool', 'shield'], ['B', 'bad', 'shieldLow'], ['C', 'cool', 'ion']], 3]]]
    ] : [
      [3, [[1, 'arms', '', { cols: 3, round: true, color: 'good' }]]],
      [2, [[1, 'signs', [['A', 'bad', 'hull'], ['B', 'bad', 'fire'], ['C', 'good', 'power']], 3]]]
    ], { screws: false, dots: 28, rim: s.dark });
  }));
  // ---- behind: where the shell's two halves close, and the core that lifts it
  k.at(0, 0.0, 0.395, () => {
    k.at(0, 0, 0, -HALF, 0, 0, () => k.lathe([[0.17, -0.02], [0.165, 0.012], [0.13, 0.03], [0.1, 0.022], [0.09, 0.0]], s.frame, { seg: 32, sharp: 0.4 }));
    k.at(0, 0, 0.0, 0, Math.PI, 0, () => k.lamp(0.17, 0.17, 0.01, violet, 'power', { round: true, level: 0.7 }));
    for (let i = 0; i < 6; i++) limb(k, [[Math.cos(i * 1.047 + 0.52) * 0.15, Math.sin(i * 1.047 + 0.52) * 0.15, -0.01], [Math.cos(i * 1.047 + 0.52) * 0.3, Math.sin(i * 1.047 + 0.52) * 0.26, -0.015], [Math.cos(i * 1.047 + 0.52) * 0.5, Math.sin(i * 1.047 + 0.52) * 0.42, -0.05]], [0.026, 0.018, 0.024], s.frame, { seg: 9 });
  });
  // ---- outside: the beak below, a gun each side of it, and the wings, swept down to their pods
  k.outer(() => {
    const f = [[-0.56, -0.24, -0.5], [-0.42, -0.24, -1.05], [0.42, -0.24, -1.05], [0.56, -0.24, -0.5]],
      o = [[-0.75, -0.6, -0.5], [-0.5, -0.56, -1.9], [0.5, -0.56, -1.9], [0.75, -0.6, -0.5]];
    skin(k, f, o, s.hull, [0, -2, 0], { cell: 0.2 });
    k.both(e => {
      limb(k, [[0.42, -0.75, -0.9], [0.46, -0.78, -2.2], [0.44, -0.86, -3.6]].map(p => m(e, p)), [0.14, 0.12, 0.05], s.hull, { seg: 12 });
      pod(k, e * 0.44, -0.84, -4.2, [[0.02, 0], [0.04, 0.02], [0.05, 0.6], [0.05, 1.4]], s.gun, 12);
      limb(k, [[1.0, -0.4, 0.9], [1.9, -0.15, 1.1], [3.2, -0.4, 1.5], [4.3, -0.95, 1.7]].map(p => m(e, p)), [0.4, 0.32, 0.24, 0.12], s.hull, { seg: 12, flat: 0.3, to: [0, 9, 0] });
      limb(k, [[4.2, -0.9, 2.6], [4.35, -1.0, 1.6], [4.3, -1.05, 0.6]].map(p => m(e, p)), [0.1, 0.17, 0.05], s.mark, { seg: 12 });
    });
  });
}

// ---------------------------------------------------------------- the Seraph

// A teardrop with no window in it: what the pilot sees is brought in from outside and hung in a great lit arch. He stands,
// or kneels, before it as he would in a temple. A globe of the battle turns over its lens at his right hand.
export function seraph(k) {
  const s = materials({ shell: 0x35406e, frame: 0x5a6aa8, tub: 0x1c2342, trim: 0x8aa0e0, hull: 0x8f97b4, mark: 0x4a5480, floor: 0x2c3458, leather: 0x1f2440, roll: 0x141930, face: '#0d1226', ink: '#b6ccff', gloss: 0.2, gun: 0x4a5274, steel: 0x9aa8d4, lit: { on: 0x8fa8ff, good: 0x70f0e0, cool: 0x50b8ff, bad: 0xff4f6a }, glyphs: true }),
    plain = { ...s, glyphs: false },
    blue = 0x5f8cff,
    skinM = paint(0x27305a, 0.34),
    rim = bare(0x8494cc, 0.18),
    gold = bare(0xa68a52, 0.24),
    m = (e, p) => [e * p[0], p[1], p[2]],
    n = 32;
  const R = shell(k, [[-1.06, 0.72, 0.47, -0.42, 2.2], [-0.8, 0.8, 0.56, -0.62, 2.2], [-0.35, 0.86, 0.66, -0.86, 2.3], [0.15, 0.82, 0.66, -0.86, 2.3], [0.55, 0.62, 0.52, -0.7, 2.2]], skinM, { n });
  // the arch: three hoops, the middle one a tube of light, and the sockets that hang the picture in it
  const hoopOf = (f, z, up = 0.02) => R[0].map(([x, y]) => [x * f, up + (y - up) * f, z]);
  ring(k, hoopOf(1.0, -1.05), 0.026, rim, { flat: 1.2, seg: 10, steps: 3, to: [0, 0, 0.4] });
  ring(k, hoopOf(1.045, -0.94), 0.024, s.frame, { flat: 1.3, seg: 10, steps: 3, to: [0, 0, 0.4] });
  strip(k, [-3, -2, -1, ...Array.from({ length: n / 2 + 3 }, (_, i) => i)].map(i => hoopOf(1.018, -0.993)[(i + n) % n]).reverse(), 0.012, blue, { level: 1.5 });
  for (const i of [1, 4, n / 2 - 5, n / 2 - 2]) {
    const [x, y] = hoopOf(0.985, 0)[i];
    k.at(x, y, -1.02, 0, 0, Math.atan2(y - 0.02, x), () => {
      k.lathe([[0, -0.03], [0.012, -0.0285], [0.021, -0.021], [0.0255, -0.008], [0.0255, 0.006], [0.021, 0.018], [0.012, 0.0245], [0, 0.026]], gold, { seg: 28, sharp: 0.3 });
      k.at(-0.022, 0, 0.0, 0, -HALF, 0, () => k.lamp(0.012, 0.012, 0.004, 0x9fd0ff, 'panel', { round: true, level: 1.2 }));
    });
  }
  // the keystone: its order's sign, over the middle of the arch
  k.at(0, 0.485, -0.985, 0.35, 0, 0, () => {
    limb(k, [[-0.13, 0.02, 0], [-0.07, -0.012, 0.012], [0, -0.03, 0.018], [0.07, -0.012, 0.012], [0.13, 0.02, 0]], [0.012, 0.024, 0.034, 0.024, 0.012], gold, { seg: 12, flat: 0.7, to: [0, 0, 9] });
    k.at(0, -0.03, 0.043, () => k.lamp(0.02, 0.02, 0.006, blue, 'shield', { round: true, level: 1.6 }));
  });
  k.both(e => {
    const g = (j, q) => R[j][e > 0 ? q : (n / 2 - 1 - q + n) % n];
    // buttresses, from the arch over and round to the wall behind
    for (const [q, r] of [[1, 0.036], [4, 0.03]]) limb(k, [lerp(g(0, q), g(1, q), 0.5), g(1, q), g(2, q), g(3, q), lerp(g(3, q), g(4, q), 1.2)].map(p => [p[0] * 0.985, p[1] * 0.985, p[2]]), [0.016, r * 0.95, r * 1.2, r, r * 0.7], s.frame, { seg: 11, flat: 0.9 });
    // the wall between them: leaves of polished shell, each lapped over the next and leaning back, as feathers lie on a wing
    const on = (t, q, f) => { const j = Math.min(3, Math.floor(t)), p = lerp(g(j, (q + n) % n), g(j + 1, (q + n) % n), t - j); return [p[0] * f, p[1] * f, p[2]]; };
    for (let i = 0; i < 9; i++) {
      const t = 0.62 + i * 0.36,
        w = 0.085 - 0.012 * (i % 2);
      limb(k, [on(t + 0.5, -4, 0.99), on(t + 0.3, -2, 0.985), on(t + 0.12, -1, 0.98), on(t, 0, 0.985)], [w * 0.5, w, w * 0.92, 0.0035], i % 2 ? s.shell : s.frame, { seg: 12, steps: 4, flat: 0.2 });
      limb(k, [on(t + 0.02, 1, 0.985), on(t + 0.12, 2, 0.98), on(t + 0.3, 3, 0.985)], [0.0035, w * 0.75, 0.02], i % 2 ? s.frame : s.shell, { seg: 12, steps: 4, flat: 0.2 });
    }
    // and a seam of light where the leaves are rooted
    const seam = [0.5, 1, 1.5, 2, 2.5, 3, 3.6].map(t => { const [a, b] = [on(t, 0, 0.965), on(t, 1, 0.965)]; return lerp(a, b, 0.5); });
    strip(k, e > 0 ? seam : seam.reverse(), 0.007, blue, { level: 1.1 });
    // ---- the lecterns: a stem that flares to a tray, one for the engines, one for the battle's globe
    k.at(e * 0.56, -0.34, -0.24, () => {
      k.at(0, -0.26, 0, () => k.lathe([[0.13, -0.24], [0.11, -0.2], [0.05, -0.1], [0.045, 0.04], [0.09, 0.15], [0.165, 0.2], [0.172, 0.215], [0.16, 0.225], [0, 0.222]], s.frame, { seg: 30, sharp: 0.25 }));
      for (let i = 0; i < 6; i++) k.at(Math.cos(i * 1.047) * 0.158, -0.03, Math.sin(i * 1.047) * 0.158, -HALF, 0, 0, () => k.lamp(0.014, 0.014, 0.004, i % 2 ? blue : 0x70f0e0, ['panel', 'power', 'comms'][i % 3], { round: true, level: 0.9, body: rim }));
    });
  });
  // over his head long ones run back from the keystone, a thread of light between them
  for (const i of [-2, -1, 0, 1, 2]) limb(k, [[i * 0.08, 0.5, -0.86], [i * 0.115, 0.6, -0.45], [i * 0.125, 0.635, 0.05], [i * 0.08, 0.52, 0.48]].map(p => [p[0], p[1] - Math.abs(i) * 0.014, p[2]]), [0.018, 0.052, 0.058, 0.02], i % 2 ? s.frame : s.shell, { seg: 12, flat: 0.24, to: [0, -0.4, 0] });
  // the globe: rings of light round a small bright craft, over a lens
  k.at(0.56, -0.376, -0.24, () => {
    k.lathe([[0.09, -0.002], [0.084, 0.012], [0.06, 0.02], [0, 0.026]], rim, { seg: 26, sharp: 0.2 });
    k.at(0, 0.024, 0, -HALF, 0, 0, () => k.lamp(0.07, 0.07, 0.004, blue, 'power', { round: true, level: 1.5 }));
    k.adrift = true; // (a picture made of light)
    k.mover('stick', [0.56, -0.24, -0.24], () => k.at(0, 0.136, 0, () => {
      for (const [a, b, r] of [[0, 0, 0.085], [HALF, 0, 0.085], [HALF, 1.05, 0.085], [HALF, 2.1, 0.085]]) k.at(0, 0, 0, 0, b, 0, () => k.at(0, 0, 0, a, 0, 0, () => {
        const c = Array.from({ length: 21 }, (_, i) => [Math.cos((i / 20) * Math.PI * 2) * r, Math.sin((i / 20) * Math.PI * 2) * r]);
        for (let i = 0; i < 20; i++) {
          const [p, q] = [c[i], c[i + 1]];
          k.at((p[0] + q[0]) / 2, 0, (p[1] + q[1]) / 2, 0, -Math.atan2(q[1] - p[1], q[0] - p[0]), 0, () => k.lamp(0.0275, 0.0016, 0.0012, 0x7fc4ff, 'panel', { level: 0.9 }));
        }
      }));
      k.at(0, 0, 0, () => k.ball(0.011, gold, { seg: 14 }));
      for (const [x, y, z, h] of [[0.04, 0.02, -0.03, 0xff4f6a], [-0.03, 0.03, 0.04, 0xff4f6a], [0.02, -0.035, 0.03, 0x70f0e0], [-0.045, -0.01, -0.025, 0x70f0e0]]) k.at(x, y, z, () => k.lamp(0.007, 0.007, 0.004, h, 'panel', { round: true, level: 1.4 }));
    }));
    k.adrift = false;
  });
  // on the left one: a stone to push along its groove for the engines, and what they are doing written round it
  k.at(-0.56, -0.375, -0.24, 0, 0.5, 0, () => {
    k.at(0, 0, 0, -HALF, 0, 0, () => board(k, s, 0.2, 0.2, [[1, [[1, 'lever', '', 'throttle', ['', ''], () => {
      k.lathe([[0, -0.012], [0.02, -0.012], [0.03, 0], [0.024, 0.016], [0, 0.022]], gold, { seg: 22, sharp: 0.2 });
      k.at(0, 0.02, 0, -HALF, 0, 0, () => k.lamp(0.016, 0.016, 0.004, 0x70f0e0, 'boost', { round: true, level: 1.4 }));
    }, { long: 0.05, wide: 0.034 }], [1, 'readout', '', 'cool', 6]]]], { screws: false, dots: 18, rim: gold }));
  });
  // ---- the altar the screens stand on: one swell of shell on a foot, its top edge gold
  const sill = [[0.62, -0.165, -1.03], [0.76, -0.14, -0.5], [0.82, -0.14, 0.1]];
  deck(k, s, sill, { line: [[0, -0.072], [0.08, -0.0745], [0.17, -0.079], [0.24, -0.082], [0.3, -0.096]], wide: 0.22, socket: 0.806, thick: 0.045, tall: 0.014, m: s.shell, roll: gold, r: 0.0065 });
  limb(k, [[-0.64, -0.17, -1.03], [-0.3, -0.182, -1.045], [0.3, -0.182, -1.045], [0.64, -0.17, -1.03]], [0.022, 0.026, 0.026, 0.022], s.frame, { flat: 0.8, seg: 10, to: [0, 0, 0] });
  dashFace(k, s, { w: 0.29, y: -0.085, low: -0.33, row: [[3, 'studs', [['A', 'good', 'power'], ['B', 'cool', 'alt'], ['C', 'on', 'panel']]], [2, 'readout', '', 'cool', 9], [3, 'studs', [['D', 'good', 'comms'], ['E', 'cool', 'panel'], ['F', 'bad', 'fire']]]], rowY: -0.274, rowW: 0.4 });
  limb(k, [[0, -0.4, -0.64], [0, -0.55, -0.68], [0, -0.7, -0.66], [0, -0.86, -0.6]], [0.1, 0.11, 0.13, 0.24], s.frame, { seg: 18, flat: 0.6 });
  screens(k, s, [[-0.163, -0.1625, -0.538, 0.13, 0], [0, -0.1625, -0.547, 0, 1], [0.163, -0.1625, -0.538, -0.13, 2]], { bolts: false, m: s.dark });
  casting(k, s, [[-0.1, -0.272], [0, -0.278], [0.1, -0.272], [0.2, -0.256], [0.28, -0.232], [0.318, -0.195], [0.328, -0.15], [0.326, -0.108], [0.3, -0.093], [0.262, -0.0865], [-0.262, -0.0865], [-0.3, -0.093], [-0.326, -0.108], [-0.328, -0.15], [-0.318, -0.195], [-0.28, -0.232], [-0.2, -0.256]], { m: s.shell, deep: 0.05 });
  caution(k, plain, [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']], { split: 0.03, step: 0.053, y: -0.0835, z: -0.4855, w: 0.049, m: s.dark });
  sight(k, s, { round: true, x: 0.295, m: s.frame, trim: gold, arm: [[0.295, -0.08, -0.55], [0.303, -0.112, -0.56]], armR: 0.012 });
  // tablets, standing by the altar on a horn each
  k.both(e => {
    limb(k, [[0.28, -0.19, -0.55], [0.335, -0.235, -0.535], [0.385, -0.2, -0.49]].map(p => m(e, p)), [0.026, 0.02, 0.026], gold, { seg: 10 });
    k.at(e * 0.374, -0.17, -0.465, -0.12, -e * 0.66, 0, () => {
      const o = rounded([[-0.075, -0.1, 0], [0.075, -0.1, 0], [0.088, 0.06, 0], [0, 0.112, 0], [-0.088, 0.06, 0]], 0.03, 4).map(p => [p[0], p[1]]);
      k.at(0, 0, -0.004, () => k.prism(o, 0.022, s.frame, 0.006));
      k.at(0, -0.012, 0, () => board(k, s, 0.125, 0.14, e < 0 ? [
        [3.4, [[1, 'bars', [['shield', 'cool', 'S'], ['hullLeft', 'good', 'H'], ['thrust', 'on', 'D'], ['heatNow', 'bad', 'G']]]]],
        [2, [[1, 'signs', [['A', 'cool', 'shield'], ['B', 'bad', 'shieldLow'], ['C', 'cool', 'ion']], 3]]]
      ] : [
        [2.2, [[1, 'arms', '', { cols: 6, round: true, color: 'good' }]]],
        [2.2, [[1, 'readout', '', 'cool', 12]]],
        [1.8, [[1, 'signs', [['A', 'bad', 'hull'], ['B', 'bad', 'fire'], ['C', 'good', 'power']], 3]]]
      ], { screws: false, dots: 28, rim: gold }));
      k.at(0, 0.082, 0.004, () => k.lamp(0.014, 0.014, 0.004, blue, 'power', { round: true, level: 1.2 }));
    });
  });
  // ---- where he kneels: a dais with a rest for the shins and one for the breast, and a rail of hide behind
  k.at(0, -0.85, -0.05, () => k.lathe([[0.42, -0.02], [0.4, 0.03], [0.36, 0.05], [0, 0.055]], s.frame, { seg: 36, sharp: 0.3 }));
  k.both(e => k.at(e * 0.13, -0.74, 0.0, 0.1, 0, 0, () => k.pad(0.15, 0.09, 0.42, s.leather, 0.7)));
  k.at(0, -0.42, 0.33, 0.15, 0, 0, () => k.pad(0.44, 0.2, 0.09, s.leather, 0.7));
  limb(k, [[0, -0.82, 0.34], [0, -0.62, 0.42], [0, -0.44, 0.4]], [0.05, 0.035, 0.05], s.frame, { seg: 12 });
  // ---- behind: the door, leaves that part from the middle
  k.at(0, -0.06, 0.53, 0, Math.PI, 0, () => {
    for (const e of [1, -1]) k.at(0, 0, 0, () => k.prism((e > 0 ? l => l : l => l.map(([x, y]) => [-x, y]).reverse())([[0.012, -0.42], [0.2, -0.36], [0.31, -0.18], [0.33, 0.06], [0.25, 0.28], [0.12, 0.4], [0.012, 0.43]]), 0.03, s.frame, 0.008));
    strip(k, [[-0.0, -0.4, 0.004], [0.004, -0.4, 0.004]], 0.004, blue, { level: 0.4 });
    k.at(0, 0.02, 0.012, () => k.lamp(0.008, 0.7, 0.004, blue, 'panel', { level: 1.1, body: s.dark }));
    k.at(0, 0.06, 0.018, HALF, 0, 0, () => k.lathe([[0.06, -0.01], [0.062, 0.006], [0.045, 0.018], [0, 0.022]], gold, { seg: 26, sharp: 0.2 }));
  });
  // ---- outside: the drop's own brow and flanks, silver, falling away to the front
  k.outer(() => {
    const f = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI; return [Math.cos(a) * 0.86, -0.32, -0.5 - Math.sin(a) * 0.72]; }),
      o = f.map(([x, , z], i) => { const a = (i / 12) * Math.PI; return [Math.cos(a) * 1.9, -0.85, -0.5 - Math.sin(a) * 3.4]; }),
      u = o.map(([x, , z]) => [x * 1.02, -1.2, z * 1.02]);
    skin(k, f, o, s.hull, [0, -3, 0], { cell: 0.25 });
    skin(k, o, u, s.mark, [0, -1, -1], { cell: 0.3 });
    k.both(e => limb(k, [[1.5, -0.85, 0.8], [1.95, -0.95, -0.8], [1.6, -1.05, -2.8]].map(p => m(e, p)), [0.16, 0.2, 0.05], s.mark, { seg: 12 }));
  });
}

// ---------------------------------------------------------------- the Covenant's heavy craft

// Cerastes, Tarasque: from the same yards as the Seraph, for the ones sent in first. The shell is doubled and doubled again,
// plates over plates, with the heat of the guns let out between them; two horns of armour stand in the window's own frame.
export function heavy(k) {
  const s = materials({ shell: 0x4a1f4c, frame: 0x7a3a78, tub: 0x2a1330, trim: 0xb05a9c, hull: 0x4b3a78, mark: 0x2c2448, floor: 0x38223c, leather: 0x2c1a2e, roll: 0x1c0f20, face: '#1a0c1c', ink: '#ffc0ea', gloss: 0.24, gun: 0x5a4a60, steel: 0xb096b8, lit: { on: 0xff7ad0, good: 0x7affd8, cool: 0x58c8ff, bad: 0xff4a4a }, glyphs: true }),
    plain = { ...s, glyphs: false },
    hot = 0xff4fb0,
    skinM = paint(0x4a1650, 0.72),
    rim = bare(0x9a6a9c, 0.22),
    m = (e, p) => [e * p[0], p[1], p[2]],
    to = [0, 0.05, -0.1],
    at = {
      a: [0.5, -0.15, -1.08],
      A: [0.7, 0.12, -0.94],
      T: [0.42, 0.46, -0.76],
      M: [0, 0.54, -0.72],
      b: [0.82, -0.12, -0.4],
      B: [0.86, 0.14, -0.36],
      U: [0.52, 0.6, -0.24],
      N: [0, 0.68, -0.2],
      c: [0.76, -0.1, 0.5],
      C: [0.8, 0.14, 0.5],
      V: [0.46, 0.54, 0.5],
      O: [0, 0.62, 0.5]
    },
    sill = [at.a, at.b, at.c];
  cage(k, s, at, {
    to,
    panes: [['-a', 'a', 'A', 'T', 'M', '-T', '-A'], ['A', 'B', 'U', 'T']],
    skins: [[['a', 'b', 'B', 'A'], skinM], [['b', 'c', 'C', 'B'], skinM], [['B', 'C', 'V', 'U'], skinM], [['T', 'U', 'N', 'M'], skinM], [['U', 'V', 'O', 'N'], skinM], [['-c', 'c', 'C', '-C'], skinM], [['-C', 'C', 'V', '-V'], skinM], [['-V', 'V', 'O'], skinM]]
  });
  // a plate of shell with a turned edge, bellied like a carapace; `w` by `h`, thick `d`
  const plate2 = (w, h, d, mm) => {
    const r = [[1, -1.2], [1, 0], [0.97, 0.55], [0.86, 0.85], [0.6, 1.02], [0.3, 1.1], [0.001, 1.12]].map(([f, z]) => rounded([[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w * 0.42, h / 2, 0], [-w * 0.42, h / 2, 0]], Math.min(w, h) * 0.3, 3).map(([x, y]) => [x * f, y * f, z * d]));
    loft(k, r, mm, { face: true });
  };
  k.both(e => {
    const p = (...l) => l.map(q => m(e, q));
    // the horns: they grow out of the sill, lean in over the glass and end in the air, as they do outside
    limb(k, p([0.6, -0.34, -1.06], at.a, [0.62, 0.0, -1.015], at.A, [0.6, 0.3, -0.855], [0.42, 0.465, -0.76], [0.2, 0.53, -0.735], [0, 0.555, -0.715]), [0.09, 0.062, 0.042, 0.046, 0.034, 0.036, 0.04, 0.05], s.frame, { flat: 1.3, to, seg: 12 });
    limb(k, p([0.44, -0.3, -1.0], [0.443, -0.1, -1.0], [0.468, 0.05, -0.99], [0.52, 0.17, -0.93], [0.632, 0.285, -0.875]), [0.024, 0.023, 0.021, 0.016, 0.012], rim, { flat: 1.2, to, seg: 10 });
    limb(k, p(at.b, at.B, [0.71, 0.38, -0.31], at.U, [0.26, 0.655, -0.22], at.N), [0.03, 0.05, 0.04, 0.046, 0.05, 0.055], s.frame, { flat: 1.1, to, seg: 12 });
    limb(k, p([0.46, -0.16, -1.1], at.a, [0.68, -0.135, -0.72], at.b, [0.8, -0.11, 0.1], at.c), [0.03, 0.045, 0.036, 0.05, 0.044, 0.044], s.frame, { flat: 0.9, to, seg: 12 });
    limb(k, p(at.A, at.B, at.C, [0.785, 0.14, 0.62]), [0.03, 0.04, 0.034, 0.03], s.frame, { flat: 0.9, to, seg: 12 });
    limb(k, p(at.T, [0.475, 0.535, -0.5], at.U), [0.034, 0.028, 0.04], s.frame, { flat: 0.9, to, seg: 12 });
    // ---- plates on plates: along the flank under the glass, and behind the shoulder; between them the heat shows
    const flank = (z, y, w, h, i, x) => k.at(e * x, y, z, 0, -e * (HALF - (z < -0.4 ? 0.42 : 0.0)), 0, () => {
      k.at(0, 0, 0, i ? -0.1 : 0.1, 0, 0, () => plate2(w, h, 0.045, i ? s.shell : s.frame));
    });
    flank(-0.62, 0.0, 0.3, 0.2, 0, 0.755);
    for (let i = 0; i < 4; i++) {
      const z = -0.24 + i * 0.2;
      flank(z, 0.012, 0.215, 0.21, i % 2, 0.85 - i * 0.012);
      flank(z + 0.02, 0.27, 0.215, 0.23, (i + 1) % 2, 0.79 - i * 0.012);
      flank(z, -0.23, 0.215, 0.2, i % 2, 0.84 - i * 0.012);
    }
    strip(k, (e > 0 ? l => l : l => l.reverse())(p([0.808, -0.122, -0.33], [0.785, -0.118, 0.1], [0.762, -0.112, 0.46])), 0.011, hot, { level: 1.4 });
    strip(k, (e > 0 ? l => l : l => l.reverse())(p([0.806, 0.14, -0.3], [0.79, 0.14, 0.1], [0.772, 0.14, 0.46])), 0.009, hot, { level: 1.1 });
    // ---- the vessels: plasma for the guns, in ribbed jars whose glow says how hot they are
    for (const z of [-0.05, 0.16]) k.at(e * 0.6, -0.235, z, () => {
      k.lathe([[0.075, -0.12], [0.085, -0.1], [0.07, -0.06], [0.076, 0.03], [0.085, 0.06], [0.06, 0.085], [0.03, 0.1], [0, 0.104]], s.frame, { seg: 26, sharp: 0.25 });
      for (let i = 0; i < 3; i++) k.at(0, [-0.054, 0.024, 0.046][i], 0, () => k.torus(0.0765, 0.006, rim, { seg: 26, tube: 8 }));
      for (let i = 0; i < 8; i++) k.at(Math.cos(i * 0.785) * 0.073, -0.015, Math.sin(i * 0.785) * 0.073, 0, HALF - i * 0.785, 0, () => k.lamp(0.012, 0.055, 0.004, hot, 'heatNow', { level: 1.6 }));
      k.at(0, 0.1, 0, -HALF, 0, 0, () => k.lamp(0.022, 0.022, 0.004, hot, 'heat', { round: true, level: 1.2, body: rim }));
      limb(k, [[e * 0.045, 0.07, 0], [e * 0.095, 0.1, 0.0], [e * 0.16, 0.1, 0.02]], [0.016, 0.014, 0.02], rim, { seg: 9 });
    });
  });
  // the crest overhead: a spine of three plates, a grille of slots between them
  for (let i = 0; i < 3; i++) k.at(0, [0.585, 0.655, 0.645][i], [-0.5, -0.12, 0.24][i], HALF - [0.24, 0.0, -0.09][i], 0, 0, () => plate2(0.42 - i * 0.05, 0.3, 0.05, i % 2 ? s.shell : s.frame));
  for (const [y, z] of [[0.625, -0.32], [0.655, 0.06]]) for (let i = -3; i <= 3; i++) k.at(i * 0.045, y, z, HALF, 0, 0, () => k.lamp(0.03, 0.008, 0.004, hot, 'panel', { level: 1.0, body: s.dark }));
  onePilot(k, s, {
    sill,
    lip: { line: [[0, -0.083], [0.07, -0.0775], [0.16, -0.0735], [0.24, -0.077], [0.3, -0.096]], wide: 0.22, socket: 0.735, thick: 0.055, tall: 0.02, m: s.shell, roll: s.frame, r: 0.009 },
    // like the mouth of the craft: a jaw under, two tusks up beside the screens
    plate: { line: [[-0.16, -0.27], [-0.05, -0.256], [0.05, -0.256], [0.16, -0.27], [0.27, -0.248], [0.34, -0.2], [0.352, -0.13], [0.33, -0.075], [0.29, -0.0945], [0.255, -0.0865], [-0.255, -0.0865], [-0.29, -0.0945], [-0.33, -0.075], [-0.352, -0.13], [-0.34, -0.2], [-0.27, -0.248]], m: s.shell, deep: 0.06 },
    warn: null,
    face: { rowY: -0.278, rowW: 0.42, row: [[3, 'studs', [['A', 'good', 'power'], ['B', 'cool', 'alt'], ['C', 'on', 'panel']]], [2, 'readout', '', 'on', 5], [3, 'studs', [['D', 'good', 'comms'], ['E', 'on', 'panel'], ['F', 'bad', 'fire']]]] },
    bezel: { bolts: false, m: s.dark },
    left: null,
    right: null,
    look: { x: -0.305, m: s.frame, trim: rim, arm: [[-0.305, -0.08, -0.53], [-0.31, -0.115, -0.55]], armR: 0.012 },
    floor: { lean: 0.0, inner: 0.3, top: s.shell, lip: bare(0x9a6a9c, 0.46) },
    rib: null,
    fly: { make: () => {
      limb(k, [[0, -0.07, 0], [0, -0.02, 0.006], [0, 0.03, 0.0], [0, 0.07, -0.02]], [0.017, 0.024, 0.022, 0.03], s.leather, { seg: 14, flat: 1.2, close: 'roll' });
      limb(k, [[0, -0.065, -0.012], [0, -0.04, -0.05], [0, 0.03, -0.055], [0, 0.085, -0.03]], [0.01, 0.013, 0.013, 0.012], rim, { seg: 9, flat: 0.6, close: 'roll' });
      k.at(0, 0.088, 0.0, -0.8, 0, 0, () => k.lamp(0.016, 0.016, 0.004, s.lit.bad, 'panel', { round: true, level: 0.8, body: rim }));
    } },
    sit: null,
    pull: false,
    back: { m: skinM }
  });
  caution(k, plain, [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']], { split: 0.045, step: 0.054, y: -0.083, z: -0.4825, w: 0.05, m: s.dark });
  // shields of shell at the jaw's ends, with what is to be read let into each
  k.both(e => {
    k.at(e * 0.392, -0.172, -0.462, -0.12, -e * 0.66, 0, () => {
      k.at(0, 0, -0.03, () => plate2(0.2, 0.225, 0.026, s.frame));
      k.at(0, 0, 0.001, () => board(k, s, 0.13, 0.15, e < 0 ? [
        [3.4, [[1, 'bars', [['shield', 'cool', 'S'], ['hullLeft', 'good', 'H'], ['thrust', 'on', 'D'], ['heatNow', 'bad', 'G']]]]],
        [2, [[1, 'signs', [['A', 'cool', 'shield'], ['B', 'bad', 'shieldLow'], ['C', 'cool', 'ion']], 3]]]
      ] : [
        [3, [[1, 'arms', '', { cols: 3 }]]],
        [1.8, [[1, 'readout', '', 'on', 14]]],
        [1.8, [[1, 'signs', [['A', 'bad', 'hull'], ['B', 'bad', 'fire'], ['C', 'good', 'power']], 3]]]
      ], { screws: false, dots: 27, rim }));
    });
    // on the consoles: studs of crystal in sockets, and on the left the slide that opens the drives
    k.at(e * 0.45, -0.318, -0.32, 0, -e * 0.2, 0, () => {
      k.at(0, 0, 0, -HALF, 0, 0, () => board(k, s, 0.2, 0.24, e < 0 ? [[1, [[1.2, 'lever', '', 'throttle', ['', ''], () => {
        limb(k, [[-0.04, 0.006, 0], [0, 0.014, 0], [0.04, 0.006, 0]], [0.012, 0.018, 0.012], rim, { seg: 11, close: 'roll' });
        k.at(0, 0.03, 0, -HALF, 0, 0, () => k.lamp(0.012, 0.012, 0.004, hot, 'boost', { round: true, level: 1.5 }));
      }, { long: 0.075, wide: 0.05 }], [1, 'readout', '', 'on', 6]]]] : [[1, [[1, 'guards', '', ['X', 'Y']]]], [1, [[1, 'studs', [['', 'good', 'comms'], ['', 'on', 'panel'], ['', 'cool', 'droid']]]]]], { screws: false, dots: 18, rim, body: 0.014 }));
    });
  });
  // ---- his seat: a saddle grown out of the floor, with a back like a cupped hand
  limb(k, [[0, -0.84, 0.1], [0, -0.74, 0.12], [0, -0.66, 0.08]], [0.2, 0.11, 0.17], s.frame, { seg: 16 });
  k.at(0, -0.6, 0.1, 0.05, 0, 0, () => k.pad(0.38, 0.12, 0.44, s.leather, 0.7));
  for (const [x, r, t] of [[0, 0.075, 0.34], [0.13, 0.055, 0.26], [-0.13, 0.055, 0.26], [0.23, 0.042, 0.1], [-0.23, 0.042, 0.1]]) limb(k, [[x * 0.5, -0.62, 0.32], [x, -0.42, 0.4], [x * 1.1, -0.12, 0.41], [x * 0.9, t - 0.2, 0.37]], [r * 0.8, r, r, r * 0.6], x ? s.frame : s.leather, { seg: 12, flat: 0.7 });
  // ---- outside: the prow between two great wings of shell that reach ahead of it on either hand
  k.outer(() => {
    const f = [[0.86, -0.2, -0.38], [0.52, -0.21, -1.12]],
      o = [[1.7, -0.9, -0.6], [0.8, -0.95, -3.4]],
      line = l => [...l, ...l.slice().reverse().map(([x, y, z]) => [-x, y, z])];
    skin(k, line(f), line(o), s.hull, [0, -4, 0], { cell: 0.28 });
    skin(k, line(o), line(o.map(([x, , z]) => [x * 0.6, -1.7, z * 0.7])), s.mark, [0, -1.2, 0], { cell: 0.35 });
    k.both(e => {
      skin(k, [m(e, [0.86, -0.2, -0.38]), m(e, [0.84, -0.16, 1.4])], [m(e, [1.7, -0.9, -0.6]), m(e, [1.8, -0.9, 2])], s.hull, [0, -6, 0], { cell: 0.3 });
      limb(k, [[2.6, -0.8, 3], [4.6, -0.5, 1.2], [5.4, -0.55, -1.6], [4.4, -0.8, -4.6], [3.2, -1.0, -6.4]].map(p => m(e, p)), [0.5, 0.8, 0.85, 0.5, 0.08], s.hull, { seg: 14, flat: 0.42, to: [0, 9, 0] });
      limb(k, [[4.0, -0.18, 1.4], [4.75, -0.14, -1.4], [3.95, -0.52, -4.4]].map(p => m(e, p)), [0.05, 0.09, 0.03], rim, { seg: 8, flat: 0.6, to: [0, 9, 0] });
      pod(k, e * 1.35, -1.15, -4, [[0.03, 0], [0.09, 0.03], [0.08, 1.6], [0.2, 2], [0.24, 3.6]], s.gun, 14);
    });
  });
}
