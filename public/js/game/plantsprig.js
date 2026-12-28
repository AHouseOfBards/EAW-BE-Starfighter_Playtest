// The picture of the leaves a crown is made of (plantcrown.js): four sprigs, two by two, each some twigs with leaves on them,
// drawn from numbers in the colours the plant's own picture has. No picture of the game goes into it but those colours.
// Numbers in, numbers out, for a worker.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)),
  lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;

// What a leaf is like: how long (a share of its sprig), how broad (of its length), how many of them, how far apart its two
// sides are in light.
export const LEAF = {
  broad: { long: 0.078, wide: 0.27, twigs: 21, along: 13, fold: 0.14 },
  small: { long: 0.075, wide: 0.24, twigs: 18, along: 15, fold: 0.12 },
  needle: { long: 0.12, wide: 0.05, twigs: 17, along: 26, fold: 0.05 }
};

// The colours of the leaves in `px` (its dots of RGBA), dark to light: five of them, brought to the mean light `mean` (0 to
// 255). Wood in the same picture, which is redder than it is green, is left out unless there is nothing else.
export function colorsOf(px, cut = 0.35, mean = 88) {
  const all = [],
    wood = [];
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 3] < cut * 255) continue;
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    (r > g * 1.06 ? wood : all).push([lum(r, g, b), r, g, b]);
  }
  const list = all.length > wood.length * 0.25 ? all : wood;
  if (!list.length) return Array(5).fill([60, 90, 40]);
  list.sort((a, b) => a[0] - b[0]);
  const part = Math.floor(list.length / 5) || 1,
    five = [0, 1, 2, 3, 4].map(k => {
      const s = list.slice(k * part, (k + 1) * part || undefined),
        n = Math.max(1, s.length);
      return [1, 2, 3].map(c => s.reduce((v, q) => v + q[c], 0) / n);
    }),
    whole = [0, 1, 2].map(c => five.reduce((s, f) => s + f[c], 0) / 5),
    by = mean / Math.max(4, lum(...whole));
  // (the darkest in such a picture is shade, which here comes from the light: less of it)
  return five.map((f, k) => {
    const l = lum(...f) * by,
      want = mean * (0.62 + 0.19 * k),
      to = l * 0.25 + want * 0.75,
      tint = whole.map((w, c) => (0.5 * w) / Math.max(4, lum(...whole)) + (0.5 * f[c]) / Math.max(4, lum(...f)));
    return tint.map(t => clamp(t * to, 0, 255));
  });
}

// `colors` as light as they are, and nearer to `to` ([color, how much of it (0 to 1)], or nothing) in hue: the woods of a land
// are of one family, whatever picture each kind of its trees has.
export const nearer = (colors, to) => {
  if (!to) return colors;
  const [color, share] = to,
    l = lum(...color) || 1;
  return colors.map(c => c.map((v, k) => clamp(v * (1 - share) + (color[k] / l) * lum(...c) * share, 0, 255)));
};

// The picture, `n` by `n` dots of RGBA.
export function sprigsOf({ n = 1024, kind = 'broad', colors, wood = [92, 74, 54], seed = 7 }) {
  const L = LEAF[kind],
    px = new Uint8ClampedArray(n * n * 4),
    m = n / 2,
    k3 = colors[2];
  for (let i = 0; i < px.length; i += 4) px.set([k3[0] * 0.75, k3[1] * 0.75, k3[2] * 0.75, 0], i);
  let s = seed >>> 0;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) >>> 8) / 16777216,
    toneOf = v => {
      const t = clamp(v, 0, 0.999) * 4,
        i = Math.floor(t);
      return [0, 1, 2].map(c => colors[i][c] + (colors[i + 1][c] - colors[i][c]) * (t - i));
    };
  for (let part = 0; part < 4; part++) {
    const X0 = (part & 1) * m,
      Y0 = (part >> 1) * m,
      inside = (x, y) => x >= X0 + 2 && y >= Y0 + 2 && x < X0 + m - 2 && y < Y0 + m - 2,
      put = (x, y, c, a = 255) => {
        const o = (y * n + x) * 4;
        px[o] = c[0];
        px[o + 1] = c[1];
        px[o + 2] = c[2];
        px[o + 3] = a;
      };
    const leaf = (x, y, a, long, wide, light, color) => {
      const c = Math.cos(a),
        d = Math.sin(a),
        R = Math.ceil(long);
      for (let v = Math.floor(y - R); v <= y + R; v++)
        for (let u = Math.floor(x - R); u <= x + R; u++) {
          if (!inside(u, v)) continue;
          const along = ((u - x) * c + (v - y) * d) / long,
            side = ((v - y) * c - (u - x) * d) / wide;
          if (along < 0 || along > 1) continue;
          // (widest a third along, a point ahead)
          const room = along < 0.36 ? Math.sqrt(1 - ((0.36 - along) / 0.36) ** 2) : 1 - ((along - 0.36) / 0.64) ** 1.7;
          if (Math.abs(side) >= room) continue;
          const rib = Math.abs(side) < 0.1 ? 0.13 : 0,
            vein = kind === 'needle' ? 0 : 0.05 * Math.sin((along * 26 - Math.abs(side) * 9)),
            by = light * (1 + (side > 0 ? L.fold : -L.fold) + rib + vein - 0.16 * (Math.abs(side) / room) ** 3 + 0.1 * along);
          put(u, v, color.map(q => q * by));
        }
    };
    const twig = (x0, y0, x1, y1, w0, w1) => {
      const len = Math.hypot(x1 - x0, y1 - y0);
      for (let t = 0; t <= len; t += 0.5) {
        const f = t / len,
          x = x0 + (x1 - x0) * f,
          y = y0 + (y1 - y0) * f,
          w = w0 + (w1 - w0) * f;
        for (let v = Math.floor(y - w); v <= y + w; v++) for (let u = Math.floor(x - w); u <= x + w; u++) if (inside(u, v) && Math.hypot(u - x, v - y) <= w) put(u, v, wood.map(q => q * (0.75 + 0.3 * ((v - y) / w))));
      }
    };
    // the twigs start about the middle and fan out; the lowest first, those over them lighter
    const cx = X0 + m / 2,
      cy = Y0 + m / 2,
      start = rnd() * 6.283;
    for (let t = 0; t < L.twigs; t++) {
      const layer = t / L.twigs,
        a = start + t * 2.399963 + (rnd() - 0.5) * 0.5,
        reach = m * (0.49 - 0.2 * layer) * (0.78 + 0.22 * rnd()),
        from = m * 0.1 * rnd(),
        x0 = cx + Math.cos(a) * from,
        y0 = cy + Math.sin(a) * from,
        bend = (rnd() - 0.5) * 0.5,
        // (its leaves reach past it)
        tip = reach - m * L.long * 0.9,
        x1 = cx + Math.cos(a + bend) * tip,
        y1 = cy + Math.sin(a + bend) * tip;
      twig(x0, y0, x1, y1, m * 0.007, m * 0.003);
      for (let i = 0; i < L.along; i++) {
        const f = (i + 0.4 + 0.5 * rnd()) / L.along,
          way = Math.atan2(y1 - y0, x1 - x0),
          last = i === L.along - 1,
          turn = last ? 0 : (i & 1 ? 1 : -1) * (0.55 + 0.6 * rnd()),
          long = m * L.long * (0.75 + 0.5 * rnd()),
          color = toneOf(0.12 + 0.5 * layer + 0.38 * rnd());
        leaf(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, way + turn, long, long * L.wide * (0.8 + 0.4 * rnd()), 0.86 + 0.22 * rnd(), color);
      }
    }
  }
  return px;
}
