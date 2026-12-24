// The Covenant's cabins, cast in one piece (sfcabinsclay.js) and then cut, chased and polished: metal near to black in large
// calm curves, deep narrow grooves with a thin line of light in them, padding of small hexagons let into it. What a pilot of
// another people would read off gauges stands here as light in the air over a dish.

import { limb, smooth, strip } from './sfcabinparts.js';
import { Clay, GROWN, around, cord, drop, loop, matter, skin, unseen } from './sfcabinsclay.js';
import { paint } from './sfcockpitkit.js';
import { LAMP, SHEET } from './sfcockpitlook.js';
import { lightGrown } from './sfcockpitgrown.js';

const D = Math.PI / 180,
  TURN = Math.PI * 2,
  HALF = Math.PI / 2,
  lerp = (a, b, t) => a + (b - a) * t,
  plus = (a, b) => a.map((v, i) => v + b[i]),
  lin = hex => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map(v => (v / 255) ** 2.2);
const turned = (p, rx, ry) => {
  // (a place in the frame Kit.at makes with these two turns)
  const [x, y0, z0] = p,
    y = y0 * Math.cos(rx) - z0 * Math.sin(rx),
    z = y0 * Math.sin(rx) + z0 * Math.cos(rx);
  return [x * Math.cos(ry) + z * Math.sin(ry), y, z * Math.cos(ry) - x * Math.sin(ry)];
};
const any = paint(0x808080, 0.5);

// Parts of the kit made by `fn`, of the metal `m`: their edges are what hands have polished.
function metal(k, m, fn) {
  const s = k.out,
    from = s.count;
  fn();
  for (let v = from; v < s.count; v++) {
    if (s.look[v * 4] > 3.5) continue;
    const edge = s.look[v * 4 + 3];
    s.look.splice(v * 4, 4, GROWN, Math.max(m[3], Math.min(1, edge) * 0.85), m[5], m[4]);
    s.uv.splice(v * 2, 2, 0.5, m[6]);
    s.tint.splice(v * 4, 3, m[0], m[1], m[2]);
    s.part[v * 2 + 1] = 0;
  }
}
// The metals: `bone` is how polished it is, `flesh` how much of it is padding, `clear` how much of it is chased.
const alloy = (hex, { polish = 0, pad = 0, chased = 0, rough = 0.42 } = {}) => matter(hex, { bone: polish, flesh: pad, clear: chased, rough });
const COVENANT = (shell, dark, bright) => ({
  SHELL: alloy(shell),
  DARK: alloy(dark, { rough: 0.5 }),
  BRIGHT: alloy(bright, { polish: 1, rough: 0.3 }),
  PLATE: alloy(shell, { chased: 1, rough: 0.4 }),
  PAD: alloy(0x1c1c22, { pad: 1, rough: 0.62 })
});

// A part of a ring that hangs in the air: from `r0` out to `r1`, from the angle `a0` to `a1`, lit as the lamp `name` is.
// `n`: in so many pieces that light one after the other.
function arc(k, r0, r1, a0, a1, hex, name, { n = 1, gap = 0.03, level = 2, steps = 3 } = {}) {
  const s = { of: SHEET, c: lin(hex).map(v => v + 0.02), metal: 0, rough: 0.3 },
    [u, v] = k.sheet.white;
  for (let i = 0; i < n; i++) {
    const b0 = lerp(a0, a1, i / n) + (gap / 2) * Math.sign(a1 - a0),
      b1 = lerp(a0, a1, (i + 1) / n) - (gap / 2) * Math.sign(a1 - a0),
      first = k.out.count;
    for (let j = 0; j <= steps; j++) for (const r of [r0, r1]) { const a = lerp(b0, b1, j / steps); k.v(Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, 1, u, v, s, n > 1 ? (i + 0.5) / n : 0, LAMP[name], level); }
    for (let j = 0; j < steps; j++) {
      const q = first + j * 2;
      a1 > a0 ? (k.tri(q, q + 1, q + 3), k.tri(q, q + 3, q + 2)) : (k.tri(q, q + 3, q + 1), k.tri(q, q + 2, q + 3));
    }
  }
}
// Eight corners, `w` by `h`, `c` cut off each.
const eight = (w, h, c) => [[w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c], [-w / 2 + c, -h / 2]];

// ---------------------------------------------------------------- the Banshee

// One rider, lying down, shut in a shell like a beetle's wing case: `HULL` is its inside, [z, half its width, top, bottom, how
// square]. No seat, no floor, no stick: a cradle takes his chest, two grips stand where his hands fall.
const HULL = [[-1.02, 0.52, 0.43, -0.4, 2.7], [-0.78, 0.62, 0.52, -0.5, 2.5], [-0.42, 0.7, 0.58, -0.58, 2.4], [0.02, 0.72, 0.58, -0.62, 2.4], [0.4, 0.6, 0.48, -0.55, 2.3]];
function hullAt(z) {
  z = Math.max(HULL[0][0], Math.min(HULL[4][0], z));
  let i = 0;
  while (i < 3 && z > HULL[i + 1][0]) i++;
  const [a, b] = [HULL[i], HULL[i + 1]],
    t = (z - a[0]) / (b[0] - a[0]);
  return a.map((v, q) => lerp(v, b[q], t));
}
// Its wall at `z`, `a` degrees round from the right, over the top; `out`: that share of the way there from its middle.
function wallAt(z, a, out = 1) {
  const [, w, top, low, p] = hullAt(z),
    [c, s] = [Math.cos(a * D), Math.sin(a * D)],
    h = (top - low) / 2,
    r = out / (Math.abs(c / w) ** p + Math.abs(s / h) ** p) ** (1 / p);
  return [c * r, (top + low) / 2 + s * r, z];
}
// How far inside its wall a place is. (Twenty shapes ask it of the same place, one after the other: it is worked out once.)
const LAST = [9e9, 0, 0, 0, 9e9, 0, 0];
function deep(x, y, z) {
  if (LAST[0] === x && LAST[1] === y && LAST[2] === z) return LAST[3];
  LAST[0] = x;
  LAST[1] = y;
  LAST[2] = z;
  return (LAST[3] = depth(x, y, z));
}
// Which way it lies from the middle, degrees round from the right.
function round(x, y) {
  if (LAST[4] === x && LAST[5] === y) return LAST[6];
  LAST[4] = x;
  LAST[5] = y;
  return (LAST[6] = Math.atan2(y, x) / D);
}
function depth(x, y, z) {
  const [, w, top, low, p] = hullAt(z),
    v = y - (top + low) / 2,
    r = Math.sqrt(x * x + v * v),
    q = (Math.abs(x / w) ** p + Math.abs((2 * v) / (top - low)) ** p) ** (1 / p);
  return q < 0.05 ? 0.5 : (r / q - r) * 0.94;
}
const BAYS = [[-0.163, -0.1625, -0.538, 0.13, 0], [0, -0.1625, -0.547, 0, 1], [0.163, -0.1625, -0.538, -0.13, 2]],
  WIDE = bay => (bay === 1 ? 0.1545 : 0.1438),
  TALL = 0.1178,
  TILT = -0.11;

export function banshee(k) {
  const { SHELL, DARK, BRIGHT, PLATE, PAD } = COVENANT(0x33304a, 0x1b1a26, 0x5b5666),
    BLUE = 0x5aa8ff,
    LIT = { on: 0xa58cff, good: 0x86e6e8, cool: 0x5c9cff, bad: 0xff4a7c },
    glow = [],
    c = new Clay({ most: 0.004, sharp: true });
  // a line of light, and what it gives the metal beside it
  const line = (path, h = 0.003, { name = 'panel', level = 1.3, strong = 0.0011, off = 0.02 } = {}) => {
    strip(k, path, h, BLUE, { name, level });
    const S = smooth(path, 4);
    let far = 9;
    S.forEach((p, i) => {
      if (i) far += Math.hypot(...p.map((v, q) => v - S[i - 1][q]));
      if (far < 0.07) return;
      far = 0;
      const l = Math.hypot(...p);
      glow.push([...p.map(v => (v * (l - off)) / l), strong * 2.6]);
    });
  };
  // ---- the shell: open ahead, shut behind him
  c.form((x, y, z) => { const e = deep(x, y, z); return Math.max(e, -e - 0.07, -1.0 - z); }, SHELL, { k: 0.001 });
  c.form((x, y, z) => Math.max(0.4 - z, -deep(x, y, z) - 0.07), DARK, { k: 0.12 });
  c.form((x, y, z) => Math.max(y + 0.46, -0.96 - z, -deep(x, y, z) - 0.07), DARK, { k: 0.06 });
  // a window each side of his head
  const [WA, WB] = [32, 0.69];
  k.both(e => {
    c.form((x, y, z) => {
      const q = Math.atan2(y - 0.02, x * e) / D,
        a = Math.abs(q - WA) * 0.0112 - 0.21 + 0.07,
        b = Math.abs(z + WB) - 0.235 + 0.07;
      return Math.max(Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(0, Math.max(a, b)) - 0.07, Math.abs(deep(x, y, z)) - 0.12);
    }, null, { k: 0.02, cut: true, at: wallAt(-WB, e > 0 ? WA : 180 - WA), r: 0.42 });
  });
  const pane = (e, t, grow) => {
    // (round the window's edge, t 0 to 1)
    const p = 0.36,
      a = t * TURN,
      s = v => Math.sign(v) * Math.abs(v) ** p,
      q = WA + s(Math.sin(a)) * (18.5 + grow * 80);
    return wallAt(-WB + s(Math.cos(a)) * (0.232 + grow), e > 0 ? q : 180 - q, 1 - grow * 0.5);
  };
  k.both(e => c.rope(Array.from({ length: 24 }, (_, i) => pane(e, i / 24, 0.012)), 0.017, SHELL, { k: 0.02, closed: true, steps: 3 }));
  // its mouth: a thick lip, and a groove behind it
  const mouth = (a, out, z = -0.985) => wallAt(z, a, out);
  c.rope(Array.from({ length: 36 }, (_, i) => mouth(i * 10, 0.985)), 0.031, SHELL, { k: 0.03, closed: true, steps: 3 });
  c.rope(Array.from({ length: 36 }, (_, i) => mouth(i * 10, 0.972, -0.932)), 0.0105, DARK, { k: 0.008, cut: true, closed: true, steps: 3 });
  // ---- the wall: long plates, each lapped over the one behind it
  const laps = [];
  k.both(e => {
    const lap = (z0, z1, a0, a1, lift, m) => {
      const zc = (z0 + z1) / 2,
        ac = (a0 + a1) / 2,
        R = wallAt(zc, ac),
        r0 = Math.hypot(R[0], R[1] - 0.0);
      c.form((x, y, z) => {
        // (the way round costs most: not asked where it cannot matter)
        const b = Math.abs(z - zc) - (z1 - z0) / 2 + 0.012;
        if (b > 0.09 || x * e < -0.05) return Math.max(b - 0.012, -x * e);
        const q = e > 0 ? round(x, y) : 180 - ((round(x, y) + 360) % 360),
          t = (z - z0) / (z1 - z0),
          r = Math.min(r0, Math.hypot(x, y)),
          a = Math.abs(q - ac - 3 * (1 - t)) * D * r - ((a1 - a0) / 2) * D * r * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, 0.25 + 0.9 * t))) + 0.012,
          u = Math.max(a, 0),
          v = Math.max(b, 0),
          flat = Math.sqrt(u * u + v * v) + Math.min(0, Math.max(a, b)) - 0.012,
          up = deep(x, y, z) - lift * (1 - 0.8 * Math.max(0, Math.min(1, t)));
        return Math.max(flat, up);
      }, m, { k: 0.004, at: wallAt(zc, e > 0 ? ac : 180 - ac), r: Math.hypot((z1 - z0) / 2, ((a1 - a0) / 2 + 4) * D * r0) * 1.15 + 0.06 });
      laps.push([e, z0, a0, a1, lift]);
    };
    lap(0.0, 0.42, -26, 9, 0.03, PLATE);
    lap(-0.44, 0.07, -25, 9, 0.034, SHELL);
    lap(-0.86, -0.37, -23, 7, 0.036, PLATE);
    lap(-0.06, 0.4, 14, 50, 0.028, SHELL);
    lap(-0.4, 0.0, 14, 52, 0.032, PLATE);
    lap(-0.1, 0.38, 56, 80, 0.028, PLATE);
    lap(-0.52, -0.04, 57, 80, 0.032, SHELL);
    lap(-0.9, -0.46, 58, 79, 0.03, PLATE);
  });
  // the keel overhead, from the mouth to behind him
  c.rope([[0, 0.425, -0.99], [0, 0.505, -0.78], [0, 0.56, -0.42], [0, 0.565, 0.02], [0, 0.47, 0.36]], [0.03, 0.04, 0.046, 0.05, 0.05], SHELL, { k: 0.03 });
  for (const x of [-0.072, 0.072]) c.rope([[x * 0.8, 0.42, -0.95], [x, 0.505, -0.78], [x, 0.56, -0.42], [x, 0.562, 0.02], [x, 0.47, 0.34]], 0.011, DARK, { k: 0.008, cut: true });
  // ---- a shoulder each side: one long curve from the mouth to his hips, its top grooved
  const SHO = [[0.5, -0.2, -0.97], [0.62, -0.215, -0.72], [0.69, -0.235, -0.36], [0.7, -0.245, 0.04], [0.6, -0.26, 0.38]],
    GROOVE = [[0.44, -0.135, -0.88], [0.55, -0.132, -0.68], [0.605, -0.137, -0.36], [0.61, -0.145, 0.02], [0.54, -0.16, 0.3]];
  k.both(e => {
    const m = p => [p[0] * e, p[1], p[2]];
    c.rope(SHO.map(m), [0.06, 0.085, 0.105, 0.11, 0.1], SHELL, { k: 0.035 });
    c.rope(GROOVE.map(p => m([p[0], p[1] - 0.004, p[2]])), 0.0115, DARK, { k: 0.007, cut: true });
    // the roll he leans on, let into it
    c.rope([[0.53, -0.345, -0.62], [0.535, -0.345, -0.4], [0.545, -0.35, 0], [0.49, -0.36, 0.3]].map(m), [0.05, 0.068, 0.075, 0.06], PAD, { k: 0.006 });
    c.rope([[0.46, -0.47, -0.8], [0.47, -0.46, -0.4], [0.48, -0.46, 0.1]].map(m), [0.06, 0.07, 0.07], SHELL, { k: 0.05 });
  });
  // ---- what carries the screens: a brow over them, and a hollow behind each
  c.block([0, -0.18, -0.645], [0.3, 0.1, 0.055], 0.045, SHELL, { k: 0.05 });
  k.both(e => c.rope([[0.24, -0.16, -0.62], [0.36, -0.165, -0.625], [0.5, -0.19, -0.66], [0.6, -0.22, -0.72]].map(p => [p[0] * e, p[1], p[2]]), [0.085, 0.07, 0.062, 0.07], SHELL, { k: 0.05 }));
  c.rope([[-0.34, -0.108, -0.55], [-0.24, -0.094, -0.522], [-0.1, -0.0875, -0.51], [0, -0.0868, -0.509], [0.1, -0.0875, -0.51], [0.24, -0.094, -0.522], [0.34, -0.108, -0.55]], [0.02, 0.0165, 0.0165, 0.0165, 0.0165, 0.0165, 0.02], SHELL, { k: 0.018 });
  c.block([0, -0.36, -0.68], [0.36, 0.14, 0.06], 0.03, DARK, { k: 0.05 });
  for (const [x, y, z, ry, bay] of BAYS) c.block(plus([x, y, z], turned([0, -0.002, -0.028], TILT, ry)), [WIDE(bay) / 2 + 0.008, TALL / 2 + 0.013, 0.03], 0.012, DARK, { k: 0.004, cut: true, rx: TILT, ry });
  // under them a slot across, with the light that throws them
  c.block([0, -0.262, -0.585], [0.255, 0.012, 0.06], 0.01, DARK, { k: 0.006, cut: true });
  // ---- a dish each side, a thick rim about it, for what stands in the air there
  const POD = [-0.12, 0.66],
    pod = (e, p) => plus([e * 0.392, -0.152, -0.462], turned(p, POD[0], -e * POD[1]));
  k.both(e => {
    c.rope([[e * 0.54, -0.22, -0.66], [e * 0.47, -0.19, -0.56], pod(e, [0, 0, -0.06])], [0.1, 0.09, 0.075], SHELL, { k: 0.04 });
    c.egg(pod(e, [0, 0, -0.045]), [0.112, 0.112, 0.056], SHELL, { k: 0.02, rx: POD[0], ry: -e * POD[1] });
    c.block(pod(e, [0, 0, 0.038]), [0.09, 0.09, 0.056], 0.03, DARK, { k: 0.006, cut: true, rx: POD[0], ry: -e * POD[1] });
  });
  // ---- the cradle: a spine with a rod let into it, cells of padding each side between ribs of metal
  c.rope([[0, -0.475, -0.9], [0, -0.45, -0.7], [0, -0.43, -0.4], [0, -0.425, -0.1], [0, -0.43, 0.3]], [0.04, 0.055, 0.065, 0.075, 0.09], PAD, { k: 0.008 });
  c.rope([[0, -0.395, -0.8], [0, -0.377, -0.6], [0, -0.362, -0.35], [0, -0.352, -0.05]], [0.014, 0.022, 0.024, 0.02], DARK, { k: 0.008, cut: true });
  c.rope([[0, -0.407, -0.76], [0, -0.39, -0.6], [0, -0.376, -0.35], [0, -0.366, -0.08]], [0.008, 0.0135, 0.0145, 0.012], BRIGHT, { k: 0.003 });
  k.both(e => {
    c.rope([[0.0, -0.44, -0.9], [0.13, -0.445, -0.8], [0.215, -0.445, -0.6], [0.24, -0.445, -0.3], [0.25, -0.45, 0.1]].map(p => [p[0] * e, p[1], p[2]]), [0.016, 0.018, 0.02, 0.02, 0.02], SHELL, { k: 0.02 });
    for (const [x, z, w, l, y] of [[0.115, -0.705, 0.036, 0.05, 0], [0.135, -0.565, 0.05, 0.064, 0], [0.143, -0.41, 0.056, 0.07, 0.003], [0.147, -0.245, 0.058, 0.074, 0.005], [0.15, -0.07, 0.06, 0.08, 0.008], [0.315, -0.62, 0.046, 0.075, 0.002], [0.325, -0.43, 0.05, 0.09, 0.004], [0.33, -0.22, 0.052, 0.095, 0.006]]) c.block([x * e, -0.468 + y, z], [w + 0.004, 0.026, l + 0.006], 0.024, PAD, { k: 0.004, ry: e * (x < 0.2 ? 0.12 : 0.05) });
  });
  c.egg([0, -0.4, 0.16], [0.24, 0.07, 0.22], PAD, { k: 0.02 });
  // ---- last, what must stay clear: the sight's disc, and all that lies between him and each screen
  const EYE = [-0.292, -0.026, -0.5],
    [erx, ery] = [-0.06, 0.48];
  c.rope([[-0.3, -0.13, -0.6], [-0.285, -0.085, -0.575], plus(EYE, turned([0, -0.02, -0.04], erx, ery))], [0.04, 0.027, 0.03], SHELL, { k: 0.02 });
  for (const [x, y, z, ry, bay] of BAYS) {
    const [X, Y, Z] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(q => turned(q, TILT, ry)),
      dot = (a, u, v, w) => a[0] * u + a[1] * v + a[2] * w,
      d0 = dot(Z, x, y, z),
      [cx, cy] = [dot(X, x, y, z), dot(Y, x, y, z)],
      w = WIDE(bay) / 2 + 0.005,
      h = TALL / 2 + 0.005;
    c.form((u, v, q) => {
      const t = dot(Z, u, v, q) / d0; // (1 on the screen, 0 at his eye)
      if (t < 0.05) return 1;
      return Math.max(Math.abs(dot(X, u, v, q) / t - cx) - w, Math.abs(dot(Y, u, v, q) / t - cy) - h, (t - 1) * -d0 - 0.01) * Math.min(1, t);
    }, DARK, { k: 0.002, cut: true, at: [x * 0.8, y * 0.8, z * 0.8], r: 0.19 });
  }
  skin(k, c, around({ out: 0.016 }));

  // ================ what is finer than the net
  const onto = (dir, fn, from = [0, 0, 0]) => {
    // (where a line of sight meets the metal, facing as that does)
    const q = c.hit(from, dir);
    if (!q) return;
    const [at, n] = q;
    k.at(...at, 0, Math.atan2(n[0], n[2]), 0, () => k.at(0, 0, 0, -Math.asin(n[1]), 0, 0, fn));
  };
  const stud = (r = 0.011) => metal(k, BRIGHT, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[r * 1.55, -0.003], [r * 1.5, 0.0012], [r * 1.3, 0.0022], [r * 1.12, 0.0006], [r * 1.02, 0.0004], [r * 0.96, 0.0026], [r * 0.6, 0.0034], [0, 0.0036]], any, { seg: 24, sharp: 0.3 })));
  // the plates' lips, and a line of light in the shadow under each
  for (const [e, z0, a0, a1, lift] of laps) {
    const at = (t, z, up) => { const a = lerp(a0 + 6, a1 - 1, t), [x, y] = wallAt(z, a), l = Math.hypot(x, y); return [(e * x * (l - up)) / l, (y * (l - up)) / l, z]; },
      T = [0, 0.2, 0.4, 0.6, 0.8, 1];
    cord(k, T.map(t => at(t, z0 + 0.006, lift - 0.003)), [0.002, 0.0058, 0.0062, 0.0062, 0.0058, 0.002], BRIGHT, { seg: 8, steps: 3, close: 'roll' });
    if (a0 < 20) line((e > 0 ? T : T.slice().reverse()).slice(1, 5).map(t => at(t, z0 - 0.013, 0.004)), 0.0045, { off: 0.012 });
  }
  // the light in the mouth's groove, over the keel's, and along his shoulders
  line([168, 152, 136, 120, 104, 90, 76, 60, 44, 28, 12].map(a => mouth(a, 0.975, -0.932)), 0.0055, { level: 1.5, strong: 0.0013 });
  k.both(e => {
    const g = GROOVE.map(p => [p[0] * e, p[1] - 0.008, p[2]]);
    line(e > 0 ? g.slice().reverse() : g, 0.0045, { off: 0.012, strong: 0.0009 });
    const o = [[0.066, 0.482, -0.84], [0.072, 0.556, -0.5], [0.072, 0.572, -0.1], [0.072, 0.53, 0.2]].map(p => [p[0] * e, p[1], p[2]]);
    line(e > 0 ? o : o.slice().reverse(), 0.004, { off: 0.012, strong: 0.0008 });
    // the window's frame: a rail of bright metal on the shell's own
    cord(k, loop(28, i => pane(e, i / 28, 0.02)), loop(28, () => 0.0065), BRIGHT, { seg: 8, steps: 2, close: false });
    for (const [a, u] of [[47, -13.5], [63, -11.5], [80, -11], [100, -12]]) onto([Math.sin(a * D * e), Math.tan(u * D), -Math.cos(a * D)], () => stud(0.0105));
    for (const [a, u] of [[52, 28], [104, 33]]) onto([Math.sin(a * D * e), Math.tan(u * D), -Math.cos(a * D)], () => stud(0.008));
  });
  cord(k, loop(72, i => mouth(i * 5, 0.938, -0.982)), loop(72, () => 0.0042), BRIGHT, { seg: 7, steps: 1, close: false });
  // two chased lines down every smooth plate
  for (const [e, z0, a0, a1, lift] of laps) for (const f of [0.3, 0.7]) {
    const at = t => { const z = z0 + 0.03 + 0.34 * t, a = lerp(a0 + 4, a1 - 3, f) - 3 * t, [x, y] = wallAt(z, a), l = Math.hypot(x, y), up = lift * (1 - 0.8 * ((z - z0) / 0.45)) - 0.0004; return [(e * x * (l - up)) / l, (y * (l - up)) / l, z]; };
    cord(k, [0, 0.33, 0.66, 1].map(at), [0.0008, 0.002, 0.002, 0.0008], BRIGHT, { seg: 5, steps: 4, close: 'roll' });
  }
  // ---- the screens: each stands in the air of its hollow in a thin rim, thrown up from a slim plate under it
  for (const [x, y, z, ry, bay] of BAYS) k.at(x, y, z, TILT, ry, 0, () => {
    const w = WIDE(bay),
      h = TALL;
    metal(k, BRIGHT, () => k.at(0, 0, 0.002, () => k.prism(eight(w + 0.0105, h + 0.0105, 0.0062), 0.012, any, 0.0012, { holes: [eight(w + 0.001, h + 0.001, 0.0035)] })));
    metal(k, SHELL, () => {
      k.at(0, -h / 2 - 0.0092, 0.004, () => k.prism([[-0.05, -0.0045], [0.05, -0.0045], [0.042, 0.0045], [-0.042, 0.0045]], 0.016, any, 0.0014));
      // (the arm it stands on, out of the metal behind)
      k.at(0, -h / 2 + 0.004, -0.03, () => k.box(0.036, 0.016, 0.05, any, 0.003));
    });
    k.at(0, -h / 2 - 0.0092, 0.0066, () => k.lamp(0.07, 0.0022, 0.003, BLUE, 'panel', { level: 1.6 }));
    k.screen(bay);
  });
  glow.push([-0.163, -0.236, -0.51, 0.0006], [0, -0.236, -0.515, 0.0006], [0.163, -0.236, -0.51, 0.0006]);
  line([-0.24, -0.12, 0, 0.12, 0.24].map(x => [x, -0.262, -0.641]), 0.006, { strong: 0.0014, off: 0.06 });
  // the warnings, let into the brow
  const SAY = [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']];
  k.said = SAY.map(q => q[2]);
  SAY.forEach(([label, color, name], i) => k.at((i - 1.5) * 0.0555, -0.0818, -0.4905, -0.1, 0, 0, () => {
    k.sign(label, 0.046, 0.0115, LIT[color], name, { size: 0.68 });
    metal(k, BRIGHT, () => k.at(0, 0, 0.0036, () => k.prism(eight(0.0535, 0.019, 0.0036), 0.016, any, 0.0009, { holes: [eight(0.0466, 0.0121, 0.0016)] })));
  }));
  // ---- the sight: a ring in three parts, light between them
  k.at(...EYE, erx, ery, 0, () => {
    k.scopeScreen(0.098, true);
    metal(k, BRIGHT, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0.0495, 0.001], [0.0515, 0.0045], [0.0545, 0.005], [0.0565, 0.002], [0.0568, -0.012]], any, { seg: 56, sharp: 0.3 })));
    metal(k, DARK, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0.056, 0.0005], [0.062, 0.0005], [0.062, -0.014], [0.05, -0.024], [0, -0.026]], any, { seg: 56, sharp: 0.3 })));
    for (let i = 0; i < 3; i++) {
      const a = HALF + i * (TURN / 3),
        n = 10,
        half = 0.86,
        out = Array.from({ length: n + 1 }, (_, j) => { const b = a - half + (2 * half * j) / n, r = 0.0715 + 0.0045 * Math.cos((b - a) * 1.6); return [Math.cos(b) * r, Math.sin(b) * r]; }),
        inn = Array.from({ length: n + 1 }, (_, j) => { const b = a + half - (2 * half * j) / n; return [Math.cos(b) * 0.0592, Math.sin(b) * 0.0592]; });
      metal(k, SHELL, () => k.at(0, 0, 0.007, () => k.prism([...out, ...inn], 0.022, any, 0.0022)));
      k.at(0, 0, 0.003, () => arc(k, 0.0605, 0.0635, a + half + 0.045, a + TURN / 3 - half - 0.045, BLUE, 'panel', { level: 1.5 }));
      k.at(Math.cos(a) * 0.0665, Math.sin(a) * 0.0665, 0.0075, () => k.lamp(0.0042, 0.0042, 0.001, BLUE, 'panel', { round: true, level: 1.4 }));
    }
  });
  glow.push([...plus(EYE, turned([0, 0, 0.03], erx, ery)), 0.0004]);
  // ---- what stands in the air over the dishes
  k.both(e => k.at(...pod(e, [0, 0, 0]), POD[0], -e * POD[1], 0, () => {
    // its rim, its lens, and the light round it
    metal(k, BRIGHT, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0.0835, -0.004], [0.0855, 0.005], [0.091, 0.0085], [0.0975, 0.006], [0.1, -0.004], [0.0995, -0.018]], any, { seg: 64, sharp: 0.2 })));
    metal(k, DARK, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0, -0.015], [0.05, -0.0135], [0.074, -0.0095], [0.0845, -0.002]], any, { seg: 48, sharp: 0.2 })));
    k.at(0, 0, -0.0105, () => {
      metal(k, BRIGHT, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0.03, -0.012], [0.029, -0.003], [0.024, 0], [0.018, -0.0012]], any, { seg: 32, sharp: 0.3 })));
      drop(k, 0.026, 0.026, 0x16305a, 'panel', { level: 0.3, high: 0.3, seg: 24 });
    });
    glow.push([...pod(e, [0, 0, 0.03]), 0.0016]);
    k.at(0, 0, 0.006, () => {
      if (e < 0) {
        [['shield', LIT.cool], ['hullLeft', LIT.good], ['thrust', LIT.on], ['heatNow', LIT.bad]].forEach(([n, h], i) => arc(k, 0.0665 - i * 0.0085, 0.0692 - i * 0.0085, HALF + 2.35, HALF - 2.35, h, n, { n: 24, gap: 0.028 + i * 0.006, level: 0.95, steps: 2 }));
        [['shield', LIT.cool, -0.019], ['shieldLow', LIT.bad, 0], ['ion', LIT.cool, 0.019]].forEach(([n, h, x]) => k.at(x, -0.056 - Math.abs(x) * -0.35, 0.002, () => arc(k, 0, 0.0065, 0, TURN, h, n, { steps: 4, gap: 0, level: 1.3 })));
      } else {
        for (let i = 0; i < 6; i++) {
          // (a shot aboard: a blade of light with a hairline before and behind it)
          const a = HALF + 0.5236 - i * 1.0472;
          arc(k, 0.0535, 0.059, a + 0.4, a - 0.4, LIT.good, 'arm' + (i + 1), { steps: 6, level: 0.9 });
          arc(k, 0.0665, 0.0678, a + 0.46, a - 0.46, LIT.good, 'arm' + (i + 1), { steps: 6, level: 1 });
          arc(k, 0.0465, 0.0476, a + 0.3, a - 0.3, LIT.good, 'arm' + (i + 1), { steps: 4, level: 1 });
        }
        [['hull', LIT.bad], ['fire', LIT.bad], ['power', LIT.good]].forEach(([n, h], i) => k.at(Math.cos(HALF + i * 2.094) * 0.019, Math.sin(HALF + i * 2.094) * 0.019, 0.002, () => arc(k, 0, 0.0072, HALF, HALF + TURN, h, n, { steps: 3, gap: 0, level: 1 })));
      }
      // (hairlines that hold it together)
      arc(k, 0.0785, 0.0792, 0, TURN, BLUE, 'panel', { steps: 48, gap: 0, level: 0.7 });
      arc(k, e < 0 ? 0.0305 : 0.0365, e < 0 ? 0.0311 : 0.0371, 0, TURN, BLUE, 'panel', { steps: 32, gap: 0, level: 0.7 });
    });
  }));
  // ---- what moves: two grips on their stalks, a disc at the end of each
  const hand = e => {
    const m = p => [p[0] * e, p[1], p[2]];
    metal(k, SHELL, () => limb(k, [[0.47, -0.44, -0.42], [0.42, -0.43, -0.39], [0.365, -0.4, -0.375], [0.345, -0.375, -0.37]].map(m), [0.042, 0.032, 0.026, 0.028], any, { seg: 16, close: 'roll' }));
    k.at(e * 0.335, -0.355, -0.365, -0.5, 0, e * 0.42, () => {
      const L = [0, 0.022, 0.044, 0.066, 0.088, 0.1];
      cord(k, L.map(y => [0, y - 0.012, 0]), [0.021, 0.0235, 0.024, 0.0235, 0.022, 0.021], alloy(0x3c3c48, { rough: 0.6 }), { sinew: true, seg: 20, steps: 3, close: 'roll' });
      metal(k, BRIGHT, () => k.at(0, 0.094, 0, () => k.lathe([[0.02, -0.006], [0.0285, -0.004], [0.031, 0.002], [0.029, 0.008], [0.021, 0.0105], [0.0195, 0.008], [0.015, 0.0075], [0, 0.0085]], any, { seg: 36, sharp: 0.3 })));
      metal(k, BRIGHT, () => k.at(0, -0.018, 0, () => k.lathe([[0.022, -0.01], [0.029, -0.007], [0.03, 0], [0.026, 0.005], [0.02, 0.006]], any, { seg: 36, sharp: 0.3 })));
      k.at(0, 0.1035, 0, -HALF, 0, 0, () => k.lamp(0.012, 0.012, 0.002, e > 0 ? LIT.bad : LIT.good, e > 0 ? 'panel' : 'boost', { round: true, level: 1.2 }));
      // the guard over his knuckles
      metal(k, SHELL, () => limb(k, [[0, -0.02, -0.015], [0, -0.004, -0.05], [0, 0.045, -0.064], [0, 0.092, -0.048], [0, 0.112, -0.02]], [0.014, 0.017, 0.018, 0.015, 0.008], any, { seg: 14, flat: 0.45, to: [0, 0.045, 0], close: 'roll' }));
    });
  };
  k.mover('stick', [0.4, -0.45, -0.38], () => hand(1));
  k.mover('throttle', [-0.4, -0.45, -0.38], () => hand(-1));
  // ---- behind him: the core that lifts it, in a ring
  k.at(0, 0.02, 0.36, 0, Math.PI, 0, () => {
    metal(k, BRIGHT, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0.2, -0.05], [0.195, 0.012], [0.17, 0.03], [0.14, 0.026], [0.128, 0.004], [0.126, -0.01]], any, { seg: 40, sharp: 0.3 })));
    k.at(0, 0, -0.004, () => drop(k, 0.25, 0.25, 0x6f7cff, 'power', { level: 0.6, high: 0.16, seg: 32 }));
  });
  glow.push([0, 0.02, 0.26, 0.004]);

  // ================ glass, and the craft outside: the beak below, a gun each side of it, and the wings
  k.both(e => {
    const n = 5;
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) {
      const at = (u, v) => { const q = WA - 19.5 + (39 * v) / 4; return wallAt(-WB - 0.245 + (0.49 * u) / n, e > 0 ? q : 180 - q, 1.03); };
      k.pane(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
    }
  });
  for (let i = 0; i < 18; i++) k.pane(mouth(i * 20, 1.0, -1.015), mouth(i * 20 + 20, 1.0, -1.015), [0, 0.015, -1.06], [0, 0.015, -1.06]);
  k.outer(() => {
    const VIOLET = alloy(0x4b3786, { polish: 0.7, rough: 0.3 }),
      DEEP = alloy(0x2c2250, { polish: 0.4, chased: 0.6 }),
      h = new Clay({ most: 0.01 }),
      m = (e, p) => [p[0] * e, p[1], p[2]];
    h.rope([[0, -0.86, 0.2], [0, -0.83, -0.7], [0, -0.78, -1.5], [0, -0.8, -2.0]], [0.42, 0.4, 0.26, 0.1], VIOLET, { k: 0.1 });
    k.both(e => {
      h.rope([[0.42, -0.75, -0.9], [0.46, -0.78, -2.2], [0.44, -0.86, -3.6]].map(p => m(e, p)), [0.16, 0.13, 0.055], VIOLET, { k: 0.05 });
      h.rope([[0.44, -0.86, -3.4], [0.44, -0.87, -4.3]].map(p => m(e, p)), [0.05, 0.045], DEEP, { k: 0.02 });
      h.rope([[0.8, -0.45, 0.8], [1.9, -0.18, 1.0], [3.2, -0.42, 1.4], [4.3, -0.95, 1.6]].map(p => m(e, p)), [0.32, 0.24, 0.19, 0.12], VIOLET, { k: 0.06 });
      h.rope([[4.2, -0.9, 2.6], [4.35, -1.0, 1.6], [4.3, -1.05, 0.6]].map(p => m(e, p)), [0.1, 0.17, 0.05], DEEP, { k: 0.06 });
    });
    skin(k, h, around({ across: [-130, [130, 1.9]], up: [-52, [2, 1.7]], from: 1.12, to: 5.4, out: 0.036, wrap: false }));
  });
  k.light = () => {
    lightGrown(k, glow);
    unseen(k.inside);
  };
}
