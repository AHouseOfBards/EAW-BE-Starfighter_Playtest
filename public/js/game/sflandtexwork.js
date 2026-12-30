// The heavy work on a land map's pictures (sflandtex.js, sflandleaf.js), off the page's own thread: enlarging the small
// ones, making the smaller copies a file lacks, and the ground's fine detail, which is made here from numbers. Nothing of
// three.js or the page: a worker of its own runs it, or the page itself where there are none.
import { decodeDXT } from '../ddsdecode.js';
import { aboutPicture, floorPicture, footPicture } from './sflandfloorwork.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v),
  ss = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

// ---- pictures as plain RGBA

// `src` at half its size.
export function halved(src, w, h) {
  const nw = Math.max(1, w >> 1),
    nh = Math.max(1, h >> 1),
    out = new Uint8Array(nw * nh * 4),
    dx = w > 1 ? 4 : 0,
    dy = h > 1 ? w * 4 : 0;
  for (let y = 0, o = 0; y < nh; y++)
    for (let x = 0; x < nw; x++) {
      let i = (y * (h > 1 ? 2 : 1) * w + x * (w > 1 ? 2 : 1)) * 4;
      for (let c = 0; c < 4; c++, i++, o++) out[o] = (src[i] + src[i + dx] + src[i + dy] + src[i + dx + dy] + 2) >> 2;
    }
  return out;
}

// `src` at twice its size: smooth curves through its dots, pulled until each four of the new dots have the old one's
// mean again (which brings back the edges the curves soften), and never past the brightest and darkest dots about, so no
// edge gets a halo. `wrap`: it repeats. `pull`: how hard they are pulled; at 0 round shapes stay round.
export function doubled(src, w, h, wrap = true, pull = 1.5) {
  const W = w * 2,
    H = h * 2,
    at = wrap ? (i, n) => (i + n) % n : (i, n) => clamp(i, 0, n - 1),
    // (the curve a quarter of a dot from one)
    A = -0.0703125,
    B = 0.8671875,
    C = 0.2265625,
    D = -0.0234375,
    wide = new Float32Array(W * h * 4),
    out = new Float32Array(W * H * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const p = y * w,
        p0 = (p + at(x - 2, w)) * 4,
        p1 = (p + at(x - 1, w)) * 4,
        p2 = (p + x) * 4,
        p3 = (p + at(x + 1, w)) * 4,
        p4 = (p + at(x + 2, w)) * 4,
        o = (y * W + x * 2) * 4;
      for (let c = 0; c < 4; c++) {
        const l = src[p1 + c],
          m = src[p2 + c],
          r = src[p3 + c];
        wide[o + c] = D * src[p0 + c] + C * l + B * m + A * r;
        wide[o + 4 + c] = A * l + B * m + C * r + D * src[p4 + c];
      }
    }
  const row = W * 4;
  for (let y = 0; y < h; y++) {
    const [a, b, m, d, e] = [-2, -1, 0, 1, 2].map(k => at(y + k, h) * row);
    for (let i = 0, o = y * 2 * row; i < row; i++, o++) {
      const l = wide[b + i],
        c = wide[m + i],
        r = wide[d + i];
      out[o] = D * wide[a + i] + C * l + B * c + A * r;
      out[o + row] = A * l + B * c + C * r + D * wide[e + i];
    }
  }
  const done = new Uint8Array(W * H * 4);
  for (let y = 0; y < h; y++) {
    const u = at(y - 1, h) * w * 4,
      d = at(y + 1, h) * w * 4,
      m = y * w * 4;
    for (let x = 0; x < w; x++) {
      const l = m + at(x - 1, w) * 4,
        r = m + at(x + 1, w) * 4,
        s = x * 4,
        o = (y * 2 * W + x * 2) * 4;
      for (let c = 0; c < 4; c++) {
        const v = src[m + s + c],
          n1 = src[u + s + c],
          n2 = src[d + s + c],
          n3 = src[l + c],
          n4 = src[r + c],
          q = o + c,
          q2 = q + row,
          off = (v - (out[q] + out[q + 4] + out[q2] + out[q2 + 4]) / 4) * pull + 0.5;
        let lo = v,
          hi = v;
        if (n1 < lo) lo = n1;
        else if (n1 > hi) hi = n1;
        if (n2 < lo) lo = n2;
        else if (n2 > hi) hi = n2;
        if (n3 < lo) lo = n3;
        else if (n3 > hi) hi = n3;
        if (n4 < lo) lo = n4;
        else if (n4 > hi) hi = n4;
        let e = out[q] + off;
        done[q] = e < lo ? lo : e > hi ? hi : e;
        e = out[q + 4] + off;
        done[q + 4] = e < lo ? lo : e > hi ? hi : e;
        e = out[q2] + off;
        done[q2] = e < lo ? lo : e > hi ? hi : e;
        e = out[q2 + 4] + off;
        done[q2 + 4] = e < lo ? lo : e > hi ? hi : e;
      }
    }
  }
  return done;
}

// `src` at any size, for one that is not a power of two across.
function stretched(src, w, h, W, H) {
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = ((x + 0.5) * w) / W - 0.5,
        v = ((y + 0.5) * h) / H - 0.5,
        i = Math.floor(u),
        j = Math.floor(v),
        fx = u - i,
        fy = v - j,
        p = (a, b) => (((b + h) % h) * w + ((a + w) % w)) * 4;
      for (let c = 0; c < 4; c++) out[(y * W + x) * 4 + c] = (src[p(i, j) + c] * (1 - fx) + src[p(i + 1, j) + c] * fx) * (1 - fy) + (src[p(i, j + 1) + c] * (1 - fx) + src[p(i + 1, j + 1) + c] * fx) * fy;
    }
  return out;
}

// `rgba` as DXT5 blocks. The page has one for all kinds (ddsmips.js); this one is many times as quick, which counts when a
// battle waits for a hundred pictures. Each block's colours lie on the line that runs through most of them.
export function blocksOf(rgba, W, H) {
  const bw = Math.max(1, (W + 3) >> 2),
    bh = Math.max(1, (H + 3) >> 2),
    out = new Uint8Array(bw * bh * 16),
    R = new Float32Array(16),
    G = new Float32Array(16),
    Q = new Float32Array(16),
    A = new Uint8Array(16);
  let p = 0;
  for (let by = 0; by < bh; by++)
    for (let bx = 0; bx < bw; bx++, p += 16) {
      let mr = 0,
        mg = 0,
        mb = 0,
        lo = 255,
        hi = 0;
      for (let i = 0; i < 16; i++) {
        const x = Math.min(W - 1, bx * 4 + (i & 3)),
          o = (Math.min(H - 1, by * 4 + (i >> 2)) * W + x) * 4,
          a = rgba[o + 3];
        mr += R[i] = rgba[o];
        mg += G[i] = rgba[o + 1];
        mb += Q[i] = rgba[o + 2];
        A[i] = a;
        if (a < lo) lo = a;
        if (a > hi) hi = a;
      }
      out[p] = hi;
      out[p + 1] = lo;
      if (hi > lo) {
        const step = 7 / (hi - lo);
        for (let half = 0; half < 2; half++) {
          let bits = 0;
          for (let i = 0; i < 8; i++) {
            const k = ((A[half * 8 + i] - lo) * step + 0.5) | 0;
            bits |= (k === 7 ? 0 : k === 0 ? 1 : 8 - k) << (3 * i);
          }
          out[p + 2 + half * 3] = bits;
          out[p + 3 + half * 3] = bits >> 8;
          out[p + 4 + half * 3] = bits >> 16;
        }
      }
      mr /= 16;
      mg /= 16;
      mb /= 16;
      let xx = 0,
        xy = 0,
        xz = 0,
        yy = 0,
        yz = 0,
        zz = 0;
      for (let i = 0; i < 16; i++) {
        const r = (R[i] -= mr),
          g = (G[i] -= mg),
          b = (Q[i] -= mb);
        xx += r * r;
        xy += r * g;
        xz += r * b;
        yy += g * g;
        yz += g * b;
        zz += b * b;
      }
      let vr = 1,
        vg = 1,
        vb = 1;
      for (let k = 0; k < 4; k++) {
        const r = xx * vr + xy * vg + xz * vb,
          g = xy * vr + yy * vg + yz * vb,
          b = xz * vr + yz * vg + zz * vb,
          m = Math.max(Math.abs(r), Math.abs(g), Math.abs(b));
        if (m < 1e-6) break;
        vr = r / m;
        vg = g / m;
        vb = b / m;
      }
      const l = 1 / Math.sqrt(vr * vr + vg * vg + vb * vb);
      vr *= l;
      vg *= l;
      vb *= l;
      let s0 = 1e9,
        s1 = -1e9;
      for (let i = 0; i < 16; i++) {
        const t = R[i] * vr + G[i] * vg + Q[i] * vb;
        if (t < s0) s0 = t;
        if (t > s1) s1 = t;
      }
      const pack = t => (Math.round((clamp(mr + vr * t, 0, 255) * 31) / 255) << 11) | (Math.round((clamp(mg + vg * t, 0, 255) * 63) / 255) << 5) | Math.round((clamp(mb + vb * t, 0, 255) * 31) / 255);
      let a = pack(s1),
        b = pack(s0);
      if (a < b) [a, b] = [b, a];
      out[p + 8] = a;
      out[p + 9] = a >> 8;
      out[p + 10] = b;
      out[p + 11] = b >> 8;
      if (a === b) continue;
      const r0 = ((a >> 11) * 255) / 31,
        g0 = (((a >> 5) & 63) * 255) / 63,
        b0 = ((a & 31) * 255) / 31;
      let dr = ((b >> 11) * 255) / 31 - r0,
        dg = (((b >> 5) & 63) * 255) / 63 - g0,
        db = ((b & 31) * 255) / 31 - b0;
      const f = 3 / (dr * dr + dg * dg + db * db);
      dr *= f;
      dg *= f;
      db *= f;
      const from = (mr - r0) * dr + (mg - g0) * dg + (mb - b0) * db + 0.5;
      let bits = 0;
      for (let i = 0; i < 16; i++) {
        const t = R[i] * dr + G[i] * dg + Q[i] * db + from;
        // (first end, second end, then the two between)
        bits |= (t < 1 ? 0 : t < 2 ? 2 : t < 3 ? 3 : 1) << (2 * i);
      }
      out[p + 12] = bits;
      out[p + 13] = bits >> 8;
      out[p + 14] = bits >> 16;
      out[p + 15] = bits >> 24;
    }
  return out;
}

// DXT1 blocks as DXT5 ones.
function dxt5Of(src) {
  const n = src.length / 8,
    out = new Uint8Array(n * 16);
  for (let i = 0; i < n; i++) {
    out[i * 16] = out[i * 16 + 1] = 255;
    out.set(src.subarray(i * 8, i * 8 + 8), i * 16 + 8);
  }
  return out;
}

const rgbaOf = (m, kind) => (kind ? decodeDXT(m.data, m.width, m.height, kind) : m.data);
const isPower = n => (n & (n - 1)) === 0;

// The few dots of `rgba` whose colour is far from that of all the rest, brought nearer to it, and no lighter than the light
// ones of those: blades of grass in a neon green or cyan, sharpened for eyes far above, were blotches as large as a craft's
// wing close by.
export function calmed(rgba) {
  const n = rgba.length / 4,
    out = new Uint8Array(rgba),
    // (how light, and its three channels less that)
    of = (i, v) => {
      v[0] = 0.3 * rgba[i] + 0.59 * rgba[i + 1] + 0.11 * rgba[i + 2];
      for (let c = 0; c < 3; c++) v[c + 1] = rgba[i + c] - v[0];
      return v;
    },
    v = [0, 0, 0, 0],
    mean = [0, 0, 0, 0];
  let hue = 0,
    light = 0;
  for (let i = 0; i < rgba.length; i += 4) of(i, v).forEach((x, c) => (mean[c] += x / n));
  for (let i = 0; i < rgba.length; i += 4) {
    of(i, v);
    light += (v[0] - mean[0]) ** 2 / n;
    for (let c = 1; c < 4; c++) hue += (v[c] - mean[c]) ** 2 / n;
  }
  const most = Math.max(8, 1.1 * Math.sqrt(hue)),
    bright = mean[0] + 1.1 * Math.sqrt(light);
  for (let i = 0; i < rgba.length; i += 4) {
    of(i, v);
    const d = Math.hypot(v[1] - mean[1], v[2] - mean[2], v[3] - mean[3]),
      far = Math.min(1, Math.max(0, d / most - 1) * 2);
    if (!far) continue;
    const l = v[0] - Math.max(0, v[0] - bright) * far;
    for (let c = 0; c < 3; c++) out[i + c] = clamp(Math.round(l + mean[c + 1] + ((v[c + 1] - mean[c + 1]) * most) / d), 0, 255);
  }
  return out;
}

// `rgba`, `n` to a side, with its large dark and light places brought nearer to the rest: one black hollow in a rock face was
// seen again wherever the picture begins anew, and a whole hillside of them stood in rows.
export function evened(rgba, n, cells = 32, much = 0.72) {
  if (n < cells * 4) return rgba;
  const k = n / cells,
    sum = new Float32Array(cells * cells),
    low = new Float32Array(cells * cells),
    out = new Uint8Array(rgba),
    at = (x, y) => ((y + cells) % cells) * cells + ((x + cells) % cells);
  let mean = 0;
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) sum[Math.floor(y / k) * cells + Math.floor(x / k)] += (0.3 * rgba[i] + 0.59 * rgba[i + 1] + 0.11 * rgba[i + 2]) / (k * k);
  for (let y = 0; y < cells; y++)
    for (let x = 0; x < cells; x++) {
      let s = 0;
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) s += sum[at(x + a, y + b)] * (a ? 1 : 2) * (b ? 1 : 2);
      low[at(x, y)] = s / 16;
      mean += s / 16 / (cells * cells);
    }
  const was = [0, 0, 0],
    now = [0, 0, 0];
  const gain = low.map(v => Math.max(0.65, Math.min(2.2, ((mean + 6) / (v + 6)) ** much)));
  for (let y = 0, i = 0; y < n; y++) {
    const v = (y + 0.5) / k - 0.5,
      b = Math.floor(v),
      q = v - b;
    for (let x = 0; x < n; x++, i += 4) {
      const u = (x + 0.5) / k - 0.5,
        a = Math.floor(u),
        p = u - a,
        g = (gain[at(a, b)] * (1 - p) + gain[at(a + 1, b)] * p) * (1 - q) + (gain[at(a, b + 1)] * (1 - p) + gain[at(a + 1, b + 1)] * p) * q;
      // (and what is far darker than all about it, as those of a few dots are)
      const l = (0.3 * rgba[i] + 0.59 * rgba[i + 1] + 0.11 * rgba[i + 2]) * g + 1,
        up = l < 0.6 * mean ? (0.6 * mean - (0.6 * mean - l) * 0.45) / l : 1;
      for (let c = 0; c < 3; c++) {
        out[i + c] = Math.min(255, rgba[i + c] * g * Math.min(up, 3) + 0.5);
        was[c] += rgba[i + c];
        now[c] += out[i + c];
      }
    }
  }
  // (as light on the whole as it was, and of the same colour: with its dark places lifted the ground was brighter than the
  // game's, and greener where those were grass)
  const back = was.map((v, c) => Math.min(1, v / Math.max(1, now[c])));
  if (Math.min(...back) < 0.995) for (let i = 0; i < out.length; i += 4) for (let c = 0; c < 3; c++) out[i + c] = out[i + c] * back[c] + 0.5;
  return out;
}

// `rgba`, `n` to a side, with what is fine in it stronger: it was halved or calmed.
function sharper(rgba, n) {
  const out = new Uint8Array(rgba);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4,
        l = (y * n + ((x + n - 1) % n)) * 4,
        r = (y * n + ((x + 1) % n)) * 4,
        u = (((y + n - 1) % n) * n + x) * 4,
        d = (((y + 1) % n) * n + x) * 4;
      for (let c = 0; c < 3; c++) out[i + c] = clamp(rgba[i + c] * 1.9 - (rgba[l + c] + rgba[r + c] + rgba[u + c] + rgba[d + c]) * 0.225 + 0.5, 0, 255);
    }
  return out;
}

// A ground picture and all its smaller copies as DXT5 blocks, `size` across, and its mean colour. `mips` are the file's
// own, `kind` how they are packed (1, 3 or 5 for DXT; 0 is plain RGBA). The file's own blocks are kept where they fit. `even`: it is of
// ground that may be `evened`. `made`: it is of plates, whose thin lines are kept.
export function pictureOf({ mips, kind, size, even, made, soft }) {
  // (`soft`: kept with its own grain, and made larger with no sharper edges)
  const out = [];
  let k = mips.findIndex(m => m.width === size && m.height === size),
    rgba = null,
    w = size;
  if (k >= 0 && (kind === 1 || kind === 5) && !(made && k > 0)) {
    for (; k < mips.length && mips[k].width === w && mips[k].height === w; k++) {
      out.push(kind === 1 ? dxt5Of(mips[k].data) : mips[k].data);
      if (w === 1) break;
      w >>= 1;
    }
    if (out.length <= Math.log2(size)) {
      const last = mips[k - 1];
      rgba = halved(rgbaOf(last, kind), last.width, last.height);
    } else rgba = null;
  } else {
    const from = [...mips].reverse().find(m => m.width >= size && m.height >= size) || mips[0];
    rgba = rgbaOf(from, kind);
    if (!soft) rgba = calmed(rgba);
    let W = from.width,
      H = from.height;
    if (W !== H || !isPower(W)) {
      const S = clamp(2 ** Math.round(Math.log2(Math.max(W, H))), 4, size);
      rgba = stretched(rgba, W, H, S, S);
      W = H = S;
    }
    for (; W > size; W >>= 1) {
      rgba = halved(rgba, W, W);
      if (made) rgba = sharper(rgba, W >> 1);
    }
    if (even && !soft) rgba = evened(rgba, W);
    // (a small picture's lines were calmed with its grain)
    if (made && from.width <= size) rgba = sharper(rgba, W);
    for (; W < size; W *= 2) rgba = doubled(rgba, W, W, true, soft ? 0 : 1.5);
  }
  for (; rgba; w >>= 1) {
    out.push(blocksOf(rgba, w, w));
    if (w === 1) break;
    rgba = halved(rgba, w, w);
  }
  return { mips: out, mean: [...decodeDXT(out[out.length - 1], 1, 1, 5).slice(0, 3)] };
}

// ---- the ground's fine detail, made from numbers

// Smooth noise that repeats every `n` cells, -1 to 1.
function noiseOf(seed) {
  const T = new Float32Array(65536),
    grids = [];
  let s = seed;
  for (let i = 0; i < T.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    T[i] = s / 2147483648 - 1;
  }
  const at = (x, y, n, m = n) => T[((((y % m) + m) % m) * 251 + (((x % n) + n) % n) * 7 + n * 13) & 65535];
  // (the corners of all its cells, with one row and column more, so that the last cell needs no looking round)
  const gridOf = n => {
    let G = grids[n];
    if (!G) {
      G = grids[n] = new Float32Array((n + 1) * (n + 1));
      for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) G[y * (n + 1) + x] = at(x, y, n);
    }
    return G;
  };
  const f = (x, y, n) => {
    const G = gridOf(n);
    x -= Math.floor(x / n) * n;
    y -= Math.floor(y / n) * n;
    const i = x | 0,
      j = y | 0,
      p = j * (n + 1) + i;
    let u = x - i,
      v = y - j;
    u *= u * (3 - 2 * u);
    v *= v * (3 - 2 * v);
    const a = G[p] + (G[p + 1] - G[p]) * u,
      b = G[p + n + 1] + (G[p + n + 2] - G[p + n + 1]) * u;
    return a + (b - a) * v;
  };
  // (its layers, each twice as fine as the last)
  f.many = (x, y, n, times, keep = 0.5) => {
    let v = 0,
      a = 1,
      all = 0;
    for (let k = 0; k < times; k++, n *= 2, a *= keep) {
      v += a * f(x * n + k * 0.37, y * n + k * 0.71, n);
      all += a;
    }
    return v / all;
  };
  // (one layer whose cells are not as wide as high: `n` by `m` of them)
  f.thin = (x, y, n, m) => {
    x = (x - Math.floor(x)) * n;
    y = (y - Math.floor(y)) * m;
    const i = x | 0,
      j = y | 0;
    let u = x - i,
      v = y - j;
    u *= u * (3 - 2 * u);
    v *= v * (3 - 2 * v);
    const a = at(i, j, n, m) + (at(i + 1, j, n, m) - at(i, j, n, m)) * u,
      b = at(i, j + 1, n, m) + (at(i + 1, j + 1, n, m) - at(i, j + 1, n, m)) * u;
    return a + (b - a) * v;
  };
  // (a point somewhere in each of `n` by `m` cells: the way to it, and which it is)
  f.cells = (n, m = n) => {
    const C = new Float32Array(n * m * 3);
    for (let y = 0, o = 0; y < m; y++)
      for (let x = 0; x < n; x++) {
        C[o++] = 0.5 + 0.42 * at(x, y, n, m);
        C[o++] = 0.5 + 0.42 * at(x + 57, y + 31, n, m);
        C[o++] = at(x + 91, y + 17, n, m);
      }
    return C;
  };
  return f;
}
// How far (x, y) of 0 to 1 is from the nearest and second nearest of the points `C` (noise.cells of `n` by `m`),
// which it is, and the way to it: into `S`, to be read before the next.
const S = new Float32Array(5);
function stones(C, n, m, x, y) {
  x *= n;
  y *= m;
  const i = Math.floor(x),
    j = Math.floor(y);
  let a = 81,
    b = 81,
    id = 0,
    ox = 0,
    oy = 0;
  for (let q = -1; q <= 1; q++) {
    const row = ((j + q + m) % m) * n;
    for (let p = -1; p <= 1; p++) {
      const c = (row + ((i + p + n) % n)) * 3,
        dx = i + p + C[c] - x,
        dy = j + q + C[c + 1] - y,
        d = dx * dx + dy * dy;
      if (d < a) {
        b = a;
        a = d;
        ox = dx;
        oy = dy;
        id = C[c + 2];
      } else if (d < b) b = d;
    }
  }
  S[0] = Math.sqrt(a);
  S[1] = Math.sqrt(b);
  S[2] = id;
  S[3] = ox;
  S[4] = oy;
}

// The kinds of ground there is detail for: each gives `n` by `n` heights and how light each dot is.
const MAKES = {
  // broken stone: flat faces tilted all ways, large and small, some with a crack beside them, and grit on them
  rock(n, H, L) {
    const N = noiseOf(11),
      sizes = [
        [N.cells(6, 12), 6, 1],
        [N.cells(15, 30), 15, 0.5],
        [N.cells(38, 76), 38, 0.24]
      ];
    for (let y = 0, o = 0; y < n; y++)
      for (let x = 0; x < n; x++, o++) {
        const u = x / n,
          v = y / n,
          wx = u + 0.05 * N.many(u, v, 4, 4, 0.6),
          wy = v + 0.05 * N.many(u + 0.5, v, 4, 4, 0.6),
          grit = N.many(u, v, 60, 3, 1);
        let h = 0.16 * grit + 0.5 * N.many(wx, wy, 5, 3),
          l = 0.55 * grit;
        for (const [C, m, much] of sizes) {
          // (longer one way than the other, as stone breaks)
          stones(C, m, m * 2, wx, wy);
          const id = S[2],
            dx = S[3],
            dy = S[4],
            tx = Math.sin(id * 40),
            ty = Math.cos(id * 57),
            split = id > 0.25 ? 1 - ss(0, 0.1, S[1] - S[0]) : 0;
          h += much * (0.9 * (tx * dx + ty * dy) + 0.35 * id - 0.5 * split);
          l += much * (0.3 * id + 0.35 * (ty * dy + tx * dx) - 0.55 * split);
        }
        H[o] = h;
        L[o] = l;
      }
    return 9;
  },
  // sand, earth and gravel: grains, with small stones here and there that lie in them
  grain(n, H, L) {
    const N = noiseOf(23),
      sizes = [
        [N.cells(22), 22, 0.62, 0.8],
        [N.cells(53), 53, 0.42, 0.42]
      ];
    for (let y = 0, o = 0; y < n; y++)
      for (let x = 0; x < n; x++, o++) {
        const u = x / n,
          v = y / n,
          soft = N.many(u, v, 5, 4),
          fine = N.many(u, v, 80, 3, 1),
          sx = u + 0.012 * N(u * 40, v * 40, 40),
          sy = v + 0.012 * N(u * 40 + 9, v * 40, 40);
        let h = 0.9 * soft + 0.36 * fine,
          l = 0.3 * soft + 0.95 * fine;
        for (const [C, m, few, tall] of sizes) {
          stones(C, m, m, sx, sy);
          const a = S[0],
            id = S[2],
            r = 0.1 + 0.34 * ((id - few) / (1 - few)) ** 2;
          if (id < few || a > r * 1.5) continue;
          const up = Math.sqrt(Math.max(0, 1 - (a / r) ** 2));
          h += tall * up;
          l += (id - 0.55) * 0.8 * ss(0, 0.4, up) - 0.22 * ss(1.5, 1, a / r) * (up > 0 ? 0 : 1);
        }
        H[o] = h;
        L[o] = l;
      }
    return 5;
  },
  // blades lying all ways over one another, each lighter to its tip
  grass(n, H, L) {
    const N = noiseOf(37);
    let s = 5;
    const roll = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    H.fill(-0.2);
    L.fill(-0.55);
    const many = (n * n) / 20;
    for (let k = 0; k < many; k++) {
      let x = roll() * n,
        y = roll() * n;
      const way = roll() * Math.PI * 2,
        bend = (roll() - 0.5) * 0.09,
        long = 10 + roll() * 17,
        lift = 0.15 + (0.75 * k) / many + 0.2 * roll(),
        light = (roll() - 0.45) * 0.55 + 0.35 * N(x / 64, y / 64, n / 64);
      for (let t = 0; t < long; t++) {
        const a = way + bend * t,
          p = t / long,
          wide = 1.5 * (1 - p * 0.8);
        x += Math.cos(a);
        y += Math.sin(a);
        for (let q = -1; q <= 1; q++) {
          if (Math.abs(q) > wide) continue;
          const i = (Math.round(y + Math.cos(a) * q) & (n - 1)) * n + (Math.round(x - Math.sin(a) * q) & (n - 1)),
            z = lift + 0.35 * Math.sin(p * 2.6) - 0.12 * Math.abs(q);
          if (z < H[i]) continue;
          H[i] = z;
          L[i] = light - 0.32 + 0.62 * p - 0.1 * Math.abs(q);
        }
      }
    }
    return 3.2;
  },
  // snow: ripples the wind left, broken off and bent, and a grain so fine it is hardly there
  snow(n, H, L) {
    const N = noiseOf(53);
    for (let y = 0, o = 0; y < n; y++)
      for (let x = 0; x < n; x++, o++) {
        const u = x / n,
          v = y / n,
          soft = N.many(u, v, 6, 5, 0.55),
          bent = v * 11 + 1.5 * N.many(u, v, 3, 3),
          where = ss(-0.15, 0.35, N.many(u + 0.3, v, 4, 2)),
          rib = Math.abs((bent - Math.floor(bent)) * 2 - 1),
          fine = N.many(u, v, 100, 2, 1);
        H[o] = 0.8 * soft + 0.5 * rib * rib * where + 0.1 * fine;
        L[o] = 0.3 * soft + 0.16 * rib * where + 0.26 * fine;
      }
    return 5;
  }
};
export const DETAILS = Object.keys(MAKES);

// Takes out of `P` all that is wider than an eighth of it: seen over a hillside, that would show how it repeats.
function flatten(P, n) {
  const R = n >> 4,
    T = new Float32Array(P.length),
    blur = (from, to, step, stride) => {
      for (let q = 0; q < n; q++) {
        let sum = 0;
        for (let i = -R; i <= R; i++) sum += from[q * stride + (i & (n - 1)) * step];
        for (let i = 0; i < n; i++) {
          to[q * stride + i * step] = sum / (2 * R + 1);
          sum += from[q * stride + ((i + R + 1) & (n - 1)) * step] - from[q * stride + ((i - R) & (n - 1)) * step];
        }
      }
    };
  blur(P, T, 1, n);
  const U = new Float32Array(P.length);
  blur(T, U, n, 1);
  for (let i = 0; i < P.length; i++) P[i] -= 0.85 * U[i];
}

// Detail of one kind, `n` across: which way it faces (red, green), how light it is (blue) and its height (alpha), all
// about a mean of 128, so its smaller copies come to nothing far off by themselves.
export function detailOf({ name, n }) {
  const H = new Float32Array(n * n),
    L = new Float32Array(n * n),
    steep = MAKES[name](n, H, L),
    out = new Uint8Array(n * n * 4),
    planes = [new Float32Array(n * n), new Float32Array(n * n), L, H];
  for (let y = 0, o = 0; y < n; y++)
    for (let x = 0; x < n; x++, o++) {
      const gx = (H[y * n + ((x + 1) & (n - 1))] - H[y * n + ((x - 1) & (n - 1))]) * steep * 0.5,
        gy = (H[((y + 1) & (n - 1)) * n + x] - H[((y - 1) & (n - 1)) * n + x]) * steep * 0.5,
        l = Math.hypot(gx, gy, 1);
      planes[0][o] = -gx / l;
      planes[1][o] = -gy / l;
    }
  flatten(L, n);
  flatten(H, n);
  planes.forEach((P, c) => {
    let mean = 0,
      dev = 0;
    for (const v of P) mean += v;
    mean /= P.length;
    for (const v of P) dev += (v - mean) ** 2;
    // (how light and how high: every kind as strong as the next, the shader says how much of it is seen)
    const k = c < 2 ? 127 : 42 / (Math.sqrt(dev / P.length) || 1);
    for (let i = 0; i < P.length; i++) out[i * 4 + c] = clamp(Math.round(128 + (P[i] - mean) * k), 0, 255);
  });
  return { data: out };
}

// ---- plants

// The colour of a cut-out picture carried on into what is clear of it, so that no edge has the colour that was hidden there
// (mostly white, black or a dull green). Changes `px`.
export function spread(px, w, h, least = 96) {
  let edge = [];
  const known = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (px[i * 4 + 3] >= least) known[i] = 1;
  const around = [-1, 0, 1, 0, 0, -1, 0, 1, -1, -1, 1, 1, -1, 1, 1, -1];
  const look = (i, from) => {
    const x = i % w,
      y = (i / w) | 0;
    let r = 0,
      g = 0,
      b = 0,
      n = 0;
    for (let k = 0; k < 16; k += 2) {
      const X = x + around[k],
        Y = y + around[k + 1];
      if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
      const j = Y * w + X;
      if (known[j] === 0 || known[j] >= from) continue;
      r += px[j * 4];
      g += px[j * 4 + 1];
      b += px[j * 4 + 2];
      n++;
    }
    if (!n) return false;
    px[i * 4] = r / n;
    px[i * 4 + 1] = g / n;
    px[i * 4 + 2] = b / n;
    return true;
  };
  for (let i = 0; i < w * h; i++) if (!known[i]) edge.push(i);
  if (edge.length === w * h || !edge.length) return px;
  for (let ring = 2; ring < 24 && edge.length; ring++) {
    const left = [];
    const got = [];
    for (const i of edge) (look(i, ring) ? got : left).push(i);
    if (!got.length) break;
    for (const i of got) known[i] = ring;
    edge = left;
  }
  // (what is left has the mean of all that is seen)
  if (edge.length) {
    const sum = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < w * h; i++)
      if (known[i] === 1) {
        for (let c = 0; c < 3; c++) sum[c] += px[i * 4 + c];
        n++;
      }
    for (const i of edge) for (let c = 0; c < 3; c++) px[i * 4 + c] = sum[c] / n;
  }
  return px;
}

// Thin twigs and stems are a dot or less wide, half clear, and fall away where a picture is cut, which leaves their leaves
// in the air: a dot less dense than `keep` (0 to 255) but denser than those to either side of it, some way across, is part
// of one and gets that much. (In a picture over 512 wide they are more than a dot.)
function twigs(px, w, h, keep) {
  const was = new Uint8Array(w * h),
    ways = [1, w, w + 1, w - 1];
  if (Math.max(w, h) > 512) return;
  for (let i = 0; i < w * h; i++) was[i] = px[i * 4 + 3];
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x,
        a = was[i];
      if (a < 45 || a >= keep) continue;
      for (const d of ways)
        if (a > was[i - d] + 14 && a > was[i + d] + 14) {
          px[i * 4 + 3] = keep;
          break;
        }
    }
}

// Where a plant's picture has bark, or anything that fills a whole box of it: [x0, y0, x1, y1, along], `along` which way
// its grain runs (1 down, -1 across, 0 neither). Bark lies in the same picture as the leaves, as a strip of its own.
export function barkOf(px, w, h, cut) {
  const R = Math.max(2, Math.round(Math.max(w, h) / 64)),
    full = new Uint8Array(w * h),
    out = [],
    // (how many dots in a row end here that are not cut out, and then how many such rows)
    run = new Uint16Array(w * h),
    down = new Uint16Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      run[i] = !cut || px[i * 4 + 3] > 225 ? (x ? run[i - 1] : 0) + 1 : 0;
      down[i] = run[i] > 2 * R ? (y ? down[i - w] : 0) + 1 : 0;
      if (down[i] > 2 * R) full[i - R * w - R] = 1;
    }
  const line = [];
  for (let s = 0; s < w * h; s++) {
    if (full[s] !== 1) continue;
    let x0 = w,
      x1 = 0,
      y0 = h,
      y1 = 0,
      n = 0;
    line.push(s);
    full[s] = 2;
    while (line.length) {
      const i = line.pop(),
        x = i % w,
        y = (i / w) | 0;
      n++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      // (none lies on the picture's own edge)
      for (const j of [i - 1, i + 1, i - w, i + w])
        if (full[j] === 1) {
          full[j] = 2;
          line.push(j);
        }
    }
    if (n < 0.8 * (x1 - x0 + 1) * (y1 - y0 + 1) || (x1 - x0 + 1 + 2 * R) * (y1 - y0 + 1 + 2 * R) < 0.015 * w * h) continue;
    let gx = 0,
      gy = 0;
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = (y * w + x) * 4 + 1;
        gx += (px[i + 4] - px[i - 4]) ** 2;
        gy += (px[i + w * 4] - px[i - w * 4]) ** 2;
      }
    // (rings about a stem, as bamboo has, are no grain)
    const box = [x0 - R, y0 - R, x1 + R + 1, y1 + R + 1],
      tall = (box[3] - box[1]) / (box[2] - box[0]);
    out.push([...box, gx > 1.35 * gy ? +(tall > 0.4) : gy > 1.35 * gx ? -(tall < 2.5) : 0]);
  }
  return out;
}

// Draws the bark in a box of an enlarged picture anew: its dots, now squares side by side, are drawn out along the grain
// into ridges and cracks, with finer ones among them. `k`: how many times it was enlarged.
let fibre = null;
function grain(px, w, [x0, y0, x1, y1, along], k) {
  fibre ||= noiseOf(71);
  const down = along > 0,
    n = down ? y1 - y0 : x1 - x0,
    m = down ? x1 - x0 : y1 - y0,
    R = Math.round(2.2 * k),
    from = px.slice(),
    much = along ? 0.72 : 0.25,
    sum = [0, 0, 0];
  for (let q = 0; q < m; q++) {
    const at = i => (down ? (y0 + i) * w + x0 + q : (y0 + q) * w + x0 + i) * 4;
    let many = 0;
    sum.fill(0);
    const add = (i, s) => {
      if (i < 0 || i >= n) return;
      const o = at(i);
      for (let c = 0; c < 3; c++) sum[c] += s * from[o + c];
      many += s;
    };
    for (let i = 0; i < R; i++) add(i, 1);
    for (let i = 0; i < n; i++) {
      add(i + R, 1);
      add(i - R - 1, -1);
      const o = at(i),
        // (cracks wander, and are some ten times as long as wide)
        u = q / (2.6 * k) + 0.8 * fibre(i / (9 * k), q / (16 * k), 64),
        v = i / (22 * k),
        f = along ? 0.62 * fibre(u * 4, v * 4, 256) + 0.38 * fibre(u * 9 + 7, v * 11, 256) : 0.5 * fibre(q / k, i / k, 256) + 0.5 * fibre(q / k / 0.45, i / k / 0.45, 256),
        // (a crack is darker than a ridge is light)
        light = 1 + (f < 0 ? 0.5 : 0.24) * f * (along ? 1 : 0.5);
      for (let c = 0; c < 3; c++) px[o + c] = clamp((from[o + c] * (1 - much) + (sum[c] / many) * much) * light, 0, 255);
    }
  }
}

// Leaves and needles were painted a dot each, light on dark: up close that is speckle, and from afar it flickers. Each dot
// goes part of the way to the mean of those about it that are seen; bark (`boxes`) is left as it is.
function calm(px, w, h, boxes, much) {
  const was = px.slice();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (was[i + 3] < 40 || boxes.some(b => x >= b[0] && x < b[2] && y >= b[1] && y < b[3])) continue;
      let r = 0,
        g = 0,
        b = 0,
        n = 0;
      for (let q = Math.max(0, y - 1); q <= Math.min(h - 1, y + 1); q++)
        for (let p = Math.max(0, x - 1); p <= Math.min(w - 1, x + 1); p++) {
          const j = (q * w + p) * 4;
          if (was[j + 3] < 40) continue;
          r += was[j];
          g += was[j + 1];
          b += was[j + 2];
          n++;
        }
      px[i] += (r / n - px[i]) * much;
      px[i + 1] += (g / n - px[i + 1]) * much;
      px[i + 2] += (b / n - px[i + 2]) * much;
    }
}

// How many dots of a picture have each alpha.
function alphasOf(px) {
  const n = new Uint32Array(256);
  for (let i = 3; i < px.length; i += 4) n[px[i]]++;
  return n;
}
// How much of a picture passes `cut` (0 to 1) once its alpha is `k` times what it is.
function passing(alphas, k, cut) {
  let n = 0,
    all = 0;
  for (let a = 0; a < 256; a++) {
    all += alphas[a];
    if (a * k > cut * 255) n += alphas[a];
  }
  return n / all;
}

// How far the edges and veins in a picture run on, 0 to 1: little in one of leaves too small to be told apart, more where each is
// drawn by itself, as in ferns and palms, which keep their own.
function foliage(px, w, h, cut) {
  const L = new Float32Array(w * h),
    need = cut * 255;
  for (let i = 0; i < w * h; i++) L[i] = px[i * 4 + 3] > need ? 0.3 * px[i * 4] + 0.59 * px[i * 4 + 1] + 0.11 * px[i * 4 + 2] : 0;
  let one = 0,
    all = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!(px[(y * w + x) * 4 + 3] > need)) continue;
      let xx = 0,
        yy = 0,
        xy = 0;
      for (let q = Math.max(1, y - 3); q <= Math.min(h - 2, y + 3); q++)
        for (let p = Math.max(1, x - 3); p <= Math.min(w - 2, x + 3); p++) {
          const i = q * w + p,
            a = L[i + 1] - L[i - 1],
            b = L[i + w] - L[i - w];
          xx += a * a;
          yy += b * b;
          xy += a * b;
        }
      one += Math.hypot(xx - yy, 2 * xy);
      all += xx + yy;
    }
  return all > 0 ? one / all : 1;
}

// How much of what is seen of a picture is at its outline, 0 to 1.
function ragged(px, w, h, cut) {
  const need = cut * 255,
    on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && px[(y * w + x) * 4 + 3] >= need;
  let all = 0,
    rim = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!on(x, y)) continue;
      all++;
      if (!on(x - 1, y) || !on(x + 1, y) || !on(x, y - 1) || !on(x, y + 1)) rim++;
    }
  return all ? rim / all : 0;
}

// The specks of a picture, that hang in the air beside a plant, taken out: each of under `least` dots.
function swept(px, w, h, cut, least) {
  const seen = new Uint8Array(w * h),
    need = cut * 255;
  for (let i = 0; i < w * h; i++) {
    if (seen[i] || px[i * 4 + 3] < need) continue;
    const at = [i];
    seen[i] = 1;
    for (let k = 0; k < at.length; k++) {
      const x = at[k] % w;
      for (let dy = -1; dy < 2; dy++)
        for (let dx = -1; dx < 2; dx++) {
          const q = at[k] + dy * w + dx;
          if (x + dx < 0 || x + dx >= w || q < 0 || q >= w * h || seen[q] || px[q * 4 + 3] < need) continue;
          seen[q] = 1;
          at.push(q);
        }
    }
    if (at.length < least) for (const p of at) px[p * 4 + 3] = 0;
  }
}

// The dots of a picture that lie on a bare twig: a straight line of them with nothing to either side. One more all round is
// marked with them.
function twigsOf(src, w, h, cut) {
  const out = new Uint8Array(w * h),
    need = cut * 255,
    on = (x, y) => (x = Math.round(x)) >= 0 && (y = Math.round(y)) >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] >= need;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!on(x, y)) continue;
      for (let n = 0; n < 12; n++) {
        const c = Math.cos((n * Math.PI) / 12),
          d = Math.sin((n * Math.PI) / 12);
        let run = 1,
          bare = 0;
        for (let way = -1; way < 2; way += 2) for (let q = 1; q < 10 && on(x + c * q * way, y + d * q * way); q++) run++;
        if (run < 11) continue;
        for (let q = -4; q < 5; q += 2) bare += !on(x + c * q - d * 4, y + d * q + c * 4) + !on(x + c * q + d * 4, y + d * q - c * 4);
        if (bare < 8) continue;
        for (let q = Math.max(0, y - 1); q <= Math.min(h - 1, y + 1); q++) for (let p = Math.max(0, x - 1); p <= Math.min(w - 1, x + 1); p++) out[q * w + p] = 1;
        break;
      }
    }
  return out;
}

// A small picture of foliage, `px` `k` times as wide as its own `src` (`w` by `h`), drawn anew as little pointed leaves in its
// colours, each there where the picture has leaf: enlarged alone its outline was round knobs and notches.
// `rim`: it has leaves or needles large enough to be told apart, which stay: only
// its outline is drawn anew, in points.
function leaved(px, src, w, h, k, cut, boxes, rim = false) {
  const W = w * k,
    H = h * k,
    soft = new Float32Array(w * h),
    // (how much leaf there is round about a dot of it)
    at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : soft[y * w + x]),
    much = (X, Y) => {
      const x = X / k - 0.5,
        y = Y / k - 0.5,
        i = Math.floor(x),
        j = Math.floor(y),
        u = x - i,
        v = y - j;
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0,
        n = 0;
      for (let q = -1; q < 2; q++)
        for (let p = -1; p < 2; p++) {
          const g = (p ? 1 : 2) * (q ? 1 : 2);
          n += g;
          if (x + p >= 0 && x + p < w && y + q >= 0 && y + q < h) sum += g * Math.min(1, src[((y + q) * w + x + p) * 4 + 3] / 255 / Math.max(0.05, cut * 1.6));
        }
      soft[y * w + x] = sum / n;
    }
  const was = px.slice(),
    // (bark, and a little round it, is no place for leaves)
    bark = (x, y) => boxes.some(b => x >= (b[0] - 3) * k && x < (b[2] + 3) * k && y >= (b[1] - 3) * k && y < (b[3] + 3) * k),
    lines = twigsOf(src, w, h, cut),
    twig = (X, Y) => lines && lines[Math.min(h - 1, Math.max(0, Math.floor(Y / k))) * w + Math.min(w - 1, Math.max(0, Math.floor(X / k)))];
  // (what is left of the enlarged picture is its thick of it, darker, for the leaves to lie on)
  for (let y = 0, i = 0; y < H; y++)
    for (let x = 0; x < W; x++, i += 4) {
      if (bark(x, y) || twig(x, y)) continue;
      const here = much(x, y),
        deep = rim ? ss(0.42, 0.6, here) : ss(0.72, 0.95, here);
      px[i + 3] = 255 * deep;
      if (!rim) for (let c = 0; c < 3; c++) px[i + c] = was[i + c] * 0.8;
    }
  let s = 9176;
  const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296,
    step = k * (rim ? 0.8 : 1.25),
    nx = Math.ceil(W / step),
    ny = Math.ceil(H / step);
  // (in turns, so none lies over all its neighbours)
  for (let turn = 0; turn < 9; turn++)
    for (let j = Math.floor(turn / 3); j < ny; j += 3)
      for (let i = turn % 3; i < nx; i += 3) {
        const X = (i + rnd()) * step,
          Y = (j + rnd()) * step,
          here = much(X, Y),
          r = rnd(),
          t = rnd();
        if (here < 0.36 + 0.24 * r || (rim && here > 0.85) || bark(X, Y) || twig(X, Y)) continue;
        // (it points outward, or any way in the thick of it)
        const gx = much(X - k, Y) - much(X + k, Y),
          gy = much(X, Y - k) - much(X, Y + k),
          out = Math.hypot(gx, gy),
          turnBy = (rnd() - 0.5) * (rim ? 1.9 : out > 0.12 ? 1.5 : 6.283),
          a = (out > 0.02 ? Math.atan2(gy, gx) : -1.57) + turnBy,
          c = Math.cos(a),
          d = Math.sin(a),
          long = k * (1.5 + (rim ? 1.3 : 0.9) * t),
          wide = long * (rim ? 0.17 : 0.3 + 0.1 * r),
          R = Math.ceil(long),
          o = (Math.min(H - 1, Math.max(0, Math.round(Y))) * W + Math.min(W - 1, Math.max(0, Math.round(X)))) * 4,
          light = 0.84 + 0.36 * rnd();
        // (none on wood)
        if (rim && was[o] > was[o + 1] * 1.04) continue;
        for (let y = Math.max(0, Math.floor(Y - R)); y <= Math.min(H - 1, Y + R); y++)
          for (let x = Math.max(0, Math.floor(X - R)); x <= Math.min(W - 1, X + R); x++) {
            const along = ((x - X) * c + (y - Y) * d) / long,
              side = ((y - Y) * c - (x - X) * d) / wide,
              // (widest behind its middle, and a point ahead)
              room = along < -0.35 ? 1 - ((along + 0.35) / 0.65) ** 2 : 1 - ((along + 0.35) / 1.35) ** 1.4;
            if (!(along > -1 && along < 1 && Math.abs(side) < room) || bark(x, y)) continue;
            const q = (y * W + x) * 4,
              rim = Math.abs(side) / Math.max(0.01, room),
              tone = light * (1 - 0.22 * rim * rim + (Math.abs(side) < 0.16 ? 0.1 : 0));
            for (let e = 0; e < 3; e++) px[q + e] = clamp((was[o + e] * 0.6 + was[q + e] * 0.4) * tone, 0, 255);
            px[q + 3] = 255;
          }
      }
}

// A plant's cut-out picture, enlarged where it is small, its colour carried past its edges, and with smaller copies that
// each keep as much of the plant as it has (or it thins out and flickers from a way off). `cut`: the alpha it is cut at, 0
// for a picture that is not cut out (bark), which is only enlarged.
export function leafOf({ mips, kind, cut, most }) {
  let { width: w, height: h } = mips[0],
    px = rgbaOf(mips[0], kind).slice();
  // (some are painted half clear all over, as thin dry grass is: those stay so, or fields of it turn solid)
  let firm = 0;
  const boxes = Math.max(w, h) * 2 <= most ? barkOf(px, w, h, cut) : [],
    keep = Math.min(255, cut * 255 + 110),
    small = w;
  if (cut) {
    spread(px, w, h);
    const alphas = alphasOf(px);
    firm = 1 + 0.9 * ss(0.2, 0.5, passing(alphas, 1, 0.8) / (passing(alphas, 1, 0.3) || 1));
    if (firm > 1) twigs(px, w, h, keep);
    // (a large picture has leaves of many dots each)
    if (Math.max(w, h) <= 256) calm(px, w, h, boxes, clamp(128 / Math.max(w, h), 0, 1));
  }
  const own = cut && Math.max(w, h) <= 256 && foliage(px, w, h, cut) < 0.355 ? px : null,
    tall = h;
  if (own) swept(px, w, h, cut, 12);
  // (a fir's boughs: a broad leaf of some size is well enough as it is)
  const first = cut && !own && small === 256 && w === small ? px : null;
  // (at most four times as wide: past that there is nothing in it to draw finer)
  for (let k = 0; k < 2 && Math.max(w, h) * 2 <= most; k++) {
    px = doubled(px, w, h, false, cut ? 0 : 1);
    w *= 2;
    h *= 2;
    // (its outline drawn finer, not just wider: half clear dots go one way or the other)
    if (firm > 1) for (let i = 3; i < px.length; i += 4) px[i] = clamp((px[i] / 255 - cut) * firm + cut, 0, 1) * 255;
  }
  const larger = w / small;
  if (own && larger > 1) leaved(px, own, small, tall, larger, cut, boxes);
  if (first && larger > 1 && ragged(first, small, tall, cut) > 0.4 && foliage(first, small, tall, cut) < 0.45) leaved(px, first, small, tall, larger, cut, boxes, true);
  if (larger > 1) for (const b of boxes) grain(px, w, b.map((v, i) => (i < 4 ? v * larger : v)), larger);
  const whole = cut ? passing(alphasOf(px), 1, cut) : 0,
    out = [];
  for (;;) {
    let level = px;
    if (out.length && whole > 0.01 && whole < 0.99) {
      level = px.slice();
      if (firm > 1) twigs(level, w, h, keep);
      const alphas = alphasOf(level);
      let lo = 1,
        hi = 6;
      for (let i = 0; i < 9; i++) {
        const k = (lo + hi) / 2;
        if (passing(alphas, k, cut) < whole) lo = k;
        else hi = k;
      }
      for (let i = 3; i < level.length; i += 4) level[i] = Math.min(255, level[i] * (lo > 1 ? hi : 1));
    }
    out.push({ data: blocksOf(level, w, h), width: w, height: h });
    if (w === 1 && h === 1) break;
    // (colours count for as much as they are seen)
    px = halved(px, w, h);
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
  }
  return { mips: out };
}

// The shapes of clouds (sflandsky.js), `n` by `n`, each way without an end: heaps in the red, finer wisps in the green.
export function skyOf({ n }) {
  const N = noiseOf(61),
    heaps = [
      [6, 0.55],
      [13, 0.31],
      [27, 0.165],
      [55, 0.09],
      [110, 0.045]
    ].map(([m, much]) => [N.cells(m), m, much]),
    A = new Float32Array(n * n),
    B = new Float32Array(n * n),
    data = new Uint8Array(n * n * 4);
  for (let y = 0, o = 0; y < n; y++)
    for (let x = 0; x < n; x++, o++) {
      const u = (x + 0.5) / n,
        v = (y + 0.5) / n;
      A[o] = 0.45 * N.many(u, v, 4, 6);
      for (const [C, m, much] of heaps) {
        stones(C, m, m, u, v);
        A[o] += much * Math.max(0, 1 - S[0]);
      }
      B[o] = N.many(u + 0.31, v + 0.17, 5, 7, 0.58);
    }
  for (const [P, k] of [
    [A, 0],
    [B, 1]
  ]) {
    const s = P.slice().sort(),
      lo = s[Math.floor(s.length * 0.01)],
      hi = s[Math.floor(s.length * 0.99)];
    for (let i = 0; i < P.length; i++) data[i * 4 + k] = Math.max(0, Math.min(255, (255 * (P[i] - lo)) / (hi - lo)));
  }
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  return { data };
}

// What the clouds that stand in the air are made of (sfclouds.js). `solid`: a block of cloud, 64 dots each way and without an
// end, cut in 64 slices that lie side by side in one picture, each with a dot more round it: heaps in the red, finer ones in
// the green, and the same of the next slice in the blue and the alpha. `cover`: how much cloud there is over each place,
// in the red.
export const SOLID = { n: 64, across: 8, wide: 528 };
export function cloudOf({ n = 1024, much = 0.4, single = false } = {}) {
  const { n: M, across, wide } = SOLID,
    rnd = i => {
      const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x);
    },
    // (how near the middle of the nearest of m x m x m balls, 1 at it)
    balls = (m, seed) => {
      const P = Float32Array.from({ length: m * m * m * 3 }, (_, i) => rnd(i + seed)),
        out = new Float32Array(M * M * M);
      for (let z = 0, o = 0; z < M; z++)
        for (let y = 0; y < M; y++)
          for (let x = 0; x < M; x++, o++) {
            const u = (x / M) * m,
              v = (y / M) * m,
              w = (z / M) * m,
              i = Math.floor(u),
              j = Math.floor(v),
              k = Math.floor(w);
            let near = 9;
            for (let c = -1; c <= 1; c++)
              for (let b = -1; b <= 1; b++)
                for (let a = -1; a <= 1; a++) {
                  const q = ((((k + c + m) % m) * m + ((j + b + m) % m)) * m + ((i + a + m) % m)) * 3,
                    dx = i + a + P[q] - u,
                    dy = j + b + P[q + 1] - v,
                    dz = k + c + P[q + 2] - w,
                    d = dx * dx + dy * dy + dz * dz;
                  if (d < near) near = d;
                }
            out[o] = 1 - Math.min(1, Math.sqrt(near));
          }
      return out;
    },
    [b4, b8, b16] = [balls(4, 1), balls(8, 977), balls(16, 5003)],
    level = (f, lo = 0.02, hi = 0.98) => {
      const s = f.slice().sort(),
        a = s[Math.floor(s.length * lo)],
        b = s[Math.floor(s.length * hi)];
      return Uint8Array.from(f, v => 255 * Math.max(0, Math.min(1, (v - a) / (b - a))));
    },
    heaps = level(b4.map((v, i) => v * 0.6 + b8[i] * 0.28 + b16[i] * 0.12)),
    fine = level(b8.map((v, i) => v * 0.6 + b16[i] * 0.4)),
    data = new Uint8Array(wide * wide * 4),
    cell = wide / across;
  for (let z = 0; z < M; z++) {
    const X = (z % across) * cell,
      Y = Math.floor(z / across) * cell;
    for (let y = 0; y < cell; y++)
      for (let x = 0; x < cell; x++) {
        const i = ((y + M - 1) % M) * M + ((x + M - 1) % M),
          a = z * M * M + i,
          b = ((z + 1) % M) * M * M + i,
          o = ((Y + y) * wide + X + x) * 4;
        data[o] = heaps[a];
        data[o + 1] = fine[a];
        data[o + 2] = heaps[b];
        data[o + 3] = fine[b];
      }
  }
  return { mips: [{ data }, { data: coverOf(n, much, single) }] };
}
// (those far above on their own: they take longest, and the others need not wait for them)
export const cloudHighOf = ({ n = 1024 } = {}) => ({ mips: [{ data: highOf(n) }] });

// Field `F` of `m` by `m`, which goes round, at a dot of one four times as large.
const drawnOut = (F, m) => {
  const at = (x, y) => F[((y + m) % m) * m + ((x + m) % m)];
  return (x, y) => {
    const u = (x + 0.5) / 4 - 0.5,
      v = (y + 0.5) / 4 - 0.5,
      i = Math.floor(u),
      j = Math.floor(v),
      a = at(i, j) + (at(i + 1, j) - at(i, j)) * (u - i),
      b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * (u - i);
    return a + (b - a) * (v - j);
  };
};
// It with each dot the mean of those up to `r` off, twice over.
function blurred(F, m, r) {
  const L = new Float32Array(m);
  for (let k = 0; k < 4; k++)
    for (let y = 0; y < m; y++) {
      const [o, d] = k & 1 ? [y, m] : [y * m, 1];
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += F[o + ((i + m) % m) * d];
      for (let x = 0; x < m; x++) {
        L[x] = sum / (2 * r + 1);
        sum += F[o + ((x + r + 1) % m) * d] - F[o + ((x - r + m) % m) * d];
      }
      for (let x = 0; x < m; x++) F[o + x * d] = Math.max(0, L[x]);
    }
}

// Where there is cloud, as large as COVER_TILE units, so that none is seen twice in one view. Four numbers a dot:
//   how much there is of a cloud, most in its middle; how high its foot is, and its top, each from the least to the most a
//   kind of weather has (sfclouds.js); and wide fields of no one shape, for a ceiling and for banks of sand (`single`: how
//   far off the nearest cloud is instead, FREE units at most)
// The clouds come in groups with long gaps between them: a large one or two in the middle of each, which can be a heap, a
// tower or a wide flat bank, smaller ones round it and torn scraps between. No two are of one size, or have one outline.
export const COVER_TILE = 21000;
export const FREE = 2000;
function coverOf(n, share, single) {
  const N = noiseOf(83),
    unit = COVER_TILE / n,
    // fields too smooth to need each dot worked out: made small, and drawn out
    small = n >> 2,
    field = f =>
      drawnOut(
        Float32Array.from({ length: small * small }, (_, i) => f(((i % small) + 0.5) / small, (Math.floor(i / small) + 0.5) / small)),
        small
      ),
    // (how far a cloud's edge is out of the round, in large and in small: units)
    bendX = field((u, v) => 420 * N.many(u, v, 24, 2, 0.5)),
    bendY = field((u, v) => 420 * N.many(u + 0.37, v + 0.61, 24, 2, 0.5)),
    rise = field((u, v) => N.many(u + 0.2, v + 0.8, 5, 3)),
    much = new Float32Array(n * n),
    // (the heights are kept smaller, and run into each other)
    [all, foot, top] = [0, 1, 2].map(() => new Float32Array(small * small));
  let s = 20261;
  const rnd = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    between = (a, b) => a + (b - a) * rnd(),
    // one lump: its middle and its half length and width (units), the way it lies, how strong, its foot and its top
    lump = (x, y, a, b, way, strong, f, t) => {
      const // (a scrap is bent as much for its size as a large one)
        bend = Math.min(1.25, Math.min(a, b) / 300),
        far = Math.ceil((Math.max(a, b) + 330 * bend) / unit),
        X = Math.round(x / unit),
        Y = Math.round(y / unit),
        [c, d] = [Math.cos(way), Math.sin(way)];
      for (let j = -far; j <= far; j++)
        for (let i = -far; i <= far; i++) {
          const px = (((X + i) % n) + n) % n,
            py = (((Y + j) % n) + n) % n,
            u = i * unit + bend * bendX(px, py),
            v = j * unit + bend * bendY(px, py),
            r = ((u * c + v * d) / a) ** 2 + ((v * c - u * d) / b) ** 2;
          if (r >= 1) continue;
          const o = py * n + px,
            q = (py >> 2) * small + (px >> 2),
            m = strong * (1 - r) ** 0.8,
            w = m ** 12;
          much[o] = Math.max(much[o], (much[o] ** 6 + m ** 6) ** (1 / 6));
          all[q] += w;
          foot[q] += w * f;
          top[q] += w * t;
        }
    },
    // a cloud of several lumps
    cloud = (x, y, size, kind, high) => {
      // (a tower's foot is no higher than there is room for it over it)
      const f = high * (kind === 'tower' ? 0.55 : 1);
      if (kind === 'scrap') return lump(x, y, size, size * between(0.35, 0.8), rnd() * 3.14, between(0.45, 0.7), f, between(0, 0.05));
      if (kind === 'bank') {
        const way = between(-0.2, 1.2),
          t = between(0.03, 0.1);
        for (let k = 0; k < 6; k++) {
          const a = between(-0.7, 0.7) * size;
          lump(x + Math.cos(way) * a + between(-0.2, 0.2) * size, y + Math.sin(way) * a + between(-0.2, 0.2) * size, size * between(0.4, 0.75), size * between(0.2, 0.42), way + between(-0.4, 0.4), between(0.6, 0.85), f, t * between(0.7, 1.4));
        }
        return;
      }
      const t = kind === 'tower' ? between(0.5, 1) : between(0.08, 0.42);
      lump(x, y, size, size * between(0.7, 0.95), rnd() * 3.14, between(0.85, 1), f, t);
      // (lower heaps that lean on it, more of them on one side)
      const lean = rnd() * 6.283;
      for (let k = Math.round(between(2, 6)); k > 0; k--) {
        const q = lean + between(-1.5, 1.5),
          r = size * between(0.6, 1.25),
          b = size * between(0.3, 0.7);
        lump(x + Math.cos(q) * r, y + Math.sin(q) * r, b, b * between(0.6, 1), rnd() * 3.14, between(0.6, 0.9), f, t * between(0.2, 0.75));
      }
    },
    groups = [],
    many = Math.round(6 + 62 * share),
    apart = (0.68 * COVER_TILE) / Math.sqrt(many);
  for (let tries = 0; groups.length < many && tries < 900; tries++) {
    const g = [rnd() * COVER_TILE, rnd() * COVER_TILE],
      off = (a, b) => Math.abs(((a - b + 1.5 * COVER_TILE) % COVER_TILE) - COVER_TILE / 2);
    if (groups.every(q => off(q[0], g[0]) ** 2 + off(q[1], g[1]) ** 2 > apart ** 2)) groups.push(g);
  }
  groups.forEach(([x, y], i) => {
    const wide = between(700, 2300),
      kind = ['tower', 'bank', 'heap', 'heap', 'bank', 'scrap', 'heap'][i % 7],
      // (each group has a height of its own, as many low as high, and the one after it another: left to chance most were alike)
      f = clamp(((i * 0.618034 + 0.3) % 1) + between(-0.08, 0.08), 0, 1);
    if (kind !== 'scrap') cloud(x, y, { tower: between(480, 820), bank: between(900, 2000), heap: between(380, 860) }[kind], kind, f);
    for (let k = Math.round(between(5, 15)); k > 0; k--) {
      const a = rnd() * 6.283,
        r = wide * between(0.35, 1.1),
        size = 90 + 460 * rnd() ** 2;
      cloud(x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r, size, size < 210 ? 'scrap' : 'heap', clamp(f + between(-0.3, 0.3), 0, 1));
    }
  });
  // (and a few on their own, at any height)
  for (let k = 0; k < 45; k++) cloud(rnd() * COVER_TILE, rnd() * COVER_TILE, between(80, 260), 'scrap', rnd());
  for (let k = 0; k < 16; k++) cloud(rnd() * COVER_TILE, rnd() * COVER_TILE, between(350, 800), 'bank', between(0.65, 1));
  const sizes = [
      [14, 0.5],
      [30, 0.3],
      [62, 0.16]
    ].map(([m, k]) => [N.cells(m), m, k]),
    fields = single ? null : field((u, v) => {
      const wx = u + 0.0125 * N.many(u + 0.4, v, 10, 2),
        wy = v + 0.0125 * N.many(u, v + 0.7, 10, 2);
      let c = 0.55 * N.many(u, v, 12, 4);
      for (const [cells, m, k] of sizes) {
        stones(cells, m, m, wx - Math.floor(wx), wy - Math.floor(wy));
        c += k * Math.max(0, 1 - S[0]);
      }
      return c;
    }),
    C = new Float32Array(n * n),
    data = new Uint8Array(n * n * 4);
  let lo = 0,
    hi = FREE;
  if (single) {
    // (from dot to dot, there and back, twice as it goes round)
    for (let o = 0; o < n * n; o++) C[o] = much[o] > 0 ? 0 : FREE;
    const W = n - 1;
    for (let k = 0; k < 4; k++)
      for (let q = 0; q < n * n; q++) {
        const o = k & 1 ? n * n - 1 - q : q,
          x = o & W,
          y = (o / n) | 0,
          d = k & 1 ? 1 : -1,
          row = ((y + d + n) & W) * n;
        C[o] = Math.min(C[o], C[y * n + ((x + d + n) & W)] + unit, C[row + x] + unit, C[row + ((x + 1) & W)] + unit * 1.4142, C[row + ((x + W) & W)] + unit * 1.4142);
      }
  } else {
    lo = 9;
    hi = -9;
    for (let y = 0, o = 0; y < n; y++)
      for (let x = 0; x < n; x++, o++) {
        C[o] = fields(x, y);
        if (C[o] < lo) lo = C[o];
        if (C[o] > hi) hi = C[o];
      }
  }
  // (between the clouds the heights of those nearest, so that none has a rim of another height)
  for (const F of [all, foot, top]) blurred(F, small, 2);
  const [w0, f0, t0] = [all, foot, top].map(F => F.slice());
  for (let k = 0, wide = 4; k < 5; k++, wide *= 2) {
    for (const F of [w0, f0, t0]) blurred(F, small, wide);
    for (let o = 0; o < all.length; o++)
      if (all[o] < 1e-4 && w0[o] > 1e-7) {
        foot[o] = (f0[o] / w0[o]) * 1e-4;
        top[o] = (t0[o] / w0[o]) * 1e-4;
        all[o] = 1e-4;
      }
  }
  for (let o = 0; o < all.length; o++) {
    const w = all[o] || 1;
    foot[o] = clamp(foot[o] / w, 0, 1);
    top[o] = clamp(top[o] / w, 0, 1);
  }
  // (where a low cloud meets a high one its foot would be a steep slope, which hangs down like a curtain: there is a gap)
  const steep = foot.map((f, o) => {
      const x = o % small,
        y = (o / small) | 0,
        at = (a, b) => foot[((y + b + small) % small) * small + ((x + a + small) % small)];
      return 1 - ss(0.13, 0.33, (500 * small * Math.hypot(at(1, 0) - at(-1, 0), at(0, 1) - at(0, -1))) / COVER_TILE);
    });
  // (a cloud's heaps are pushed out over the gap beside it, and take the heights there: from the one cloud's to the next one's
  // these go evenly over all of it. In steps, the heaps ended at a straight upright cut)
  const free = [];
  for (let o = 0; o < all.length; o++) {
    const x = (o % small) * 4,
      y = ((o / small) | 0) * 4;
    let most = 0;
    for (let k = 0; k < 16; k++) most = Math.max(most, much[(y + (k >> 2)) * n + x + (k & 3)]);
    if (most * steep[o] < 0.03) free.push(o);
  }
  for (const F of [foot, top])
    for (let k = 0; k < 160; k++)
      for (const o of free) {
        const x = o % small,
          row = o - x,
          mean = (F[row + ((x + 1) % small)] + F[row + ((x + small - 1) % small)] + F[(o + small) % all.length] + F[(o + all.length - small) % all.length]) / 4;
        F[o] += 1.6 * (mean - F[o]);
      }
  const whole = drawnOut(steep, small),
    footAt = drawnOut(foot, small),
    topAt = drawnOut(top, small);
  for (let y = 0, o = 0; y < n; y++)
    for (let x = 0; x < n; x++, o++) {
      data[o * 4] = 255 * clamp(much[o] * whole(x, y), 0, 1);
      data[o * 4 + 1] = 255 * footAt(x, y);
      data[o * 4 + 2] = 255 * topAt(x, y);
      data[o * 4 + 3] = (255 * (C[o] - lo)) / (hi - lo);
    }
  return data;
}

// The thin clouds far above. Four numbers a dot: long streaks that all lie one way and curl at their ends, small ripples in
// rows, a torn veil, and in which parts of the sky there is any.
function highOf(n) {
  const N = noiseOf(1291),
    data = new Uint8Array(n * n * 4);
  for (let y = 0, o = 0; y < n; y++)
    for (let x = 0; x < n; x++, o += 4) {
      const u = x / n,
        v = y / n,
        bx = N.many(u, v, 3, 3),
        by = N.many(u + 0.3, v + 0.6, 3, 3),
        // (drawn out along x: many dots to a wave that way, few across; they fray where there is less of them)
        su = u + 0.04 * by,
        sv = v + 0.05 * bx + 0.006 * N.many(u, v, 11, 2),
        tuft = N.many(u + 0.12 * by + 0.03 * N.many(u, v, 22, 3), v + 0.12 * bx, 4, 5, 0.6),
        hair = 0.6 * N.thin(su, sv, 6, 56) + 0.45 * N.thin(su + 0.4, sv, 11, 130) + 0.3 * N.thin(su, sv + 0.3, 20, 290),
        rows = 0.5 + 0.5 * Math.sin(6.2832 * (46 * v + 9 * u + 2 * bx + 1.4 * by + 0.9 * N.many(u, v, 14, 2) + 0.9 * N.many(u, v, 31, 2))),
        dots = 0.5 + 0.9 * N.many(u + 0.02 * bx, v, 64, 3),
        veil = 0.5 + 0.9 * N.many(u + 0.1 * bx, v + 0.1 * by, 5, 6, 0.58);
      data[o] = 255 * ss(0.05, 1.35, hair + 2.6 * tuft);
      data[o + 1] = 255 * ss(0.5, 1.15, 0.4 * rows + 0.85 * dots + 0.5 * N.many(u, v + 0.5, 13, 3));
      data[o + 2] = 255 * clamp(veil, 0, 1);
      data[o + 3] = 255 * clamp(0.5 + 1.1 * N.many(u + 0.7, v + 0.1, 3, 4), 0, 1);
    }
  return data;
}

// A picture made small in each way that something is judged by it: { high8: its dots, ... }.
export function smallsOf({ mips: [m], kind }) {
  const full = new OffscreenCanvas(m.width, m.height),
    d = kind ? decodeDXT(m.data, m.width, m.height, kind) : m.data,
    out = {};
  full.getContext('2d', { willReadFrequently: true }).putImageData(new ImageData(new Uint8ClampedArray(d.buffer, d.byteOffset, m.width * m.height * 4), m.width, m.height), 0, 0);
  for (const [how, n] of SMALL) {
    const g = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = how;
    g.drawImage(full, 0, 0, n, n);
    out[(how === 'high' ? 'high' : 'plain') + n] = g.getImageData(0, 0, n, n).data;
  }
  return { ...out, mips: Object.values(out) };
}
export const SMALL = [
  ['high', 8],
  ['high', 16],
  ['high', 64],
  ['low', 16],
  ['low', 128]
];

export const WORK = { picture: pictureOf, detail: detailOf, leaf: leafOf, sky: skyOf, cloud: cloudOf, cloudhigh: cloudHighOf, smalls: smallsOf, floor: floorPicture, about: aboutPicture, foot: footPicture };

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope)
  onmessage = ({ data: { id, what, job } }) => {
    let made = null;
    try {
      made = WORK[what](job);
    } catch (e) {
      postMessage({ id, error: String(e?.message || e) });
      return;
    }
    const send = new Set();
    for (const m of made.mips || [made]) send.add((m.data || m).buffer);
    postMessage({ id, made }, [...send]);
  };
