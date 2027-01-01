// The pictures of Coruscant's city, all drawn here. One sheet for everything that is built: rows, one below another, that
// repeat along; each is as many units high as what it shows, so a floor is a floor and a door is a door on every model.
import { dds } from './dds.mjs';

export const S = 2048,
  LONG = 160, // units along to its width
  PER = S / LONG,
  PAD = 4;
export const ROWS = {};
const LIT = 12; // rows of windows
{
  let y = 0;
  const row = (k, units) => {
    const high = Math.round(units * PER) + 2 * PAD;
    ROWS[k] = { y, high, units };
    y += high;
  };
  for (let k = 0; k < LIT; k++) row('win' + k, 3.7);
  row('hall', 9.2);
  row('plate', 10);
  row('field', 10);
  row('ribs', 10);
  row('tech', 10);
  row('band', 1.9);
  row('sill', 1.9);
  row('edge', 1.2);
  row('under', 3);
  row('line', 0.8);
  row('lamps', 1.2);
  row('louvre', 5.6);
  row('door', 6.4);
  row('roof', 16);
  row('pipe', 3.6);
  // (five floors of windows, small, for what is far off: a quarter of the others' size)
  { const high = 98 + 2 * PAD; ROWS.far = { y, high, units: 28, k: 98 / 28 / PER }; y += high; }
  if (y > S) throw new Error('the sheet is too small: ' + y);
}

export const rand = seed => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
// Smooth noise that meets itself after `px` steps along and `py` down.
function noise(seed, px, py) {
  const r = rand(seed),
    g = Float32Array.from({ length: px * py }, () => r() * 2 - 1),
    f = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      a = f(x - i),
      b = f(y - j),
      at = (p, q) => g[(((q % py) + py) % py) * px + (((p % px) + px) % px)];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
  };
}

// A sheet: colour, how high each dot stands (units) and how much it shines by itself.
function sheet(W, H) {
  const col = new Float32Array(W * H * 3),
    up = new Float32Array(W * H),
    glow = new Float32Array(W * H),
    gloss = new Float32Array(W * H).fill(0.25);
  return { W, H, col, up, glow, gloss };
}
// A drawing hand for one row: `rect(x, y, w, h, colour, height, light, sheen)` in units; null leaves what is there.
function handOf(sh, { y, high }, per, wrap = LONG) {
  const { W, col, up, glow, gloss } = sh,
    top = y + PAD,
    foot = y + high - PAD;
  return (x, y0, w, h, c, z = null, light = null, sheen = null) => {
    const ya = top + y0 * per,
      yb = Math.min(foot, top + (y0 + h) * per),
      xa = x * per,
      xb = (x + w) * per;
    for (let j = Math.max(top, Math.floor(ya)); j < Math.ceil(yb); j++) {
      const cy = Math.min(j + 1, yb) - Math.max(j, ya);
      if (cy <= 0) continue;
      for (let i = Math.floor(xa); i < Math.ceil(xb); i++) {
        const k = cy * (Math.min(i + 1, xb) - Math.max(i, xa));
        if (k <= 0) continue;
        const o = j * W + (((i % W) + W) % W);
        if (c) for (let q = 0; q < 3; q++) col[o * 3 + q] += (c[q] - col[o * 3 + q]) * k;
        if (z !== null) up[o] += (z - up[o]) * k;
        if (light !== null) glow[o] += (light - glow[o]) * k;
        if (sheen !== null) gloss[o] += (sheen - gloss[o]) * k;
      }
    }
  };
}
const grey = (v, warm = 0) => [v * (1 + warm), v, v * (1 - 1.3 * warm)];

export function walls() {
  const sh = sheet(S, S),
    { W, H, col, up, glow, gloss } = sh,
    r = rand(20261224),
    any = (a, b) => a + (b - a) * r();
  // ---- windows: four kinds, each with few, some and many lit
  for (let k = 0; k < LIT; k++) {
    const rect = handOf(sh, ROWS['win' + k], PER),
      kind = k % 4,
      much = [0.1, 0.24, 0.42][Math.floor(k / 4)],
      wall = grey([0.3, 0.27, 0.33, 0.25][kind], 0.05);
    rect(0, 0, LONG, 3.7, wall, 0);
    const step = [4, 5, 3.2, 2][kind],
      wide = [3.1, 4.7, 1.7, 1][kind],
      [y0, h] = [[0.45, 2.7], [0.3, 3], [0.9, 1.9], [0.35, 3]][kind];
    let run = 0,
      lit = false;
    for (let i = 0; i < LONG / step; i++) {
      // (rooms are lit one or a few windows at a time)
      if (run-- <= 0) {
        run = Math.floor(any(0, kind === 3 ? 7 : 3.5));
        lit = r() < much;
      }
      const x = i * step + (step - wide) / 2,
        frame = grey(0.2, 0.03);
      rect(x - 0.22, y0 - 0.2, wide + 0.44, h + 0.4, frame, 0.12);
      if (!lit) {
        rect(x, y0, wide, h, [0.035, 0.045, 0.06], -0.35, 0, 0.9);
        rect(x, y0, wide, h * any(0.25, 0.7), [0.06, 0.075, 0.095], -0.35);
        if (r() < 0.25) rect(x, y0, wide, h * any(0.2, 0.8), grey(0.16, 0.08), -0.3, 0.015, 0.1); // (a blind)
      } else {
        const b = any(0.4, 1) * (r() < 0.2 ? 0.45 : 1);
        rect(x, y0, wide, h, [0.4, 0.33, 0.22], -0.45, b * 0.62, 0.5);
        rect(x, y0 + 0.12, wide, 0.4, [0.6, 0.55, 0.45], -0.45, b); // (its ceiling lamp)
        rect(x, y0 + h * 0.62, wide, h * 0.38, [0.3, 0.22, 0.14], -0.45, b * 0.34);
        // (what stands in it: low, wide things, and now and then someone)
        if (r() < 0.45) rect(x + any(0, wide * 0.4), y0 + h * 0.82, wide * any(0.3, 0.6), h * 0.18, [0.24, 0.18, 0.12], -0.45, b * 0.27);
        if (r() < 0.12) {
          const q = x + any(0.1, wide - 0.6),
            t = h * any(0.5, 0.58);
          rect(q, y0 + h - t, 0.42, t, [0.24, 0.18, 0.12], -0.45, b * 0.29, 0.5);
          rect(q + 0.1, y0 + h - t - 0.24, 0.22, 0.24, [0.24, 0.18, 0.12], -0.45, b * 0.32, 0.5);
        }
        if (r() < 0.3) rect(x, y0, wide, h * any(0.2, 0.55), [0.3, 0.24, 0.17], -0.38, b * 0.24);
      }
      if (wide > 2.4) for (let q = 1; q < Math.round(wide / 1.5); q++) rect(x + (q * wide) / Math.round(wide / 1.5) - 0.07, y0, 0.14, h, frame, 0, 0);
      if (kind === 0) rect(x, y0 + h * 0.74, wide, 0.12, frame, 0, 0);
    }
    rect(0, 0, LONG, 0.16, grey(0.13), -0.1);
    // a wall post, or a box, between them here and there
    for (let i = 0; i < 9; i++) {
      const x = step * Math.floor(any(0, LONG / step));
      if (r() < 0.5) rect(x - 0.3, 0, 0.6, 3.7, grey(0.26, 0.04), 0.3, 0);
      else {
        rect(x + 0.1, 0.1, step - 0.2, 3.5, grey(any(0.2, 0.3), 0.04), 0.15, 0);
        for (let q = 0; q < 7; q++) rect(x + 0.4, 0.5 + q * 0.42, step - 0.8, 0.2, grey(0.07), -0.15);
      }
    }
  }
  // ---- a hall: two floors high, lit from within
  {
    const rect = handOf(sh, ROWS.hall, PER);
    rect(0, 0, LONG, 9.2, grey(0.27, 0.05), 0);
    for (let i = 0; i < 20; i++) {
      const x = i * 8;
      rect(x + 0.8, 0.8, 6.4, 7.7, grey(0.17), 0.2);
      // (two rooms, one over the other: each dark, dim or bright, with its lamps, its back wall and what stands along that)
      for (const [y, h] of [[1.1, 3.35], [4.75, 3.45]]) {
        const u = r(),
          b = u < 0.52 ? 0 : u < 0.76 ? any(0.22, 0.4) : any(0.5, 0.85);
        rect(x + 1.1, y, 5.8, h, b ? [0.42, 0.34, 0.23] : [0.04, 0.05, 0.068], -0.5, b * 0.5, 0.85);
        if (!b) {
          rect(x + 1.1, y, 5.8, h * any(0.3, 0.6), [0.065, 0.08, 0.1], -0.5);
          continue;
        }
        for (let q = 0; q < 6; q++) rect(x + 1.1, y + (q * h) / 6, 5.8, h / 6, null, null, b * (0.66 - 0.075 * q));
        for (const q of [0.5, 2.4, 4.3]) rect(x + 1.1 + q, y + 0.18, 1.1, 0.24, [0.62, 0.55, 0.42], -0.5, b);
        rect(x + 1.1, y + h * 0.8, 5.8, h * 0.2, [0.26, 0.2, 0.13], -0.5, b * 0.22);
        const w = any(1.4, 3.2);
        rect(x + 1.2 + any(0, 5.4 - w), y + h * 0.66, w, h * 0.34, [0.22, 0.17, 0.12], -0.47, b * 0.2);
        if (r() < 0.4) rect(x + 1.1 + (r() < 0.5 ? 0 : 3.9), y, 1.9, h, [0.3, 0.25, 0.19], -0.42, b * 0.26); // (a curtain)
      }
      rect(x + 1.1, 4.45, 5.8, 0.3, grey(0.14), -0.2, 0);
      for (const q of [2.9, 4.9]) rect(x + q, 1.1, 0.16, 7.1, grey(0.18), 0, 0);
      rect(x - 0.45, 0, 0.9, 9.2, grey(0.3, 0.05), 0.6);
    }
  }
  // ---- plates: large ones, and a field of smaller ones with hatches, vents and conduits
  const joint = grey(0.07);
  const plate = (rect, x, y, w, h, v, z = 0, warm = 0.05) => {
    rect(x, y, w, h, joint, z - 0.14);
    rect(x + 0.08, y + 0.08, w - 0.16, h - 0.16, grey(v, warm), z);
    rect(x + 0.08, y + 0.08, w - 0.16, 0.12, grey(v * 1.25, warm), z);
    rect(x + 0.08, y + h - 0.2, w - 0.16, 0.12, grey(v * 0.7, warm), z);
  };
  {
    const rect = handOf(sh, ROWS.plate, PER);
    rect(0, 0, LONG, 10, joint, -0.2);
    for (let x = 0; x < LONG; ) {
      const w = Math.min(LONG - x, [6, 8, 10, 12][Math.floor(r() * 4)]),
        cut = [10, 10, 6, 4][Math.floor(r() * 4)],
        v = any(0.27, 0.36);
      plate(rect, x, 0, w, cut, v);
      if (cut < 10) plate(rect, x, cut, w, 10 - cut, v * any(0.86, 1.1));
      if (r() < 0.22 && w > 7) {
        rect(x + 1.4, 1.5, w - 2.8, 2.2, grey(0.12), 0.1);
        for (let q = 0; q < 5; q++) rect(x + 1.6, 1.7 + q * 0.4, w - 3.2, 0.18, grey(0.04), -0.3);
      } else if (r() < 0.25) {
        rect(x + 1, 1, w - 2, cut - 2, grey(v * 0.8, 0.05), -0.25);
        rect(x + 1, 1, w - 2, 0.14, grey(v * 0.35), -0.25);
      }
      for (const [a, b] of [[0.5, 0.5], [w - 0.7, 0.5], [0.5, 9.3], [w - 0.7, 9.3]]) rect(x + a, b, 0.2, 0.2, grey(0.14), 0.08);
      x += w;
    }
  }
  {
    const rect = handOf(sh, ROWS.field, PER);
    rect(0, 0, LONG, 10, joint, -0.3);
    const split = (x, y, w, h, d) => {
      if (d < 5 && (w > 7 || (w > 2.6 && r() < 0.75)) && w >= h) {
        const c = Math.round(w * any(0.3, 0.7) * 2) / 2;
        split(x, y, c, h, d + 1);
        return split(x + c, y, w - c, h, d + 1);
      }
      if (d < 6 && h > 2 && r() < 0.85) {
        const c = Math.round(h * any(0.3, 0.7) * 2) / 2;
        split(x, y, w, c, d + 1);
        return split(x, y + c, w, h - c, d + 1);
      }
      const z = any(0, 0.45),
        v = any(0.2, 0.36);
      plate(rect, x, y, w, h, v, z);
      const u = r();
      if (u < 0.16 && w > 1.6 && h > 1.2) for (let q = 0; q < Math.floor(h / 0.4) - 1; q++) rect(x + 0.3, y + 0.35 + q * 0.4, w - 0.6, 0.2, grey(0.05), z - 0.25);
      else if (u < 0.2 && w > 1 && h > 0.8) rect(x + w / 2 - 0.2, y + h / 2 - 0.15, 0.4, 0.3, [0.5, 0.4, 0.25], z, 0.9);
    };
    for (let i = 0; i < 10; i++) split(i * 16, 0, 16, 10, 0);
  }
  // ---- upright ribs, with a lamp at the foot of some
  {
    const rect = handOf(sh, ROWS.ribs, PER);
    rect(0, 0, LONG, 10, grey(0.13, 0.04), -0.5);
    for (let i = 0; i < 80; i++) {
      const v = any(0.29, 0.35);
      rect(i * 2 + 0.35, 0, 1.3, 10, grey(v, 0.05), 0.2);
      rect(i * 2 + 0.6, 0, 0.8, 10, grey(v * 1.08, 0.05), 0.35);
      if (i % 5 === 2) for (let q = 0; q < 6; q++) rect(i * 2 + 1.7, 0.5 + q * 1.6, 0.6, 0.9, grey(0.2), -0.2);
    }
    for (const y of [0, 4.9]) {
      rect(0, y, LONG, 0.7, grey(0.3, 0.05), 0.5);
      rect(0, y + 0.7, LONG, 0.12, grey(0.06), 0.2);
    }
  }
  // ---- works: pipes along and up, boxes, tanks, wheels of vents
  {
    const rect = handOf(sh, ROWS.tech, PER);
    rect(0, 0, LONG, 10, grey(0.1, 0.04), -0.8);
    for (let i = 0; i < 26; i++) {
      const x = any(0, LONG),
        w = any(2, 9),
        h = any(1.5, 6),
        y = any(0, 10 - h);
      plate(rect, x, y, w, h, any(0.17, 0.3), any(-0.4, 0.2));
      if (r() < 0.5) for (let q = 0; q < h / 0.5 - 2; q++) rect(x + 0.5, y + 0.5 + q * 0.5, w - 1, 0.25, grey(0.05), -0.5);
    }
    const pipe = (x, y, w, h, z, v) => {
      const along = w > h,
        d = along ? h : w;
      for (let q = 0; q < 7; q++) {
        const a = (q + 0.5) / 7,
          s = Math.sqrt(1 - (2 * a - 1) ** 2),
          t = v * (0.55 + 0.75 * s);
        along ? rect(x, y + (q * d) / 7, w, d / 7, grey(t, 0.07), z + (s * d) / 2) : rect(x + (q * d) / 7, y, d / 7, h, grey(t, 0.07), z + (s * d) / 2);
      }
      for (let q = any(1, 5); q < (along ? w : h); q += any(5, 9)) along ? rect(x + q, y - 0.12, 0.5, d + 0.24, grey(v * 0.8), z + d * 0.62) : rect(x - 0.12, y + q, d + 0.24, 0.5, grey(v * 0.8), z + d * 0.62);
    };
    for (let i = 0; i < 9; i++) pipe(any(0, LONG), any(0, 9), any(20, 60), any(0.4, 1), 0, any(0.2, 0.32));
    for (let i = 0; i < 22; i++) pipe(any(0, LONG), any(-2, 4), any(0.4, 1.3), any(5, 12), 0.2, any(0.18, 0.34));
    for (let i = 0; i < 16; i++) rect(any(0, LONG), any(1, 9), 0.35, 0.3, [0.55, 0.4, 0.2], 0.4, 1);
  }
  // ---- the bands between floors, a sill, an edge that catches light, what is seen from below, lines of light, lamps
  for (const [k, v, z] of [['band', 0.33, 0], ['sill', 0.27, 0.1]]) {
    const rect = handOf(sh, ROWS[k], PER);
    for (let x = 0; x < LONG; ) {
      const w = Math.min(LONG - x, any(4, 11));
      plate(rect, x, 0, w, 1.9, v * any(0.9, 1.08), z);
      x += w;
    }
    if (k === 'sill') for (let i = 0; i < 40; i++) rect(i * 4 + 1.2, 0.7, 1.6, 0.5, grey(0.09), -0.2);
    rect(0, 1.62, LONG, 0.28, grey(v * 0.6, 0.04), -0.1);
  }
  {
    const rect = handOf(sh, ROWS.edge, PER);
    for (let i = 0; i < 20; i++) plate(rect, i * 8, 0, 8, 1.2, any(0.38, 0.44), 0.1);
  }
  {
    const rect = handOf(sh, ROWS.under, PER);
    rect(0, 0, LONG, 3, grey(0.11, 0.04), -0.3);
    for (let i = 0; i < 40; i++) plate(rect, i * 4, 0.2, 4, 2.6, any(0.12, 0.17), 0);
    for (let i = 0; i < 20; i++) rect(i * 8 + 3.4, 1.2, 1.2, 0.5, [0.6, 0.5, 0.35], 0, r() < 0.8 ? 1 : 0);
  }
  {
    const rect = handOf(sh, ROWS.line, PER);
    rect(0, 0, LONG, 0.8, [0.6, 0.5, 0.35], 0, 0.95);
    for (let i = 0; i < 20; i++) rect(i * 8, 0, 0.25, 0.8, grey(0.15), 0.1, 0);
  }
  {
    const rect = handOf(sh, ROWS.lamps, PER);
    rect(0, 0, LONG, 1.2, grey(0.19, 0.04), 0);
    for (let i = 0; i < 27; i++) {
      rect((i * LONG) / 27, 0.3, 1, 0.6, grey(0.1), 0.1);
      rect((i * LONG) / 27 + 0.15, 0.42, 0.7, 0.36, [0.7, 0.55, 0.35], 0.1, 1);
    }
  }
  {
    const rect = handOf(sh, ROWS.louvre, PER);
    rect(0, 0, LONG, 5.6, grey(0.22, 0.05), 0);
    for (let i = 0; i < 20; i++) {
      rect(i * 8 + 0.5, 0.4, 7, 4.8, grey(0.06), -0.5);
      if (i % 7 === 1) rect(i * 8 + 0.5, 0.4, 7, 4.8, [0.4, 0.28, 0.15], -0.5, 0.3);
      for (let q = 0; q < 8; q++) rect(i * 8 + 0.5, 0.45 + q * 0.6, 7, 0.4, grey(0.25, 0.05), -0.1, 0);
    }
  }
  // ---- a way in: wide doors, lit windows beside them, posts, a step
  {
    const rect = handOf(sh, ROWS.door, PER);
    rect(0, 0, LONG, 6.4, grey(0.28, 0.05), 0);
    for (let i = 0; i < 10; i++) {
      const x = i * 16;
      for (const a of [0.6, 11.4]) {
        const b = r() < 0.5 ? any(0.45, 1) : 0;
        rect(x + a, 1.1, 4, 4.2, grey(0.16), 0.15);
        rect(x + a + 0.2, 1.3, 3.6, 3.8, b ? [0.4, 0.32, 0.2] : [0.05, 0.06, 0.08], -0.4, 0.5 * b, 0.8);
        if (!b) continue;
        rect(x + a + 0.2, 1.3, 3.6, 0.4, [0.6, 0.5, 0.36], -0.4, 0.95 * b);
        for (let q = 0; q < 5; q++) rect(x + a + 0.2, 1.7 + q * 0.68, 3.6, 0.68, null, null, b * (0.52 - 0.06 * q));
        const w = any(1.2, 2.4);
        rect(x + a + 0.4 + any(0, 3.2 - w), 4.1, w, 1, [0.22, 0.17, 0.12], -0.38, b * 0.2);
      }
      // (3.4 wide, 3.9 high: two people may pass)
      rect(x + 5.4, 0.9, 5.2, 5.5, grey(0.19), 0.45);
      rect(x + 6.1, 1.7, 3.8, 4.7, grey(0.05), -0.5);
      for (const a of [6.15, 8.05]) {
        rect(x + a, 1.75, 1.8, 4.6, grey(0.24, 0.02), -0.3);
        rect(x + a + 0.25, 2.2, 1.3, 1.5, [0.3, 0.26, 0.18], -0.35, 0.4);
        rect(x + a + 0.25, 4.2, 1.3, 1.7, grey(0.2, 0.02), -0.4);
      }
      rect(x + 5.8, 1.15, 4.4, 0.3, [0.7, 0.6, 0.4], 0.5, 1);
      rect(x - 0.4, 0, 0.8, 6.4, grey(0.33, 0.05), 0.6);
    }
    rect(0, 0, LONG, 0.7, grey(0.34, 0.05), 0.6);
  }
  // ---- roofs: plates, seams, hatches and gratings
  {
    const rect = handOf(sh, ROWS.roof, PER);
    rect(0, 0, LONG, 16, joint, -0.2);
    const split = (x, y, w, h, d) => {
      if (d < 6 && Math.max(w, h) > 4 && (Math.max(w, h) > 10 || r() < 0.45)) {
        const way = w >= h,
          c = Math.round((way ? w : h) * any(0.32, 0.68) * 2) / 2;
        if (way) return split(x, y, c, h, d + 1), split(x + c, y, w - c, h, d + 1);
        return split(x, y, w, c, d + 1), split(x, y + c, w, h - c, d + 1);
      }
      const z = any(0, 0.2),
        v = any(0.235, 0.29);
      plate(rect, x, y, w, h, v, z, 0.06);
      const u = r();
      if (u < 0.09 && w > 2 && h > 2) {
        rect(x + 0.5, y + 0.5, w - 1, h - 1, grey(0.1), z - 0.4);
        for (let q = 0.7; q < w - 0.8; q += 0.45) rect(x + q, y + 0.5, 0.2, h - 1, grey(0.22, 0.05), z);
      } else if (u < 0.2 && w > 1.6 && h > 1.6) rect(x + w * 0.25, y + h * 0.25, w * 0.5, h * 0.5, grey(v * 1.2, 0.06), z + 0.4);
      else if (u < 0.215) rect(x + w / 2 - 0.2, y + h / 2 - 0.2, 0.4, 0.4, [0.7, 0.5, 0.3], z, 1);
    };
    for (let i = 0; i < 8; i++) split(i * 20, 0, 20, 16, 0);
  }
  // ---- what is round: lengths of it, a seam between each two (the same all round, for the row goes once about it)
  {
    const rect = handOf(sh, ROWS.pipe, PER);
    for (let i = 0; i < 16; i++) {
      rect(i * 10, 0, 10, 3.6, grey(any(0.25, 0.31), 0.06), 0);
      rect(i * 10, 0, 0.18, 3.6, grey(0.09), -0.15);
      rect(i * 10 + 0.18, 0, 0.5, 3.6, grey(0.33, 0.05), 0.08);
    }
  }

  // ---- far off: five floors of every kind of window, as it looks small
  {
    const Q = 98 / 28,
      rect = handOf(sh, ROWS.far, Q);
    rect(0, 0, W / Q, 28, grey(0.3, 0.05), 0);
    for (let f = 0; f < 5; f++) {
      let run = 0,
        lit = false;
      rect(0, f * 5.6, W / Q, 0.6, grey(0.2, 0.05), 0);
      for (let x = 0; x < W / Q - 1; x += 3) {
        if (run-- <= 0) {
          run = Math.floor(any(0, 5));
          lit = r() < 0.2;
        }
        const b = lit ? any(0.22, 0.6) : 0;
        rect(x + 0.4, f * 5.6 + 2.2, 2.3, 2.6, lit ? [0.4, 0.32, 0.2] : [0.1, 0.105, 0.12], -0.1, b);
      }
    }
  }

  // ---- dirt and wear on it all, soft shade in every corner; then what stands out as directions
  const n1 = noise(1, 64, 64),
    n2 = noise(2, 256, 256),
    n3 = noise(3, 1024, 512),
    n4 = noise(4, 512, 16),
    n5 = noise(5, 32, 8),
    soft = blurred(up, W, H, 9),
    base = new Uint8Array(W * H * 4),
    bump = new Uint8Array(W * H * 4),
    spec = new Uint8Array(W * H * 4);
  for (const k in ROWS) {
    const { y: y0, high } = ROWS[k],
      upright = !/^(roof|under|line|pipe)$/.test(k);
    for (let j = 0; j < high; j++) {
      const y = y0 + j,
        from = Math.max(y0 + PAD, Math.min(y0 + high - PAD - 1, y)),
        d = (from - y0 - PAD) / (high - 2 * PAD);
      for (let x = 0; x < W; x++) {
        const o = (y * W + x) * 4,
          q = from * W + x,
          a = x / W,
          b = from / H,
          at = (dx, dy) => up[Math.max(y0 + PAD, Math.min(y0 + high - PAD - 1, from + dy)) * W + ((x + dx + W) % W)],
          run = upright ? Math.max(0, n4(a * 512, d * 1.2 + y0) - 0.1) * (0.35 + 0.5 * d) : 0,
          deep = Math.max(0, soft[q] - up[q]),
          proud = Math.max(0, up[q] - soft[q]),
          m = (1 + 0.16 * n1(a * 64, b * 64) + 0.13 * n2(a * 256, b * 256) + 0.08 * n3(a * 1024, b * 512) + 0.12 * n5(a * 32, b * 8) - 0.38 * run) * (1 - Math.min(0.55, deep * 1.5)) * (1 + Math.min(0.25, proud * 0.5)),
          rust = Math.max(0, n2(a * 256 + 31, b * 256 + 77) - 0.45) * 0.5;
        for (let c = 0; c < 3; c++) base[o + c] = Math.max(0, Math.min(255, 255 * col[q * 3 + c] * (glow[q] > 0.05 ? 1 : m * (1 + rust * [0.35, 0, -0.3][c]))));
        base[o + 3] = 255;
        const nx = ((at(-1, 0) - at(1, 0)) * PER) / 2 / 1.6 + 0.07 * n3(a * 1024 + 9, b * 512),
          ny = ((at(0, -1) - at(0, 1)) * PER) / 2 / 1.6 + 0.07 * n3(a * 1024 + 99, b * 512 + 50),
          l = Math.hypot(nx, ny, 1);
        bump[o] = 127.5 + (127.5 * nx) / l;
        bump[o + 1] = 127.5 + (127.5 * ny) / l;
        bump[o + 2] = 127.5 + 127.5 / l;
        bump[o + 3] = Math.min(255, 255 * glow[q]);
        const g = gloss[q] * (0.75 + 0.5 * Math.max(0, m - 0.7));
        spec[o] = spec[o + 1] = spec[o + 2] = Math.min(255, 255 * g * 0.7);
        spec[o + 3] = 255 * Math.min(1, 0.15 + 0.8 * gloss[q]);
      }
    }
  }
  return { base: dds(base, W, H), bump: dds(bump, W, H, true, true), spec: dds(spec, W, H), raw: { base, bump, W, H } };
}
function blurred(src, W, H, r) {
  let a = src;
  for (const step of [1, W]) {
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let s = 0;
        for (let d = -r; d <= r; d += 3) s += step === 1 ? a[y * W + ((x + d + W) % W)] : a[Math.max(0, Math.min(H - 1, y + d)) * W + x];
        out[y * W + x] = s / (Math.floor((2 * r) / 3) + 1);
      }
    a = out;
  }
  return a;
}

// ---- signs and coloured lamps, which shine by themselves: 512 by 512, sixteen fields of 128, and lines of plain colour below
export const SIGNS = 12;
export function signs() {
  const W = 512,
    data = new Uint8Array(W * W * 4),
    r = rand(77),
    put = (x, y, w, h, c) => {
      for (let j = Math.max(0, y | 0); j < Math.min(W, y + h); j++) for (let i = Math.max(0, x | 0); i < Math.min(W, x + w); i++) for (let q = 0; q < 3; q++) data[(j * W + i) * 4 + q] = 255 * c[q];
    };
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  const inks = [[1, 0.62, 0.2], [0.25, 0.85, 1], [1, 0.25, 0.3], [0.45, 1, 0.62], [0.95, 0.45, 1], [1, 0.9, 0.65]];
  for (let k = 0; k < SIGNS; k++) {
    const x0 = (k % 4) * 128,
      y0 = Math.floor(k / 4) * 128,
      a = inks[k % 6],
      b = inks[(k * 5 + 2) % 6];
    for (let y = 0; y < 128; y++) put(x0, y0 + y, 128, 1, a.map((v, c) => 0.05 + 0.16 * (v * (1 - y / 128) + (b[c] * y) / 128)));
    put(x0 + 4, y0 + 4, 120, 3, a);
    put(x0 + 4, y0 + 121, 120, 3, a);
    // (letters of nobody's: strokes on a grid)
    const cell = [12, 16, 20][k % 3],
      rows = Math.floor(100 / (cell * 1.5));
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < Math.floor(110 / cell); i++) {
        if (r() < 0.14) continue;
        const x = x0 + 10 + i * cell,
          y = y0 + 14 + j * cell * 1.5,
          s = cell * 0.72,
          t = Math.max(2, cell * 0.16),
          ink = j === 0 ? b : a;
        const m = 1 + Math.floor(r() * 30);
        if (m & 1) put(x, y, s, t, ink);
        if (m & 2) put(x, y + s - t, s, t, ink);
        if (m & 4) put(x, y, t, s, ink);
        if (m & 8) put(x + s - t, y, t, s, ink);
        if (m & 16) put(x + s / 2 - t / 2, y + s * 0.25, t, s * 0.5, ink);
      }
    for (let y = 0; y < 128; y += 3) for (let x = 0; x < 128; x++) for (let c = 0; c < 3; c++) data[((y0 + y) * W + x0 + x) * 4 + c] *= 0.72; // (a screen's lines)
  }
  // plain colours, each 16 high: lamps, engines, lane lights
  inks.concat([[0.5, 0.72, 1], [1, 1, 1]]).forEach((c, k) => put(0, 384 + k * 16, W, 16, c));
  return { base: dds(data, W, W), raw: { base: data, W, H: W } };
}
