// The heavy work on a land map's pictures (sflandtex.js, sflandleaf.js), off the page's own thread: enlarging the small
// ones, making the smaller copies a file lacks, and the ground's fine detail, which is made here from numbers. Nothing of
// three.js or the page: a worker of its own runs it, or the page itself where there are none.
import { decodeDXT } from '../ddsdecode.js';
import { encodeDXT } from '../ddsmips.js';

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
      const p = [-2, -1, 0, 1, 2].map(k => (y * w + at(x + k, w)) * 4),
        o = (y * W + x * 2) * 4;
      for (let c = 0; c < 4; c++) {
        const l = src[p[1] + c],
          m = src[p[2] + c],
          r = src[p[3] + c];
        wide[o + c] = D * src[p[0] + c] + C * l + B * m + A * r;
        wide[o + 4 + c] = A * l + B * m + C * r + D * src[p[4] + c];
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
  const done = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < h; y++) {
    const u = at(y - 1, h) * w * 4,
      d = at(y + 1, h) * w * 4,
      m = y * w * 4;
    for (let x = 0; x < w; x++) {
      const l = at(x - 1, w) * 4,
        r = at(x + 1, w) * 4,
        s = x * 4,
        o = (y * 2 * W + x * 2) * 4;
      for (let c = 0; c < 4; c++) {
        const v = src[m + s + c],
          n1 = src[u + s + c],
          n2 = src[d + s + c],
          n3 = src[m + l + c],
          n4 = src[m + r + c],
          lo = Math.min(v, n1, n2, n3, n4),
          hi = Math.max(v, n1, n2, n3, n4),
          q = o + c,
          off = (v - (out[q] + out[q + 4] + out[q + row] + out[q + row + 4]) / 4) * pull;
        for (const k of [q, q + 4, q + row, q + row + 4]) done[k] = clamp(out[k] + off, lo, hi);
      }
    }
  }
  return new Uint8Array(done.buffer);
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

// A ground picture and all its smaller copies as DXT5 blocks, `size` across, and its mean colour. `mips` are the file's
// own, `kind` how they are packed (1, 3 or 5 for DXT; 0 is plain RGBA). The file's own blocks are kept where they fit.
export function pictureOf({ mips, kind, size }) {
  const out = [];
  let k = mips.findIndex(m => m.width === size && m.height === size),
    rgba = null,
    w = size;
  if (k >= 0 && (kind === 1 || kind === 5)) {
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
    let W = from.width,
      H = from.height;
    if (W !== H || !isPower(W)) {
      const S = clamp(2 ** Math.round(Math.log2(Math.max(W, H))), 4, size);
      rgba = stretched(rgba, W, H, S, S);
      W = H = S;
    }
    for (; W > size; W >>= 1) rgba = halved(rgba, W, W);
    for (; W < size; W *= 2) rgba = doubled(rgba, W, W);
  }
  for (; rgba; w >>= 1) {
    out.push(encodeDXT(rgba, w, w, 5));
    if (w === 1) break;
    rgba = halved(rgba, w, w);
  }
  return { mips: out, mean: [...decodeDXT(out[out.length - 1], 1, 1, 5).slice(0, 3)] };
}

// ---- the ground's fine detail, made from numbers

// Smooth noise that repeats every `n` cells, -1 to 1.
function noiseOf(seed) {
  const T = new Float32Array(65536);
  let s = seed;
  for (let i = 0; i < T.length; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    T[i] = s / 2147483648 - 1;
  }
  const at = (x, y, n, m = n) => T[((((y % m) + m) % m) * 251 + (((x % n) + n) % n) * 7 + n * 13) & 65535];
  const f = (x, y, n) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      u = ss(0, 1, x - i),
      v = ss(0, 1, y - j);
    return (at(i, j, n) * (1 - u) + at(i + 1, j, n) * u) * (1 - v) + (at(i, j + 1, n) * (1 - u) + at(i + 1, j + 1, n) * u) * v;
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
  f.at = at;
  return f;
}
// How far (x, y) of 0 to 1 is from the nearest and second nearest of points strewn one to each of `n` by `m` cells,
// which it is, and the way to it.
function stones(noise, x, y, n, m = n) {
  x *= n;
  y *= m;
  const i = Math.floor(x),
    j = Math.floor(y);
  let a = 9,
    b = 9,
    id = 0,
    ox = 0,
    oy = 0;
  for (let q = -1; q <= 1; q++)
    for (let p = -1; p <= 1; p++) {
      const h = noise.at(i + p, j + q, n, m),
        g = noise.at(i + p + 57, j + q + 31, n, m),
        dx = i + p + 0.5 + h * 0.42 - x,
        dy = j + q + 0.5 + g * 0.42 - y,
        d = Math.sqrt(dx * dx + dy * dy);
      if (d < a) {
        b = a;
        a = d;
        ox = dx;
        oy = dy;
        id = noise.at(i + p + 91, j + q + 17, n, m);
      } else if (d < b) b = d;
    }
  return [a, b, id, ox, oy];
}

// The kinds of ground there is detail for: each gives `n` by `n` heights and how light each dot is.
const MAKES = {
  // broken stone: flat faces tilted all ways, large and small, some with a crack beside them, and grit on them
  rock(n, H, L) {
    const N = noiseOf(11);
    for (let y = 0, o = 0; y < n; y++)
      for (let x = 0; x < n; x++, o++) {
        const u = x / n,
          v = y / n,
          wx = u + 0.05 * N.many(u, v, 4, 4, 0.6),
          wy = v + 0.05 * N.many(u + 0.5, v, 4, 4, 0.6),
          grit = N.many(u, v, 60, 3, 0.7);
        let h = 0.16 * grit + 0.5 * N.many(wx, wy, 5, 3),
          l = 0.3 * grit;
        for (const [m, much] of [
          [6, 1],
          [15, 0.5],
          [38, 0.24]
        ]) {
          // (longer one way than the other, as stone breaks)
          const [a, b, id, dx, dy] = stones(N, wx, wy, m, m * 2),
            tx = Math.sin(id * 40),
            ty = Math.cos(id * 57),
            split = id > 0.25 ? 1 - ss(0, 0.1, b - a) : 0;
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
    const N = noiseOf(23);
    for (let y = 0, o = 0; y < n; y++)
      for (let x = 0; x < n; x++, o++) {
        const u = x / n,
          v = y / n,
          soft = N.many(u, v, 5, 4),
          fine = N.many(u, v, 80, 2, 0.8);
        let h = 0.9 * soft + 0.3 * fine,
          l = 0.3 * soft + 0.36 * fine;
        for (const [m, few, tall] of [
          [22, 0.62, 0.8],
          [53, 0.42, 0.42]
        ]) {
          const [a, , id] = stones(N, u + 0.012 * N(u * 40, v * 40, 40), v + 0.012 * N(u * 40 + 9, v * 40, 40), m),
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
          fine = N.many(u, v, 100, 2, 0.8);
        H[o] = 0.8 * soft + 0.5 * rib * rib * where + 0.1 * fine;
        L[o] = 0.3 * soft + 0.16 * rib * where + 0.16 * fine;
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

// How much of a picture passes `cut` (0 to 1) once its alpha is `k` times what it is.
function passing(px, k, cut) {
  let n = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] * k > cut * 255) n++;
  return n / (px.length / 4);
}

// A plant's cut-out picture, enlarged where it is small, its colour carried past its edges, and with smaller copies that
// each keep as much of the plant as it has (or it thins out and flickers from a way off). `cut`: the alpha it is cut at, 0
// for a picture that is not cut out (bark), which is only enlarged.
export function leafOf({ mips, kind, cut, most }) {
  let { width: w, height: h } = mips[0],
    px = rgbaOf(mips[0], kind).slice();
  if (cut) spread(px, w, h);
  // (at most four times as wide: past that there is nothing in it to draw finer)
  for (let k = 0; k < 2 && Math.max(w, h) * 2 <= most; k++) {
    px = doubled(px, w, h, false, cut ? 0 : 1);
    w *= 2;
    h *= 2;
    // (its outline drawn finer, not just wider: half clear dots go one way or the other)
    if (cut) for (let i = 3; i < px.length; i += 4) px[i] = clamp((px[i] / 255 - cut) * 1.9 + cut, 0, 1) * 255;
  }
  const whole = cut ? passing(px, 1, cut) : 0,
    out = [];
  for (;;) {
    let level = px;
    if (out.length && whole > 0.01 && whole < 0.99) {
      let lo = 0.5,
        hi = 6;
      for (let i = 0; i < 9; i++) {
        const k = (lo + hi) / 2;
        if (passing(px, k, cut) < whole) lo = k;
        else hi = k;
      }
      level = px.slice();
      for (let i = 3; i < level.length; i += 4) level[i] = Math.min(255, level[i] * hi);
    }
    out.push({ data: encodeDXT(level, w, h, 5), width: w, height: h });
    if (w === 1 && h === 1) break;
    // (colours count for as much as they are seen)
    px = halved(px, w, h);
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
  }
  return { mips: out };
}

export const WORK = { picture: pictureOf, detail: detailOf, leaf: leafOf };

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
