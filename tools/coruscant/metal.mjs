// The picture of Coruscant's buildings, all drawn here: dark metal that runs in upright lines. One sheet of rows. Most of
// them run UP a building (along the picture is up the wall, across it is across the wall), so a panel is as long as a
// panel is and not a block of stone; a few run along a floor. Everything is at its real size.
import { dds } from './dds.mjs';

export const S = 2048,
  FLOOR = 5.6,
  LONG = 28 * FLOOR, // units along to its width: whole floors, so windows meet where a face starts again
  PER = S / LONG,
  PAD = 4;
export const ROWS = {};
{
  let y = 0;
  const row = (k, units, up = true) => {
    const high = Math.round(units * PER) + 2 * PAD;
    ROWS[k] = { y, high, units, up };
    y += high;
  };
  row('skin', 14); // plain panels, long ones
  row('skin2', 14);
  row('rib', 4);
  row('comb', 8); // close ribs
  row('slot', 3); // a deep groove
  row('ladder0', 4.6); // pairs of small windows, one over the other: few, some, most of them lit
  row('ladder1', 4.6);
  row('ladder2', 4.6);
  row('panes', 10); // a tall panel of slits
  row('panes2', 10);
  row('works', 9); // pipes and boxes
  row('fins', 6); // slats with light between
  row('beam', 1.2); // a line of light
  row('lip', 2.6, false); // along a floor: an edge, a deep row of windows, what is seen from below, lit arches, roofs
  row('deep', 4, false);
  row('under', 4, false);
  row('arch', 12, false);
  row('trim', 1.2, false);
  row('roof', 16, false);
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

// `stone`: the same rows as pale weathered stone in blocks, not metal.
export function walls({ stone = false } = {}) {
  const W = S,
    H = S,
    col = new Float32Array(W * H * 3),
    up = new Float32Array(W * H),
    glow = new Float32Array(W * H),
    gloss = new Float32Array(W * H).fill(0.5),
    r = rand(1977),
    any = (a, b) => a + (b - a) * r();
  // A hand for one row: `rect(along, across, length, width, colour, height, light, sheen)`; null leaves what is there.
  const hand = k => {
    const { y, high } = ROWS[k],
      top = y + PAD,
      foot = y + high - PAD;
    return (x, y0, w, h, c, z = null, light = null, sheen = null) => {
      const ya = Math.max(top, top + y0 * PER),
        yb = Math.min(foot, top + (y0 + h) * PER),
        xa = x * PER,
        xb = (x + w) * PER;
      for (let j = Math.floor(ya); j < Math.ceil(yb); j++) {
        const cy = Math.min(j + 1, yb) - Math.max(j, ya);
        if (cy <= 0) continue;
        for (let i = Math.floor(xa); i < Math.ceil(xb); i++) {
          const q = cy * (Math.min(i + 1, xb) - Math.max(i, xa));
          if (q <= 0) continue;
          const o = j * W + (((i % W) + W) % W);
          if (c) for (let e = 0; e < 3; e++) col[o * 3 + e] += (c[e] - col[o * 3 + e]) * q;
          if (z !== null) up[o] += (z - up[o]) * q;
          if (light !== null) glow[o] += (light - glow[o]) * q;
          if (sheen !== null) gloss[o] += (sheen - gloss[o]) * q;
        }
      }
    };
  };
  // (joints and deep places stay dark, what stands out is lighter)
  const steel = (v, warm = 0) => {
      const s = v < 0.12 ? v : stone ? 0.1 + v * 1.55 : v * 1.5;
      // (no brown in either: what is warm on them is the sun's)
      return stone ? [s * (1 + warm / 2), s * 0.99, s * (0.955 - warm / 2)] : [s * (0.95 + warm / 2), s, s * (1.06 - warm / 2)];
    },
    q4 = rand(88),
// the number of a room (citysurface.js): the city lights the highest first. A flat of a few floors has about one
    any4 = (much = 0) => 0.06 + 0.86 * q4() ** (much ? 1 - much : 1),
    DARK = [0.022, 0.026, 0.034],
    LIT = [0.3, 0.27, 0.22];

  // ---- long panels: a joint every few floors, never in line with the next panel's
  for (const [k, cuts] of [['skin', [0, 5, 9]], ['skin2', [0]]]) {
    const rect = hand(k);
    cuts.forEach((a, i) => {
      const b = cuts[i + 1] ?? 14,
        from = any(0, 20);
      let z = from;
      while (z < from + LONG - 1) {
        const l = Math.min(from + LONG - z, FLOOR * Math.floor(any(4, k === 'skin' ? 11 : 9))),
          v = any(0.2, 0.235);
        rect(z, a, l, b - a, steel(v), 0, 0, any(0.5, 0.68));
        rect(z, a, 0.16, b - a, steel(0.09), -0.12);
        if (stone)
          for (let q = 2.8, n = 1; q < l - 0.5; q += 2.8, n++) {
            rect(z + q, a, 0.13, b - a, steel(v * 0.62), -0.07);
            for (let e = n & 1 ? 1.7 : 3.4; e < b - a - 0.6; e += 3.4) rect(z + q - 2.8, a + e, 2.8, 0.11, steel(v * 0.66), -0.06);
          }
        const u = r();
        // (a hatch, a set-in field, a row of slats: seldom)
        if (u < 0.16 && l > 20) {
          const w = Math.min(b - a - 1.6, 5),
            q = z + any(4, l - 14);
          rect(q, a + (b - a - w) / 2, 8, w, steel(v * 0.8), -0.22);
          rect(q + 0.25, a + (b - a - w) / 2 + 0.25, 7.5, w - 0.5, steel(v * 0.94), -0.16);
        } else if (u < 0.26 && l > 20) {
          const q = z + any(4, l - 12);
          for (let e = 0; e < 9; e++) rect(q + e * 0.62, a + 1, 0.34, b - a - 2, steel(0.07), -0.3);
        }
        z += l;
      }
      if (i) rect(0, a - 0.09, LONG, 0.18, steel(0.08), -0.14);
    });
    rect(0, 0, LONG, 0.12, steel(0.1), -0.1);
  }
  // ---- a rib, half round; and a comb of them
  {
    const one = (rect, y, w, v) => {
      for (let q = 0; q < 9; q++) {
        const a = ((q + 0.5) / 9) * 2 - 1,
          h = Math.sqrt(1 - a * a);
        rect(0, y + (q * w) / 9, LONG, w / 9 + 0.02, steel(v * (0.8 + 0.25 * h)), h * w * 0.36, 0, 0.75);
      }
      for (let q = 0; q < 4; q++) rect(any(0, LONG), y, 0.14, w, steel(v * 0.5), null);
    };
    let rect = hand('rib');
    rect(0, 0, LONG, 4, steel(0.07), -0.5);
    one(rect, 0.5, 3, 0.22);
    rect = hand('comb');
    rect(0, 0, LONG, 8, steel(0.06), -0.55, 0, 0.3);
    for (let k = 0; k < 5; k++) one(rect, 0.25 + k * 1.6, 1.1, any(0.19, 0.225));
    for (let k = 0; k < 7; k++) rect(k * 4 * FLOOR + 3, 0, 0.8, 8, steel(0.17), 0.2);
  }
  {
    const rect = hand('slot');
    rect(0, 0, LONG, 3, steel(0.05), -0.9, 0, 0.3);
    for (let k = 0; k < 28; k++) rect(k * FLOOR, 0.3, 0.35, 2.4, steel(0.12), -0.6);
  }
  // ---- ladders of windows: three narrow ones to a floor, whole flats of a few floors lit or dark, no two equally bright
  [0.13, 0.27, 0.46].forEach((much, n) => {
    const rect = hand('ladder' + n);
    rect(0, 0, LONG, 4.6, steel(0.105), -0.3, 0, 0.5);
    rect(0, 0, LONG, 0.45, steel(0.2), 0.15);
    rect(0, 4.15, LONG, 0.45, steel(0.2), 0.15);
    const on = [0, 0, 0],
      run = [0, 0, 0];
    for (let k = 0; k < 28; k++) {
      rect(k * FLOOR, 0.45, 0.7, 3.7, steel(0.165), -0.1);
      for (const q of [0, 1, 2]) {
        if (run[q]-- <= 0) {
          run[q] = Math.floor(any(0, 4));
          on[q] = any4(much);
        }
        const b = on[q] * any(0.9, 1),
          x = k * FLOOR + 1.9,
          y = 0.8 + q * 1.1;
        rect(x, y, 2.3, 0.8, DARK, -0.5, b, 0.85);
      }
    }
  });
  // ---- a panel of slits: five columns, whole groups of floors lit or not
  for (const [k, much] of [['panes', 0.18], ['panes2', 0.4]]) {
    const rect = hand(k);
    rect(0, 0, LONG, 10, steel(0.12), -0.25, 0, 0.5);
    for (let c = 0; c < 5; c++) {
      let run = 0,
        on = 0;
      for (let f = 0; f < 28; f++) {
        if (run-- <= 0) {
          run = Math.floor(any(0, 4));
          on = any4(much);
        }
        const b = on * any(0.86, 1);
        rect(f * FLOOR + 1.6, 0.85 + c * 1.8, 2.8, 0.85, DARK, -0.55, b, 0.85);
      }
      rect(0, c * 1.8 + 0.1, LONG, 0.4, steel(0.17), 0.05);
    }
    for (let f = 0; f < 28; f += 7) rect(f * FLOOR, 0, 1, 10, steel(0.2), 0.12);
    rect(0, 9.4, LONG, 0.6, steel(0.2), 0.12);
  }
  // ---- works
  {
    const rect = hand('works');
    rect(0, 0, LONG, 9, steel(0.055), -0.9, 0, 0.35);
    for (let k = 0; k < 20; k++) {
      const l = any(4, 15),
        w = any(1.4, 4),
        x = any(0, LONG),
        y = any(0, 9 - w),
        v = any(0.12, 0.21),
        z = any(-0.5, 0.1);
      rect(x, y, l, w, steel(0.06), -0.8);
      rect(x + 0.12, y + 0.12, l - 0.24, w - 0.24, steel(v), z);
      if (r() < 0.4) for (let q = 0.6; q < l - 0.8; q += 0.7) rect(x + q, y + 0.4, 0.35, w - 0.8, steel(0.05), z - 0.3);
    }
    for (let k = 0; k < 9; k++) {
      const d = any(0.4, 1.1),
        y = any(0, 9 - d),
        x = any(0, LONG),
        l = any(30, 110),
        v = any(0.15, 0.24);
      for (let q = 0; q < 7; q++) {
        const h = Math.sqrt(1 - (((q + 0.5) / 7) * 2 - 1) ** 2);
        rect(x, y + (q * d) / 7, l, d / 7 + 0.01, steel(v * (0.6 + 0.5 * h), 0.03), 0.1 + (h * d) / 2, 0, 0.7);
      }
      for (let q = 3; q < l; q += 11) rect(x + q, y - 0.1, 0.5, d + 0.2, steel(v * 0.85), 0.15 + d * 0.6);
    }
    // (no small lamps here: from afar the edge smoothing turns them into crosses)
    for (let k = 0; k < 7; k++) rect(any(0, LONG), any(1, 8), 0.5, 0.45, steel(0.2), 0.4);
  }
  // ---- slats, light behind some of them
  {
    const rect = hand('fins');
    rect(0, 0, LONG, 6, steel(0.05), -0.6, 0, 0.3);
    for (let k = 0; k < 56; k++) {
      if (k % 28 > 22) rect(k * 2.8 + 1.4, 1.2, 0.8, 3.6, DARK, -0.6, 0.72);
      rect(k * 2.8, 0.3, 1.2, 5.4, steel(0.21), 0.15, 0, 0.7);
    }
    rect(0, 0, LONG, 0.6, steel(0.2), 0.2, 0);
    rect(0, 5.4, LONG, 0.6, steel(0.2), 0.2, 0);
  }
  {
    const rect = hand('beam');
    // (a row of small lamps behind dim glass, no solid bar of light)
    rect(0, 0, LONG, 1.2, steel(0.1), 0, 0.02, 0.5);
    for (let k = 0; k < 56; k++) rect(k * 2.8 + 0.6, 0.35, 0.95, 0.5, LIT, 0, [0.9, 0.7, 0.96, 0, 0.8, 0.94, 0.6][(k * 5 + (k >> 3)) % 7]);
    for (let k = 0; k < 7; k++) rect(k * 4 * FLOOR, 0, 0.8, 1.2, steel(0.12), 0.1, 0);
  }
  // ---- along a floor
  {
    const rect = hand('lip');
    for (let k = 0; k < 7; k++) {
      rect(k * 22.4, 0, 22.4, 2.6, steel(any(0.2, 0.225)), 0, 0, 0.6);
      rect(k * 22.4, 0, 0.14, 2.6, steel(0.1), -0.1);
    }
    rect(0, 1, LONG, 0.16, steel(0.1), -0.12);
    rect(0, 2.2, LONG, 0.4, steel(0.13), -0.12);
  }
  {
    const rect = hand('deep');
    rect(0, 0, LONG, 4, steel(0.08), -0.4, 0, 0.4);
    let on = 0,
      run = 0;
    for (let k = 0; k < 49; k++) {
      if (run-- <= 0) {
        run = Math.floor(any(1, 7));
        on = any4(0.35);
      }
      rect(k * 3.2 + 0.15, 0.7, 2.9, 2.6, DARK, -0.5, on * any(0.9, 1), 0.9);
    }
  }
  {
    const rect = hand('under');
    rect(0, 0, LONG, 4, steel(0.07), -0.2, 0, 0.35);
    for (let k = 0; k < 28; k++) rect(k * FLOOR + 0.2, 0.3, FLOOR - 0.4, 3.4, steel(0.105), 0);
    for (let k = 0; k < 7; k++) rect(k * 4 * FLOOR + 2.2, 1.7, 1.2, 0.6, LIT, 0, 0.88);
  }
  // (arches a storey and a half high, lit from inside at their foot)
  {
    const rect = hand('arch'),
      half = q => 7.6 * Math.sqrt(Math.max(0, 1 - Math.max(0, (4.6 - q * 0.2) / 4.6) ** 2));
    rect(0, 0, LONG, 12, steel(0.2), 0, 0, 0.55);
    for (let k = 0; k < 7; k++) {
      const m = k * 22.4 + 11.2;
      for (let q = 0; q < 48; q++) rect(m - half(q) - 0.7, 1.2 + q * 0.2, 2 * half(q) + 1.4, 0.22, steel(0.24), 0.35);
      for (let q = 0; q < 48; q++) rect(m - half(q), 1.6 + q * 0.2, 2 * half(q), 0.22, [0.16, 0.15, 0.14], -0.8, 0.3 + 0.62 * (q / 48) ** 2, 0.4);
      for (const q of [-3.8, 0, 3.8]) rect(m + q - 0.25, 1.6, 0.5, 10.4, steel(0.1), -0.3, 0.02);
    }
    rect(0, 11.3, LONG, 0.7, steel(0.2), 0.2, 0);
  }
  {
    const rect = hand('trim');
    rect(0, 0, LONG, 1.2, steel(0.22), 0, 0, 0.7);
    rect(0, 0.9, LONG, 0.3, steel(0.12), -0.1);
    for (let k = 0; k < 7; k++) rect(k * 22.4, 0, 0.14, 1.2, steel(0.1), -0.1);
  }
  // ---- roofs
  {
    const rect = hand('roof'),
      plate = (x, y, w, h) => {
        const z = any(0, 0.25),
          v = any(0.17, 0.215);
        rect(x, y, w, h, steel(0.075), z - 0.15);
        rect(x + 0.09, y + 0.09, w - 0.18, h - 0.18, steel(v, 0.03), z, 0, any(0.3, 0.5));
        const u = r();
        if (u < 0.09 && w > 3 && h > 3) for (let q = 0.7; q < w - 0.8; q += 0.6) rect(x + q, y + 0.5, 0.3, h - 1, steel(0.06), z - 0.4);
        else if (u < 0.17 && w > 3 && h > 3) rect(x + w * 0.25, y + h * 0.25, w * 0.5, h * 0.5, steel(v * 1.12, 0.03), z + 0.4);
      },
      split = (x, y, w, h, d) => {
        if (d < 6 && Math.max(w, h) > 4 && (Math.max(w, h) > 11 || r() < 0.4)) {
          const way = w >= h,
            c = Math.round((way ? w : h) * any(0.32, 0.68) * 2) / 2;
          if (way) return split(x, y, c, h, d + 1), split(x + c, y, w - c, h, d + 1);
          return split(x, y, w, c, d + 1), split(x, y + c, w, h - c, d + 1);
        }
        plate(x, y, w, h);
      };
    for (let k = 0; k < 7; k++) split(k * 22.4, 0, 22.4, 16, 0);
  }

  // ---- wear: streaks that run down the wall, soft patches, shade in what is deep; then what stands out as directions
  const streak = noise(4, 10, 512),
    patch = noise(1, 48, 48),
    fine = noise(3, 512, 512),
    rain = noise(8, 6, 300),
    grime = noise(9, 5, 40),
    long = noise(6, 24, 1024),
    soft = blurred(up, W, H, 10),
    base = new Uint8Array(W * H * 4),
    bump = new Uint8Array(W * H * 4),
    spec = new Uint8Array(W * H * 4);
  for (const k in ROWS) {
    const { y: y0, high, up: tall } = ROWS[k];
    for (let j = 0; j < high; j++) {
      const from = Math.max(y0 + PAD, Math.min(y0 + high - PAD - 1, y0 + j));
      for (let x = 0; x < W; x++) {
        const o = ((y0 + j) * W + x) * 4,
          q = from * W + x,
          a = x / W,
          b = from / H,
          at = (dx, dy) => up[Math.max(y0 + PAD, Math.min(y0 + high - PAD - 1, from + dy)) * W + ((x + dx + W) % W)],
          deep = Math.max(0, soft[q] - up[q]),
          run = tall ? 0.09 * streak(a * 10, b * 512) + 0.07 * long(a * 24, b * 1024) : 0.05 * long(a * 24, b * 1024),
          // (rain that ran down the wall, and dirt over several floors)
          dirt = tall ? 0.5 * Math.max(0, rain(a * 6, b * 300) - 0.1) + 0.4 * Math.max(0, grime(a * 5, b * 40)) : 0.25 * Math.max(0, grime(a * 5, b * 40)),
          m = (1 - Math.min(0.55, dirt)) * (1 + 0.1 * patch(a * 48, b * 48) + run + 0.035 * fine(a * 512, b * 512)) * (1 - Math.min(0.6, deep * 1.3));
        for (let c = 0; c < 3; c++) base[o + c] = Math.max(0, Math.min(255, 255 * col[q * 3 + c] * (glow[q] > 0.05 ? 1 : m)));
        base[o + 3] = 255;
        const nx = ((at(-1, 0) - at(1, 0)) * PER) / 2 / 1.7,
          ny = ((at(0, -1) - at(0, 1)) * PER) / 2 / 1.7,
          l = Math.hypot(nx, ny, 1);
        bump[o] = 127.5 + (127.5 * nx) / l;
        bump[o + 1] = 127.5 + (127.5 * ny) / l;
        bump[o + 2] = 127.5 + 127.5 / l;
        bump[o + 3] = Math.min(255, 255 * glow[q]);
        // how much of the sky it gives back, how smooth it is, and whether it is metal (citysurface.js): windows are glass
        const pane = gloss[q] > 0.8,
          open = 1 - Math.min(0.85, deep * 1.6),
          worn = (1 - 1.1 * Math.min(0.55, dirt)) * (0.92 + 1.1 * run + 0.22 * patch(a * 48 + 7, b * 48)),
          look = pane ? [0.13, 0.97, 0] : stone ? [0.045 * open, 0.2 + 0.2 * gloss[q] * worn, 0] : [(0.16 + 0.42 * gloss[q]) * worn * open, 0.34 + 0.5 * gloss[q] * worn, 1];
        for (let c = 0; c < 3; c++) spec[o + c] = Math.max(0, Math.min(255, 255 * look[c]));
        spec[o + 3] = 255;
      }
    }
  }
  return { base: dds(base, W, H), bump: dds(bump, W, H, true, true), spec: dds(spec, W, H), raw: { base, bump, spec, W, H } };
}
function blurred(src, W, H, r) {
  let a = src;
  for (const step of [1, W]) {
    const out = new Float32Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let s = 0,
          n = 0;
        for (let d = -r; d <= r; d += 3, n++) s += step === 1 ? a[y * W + ((x + d + W) % W)] : a[Math.max(0, Math.min(H - 1, y + d)) * W + x];
        out[y * W + x] = s / n;
      }
    a = out;
  }
  return a;
}
