// The Covenant's cabins, cast in one piece (sfcabinsclay.js) and then cut, chased and polished: metal near to black in large
// calm curves, deep narrow grooves with a thin line of light in them, padding of small hexagons let into it. What a pilot of
// another people would read off gauges stands here as light in the air over a dish.

import { limb, smooth, strip } from './sfcabinparts.js';
import { Clay, GROWN, around, drop, matter, rounded, skin, sweep, tile, unseen } from './sfcabinsclay.js';
import { paint } from './sfcockpitkit.js';
import { LAMP, SHEET } from './sfcockpitlook.js';
import { lightGrown } from './sfcockpitgrown.js';

const D = Math.PI / 180,
  TURN = Math.PI * 2,
  HALF = Math.PI / 2,
  lerp = (a, b, t) => a + (b - a) * t,
  plus = (a, b) => a.map((v, i) => v + b[i]),
  lin = hex => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map(v => (v / 255) ** 2.2);
export const turned = (p, rx, ry) => {
  // (a place in the frame Kit.at makes with these two turns)
  const [x, y0, z0] = p,
    y = y0 * Math.cos(rx) - z0 * Math.sin(rx),
    z = y0 * Math.sin(rx) + z0 * Math.cos(rx);
  return [x * Math.cos(ry) + z * Math.sin(ry), y, z * Math.cos(ry) - x * Math.sin(ry)];
};
export const any = paint(0x808080, 0.5);

// Parts of the kit made by `fn`, of the metal `m`: their edges are what hands have polished.
export function metal(k, m, fn) {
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
export const alloy = (hex, { polish = 0, pad = 0, chased = 0, rough = 0.42 } = {}) => matter(hex, { bone: polish, flesh: pad, clear: chased, rough });
export const COVENANT = (shell, dark, bright) => ({
  SHELL: alloy(shell),
  DARK: alloy(dark, { rough: 0.5 }),
  BRIGHT: alloy(bright, { polish: 1, rough: 0.3 }),
  PLATE: alloy(shell, { chased: 1, rough: 0.4 }),
  PAD: alloy(0x1c1c22, { pad: 1, rough: 0.62 })
});

// A part of a ring that hangs in the air: from `r0` out to `r1`, from the angle `a0` to `a1`, lit as the lamp `name` is.
// `n`: in so many pieces that light one after the other.
export function arc(k, r0, r1, a0, a1, hex, name, { n = 1, gap = 0.03, level = 2, steps = 3 } = {}) {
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
export const eight = (w, h, c) => [[w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c], [-w / 2 + c, -h / 2]];

// ---------------------------------------------------------------- the Banshee

// One rider, lying down, shut in a shell like a beetle's wing case: `HULL` is its inside, [z, half its width, top, bottom, how
// square]. No seat, no floor, no stick: a cradle takes his chest, two grips stand where his hands fall.
const HULL = [[-1.02, 0.52, 0.43, -0.4, 2.7], [-0.78, 0.62, 0.52, -0.5, 2.5], [-0.42, 0.7, 0.58, -0.58, 2.4], [0.02, 0.72, 0.58, -0.62, 2.4], [0.4, 0.6, 0.48, -0.55, 2.3]];
function hullAt(z) {
  z = Math.max(HULL[0][0], Math.min(HULL[4][0], z));
  let i = 0;
  while (i < 3 && z > HULL[i + 1][0]) i++;
  // (a curve through its rows, not a kink at each)
  const [p, a, b, n] = [HULL[Math.max(0, i - 1)], HULL[i], HULL[i + 1], HULL[Math.min(4, i + 2)]],
    d = b[0] - a[0],
    t = (z - a[0]) / d,
    s = 1 - t,
    A = (1 + 2 * t) * s * s,
    B = t * t * (3 - 2 * t),
    C = (t * s * s * d) / (b[0] - p[0]),
    E = (t * t * s * d) / (n[0] - a[0]);
  return a.map((v, q) => (q ? v * A + b[q] * B + (b[q] - p[q]) * C - (n[q] - v) * E : z));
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
const LAST = [9e9, 0, 0, 0];
function deep(x, y, z) {
  if (LAST[0] === x && LAST[1] === y && LAST[2] === z) return LAST[3];
  LAST[0] = x;
  LAST[1] = y;
  LAST[2] = z;
  return (LAST[3] = depth(x, y, z));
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

// What every one of these cabins is worked with. `M`: its metals; `hue`: its light; `glow`: where that is written down for lightGrown.
export function tools(k, c, M, hue, glow) {
  // a line of light, and what it gives the metal beside it
  const line = (path, h = 0.003, { name = 'panel', level = 1.3, strong = 0.0011, off = 0.02 } = {}) => {
    strip(k, path, h, hue, { name, level });
    const S = smooth(path, 4);
    let far = 9;
    S.forEach((p, i) => {
      if (i) far += Math.hypot(...p.map((v, q) => v - S[i - 1][q]));
      if (far < 0.07) return;
      far = 0;
      const l = Math.hypot(...p);
      glow.push([...p.map(v => (v * (l - off)) / l), strong * 1.8]);
    });
  };
  const onto = (dir, fn, from = [0, 0, 0]) => {
    // (where a line of sight meets the metal, facing as that does)
    const q = c.hit(from, dir);
    if (!q) return;
    const [at, n] = q;
    k.at(...at, 0, Math.atan2(n[0], n[2]), 0, () => k.at(0, 0, 0, -Math.asin(n[1]), 0, 0, fn));
  };
  const stud = (r = 0.011) => metal(k, M.BRIGHT, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[r * 1.55, -0.003], [r * 1.5, 0.0012], [r * 1.3, 0.0022], [r * 1.12, 0.0006], [r * 1.02, 0.0004], [r * 0.96, 0.0026], [r * 0.6, 0.0034], [0, 0.0036]], any, { seg: 24, sharp: 0.3 })));
  return { line, onto, stud };
}
// The edge of a plate of `m` that stands `h` high: the corner rubbed bright.
export const edged = (M, m, h, b = 0.0035, rub = M.BRIGHT) => [[0, -0.004, M.DARK], [0, h - b, m], [b * 0.35, h - b * 0.3, rub], [b, h, rub], [b * 2.2, h, m]];
// The hollows behind the three screens; and, last of all, everything out of the way that lies between him and each of them.
export function bays(c, DARK) {
  for (const [x, y, z, ry, bay] of BAYS) c.block(plus([x, y, z], turned([0, -0.002, -0.028], TILT, ry)), [WIDE(bay) / 2 + 0.008, TALL / 2 + 0.013, 0.03], 0.012, DARK, { k: 0.004, cut: true, rx: TILT, ry });
}
export function clear(c, DARK) {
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
}
// Each screen stands in the air of its hollow in a thin rim, thrown up from a slim plate under it.
export function screens(k, { SHELL, BRIGHT }, hue) {
  for (const [x, y, z, ry, bay] of BAYS) k.at(x, y, z, TILT, ry, 0, () => {
    const w = WIDE(bay),
      h = TALL;
    metal(k, BRIGHT, () => k.at(0, 0, 0.002, () => k.prism(eight(w + 0.0105, h + 0.0105, 0.0062), 0.012, any, 0.0012, { holes: [eight(w + 0.001, h + 0.001, 0.0035)] })));
    metal(k, SHELL, () => {
      k.at(0, -h / 2 - 0.0092, 0.004, () => k.prism([[-0.05, -0.0045], [0.05, -0.0045], [0.042, 0.0045], [-0.042, 0.0045]], 0.016, any, 0.0014));
      // (the arm it stands on, out of the metal behind)
      k.at(0, -h / 2 + 0.004, -0.03, () => k.box(0.036, 0.016, 0.05, any, 0.003));
    });
    k.at(0, -h / 2 - 0.0092, 0.0066, () => k.lamp(0.07, 0.0022, 0.003, hue, 'panel', { level: 1.6 }));
    k.screen(bay);
  });
}
// The warnings, let into the brow over the screens; `rim`: the outline of the frame round each.
export function warnings(k, { BRIGHT }, LIT, rim = eight(0.0535, 0.019, 0.0036)) {
  const SAY = [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat'], ['GUNS OUT', 'bad', 'gunsLocked']];
  k.said = SAY.map(q => q[2]);
  SAY.forEach(([label, color, name], i) => k.at((i - 1.5) * 0.0555, -0.0818, -0.4905, -0.1, 0, 0, () => {
    k.sign(label, 0.046, 0.0115, LIT[color], name, { size: 0.68 });
    metal(k, BRIGHT, () => k.at(0, 0, 0.0036, () => k.prism(rim, 0.016, any, 0.0009, { holes: [eight(0.0466, 0.0121, 0.0016)] })));
  }));
}

export function banshee(k) {
  const M = COVENANT(0x3a384b, 0x1c1b25, 0x6d6976),
    { SHELL, DARK, BRIGHT, PLATE, PAD } = M,
    BLUE = 0x5aa8ff,
    LIT = { on: 0xa58cff, good: 0x86e6e8, cool: 0x5c9cff, bad: 0xff4a7c },
    glow = [],
    c = new Clay({ most: 0.004 });
  const { line, onto, stud } = tools(k, c, M, BLUE, glow);
  // ---- the shell: open ahead, shut behind him
  c.form((x, y, z) => { const e = deep(x, y, z); return Math.max(e, -e - 0.07, -1.0 - z); }, SHELL, { k: 0.001 });
  c.form((x, y, z) => Math.max(0.4 - z, -deep(x, y, z) - 0.07), DARK, { k: 0.12 });
  c.form((x, y, z) => Math.max(y + 0.48, -0.96 - z, -deep(x, y, z) - 0.07), DARK, { k: 0.06 });
  // a window each side of his head
  const [WA, WB] = [32, 0.69];
  k.both(e => {
    c.form((x, y, z) => {
      const q = Math.atan2(y - 0.02, x * e) / D,
        a = Math.abs(q - WA) * 0.0112 - 0.222 + 0.07,
        b = Math.abs(z + WB) - 0.247 + 0.07;
      return Math.max(Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(0, Math.max(a, b)) - 0.07, Math.abs(deep(x, y, z)) - 0.12);
    }, null, { k: 0.02, cut: true, at: wallAt(-WB, e > 0 ? WA : 180 - WA), r: 0.42 });
  });
  const mouth = (a, out, z = -0.985) => wallAt(z, a, out);
  // ---- a shoulder each side: one long curve from the mouth to his hips, its top grooved
  const SHO = [[0.5, -0.2, -0.97], [0.62, -0.215, -0.72], [0.69, -0.235, -0.36], [0.7, -0.245, 0.04], [0.6, -0.26, 0.38]],
    GROOVE = [[0.44, -0.135, -0.88], [0.55, -0.132, -0.68], [0.605, -0.137, -0.36], [0.61, -0.145, 0.02], [0.54, -0.16, 0.3]];
  k.both(e => {
    const m = p => [p[0] * e, p[1], p[2]];
    c.rope(SHO.map(m), [0.06, 0.085, 0.105, 0.11, 0.1], SHELL, { k: 0.035 });
    c.rope(GROOVE.map(p => m([p[0], p[1] - 0.004, p[2]])), 0.0115, DARK, { k: 0.007, cut: true });
    // the roll he leans on, let into it
    metal(k, PAD, () => limb(k, [[0.54, -0.36, -0.68], [0.53, -0.345, -0.62], [0.535, -0.345, -0.4], [0.545, -0.35, 0], [0.49, -0.36, 0.3]].map(m), [0.02, 0.05, 0.068, 0.075, 0.06], any, { seg: 36, steps: 6, close: 'roll' }));
    c.rope([[0.46, -0.47, -0.8], [0.47, -0.46, -0.4], [0.48, -0.46, 0.1]].map(m), [0.06, 0.07, 0.07], DARK, { k: 0.05 });
  });
  // ---- what carries the screens: a brow over them, and a hollow behind each
  c.block([0, -0.18, -0.645], [0.3, 0.1, 0.055], 0.045, SHELL, { k: 0.05 });
  k.both(e => c.rope([[0.24, -0.16, -0.62], [0.36, -0.165, -0.625], [0.5, -0.19, -0.66], [0.6, -0.22, -0.72]].map(p => [p[0] * e, p[1], p[2]]), [0.085, 0.07, 0.062, 0.07], SHELL, { k: 0.05 }));
  c.rope([[-0.34, -0.104, -0.58], [-0.24, -0.09, -0.552], [-0.1, -0.0835, -0.54], [0, -0.0828, -0.539], [0.1, -0.0835, -0.54], [0.24, -0.09, -0.552], [0.34, -0.104, -0.58]], 0.011, SHELL, { k: 0.02 });
  c.block([0, -0.36, -0.68], [0.36, 0.14, 0.06], 0.03, DARK, { k: 0.05 });
  bays(c, DARK);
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
  c.egg([0, -0.4, 0.16], [0.24, 0.07, 0.22], PAD, { k: 0.02 });
  // ---- last, what must stay clear: the sight's disc, and all that lies between him and each screen
  const EYE = [-0.292, -0.026, -0.5],
    [erx, ery] = [-0.06, 0.48];
  c.rope([[-0.3, -0.13, -0.6], [-0.285, -0.085, -0.575], plus(EYE, turned([0, -0.02, -0.04], erx, ery))], [0.04, 0.027, 0.03], SHELL, { k: 0.02 });
  clear(c, DARK);
  // (what is worked finer than this is laid on it below, piece by piece)
  skin(k, c, around({ out: 0.022 }));

  // ================ what is finer than the net
  // ---- the wall's plates. A place on it: `z` along, `v` metres round from the right, `h` in from it
  const RR = 0.65,
    wall = e => (z, v, h) => {
      const a = v / (D * RR),
        p = wallAt(z, a),
        [u, w] = [wallAt(z, a + 0.5), wallAt(z, a - 0.5)],
        d = [u[0] - w[0], u[1] - w[1]],
        l = Math.hypot(...d);
      return [e * (p[0] - (d[1] / l) * h), p[1] + (d[0] / l) * h, z];
    },
    EDGE = (m, h, b) => edged(M, m, h, b);
  k.both(e => {
    const on = wall(e),
      lean = a => 0.0022 * (a - 4);
    // [from, to, lower, upper, how many bands lie on it, what of]: each one a slab with rounded corners, long bands on it
    for (const [z0, z1, a0, a1, m, bands] of [
      [-0.835, -0.44, -13, 8, SHELL, [0.3, 0.7]],
      [-0.42, -0.06, -13, 19.5, SHELL, [0.22, 0.5, 0.28]],
      [-0.045, 0.34, -13, 19.5, SHELL, [0.6, 0.4]],
      [-0.42, -0.06, 21.5, 53, SHELL, [0.34, 0.66]],
      [-0.045, 0.34, 21.5, 53, SHELL, [0.25, 0.5, 0.25]],
      [-0.835, -0.36, 57, 79.5, SHELL, [0.62, 0.38]],
      [-0.345, 0.0, 56, 79.5, SHELL, [0.3, 0.7]],
      [0.015, 0.36, 56, 79.5, SHELL, [1]]
    ]) {
      const V = a => a * D * RR,
        q = (a, z) => [z + (a1 < 55 ? lean(a) : 0), V(a)],
        out = [q(a0, z0), q(a0, z1), q(a1, z1), q(a1, z0)];
      tile(k, on, rounded(out, 0.03), EDGE(m, 0.012), { rings: 3 });
      let from = a0 + 1.7;
      bands.forEach((f, i) => {
        const to = from + (a1 - a0 - 3.4) * f - (i < bands.length - 1 ? 0.55 : 0),
          cut = 0.05 * ((i * 3 + bands.length) % 3);
        tile(k, on, rounded([q(from, z0 + 0.018), q(from, z1 - 0.018 - cut), q(to, z1 - 0.018 - cut), q(to, z0 + 0.018)], Math.min(0.018, V(to - from) * 0.42)), [[0, 0.007, DARK], [0, 0.0138, m], [0.0009, 0.0147, BRIGHT], [0.0018, 0.015, i % 2 ? PLATE : m], [0.004, 0.015, i % 2 ? PLATE : m]], { rings: 2 });
        from = to + 0.55;
      });
    }
    // light in the seam under the long ones, where the wall meets his shoulder's plates
    const seam = [[-0.4, 20.5], [-0.25, 20.5], [-0.1, 20.5], [0.06, 20.5], [0.24, 20.5]].map(([z, a]) => on(z + lean(a), a * D * RR, 0.004));
    line(e > 0 ? seam.reverse() : seam, 0.0042, { off: 0.02 });
    const o = [-0.9, -0.62, -0.34, -0.06, 0.2, 0.33].map(z => on(z, 81.6 * D * RR, 0.006));
    line(e > 0 ? o : o.reverse(), 0.0036, { off: 0.02, strong: 0.0008 });
    // ---- the frame of the window at his side
    const p = 0.36,
      s = v => Math.sign(v) * Math.abs(v) ** p;
    sweep(k, 96, i => {
      const t = (i / 96) * TURN;
      return [[0.05, 0, SHELL], [0.049, 0.01, SHELL], [0.0455, 0.0155, BRIGHT], [0.041, 0.017, SHELL], [0.025, 0.018, SHELL], [0.0235, 0.0165, DARK], [0.0215, 0.0165, DARK], [0.02, 0.018, SHELL], [0.007, 0.018, SHELL], [0.0025, 0.0155, BRIGHT], [0, 0.01, BRIGHT], [-0.001, -0.004, DARK], [-0.001, -0.04, DARK], [0, -0.085, DARK], [0.03, -0.1, DARK]].map(([g, h, m]) => {
        const a = WA + s(Math.sin(t)) * (18.5 + g * 80),
          z = -WB + s(Math.cos(t)) * (0.232 + g);
        return [...on(z, a * D * RR, h), m];
      });
    });
  });
  // ---- its mouth: a lip in two steps, with a groove between them and light in it
  sweep(k, 120, i => [[-0.85, -0.002, SHELL], [-0.853, 0.014, SHELL], [-0.857, 0.019, BRIGHT], [-0.863, 0.021, SHELL], [-0.905, 0.024, SHELL], [-0.911, 0.0225, BRIGHT], [-0.914, 0.018, SHELL], [-0.915, 0.007, DARK], [-0.935, 0.007, DARK], [-0.936, 0.027, SHELL], [-0.939, 0.0325, BRIGHT], [-0.945, 0.0355, BRIGHT], [-0.952, 0.0365, SHELL], [-0.985, 0.0365, SHELL], [-0.997, 0.033, BRIGHT], [-1.004, 0.025, BRIGHT], [-1.008, 0.01, SHELL], [-1.01, -0.03, DARK], [-1.005, -0.08, DARK]].map(([z, h, m]) => [...wall(1)(z, i * 3 * D * RR, h), m]));
  line(Array.from({ length: 58 }, (_, i) => wall(1)(-0.933, (174 - i * 3) * D * RR, 0.0165)), 0.0055, { level: 1.4, strong: 0.0011 });
  // ---- the bulkhead behind him: a hoop where it meets the shell, a slab each side of the core, light at the hoop's foot
  sweep(k, 100, i => [[0.285, -0.002, SHELL], [0.288, 0.024, SHELL], [0.294, 0.031, BRIGHT], [0.302, 0.034, SHELL], [0.338, 0.036, SHELL], [0.346, 0.033, BRIGHT], [0.351, 0.027, SHELL], [0.352, 0.012, DARK], [0.43, 0.01, DARK]].map(([z, h, m]) => [...wall(1)(z, i * 3.6 * D * RR, h), m]));
  k.both(e => {
    const on = (u, v, h) => [e * u, v, 0.375 - h],
      face = () => [0, 0, -1];
    tile(k, on, rounded([[0.215, -0.3], [0.5, -0.24], [0.52, 0.2], [0.36, 0.36], [0.215, 0.36]], 0.035), [[0, -0.02, DARK], [0, 0.0185, SHELL], [0.0012, 0.021, BRIGHT], [0.0035, 0.022, BRIGHT], [0.0075, 0.022, SHELL]], { rings: 3, face });
    for (const [a, b, m] of [[-0.2, -0.03, PLATE], [-0.02, 0.15, SHELL], [0.16, 0.29, PLATE]]) tile(k, on, rounded([[0.24, a - 0.01], [0.465, a + 0.02], [b > 0.2 ? 0.4 : 0.475, b], [0.24, b]], 0.016), [[0, 0.015, DARK], [0, 0.0238, m], [0.0009, 0.0247, BRIGHT], [0.0018, 0.025, m], [0.004, 0.025, m]], { rings: 2, face });
    const l = [-30, -10, 10, 30, 50].map(a => { const p = wall(e)(0.356, a * D * RR, 0.0165); return p; });
    line(e > 0 ? l.reverse() : l, 0.0036, { off: 0.02, strong: 0.0008 });
  });
  // ---- the cradle: a dish of metal, pads laid on it, a polished rod down its middle
  const FLOOR = (x, z, h) => [x, -0.452 + 0.55 * x * x + 0.05 * Math.max(0, -z - 0.6) + h, z],
    up = () => [0, 1, 0],
    pad = (C, h = 0.02, r = 0.024) => tile(k, FLOOR, rounded(C, r, 0.05, 5), [[0, 0.001, PAD], [0.0004, h * 0.45, PAD], [0.003, h * 0.75, PAD], [0.008, h * 0.93, PAD], [0.016, h, PAD]], { rings: 2, dome: 0.003, face: up });
  tile(k, FLOOR, rounded([[-0.4, 0.24], [0.4, 0.24], [0.42, -0.5], [0.26, -0.83], [-0.26, -0.83], [-0.42, -0.5]], 0.09, 0.05, 5), [[-0.004, -0.05, DARK], [0, -0.008, SHELL], [0.003, -0.002, BRIGHT], [0.008, 0, BRIGHT], [0.014, 0, SHELL]], { rings: 5, face: up });
  pad([[-0.066, 0.04], [0.066, 0.04], [0.058, -0.42], [0.05, -0.78], [-0.05, -0.78], [-0.058, -0.42]], 0.042, 0.04);
  tile(k, FLOOR, rounded([[-0.026, 0.0], [0.026, 0.0], [0.022, -0.74], [-0.022, -0.74]], 0.02, 0.06, 5), [[0, 0.03, DARK], [0, 0.0445, SHELL], [0.0012, 0.0468, BRIGHT], [0.003, 0.0475, BRIGHT], [0.0055, 0.0468, DARK], [0.0075, 0.0435, DARK]], { rings: 2, face: up });
  metal(k, BRIGHT, () => limb(k, [-0.715, -0.7, -0.45, -0.2, -0.035, -0.02].map(z => FLOOR(0, z, 0.052)), [0.006, 0.0115, 0.0125, 0.0125, 0.0115, 0.006], any, { seg: 16, steps: 3, close: 'roll' }));
  k.both(e => {
    for (const C of [
      [[0.078, -0.78], [0.165, -0.745], [0.178, -0.62], [0.08, -0.62]],
      [[0.081, -0.605], [0.179, -0.605], [0.187, -0.43], [0.083, -0.43]],
      [[0.084, -0.415], [0.188, -0.415], [0.193, -0.225], [0.087, -0.225]],
      [[0.088, -0.21], [0.194, -0.21], [0.197, 0.0], [0.09, 0.0]],
      [[0.186, -0.725], [0.262, -0.655], [0.3, -0.545], [0.199, -0.53]],
      [[0.2, -0.515], [0.304, -0.53], [0.325, -0.3], [0.21, -0.3]],
      [[0.211, -0.285], [0.326, -0.285], [0.333, -0.05], [0.216, -0.05]]
    ]) pad(C.map(([x, z]) => [x * e, z]));
  });
  k.both(e => {
    const g = GROOVE.map(p => [p[0] * e, p[1] - 0.008, p[2]]);
    line(e > 0 ? g.slice().reverse() : g, 0.0045, { off: 0.012, strong: 0.0009 });
    for (const [a, u] of [[47, -13.5], [63, -11.5], [80, -11], [100, -12]]) onto([Math.sin(a * D * e), Math.tan(u * D), -Math.cos(a * D)], () => stud(0.0105));
    for (const [a, u] of [[52, 28], [104, 33]]) onto([Math.sin(a * D * e), Math.tan(u * D), -Math.cos(a * D)], () => stud(0.008));
  });
  // ---- the edge of the brow, right across: one worked hood, its ends sunk in the shell
  const BROW = smooth([[-0.5, -0.17, -0.6], [-0.42, -0.126, -0.575], [-0.34, -0.106, -0.55], [-0.24, -0.094, -0.522], [-0.1, -0.0875, -0.51], [0, -0.0868, -0.509], [0.1, -0.0875, -0.51], [0.24, -0.094, -0.522], [0.34, -0.106, -0.55], [0.42, -0.126, -0.575], [0.5, -0.17, -0.6]], 6);
  sweep(k, BROW.length, i => { const [x, y, z] = BROW[i], q = Math.max(0, Math.min(1, (Math.abs(x) - 0.24) / 0.02)) * 0.028; return [[-0.004, -0.1, SHELL], [0.009, -0.05, SHELL], [0.0155, -0.016, SHELL], [0.0165, -0.004, SHELL], [0.0155, 0.0015, BRIGHT], [0.0125, 0.0045, BRIGHT], [0.008, 0.0058, SHELL], [-0.004, 0.0058, SHELL], [-0.0062 - q * 0.9, 0.0052, SHELL], [-0.0078 - q, 0.0035, BRIGHT], [-0.0088 - q, 0.001, DARK], [-0.0088 - q, -0.05, DARK]].map(([u, w, m]) => [x, y + u, z + w, m]); }, { closed: false, face: () => [0, 0.6, 1] });
  // ---- the screens: each stands in the air of its hollow in a thin rim, thrown up from a slim plate under it
  screens(k, M, BLUE);
  glow.push([-0.163, -0.236, -0.51, 0.0006], [0, -0.236, -0.515, 0.0006], [0.163, -0.236, -0.51, 0.0006]);
  line([-0.24, -0.12, 0, 0.12, 0.24].map(x => [x, -0.262, -0.641]), 0.006, { strong: 0.0014, off: 0.06 });
  // the warnings, let into the brow
  warnings(k, M, LIT);
  // ---- the sight: a ring in three parts, light between them
  k.at(...EYE, erx, ery, 0, () => {
    k.scopeScreen(0.098, true);
    metal(k, BRIGHT, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0.0495, 0.001], [0.0515, 0.0045], [0.0545, 0.005], [0.0565, 0.002], [0.0568, -0.012]].reverse(), any, { seg: 56, sharp: 0.3 })));
    metal(k, DARK, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0.056, 0.0005], [0.062, 0.0005], [0.062, -0.014], [0.05, -0.024], [0, -0.026]].reverse(), any, { seg: 56, sharp: 0.3 })));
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
    metal(k, BRIGHT, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0.0835, -0.004], [0.0855, 0.005], [0.091, 0.0085], [0.0975, 0.006], [0.1, -0.004], [0.0995, -0.018]].reverse(), any, { seg: 64, sharp: 0.2 })));
    metal(k, DARK, () => k.at(0, 0, 0, HALF, 0, 0, () => k.lathe([[0, -0.015], [0.05, -0.0135], [0.074, -0.0095], [0.0845, -0.002]].reverse(), any, { seg: 48, sharp: 0.2 })));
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
    // (an arm out of the shell, a ball on its end, and on that the grip, all on one line)
    metal(k, SHELL, () => limb(k, [[0.53, -0.53, -0.33], [0.44, -0.47, -0.325], [0.378, -0.42, -0.332], [0.348, -0.381, -0.352]].map(p => [p[0] * e, p[1], p[2]]), [0.05, 0.034, 0.024, 0.0215], any, { seg: 20, steps: 6, close: 'roll' }));
    k.at(e * 0.335, -0.355, -0.365, -0.5, 0, e * 0.42, () => {
      const turn = (m, pts) => metal(k, m, () => k.lathe(pts, any, { seg: 40, sharp: 0.3 }));
      k.at(0, -0.03, 0, () => metal(k, BRIGHT, () => k.ball(0.0265, any, { seg: 24 })));
      turn(SHELL, [[0.0205, -0.021], [0.0275, -0.017], [0.0295, -0.008], [0.0285, 0.0], [0.0245, 0.004]]);
      turn(PAD, [[0.0243, 0.003], [0.0238, 0.012], [0.0252, 0.032], [0.0262, 0.052], [0.0248, 0.074], [0.0225, 0.09]]);
      for (const y of [0.006, 0.0875]) turn(BRIGHT, [[0.022, y - 0.0025], [0.0262, y - 0.0015], [0.0262, y + 0.0015], [0.022, y + 0.0025]]);
      turn(SHELL, [[0.0225, 0.089], [0.0262, 0.0925], [0.0272, 0.0985], [0.0255, 0.1045], [0.0195, 0.108], [0.013, 0.1075], [0, 0.1075]]);
      k.at(0, 0.1075, 0, -HALF, 0, 0, () => k.lamp(0.015, 0.015, 0.0025, e > 0 ? LIT.bad : LIT.good, e > 0 ? 'panel' : 'boost', { round: true, level: 1.1 }));
      // (the trigger, in a slot down its front)
      metal(k, DARK, () => k.at(0, 0.064, -0.0235, 0.12, 0, 0, () => k.box(0.011, 0.036, 0.006, any, 0.002)));
      metal(k, BRIGHT, () => k.at(0, 0.066, -0.027, 0.2, 0, 0, () => k.box(0.007, 0.024, 0.006, any, 0.002)));
    });
  };
  // (a little out from the floor's edge, and it moves no further than the edge is away)
  k.mover('stick', [0.42, -0.45, -0.38], () => k.at(0.02, 0.012, 0, () => hand(1)), false, 0.4);
  k.mover('throttle', [-0.42, -0.45, -0.38], () => k.at(-0.02, 0.012, 0, () => hand(-1)), false, 0.4);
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
