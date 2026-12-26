// The Rebel craft's cabins (sfcockpitcabins.js has the table).

import { along, armRest, board, bottle, breakers, bulkhead, cage, cards, casting, caution, cheek, dashFace, deck, eject, flip, framed, gauge, grip, guarded, HALF, holed, INK, keys, KNOBS, latch, lerp, lever, loom, mask, materials, nose, onePilot, onWall, pane, pedals, pod, quilt, ribs, screens, seat, shelf, sight, skin, skirt, slab, stick, tub, under, wall, tell } from './sfcabinparts.js';
import { bare, paint, plate, soft } from './sfcockpitkit.js';

// ---------------------------------------------------------------- the X-wing

// T-65: a narrow tub let into the root of a long nose, dark grey and hard used. Its canopy is a few flat panes in thick
// frames; the targeting computer swings in on an arm; fields of square keys in white, red and green stand either side; a
// lever closes the S-foils; the astromech's dome looks in from behind.
const X = {
  shell: paint(0x4a4e53, 0.55),
  frame: paint(0x4e5256, 0.52),
  tub: paint(0x3a3e43, 0.6),
  dark: paint(0x1d1f22, 0.62),
  trim: paint(0x7a2a20, 0.5),
  steel: bare(0x9a9c9e, 0.36),
  gun: bare(0x54575b, 0.42),
  plate: bare(0x6c6f72, 0.5),
  floor: plate(0x6a6d70),
  leather: soft(0x3a2c22, 0.5),
  roll: soft(0x1b1b1c, 0.7),
  rubber: soft(0x131314, 0.75),
  web: soft(0xa79c80, 0.85),
  hull: paint(0xa9a8a2, 0.62),
  red: paint(0x74241b, 0.6)
};
const X_KIT = { plate: X.plate, bolt: X.steel, rubber: X.rubber, shaft: X.gun, grip: X.rubber, head: X.dark, trigger: X.trim, tread: X.floor, frame: X.gun, leather: X.leather, web: X.web, dark: X.dark };
const X_BOARD = { ...X, face: '#33373c', ink: '#d8d2c0', keys: { w: '#e8e2cc', r: '#d23a26', g: '#3fae58', a: '#e09a2c', b: '#5fa8d8' }, lit: { on: 0xffa030, bad: 0xff4a30, good: 0x74e08a, cool: 0x49b8ff } };
const PANEL = '#33373c',
  KEYS = { w: '#e8e2cc', r: '#d23a26', g: '#3fae58', a: '#e09a2c', b: '#5fa8d8' };

export function xwing(k) {
  // ---- the canopy: sill, posts and roof rails, each a thick frame with a gasket along the glass
  // The windscreen is one long raked pane, from the foot of the nose to the hoop over the pilot's head, so its two posts
  // open out as they climb. Behind the hoop the roof is solid. A side window runs to a point in front, with one post
  // under the hoop and a short window aft of it.
  const S = [[0.36, -0.14, -1.1], [0.51, -0.075, -0.05], [0.49, -0.03, 0.46]], // sill: front corner, middle, back
    R = [[0.35, 0.37, 0.05], [0.29, 0.335, 0.46]], // the hoop's top corner, and the roof's back one
    sillX = z => S[0][0] + ((S[1][0] - S[0][0]) * (z - S[0][2])) / (S[1][2] - S[0][2]);
  const sd = (p, e) => [p[0] * e, p[1], p[2]];
  const frame = (pts, w = 0.034, h = 0.05, from = 0) => {
    k.beam(pts, w, h, X.frame, { to: [0, 0.05, -0.1], r: 0.006 });
    // (its rubber stops at the shoe the post stands in)
    k.beam([lerp(pts[0], pts[1], from), pts[1]], w * 0.42, 0.006, X.gun, { to: [0, 0.05, -0.1], r: 0.002, off: h / 2 + 0.001 });
  };
  k.both(e => {
    frame([sd(S[0], e), sd(R[0], e)], 0.027, 0.038);
    frame([lerp(sd(S[1], e), sd(R[0], e), 0.05), sd(R[0], e)], 0.03, 0.05, 0.1);
    frame([sd(S[2], e), sd(R[1], e)], 0.05, 0.06);
    frame([sd(R[0], e), sd(R[1], e)], 0.036);
    k.beam(S.map(p => sd(p, e)), 0.05, 0.05, X.frame, { to: [0, 0.3, 0], r: 0.008 });
    // where a post stands on the sill, its foot is bolted through a shoe
    k.at(e * (S[1][0] - 0.012), S[1][1] + 0.018, S[1][2] + 0.004, 0, 0, e * 0.36, () => {
      k.at(0, 0.008, 0, () => k.box(0.056, 0.054, 0.072, X.shell, 0.006));
      for (const q of [-1, 1]) k.at(-e * 0.0285, 0.014, q * 0.02, 0, -e * HALF, 0, () => k.bolt(0.0045, X.steel));
    });
    // and the front post in the block at the corner of the sill
    k.at(e * 0.349, -0.129, -1.058, 0, 0, -e * 0.09, () => k.box(0.066, 0.06, 0.06, X.shell, 0.006));
    // bolts up the posts and along the roof
    const on = (a, b, n, off = 0.031) => {
      const at = [a, b].map(p => {
          const d = [-p[0] * e, 0.05 - p[1], -0.1 - p[2]],
            l = Math.hypot(...d);
          return [p[0] * e + (d[0] / l) * off, p[1] + (d[1] / l) * off, p[2] + (d[2] / l) * off];
        }),
        m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      k.bolts(...at, n, 0.0042, X.steel, [-m[0] * e, 0.05 - m[1], -0.1 - m[2]]);
    };
    on(lerp(S[0], R[0], 0.13), lerp(S[0], R[0], 0.94), 9, 0.0235);
    on(lerp(R[0], R[1], 0.12), lerp(R[0], R[1], 0.88), 4);
    on(lerp(S[1], R[0], 0.2), lerp(S[1], R[0], 0.92), 5, 0.03);
    // a hand rail on the roof frame, to climb out by
    k.at(e * 0.272, 0.335, 0.26, 0, HALF * e, 0, () => k.at(0, 0, 0, 0.9, 0, 0, () => k.grab(0.17, 0.032, 0.0065, X.steel, X.gun)));
    pane(k, sd(S[0], e), sd(S[1], e), sd(R[0], e), sd(R[0], e));
    pane(k, sd(S[1], e), sd(S[2], e), sd(R[1], e), sd(R[0], e));
  });
  frame([sd(S[0], -1), S[0]], 0.036, 0.04);
  frame([sd(R[0], -1), R[0]], 0.034);
  pane(k, sd(S[0], -1), S[0], R[0], sd(R[0], -1));
  // the roof behind the hoop, quilted, with the duct that keeps the pilot's visor clear
  wall(k, [sd(R[0], -1), R[0], R[1], sd(R[1], -1)], X.tub, [0, 0, 0.1]);
  for (const x of [-0.17, 0, 0.17]) k.at(x, 0.345, 0.255, -0.085, 0, 0, () => k.pad(0.155, 0.022, 0.3, X.leather, 0.3));
  k.tube([[0.255, 0.322, 0.43], [0.255, 0.33, 0.2], [0.24, 0.322, 0.09], [0.21, 0.29, 0.03]], 0.0125, X.rubber, { ribs: 110 });
  k.at(0.205, 0.283, 0.018, 0.75, 0, 0, () => k.cyl(0.013, 0.02, 0.024, X.gun, 14));
  // the catch that lets the canopy go, overhead, striped
  k.at(0, 0.333, 0.05, HALF, 0, 0, () => {
    k.panel(0.15, 0.05, p => p.face('#2a2c2f').hazard(0.2, 0.2, 14.6, 0.9).hazard(0.2, 3.9, 14.6, 0.9).text('CANOPY RELEASE', 7.5, 2.5, 0.95, '#e8c24a').corners(0.5, 0.18), X.gun);
    k.at(0, -0.017, 0.002, () => k.grab(0.1, 0.03, 0.006, X.trim, X.gun));
  });
  // a lamp to read by, on the hoop, on its bent neck
  k.at(-0.42, -0.022, 0.45, () => {
    k.tube([[0.2, 0.365, -0.41], [0.2, 0.33, -0.385], [0.19, 0.315, -0.36]], 0.005, X.gun);
    k.at(0.188, 0.31, -0.352, 0.7, 0, 0, () => {
      k.lathe([[0.016, -0.02], [0.016, 0.006], [0.008, 0.018], [0, 0.018]], X.dark, { seg: 14 });
      k.at(0, -0.018, 0, HALF, 0, 0, () => k.lamp(0.024, 0.024, 0.003, 0xffb070, 'panel', { round: true, level: 0.8 }));
    });
  });

  // ---- the dash: a padded brow, three hooded screens, and a face of switches
  const lip = [-0.0715, -0.505];
  k.beam([[-0.5, lip[0] - 0.02, -0.55], [-0.25, lip[0] - 0.008, lip[1] - 0.012], [0.25, lip[0] - 0.008, lip[1] - 0.012], [0.5, lip[0] - 0.02, -0.55]], 0.032, 0.015, X.roll, { to: [0, 2, -0.5], r: 0.005 });
  // (each end of it goes into a block on the wall)
  k.both(e => k.at(e * 0.43, lip[0] - 0.0165, -0.538, 0, e * -0.15, 0, () => k.box(0.03, 0.028, 0.048, X.shell, 0.005)));
  wall(k, [[-0.43, lip[0] - 0.006, -0.53], [0.43, lip[0] - 0.006, -0.53], [0.35, -0.162, -1.1], [-0.35, -0.162, -1.1]], X.roll, [0, 1, 0]);
  // the face behind the screens
  wall(k, [[-0.27, -0.09, -0.565], [0.27, -0.09, -0.565], [0.27, -0.32, -0.545], [-0.27, -0.32, -0.545]], X.dark);
  screens(k, X, [[-0.163, -0.1625, -0.538, 0.13, 0], [0, -0.1625, -0.547, 0, 1], [0.163, -0.1625, -0.538, -0.13, 2]]);
  caution(k, X);
  // under them, the row the pilot's fingers find without looking
  k.at(0, under(-0.2505, -0.525, -0.42, 0.046), -0.525, -0.42, 0, 0, () => {
    k.panel(0.5, 0.046, p => {
      p.face(PANEL).worn(12, 2, 3).worn(38, 2, 3).corners(0.5, 0.2);
      const names = ['PWR', 'NAV', 'IFF', 'COMM', 'ENG 1', 'ENG 2', 'ENG 3', 'ENG 4', 'LASER', 'S-FOIL', 'TORP', 'SHLD'];
      names.forEach((n, i) => p.text(n, 3.2 + i * 3.95, 0.75, 0.5, INK));
      for (const i of [3, 7]) p.line([[3.2 + i * 3.95 + 1.97, 0.5], [3.2 + i * 3.95 + 1.97, 4.1]], 0.06, { color: INK, high: 0, rough: 0.6 });
    }, X.gun);
    for (let i = 0; i < 12; i++) k.at((3.2 + i * 3.95 - 25) / 100, 0.005, 0.004, () => (i === 9 || i === 10 ? guarded(k, i === 10) : k.toggle(X.steel, i !== 1)));
  });
  wall(k, [[-0.26, -0.297, -0.52], [0.26, -0.297, -0.52], [0.26, -0.335, -0.56], [-0.26, -0.335, -0.56]], X.tub);

  // ---- a cheek each side of the screens, turned to the pilot
  // left: shields and power. Right: a lamp for each torpedo aboard, the ion lasers, and what may be fired together.
  cheek(k, X_BOARD, -0.335, -0.178, -0.475, 0.15, 0.162, [
    [4, [[3, 'signs', [['SHIELD', 'cool', 'shield'], ['POWER', 'good', 'power'], ['LOW', 'bad', 'shieldLow'], ['ION', 'cool', 'ion']]], [2, 'bars', [['shield', 'cool', 'SHD'], ['thrust', 'on', 'THR']]]]],
    [4, [[3, 'keys', 'DEFLECTOR', ['wrw.wg', 'w.wwrg', 'rw.wwg']], [2, 'knob', 'FORE - AFT']]]
  ], { body: 0.03 });
  cheek(k, X_BOARD, 0.335, -0.178, -0.475, 0.15, 0.162, [
    [4, [[1, 'arms', 'PROTON TORPEDOES', { cols: 3 }]]],
    [1.6, [[1, 'signs', [['GUNS OUT', 'bad', 'gunsLocked']]]]],
    [4, [[1, 'knob', 'LASERS'], [2, 'keys', 'FIRE LINK', ['wwrwwg', 'rww.gw', 'w.wrww']]]]
  ], { body: 0.03 });
  // the gap between cheek and sill: the frame's knee, and the cable that feeds each panel
  k.both(e => {
    wall(k, [[e * 0.26, -0.1, -0.58], [e * 0.425, -0.09, -0.66], [e * 0.485, -0.37, -0.62], [e * 0.255, -0.37, -0.58]], X.tub);
    k.tube([[e * 0.385, -0.24, -0.47], [e * 0.42, -0.27, -0.46], [e * 0.445, -0.25, -0.5], [e * 0.432, -0.17, -0.55]], 0.007, X.rubber, { ribs: 90 });
    k.tube([[e * 0.375, -0.25, -0.47], [e * 0.41, -0.285, -0.44], [e * 0.452, -0.275, -0.47], [e * 0.44, -0.18, -0.51]], 0.0045, X.trim);
    k.at(e * 0.436, -0.165, -0.552, () => k.box(0.03, 0.03, 0.03, X.gun, 0.004));
  });

  // ---- the targeting computer, on an arm from the left sill
  k.at(-0.286, -0.022, -0.5, -0.06, 0.48, 0, () => {
    k.scopeScreen(0.097);
    const h = 0.054;
    k.at(0, 0, -0.034, () => k.box(0.112, 0.112, 0.06, X.shell, 0.007, { no: '+z' }));
    for (const e of [-1, 1]) {
      k.at(e * 0.0525, 0, 0.004, () => k.box(0.009, 0.114, 0.024, X.shell, 0.0025));
      k.at(0, e * 0.0525, 0.004, () => k.box(0.098, 0.009, 0.024, X.shell, 0.0025));
      // the grips it is pulled in by
      k.at(e * 0.0575, 0, -0.012, 0, (e * HALF), HALF, () => k.grab(0.07, 0.014, 0.0045, X.steel, X.gun));
    }
    k.at(0, h + 0.006, 0.012, () => k.box(0.118, 0.006, 0.05, X.dark, 0.002));
    k.at(0.035, -0.0525, 0.0165, () => k.lamp(0.008, 0.0035, 0.002, 0xff5a30, 'target', { level: 2 }));
    k.both(e => k.both(q => k.at(e * 0.0525, q * 0.0525, 0.0165, () => k.bolt(0.0028, X.steel))));
    k.at(0, 0, -0.075, HALF, 0, 0, () => k.cyl(0.02, 0.016, 0.03, X.gun, 14));
  });
  const elbow = [-0.4, -0.068, -0.555];
  k.tube([[-0.262, -0.031, -0.576], elbow], 0.0085, X.steel, { straight: true });
  k.at(...elbow, () => k.ball(0.0165, X.gun, { seg: 16 }));
  k.tube([elbow, [-0.442, -0.083, -0.5]], 0.0105, X.gun, { straight: true });
  k.at(-0.444, -0.086, -0.485, () => {
    k.box(0.036, 0.034, 0.06, X.gun, 0.005);
    k.at(0, 0.02, 0, () => k.cyl(0.012, 0.012, 0.014, X.steel, 6));
  });
  k.tube([[-0.25, -0.04, -0.575], [-0.32, -0.085, -0.56], [-0.4, -0.092, -0.55], [-0.44, -0.106, -0.5]], 0.0042, X.rubber);

  // ---- the tub: walls, consoles, floor, and the well for the feet
  k.both(e => {
    // the wall under the sill, padded where an elbow rests
    wall(k, [[e * 0.425, -0.09, -0.66], [e * 0.518, -0.07, -0.04], [e * 0.51, -0.32, -0.04], [e * 0.485, -0.33, -0.62]], X.tub);
    wall(k, [[e * 0.518, -0.07, -0.04], [e * 0.505, -0.03, 0.5], [e * 0.49, -0.32, 0.5], [e * 0.51, -0.32, -0.04]], X.tub);
    k.at(e * 0.505, -0.185, 0.13, 0, 0, e * 0.03, () => {
      k.box(0.014, 0.1, 0.42, X.gun, 0.004);
      k.at(-e * 0.018, 0.004, 0, () => k.pad(0.03, 0.072, 0.39, X.leather, 0.3));
      for (const z of [-0.2, 0.2]) k.both(q => k.at(-e * 0.0075, q * 0.043, z, 0, -e * HALF, 0, () => k.bolt(0.004, X.steel)));
    });
    // the hull's ribs, and the loom that runs behind them to the guns
    for (const z of [-0.45, -0.17]) k.beam([[e * (sillX(z) + 0.002), -0.115, z], [e * 0.488, -0.315, z]], 0.03, 0.018, X.frame, { to: [0, -0.2, z], r: 0.004 });
    k.tube([[e * 0.445, -0.235, -0.6], [e * 0.462, -0.24, -0.45], [e * 0.488, -0.245, -0.17], [e * 0.495, -0.25, -0.06], [e * 0.5, -0.335, 0.03]], 0.008, X.rubber, { ribs: 90 });
    k.tube([[e * 0.445, -0.257, -0.6], [e * 0.462, -0.262, -0.45], [e * 0.488, -0.267, -0.17], [e * 0.495, -0.272, -0.06], [e * 0.5, -0.335, 0.015]], 0.0055, X.trim);
    for (const z of [-0.45, -0.31, -0.17]) k.at(e * (0.462 + (z + 0.45) * 0.093 - 0.006), -0.248, z, 0, 0, e * 0.05, () => k.box(0.012, 0.05, 0.02, X.gun, 0.003));
    // the way in to the fuses, low on the console's side
    k.at(e * 0.247, -0.55, -0.12, 0, -e * HALF, 0, () =>
      k.panel(0.4, 0.26, p => {
        p.face('#3a3f45').worn(20, 13, 8, 12).corners(0.9, 0.35);
        p.text(e < 0 ? 'FUSES 1-24' : 'DROID RELAY', 10, 23, 1.2).vent(23, 4, 13, 18, 11).seam([[20.5, 1], [20.5, 25]]);
        p.hazard(2, 2, 16, 1.1);
        for (const y of [8, 13, 18]) p.round(4, y, 0.8, { color: '#8d9094', high: 0.2, rough: 0.35, metal: 1 }).line([[3.5, y], [4.5, y]], 0.18, { color: '#1a1b1c', high: -0.3 });
      }, X.gun, { dots: 12 })
    );
    k.bolts([e * (sillX(-0.52) + 0.004), -0.135, -0.52], [e * (sillX(-0.17) + 0.007), -0.12, -0.17], 5, 0.005, X.steel, [-e, 0, 0.1]);
    // console: its top, its edge, its side
    wall(k, [[e * 0.265, -0.33, -0.56], [e * 0.265, -0.31, 0.42], [e * 0.56, -0.3, 0.42], [e * 0.54, -0.32, -0.6]], X.shell, [0, 0.4, 0]);
    k.beam([[e * 0.262, -0.332, -0.56], [e * 0.262, -0.312, 0.42]], 0.022, 0.022, X.frame, { to: [0, 0, 0], r: 0.006 });
    wall(k, [[e * 0.262, -0.33, -0.56], [e * 0.262, -0.32, 0.42], [e * 0.24, -0.83, 0.42], [e * 0.24, -0.83, -0.56]], X.tub, [0, -0.5, 0]);
    for (const z of [-0.42, -0.1]) k.beam([[e * 0.262, -0.34, z], [e * 0.24, -0.82, z]], 0.034, 0.014, X.tub, { to: [0, -0.5, z], r: 0.004 });
    // pipes along its foot: coolant and air, clamped
    k.tube([[e * 0.222, -0.77, 0.42], [e * 0.222, -0.77, -0.6], [e * 0.2, -0.76, -1.0]], 0.013, X.plate);
    k.tube([[e * 0.228, -0.73, 0.42], [e * 0.228, -0.73, -0.55], [e * 0.21, -0.7, -1.0]], 0.0085, X.trim);
    for (const z of [0.1, -0.25, -0.55]) k.at(e * 0.228, -0.752, z, () => k.box(0.04, 0.075, 0.018, X.gun, 0.003));
    // the foot well
    wall(k, [[e * 0.266, -0.32, -0.55], [e * 0.2, -0.36, -1.12], [e * 0.2, -0.83, -1.12], [e * 0.244, -0.835, -0.55]], X.dark, [0, -0.6, -0.7]);
  });
  wall(k, [[-0.25, -0.33, -0.56], [0.25, -0.33, -0.56], [0.2, -0.36, -1.12], [-0.2, -0.36, -1.12]], X.dark, [0, -0.6, -0.7]);
  wall(k, [[-0.2, -0.36, -1.12], [0.2, -0.36, -1.12], [0.2, -0.82, -1.12], [-0.2, -0.82, -1.12]], X.dark, [0, -0.6, -0.7]);
  wall(k, [[-0.28, -0.825, 0.49], [0.28, -0.825, 0.49], [0.25, -0.82, -1.13], [-0.25, -0.82, -1.13]], X.floor, [0, 0, 0]);
  for (const z of [-0.35, -0.75]) k.bolts([-0.19, -0.826, z], [0.19, -0.826, z], 4, 0.006, X.steel, [0, 1, 0]);
  pedals(k, 0.105, -0.7, -0.93, X_KIT);

  // ---- stick, throttle, S-foils
  stick(k, [0, -0.825, -0.34], 0.43, X_KIT, () => grip(k, X_KIT));
  // left console: throttles for the four engines, trim, breakers, the comms set
  k.at(-0.375, -0.318, -0.31, -HALF - 0.02, 0, 0, () =>
    k.panel(0.19, 0.4, p => {
      p.face(PANEL).worn(9, 18, 6, 26).corners(0.6, 0.24);
      p.text('THROTTLE', 4.1, 21.6, 0.7).text('FULL', 7.6, 34.6, 0.5, INK, { align: 'left' }).text('IDLE', 7.6, 23.6, 0.5, INK, { align: 'left' });
      for (let i = 0; i <= 5; i++) p.line([[6.6, 23.6 + i * 2.2], [7.2, 23.6 + i * 2.2]], 0.08, { color: INK, high: 0, rough: 0.6 });
      p.seam([[10.4, 20.6], [10.4, 39]]).seam([[0.8, 20.4], [18.2, 20.4]]).seam([[0.8, 9.6], [18.2, 9.6]]);
      p.text('ENGINE', 14.4, 38.2, 0.55);
      for (let i = 0; i < 4; i++) p.dial(12.6 + (i % 2) * 3.6, 35 - Math.floor(i / 2) * 4.3, 1.35, { at: 0.55 + i * 0.04, label: '' + (i + 1) });
      keys(p, 11.2, 21.6, 1.3, 0.35, ['wwrg', 'w.wg', 'aw.w'], KEYS);
      p.text('COMMS', 3.6, 19.2, 0.6);
      p.vent(1.2, 11, 5.6, 7, 9);
      p.text('CHANNEL', 10.2, 19.2, 0.5).text('VOL', 15.2, 19.2, 0.5);
      p.round(10.2, 15.6, 2.3, { color: '#26282b', high: 0, rough: 0.6 });
      for (let i = 0; i < 9; i++) p.text('' + (i + 1), 10.2 + Math.cos(2.5 - i * 0.55) * 1.95, 15.6 + Math.sin(2.5 - i * 0.55) * 1.95, 0.4);
      cards(p, 9.2, 11, 7.4, 'FLIGHT PLAN');
      p.text('CIRCUIT BREAKERS', 9.5, 8.9, 0.5);
      breakers(p, 2.2, 7.1, 9, 1.85, ['L1', 'L2', 'E1', 'E2', 'SHD', 'NAV', 'COM', 'DRD', 'AIR'], undefined, 0.52);
      breakers(p, 2.2, 4.4, 9, 1.85, ['L3', 'L4', 'E3', 'E4', 'TGT', 'IFF', 'LTS', 'S-F', 'EJC'], undefined, 0.52);
      p.text('PULL TO CUT', 9.5, 1.9, 0.5);
    }, X.gun, { dots: 27 })
  );
  k.at(-0.368, -0.3145, -0.266, -HALF, 0, 0, () => k.at(0, 0, 0.004, () => k.knob(0.013, 0.014, X.dark, X.web)));
  k.at(-0.318, -0.3145, -0.266, -HALF, 0, 0, () => k.at(0, 0, 0.004, () => k.knob(0.009, 0.013, X.dark, X.web)));
  lever(k, [-0.43, -0.312, -0.4], 'throttle', X_KIT, {
    long: 0.095,
    wide: 0.055,
    deep: 0.15,
    swing: 0.5,
    back: 0.025,
    knob: () => {
      // (short, and a little outboard: ahead of it stands the shield board, and the hand goes past that)
      k.at(-0.008, 0.006, 0, 0, 0, HALF, () => k.cyl(0.0165, 0.0165, 0.046, X.rubber, 16, 0.004));
      k.both(e => k.at(e * 0.0255 - 0.008, 0.006, 0, 0, 0, HALF, () => k.cyl(0.0185, 0.0185, 0.006, X.gun, 16)));
      k.at(0.004, 0.021, 0.006, -0.9, 0, 0, () => k.lamp(0.011, 0.009, 0.004, 0xb3201a, 'boost', { level: 2 }));
    }
  });
  // right console: S-foils, the astromech's link, air and life support, the torpedo safeties
  k.at(0.375, -0.318, -0.31, -HALF - 0.02, 0, 0, () =>
    k.panel(0.19, 0.4, p => {
      p.face(PANEL).worn(9, 24, 6, 26).corners(0.6, 0.24);
      p.text('S-FOILS', 13.4, 21.5, 0.7);
      p.seam([[8.2, 20.6], [8.2, 39]]).seam([[0.8, 20.4], [18.2, 20.4]]).seam([[0.8, 9.6], [18.2, 9.6]]);
      p.text('ASTROMECH', 4.4, 38.2, 0.55);
      p.rect(0.9, 30.6, 6.8, 6.4, { color: '#0a0b0c', high: -0.7, rough: 0.35, r: 0.2 });
      tell(p, p.s.lines.ASTROMECH, 1.3, 31.9, 6, 4.8, 0.42, '#7fd0ff');
      keys(p, 1.2, 21.6, 1.25, 0.35, ['bwwb', 'w.wr', 'wgww', 'bw.w'], KEYS);
      p.text('LIFE SUPPORT', 5.4, 19.2, 0.55);
      p.dial(3.4, 14.8, 2.1, { at: 0.72, red: 2, label: 'AIR' }).dial(8.6, 14.8, 2.1, { at: 0.45, label: 'TEMP' });
      p.text('MASK', 14.8, 19.2, 0.55);
      p.round(14.8, 14.8, 2.2, { color: '#66686b', high: 0.4, rough: 0.35, metal: 0.8 }).round(14.8, 14.8, 1.5, { color: '#0a0a0b', high: -1.4, rough: 0.8 });
      p.text('TORPEDO SAFETIES', 9.5, 8.9, 0.5);
      p.hazard(1.2, 0.9, 16.6, 0.8);
      ['TUBE A', 'TUBE B', 'JETTISON'].forEach((t, i) => p.text(t, 3.6 + i * 5.7, 2.5, 0.5));
    }, X.gun, { dots: 27 })
  );
  for (let i = 0; i < 3; i++) k.at(0.28 + (3.6 + i * 5.7) / 100, -0.3135, -0.31 + 0.2 - 0.054, -HALF - 0.02, 0, 0, () => guarded(k, i === 2));
  k.at(0.28 + 0.044, -0.313, -0.31 + 0.2 - 0.295, -HALF, 0, 0, () => k.at(0, 0, 0.003, () => k.lamp(0.052, 0.007, 0.004, 0x8fd8ff, 'droid', { level: 1.2, body: X.dark })));
  lever(k, [0.423, -0.312, -0.41], 'foils', X_KIT, {
    long: 0.1,
    wide: 0.045,
    deep: 0.14,
    swing: 0.5,
    back: 0.03,
    knob: () => {
      k.at(0, 0.008, 0, () => k.box(0.05, 0.03, 0.02, X.trim, 0.005));
      k.at(0, 0.008, 0.0105, () => k.sign('S-F', 0.03, 0.014, 0xd8d2c0, 'panel', { size: 0.8, level: 0.3 }));
    }
  });
  k.at(0.384, -0.311, -0.45, -HALF, 0, 0, () => k.sign('OPEN', 0.023, 0.012, 0x66e07c, 'open', { size: 0.62 }));
  k.at(0.384, -0.311, -0.375, -HALF, 0, 0, () => k.sign('SHUT', 0.023, 0.012, 0xffb040, 'shut', { size: 0.62 }));
  // the mask's hose, plugged in to the console, hung ready on the wall
  k.tube([[0.428, -0.305, -0.258], [0.43, -0.25, -0.25], [0.455, -0.2, -0.16], [0.462, -0.18, 0.0], [0.45, -0.22, 0.16], [0.4, -0.26, 0.27]], 0.0135, X.rubber, { ribs: 115 });
  k.at(0.428, -0.303, -0.258, () => k.cyl(0.021, 0.018, 0.018, X.steel, 14));
  // aft consoles: a map case and a case of tools, strapped down
  k.at(-0.385, -0.27, 0.16, 0, 0, 0, () => {
    k.box(0.17, 0.075, 0.26, X.tub, 0.008);
    k.at(0, 0.0385, 0, -HALF, 0, 0, () => k.panel(0.15, 0.24, p => p.face('#3f4337').corners(0.5, 0.2).seam([[1, 12], [14, 12]]).text('CHARTS', 7.5, 18, 1.1, '#c9c3a6').text('SURVIVAL KIT', 7.5, 6.6, 1.05, '#c9c3a6').hazard(1.2, 1, 12.6, 0.7), X.gun, { dots: 16 }));
    k.both(e => k.at(e * 0.05, 0.02, -0.133, () => k.box(0.02, 0.034, 0.008, X.steel, 0.002)));
  });
  k.at(0.4, -0.285, 0.2, 0, 0, 0, () => {
    k.box(0.15, 0.045, 0.2, X.tub, 0.006);
    k.at(0, 0.024, 0, -HALF, 0, 0, () => k.panel(0.13, 0.18, p => p.face(PANEL).vent(1.5, 2, 10, 11, 10).text('CABIN AIR', 6.5, 15.4, 0.9).corners(0.5, 0.2), X.gun, { dots: 16 }));
  });
  // tallies the pilot has painted under the left sill
  k.at(-(sillX(-0.31) + 0.0055), -0.17, -0.31, 0, HALF - 0.145, 0, () => {
    const R = k.sheet.region(17, 4, p => {
      p.face('#3b3f44', { rough: 0.6 });
      for (let i = 0; i < 7; i++) {
        const x = 1.5 + i * 2.2;
        for (const e of [-1, 1]) p.poly([[x + e * 0.72, 3], [x + e * 0.6, 2], [x + e * 0.72, 1], [x + e * 0.84, 2]], { color: '#d8d2c2', high: 0, rough: 0.6, alpha: 0.85 });
        p.round(x, 2, 0.34, { color: '#d8d2c2', high: 0, rough: 0.6, alpha: 0.85 }).line([[x - 0.7, 2], [x + 0.7, 2]], 0.12, { color: '#d8d2c2', high: 0, rough: 0.6, alpha: 0.85 });
      }
    });
    k.box(0.176, 0.046, 0.004, X.tub, 0.0015);
    k.card(R, 0.17, 0.04, { z: 0.0028 });
  });

  // ---- behind: the seat, its rails, the bulkhead and the astromech's window
  seat(k, X_KIT, { y: -0.63, back: 0.38, wide: 0.44 });
  // the handles that fire the seat
  k.both(e => k.at(e * 0.115, -0.585, -0.125, 0, 0, 0, () => k.tube([[-0.028, 0, 0], [-0.03, 0.045, -0.012], [0, 0.062, -0.018], [0.03, 0.045, -0.012], [0.028, 0, 0]], 0.0065, HAZ)));
  wall(k, [[-0.56, -0.01, 0.485], [0.56, -0.01, 0.485], [0.56, -0.83, 0.485], [-0.56, -0.83, 0.485]], X.tub);
  wall(k, [[-0.5, -0.04, 0.5], [-0.34, 0.13, 0.5], [0.34, 0.13, 0.5], [0.5, -0.04, 0.5]], X.tub);
  k.beam([[-0.49, -0.03, 0.485], [-0.33, 0.115, 0.485], [0.33, 0.115, 0.485], [0.49, -0.03, 0.485]], 0.03, 0.03, X.frame, { to: [0, 0, 0], r: 0.006 });
  frame([sd(R[1], -1), R[1]], 0.05, 0.06);
  pane(k, [-0.34, 0.11, 0.49], [0.34, 0.11, 0.49], [0.29, 0.335, 0.47], [-0.29, 0.335, 0.47]);
  wall(k, [[-0.33, 0.115, 0.49], [-0.28, 0.345, 0.47], [-0.49, -0.03, 0.47], [-0.49, -0.03, 0.47]], X.tub);
  wall(k, [[0.33, 0.115, 0.49], [0.28, 0.345, 0.47], [0.49, -0.03, 0.47], [0.49, -0.03, 0.47]], X.tub);
  k.both(e => k.beam([[e * 0.335, 0.11, 0.488], [e * 0.285, 0.33, 0.468]], 0.03, 0.02, X.frame, { to: [0, 0.2, 0], r: 0.004 }));
  // on the bulkhead: a fire bottle and the pilot's air
  k.at(-0.37, -0.17, 0.44, () => {
    k.cyl(0.036, 0.036, 0.19, paint(0x55170f, 0.45), 18, 0.012);
    k.at(0, 0.108, 0, () => k.cyl(0.012, 0.014, 0.03, X.steel, 12));
    for (const y of [-0.05, 0.05]) k.at(0, y, 0, () => k.torus(0.0375, 0.0035, X.gun, { seg: 20, tube: 6 }));
  });
  k.at(0.37, -0.17, 0.44, () => {
    k.cyl(0.04, 0.04, 0.22, X.plate, 18, 0.014);
    for (const y of [-0.06, 0.06]) k.at(0, y, 0, () => k.torus(0.0415, 0.0035, X.gun, { seg: 20, tube: 6 }));
  });
  k.tube([[0.37, -0.05, 0.44], [0.36, -0.02, 0.42], [0.29, -0.06, 0.42], [0.25, -0.2, 0.42]], 0.007, X.rubber);

  // ---- outside: the nose, the S-foils with their engines and guns, and the droid
  k.outer(() => {
    // the nose: a long wedge, six sided, falling away to the sensor's cap six metres on; a stripe runs down it
    const ring = (z, w, t, b, k = 0.55) => [[-w * k, t, z], [w * k, t, z], [w, t - (t - b) * 0.45, z], [w * 0.7, b, z], [-w * 0.7, b, z], [-w, t - (t - b) * 0.45, z]];
    const rings = [ring(-1.12, 0.52, -0.165, -1.15, 0.72), ring(-3.4, 0.43, -0.345, -1.15, 0.6), ring(-3.46, 0.42, -0.353, -1.13, 0.6), ring(-5.3, 0.33, -0.505, -1.1), ring(-5.38, 0.34, -0.5, -1.12), ring(-6.9, 0.17, -0.74, -0.95), ring(-7.05, 0.1, -0.78, -0.9)];
    for (let i = 0; i < rings.length - 1; i++)
      for (let j = 0; j < 6; j++) {
        const q = (j + 1) % 6,
          mid = (rings[i][0][2] + rings[i + 1][0][2]) / 2;
        const pts = [rings[i][j], rings[i][q], rings[i + 1][q], rings[i + 1][j]];
        const c = pts.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]);
        wall(k, pts, i === 1 || i === 3 ? X.gun : i > 4 ? X.shell : X.hull, [c[0] * 9, (c[1] + 0.7) * 9 - 0.7, mid], { cell: 0.2 });
      }
    const top = (z0, y0, w0, z1, y1, w1) => wall(k, [[-w0, y0, z0], [w0, y0, z0], [w1, y1, z1], [-w1, y1, z1]], X.red, [0, 9, z1], { cell: 0.2 });
    top(-1.15, -0.1645, 0.09, -3.36, -0.339, 0.075);
    top(-3.5, -0.353, 0.073, -5.26, -0.4985, 0.055);
    k.both(e => k.at(e * 0.2, -0.29, -2.75, -0.079, 0, 0, () => k.box(0.07, 0.012, 0.34, X.shell, 0.004)));
    // the flanks the canopy sits in, falling outwards to the hull's widest line
    const over = [[0.4, -0.155, -1.12], [0.55, -0.095, -0.05], [0.54, -0.055, 0.5], [0.52, -0.05, 4.2]],
      wide = [[0.52, -0.608, -1.12], [0.82, -0.7, -0.05], [0.88, -0.72, 0.9], [0.86, -0.72, 4.2]];
    k.both(e => {
      for (let i = 0; i < 3; i++) wall(k, [over[i], over[i + 1], wide[i + 1], wide[i]].map(p => sd(p, e)), X.hull, [e * 9, 3, 0], { cell: 0.25 });
    });
    wall(k, [[-0.54, -0.055, 0.5], [0.54, -0.055, 0.5], [0.52, -0.05, 4.2], [-0.52, -0.05, 4.2]], X.hull, [0, 9, 1], { cell: 0.25 });
    for (const z of [1.5, 2.3, 3.1]) k.both(e => k.at(e * 0.27, -0.04, z, () => k.box(0.2, 0.05, 0.6, X.shell, 0.012)));
    // the droid in its socket
    k.at(0, 0.0, 0.86, () => {
      k.cyl(0.25, 0.25, 0.14, X.plate, 28);
      k.at(0, 0.07, 0, () => {
        k.lathe([[0.222, 0], [0.222, 0.05], [0.215, 0.08], [0.197, 0.13], [0.165, 0.18], [0.115, 0.22], [0.055, 0.242], [0, 0.248]], bare(0xc9ccd0, 0.3), { seg: 32, sharp: -1 });
        k.torus(0.223, 0.006, DROID, { seg: 32, tube: 6 });
        k.at(0, 0.045, 0, () => k.torus(0.223, 0.004, DROID, { seg: 32, tube: 6 }));
        // its eye, a panel each side, and the small lamps by them
        k.at(0, 0.125, -0.196, 0, Math.PI, 0, () => {
          k.box(0.1, 0.085, 0.05, DROID, 0.008);
          k.at(0, 0.004, 0.025, HALF, 0, 0, () => k.cyl(0.03, 0.026, 0.02, bare(0x26282b, 0.2), 18));
        });
        for (const a of [-0.75, 0.75, 1.6, -1.6]) k.at(Math.sin(a) * 0.206, 0.1, -Math.cos(a) * 0.206, 0.28, Math.PI - a, 0, () => k.box(0.07, 0.055, 0.012, DROID, 0.004));
        k.at(0.075, 0.16, -0.17, -0.6, Math.PI - 0.4, 0, () => k.cyl(0.012, 0.012, 0.02, bare(0x7a2018, 0.3), 12));
      });
    });
  });
  // Each pair of wings turns as one about the middle of the hull, as the S-foils open and shut: up on one side, down on
  // the other. They are made level, shut, and CockpitView turns them. All of it stands where it does on the craft: an
  // engine at the root of each, its intake just behind the pilot, and a gun along the tip, five metres out.
  for (const [name, pair] of [['foilA', 1], ['foilB', -1]])
    k.outer(() =>
      k.mover(name, [0, -0.8, 0], () =>
        k.both(e => {
          const up = pair * e;
          k.at(0, -0.8 + up * 0.09, 0, () => {
            // (a slab: its plan drawn flat, then laid down)
            const plan = [[e * 0.7, 4.1], [e * 5.1, 3.75], [e * 5.1, 1.75], [e * 0.7, 1.75]];
            const s = e > 0 ? plan.slice() : plan.slice().reverse();
            k.at(0, 0.07, 0, -HALF, 0, 0, () => k.prism(s.map(p => [p[0], -p[1]]), 0.14, X.hull, 0.02, { back: true }));
            k.at(e * 3, up * 0.0725, 2.75, () => k.box(0.32, 0.012, 1.7, X.red, 0.003));
            k.at(e * 3.9, up * 0.0725, 2.75, () => k.box(0.12, 0.01, 1.6, X.shell, 0.003));
            for (const x of [2.1, 4.5]) k.at(e * x, up * 0.0725, 2.6, () => k.box(0.5, 0.02, 0.5, X.shell, 0.005));
            // engine: the intake's lip and its dark throat, then the narrower can behind
            k.at(e * 1.3, up * 0.42, 1.08, HALF, 0, 0, () => {
              k.lathe([[0.31, 2.9], [0.33, 1.65], [0.42, 1.6], [0.47, 1.5], [0.48, 0.12], [0.46, 0.02], [0.41, 0], [0.38, 0.05], [0.37, 0.3], [0.12, 0.34], [0.09, 0.2], [0, 0.17]].reverse(), X.hull, { seg: 28 });
              k.at(0, 0.42, 0, () => k.torus(0.482, 0.012, X.shell, { seg: 28, tube: 6 }));
              for (let i = 0; i < 9; i++) k.at(0, 0.27, 0, 0, (i * Math.PI) / 4.5, 0, () => k.at(0.24, 0, 0, () => k.box(0.24, 0.02, 0.035, X.gun, 0.003)));
            });
            // gun, bolted along the tip: breech, barrel, and the dish at its mouth
            k.at(e * 5.15, up * 0.06, 0, -HALF, 0, 0, () => {
              k.lathe([[0, -4], [0.1, -3.98], [0.15, -3.7], [0.15, -1.9], [0.1, -1.75], [0.085, -1.7], [0.062, 0.4], [0.05, 0.46], [0.045, 2.5], [0.1, 2.54], [0.1, 2.58], [0.035, 2.64], [0.03, 4.25], [0, 4.27]], X.shell, { seg: 14 });
              k.at(0, -1.2, 0, () => k.cyl(0.095, 0.095, 0.3, X.red, 14));
              for (const a of [0.785, 2.356, 3.927, 5.498]) k.at(0, 2.6, 0, 0, a, 0, () => k.at(0.1, 0.05, 0, 0, 0, -0.6, () => k.box(0.16, 0.012, 0.03, X.gun, 0.003)));
            });
          });
        })
      , true)
    );
}

// The E-wing: a low wedge of a canopy far back on a long square nose, its screen one narrow pane that runs up to a plate
// ahead of the hoop, a three-cornered window each side of it and a small one behind the post; armour from there on. The
// third gun lies along the roof, so its breech and its feed come down into the cabin over the pilot's head.
export function ewing(k) {
  const s = materials({ shell: 0x4d5854, frame: 0x6b7068, tub: 0x38413f, trim: 0x8d8a7c, hull: 0xa6a7a4, mark: 0x4d565c, floor: 0x555b58, leather: 0x23282a, roll: 0x191c1c, web: 0x8f8a70, face: '#2f3836', ink: '#dfe5d8', gloss: 0.54, keys: { w: '#d6dccf', b: '#6fb3c4' }, lit: { on: 0xffb648, cool: 0x6fdcff, good: 0x8cf0a4 } }),
    brass = bare(0x8e7a4c, 0.4);
  const a = [0.37, -0.15, -1.22],
    t = [0.235, 0.345, -0.06],
    b = [0.485, -0.085, -0.06],
    c = [0.49, -0.045, 0.5],
    u = [0.23, 0.355, 0.5],
    at = { a, b, c, t, u, f: lerp(t, a, 0.22), d: lerp(b, c, 0.47), v: lerp(t, u, 0.32) },
    sill = [a, b, c];
  cage(k, s, at, {
    bars: [
      [['a', 'f', 't'], 0.034, 0.05],
      [['b', 't'], 0.046, 0.056],
      [['d', 'v'], 0.036, 0.046],
      [['c', 'u'], 0.05, 0.05],
      [['t', 'v', 'u'], 0.04, 0.046],
      [['-f', 'f'], 0.036, 0.042],
      [['-t', 't'], 0.044, 0.05],
      [['-a', 'a'], 0.036, 0.036, { bolts: 0 }],
      [['a', 'b', 'd', 'c'], 0.052, 0.05, { gasket: false, bolts: 0.12 }]
    ],
    panes: [['-a', 'a', 'f', '-f'], ['a', 'b', 't'], ['b', 'd', 'v', 't']],
    skins: [[['-f', 'f', 't', '-t'], s.shell], [['-t', 't', 'u', '-u'], s.tub], [['d', 'c', 'u', 'v'], s.tub], [['-c', 'c', 'u', '-u'], s.tub]]
  });
  // ---- overhead. On the plate ahead of the hoop: the three guns, a dial for the charge of each
  k.at(0, 0.2795, -0.1865, HALF - 0.404, 0, 0, () =>
    board(k, s, 0.37, 0.19, [
      [5, [[1, 'dials', 'GUN CHARGE', [['LEFT', 0.66], ['TOP', 0.72], ['RIGHT', 0.64]], { ink: '#eef2e4', lit: 0.5 }]]],
      [4, [[3, 'toggles', [['LEFT', 1], ['TOP', 1], ['RIGHT', 1]]], [2, 'guards', '', ['CANOPY']]]]
    ], { body: 0.016, dots: 20 })
  );
  // the breech of the gun on the roof: a trough let down between the pads, its cover, and the gas it is fed
  k.at(0, 0.333, 0.225, () => {
    k.box(0.15, 0.05, 0.36, s.shell, 0.008);
    k.at(0, -0.0255, 0.02, HALF, 0, 0, () => board(k, s, 0.125, 0.25, [[2, [[1, 'text', 'BREECH', 0.8]]], [5, [[1, 'vent', '']]], [3, [[1, 'text', 'VENT GAS FIRST', 0.55]]], [1.4, [[1, 'hazard']]]], { dots: 18 }));
    k.at(0, -0.031, -0.142, 0, 0, 0, () => k.grab(0.1, 0.022, 0.006, s.steel, s.gun));
  });
  k.both(e => {
    k.at(e * 0.152, 0.33, 0.235, -0.018, 0, 0, () => k.pad(0.115, 0.024, 0.4, s.leather, 0.3));
    k.tube([[e * 0.071, 0.325, 0.33], [e * 0.1, 0.302, 0.36], [e * 0.108, 0.296, 0.42], [e * 0.108, 0.296, 0.5]], 0.0085, brass);
    k.at(e * 0.074, 0.325, 0.328, 0, 0, HALF, () => k.cyl(0.013, 0.013, 0.014, s.steel, 6));
  });
  // the armour behind the small window, padded where a head may strike it
  k.both(e => quilt(k, s, flip(e, [at.d, c, u, at.v].map(p => lerp(p, [0.36, 0.14, 0.355], 0.2))), 2, 2, { d: 0.02 }));
  onePilot(k, s, {
    sill,
    // a hard hood in three steps, one over each screen
    lip: { line: [[0, -0.0755], [0.074, -0.0755], [0.084, -0.0805], [0.225, -0.0805], [0.242, -0.09]], roll: s.shell, m: s.roll, thick: 0.05, tall: 0.01, r: 0.003 },
    plate: { line: [[-0.29, -0.208], [-0.264, -0.232], [0.264, -0.232], [0.29, -0.208], [0.29, -0.1], [0.262, -0.086], [-0.262, -0.086], [-0.29, -0.1]], m: s.shell },
    warn: { x: -0.163, y: -0.0835, z: -0.475 },
    cheeks: { x: 0.344, cut: [[-0.083, -0.0905], [0.068, -0.0905], [0.093, -0.066], [0.093, 0.066], [0.068, 0.0985], [-0.058, 0.0985], [-0.083, 0.074]], m: s.shell },
    face: { row: [[3, 'guards', '', ['ARM', 'LINK', 'TUBES']], [4, 'toggles', [['ENG 1', 1], ['ENG 2', 1], ['FEED', 1], ['COOL', 1]]], [4, 'toggles', [['NAV', 1], ['IFF', 1], ['COMM', 1], ['LTS', 0]]]] },
    // left: the shields as two columns and the thrust beside them. Right: what is in the tubes, and how the guns are linked.
    left: [
      [6, [[2, 'bars', [['shield', 'cool', 'SHD'], ['thrust', 'on', 'THR']]], [3, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']], 1]]],
      [3, [[1, 'keys', 'SCREENS', ['wwbwwb', 'w.wwrw']]]]
    ],
    right: [
      [2, [[1, 'signs', [['GUNS OUT', 'bad', 'gunsLocked']]]]],
      [4, [[1, 'arms', 'CONCUSSION MISSILES', { cols: 6 }]]],
      [3.4, [[2, 'knob', 'FIRE LINK'], [3, 'keys', 'GUNS', ['wbw', 'w.w']]]]
    ],
    look: false,
    floor: { lean: 0.015, foot: 0.21 },
    rib: { zs: [-0.5, -0.29, -0.08, 0.13, 0.34], w: 0.026, d: 0.022 },
    onLeft: [
      [-0.42, 0.13, [[1, [[1, 'dials', 'FUEL', [['MAIN', 0.8], ['AUX', 0.55]]]]]]],
      [-0.215, 0.25, [[1, [[2, 'dials', '', [['1', 0.62], ['2', 0.6]]], [3, 'lever', 'THROTTLE', 'throttle', ['FULL', 'IDLE'], KNOBS.block(s), { long: 0.09, wide: 0.06 }]]]]],
      [0.03, 0.21, [[3, [[1, 'keys', 'COMMS', ['wwbw.r', 'w.wwbw']]]], [3, [[2, 'signs', [['WING', 'good', 'comms']], 1], [2, 'toggles', [['SQD', 1], ['FLT', 1]]]]]]],
      [0.26, 0.2, [[1, [[1, 'breakers', 'BREAKERS', ['G1', 'G2', 'G3', 'E1', 'E2', 'SHD', 'NAV', 'COM', 'DRD', 'AIR', 'TGT', 'LTS']]]]], { dots: 20 }]
    ],
    onRight: [
      [-0.42, 0.13, [[1, [[1, 'readout', 'ASTROMECH', 'cool', 9, 'droid']]]]],
      [-0.215, 0.25, [[4, [[1, 'guards', 'LAUNCHERS', ['TUBE A', 'TUBE B', 'JETT']]]], [4, [[1, 'dials', 'GUN COOLANT', [['L', 0.4], ['T', 0.5], ['R', 0.42]]]]]]],
      [0.03, 0.21, [[3, [[1, 'socket', 'MASK'], [1, 'knob', 'AIR']]], [2, [[1, 'toggles', [['O2', 1], ['WARM', 1], ['FAN', 0]]]]]]],
      [0.26, 0.2, [[3, [[1, 'vent', 'CABIN AIR']]], [1.6, [[1, 'text', 'SURVIVAL KIT BELOW', 0.6]]]], { dots: 20 }]
    ],
    shelves: { dots: 24 },
    fly: {
      tall: 0.42,
      // a grip with a guard before the fingers, its trigger inside it, and a hat for the thumb
      make: () => {
        k.at(0, 0, 0, 0.16, 0, 0, () => {
          k.lathe([[0.012, -0.07], [0.021, -0.066], [0.0175, -0.045], [0.0185, -0.01], [0.0165, 0.02], [0.02, 0.038], [0.012, 0.046]], s.rubber, { seg: 18, sharp: 0.1 });
          k.at(0, 0.052, -0.004, () => k.box(0.044, 0.03, 0.05, s.shell, 0.008));
          k.tube([[0, 0.052, -0.026], [0, 0.04, -0.048], [0, -0.01, -0.05], [0, -0.052, -0.036], [0, -0.062, -0.014]], 0.005, s.steel);
          k.at(0, 0.018, -0.027, 0.25, 0, 0, () => k.box(0.01, 0.036, 0.01, s.lit ? s.dark : s.trim, 0.003));
          k.at(0.011, 0.067, 0.006, () => k.knob(0.0075, 0.009, s.rubber));
          k.at(-0.01, 0.0675, 0.004, -HALF, 0, 0, () => k.lamp(0.013, 0.013, 0.005, s.lit.on, 'alt', { round: true, level: 1.2, body: s.gun }));
        });
      }
    },
    skirts: [['GUN GAS', 'FUSES'], ['SURVIVAL KIT', 'DROID RELAY']],
    sit: { wide: 0.43, ribs: 6 }
  });
  // ---- the targeting computer: an eight-sided tube with a deep hood, hung from the windscreen's own post
  const X0 = 0.288,
    Z0 = -0.5,
    Y0 = Math.max(-0.02, (k.lip(X0) + 0.0095) * -(Z0 - 0.012) + 0.058),
    on = lerp(a, t, 0.4);
  k.at(X0, Y0, Z0, -0.06, -0.48, 0, () => {
    k.scopeScreen(0.098, true);
    // (the plate its round tube shines through closes the frame's corners)
    k.at(0, 0, -0.0065, HALF, 0, 0, () => k.at(0, 0, 0, 0, HALF / 4, 0, () => k.cyl(0.0605, 0.0605, 0.006, s.dark, 8)));
    k.at(0, 0, -0.026, HALF, 0, 0, () => k.at(0, 0, 0, 0, HALF / 4, 0, () => k.lathe([[0, -0.05], [0.032, -0.05], [0.036, -0.03], [0.058, -0.012], [0.0625, -0.006], [0.0625, 0.03], [0.0585, 0.034], [0.0535, 0.034], [0.0535, 0.026]], s.shell, { seg: 8, sharp: 1 })));
    // the hood: its three upper sides, drawn out toward the pilot
    for (const q of [-1, 0, 1]) k.at(0, 0, 0, 0, 0, q * (HALF / 2), () => k.at(0, 0.0567, 0.017, () => k.box(0.0455, 0.004, 0.05, s.dark, 0.0012)));
    for (let i = 0; i < 8; i++) k.at(Math.cos((i + 0.5) * (HALF / 2)) * 0.0605, Math.sin((i + 0.5) * (HALF / 2)) * 0.0605, 0.0025, 0, 0, (i + 0.5) * (HALF / 2), () => k.box(0.007, 0.012, 0.009, s.steel, 0.0015));
    k.at(0, 0, -0.086, HALF, 0, 0, () => k.cyl(0.022, 0.03, 0.026, s.gun, 8));
  });
  const back = [X0 + Math.sin(0.48) * 0.085, Y0 - 0.005, Z0 - Math.cos(0.48) * 0.085];
  k.tube([back, on], 0.011, s.steel, { straight: true });
  k.at(...on, 0, 0, 0, () => k.at(0, 0, 0, Math.atan2(1.16, 0.495), 0, 0, () => k.box(0.05, 0.075, 0.066, s.gun, 0.007)));
  k.tube([[back[0] - 0.01, back[1] - 0.012, back[2]], [back[0] + 0.012, back[1] - 0.03, back[2] - 0.05], [on[0] + 0.012, on[1] - 0.012, on[2]]], 0.0045, s.rubber);
  k.both(e => {
    // (they go into the side of the cheek's housing through one block)
    k.at(e * 0.419, -0.1545, -0.432, 0, -e * 0.45, 0, () => k.box(0.032, 0.062, 0.026, s.gun, 0.005));
    loom(k, s, [[e * 0.385, -0.155, -0.7], [e * 0.437, -0.15, -0.3], [e * 0.462, -0.143, 0], [e * 0.468, -0.13, 0.47]], [[0.0075, s.rubber, true], [0.0055, brass], [0.0045, s.rubber]], [0.2, 0.5, 0.8]);
    armRest(k, s, e * 0.47, -0.225, 0.12, 0.3);
    latch(k, s, e * 0.468, -0.08, 0.3);
  });
  mask(k, s, [0.322, -0.305, -0.02], 0.445, 0.28);
  bottle(k, s, -0.41, -0.2, 0.44, paint(0x7c2a1f, 0.45), { r: 0.034, h: 0.16 });

  // ---- outside: the long nose, square and flat on top, the shoulders with the grilles of their intakes, wings that droop
  // and do not move, an engine under each, a gun on each tip and the third along the roof
  k.outer(() => {
    nose(k, [[-7, 0.2, -0.46, -0.92, 0.72], [-6.3, 0.3, -0.392, -1.05, 0.8], [-6.2, 0.31, -0.398, -1.07, 0.8], [-3.7, 0.42, -0.262, -1.15, 0.82], [-3.6, 0.42, -0.27, -1.15, 0.82], [-1.24, 0.5, -0.165, -1.2, 0.78]], s.hull, (i, j) => (i === 1 || i === 3 ? s.gun : i === 0 ? s.mark : j === 1 || j === 5 ? s.trim : null));
    // four small hatches let into it, and a long plate each side of them
    k.both(e => {
      for (const z of [-2.35, -2.75]) k.at(e * 0.1, -0.165 - (-1.24 - z) * 0.0445 + 0.003, z, -0.0445, 0, 0, () => k.box(0.13, 0.014, 0.26, s.shell, 0.004));
      k.at(e * 0.13, -0.262 - 1.2 * 0.0544 + 0.002, -4.9, -0.0544, 0, 0, () => k.box(0.12, 0.012, 1.5, s.trim, 0.004));
    });
    const gun = (x, y, z, long) =>
      k.at(x, y, z, -HALF, 0, 0, () => k.lathe([[0, -2.4], [0.09, -2.36], [0.11, -2.1], [0.11, -0.7], [0.07, -0.6], [0.045, long * 0.5], [0.03, long * 0.52], [0.024, long - 0.12], [0.036, long - 0.1], [0.036, long], [0.02, long], [0.018, long - 0.14], [0, long - 0.14]], s.gun, { seg: 14 }));
    gun(0, 0.56, 0.5, 2.3);
    for (const z of [1.3, 2.4]) k.at(0, 0.45, z, () => k.box(0.14, 0.2, 0.3, s.trim, 0.02));
    wall(k, [[-0.24, 0.375, 0.51], [0.24, 0.375, 0.51], [0.3, 0.36, 5], [-0.3, 0.36, 5]], s.hull, [0, 9, 1], { cell: 0.25 });
    k.both(e => {
      const m = q => q.map(v => [e * v[0], v[1], v[2]]);
      // the flank under the glass, and the shoulder it runs into
      const over = [[0.4, -0.165, -1.24], [0.52, -0.1, -0.06], [0.53, -0.06, 0.52]],
        mid = [[0.51, -0.5, -1.24], [0.62, -0.46, -0.06], [0.64, -0.42, 0.52]];
      skin(k, m(over), m(mid), s.hull, [0, -0.5, 0], { cell: 0.22 });
      wall(k, m([[0.53, -0.06, 0.52], [0.24, 0.375, 0.52], [0.3, 0.36, 5], [0.6, -0.06, 5]]), s.hull, [e * 9, 3, 1], { cell: 0.25 });
      wall(k, m([[0.53, -0.06, 0.52], [0.6, -0.06, 5], [0.66, -0.42, 5], [0.64, -0.42, 0.52]]), s.hull, [e * 9, 0, 1], { cell: 0.25 });
      const near = [[0.55, -0.48, -0.95], [0.63, -0.45, -0.06], [0.65, -0.42, 0.52], [0.66, -0.4, 5]],
        far = [[0.98, -0.6, -0.8], [1.1, -0.56, -0.06], [1.12, -0.54, 0.52], [1.12, -0.52, 5]],
        low = [[0.96, -1.15, -0.8], [1.08, -1.15, -0.06], [1.1, -1.15, 0.52], [1.1, -1.15, 5]];
      skin(k, m(near), m(far), s.hull, [0, -9, 0], { cell: 0.25 });
      skin(k, m(far), m(low), s.hull, [0, -0.9, 0], { cell: 0.25 });
      wall(k, m([near[0], far[0], low[0], [0.5, -1.15, -0.98]]), s.dark, [e * 0.7, -0.8, -9]);
      for (let i = 0; i < 7; i++) k.at(e * 0.745, -0.6 - i * 0.075, -0.875 + 0.01, 0.35, e * -0.34, 0, () => k.box(0.42, 0.012, 0.1, s.gun, 0.003));
      k.at(e * 0.87, -0.505, 0.2, 0, 0, e * -0.22, () => k.box(0.26, 0.016, 0.7, s.trim, 0.005));
      k.at(e * 0.87, -0.49, 1.25, 0, 0, e * -0.22, () => k.box(0.3, 0.016, 0.9, s.shell, 0.005));
      // (the wing droops a third of a metre to the metre)
      k.at(0, -0.36, 0, 0, 0, e * -0.3, () => {
        slab(k, [[e * 1.05, 3.8], [e * 1.05, 0.2], [e * 1.7, 0.9], [e * 3.95, 1.75], [e * 3.95, 2.9], [e * 1.8, 3.8]], 0, 0.16, s.hull);
        slab(k, [[e * 3.1, 1.5], [e * 3.5, 1.65], [e * 3.5, 3.0], [e * 3.1, 3.18]], 0.004, 0.166, s.mark);
        k.at(e * 1.75, 0.085, 2.0, () => k.box(0.6, 0.02, 1.1, s.gun, 0.005));
        k.at(e * 2.6, 0.085, 2.3, () => k.box(0.4, 0.02, 0.7, s.trim, 0.005));
      });
      // engine: the intake's lip, its dark throat, the narrower can behind
      k.at(e * 2.2, -1.42, 0.5, HALF, 0, 0, () => {
        k.lathe([[0.2, 3.3], [0.26, 3.2], [0.27, 1.5], [0.3, 1.45], [0.33, 1.3], [0.34, 0.12], [0.32, 0.02], [0.28, 0], [0.26, 0.05], [0.25, 0.3], [0.08, 0.34], [0, 0.2]].reverse(), s.hull, { seg: 26 });
        k.at(0, 0.45, 0, () => k.torus(0.342, 0.012, s.trim, { seg: 26, tube: 6 }));
      });
      gun(e * 3.9, -1.58, 1.7, 2.1);
    });
  });
}

const HAZ = paint(0xc79a1e, 0.5),
  DROID = paint(0x274a86, 0.45);

// ---------------------------------------------------------------- the Y-wing

// BTL: a bomber its own crews have stripped until only what works is left. Bare ribs and looms where its panels were, tape
// and mended leads, yellow paint worn grey; a yoke on a pedestal, as it is flown with both hands; and overhead the ring the
// ion turret is laid by when its gunner's seat is empty.
export function ywing(k) {
  const s = materials({ shell: 0x3b424c, frame: 0x565b60, tub: 0x2c3138, trim: 0xa67c1e, hull: 0xa8a69a, mark: 0xa67c1e, floor: 0x565a5e, leather: 0x24272d, web: 0x9c9070, face: '#2c3138', gloss: 0.58 }),
    tape = soft(0x8c8d86, 0.5),
    copper = bare(0x9a6a3c, 0.4);
  const at = {
      a: [0.33, -0.15, -1.15],
      b: [0.465, -0.1, -0.1],
      c: [0.475, -0.06, 0.5],
      d: [0.26, 0.355, -0.1],
      e: [0.25, 0.36, 0.5]
    },
    sill = [at.a, at.b, at.c];
  cage(k, s, at, {
    bars: [
      [['a', 'd'], 0.028, 0.04, { bolts: 0.09 }],
      [['b', 'd'], 0.036],
      [['c', 'e'], 0.05, 0.05],
      [['d', 'e'], 0.04],
      [['-a', 'a'], 0.034, 0.036, { bolts: 0 }],
      [['-d', 'd'], 0.044, 0.05],
      [['-e', 'e'], 0.044, 0.044, { bolts: 0 }],
      [['a', 'b', 'c'], 0.05, 0.048, { gasket: false, bolts: 0.14 }]
    ],
    panes: [['-a', 'a', 'd', '-d'], ['a', 'b', 'd'], ['b', 'c', 'e', 'd']],
    skins: [[['-d', 'd', 'e', '-e'], s.tub], [['-c', 'c', 'e', '-e'], s.tub]]
  });
  // ---- overhead: the turret's ring, its hand crank, and the bare roof with its ribs and duct
  for (const z of [0.05, 0.42]) k.beam([[-0.232, 0.345, z], [0.232, 0.345, z]], 0.03, 0.022, s.frame, { to: [0, 0, z], r: 0.004 });
  k.at(0, 0.335, 0.235, () => {
    k.torus(0.142, 0.011, s.gun, { seg: 40 });
    k.at(0, 0.006, 0, () => k.lathe([[0.108, -0.006], [0.128, -0.012], [0.13, 0.004]], s.trim, { seg: 40 }));
    for (let i = 0; i < 24; i++) k.at(Math.cos((i / 24) * Math.PI * 2) * 0.119, -0.0105, Math.sin((i / 24) * Math.PI * 2) * 0.119, 0, (-i / 24) * Math.PI * 2, 0, () => k.box(i % 6 ? 0.007 : 0.014, 0.002, 0.0022, s.web, 0.0004));
    for (let i = 0; i < 3; i++) k.at(Math.cos(i * 2.1 + 0.4) * 0.15, 0.008, Math.sin(i * 2.1 + 0.4) * 0.15, 0, -i * 2.1 - 0.4, 0, () => k.box(0.03, 0.026, 0.03, s.gun, 0.005));
    // the crank
    k.at(0, -0.012, 0, () => k.cyl(0.03, 0.034, 0.03, s.gun, 18));
    k.beam([[0, -0.034, 0], [0.085, -0.036, 0.03]], 0.018, 0.009, s.steel, { to: [0, -9, 0] });
    k.at(0.085, -0.058, 0.03, () => k.cyl(0.012, 0.011, 0.04, s.rubber, 12));
  });
  k.at(0, 0.332, -0.035, HALF + 0.25, 0, 0, () => board(k, s, 0.36, 0.06, [[1, [[2, 'signs', [['ION TURRET', 'cool', 'power']], 1], [3, 'toggles', [['FIXED', 1], ['TRACK', 0], ['STOW', 0]]], [2, 'guards', '', ['EJECT']]]]], { body: 0.02 }));
  loom(k, s, [[0.215, 0.32, 0.49], [0.215, 0.325, 0.2], [0.218, 0.318, 0]], [[0.009, s.rubber, true], [0.005, s.trim], [0.005, copper]], [0.25, 0.75], { down: [-1, 0, 0] });
  // ---- the dash
  // a box folded from bare plate, its corners cut and its rivets showing: the padding went to save the weight
  deck(k, s, sill, { line: [[0, -0.077], [0.24, -0.077], [0.256, -0.0835]], roll: s.gun, thick: 0.05, tall: 0.007, r: 0.0015 });
  k.bolts([-0.235, -0.0725, -0.4925], [0.235, -0.0725, -0.4925], 16, 0.0032, s.steel, [0, 9, -0.49]);
  dashFace(k, s, { row: [[4, 'toggles', [['PWR', 1], ['NAV', 1], ['COMM', 1], ['IFF', 0]]], [3, 'toggles', [['ENG L', 1], ['ENG R', 1], ['VANES', 1]]], [3, 'guards', '', ['ION', 'BOMBS']], [2, 'toggles', [['LTS', 0], ['HTR', 1]]]] });
  screens(k, s, [[-0.163, -0.1625, -0.538, 0.13, 0], [0, -0.1625, -0.547, 0, 1], [0.163, -0.1625, -0.538, -0.13, 2]], { m: s.gun });
  casting(k, s, [[-0.272, -0.231], [0.272, -0.231], [0.272, -0.0815], [-0.272, -0.0815]], { m: s.gun });
  caution(k, s, undefined, { x: 0.163, z: -0.475, y: -0.0815 });
  cheek(k, s, -0.3255, -0.172, -0.475, 0.137, 0.165, [
    [5, [[3, 'signs', [['SHIELD', 'cool', 'shield'], ['POWER', 'good', 'power'], ['LOW', 'bad', 'shieldLow'], ['ION', 'cool', 'ion']]], [2, 'bars', [['shield', 'cool', 'SHD'], ['thrust', 'on', 'THR']]]]],
    [4, [[3, 'dials', 'ENGINE HEAT', [['L', 0.5], ['R', 0.62]]], [2, 'knob', 'FORE - AFT']]]
  ], { cut: [[-0.0758, -0.0905], [0.0849, -0.0905], [0.0849, 0.0905], [0.0457, 0.0905], [0.0365, 0.099], [-0.0365, 0.099], [-0.0457, 0.0905], [-0.0758, 0.0905]], m: s.gun });
  cheek(k, s, 0.3255, -0.172, -0.475, 0.137, 0.165, [
    [4, [[1, 'arms', 'PROTON TORPEDOES', { round: true, cols: 6 }]]],
    [3, [[1, 'signs', [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']]]]],
    [4, [[2, 'keys', 'BOMB SIGHT', ['wwra', 'w.wg', 'ww.w']], [1, 'knob', 'FUZE']]]
  ], { cut: [[-0.0758, -0.0905], [0.0849, -0.0905], [0.0849, 0.0905], [0.0457, 0.0905], [0.0365, 0.099], [-0.0365, 0.099], [-0.0457, 0.0905], [-0.0758, 0.0905]], m: s.gun });
  sight(k, s, { x: 0.29, trim: s.trim, arm: [[0.25, -0.03, -0.575], [0.405, -0.075, -0.54], [0.425, -0.1, -0.44]], armR: 0.011 });
  // a lead someone has taped to the sight's arm, down into the dash
  k.tube([[0.26, -0.045, -0.57], [0.33, -0.075, -0.55], [0.4, -0.09, -0.53], [0.41, -0.15, -0.5], [0.4, -0.23, -0.5]], 0.005, copper);
  for (const p of [[0.325, -0.066, -0.553], [0.375, -0.08, -0.543]]) k.at(...p, 0, 0, -0.27, () => k.at(0, 0, 0, 0, 0, HALF, () => k.cyl(0.0145, 0.0145, 0.024, tape, 12)));
  // ---- the tub: ribs with nothing over them, and what runs behind
  tub(k, s, { sill, lean: 0.015, foot: 0.22 });
  ribs(k, s, { sill, lean: 0.015, zs: [-0.555, -0.3, -0.1, 0.1, 0.3], w: 0.034, d: 0.026 });
  k.both(e => {
    k.beam([[e * (along(sill, -0.578)[0] + 0.004), -0.215, -0.578], [e * 0.462, -0.205, 0.46]], 0.018, 0.03, s.frame, { to: [0, -0.2, 0] });
    loom(k, s, [[e * 0.386, -0.158, -0.72], [e * 0.424, -0.15, -0.3], [e * 0.447, -0.14, 0], [e * 0.455, -0.125, 0.47]], [[0.007, s.rubber, true], [0.0045, copper], [0.0055, s.trim], [0.004, s.rubber]], [0.18, 0.5, 0.82]);
    k.tube([[e * 0.227, -0.76, 0.47], [e * 0.227, -0.76, -0.55], [e * 0.23, -0.74, -1.05]], 0.012, copper);
    k.tube([[e * 0.227, -0.72, 0.47], [e * 0.227, -0.72, -0.55], [e * 0.23, -0.69, -1.05]], 0.008, s.rubber);
    for (const z of [0.2, -0.15, -0.5]) k.at(e * 0.234, -0.74, z, () => k.box(0.03, 0.075, 0.02, s.gun, 0.003));
  });
  // left: the comms set, engines, breakers
  // (the foremost of each side is narrower: the hull draws in there)
  shelf(k, s, -0.341, 0.13, -0.325, [[-0.463, 0.142, [[3, [[2, 'signs', [['WING', 'good', 'comms']], 1], [2, 'keys', '', ['wrwg', 'ww.a']]]], [3, [[1, 'card', 'BOMB RUN']]]]]], { tilt: 0.05 });
  shelf(k, s, -0.36, 0.17, -0.325, [
    [-0.27, 0.24, [[1, [[3, 'lever', 'THROTTLE', 'throttle', ['MAX', 'IDLE'], KNOBS.twin(s), { long: 0.085, wide: 0.06, swing: 0.5, side: 0.44 }], [2, 'dials', '', [['FUEL', 0.7]]]]]]],
    [-0.04, 0.2, [[4, [[2, 'speaker', 'COMMS'], [2, 'knob', 'CHANNEL']]], [2, [[2, 'toggles', [['INT', 1], ['SQD', 1], ['FLT', 0]]]]]]],
    [0.17, 0.2, [[1, [[1, 'breakers', 'BREAKERS - PULL TO CUT', ['L1', 'L2', 'ION', 'VNS', 'GEN', 'SHD', 'NAV', 'COM', 'DRD', 'AIR', 'LTS', 'TGT', 'TB1', 'TB2']]]], [0.6, [[1, 'hazard']]]], { dots: 20 }]
  ], { tilt: 0.05 });
  // right: the droid, the bombs, air
  shelf(k, s, 0.341, 0.13, -0.325, [[-0.463, 0.142, [[1, [[1, 'readout', 'ASTROMECH', 'cool', 5, 'droid']]], [0.8, [[1, 'keys', '', ['bwwbwr', 'w.wrwg']]]]]]], { tilt: 0.05 });
  shelf(k, s, 0.36, 0.17, -0.325, [
    [-0.27, 0.24, [[4, [[1, 'guards', 'BOMB BAY', ['ARM', 'DROP', 'JETT']]]], [4, [[1, 'dials', 'LIFE SUPPORT', [['AIR', 0.7], ['TEMP', 0.45]]]]]]],
    [-0.04, 0.2, [[3, [[1, 'socket', 'MASK'], [1, 'vent', 'CABIN AIR']]], [2, [[1, 'toggles', [['O2', 1], ['WARM', 1], ['FAN', 0]]]]]]],
    [0.17, 0.2, [[2, [[1, 'text', 'TURRET DRIVE', 0.8]]], [5, [[1, 'socket', 'AUX', 2], [1, 'toggles', [['HYD', 1], ['BRK', 0]]]]], [2, [[1, 'hazard']]]], { dots: 20 }]
  ], { tilt: 0.05 });
  mask(k, s, [0.322, -0.305, -0.075], 0.44, 0.2);
  latch(k, s, -0.45, -0.075, 0.08);
  latch(k, s, 0.45, -0.075, 0.08);
  bottle(k, s, -0.4, -0.235, 0.33, paint(0x8a2a1e, 0.45), { r: 0.036, h: 0.17, lie: false });
  k.at(-0.432, -0.235, 0.33, () => k.box(0.07, 0.03, 0.09, s.gun, 0.004));
  armRest(k, s, -0.449, -0.225, 0.08, 0.3);
  armRest(k, s, 0.449, -0.225, 0.33, 0.2);
  // ---- the pedestal and its yoke
  k.at(0, -0.62, -0.62, () => {
    k.box(0.15, 0.42, 0.2, s.shell, 0.01, { taper: 0.18 });
    k.at(0, 0.02, 0.0965, -0.09, 0, 0, () => board(k, s, 0.1, 0.24, [[2, [[1, 'text', 'BTL-S3', 1]]], [3, [[1, 'signs', [['TRIM', 'on', 'panel']], 1]]], [4, [[1, 'toggles', [['L', 1], ['R', 1]]]]], [3, [[1, 'hazard']]]], { dots: 20 }));
  });
  k.mover('stick', [0, -0.43, -0.62], () => {
    k.at(0, -0.405, -0.62, () => k.ball(0.045, s.rubber, { seg: 20 }));
    k.beam([[0, -0.4, -0.62], [0, -0.385, -0.5], [0, -0.35, -0.4]], 0.034, 0.034, s.gun, { to: [0, 0, 0], r: 0.007 });
    k.at(0, -0.345, -0.39, -0.35, 0, 0, () => {
      k.box(0.085, 0.052, 0.036, s.dark, 0.009);
      k.at(0, 0.004, 0.019, () => k.lamp(0.03, 0.01, 0.003, s.lit.on, 'alt', { level: 1.6 }));
      k.both(e => {
        k.tube([[e * 0.035, 0, 0], [e * 0.085, 0.004, 0], [e * 0.108, 0.03, 0.004], [e * 0.112, 0.078, 0.012]], 0.0125, s.gun);
        k.at(e * 0.112, 0.062, 0.01, 0.1, 0, -e * 0.05, () => k.lathe([[0.012, -0.048], [0.0185, -0.044], [0.0165, -0.02], [0.019, 0], [0.0165, 0.02], [0.019, 0.036], [0.01, 0.046]], s.rubber, { seg: 14, sharp: 0.1 }));
        k.at(e * 0.112, 0.108, 0.012, 0.5, 0, 0, () => k.lamp(0.012, 0.012, 0.006, s.lit.bad, 'panel', { round: true, level: 0.7, body: s.dark }));
        k.at(e * 0.112, 0.085, -0.012, 0.3, 0, 0, () => k.box(0.011, 0.03, 0.01, s.trim, 0.003));
      });
    });
  });
  pedals(k, 0.15, -0.7, -0.93, s);
  k.both(e => skirt(k, s, e * 0.253, e < 0 ? ['GENERATOR', 'COOLANT'] : ['BOMB BAY', 'DROID RELAY'], { zf: -0.5 }));
  seat(k, s, { wide: 0.42, ribs: 4 });
  eject(k);
  bulkhead(k, s, { half: 0.5, y: -0.05, z: 0.492 });
  // what the ground crew keep to hand, strapped to the wall behind
  k.at(-0.25, 0.05, 0.47, 0, Math.PI, 0, () => board(k, s, 0.16, 0.2, [[2, [[1, 'text', 'TURRET GUNNER', 0.8]]], [4, [[1, 'speaker', 'INTERCOM']]], [3, [[1, 'studs', [['CALL', 'on', 'comms'], ['FIRE', 'bad', 'fire']]]]]], { body: 0.03, dots: 16 }));
  k.at(0.25, 0.05, 0.47, 0, Math.PI, 0, () => board(k, s, 0.16, 0.2, [[5, [[1, 'vent', 'COOLANT']]], [3, [[1, 'socket', 'DUMP', 2]]]], { body: 0.03, dots: 16 }));

  // ---- outside: the head it sits in, broad and flat, and far behind the two engines on their wing
  k.outer(() => {
    const top = s.hull,
      Y = (x, z) => -0.2 - Math.max(0, Math.abs(x) - 0.5) * 0.28 - Math.max(0, -z - 0.5) * 0.115;
    const edge = z => 0.72 + ((z + 4.1) / 6.6) * 1.35,
      inner = z => (z > -1.15 ? along(sill, z)[0] + 0.03 : 0);
    const Z = [-4.1, -2.7, -1.16, -0.4, 0.6, 2.5];
    k.both(e => {
      for (let i = 0; i < Z.length - 1; i++) {
        const [a, b] = [Z[i], Z[i + 1]],
          p = (x, z) => [e * x, Y(x, z), z];
        const i0 = z => (z <= -1.15 ? 0 : inner(z));
        wall(k, [p(i0(a), a), p(i0(b), b), p(edge(b) * 0.55 + i0(b) * 0.45, b), p(edge(a) * 0.55 + i0(a) * 0.45, a)], top, [0, 9, 0], { cell: 0.2 });
        wall(k, [p(edge(a) * 0.55 + i0(a) * 0.45, a), p(edge(b) * 0.55 + i0(b) * 0.45, b), p(edge(b), b), p(edge(a), a)], i === 2 ? s.mark : top, [0, 9, 0], { cell: 0.2 });
        wall(k, [p(edge(a), a), p(edge(b), b), [e * (edge(b) - 0.25), -1.25, b], [e * (edge(a) - 0.2), -1, a]], s.tub, [e * 9, -0.6, 0], { cell: 0.4 });
      }
      wall(k, [[e * 0.33, -0.17, -1.15], [e * 0.475, -0.12, -0.1], [e * 0.5, -0.24, -0.1], [e * 0.36, -0.3, -1.15]], top, [e * 9, 0.5, 0]);
      wall(k, [[e * 0.475, -0.12, -0.1], [e * 0.49, -0.08, 0.6], [e * 0.51, -0.24, 0.6], [e * 0.5, -0.24, -0.1]], top, [e * 9, 0.5, 0]);
      // seams across it, the yellow that is left, and an access plate
      k.at(e * 0.95, Y(0.95, -0.9) + 0.004, -0.9, 0, 0, -e * 0.27, () => k.box(0.34, 0.012, 0.42, s.hull, 0.004));
      k.bolts([e * 0.8, Y(0.8, -1.08) + 0.012, -1.08], [e * 1.1, Y(1.1, -1.08) + 0.012, -1.08], 4, 0.012, s.steel, [0, 1, 0]);
      pod(k, e * 4.7, -0.75, 4, [[0, -0.7], [0.6, -0.62], [1.05, 0], [1.1, 0.5], [1.1, 6]], s.hull);
      pod(k, e * 4.7, -0.75, 4.9, [[1.115, 0], [1.115, 0.5]], s.mark);
      k.at(e * 2.9, -0.8, 7.6, () => k.box(2.4, 0.3, 2.2, s.hull, 0.05));
    });
    wall(k, [[-0.33, -0.17, -1.155], [0.33, -0.17, -1.155], [0.36, -0.3, -1.16], [-0.36, -0.3, -1.16]], top, [0, 0.5, -9]);
    k.both(e => pod(k, e * 0.3, -0.86, -4.8, [[0.03, 0], [0.05, 0.02], [0.05, 0.9]], s.gun, 14));
  });
}

// ---------------------------------------------------------------- the A-wing

// RZ-1: a racing craft made by hand in a dozen sheds, no two alike. A bubble in thin polished bars, plates drilled to save
// weight, a bucket of a seat in thin red pads, and only what is needed to go fast.
export function awing(k) {
  const s = materials({ shell: 0x878b8d, frame: 0x9b9fa1, tub: 0x4d5256, trim: 0x99281a, hull: 0xb9b6ae, mark: 0x8e2a1c, floor: 0x7d8184, leather: 0x6e1f17, roll: 0x1c1d1f, web: 0x24262a, face: '#25282c', gloss: 0.42, steel: 0xb4b7ba });
  const at = {
      a: [0.3, -0.15, -1.15],
      m: [0.42, -0.13, -0.72],
      b: [0.5, -0.09, -0.08],
      c: [0.47, -0.05, 0.5],
      t: [0.2, 0.4, -0.1],
      v: [0.42, 0.2, -0.09],
      u: [0.18, 0.38, 0.5],
      w: [0.38, 0.18, 0.5]
    },
    sill = [at.a, at.m, at.b, at.c],
    thin = { gasket: false, bolts: 0.11, m: s.steel, r: 0.005 };
  cage(k, s, at, {
    bars: [
      [['a', 't'], 0.02, 0.028, thin],
      [['m', 'v'], 0.018, 0.026, thin],
      [['b', 'v', 't'], 0.026, 0.034, { ...thin, bolts: 0.09 }],
      [['-t', 't'], 0.026, 0.034, thin],
      [['v', 'w'], 0.018, 0.026, thin],
      [['t', 'u'], 0.018, 0.026, thin],
      [['-a', 'a'], 0.024, 0.03, { ...thin, bolts: 0 }],
      [['c', 'w', 'u'], 0.03, 0.03, thin],
      [['a', 'm', 'b', 'c'], 0.042, 0.036, { gasket: false, bolts: 0.1 }]
    ],
    panes: [['-a', 'a', 't', '-t'], ['a', 'm', 'v', 't'], ['m', 'b', 'v'], ['b', 'c', 'w', 'v'], ['v', 'w', 'u', 't'], ['-t', 't', 'u', '-u']],
    skins: [[['-c', 'c', 'w', '-w'], s.tub], [['-w', 'w', 'u', '-u'], s.tub]]
  });
  onePilot(k, s, {
    sill,
    // one shell laid by hand over the screens, an arch from sill to sill, and the side panels in rounded pods of the same
    lip: { line: [[0, -0.0745], [0.1, -0.0755], [0.19, -0.079], [0.235, -0.0787], [0.25, -0.0818]], roll: s.shell, thick: 0.05, tall: 0.011, m: s.roll },
    plate: { line: [[-0.262, -0.231], [0.262, -0.231], [0.27, -0.2], [0.268, -0.13], [0.262, -0.1], [0.252, -0.084], [0.15, -0.0795], [-0.15, -0.0795], [-0.252, -0.084], [-0.262, -0.1], [-0.268, -0.13], [-0.27, -0.2]] },
    warn: { z: -0.475 },
    cheeks: { cut: [[-0.083, -0.065], [-0.06, -0.09], [0.05, -0.09], [0.08, -0.075], [0.094, -0.04], [0.094, 0.04], [0.08, 0.075], [0.05, 0.09], [-0.06, 0.09], [-0.083, 0.065]] },
    face: { row: [[3, 'toggles', [['PWR', 1], ['PUMP', 1], ['IGN', 1]]], [3, 'studs', [['JAM', 'on', 'panel'], ['BOOST', 'bad', 'boost']]], [2, 'guards', '', ['MISSILE']], [3, 'toggles', [['NAV', 1], ['COMM', 1], ['LTS', 0]]]] },
    left: [[5, [[3, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]], [2, 'bars', [['shield', 'cool', 'SHD'], ['speed', 'good', 'SPD']]]]], [5, [[1, 'dials', 'ENGINE PRESSURE', [['L', 0.66], ['R', 0.68]], { ink: '#ffffff' }]]]],
    right: [[3, [[1, 'arms', 'CONCUSSION MISSILES', { cols: 6 }]]], [3, [[1, 'signs', [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']]]]], [4, [[1, 'dials', '', [['GUN °', 0.35]]], [1, 'knob', 'SWIVEL']]]],
    look: { x: -0.286, m: s.dark, trim: s.steel, arm: [[-0.25, -0.03, -0.575], [-0.41, -0.08, -0.55]], armR: 0.007 },
    floor: { lean: 0.02, inner: 0.27 },
    rib: false,
    onLeft: [
      [-0.27, 0.26, [[1, [[3, 'lever', 'THROTTLE', 'throttle', ['MAX', 'IDLE'], KNOBS.bar(s), { long: 0.09, wide: 0.05, side: 0.42 }], [1.6, 'dials', '', [['FUEL', 0.6]]]]]]],
      [-0.03, 0.18, [[3, [[1, 'speaker', 'COMMS'], [1, 'knob', 'CH']]], [2, [[1, 'signs', [['SQUADRON', 'good', 'comms']], 1]]]]]
    ],
    onRight: [
      [-0.27, 0.26, [[0.8, [[1, 'vent', '']]], [3, [[1, 'guards', 'SENSOR JAMMER', ['ON', 'BURST']]]], [3, [[1, 'dials', '', [['AIR', 0.7], ['TEMP', 0.4]]]]], [2, [[1, 'toggles', [['O2', 1], ['HTR', 0], ['FAN', 1]]]]]]],
      [-0.03, 0.18, [[1, [[1, 'breakers', 'BREAKERS', ['G1', 'G2', 'E1', 'E2', 'JAM', 'SHD', 'NAV', 'COM', 'TGT', 'AIR', 'LTS', 'MSL']]]]]]
    ],
    sit: { wide: 0.4, ribs: 7, head: 0 }
  });
  // drilled ribs up the walls, and the rail they are riveted to
  k.both(e => {
    for (const z of [-0.29, -0.08, 0.13, 0.34]) {
      const x = along(sill, z);
      k.at(e * (x[0] + 0.002), (x[1] - 0.05 - 0.325) / 2, z, 0, -e * HALF, 0, () => k.at(0, 0, 0.012, 0.06, 0, HALF, () => holed(k, s, 0.185, 0.034, 5, s.shell, 0.01)));
    }
    k.at(e * 0.2465, -0.57, -0.06, 0, -e * HALF, 0, () => holed(k, s, 0.9, 0.17, 5, s.shell));
    k.tube([[e * 0.238, -0.4675, 0.45], [e * 0.238, -0.4675, -0.55]], 0.012, s.trim);
    k.at(e * 0.2465, -0.41, -0.06, 0, -e * HALF, 0, () => holed(k, s, 0.9, 0.08, 11, s.shell));
    loom(k, s, [[e * 0.4, -0.165, -0.57], [e * 0.44, -0.16, -0.3], [e * 0.468, -0.15, 0], [e * 0.462, -0.13, 0.46]], [[0.0045, s.rubber], [0.0035, s.trim]], [0.2, 0.5, 0.8]);
    armRest(k, s, e * 0.468, -0.215, 0.13, 0.26, { h: 0.045 });
    latch(k, s, e * 0.468, -0.096, 0.14);
    // the bar to climb out by, on the arch
    k.tube([[e * 0.462, -0.01, -0.082], [e * 0.435, 0.0, -0.07], [e * 0.392, 0.135, -0.07], [e * 0.418, 0.155, -0.088]], 0.006, s.trim, { steps: 18 });
    k.both(q => k.at(e * (0.443 - q * 0.02), 0.0725 + q * 0.0825, -0.084, 0, 0, e * 0.27, () => k.box(0.03, 0.022, 0.024, s.gun, 0.004)));
  });
  mask(k, s, [0.415, -0.305, 0.09], 0.445, 0.3);
  // a compass of the plain kind, up on the arch, for when the rest is dark; and the builder's plate
  k.at(0, 0.392, -0.075, 1.15, 0, 0, () => {
    k.at(0, -0.022, 0.006, HALF, 0, 0, () => k.cyl(0.027, 0.027, 0.03, s.dark, 24));
    k.at(0, -0.022, 0.0225, () => k.panel(0.042, 0.042, p => p.dial(2.1, 2.1, 2, { at: 0.2, red: 2, ink: '#ffffff', lit: 0.6 }), s.dark, { dots: 30 }));
  });
  k.at(-0.125, 0.3785, -0.096, 1.32, 0, 0, () => k.panel(0.09, 0.018, p => p.face('#b8b2a0', { rough: 0.35, metal: 0.8 }).text('RZ-1  214', 4.5, 0.9, 0.75, '#26221a'), s.steel, { dots: 30 }));

  // ---- outside: a wedge that falls away on every side, and a gun at each wing tip
  k.outer(() => {
    k.both(e => {
      const c = [[0, -0.17, -1.16], [0.31, -0.17, -1.16], [0.43, -0.15, -0.72], [0.51, -0.11, -0.08], [0.48, -0.08, 0.6]],
        o = [[0, -0.27, -1.3], [0.4, -0.27, -1.2], [0.56, -0.26, -0.72], [0.66, -0.25, -0.08], [0.62, -0.22, 0.9]],
        r = [[0, -1.05, -3.5], [0.82, -1.08, -3.5], [1.45, -0.74, -1.6], [2.1, -0.66, 0.1], [2.1, -0.6, 1]];
      const m = q => q.map(v => [e * v[0], v[1], v[2]]);
      skin(k, m(c), m(o), s.mark, [0, -0.6, 0], { cell: 0.2 });
      skin(k, m(o), m(r), s.hull, [0, -3, 0], { cell: 0.2 });
      skin(k, m(r), m(r.map(([x, , z]) => [x * 0.93, -1.3, z])), s.tub, [0, -0.9, 0], { cell: 0.4 });
      // the red that runs back from the nose, and hatches
      k.at(e * 0.98, -0.5, -0.9, 0.08, 0, -e * 0.32, () => k.box(0.42, 0.012, 0.5, s.mark, 0.003));
      k.at(e * 1.35, -0.47, 0.45, 0, 0, -e * 0.26, () => k.box(0.5, 0.012, 0.36, s.hull, 0.004));
      pod(k, e * 2.24, -0.72, -0.9, [[0, 0.02], [0.03, 0], [0.034, 0.5], [0.06, 0.52], [0.07, 0.6], [0.07, 1.3], [0, 1.32]], s.gun, 14);
      pod(k, e * 2.24, -0.72, -0.92, [[0.036, 0], [0.042, 0.02], [0.042, 0.14], [0.034, 0.16]], s.mark, 14);
      k.at(e * 2.16, -0.72, 0.1, () => k.box(0.14, 0.09, 0.3, s.gun, 0.02));
      // the tails, far behind
      wall(k, [[e * 1.55, -0.2, 2.6], [e * 1.55, -0.2, 4.4], [e * 1.62, 1, 4.3], [e * 1.62, 1, 3]], s.hull, [e * 9, 0.4, 3]);
      wall(k, [[e * 1.53, -0.2, 2.6], [e * 1.53, -0.2, 4.4], [e * 1.6, 1, 4.3], [e * 1.6, 1, 3]], s.hull, [-e * 9, 0.4, 3]);
      pod(k, e * 1.5, -0.65, 1.1, [[0, -0.02], [0.44, 0], [0.47, 0.1], [0.47, 2.6]], s.hull);
    });
  });
}

// ---------------------------------------------------------------- the B-wing

// A pod that stays level while the craft turns about it. All hangs from one great ring round the seat: degree marks run
// round it as the craft rolls. New, cramped, pale, its instruments cold blue; the whole craft lies off to the left.
export function bwing(k) {
  const s = materials({ shell: 0x7b8083, frame: 0x8d9192, tub: 0x54595d, trim: 0xb4571d, hull: 0xb3b0a6, mark: 0xa04a1c, floor: 0x6a6e70, leather: 0x3a3f45, roll: 0x22252a, web: 0xb7ae98, face: '#2a3036', gloss: 0.46, lit: { on: 0xffb13c, cool: 0x4fd8ff } });
  const R = 0.655,
    Y = -0.165,
    ring = (a, z, r = R) => [Math.sin(a) * r, Y + Math.cos(a) * r, z];
  const at = {
      a: [0.33, -0.15, -1.12],
      p: [0.385, -0.144, -0.96],
      m: [0.47, -0.135, -0.72],
      b: ring(1.45, 0.02),
      c: [0.62, -0.06, 0.49],
      t: ring(0.47, 0.04),
      q: ring(0.68, 0.037),
      v: ring(0.98, 0.03),
      T: ring(0, 0.04),
      u: [0.31, 0.4, 0.49],
      w: [0.56, 0.16, 0.49],
      U: [0, 0.47, 0.49]
    },
    sill = [at.a, at.p, at.m, at.b, at.c];
  cage(k, s, at, {
    bars: [
      // (between the panes the pod's own plating runs down to the nose, a broad strip each side)
      [['a', 't'], 0.02, 0.036],
      [['p', 'q'], 0.016, 0.03, { bolts: 0.09 }],
      [['m', 'v'], 0.022, 0.032],
      [['-a', 'a'], 0.03, 0.034, { bolts: 0 }],
      [['a', 'p', 'm', 'b', 'c'], 0.05, 0.04, { gasket: false, bolts: 0.12 }]
    ],
    panes: [['-a', 'a', 't', '-t'], ['p', 'm', 'v', 'q'], ['m', 'b', 'v']],
    skins: [[['a', 'p', 'q', 't'], s.shell], [['T', 't', 'u', 'U'], s.shell], [['t', 'v', 'w', 'u'], s.shell], [['v', 'b', 'c', 'w'], s.shell], [['-t', 'T', 't'], s.shell], [['-c', 'c', 'w', '-w'], s.tub], [['-w', 'w', 'u', '-u'], s.tub], [['-u', 'u', 'U'], s.tub]]
  });
  // (a rib along the seam of the roof and the wall behind the head)
  k.beam([[-0.33, 0.39, 0.484], [0, 0.464, 0.484], [0.33, 0.39, 0.484]], 0.036, 0.02, s.frame, { to: [0, 0, 0.2], r: 0.004 });
  // ---- the great ring: its race, the rollers it runs on, and the marked band that turns with the craft
  const race = Array.from({ length: 48 }, (_, i) => ring((i / 48) * Math.PI * 2, 0.045, R - 0.018));
  k.beam(race, 0.085, 0.05, s.frame, { closed: true, to: [0, Y, 0.045], r: 0.008 });
  for (const z of [0.008, 0.082]) k.beam(race.map(p => [p[0], p[1], z]), 0.008, 0.012, s.gun, { closed: true, to: [0, Y, z], r: 0.002, off: 0.028 });
  for (let i = -4; i <= 4; i++) {
    const a = i * 0.36;
    if (Math.abs(i) === 4) continue;
    k.at(Math.sin(a) * (R - 0.034), Y + Math.cos(a) * (R - 0.05), 0.112, 0, 0, -a, () => {
      k.box(0.05, 0.03, 0.036, s.gun, 0.005);
      k.at(0, -0.018, 0, HALF, 0, 0, () => k.cyl(0.0115, 0.0115, 0.03, s.steel, 14));
      k.both(e => k.at(e * 0.017, -0.0155, 0.012, HALF, 0, 0, () => k.bolt(0.003, s.steel)));
    });
  }
  k.mover('level', [0, Y, 0], () => {
    const r = R - 0.045;
    k.at(0, Y, 0.045, HALF, 0, 0, () => k.lathe([[r - 0.004, 0.026], [r - 0.004, -0.026]], s.dark, { seg: 72 }));
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2,
        big = i % 6 === 0;
      k.at(Math.sin(a) * (r - 0.0045), Y + Math.cos(a) * (r - 0.0045), 0.045, 0, 0, -a, () => k.box(big ? 0.008 : 0.0035, 0.0016, big ? 0.046 : 0.022, i % 18 ? s.web : s.trim, 0.0004));
    }
  });
  // the pointer they are read against
  k.at(0, Y + R - 0.05, 0.002, HALF, 0, 0, () => k.prism([[-0.012, -0.012], [0.012, -0.012], [0, 0.012]], 0.004, s.trim, 0.001, { back: true }));
  // overhead: level drive and pod release
  k.at(0, 0.435, 0.21, HALF - 0.05, 0, 0, () => board(k, s, 0.34, 0.13, [[3, [[2, 'signs', [['LEVEL DRIVE', 'good', 'power']], 1], [2, 'toggles', [['AUTO', 1], ['LOCK', 0]]]]], [4, [[2, 'dials', '', [['DRIVE A', 0.5], ['DRIVE B', 0.52]]], [2, 'guards', 'POD RELEASE', ['1', '2']]]]], { body: 0.03, dots: 18 }));
  for (const x of [-0.163, 0, 0.163]) k.at(x, 0, x ? -0.499 : -0.507, 0, -x * 0.8, 0, () => {
    k.at(0, -0.0725, -0.004, () => k.box(0.163, 0.005, 0.046, s.shell, 0.0015));
    k.both(e => k.at(e * (x ? 0.0815 : 0.079), -0.0855, -0.007, () => k.box(0.0044, 0.024, 0.04, s.shell, 0.0012)));
    k.at(0, -0.0705, 0.0185, () => k.box(0.136, 0.006, 0.006, s.rubber, 0.002));
  });
  onePilot(k, s, {
    sill,
    // each screen its own visor, as each can be pulled and changed by itself; the side panels in plates with cut corners
    lip: { line: [[0, -0.0835], [0.3, -0.0835], [0.42, -0.1]], m: s.roll, roll: s.gun, thick: 0.02, tall: 0.006 },
    bezel: { m: s.frame, t: 0.008 },
    warn: { step: 0.163, y: -0.0805, z: -0.474, h: 0.0115 },
    cheeks: { x: 0.345, cut: [[-0.083, -0.05], [-0.045, -0.092], [0.045, -0.092], [0.092, -0.045], [0.092, 0.045], [0.045, 0.092], [-0.045, 0.092], [-0.083, 0.05]], m: s.hull },
    face: { row: [[4, 'toggles', [['PWR', 1], ['NAV', 1], ['COMM', 1], ['IFF', 1]]], [4, 'studs', [['LASER', 'good', 'panel'], ['ALT', 'cool', 'alt'], ['TORP', 'on', 'arm1']]], [3, 'toggles', [['LEVEL', 1], ['HTR', 0], ['LTS', 0]]]] },
    left: [[5, [[3, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION HIT', 'cool', 'ion']]], [2, 'bars', [['shield', 'cool', 'SHD'], ['thrust', 'on', 'THR']]]]], [4, [[2, 'keys', 'DEFLECTORS', ['bbw', 'w.b', 'bww']], [2, 'knob', 'FORE - AFT']]]],
    right: [[4, [[1, 'arms', 'PROTON TORPEDOES', { cols: 3 }]]], [3, [[1, 'signs', [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']]]]], [3, [[1, 'keys', 'FIRE LINK', ['wwbwrw', 'wb.wwg']]]]],
    look: { x: -0.292, y: -0.018, trim: s.frame, arm: [[-0.25, -0.03, -0.575], [-0.42, -0.1, -0.53]], armR: 0.01 },
    floor: { lean: 0, inner: 0.27 },
    rib: { zs: [-0.5, -0.32, 0.25], m: s.frame },
    onLeft: [
      [-0.463, 0.142, [[1, [[2, 'dials', 'REACTOR', [['', 0.6]]], [2, 'signs', [['WING', 'good', 'comms'], ['CRUISE', 'cool', 'panel']], 1]]]]],
      [-0.27, 0.24, [[1, [[3, 'lever', 'THROTTLE', 'throttle', ['FULL', 'IDLE'], KNOBS.block(s), { long: 0.085, wide: 0.055 }], [2, 'keys', 'ENGINES', ['gw', 'gw', 'gb', 'ga']]]]]],
      [-0.04, 0.2, [[3, [[2, 'speaker', 'COMMS'], [2, 'knob', 'CHANNEL']]], [2, [[1, 'card', 'FLIGHT PLAN', '#4f8fb0']]]]]
    ],
    onRight: [
      [-0.463, 0.142, [[1, [[1, 'readout', 'WEAPONS HEAT', 'on', 8]]], [1, [[1, 'keys', '', ['rwwbwr', 'w.wbwg']]]]]],
      [-0.27, 0.24, [[1, [[3, 'lever', 'S-FOILS', 'foils', ['OPEN', 'SHUT'], KNOBS.tee(s), { long: 0.085, wide: 0.05 }], [2, 'signs', [['OPEN', 'good', 'open'], ['SHUT', 'on', 'shut']], 1]]]]],
      [-0.04, 0.2, [[3, [[2, 'dials', 'LIFE SUPPORT', [['AIR', 0.7], ['TEMP', 0.45]]]]], [2, [[1, 'socket', 'MASK'], [2, 'toggles', [['O2', 1], ['FAN', 1]]]]]]]
    ],
    shelves: { x: 0.37, w: 0.18 },
    sit: { wide: 0.44, ribs: 5 },
    skirts: [['POWER BUS', 'LEVEL DRIVE', 'AIR'], ['FUSES', 'COOLANT', 'SLIP RING']],
    back: { half: 0.66 }
  });
  // panels that follow the round of the pod, either side behind the consoles, and the slip rings' cables that come through
  k.both(e => {
    k.at(e * 0.44, -0.262, 0.25, 0, 0, 0, () => k.box(0.26, 0.144, 0.34, s.shell, 0.02));
    k.at(e * 0.44, -0.187, 0.25, -HALF, 0, 0, () => board(k, s, 0.2, 0.28, e < 0 ? [[3, [[1, 'breakers', 'BREAKERS', ['L1', 'L2', 'ION', 'TRP', 'SHD', 'NAV', 'COM', 'LVL', 'AIR', 'LTS', 'TGT', 'S-F', 'EJC', 'GEN']]]], [2, [[1, 'vent', 'CABIN AIR']]]] : [[2, [[1, 'socket', 'SLIP RING', 3]]], [3, [[1, 'vent', '']]]], { dots: 14 }));
    loom(k, s, [[e * 0.47, -0.2, -0.56], [e * 0.56, -0.2, -0.3], [e * 0.612, -0.19, -0.06], [e * 0.617, -0.191, 0]], [[0.009, s.rubber, true], [0.006, s.trim], [0.006, s.rubber]], [0.18, 0.55]);
    armRest(k, s, e * 0.612, -0.262, -0.08, 0.2, { h: 0.05 });
    // pad for a shoulder against the ring
    k.at(e * 0.585, 0.12, 0.3, 0, 0, -e * 0.45, () => k.pad(0.03, 0.17, 0.26, s.leather, 0.4));
  });
  latch(k, s, 0.6, -0.1, 0.2);

  // ---- outside: the nose cap under the glass; to the left the craft, at the distances of the real one: the fairing with the
  // ion gun, the body with its open front, the tall blade past it with a laser at each end, and the wing
  k.outer(() => {
    nose(k, [[-1.75, 0.12, -0.36, -0.5, 0.5], [-1.45, 0.27, -0.25, -0.7, 0.55], [-1.13, 0.36, -0.18, -0.85, 0.6]], s.hull);
    wall(k, [[-0.06, -0.36, -1.75], [0.06, -0.36, -1.75], [0.08, -0.5, -1.75], [-0.08, -0.5, -1.75]], s.gun, [0, -0.4, -9]);
    // the neck the pod turns on, and the root of the wing behind it
    k.at(-1.05, -0.25, 1.1, 0, 0, HALF, () => k.cyl(0.36, 0.42, 0.9, s.gun, 24));
    slab(k, [[-0.8, 1.5], [-1.7, 0.7], [-1.7, 2.8], [-0.8, 2.6]], -0.2, 0.2, s.hull);
    // the fairing next to the pod: the ion gun's muzzle, its cooling louvres, a hatch
    k.at(-2.05, 0, 0, () => {
      nose(k, [[-1.35, 0.26, 0.04, -0.42, 0.5], [-0.5, 0.56, 0.27, -0.66, 0.5], [1.1, 0.74, 0.4, -0.8, 0.5], [2.9, 0.46, 0.2, -0.58, 0.5]], s.hull);
      pod(k, 0, -0.16, -1.75, [[0, 0.02], [0.05, 0.02], [0.07, 0], [0.09, 0.02], [0.09, 0.5]], s.gun, 16);
      k.at(0.66, 0.06, 0.32, 0, HALF - 0.11, 0, () => {
        k.box(0.62, 0.2, 0.05, s.gun, 0.01);
        for (let i = 0; i < 5; i++) k.at(-0.24 + i * 0.12, 0, 0.028, 0, 0.5, 0, () => k.box(0.09, 0.17, 0.012, s.hull, 0.003));
      });
      k.at(0, 0.375, 0.5, 0.08, 0, 0, () => k.box(0.42, 0.03, 0.6, s.gun, 0.01));
      k.at(0.02, 0.4, 1.5, -0.1, 0, 0, () => k.box(0.72, 0.03, 0.3, s.mark, 0.008));
    });
    // the torpedo tubes over and under it
    for (const y of [0.72, -1.1]) pod(k, -2.92, y, -0.1, [[0, 0.1], [0.2, 0.1], [0.27, 0], [0.33, 0.12], [0.36, 0.5], [0.36, 2.6]], s.hull, 20);
    k.at(-4.35, 0, 0, () => {
      nose(k, [[-1.35, 1.25, -0.2, -1.3, 0.6], [0.5, 1.42, 1.05, -1.5, 0.5], [4, 1.42, 1.05, -1.45, 0.5]], s.hull);
      // its open front: dark, a bar across it, four vanes under the bar
      const at = (x, t, o) => [x, -0.2 + 1.25 * t + 0.83 * o, -1.35 + 1.85 * t - 0.56 * o];
      wall(k, [at(-0.66, 0.05, 0.012), at(0.66, 0.05, 0.012), at(0.6, 0.94, 0.012), at(-0.6, 0.94, 0.012)], s.gun, [0, 9, -6]);
      k.beam([at(-0.68, 0.52, 0.03), at(0.68, 0.52, 0.03)], 0.12, 0.06, s.hull, { r: 0.01 });
      for (const x of [-0.42, -0.14, 0.14, 0.42]) k.beam([at(x, 0.06, 0.03), at(x, 0.5, 0.03)], 0.03, 0.08, s.hull, { r: 0.006 });
      k.at(0, 1.07, 1.5, () => k.box(0.9, 0.05, 1.1, s.hull, 0.015));
      k.at(0, 1.1, 1.5, () => k.box(0.5, 0.05, 0.7, s.gun, 0.015));
      k.at(0, 1.07, 3, () => k.box(0.8, 0.06, 1.2, s.mark, 0.015));
    });
    // the blade, seen edge on
    k.at(-5.98, -0.2, 1.75, () => {
      k.box(0.18, 12.4, 2.4, s.hull, 0.05);
      k.both(q => {
        k.at(0.1, q * 3.9, 0, 0, HALF, 0, () => k.at(0, 0, 0, HALF, 0, 0, () => k.cyl(0.5, 0.5, 0.03, s.mark, 28)));
        k.at(0, q * 6.35, -0.1, () => k.box(0.42, 0.62, 2.1, s.gun, 0.08));
        pod(k, 0, q * 6.35, -3.3, [[0, 0], [0.06, 0.01], [0.06, 2.2]], s.gun, 12);
        pod(k, 0, q * 6.1, -2.7, [[0, 0], [0.045, 0.01], [0.045, 1.6]], s.gun, 12);
      });
    });
    // the wing beyond it
    slab(k, [[-6.1, 0.3], [-14.6, 1.1], [-14.6, 2.5], [-6.1, 3.2]], -0.2, 0.2, s.hull);
    slab(k, [[-10.2, 0.75], [-11.4, 0.85], [-11.4, 2.72], [-10.2, 2.84]], -0.19, 0.21, s.mark);
  });
}

// ---------------------------------------------------------------- the V-wing

// Alpha-3: one of thousands off a line that built for clones. Everything is stamped, numbered and white where it can be; a
// strip of roof runs back over the glass, the way the loader lifts it, and a sealed droid behind answers in lights.
export function vwing(k) {
  const s = materials({ shell: 0x8a8d8f, frame: 0x74777a, tub: 0x45484c, trim: 0x7d1f1a, hull: 0x9d9b95, mark: 0x7a221c, floor: 0x63676a, leather: 0x26282b, web: 0x8a8d90, face: '#2b2f33', gloss: 0.5, lit: { cool: 0x5fe0d0 } });
  const at = {
      a: [0.29, -0.15, -1.1],
      m: [0.42, -0.125, -0.6],
      b: [0.48, -0.09, -0.06],
      c: [0.47, -0.05, 0.5],
      t: [0.21, 0.36, -0.16],
      T: [0.07, 0.41, -0.17],
      u: [0.21, 0.36, 0.5],
      U: [0.07, 0.41, 0.5]
    },
    sill = [at.a, at.m, at.b, at.c];
  cage(k, s, at, {
    bars: [
      [['a', 't'], 0.026, 0.036],
      [['m', 't'], 0.022, 0.03, { bolts: 0.1 }],
      [['b', 't'], 0.032],
      [['c', 'u'], 0.045, 0.045],
      [['t', 'u'], 0.026, 0.034],
      [['T', 'U'], 0.016, 0.02, { bolts: 0 }],
      [['-t', '-T', 'T', 't'], 0.034, 0.04],
      [['-a', 'a'], 0.03, 0.034, { bolts: 0 }],
      [['a', 'm', 'b', 'c'], 0.05, 0.046, { gasket: false, bolts: 0.12 }]
    ],
    panes: [['-a', 'a', 't', 'T', '-T', '-t'], ['a', 'm', 't'], ['m', 'b', 't'], ['b', 'c', 'u', 't'], ['t', 'u', 'U', 'T']],
    skins: [[['-T', 'T', 'U', '-U'], s.trim], [['-c', 'c', 'u', '-u'], s.tub], [['-u', 'u', 'U', '-U'], s.tub]]
  });
  // the strip overhead: its number, the lamps on it, the lifting eye the loader takes it by
  k.at(0, 0.398, 0.12, HALF, 0, 0, () => board(k, s, 0.115, 0.4, [[2, [[1, 'signs', [['EJECT', 'bad', 'panel']], 1]]], [3, [[1, 'toggles', [['VISOR', 1], ['DOME', 0]]]]], [3, [[1, 'text', 'ALPHA-3', 1.1]]], [3, [[1, 'guards', '', ['BLOW']]]], [2, [[1, 'hazard']]]], { dots: 18, body: 0.016 }));
  k.at(0, 0.385, 0.36, () => k.at(0, 0, 0, HALF, 0, 0, () => k.torus(0.022, 0.006, s.steel, { seg: 20 })));
  k.both(e => k.at(e * 0.062, 0.386, 0.12, 0, HALF, 0, () => k.at(0, 0, 0, HALF, 0, 0, () => k.grab(0.3, 0.03, 0.005, s.steel, s.gun))));
  k.at(0, -0.0645, -0.4965, () => k.box(0.46, 0.003, 0.006, s.trim, 0.0005));
  onePilot(k, s, {
    sill,
    // a bar of stamped plate, white where it can be, stepped down at each end, and a red edge that says how far a hand may go
    lip: { line: [[0, -0.0755], [0.235, -0.0755], [0.264, -0.095]], roll: s.hull, thick: 0.03, tall: 0.02, r: 0.002, m: s.roll },
    plate: { line: [[-0.2505, -0.231], [0.2505, -0.231], [0.283, -0.2], [0.283, -0.108], [0.258, -0.0865], [-0.258, -0.0865], [-0.283, -0.108], [-0.283, -0.2]], m: s.hull },
    warn: { y: -0.082, z: -0.487 },
    cheeks: { x: 0.345, cut: [[-0.083, -0.05], [-0.05, -0.0925], [0.083, -0.0925], [0.1, -0.075], [0.1, 0.06], [0.07, 0.0925], [-0.083, 0.0925]], m: s.trim },
    face: { row: [[4, 'toggles', [['1', 1], ['2', 1], ['3', 1], ['4', 0]]], [3, 'signs', [['WINGS OPEN', 'good', 'open']], 1], [2, 'guards', '', ['MASTER']], [4, 'toggles', [['5', 1], ['6', 0], ['7', 1], ['8', 1]]]] },
    left: [[4, [[3, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]], [2, 'bars', [['shield', 'cool', 'SHD'], ['thrust', 'on', 'THR']]]]], [3, [[1, 'keys', 'SYSTEMS 1 - 12', ['wwrwwg', 'wwwwag']]]], [1.4, [[1, 'text', 'UNIT 40117', 0.8]]]],
    right: [[4, [[1, 'arms', 'ORDNANCE', { cols: 3 }]]], [3.4, [[1, 'signs', [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']]]]], [3, [[1, 'readout', 'FLIGHT DROID', 'cool', 4, 'droid']]]],
    look: { x: -0.286, trim: s.trim, m: s.shell, grips: true, arm: [[-0.25, -0.03, -0.575], [-0.4, -0.07, -0.55], [-0.4, -0.13, -0.53]], armR: 0.009 },
    floor: { lean: 0.02 },
    rib: { zs: [-0.48, -0.27, 0.0, 0.32], w: 0.05, d: 0.016 },
    onLeft: [
      [-0.463, 0.142, [[2, [[1, 'dials', 'SWIVEL ENGINES', [['L', 0.5], ['R', 0.5]]]]]]],
      [-0.27, 0.24, [[1, [[3, 'lever', 'THROTTLE', 'throttle', ['4', '0'], KNOBS.block(s), { long: 0.085, wide: 0.055 }], [2, 'keys', 'GEAR', ['wg', 'wg', 'ra']]]]]],
      [-0.04, 0.2, [[3, [[2, 'speaker', 'COMMS'], [2, 'knob', 'CHANNEL']]], [2, [[1, 'signs', [['SQUADRON', 'good', 'comms'], ['WING', 'cool', 'panel']]]]]]],
      [0.17, 0.2, [[1, [[1, 'card', 'ORDERS', '#c4c6c8']]], [1.6, [[1, 'breakers', '', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14']]]]], { dots: 16 }]
    ],
    onRight: [
      [-0.463, 0.142, [[1, [[1, 'keys', 'WEAPONS', ['rrwwgg', 'wwwwag']]]]]],
      [-0.27, 0.24, [[1, [[3, 'lever', 'WING PLATES', 'foils', ['OPEN', 'SHUT'], KNOBS.tee(s), { long: 0.085, wide: 0.05 }], [2, 'signs', [['OPEN', 'good', 'open'], ['SHUT', 'on', 'shut']], 1]]]]],
      [-0.04, 0.2, [[3, [[1, 'dials', 'LIFE SUPPORT', [['AIR', 0.8], ['TEMP', 0.45]]]]], [2, [[1, 'socket', 'SUIT', 2], [1, 'toggles', [['SEAL', 1]]]]]]],
      [0.17, 0.2, [[1, [[1, 'text', 'FIELD KIT', 1.2]]], [1, [[1, 'grab']]], [1, [[1, 'hazard']]]], { dots: 14 }]
    ],
    skirts: [['PANEL 14', 'PANEL 15'], ['PANEL 16', 'PANEL 17']],
    sit: { wide: 0.42, ribs: 3 }
  });
  k.both(e => {
    // plates riveted over the walls, each with its number
    [[-0.36, 0.17, 31], [-0.13, 0.22, 33], [0.16, 0.27, 35]].forEach(([z, l, n]) => {
      onWall(k, s, sill, e, z, 0.105, l, 0.085, [[1, [[2, 'text', String(n + (e > 0 ? 1 : 0)), 1.7], [3, 'vent', '']]]], { dots: 12 });
    });
    k.tube([[e * 0.43, -0.265, -0.56], [e * 0.462, -0.265, -0.25], [e * 0.482, -0.262, 0.05], [e * 0.478, -0.262, 0.46]], 0.012, s.trim);
    k.tube([[e * 0.436, -0.295, -0.56], [e * 0.468, -0.295, -0.25], [e * 0.486, -0.292, 0.05], [e * 0.482, -0.292, 0.46]], 0.009, s.rubber, { ribs: 90 });
    for (const z of [-0.4, -0.1, 0.2]) k.at(e * (along(sill, z)[0] - 0.005), -0.278, z, () => k.box(0.036, 0.07, 0.02, s.gun, 0.003));
    latch(k, s, e * 0.462, -0.085, 0.2);
  });
  mask(k, s, [0.302, -0.305, 0.004], 0.44, 0.28);

  // ---- outside: a long nose to a point, the shoulders, and upright plates behind on both sides
  k.outer(() => {
    k.both(e => {
      wall(k, [[0, -0.24, -5.2], [e * 0.08, -0.17, -1.2], [e * 0.08, -0.17, -1.12], [0, -0.17, -1.12]], s.mark, [0, 9, 0]);
      const top = [[0, -0.24, -5.2], [0.08, -0.17, -1.2], [0.3, -0.18, -1.12], [0.43, -0.15, -0.6], [0.49, -0.115, -0.06], [0.48, -0.08, 0.7]],
        out = [[0, -0.26, -5.2], [0.5, -0.45, -2.4], [0.78, -0.5, -1.12], [0.92, -0.52, -0.6], [1, -0.52, 0], [1, -0.5, 1.6]],
        m = q => q.map(v => [e * v[0], v[1], v[2]]);
      skin(k, m(top), m(out), s.hull, [0, -3, 0], { cell: 0.2 });
      skin(k, m(out), m(out.map(([x, y, z]) => [x * 0.8, -1.05, z])), s.tub, [0, -0.8, 0], { cell: 0.4 });
      k.at(e * 0.7, -0.335, -0.75, 0.02, e * 0.13, -e * 0.62, () => k.box(0.3, 0.012, 0.36, s.mark, 0.003));
      k.at(e * 0.72, -0.32, 0.3, 0, 0, -e * 0.68, () => {
        k.box(0.34, 0.014, 0.4, s.hull, 0.004);
        k.at(0, 0.008, 0, () => k.bolts([-0.14, 0, -0.17], [0.14, 0, -0.17], 4, 0.01, s.steel, [0, 1, 0]));
      });
      // the plates, their hinges and the engine between
      k.at(e * 1.58, 0, 0, 0, 0, e * 0.04, () => {
        k.at(0, 0.85, 1.35, () => k.box(0.07, 2.2, 0.95, s.hull, 0.02, { taper: 0.25, skew: 0.35 }));
        k.at(0, 1.35, 1.02, () => k.box(0.075, 0.5, 0.2, s.mark, 0.01));
        k.at(0, -1.9, 1.35, () => k.box(0.07, 2.2, 0.95, s.hull, 0.02));
      });
      k.at(e * 1.4, -0.55, 0.95, 0, 0, HALF, () => k.cyl(0.42, 0.42, 0.5, s.gun, 26));
      pod(k, e * 1.35, -0.7, -0.1, [[0, 0], [0.035, 0.01], [0.035, 0.7], [0.07, 0.72], [0.07, 1.2]], s.gun, 12);
      pod(k, e * 1.5, -0.7, -0.1, [[0, 0], [0.035, 0.01], [0.035, 0.7], [0.07, 0.72], [0.07, 1.2]], s.gun, 12);
    });
  });
}

// ---------------------------------------------------------------- the Z-95

// Headhunter: older than the pilot, and sold on more than once. Needles and glass where a newer craft has screens, two round
// scopes, olive paint gone to metal wherever a hand has been, one panel off some other craft, and grips wound with new tape.
export function z95(k) {
  const s = materials({ shell: 0x53584a, frame: 0x4b5046, tub: 0x33372f, trim: 0x9a5a20, hull: 0x9f9d94, mark: 0x3e5470, floor: 0x5b5d57, leather: 0x4a3323, roll: 0x241d18, web: 0xa3946c, face: '#2e3029', ink: '#d9d3b4', gloss: 0.6, steel: 0xa39b84, lit: { on: 0xffcf4a, cool: 0x5fdcff, good: 0x74f0a0 } }),
    odd = paint(0x6d3a2c, 0.55),
    tape = soft(0xa9a48f, 0.6);
  const at = {
      a: [0.32, -0.145, -1.12],
      b: [0.46, -0.1, -0.2],
      c: [0.47, -0.06, 0.5],
      t: [0.3, 0.33, -0.14],
      u: [0.3, 0.35, 0.5]
    },
    sill = [at.a, at.b, at.c];
  cage(k, s, at, {
    bars: [
      [['a', 't'], 0.032, 0.044],
      [['b', 't'], 0.04, 0.05],
      [['c', 'u'], 0.055, 0.055],
      [['t', 'u'], 0.044],
      [['-t', 't'], 0.05, 0.055],
      [['-a', 'a'], 0.034, 0.036, { bolts: 0 }],
      [['a', 'b', 'c'], 0.056, 0.05, { gasket: false, bolts: 0.1 }]
    ],
    panes: [['-a', 'a', 't', '-t'], ['a', 'b', 't'], ['b', 'c', 'u', 't']],
    skins: [[['-t', 't', 'u', '-u'], s.shell], [['-c', 'c', 'u', '-u'], s.tub]]
  });
  // the roof is lined with what was to hand: two pads, and a net for charts
  for (const x of [-0.14, 0.14]) k.at(x, 0.327, 0.2, -0.03, 0, 0, () => k.pad(0.24, 0.026, 0.42, s.leather, 0.3));
  k.both(e => k.strap([[e * 0.24, 0.31, 0.01], [e * 0.08, 0.292, 0.1], [-e * 0.1, 0.292, 0.3], [-e * 0.25, 0.31, 0.43]], 0.022, s.web, [0, -1, 0]));
  k.at(0, 0.3, 0.2, HALF, 0, 0, () => k.panel(0.13, 0.17, p => p.face('#c9bf98', { rough: 0.8 }).text('JUMP ROUTES', 6.5, 14.6, 1.1, '#5a5038').text('NEAR SYSTEMS', 6.5, 12.7, 0.9, '#5a5038').line([[2, 2], [5, 7], [9, 6], [11, 10]], 0.18, { color: '#8a3a22', high: 0 }).round(5, 7, 0.5, { color: '#8a3a22', high: 0 }), s.web, { dots: 14 }));
  // (the stitches)
  const brow = [[0, -0.0865], [0.07, -0.085], [0.14, -0.0805], [0.2, -0.079], [0.26, -0.0765], [0.33, -0.077], [0.42, -0.092]];
  for (let i = -14; i <= 14; i++) {
    const x = i * 0.0145,
      j = brow.findIndex(p => p[0] > Math.abs(x)) - 1;
    k.at(x, lerp(brow[j], brow[j + 1], (Math.abs(x) - brow[j][0]) / (brow[j + 1][0] - brow[j][0]))[1] + 0.0086, -0.4945, 0, 0.5, 0, () => k.box(0.006, 0.0012, 0.0014, s.web, 0.0004));
  }
  onePilot(k, s, {
    sill,
    // two humps under one stitched skin, a round sight on each, as such things were made when it was new
    lip: { line: brow, roll: s.leather, thick: 0.05, tall: 0.016, r: 0.007, m: s.roll },
    plate: { line: [[-0.29, -0.231], [0.29, -0.231], [0.29, -0.1], [0.26, -0.084], [-0.26, -0.084], [-0.29, -0.1]], m: s.tub },
    warn: { split: 0.128, y: -0.0835, z: -0.474,  list: [['MISSILE', 'bad', 'warn'], ['LOCK', 'bad', 'lock'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']] },
    cheeks: { x: 0.325, w: 0.136, cut: [[-0.0753, -0.09], [0.0753, -0.09], [0.0816, -0.08], [0.0816, 0.07], [0.068, 0.092], [0.0408, 0.1], [-0.0408, 0.1], [-0.068, 0.092], [-0.0753, 0.07]] },
    face: { row: [[2, 'guards', '', ['BATT']], [3, 'toggles', [['MAG', 1], ['PUMP', 1], ['IGN', 1]]], [4, 'dials', '', [['V', 0.6], ['A', 0.45], ['OIL', 0.7]]], [3, 'toggles', [['NAV', 1], ['COM', 1], ['LTS', 0]]], [2, 'guards', '', ['ARM']]] },
    left: [[4, [[3, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]], [2, 'bars', [['shield', 'cool', 'SHD'], ['thrust', 'on', 'THR']]]]], [6, [[1, 'dials', 'ENGINES', [['1-2', 0.55], ['3-4', 0.62]], { ink: '#f0e8c8', lit: 0.5 }]]]],
    right: [[3, [[1, 'arms', 'ORDNANCE', { round: true, cols: 6 }]]], [3, [[1, 'signs', [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']]]]], [5, [[1, 'dials', '', [['HRS', 0.9], ['FUEL', 0.5]], { ink: '#f0e8c8', lit: 0.5 }]]]],
    look: { x: 0.286, y: -0.018, round: true, m: s.dark, trim: s.shell, arm: [[0.25, -0.05, -0.575], [0.4, -0.08, -0.55]], armR: 0.009 },
    floor: { lean: 0.02 },
    rib: { zs: [-0.48, -0.25, -0.02, 0.21], w: 0.036, d: 0.024 },
    onLeft: [
      [-0.26, 0.26, [[1, [[3, 'lever', 'THROTTLE', 'throttle', ['OPEN', 'SHUT'], KNOBS.ball(s), { long: 0.1, wide: 0.055, swing: 0.5, side: 0.41 }], [2.2, 'dials', '', [['BOOST', 0.4]]]]]]],
      [-0.03, 0.2, [[3, [[2, 'speaker', 'COMMS'], [2, 'knob', 'CHANNEL']]], [2, [[2, 'signs', [['SQUADRON', 'good', 'comms']], 1], [2, 'toggles', [['TALK', 0], ['SCAN', 1]]]]]]],
      [0.19, 0.2, [[1, [[1, 'breakers', 'FUSES', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14']]]], [0.5, [[1, 'hazard']]]], { dots: 16 }]
    ],
    onRight: [
      [-0.26, 0.26, [[1, [[1, 'dials', 'LIFE SUPPORT', [['AIR', 0.7], ['TEMP', 0.45]], { ink: '#f0e8c8', lit: 0.5 }]]], [0.7, [[1, 'guards', '', ['MASTER ARM', 'JETTISON']]]]]],
      [-0.03, 0.2, [[3, [[1, 'socket', 'MASK'], [1, 'vent', 'HEATER']]], [2, [[1, 'toggles', [['O2', 1], ['HTR', 1], ['FAN', 0]]]]]]],
      [0.19, 0.2, [[1, [[1, 'text', 'TRAINER 6', 1.2]]], [2, [[1, 'socket', 'INSTRUCTOR', 2]]]], { dots: 16 }]
    ],
    shelves: { dots: 24 },
    fly: {
      tall: 0.42,
      make: () => {
        k.lathe([[0.012, -0.075], [0.0175, -0.07], [0.019, -0.03], [0.0165, 0.005], [0.018, 0.035], [0.0215, 0.05], [0.02, 0.066], [0.009, 0.072]], s.dark, { seg: 18, sharp: 0.1 });
        for (let i = 0; i < 9; i++) k.at(0, -0.062 + i * 0.0105, 0, 0.12, 0, 0, () => k.cyl(0.0208, 0.0206, 0.0112, tape, 18, 0.0018));
        k.at(0, 0.07, 0.002, -HALF + 0.25, 0, 0, () => k.lamp(0.017, 0.017, 0.007, s.lit.bad, 'panel', { round: true, level: 0.6, body: s.gun }));
        k.at(0, 0.04, -0.028, 0.35, 0, 0, () => k.box(0.012, 0.034, 0.012, s.steel, 0.004));
      }
    },
    skirts: [['PUMPS', 'WIRING'], ['BATTERY', 'TOOLS']],
    sit: { wide: 0.43, ribs: 4 }
  });
  // the second scope: the target, and which way it faces
  k.at(-0.286, -0.018, -0.5, -0.06, 0.48, 0, () => {
    k.scopeScreen(0.098, true, true);
    k.at(0, 0, -0.026, HALF, 0, 0, () => k.lathe([[0, -0.034], [0.03, -0.034], [0.05, -0.012], [0.057, -0.006], [0.057, 0.036], [0.053, 0.04], [0.049, 0.04], [0.049, 0.026]], s.dark, { seg: 36, sharp: 0.8 }));
    for (let i = 0; i < 8; i++) k.at(Math.cos((i + 0.5) * (HALF / 2)) * 0.053, Math.sin((i + 0.5) * (HALF / 2)) * 0.053, 0.0142, () => k.bolt(0.0024, s.steel));
    k.at(0, 0.058, -0.01, () => k.box(0.05, 0.006, 0.044, s.shell, 0.002));
    k.at(0, 0, -0.07, HALF, 0, 0, () => k.cyl(0.02, 0.016, 0.03, s.gun, 14));
  });
  k.tube([[-0.25, -0.05, -0.575], [-0.4, -0.08, -0.55]], 0.009, s.steel, { straight: true });
  k.both(e => {
    k.at(e * 0.41, -0.083, -0.548, () => k.box(0.034, 0.032, 0.05, s.gun, 0.005));
    // a pressure ball in the middle of the brow's ends: slip and climb, for when all else is out
    loom(k, s, [[e * 0.4, -0.16, -0.57], [e * 0.436, -0.155, -0.3], [e * 0.452, -0.15, -0.05], [e * 0.458, -0.135, 0.47]], [[0.0065, s.rubber], [0.0045, s.trim], [0.0045, s.web]], [0.2, 0.52, 0.84]);
    armRest(k, s, e * 0.455, -0.225, 0.1, 0.32);
    latch(k, s, e * 0.45, -0.085, 0.32, { m: s.trim });
  });
  // a panel off another craft, screwed over a hole in the left wall
  onWall(k, { ...s, face: '#5e3226', shell: odd }, sill, -1, -0.36, 0.115, 0.2, 0.1, [[1, [[2, 'toggles', [['A', 1], ['B', 0]]], [2, 'text', 'INCOM', 1]]]], { dots: 16 });
  mask(k, s, [0.322, -0.305, -0.075], 0.44, 0.3);
  // under the hoop, the ball that shows which way is level when all else is out
  k.at(0, 0.292, -0.115, 1.1, 0, 0, () => {
    k.at(0, 0, -0.012, HALF, 0, 0, () => k.cyl(0.034, 0.034, 0.03, s.dark, 52));
    k.at(0, 0, 0.004, HALF, 0, 0, () => k.torus(0.0305, 0.0035, s.steel, { seg: 56, tube: 10 }));
    k.at(0, 0, 0.0085, () => k.box(0.03, 0.0022, 0.002, s.trim, 0.0004));
    k.mover('level', [0, 0, 0], () => {
      const half = q => Array.from({ length: 29 }, (_, i) => [Math.cos((i / 28) * Math.PI) * 0.028 * q, Math.sin((i / 28) * Math.PI) * 0.028 * q]);
      k.at(0, 0, 0.0052, () => k.prism(half(1), 0.002, paint(0x4f8fb5, 0.4), 0.0004));
      k.at(0, 0, 0.0052, () => k.prism(half(-1), 0.002, paint(0x6b4a2c, 0.4), 0.0004));
    });
  });

  // ---- outside: the long nose, wings level behind with a gun on each tip, and the engines' mouths
  k.outer(() => {
    nose(k, [[-6.2, 0.3, -0.62, -1, 0.7], [-3.2, 0.42, -0.36, -1.1, 0.62], [-1.13, 0.46, -0.17, -1.15, 0.62]], s.hull, (i, j) => (j === 1 || j === 5) && i === 0 ? s.mark : null);
    k.both(e => {
      const m = q => q.map(v => [e * v[0], v[1], v[2]]);
      skin(k, m([[0.3, -0.17, -1.13], [0.47, -0.125, -0.2], [0.48, -0.09, 0.7]]), m([[0.54, -0.62, -1.13], [0.84, -0.62, -0.2], [0.93, -0.62, 0.7]]), s.hull, [0, -3, 0], { cell: 0.2 });
      skin(k, m([[0.54, -0.62, -1.13], [0.84, -0.62, -0.2], [0.93, -0.62, 1.4]]), m([[0.54, -1.3, -1.13], [0.82, -1.3, -0.2], [0.9, -1.3, 1.4]]), s.tub, [0, -0.8, 0], { cell: 0.4 });
      // the shoulder that stands up behind the glass, between the engines
      wall(k, m([[0.4, 0.66, 0.76], [0.4, 0.72, 2.6], [0.88, 0.02, 2.6], [0.88, 0.02, 0.76]]), s.hull, [e * 20, 9, 1], { cell: 0.2 });
      wall(k, m([[0.88, 0.02, 0.76], [0.88, 0.02, 2.6], [0.96, -0.62, 2.6], [0.93, -0.62, 0.7]]), s.hull, [e * 20, 0, 1], { cell: 0.2 });
      slab(k, [[e * 0.85, 0.9], [e * 6.2, 1.25], [e * 6.2, 3.3], [e * 0.85, 3.5]], -0.87, 0.18, s.hull);
      slab(k, [[e * 2.1, 0.99], [e * 5.6, 1.2], [e * 5.6, 1.42], [e * 2.1, 1.26]], -0.86, 0.185, s.mark);
      slab(k, [[e * 2.4, 1.7], [e * 4.6, 1.75], [e * 4.6, 2.3], [e * 2.4, 2.35]], -0.855, 0.19, s.gun);
      pod(k, e * 6.35, -0.78, -1.5, [[0, 0], [0.03, 0.01], [0.03, 0.75], [0.07, 0.78], [0.04, 0.84], [0.05, 2.6], [0.14, 2.65], [0.14, 4.9], [0, 4.95]], s.gun, 14);
      for (const y of [-0.2, -1.4]) pod(k, e * 1.42, y, 1.05, [[0.12, 0.5], [0.3, 0.45], [0.33, 0], [0.38, 0.02], [0.4, 0.2], [0.4, 3]], s.hull);
    });
  });
}

// ---------------------------------------------------------------- the YT-1300

// A freighter's flight deck with two seats, at the end of its tube on the right side of the hull. A cone of panes stands
// round one large ring ahead; the pilot sits left of its middle, the co-pilot's seat and yoke are beside, the wall behind is
// all switches, and nothing mended here was mended with the right part.
export function falcon(k) {
  const s = materials({ shell: 0x6f6d68, frame: 0x62615d, tub: 0x44443f, trim: 0x8b4a22, hull: 0xaaa79c, mark: 0x7d2f22, floor: 0x55565a, leather: 0x3b2f28, roll: 0x26221f, web: 0x8d8468, face: '#34342f', gloss: 0.58, lit: { cool: 0x4aa8ff, on: 0xffc04a } }),
    CX = 0.42, // the middle of the deck, and of its windows
    CY = 0.1,
    N = 10,
    mid = z => [CX, CY, z];
  // ---- the windows: the ring ahead, the panes round it back to the second ring, and the roof's behind that
  const rim = (r, z) => Array.from({ length: N }, (_, i) => [CX + Math.sin(((i + 0.5) / N) * Math.PI * 2) * r, CY + Math.cos(((i + 0.5) / N) * Math.PI * 2) * r, z]),
    A = rim(0.86, -1.62),
    B = rim(1.36, 0.05),
    C = rim(1.36, 0.95),
    // the sill: where the glass at the sides stops
    side = e => [[CX + e * 0.7625, -0.2, -1.62], [CX + e * 1.308, -0.06, 0.05]];
  k.pane(...A);
  k.beam(A, 0.05, 0.07, s.frame, { closed: true, to: mid(-1.62), r: 0.012 });
  k.beam(A, 0.02, 0.006, s.rubber, { closed: true, to: mid(-1.62), r: 0.002, off: 0.036 });
  k.beam(B, 0.08, 0.07, s.frame, { closed: true, to: mid(0.05), r: 0.012 });
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N,
      e = i === 2 ? 1 : i === 6 ? -1 : 0, // the panes that end at the sill
      up = i < 2 || i > 6,
      foot = p => [p[0], -0.84, p[2]];
    // (low at the sides the hull runs in under the deck; inside, a wall stands down to the floor, clear of his feet)
    if (i === 3 || i === 5) {
      const l = i === 3 ? [A[3], B[3], C[3]] : [A[6], B[6], C[6]];
      for (const q of [0, 1]) wall(k, [l[q], l[q + 1], foot(l[q + 1]), foot(l[q])], q ? s.shell : s.tub, [CX, -0.4, -0.3]);
      continue;
    }
    if (up) k.pane(A[i], A[j], B[j], B[i]);
    else if (e) {
      const [p, q] = side(e),
        [a, b, c, d] = e > 0 ? [A[i], B[i], A[j], B[j]] : [A[j], B[j], A[i], B[i]];
      k.pane(a, b, q, p);
      wall(k, [p, q, d, c], s.tub, [CX, CY, -1]);
      k.beam([p, q], 0.07, 0.05, s.frame, { to: [CX, 0.6, -0.8], r: 0.01 });
    } else wall(k, [A[i], A[j], B[j], B[i]], s.tub, [CX, CY, -1]);
    // behind: glass overhead, hull at the sides
    if (i === 9 || i === 0 || i === 8) k.pane(B[i], B[j], C[j], C[i]);
    else wall(k, [B[i], B[j], C[j], C[i]], s.shell, mid(0.3));
    if (i < 3 || i > 6) {
      framed(k, s, [A[i], B[i]], { w: 0.045, h: 0.05, to: mid(-0.7), bolts: 0.16 });
      framed(k, s, [B[i], C[i]], { w: 0.05, h: 0.045, to: mid(0.5), bolts: 0.17 });
      // (where a bar meets a ring: a block over the joint; it ends where it is drawn)
      const kept = k.ends.length;
      k.beam([A[i], lerp(A[i], B[i], 0.03)], 0.062, 0.084, s.frame, { to: mid(-1.6), r: 0.008 });
      k.beam([lerp(A[i], B[i], 0.966), lerp(B[i], C[i], 0.066)], 0.066, 0.084, s.frame, { to: mid(0.05), r: 0.008 });
      k.ends.length = kept;
    }
  }
  k.at(CX, CY, 0.965, 0, Math.PI, 0, () => k.prism(rim(1.42, 0).map(([x, y]) => [x - CX, y - CY]).reverse(), 0.03, s.tub, 0));
  k.beam([[CX - 0.385, CY + 1.29, 0.5], [CX + 0.385, CY + 1.29, 0.5]], 0.05, 0.05, s.frame, { to: mid(0.5), r: 0.008 });

  // ---- the dash, wall to wall under one padded brow
  const y = -0.077,
    z = -0.53,
    L = -0.8,
    R = 1.64;
  k.beam([[L, y - 0.006, z - 0.02], [-0.3, y - 0.002, z + 0.012], [CX + 0.72, y - 0.002, z + 0.012], [R, y - 0.006, z - 0.02]], 0.036, 0.016, s.roll, { to: [CX, 2, z], r: 0.006 });
  // (its two ends, each held in a shoe on the sill)
  k.both(e => k.at(CX + e * 1.105, y - 0.008, z - 0.012, 0, 0, e * 0.012, () => k.box(0.075, 0.034, 0.056, s.gun, 0.007)));
  wall(k, [[L, y, z], [R, y, z], [CX + 0.78, -0.215, -1.61], [CX - 0.78, -0.215, -1.61]], s.roll, [0, 1, 0]);
  k.beam([[CX - 0.77, -0.212, -1.6], [CX + 0.77, -0.212, -1.6]], 0.05, 0.03, s.frame, { to: [CX, 9, -1.6], r: 0.008 });
  for (let i = 0; i < 7; i++) k.at(CX - 0.6 + i * 0.2, -0.141, -0.98, -0.127, 0, 0, () => k.box(0.012, 0.014, 0.8, s.dark, 0.003));
  wall(k, [[L - 0.02, -0.09, -0.566], [R + 0.02, -0.09, -0.566], [R + 0.02, -0.35, -0.545], [L - 0.02, -0.35, -0.545]], s.tub, [0, 0, 1]);
  wall(k, [[L - 0.02, -0.34, -0.545], [R + 0.02, -0.34, -0.545], [R + 0.02, -0.37, -1.15], [L - 0.02, -0.37, -1.15]], s.dark, [0, -9, 0]);
  wall(k, [[L - 0.02, -0.36, -1.15], [R + 0.02, -0.36, -1.15], [R + 0.02, -0.84, -1.15], [L - 0.02, -0.84, -1.15]], s.dark, [0, -0.6, 0]);
  wall(k, [[-0.9, -0.83, 0.96], [1.75, -0.83, 0.96], [1.75, -0.83, -1.16], [-0.9, -0.83, -1.16]], s.floor, [0, 0, 0]);
  screens(k, s, [[-0.163, -0.1625, -0.538, 0.13, 0], [0, -0.1625, -0.547, 0, 1], [0.163, -0.1625, -0.538, -0.13, 2]]);
  // (the plate round them was cut from something else, and the middle one's visor is a drawer's front)
  casting(k, s, [[-0.26, -0.231], [0.278, -0.231], [0.278, -0.15], [0.262, -0.0845], [-0.262, -0.0845], [-0.274, -0.12]], { m: s.shell });
  k.beam([[-0.086, -0.0815, -0.503], [0.086, -0.0815, -0.503]], 0.05, 0.004, s.trim, { to: [0, 1, -0.5], r: 0.001 });
  caution(k, s, undefined, { x: -0.163 });
  // a rail along the lip, for whoever is standing
  k.at(0.86, -0.0675, -0.487, 0, 0, 0, () => k.at(0, 0, 0, 0.5, 0, 0, () => k.grab(0.34, 0.03, 0.007, s.steel, s.gun)));
  k.at(0, under(-0.2505, -0.525, -0.42, 0.046), -0.525, -0.42, 0, 0, () => board(k, s, 0.5, 0.046, [[1, [[4, 'toggles', [['PWR', 1], ['NAV', 1], ['COMM', 1], ['IFF', 0]]], [3, 'guards', '', ['QUADS', 'ARM']], [4, 'toggles', [['SHLD', 1], ['HTR', 1], ['LTS', 0], ['RAMP', 0]]]]]], { pad: 0.2 }));
  cheek(k, s, -0.336, -0.172, -0.475, 0.155, 0.165, [
    [4, [[3, 'signs', [['SHIELD', 'cool', 'shield'], ['LOW', 'bad', 'shieldLow'], ['POWER', 'good', 'power'], ['ION', 'cool', 'ion']]], [2, 'bars', [['shield', 'cool', 'SHD'], ['thrust', 'on', 'THR']]]]],
    [4, [[2, 'keys', 'DEFLECTORS', ['wwr', 'w.w', 'bww']], [2, 'knob', 'ANGLE']]]
  ]);
  cheek(k, s, 0.336, -0.172, -0.475, 0.155, 0.165, [
    [3, [[1, 'arms', 'ORDNANCE', { cols: 6 }]]],
    [3, [[1, 'signs', [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']]]]],
    [4, [[1, 'keys', 'QUAD GUNS', ['wwrwww', 'w.wwgw']]]]
  ]);
  sight(k, s, { x: -0.286, trim: s.trim, grips: true, y: -0.02, arm: [[-0.25, -0.03, -0.575], [-0.46, -0.09, -0.555]], armR: 0.01 });
  // the co-pilot's half: the engines, the hyperdrive, and what keeps breaking
  k.at(0.62, -0.178, -0.537, -0.1, -0.1, 0, () => board(k, s, 0.26, 0.17, [[3, [[1, 'dials', 'SUBLIGHT ENGINES', [['1', 0.5], ['2', 0.6], ['3', 0.4]]]]], [3, [[2, 'keys', '', ['wwrwgb']], [1, 'signs', [['FIRE', 'bad', 'fire'], ['HULL', 'on', 'hull']], 1]]]], { body: 0.02, dots: 20 }));
  k.at(0.913, -0.195, -0.535, -0.1, -0.16, 0, () => board(k, { ...s, big: 1.6 }, 0.216, 0.17, [[3, [[1, 'readout', 'HYPERDRIVE', 'bad', 11]]], [2, [[1, 'guards', '', ['ENGAGE', 'BYPASS', 'VENT']]]]], { body: 0.02, dots: 18 }));
  k.at(1.186, -0.195, -0.535, -0.1, -0.3, 0, () => board(k, { ...s, big: 1.6 }, 0.24, 0.17, [[2, [[1, 'speaker', 'INTERCOM']]], [2, [[1, 'studs', [['TOP', 'good', 'comms'], ['BELLY', 'good', 'comms'], ['HOLD', 'on', 'panel']]]]]], { body: 0.03, dots: 16 }));
  // a panel whose cover is lost, with its leads hanging out, clipped to a spare block
  k.at(1.38, -0.2, -0.52, 0, -0.35, 0, () => k.box(0.12, 0.14, 0.02, s.dark, 0.004));
  [[1.34, s.trim], [1.36, s.web], [1.39, s.rubber], [1.42, bare(0x9a6a3c, 0.4)]].forEach(([x, m], i) => k.tube([[x, -0.15, -0.525], [x, -0.158, -0.49], [x, -0.18, -0.462 - i * 0.004], [x, -0.21, -0.452 - i * 0.004], [x, -0.24, -0.462 - i * 0.004], [x, -0.262, -0.49], [x, -0.27, -0.525]], 0.0045, m));

  // ---- consoles: one along the pilot's left, one between the seats
  wall(k, [[-0.265, -0.325, -0.56], [-0.265, -0.325, 0.4], [-0.9, -0.325, 0.4], [-0.9, -0.325, -0.56]], s.shell, [0, 9, 0]);
  wall(k, [[-0.265, -0.325, -0.56], [-0.265, -0.325, 0.4], [-0.25, -0.83, 0.4], [-0.25, -0.83, -0.56]], s.tub, [0, -0.6, 0]);
  wall(k, [[-0.265, -0.325, 0.4], [-0.9, -0.325, 0.4], [-0.9, -0.83, 0.4], [-0.25, -0.83, 0.4]], s.tub, [0, -0.6, 2]);
  k.beam([[-0.263, -0.329, -0.56], [-0.263, -0.329, 0.4]], 0.024, 0.024, s.frame, { to: [0, 0, 0], r: 0.007 });
  wall(k, [[0.27, -0.325, -0.56], [0.57, -0.325, -0.56], [0.57, -0.325, 0.3], [0.27, -0.325, 0.3]], s.shell, [0, 9, 0]);
  for (const [x, to] of [[0.27, 0], [0.57, 1.5]]) {
    wall(k, [[x, -0.325, -0.56], [x, -0.325, 0.3], [x, -0.83, 0.3], [x, -0.83, -0.56]], s.tub, [to, -0.6, 0]);
    k.beam([[x, -0.329, -0.56], [x, -0.329, 0.3]], 0.024, 0.024, s.frame, { to: [to, 0, 0], r: 0.007 });
  }
  wall(k, [[0.27, -0.325, 0.3], [0.57, -0.325, 0.3], [0.57, -0.83, 0.3], [0.27, -0.83, 0.3]], s.tub, [0.4, -0.6, 2]);
  skirt(k, s, -0.248, ['HEATER', 'FUSES'], { zb: 0.4 });
  skirt(k, s, 0.26, ['NAV COMPUTER', 'KEEP PANEL SHUT'], { zb: 0.3 });
  shelf(k, s, -0.4, 0.22, -0.325, [
    [-0.452, 0.152, [[1, [[1, 'readout', 'CARGO', 'on', 6]]], [1, [[1, 'keys', '', ['wrwwbw', 'ww.wgw']]]]]],
    [-0.25, 0.22, [[3, [[2, 'speaker', 'COMMS'], [2, 'knob', 'CHANNEL']]], [3, [[1, 'signs', [['SQUADRON', 'good', 'comms']], 1], [1, 'toggles', [['HOLD', 0], ['GUNS', 1]]]]]]],
    [0.02, 0.28, [[1, [[1, 'breakers', 'BREAKERS', ['QU', 'QL', 'S1', 'S2', 'S3', 'HYP', 'SHD', 'NAV', 'COM', 'AIR', 'GRV', 'LTS', 'RMP', 'TUR']]]], [1, [[1, 'dials', 'LIFE SUPPORT', [['AIR', 0.6], ['TEMP', 0.5]]]]]], { dots: 18 }]
  ], { tilt: 0.05, dots: 20 });
  // two levers for the engines, thick as a wrist, and a third that is not to be touched
  shelf(k, s, 0.42, 0.25, -0.325, [
    [-0.4, 0.26, [[1, [[3, 'lever', 'SUBLIGHT', 'throttle', ['FULL', 'STOP'], KNOBS.twin(s), { long: 0.092, wide: 0.075, swing: 0.5, back: 0.03 }], [2, 'guards', '', ['JUMP']]]]]],
    [-0.12, 0.24, [[2, [[1, 'signs', [['REAR', 'cool', 'panel'], ['PILOT', 'on', 'panel']]]]], [3, [[1, 'keys', 'NAVIGATION', ['wwrww', 'wbwww', 'w.wgw']]]], [1.4, [[1, 'card', 'CHARTS']]]]],
    [0.16, 0.2, [[1, [[1, 'vent', 'CABIN AIR']]]], { dots: 12 }]
  ], { dots: 20 });
  // a mug, in the ring made to hold it
  k.at(0.33, -0.3, 0.02, () => {
    k.at(0, 0, 0, () => k.torus(0.036, 0.005, s.gun, { seg: 24 }));
    k.lathe([[0, -0.012], [0.028, -0.012], [0.032, 0.0], [0.033, 0.07], [0.029, 0.07], [0.028, 0.03], [0, 0.028]], paint(0x5b6b74, 0.4), { seg: 24, sharp: 0.7 });
    k.tube([[0.033, 0.056, 0], [0.055, 0.052, 0], [0.056, 0.022, 0], [0.033, 0.012, 0]], 0.0045, paint(0x5b6b74, 0.4));
  });

  // ---- the two yokes, and pedals under both
  for (const x of [0, 0.84]) {
    k.at(x, -0.62, -0.771, 0.5, 0, 0, () => k.box(0.12, 0.465, 0.12, s.shell, 0.012)); // (it stands on the floor)
    k.mover('stick', [x, -0.44, -0.66], () => {
      k.tube([[x, -0.44, -0.68], [x, -0.4, -0.53], [x, -0.362, -0.42]], 0.021, s.gun, { seg: 14 });
      k.at(x, -0.355, -0.405, -0.4, 0, 0, () => {
        k.at(0, 0, 0, HALF, 0, 0, () => k.cyl(0.036, 0.03, 0.03, s.dark, 24));
        k.at(0, 0, 0.0165, () => k.lamp(0.026, 0.026, 0.003, s.lit.on, 'alt', { round: true, level: 0.9 }));
        k.both(e => {
          k.tube([[e * 0.025, -0.012, 0], [e * 0.08, -0.028, 0], [e * 0.125, -0.005, 0.004], [e * 0.137, 0.045, 0.008], [e * 0.13, 0.085, 0.01]], 0.0135, s.gun, { seg: 12 });
          k.at(e * 0.136, 0.055, 0.009, 0.05, 0, e * 0.08, () => k.lathe([[0.012, -0.045], [0.0195, -0.04], [0.0175, -0.018], [0.02, 0.002], [0.0175, 0.022], [0.019, 0.038], [0.01, 0.046]], s.leather, { seg: 14, sharp: 0.1 }));
          k.at(e * 0.13, 0.103, 0.012, 0.5, 0, 0, () => k.lamp(0.012, 0.012, 0.006, s.lit.bad, 'panel', { round: true, level: 0.7, body: s.dark }));
        });
      });
    }, false, 0.55); // (full over, its grip stays below his screens)
    k.at(x, 0, 0, () => pedals(k, 0.13, -0.7, -0.895, s));
  }
  // ---- seats: high backs, straps, a wrap of tape
  seat(k, s, { wide: 0.46, ribs: 4, back: 0.4, foot: -0.83 });
  k.at(0.84, 0, 0, () => seat(k, s, { wide: 0.46, ribs: 4, back: 0.4, foot: -0.83 }));

  // ---- walls: lit blocks by the pilot's shoulder, and the wall behind with the door through it
  const field = ['w.wwr.ww', 'ww.bwww.', '.wwww.rw', 'wrw.wwww', 'w.www.gw'];
  k.at(-0.845, 0.27, 0.52, 0, HALF, 0, () => k.at(0, 0, 0, 0.31, 0, 0, () => board(k, s, 0.62, 0.3, [[3, [[3, 'keys', '', field, 0.7], [2, 'dials', 'REACTOR', [['', 0.7]]]]], [1, [[1, 'breakers', '', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16']]]]], { body: 0.03, dots: 9 })));
  for (const [x, seed] of [[-0.42, 0], [1.26, 1]])
    k.at(x, 0.24, 0.935, 0, Math.PI, 0, () => board(k, { ...s, big: 1.6 }, 0.56, 0.62, [[3, [[3, 'keys', '', seed ? field : [...field].reverse(), 0.7], [2, 'keys', '', ['w.rw', 'wwww', '.wbw', 'ww.w'], 0.6]]], [2, [[2, 'dials', '', [['A', 0.4], ['B', 0.7]]], [2, 'toggles', [['1', 1], ['2', 1], ['3', 0], ['4', 1], ['5', 1], ['6', 0], ['7', 0], ['8', 1]], 4]]], [2, [[2, 'vent', ''], [2, 'keys', '', ['wwwrww', 'w.wwbw'], 0.6]]]], { body: 0.03, dots: 7 }));
  k.at(CX, -0.02, 0.94, 0, Math.PI, 0, () => {
    k.box(0.72, 1.62, 0.02, s.shell, 0.01);
    k.both(e => k.at(e * 0.37, 0, 0.012, () => k.box(0.05, 1.64, 0.05, s.frame, 0.01)));
    k.at(0, 0.83, 0.012, () => k.box(0.78, 0.05, 0.05, s.frame, 0.01));
    k.at(0, 0, 0.012, () => k.box(0.012, 1.6, 0.008, s.dark, 0.002));
    k.at(0.24, 0, 0.02, () => k.panel(0.09, 0.14, p => p.face('#2c2c29').key(2, 7, 5, 4.6, '#3fae58', { lit: 0.8 }).key(2, 1.8, 5, 4.6, '#d23a26', { lit: 0.6 }), s.gun, { dots: 12 }));
  });
  bottle(k, s, 0.02, -0.55, 0.88, paint(0x8a2a1e, 0.45), { r: 0.05, h: 0.3 });

  // quilting under the sills, as in the rest of the ship, with a rail and a run of pipe over it
  const quilt = (q, cols, rows) =>
    k.on(q, (k, w, h) => {
      const a = w / cols,
        b = h / rows;
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) k.at((i + 0.5) * a - w / 2, (j + 0.5) * b - h / 2, 0.006, () => k.pad(a * 0.97, b * 0.97, 0.035, s.leather, 0.35, 4));
      for (let i = 1; i < cols; i++) for (let j = 1; j < rows; j++) k.at(i * a - w / 2, j * b - h / 2, 0.016, () => k.bolt(0.006, s.steel));
    });
  for (const e of [-1, 1]) {
    const o = (x, y, z) => [CX + e * x, y, z],
      // (the wall under the sill at z: how far out it is at the height y)
      at = (y, z) => (0.86 + (Math.min(z, 0.05) + 1.62) * 0.2994) * (1 - 0.3249 * Math.abs((y - CY) / (0.86 + (Math.min(z, 0.05) + 1.62) * 0.2994))) - 0.012,
      q = (z0, z1, y0, y1) => (e > 0 ? [[z0, y0], [z1, y0], [z1, y1], [z0, y1]] : [[z1, y0], [z0, y0], [z0, y1], [z1, y1]]).map(([z, y]) => o(at(y, z), y, z));
    quilt(q(-0.5, 0.02, -0.31, -0.13), 4, 2);
    quilt(q(0.12, 0.9, -0.31, 0.04), 5, 3);
    k.tube([o(at(-0.1, -0.55) - 0.03, -0.103, -0.55), o(at(-0.09, 0) - 0.045, -0.09, 0), o(at(0.0, 0.12) - 0.03, 0.02, 0.14), o(at(0.07, 0.5) - 0.02, 0.075, 0.4), o(at(0.07, 0.5) - 0.02, 0.075, 0.93)], 0.014, s.gun);
    k.tube([o(at(-0.12, -0.55) - 0.055, -0.128, -0.55), o(at(-0.12, 0) - 0.07, -0.115, 0), o(at(-0.03, 0.12) - 0.05, -0.015, 0.14), o(at(0.05, 0.5) - 0.045, 0.045, 0.4), o(at(0.05, 0.5) - 0.045, 0.045, 0.93)], 0.008, s.trim);
    // (both come out of one box on the wall, by the dash)
    k.at(...o(at(-0.115, -0.54) - 0.055, -0.115, -0.54), 0, e * -0.29, 0, () => {
      k.box(0.12, 0.085, 0.06, s.shell, 0.006);
      for (const y of [-0.03, 0.03]) k.at(-e * 0.06, y, 0.0, 0, -e * HALF, 0, () => k.bolt(0.0045, s.steel));
    });
    // (a collar round each where it goes in)
    for (const [a, b, r, m] of [[[at(-0.1, -0.63) - 0.03, -0.105], [at(-0.09, 0) - 0.045, -0.09], 0.0215, s.steel], [[at(-0.12, -0.63) - 0.055, -0.13], [at(-0.12, 0) - 0.07, -0.115], 0.0145, s.steel]]) {
      const on = z => o(a[0] + ((b[0] - a[0]) * (z + 0.63)) / 0.63, a[1] + ((b[1] - a[1]) * (z + 0.63)) / 0.63, z);
      k.tube([on(-0.54), on(-0.482)], r, m);
      k.tube([on(-0.54), on(-0.499)], r * 1.3, s.dark);
    }
    for (const [y, z] of [[-0.11, -0.36], [-0.103, -0.1], [0.06, 0.5], [0.06, 0.8]]) k.at(...o(at(y, z) - 0.03, y, z), () => k.box(0.06, 0.05, 0.022, s.dark, 0.004));
    // a strap to hang on by, over each seat's outer side
    k.strap([o(1.22, 0.62, 0.02), o(1.17, 0.4, 0.02), o(1.15, 0.33, 0.05), o(1.18, 0.4, 0.1), o(1.23, 0.62, 0.1)], 0.03, s.web, [-e, 0, 0]);
  }
  // what the pilot keeps on the shelf by the window: a roll of tools, tied, and a coil of spare lead on its hook
  k.at(-0.67, -0.29, -0.2, 0, 0.12, 0, () => {
    k.at(0, 0, 0, HALF, 0, 0, () => k.cyl(0.034, 0.034, 0.26, soft(0x5a4a34, 0.8), 18, 0.012));
    for (const z of [-0.07, 0.07]) k.at(0, 0, z, HALF, 0, 0, () => k.torus(0.0355, 0.0045, s.web, { seg: 20, tube: 6 }));
    for (let i = 0; i < 3; i++) k.at(-0.014 + i * 0.014, 0.004 + (i % 2) * 0.01, -0.145, HALF, 0, 0, () => k.cyl(0.0045, 0.0045, 0.05, s.steel, 8));
  });
  for (let i = 0; i < 4; i++) k.at(-0.68, -0.318 + i * 0.011, 0.1, 0.05 * (i % 2 ? 1 : -1), 0, 0.04 * (i % 3), () => k.torus(0.07 - (i % 2) * 0.004, 0.0055, i % 2 ? s.trim : s.rubber, { seg: 30, tube: 6 }));

  // ---- overhead: the panel both can reach, slung under the ring
  k.at(CX, 1.18, -0.06, 1.05, 0, 0, () => {
    board(k, { ...s, big: 1.5 }, 0.9, 0.2, [[1, [[3, 'toggles', [['', 1], ['', 1], ['', 0], ['', 1], ['', 1], ['', 1], ['', 0], ['', 1], ['', 1], ['', 0]], 5], [2, 'keys', '', ['wwrww', 'w.wbw'], 0.7], [2, 'guards', 'FIRE', ['L', 'R']], [3, 'breakers', '', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16']]]]], { body: 0.05, dots: 11 });
    k.both(e => k.at(e * 0.4, 0.13, -0.05, 0.6, 0, 0, () => k.cyl(0.012, 0.012, 0.26, s.steel, 10)));
  });
  // a pair of something small and gold on a string, for luck
  k.tube([[0.02, 0.86, -1.6], [0.02, 0.8, -1.55]], 0.0018, s.web);
  k.both(e => k.at(0.02 + e * 0.012, 0.782 - e * 0.008, -1.55, 0.3, e * 0.5, 0.2 * e, () => k.box(0.021, 0.021, 0.021, bare(0xb08a3a, 0.3), 0.003)));

  // ---- outside: the hull away to the left, from the fork's tip ahead to the rim behind
  k.outer(() => {
    const E = [[-9.4, -11.3], [-6.1, -5.2], [-3.3, 0.2], [-2.4, 3.4], [-1.9, 8]],
      I = [[-12.6, -11.3], [-11.6, -5.2], [-11, 0.2], [-11, 3.4], [-11, 8]],
      up = (q, y) => q.map(([x, z]) => [x, y, z]);
    skin(k, up(E, 0.55), up(I, 1.35), s.hull, [0, -9, 0], { cell: 1.1 });
    skin(k, up(E, 0.55), up(E.map(([x, z]) => [x - 0.35, z]), -0.1), s.hull, [-20, 0, 0], { cell: 0.6 });
    skin(k, up(E.map(([x, z]) => [x - 0.35, z]), -0.1), up(E.map(([x, z]) => [x - 0.35, z]), -1.3), s.gun, [-20, 0, 0], { cell: 1.2 });
    skin(k, up(E.map(([x, z]) => [x - 0.35, z]), -1.3), up(E, -1.7), s.hull, [-20, 9, 0], { cell: 0.6 });
    wall(k, [[-9.4, 0.55, -11.3], [-12.6, 1.35, -11.3], [-12.6, -1.8, -11.3], [-9.4, -1.7, -11.3]], s.hull, [-11, 0, -20], { cell: 1.2 });
    // what lines the rim's groove: two rows of low covers that stand on its floor end to end, a hand high at the most, the
    // seams between them, two pipes along it, and a rib every few metres that goes over all of it
    for (let i = 0; i < E.length - 2; i++) {
      const [a, b] = [E[i], E[i + 1]],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      k.at(a[0] - 0.35, 0, a[1], 0, Math.atan2(b[0] - a[0], b[1] - a[1]), 0, () => {
        for (const [y, h, m] of [[-0.31, 0.32, 1.5], [-0.87, 0.52, 1.1]])
          for (let z = 0.05; z < l - 0.15; ) {
            const w = Math.min(l - z - 0.03, m * (0.55 + k.rnd() * 0.9)),
              d = 0.05 + k.rnd() * 0.09,
              v = k.rnd();
            k.at(d / 2 - 0.02, y, z + w / 2, () => k.box(d + 0.04, h, w, v < 0.62 ? s.hull : s.gun, 0.015));
            // (every third has a cover of its own, or a grille of bars)
            if (v > 0.8 && w > 0.4) for (let q = -2; q < 3; q++) k.at(d, y + q * h * 0.15, z + w / 2, () => k.box(0.05, h * 0.06, w - 0.14, s.hull, 0, { no: '-x' }));
            else if (v < 0.2 && w > 0.4) k.at(d, y, z + w / 2, () => k.box(0.045, h * 0.6, w * 0.6, s.hull, 0.01, { no: '-x' }));
            z += w + 0.03;
          }
        for (let z = l > 4 ? 1.1 : 1.6; z < l; z += 2.3) k.at(0.1, -0.7, z, () => k.box(0.24, 1.2, 0.09, s.hull, 0.015));
      });
    }
    const run = E.map(([x, z]) => [x - 0.31, z]);
    for (const [y, r, m] of [[-0.54, 0.036, s.hull], [-1.2, 0.05, s.gun]]) k.tube(run.map(([x, z]) => [x, y, z]), r, m, { straight: true });
    // plates and the red panel on its top
    for (const [x, z, w, d, m] of [[-6.6, -3.2, 1.6, 1.1, s.mark], [-8.6, -7.6, 1.2, 1.6, s.shell], [-5.2, 0.9, 1.4, 1.2, s.shell], [-8.4, -0.6, 1.5, 1.5, s.mark]]) k.at(x, 0.62 + (-x - 4) * 0.085, z, 0, 0.45, -0.1, () => k.box(w, 0.05, d, m, 0.015));
    // the tube's own collar under the glass
    k.at(CX, CY - 0.05, -1.7, HALF, 0, 0, () => k.lathe([[0.93, 0.02], [1.16, 0.06], [1.5, 1.8], [1.55, 3]], s.hull, { seg: 20, arc: [Math.PI + 0.35, Math.PI * 2 - 0.35] }));
  });
}
