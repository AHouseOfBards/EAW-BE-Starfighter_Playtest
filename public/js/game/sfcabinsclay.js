// Clay for the cabins that were grown and not built (sfcabinsgrown.js). A shape is not put together from parts here: every
// rib, cord and ledge is added to one lump, runs into what it touches, and the whole is given one skin. The lump is a
// function: how far a place is from its surface, below zero inside it. `skin` finds where that is zero, on a net of cells
// that is fine where the pilot looks and coarse behind him and under him, where he cannot look, all of them seen under about the same angle.
//
// What a corner of the skin carries (the shader is sfcockpitgrown.js): kind GROWN, how much of it is bone and how much
// flesh (the rest is coral or bark), how much light goes through it, its color. The light it gets is added by `lightGrown`.

import { limb, smooth } from './sfcabinparts.js';
import { LAMP, SHEET } from './sfcockpitlook.js';

// What a skin is of, next to sfcockpitlook.js PAINT and the others.
export const GROWN = 5;
export const SINEW = 6;

// ---------------------------------------------------------------- noise, the same for the same place each time

const SEED = new Uint8Array(512);
{
  let s = 90217;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i; i--) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const j = (s >>> 8) % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) SEED[i] = p[i & 255];
}
const at3 = (i, j, k) => SEED[SEED[SEED[i & 255] + (j & 255)] + (k & 255)] / 127.5 - 1;
// Smooth, -1 to 1.
export function lumps(x, y, z) {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z);
  let u = x - i,
    v = y - j,
    w = z - k;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  w = w * w * (3 - 2 * w);
  const a = at3(i, j, k),
    b = at3(i, j + 1, k),
    c = at3(i, j, k + 1),
    d = at3(i, j + 1, k + 1),
    e = a + (at3(i + 1, j, k) - a) * u,
    f = b + (at3(i + 1, j + 1, k) - b) * u,
    g = c + (at3(i + 1, j, k + 1) - c) * u,
    h = d + (at3(i + 1, j + 1, k + 1) - d) * u,
    q = e + (f - e) * v;
  return q + (g + (h - g) * v - q) * w;
}
// Craters: 0 outside them, 1 at the bottom, below zero on the rim thrown up round each. About `share` of the places have one.
export function craters(x, y, z, share = 0.5) {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z);
  let pit = 0,
    rim = 0;
  for (let a = i - 1; a <= i + 1; a++)
    for (let b = j - 1; b <= j + 1; b++)
      for (let c = k - 1; c <= k + 1; c++) {
        const h = SEED[SEED[SEED[a & 255] + (b & 255)] + (c & 255)];
        if (h > 255 * share) continue;
        const dx = a + 0.25 + SEED[h + 17] / 512 - x,
          dy = b + 0.25 + SEED[h + 91] / 512 - y,
          dz = c + 0.25 + SEED[h + 203] / 512 - z,
          r = 0.2 + 0.36 * (h / (255 * share)) ** 2,
          l = Math.sqrt(dx * dx + dy * dy + dz * dz) / r;
        if (l < 1) pit = Math.max(pit, 1 - l * l * l);
        if (l > 0.7 && l < 1.5) rim = Math.max(rim, l < 1.05 ? (l - 0.7) / 0.35 : (1.5 - l) / 0.45);
      }
  return pit - 0.28 * rim * (1 - pit);
}

// ---------------------------------------------------------------- the lump

const rgb = hex => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map(v => (v / 255) ** 2.2);
// What a part of it is made of. `clear`: how much light goes through it, and how much it glows with its own.
// `coarse`: how much of the grain stands out on it (a rope takes less the thinner it is).
export const matter = (hex, { bone = 0, flesh = 0, rough = 0.6, clear = 0, coarse = 1 } = {}) => [...rgb(hex), bone, flesh, rough, clear, coarse];
const KEEP = 8,
  FAR = new Float64Array(4096);

export class Clay {
  // `grain(x, y, z, m)`: how far its surface stands out at a place made of `m`; `most`: never more than this.
  constructor({ grain = null, most = 0.02 } = {}) {
    this.list = [];
    this.grain = grain;
    this.most = most;
  }
  add(p) {
    this.list.push(p);
    return this;
  }
  // Something of one's own: `far(x, y, z)`, inside the ball `at`, `r` (none: everywhere). `k`: how softly it runs into the
  // rest; `cut`: it is taken away.
  form(far, m, { k = 0.02, cut = false, at = [0, 0, 0], r = 99 } = {}) {
    return this.add({ far, m, k, cut, at, r });
  }
  // A rope through `path`, `rad` thick at each of its places.
  rope(path, rad, m, { k = 0.02, cut = false, steps = 5, closed = false } = {}) {
    let P = path.map((p, i) => [...p, Array.isArray(rad) ? rad[i] : rad]);
    if (closed) P = [...P, P[0]];
    const S = smooth(P, steps),
      seg = [];
    for (let i = 0; i < S.length - 1; i++) {
      const [ax, ay, az, ra] = S[i],
        [bx, by, bz, rb] = S[i + 1],
        d = [bx - ax, by - ay, bz - az],
        a = Math.max(0.0005, ra);
      seg.push([ax, ay, az, a, ...d, Math.max(0.0005, rb) - a, 1 / (d[0] * d[0] + d[1] * d[1] + d[2] * d[2] || 1e-9)]);
    }
    const thin = [].concat(rad).reduce((a, r) => a + r, 0) / [].concat(rad).length;
    if (m) m = [...m.slice(0, 7), m[7] * Math.min(1, thin * 20)];
    const lo = [0, 1, 2].map(q => Math.min(...S.map(p => p[q] - p[3]))),
      hi = [0, 1, 2].map(q => Math.max(...S.map(p => p[q] + p[3]))),
      at = lo.map((v, q) => (v + hi[q]) / 2);
    // (nine numbers to a piece, one after the other)
    return this.add({ seg: Float64Array.from(seg.flat()), m, k, cut, at, r: Math.hypot(...lo.map((v, q) => (hi[q] - v) / 2)) });
  }
  // An egg at `p`, `r` half its size, turned.
  egg(p, r, m, { k = 0.02, cut = false, rx = 0, ry = 0, rz = 0 } = {}) {
    const T = turner(p, rx, ry, rz),
      [a, b, c] = r,
      q = [0, 0, 0];
    return this.form((x, y, z) => {
      T(x, y, z, q);
      const u = Math.sqrt((q[0] / a) ** 2 + (q[1] / b) ** 2 + (q[2] / c) ** 2),
        v = Math.sqrt((q[0] / (a * a)) ** 2 + (q[1] / (b * b)) ** 2 + (q[2] / (c * c)) ** 2);
      return v < 1e-6 ? -Math.min(a, b, c) : (u * (u - 1)) / v;
    }, m, { k, cut, at: p, r: Math.max(...r) });
  }
  // A block at `p`, `h` half its size, its corners `r` round.
  block(p, h, r, m, { k = 0.02, cut = false, rx = 0, ry = 0, rz = 0 } = {}) {
    const T = turner(p, rx, ry, rz),
      q = [0, 0, 0];
    return this.form((x, y, z) => {
      T(x, y, z, q);
      const a = Math.abs(q[0]) - h[0] + r,
        b = Math.abs(q[1]) - h[1] + r,
        c = Math.abs(q[2]) - h[2] + r,
        A = Math.max(a, 0),
        B = Math.max(b, 0),
        C = Math.max(c, 0);
      return Math.sqrt(A * A + B * B + C * C) + Math.min(Math.max(a, b, c), 0) - r;
    }, m, { k, cut, at: p, r: Math.hypot(...h) });
  }

  // How far x, y, z is from the surface of the parts `L`, and in `M` what it is made of there.
  far(L, x, y, z, M) {
    let d = 9;
    M.fill(0);
    for (const p of L) {
      let e;
      // (what is too far off to change anything is not looked at)
      if (p.r < 9) {
        const A = x - p.at[0],
          B = y - p.at[1],
          C = z - p.at[2],
          off = p.r + (p.cut ? p.k - d : p.k + d);
        if (off <= 0 || A * A + B * B + C * C >= off * off) continue;
      }
      if (p.seg) {
        e = 9;
        const s = p.seg,
          n = s.length;
        for (let i = 0; i < n; i += 9) {
          const a = x - s[i],
            b = y - s[i + 1],
            c = z - s[i + 2];
          let t = (a * s[i + 4] + b * s[i + 5] + c * s[i + 6]) * s[i + 8];
          t = t < 0 ? 0 : t > 1 ? 1 : t;
          const u = a - s[i + 4] * t,
            v = b - s[i + 5] * t,
            w = c - s[i + 6] * t,
            f = Math.sqrt(u * u + v * v + w * w) - s[i + 3] - s[i + 7] * t;
          if (f < e) e = f;
        }
      } else e = p.far(x, y, z);
      const k = p.k;
      if (p.cut) {
        let h = 0.5 - (0.5 * (d + e)) / k;
        h = h < 0 ? 0 : h > 1 ? 1 : h;
        d += (-e - d) * h + k * h * (1 - h);
        if (p.m) for (let i = 0; i < KEEP; i++) M[i] += (p.m[i] - M[i]) * h;
      } else {
        let h = 0.5 + (0.5 * (d - e)) / k;
        h = h < 0 ? 0 : h > 1 ? 1 : h;
        d += (e - d) * h - k * h * (1 - h);
        for (let i = 0; i < KEEP; i++) M[i] += (p.m[i] - M[i]) * h;
      }
    }
    if (this.grain && d < this.most * 2.5 && d > -this.most * 2.5) d -= this.grain(x, y, z, M);
    return d;
  }
  // Only what can matter within `R` of a place.
  near(x, y, z, R, list = this.list) {
    const out = [],
      reach = 2.1 * R;
    let d = 9;
    for (const p of list) {
      const bx = x - p.at[0],
        by = y - p.at[1],
        bz = z - p.at[2],
        ball = Math.sqrt(bx * bx + by * by + bz * bz) - p.r;
      if (p.cut) {
        if (ball > reach + p.k) continue;
        const e = p.seg ? -9 : p.far(x, y, z);
        if (e > reach + p.k) continue;
        out.push(p);
        d = p.seg ? 9 : Math.max(d, -e); // (what comes after it stands in the hole)
        continue;
      }
      if (ball > d + reach + p.k) continue;
      if (!p.seg) {
        out.push(p);
        d = Math.min(d, Math.max(ball, p.far(x, y, z)));
        continue;
      }
      let e = 9;
      const s = p.seg,
        n = s.length;
      for (let i = 0; i < n; i += 9) {
        const a = x - s[i],
          b = y - s[i + 1],
          c = z - s[i + 2];
        let t = (a * s[i + 4] + b * s[i + 5] + c * s[i + 6]) * s[i + 8];
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const u = a - s[i + 4] * t,
          v = b - s[i + 5] * t,
          w = c - s[i + 6] * t,
          f = Math.sqrt(u * u + v * v + w * w) - s[i + 3] - s[i + 7] * t;
        FAR[i / 9] = f;
        if (f < e) e = f;
      }
      if (e > d + reach + p.k) continue;
      let m = 0;
      for (let i = 0; i < n; i += 9) if (FAR[i / 9] < e + reach) m += 9;
      const seg = m === n ? s : new Float64Array(m);
      if (m < n) for (let i = (m = 0); i < n; i += 9) if (FAR[i / 9] < e + reach) for (let j = 0; j < 9; j++) seg[m++] = s[i + j];
      let { at, r } = p;
      if (m < n) {
        // (the ball about what is left of it)
        const lo = [9, 9, 9],
          hi = [-9, -9, -9];
        for (let i = 0; i < m; i += 9) for (let q = 0; q < 3; q++) for (const v of [seg[i + q], seg[i + q] + seg[i + 4 + q]]) {
          const w = Math.max(seg[i + 3], seg[i + 3] + seg[i + 7]);
          lo[q] = Math.min(lo[q], v - w);
          hi[q] = Math.max(hi[q], v + w);
        }
        at = lo.map((v, q) => (v + hi[q]) / 2);
        r = Math.hypot(...lo.map((v, q) => (hi[q] - v) / 2));
      }
      out.push({ seg, m: p.m, k: p.k, cut: p.cut, at, r });
      d = Math.min(d, e);
    }
    return out;
  }
}
// Where a line from `o` along `d` first meets the lump: [the place, the way it faces there], or null within `most`.
Clay.prototype.hit = function (o, d, most = 1.6) {
  const M = new Float64Array(KEEP),
    l = Math.hypot(...d),
    e = d.map(v => v / l),
    F = p => this.far(this.list, ...p, M);
  for (let t = 0; t < most; ) {
    const p = o.map((v, i) => v + e[i] * t),
      f = F(p);
    if (f < 0.0004) return [p, [0, 1, 2].map(i => F(p.map((v, j) => v + (i === j ? 0.002 : 0))) - f).map((v, _, a) => v / (Math.hypot(...a) || 1))];
    t += Math.max(0.0004, f * 0.7);
  }
  return null;
};
function turner(p, rx, ry, rz) {
  const [a, b, c, d, e, f] = [Math.cos(rx), Math.sin(rx), Math.cos(ry), Math.sin(ry), Math.cos(rz), Math.sin(rz)];
  // (the way back of Kit.at with the same three turns)
  return (x, y, z, q) => {
    x -= p[0];
    y -= p[1];
    z -= p[2];
    const u = c * x - d * z,
      w = d * x + c * z,
      v = a * y + b * w;
    q[0] = e * u + f * v;
    q[1] = e * v - f * u;
    q[2] = a * w - b * y;
  };
}

// ---------------------------------------------------------------- its skin

// Places from `a` on, by runs [to, how wide a step is there]: no step much wider than the one before.
function places(a, runs) {
  const out = [a];
  let w = runs[0][1];
  for (const [to, step] of runs) {
    for (let at = a; at < to - step * 0.4; at = out[out.length - 1]) {
      w += Math.max(-w * 0.3, Math.min(w * (step > 3.5 ? 0.6 : 0.12), step - w));
      out.push(Math.min(to, at + w));
    }
    a = out[out.length - 1];
  }
  return out;
}
const D = Math.PI / 180;
// The net round the pilot's eye: across from straight behind, up from straight below (degrees), and out (each step that share
// of how far off it is).
export const around = ({ across = [-180, [-150, 9], [-108, 3.2], [-50, 1.4], [50, 0.8], [108, 1.4], [150, 3.2], [180, 9]], up = [-89.95, [-89, 0.3], [-64, 9], [-38, 1.4], [4, 0.8], [40, 0.95], [60, 1.05], [87, 2.4], [89.95, 0.3]], from = 0.2, to = 1.5, out = 0.016, wrap = true } = {}) => ({
  wrap,
  A: places(across[0], across.slice(1)),
  B: places(up[0], up.slice(1)),
  C: Array.from({ length: Math.ceil(Math.log(to / from) / out) + 1 }, (_, i) => from * Math.exp(i * out)),
  at(a, b, c, o) {
    const e = Math.cos(b * D) * c;
    o[0] = Math.sin(a * D) * e;
    o[1] = Math.sin(b * D) * c;
    o[2] = -Math.cos(a * D) * e;
  }
});
// A plain net from corner to corner, `step` wide: for a part that moves.
export function square(lo, hi, step) {
  const l = q => Array.from({ length: Math.ceil((hi[q] - lo[q]) / step) + 1 }, (_, i) => lo[q] + i * step);
  return { A: l(0), B: l(1), C: l(2), at: (a, b, c, o) => ((o[0] = a), (o[1] = b), (o[2] = c)) };
}

const BLOCK = 8;
// Gives the lump `clay` its skin on the net, and that to the Kit `k` as one part. `back`: with the sides turned from him too.
export function skin(k, clay, net, { back = false } = {}) {
  k.one(() => mesh(k, clay, net, back));
}
function mesh(k, clay, { A, B, C, at, wrap }, back) {
  const na = A.length - 1,
    nb = B.length - 1,
    nc = C.length - 1,
    sb = na + 1,
    sc = sb * (nb + 1),
    F = new Float32Array(sc * (nc + 1)).fill(NaN),
    V = new Int32Array(sc * (nc + 1)).fill(-1),
    o = [0, 0, 0],
    M = new Float64Array(KEEP),
    T = new Float64Array(KEEP),
    cells = [];
  const mid = (i0, i1, j0, j1, l0, l1) => {
    at((A[i0] + A[i1]) / 2, (B[j0] + B[j1]) / 2, (C[l0] + C[l1]) / 2, o);
    const m = o.slice();
    let R = 0;
    for (const i of [i0, i1]) for (const j of [j0, j1]) for (const l of [l0, l1]) at(A[i], B[j], C[l], o), (R = Math.max(R, Math.hypot(o[0] - m[0], o[1] - m[1], o[2] - m[2])));
    return [...m, R];
  };
  const h = BLOCK / 2;
  // (what can matter in each room of four by four by four blocks, so that a block need not ask everything)
  const rooms = new Map(),
    room = (i, j, l) => {
      const w = BLOCK * 4,
        [a, b, c] = [i - (i % w), j - (j % w), l - (l % w)],
        key = (c * 4096 + b) * 4096 + a;
      if (!rooms.has(key)) rooms.set(key, clay.near(...mid(a, Math.min(na, a + w), b, Math.min(nb, b + w), c, Math.min(nc, c + w))));
      return rooms.get(key);
    };
  for (let l = 0; l < nc; l += BLOCK)
    for (let j = 0; j < nb; j += BLOCK)
      for (let i = 0; i < na; i += BLOCK) {
        const [x, y, z, R] = mid(i, Math.min(na, i + BLOCK), j, Math.min(nb, j + BLOCK), l, Math.min(nc, l + BLOCK)),
          L = clay.near(x, y, z, R, room(i, j, l));
        if (!L.length || Math.abs(clay.far(L, x, y, z, M)) > R * 1.6 + clay.most) continue;
        // (and again in eight, so that little is worked out that is far from it)
        for (let c = l; c < Math.min(nc, l + BLOCK); c += h)
          for (let b = j; b < Math.min(nb, j + BLOCK); b += h)
            for (let a = i; a < Math.min(na, i + BLOCK); a += h) {
              const a1 = Math.min(na, a + h),
                b1 = Math.min(nb, b + h),
                c1 = Math.min(nc, c + h),
                [u, v, w, r] = mid(a, a1, b, b1, c, c1);
              if (Math.abs(clay.far(L, u, v, w, M)) > r * 1.3 + clay.most) continue;
              const l1 = clay.near(u, v, w, r, L);
              for (let t = c; t <= c1; t++)
                for (let s = b; s <= b1; s++)
                  for (let q = a; q <= a1; q++) {
                    const g = t * sc + s * sb + q;
                    if (F[g] === F[g]) continue;
                    at(A[q], B[s], C[t], o);
                    F[g] = clay.far(l1, o[0], o[1], o[2], M);
                    // (straight behind him the last place is the first)
                    if (wrap && (!q || q === na)) F[g + (q ? -na : na)] = F[g];
                  }
              cells.push([a, a1, b, b1, c, c1, l1]);
            }
      }
  const own = k.out,
    first = own.count;
  for (const [a, a1, b, b1, c, c1, L] of cells)
    for (let t = c; t < c1; t++)
      for (let s = b; s < b1; s++)
        for (let q = a; q < a1; q++) {
          const g = t * sc + s * sb + q;
          let u = 0,
            v = 0,
            w = 0,
            m = 0;
          for (let i = 0; i < 8; i++) if (F[g + (i & 1) + ((i >> 1) & 1) * sb + (i >> 2) * sc] < 0) m++;
          if (!m || m === 8) continue;
          m = 0;
          // (where the surface goes through the cell's edges, and the middle of that)
          const cross = (p, r, x, y, z, ax) => {
            const f = F[p],
              i = f / (f - F[r]);
            if (!(f < 0 !== F[r] < 0)) return;
            u += x + (ax === 0 ? i : 0);
            v += y + (ax === 1 ? i : 0);
            w += z + (ax === 2 ? i : 0);
            m++;
          };
          for (let i = 0; i < 4; i++) {
            const y = i & 1,
              z = i >> 1;
            cross(g + y * sb + z * sc, g + y * sb + z * sc + 1, 0, y, z, 0);
            cross(g + y + z * sc, g + y + z * sc + sb, y, 0, z, 1);
            cross(g + y + z * sb, g + y + z * sb + sc, y, z, 0, 2);
          }
          if (!m) continue;
          at(A[q] + ((A[q + 1] - A[q]) * u) / m, B[s] + ((B[s + 1] - B[s]) * v) / m, C[t] + ((C[t + 1] - C[t]) * w) / m, o);
          const [x, y, z] = o;
          const f = clay.far(L, x, y, z, M),
            n = [0, 0, 0];
          // (which way it faces, from what the net's corners about it say: along each of the net's three ways)
          at(A[q], B[s], C[t], T);
          for (let i = 0; i < 3; i++) {
            const st = i === 0 ? 1 : i === 1 ? sb : sc,
              s1 = i === 0 ? sb : 1,
              s2 = i === 2 ? sb : sc;
            let up = 0;
            for (let j = 0; j < 4; j++) {
              const p = g + (j & 1) * s1 + (j >> 1) * s2,
                // (nearer to where the surface goes through, it counts for more)
                a1 = (i === 0 ? v : u) / m,
                a2 = (i === 2 ? v : w) / m;
              up += (F[p + st] - F[p]) * (j & 1 ? a1 : 1 - a1) * (j >> 1 ? a2 : 1 - a2);
            }
            at(A[q + (i === 0)], B[s + (i === 1)], C[t + (i === 2)], o);
            const e0 = o[0] - T[0],
              e1 = o[1] - T[1],
              e2 = o[2] - T[2],
              ll = up / (e0 * e0 + e1 * e1 + e2 * e2 || 1e-12);
            n[0] += e0 * ll;
            n[1] += e1 * ll;
            n[2] += e2 * ll;
          }
          const l = Math.hypot(...n) || 1;
          // (on to the surface itself: the middle of a cell lies a little off a round one)
          // (as far as half a cell; where that is a long way, it looks again)
          const wide = 0.5 * Math.hypot(x, y, z) * D * Math.max(A[q + 1] - A[q], B[s + 1] - B[s]),
            most = wrap === undefined ? 0.004 : Math.min(0.014, wide),
            to = (d, r) => (Math.max(-most, Math.min(most, d / l)) * r) / l;
          let go = to(f, 0.95);
          if (Math.abs(f / l) > 0.0025) go += to(clay.far(L, x - n[0] * go, y - n[1] * go, z - n[2] * go, T), 0.8);
          V[g] = k.v(x - n[0] * go, y - n[1] * go, z - n[2] * go, ...n, 0, M[6], { c: [M[0], M[1], M[2]], of: GROWN, metal: M[3], rough: M[5] }, M[4], 0, 0);
        }
  // the faces: one across each of the net's edges that goes through the surface
  const P = own.pos,
    N = own.nor,
    // (what turns away from the eye is never drawn: but for a little, as he moves his head)
    away = i => { i *= 3; return P[i] * N[i] + P[i + 1] * N[i + 1] + P[i + 2] * N[i + 2] > 0.25 * Math.hypot(P[i], P[i + 1], P[i + 2]); },
    far = (a, b) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2,
    quad = (a, b, c, d) => {
      if (a < 0 || b < 0 || c < 0 || d < 0 || (!back && away(a) && away(b) && away(c) && away(d))) return;
      const u = [0, 1, 2].map(i => P[c * 3 + i] - P[a * 3 + i]),
        v = [0, 1, 2].map(i => P[d * 3 + i] - P[b * 3 + i]),
        w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        n = [0, 1, 2].map(i => N[a * 3 + i] + N[b * 3 + i] + N[c * 3 + i] + N[d * 3 + i]);
      // (its front is where its corners face)
      const g = w[0] * n[0] + w[1] * n[1] + w[2] * n[2];
      if (g < 0) [b, d] = [d, b];
      if (far(a, c) > far(b, d)) [a, b, c, d] = [b, c, d, a];
      for (const [p, q, r] of [[a, b, c], [a, c, d]]) {
        // (in a crack its corners face every way: what would turn its back on him there is turned round, or he would see through it)
        const [x, y, z] = [P[p * 3], P[p * 3 + 1], P[p * 3 + 2]],
          [u, v] = [q, r].map(i => [P[i * 3] - x, P[i * 3 + 1] - y, P[i * 3 + 2] - z]),
          off = (u[1] * v[2] - u[2] * v[1]) * x + (u[2] * v[0] - u[0] * v[2]) * y + (u[0] * v[1] - u[1] * v[0]) * z > 0;
        !back && off && [p, q, r].some(i => P[i * 3] * N[i * 3] + P[i * 3 + 1] * N[i * 3 + 1] + P[i * 3 + 2] * N[i * 3 + 2] < 0) ? k.tri(p, r, q) : k.tri(p, q, r);
      }
    };
  for (const [a, a1, b, b1, c, c1] of cells)
    for (let t = c; t < c1; t++)
      for (let s = b; s < b1; s++)
        for (let q = a; q < a1; q++) {
          const g = t * sc + s * sb + q,
            f = F[g] < 0,
            l = q ? g - 1 : wrap ? g + na - 1 : -1; // (to the left of the first is the last)
          if (s && t && F[g + 1] < 0 !== f) quad(V[g], V[g - sb], V[g - sb - sc], V[g - sc]);
          if (l >= 0 && t && F[g + sb] < 0 !== f) quad(V[g], V[g - sc], V[l - sc], V[l]);
          if (l >= 0 && s && F[g + sc] < 0 !== f) quad(V[g], V[l], V[l - sb], V[g - sb]);
        }
  // (straight up and straight down the net runs together in a point: the ring round that is filled in, or there is a hole)
  if (wrap)
    for (const s of [0, nb - 1])
      for (let t = 0; t < nc; t++) {
        const g = t * sc + (s ? nb : 0) * sb;
        if (F[g] !== F[g] || F[g + sc] !== F[g + sc] || F[g] < 0 === F[g + sc] < 0) continue;
        const ring = Array.from({ length: na }, (_, q) => V[t * sc + s * sb + q]).filter(v => v >= 0);
        for (let i = 1; i < ring.length - 1; i += 2) quad(ring[0], ring[i], ring[i + 1], ring[Math.min(i + 2, ring.length - 1)]);
      }
}

// Whether the pilot can ever have what lies that way in his view: his head turns 100 degrees to a side, 66 up and 37 down
// (freeLook in sfchase.js), and round that is the picture, at its widest at full boost and on the widest screens. With his
// head right up the top of the picture is well past straight up, so he sees places over and behind him that he could not turn to.
const HEAD = { side: 100.3, up: 65.9, down: -37.3, high: Math.tan((33 * Math.PI) / 180), wide: Math.tan((33 * Math.PI) / 180) * (32 / 9) };
let sight = null;
export function inSight(x, y, z) {
  if (!sight) {
    sight = new Uint8Array(91 * 91); // (every two degrees: to a side, and up)
    const D = Math.PI / 180;
    for (let i = 0; i < 91; i++)
      for (let j = 0; j < 91; j++) {
        const h = Math.sin((j * 2 - 90) * D),
          l = Math.cos((j * 2 - 90) * D);
        look: for (let r = Math.max(0, i * 2 - HEAD.side); r < 184; r += 3)
          for (let q = 0; q <= 26; q++) {
            const p = (HEAD.down + ((HEAD.up - HEAD.down) * q) / 26) * D,
              c = Math.cos(r * D) * l,
              f = h * Math.sin(p) + c * Math.cos(p);
            if (f > 0 && Math.abs(h * Math.cos(p) - c * Math.sin(p)) <= f * HEAD.high && Math.sin(r * D) * l <= f * HEAD.wide) {
              sight[i * 91 + j] = 1;
              break look;
            }
          }
      }
  }
  const across = Math.abs(Math.atan2(x, -z)) * (90 / Math.PI),
    up = (Math.asin(y / (Math.hypot(x, y, z) || 1)) / Math.PI + 0.5) * 90;
  return !!sight[Math.round(across) * 91 + Math.round(up)];
}

// Leaves out what he can never see: the eye stays where it is, so what lies behind something else is not drawn. (After the
// light has been worked out: that goes round corners.)
export function unseen(s) {
  const W = 1800,
    H = 900,
    p = s.pos,
    at = new Float32Array(W * H).fill(1e9),
    n = s.idx.length / 3,
    // each corner: across, up, and how far
    q = new Float32Array(s.count * 3);
  for (let i = 0; i < s.count; i++) {
    const [x, y, z] = [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]],
      l = Math.hypot(x, y, z) || 1e-6;
    q[i * 3] = (Math.atan2(x, -z) / (2 * Math.PI) + 0.5) * W;
    q[i * 3 + 1] = (Math.asin(y / l) / Math.PI + 0.5) * H;
    q[i * 3 + 2] = l;
  }
  const each = (t, wide, fn) => {
      let [a, b, c] = [s.idx[t * 3] * 3, s.idx[t * 3 + 1] * 3, s.idx[t * 3 + 2] * 3],
        [ax, ay, bx, by, cx, cy] = [q[a], q[a + 1], q[b], q[b + 1], q[c], q[c + 1]];
      if (bx - ax > W / 2) bx -= W;
      if (ax - bx > W / 2) bx += W;
      if (cx - ax > W / 2) cx -= W;
      if (ax - cx > W / 2) cx += W;
      const S = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax),
        x0 = Math.floor(Math.min(ax, bx, cx) - wide),
        x1 = Math.ceil(Math.max(ax, bx, cx) + wide),
        y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - wide)),
        y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy) + wide));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const u = ((bx - ax) * (y + 0.5 - ay) - (by - ay) * (x + 0.5 - ax)) / S,
            v = ((cy - ay) * (x + 0.5 - ax) - (cx - ax) * (y + 0.5 - ay)) / S;
          if (!wide && !(u >= 0 && v >= 0 && u + v <= 1)) continue;
          const d = wide ? Math.min(q[a + 2], q[b + 2], q[c + 2]) : q[a + 2] * (1 - u - v) + q[b + 2] * v + q[c + 2] * u;
          if (fn(y * W + (((x % W) + W) % W), d)) return true;
        }
      return false;
    };
  // (what spans many degrees over his head or under him is not where this flat picture would have it: it hides nothing, and stays)
  const round = t => {
    const [a, b, c] = [0, 1, 2].map(i => q[s.idx[t * 3 + i] * 3] / W),
      w = (u, v) => { const d = Math.abs(u - v); return Math.min(d, 1 - d); };
    return Math.max(w(a, b), w(b, c), w(c, a)) > 0.09;
  };
  // (nor does a side that is turned away from him: it is not drawn, and he sees what lies behind it)
  const away = t => {
    const [a, b, c] = [0, 1, 2].map(i => s.idx[t * 3 + i] * 3),
      [ux, uy, uz, vx, vy, vz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2], p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    return (uy * vz - uz * vy) * p[a] + (uz * vx - ux * vz) * p[a + 1] + (ux * vy - uy * vx) * p[a + 2] >= 0;
  };
  for (let t = 0; t < n; t++) if (!round(t) && !away(t)) each(t, 0, (i, d) => { if (d < at[i]) at[i] = d; });
  // (what shows only through a gap narrower than a dot of this picture must stay: the farthest of nine counts)
  const past = new Float32Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let m = 0;
      for (let j = Math.max(0, y - 1); j <= Math.min(H - 1, y + 1); j++) for (let i = -1; i < 2; i++) m = Math.max(m, at[j * W + ((x + i + W) % W)]);
      past[y * W + x] = m;
    }
  const keep = [];
  // (nor what is where his head never turns: looked for at the corners, half way along the sides and in the middle)
  const never = t => {
    const P = [0, 1, 2].map(i => s.idx[t * 3 + i] * 3),
      see = (a, b, c) => inSight(p[a] + p[b] + p[c], p[a + 1] + p[b + 1] + p[c + 1], p[a + 2] + p[b + 2] + p[c + 2]);
    return !(see(...P) || P.some((i, j) => see(i, i, i) || see(i, i, P[(j + 1) % 3]) || see(i, P[(j + 1) % 3], P[(j + 1) % 3])));
  };
  for (let t = 0; t < n; t++) if (!never(t) && (round(t) || each(t, 0.7, (i, d) => d < past[i] + 0.004))) keep.push(s.idx[t * 3], s.idx[t * 3 + 1], s.idx[t * 3 + 2]);
  // (and the corners that nothing uses any more)
  const to = new Int32Array(s.count).fill(-1),
    old = { pos: 3, nor: 3, uv: 2, tint: 4, look: 4, part: 2 };
  let m = 0;
  for (const i of keep) if (to[i] < 0) to[i] = m++;
  for (const f in old) {
    const w = old[f],
      a = new Array(m * w);
    for (let i = 0; i < to.length; i++) if (to[i] >= 0) for (let j = 0; j < w; j++) a[to[i] * w + j] = s[f][i * w + j];
    s[f] = a;
  }
  s.idx = keep.map(i => to[i]);
}

// ---------------------------------------------------------------- what is finer than the net

// Corners by themselves, `P` [x, y, z, what it is made of], and the faces `F` between them: each corner faces as the faces
// about it do, the large ones counting for more, so that a flat stays flat up to its edge. `face`: which way is out, for a
// place on it (none: towards the pilot).
export function sheet(k, P, F, face = p => [-p[0], -p[1], -p[2]]) {
  k.one(() => {
    const N = P.map(() => [0, 0, 0]);
    let out = 0;
    for (const [a, b, c] of F) {
      const u = [0, 1, 2].map(i => P[b][i] - P[a][i]),
        v = [0, 1, 2].map(i => P[c][i] - P[a][i]),
        n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
        f = face(P[a]);
      out += n[0] * f[0] + n[1] * f[1] + n[2] * f[2];
      for (const q of [a, b, c]) for (let i = 0; i < 3; i++) N[q][i] += n[i];
    }
    const s = out < 0 ? -1 : 1,
      V = P.map(([x, y, z, m], i) => k.v(x, y, z, ...N[i].map(v => v * s), 0.5, m[6], { c: [m[0], m[1], m[2]], of: GROWN, metal: m[3], rough: m[5] }, m[4], 0, 0));
    for (const [a, b, c] of F) s > 0 ? k.tri(V[a], V[b], V[c]) : k.tri(V[a], V[c], V[b]);
  });
}
// A section carried round or along: `at(i)`, for each of `n` stations, its places [x, y, z, what of]. `closed`: the last joins the first.
export function sweep(k, n, at, { closed = true, face } = {}) {
  const P = [],
    F = [];
  let w = 0;
  for (let i = 0; i < n; i++) (w = at(i).length), P.push(...at(i));
  for (let i = 0; i < (closed ? n : n - 1); i++) for (let j = 0; j < w - 1; j++) { const [a, b] = [i * w + j, ((i + 1) % n) * w + j]; F.push([a, b, b + 1], [a, b + 1, a + 1]); }
  sheet(k, P, F, face);
}
// A plate with worked edges laid on a surface. `on(u, v, h)`: the place at u, v (metres along it) and `h` above it; `rim`: its
// outline there; `edge`: from the outside in, [how far in, how high, what of]; `rings`: how often the rest is cut up;
// `dome`: how much higher its middle is.
export function tile(k, on, rim, edge, { rings = 2, dome = 0, face } = {}) {
  const n = rim.length,
    turn = rim.reduce((s, [x, y], i) => { const [u, v] = rim[(i + 1) % n]; return s + x * v - y * u; }, 0) > 0 ? 1 : -1,
    side = rim.map((p, i) => { const [a, b] = [rim[(i + n - 1) % n], rim[(i + 1) % n]], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1; return [(-d[1] / l) * turn, (d[0] / l) * turn]; }),
    P = [],
    F = [],
    [last, high, m] = edge[edge.length - 1],
    inner = rim.map(([x, y], i) => [x + side[i][0] * last, y + side[i][1] * last]),
    mid = [0, 1].map(q => inner.reduce((s, p) => s + p[q], 0) / n);
  for (const [d, h, m] of edge) rim.forEach(([x, y], i) => P.push([...on(x + side[i][0] * d, y + side[i][1] * d, h), m]));
  for (let r = 1; r < rings; r++) { const t = r / rings; inner.forEach(p => P.push([...on(lerp(p[0], mid[0], t), lerp(p[1], mid[1], t), high + dome * (1 - (1 - t) ** 2)), m])); }
  P.push([...on(...mid, high + dome), m]);
  const w = edge.length + rings - 1;
  for (let r = 0; r < w - 1; r++) for (let i = 0; i < n; i++) { const [a, b] = [r * n + i, r * n + ((i + 1) % n)]; F.push([a, b, b + n], [a, b + n, a + n]); }
  for (let i = 0; i < n; i++) F.push([(w - 1) * n + i, (w - 1) * n + ((i + 1) % n), w * n]);
  sheet(k, P, F, face);
}
const lerp = (a, b, t) => a + (b - a) * t;
// Corners `C` in a plane, each rounded by `r`, with a place about every `step` along the straights.
export function rounded(C, r, step = 0.06, seg = 4) {
  const out = [];
  C.forEach((p, i) => {
    const [a, b] = [C[(i + C.length - 1) % C.length], C[(i + 1) % C.length]],
      to = q => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), t = Math.min(0.48, r / l); return [lerp(p[0], q[0], t), lerp(p[1], q[1], t)]; },
      [s, e] = [to(a), to(b)];
    if (out.length) { const f = out[out.length - 1], m = Math.floor(Math.hypot(s[0] - f[0], s[1] - f[1]) / step); for (let j = 1; j <= m; j++) out.push([lerp(f[0], s[0], j / (m + 1)), lerp(f[1], s[1], j / (m + 1))]); }
    for (let j = 0; j <= seg; j++) { const t = j / seg, u = 1 - t; out.push([0, 1].map(q => u * u * s[q] + 2 * u * t * p[q] + t * t * e[q])); }
  });
  const [f, s] = [out[out.length - 1], out[0]],
    m = Math.floor(Math.hypot(s[0] - f[0], s[1] - f[1]) / step);
  for (let j = 1; j <= m; j++) out.push([lerp(f[0], s[0], j / (m + 1)), lerp(f[1], s[1], j / (m + 1))]);
  return out;
}

// A fine cord or lip laid on the lump, of what the lump is made of.
export function cord(k, path, rad, m, o = {}) {
  const s = k.out,
    from = s.count,
    ends = k.ends.length,
    sinew = o.sinew;
  limb(k, path, rad, { of: sinew ? SINEW : GROWN, c: m.slice(0, 3), metal: sinew ? 0.3 : m[3], rough: m[5] }, { seg: 10, steps: 5, ...o });
  // (a ring has no ends; `tip`: it runs out into a point of its own, `2`: at both ends)
  if (o.close === false || o.tip === 2) k.ends.length = ends;
  else if (o.tip) k.ends.length -= 1;
  for (let v = from; v < s.count; v++) {
    s.look[v * 4 + 3] = sinew ? m[6] : m[4];
    if (!sinew) (s.uv[v * 2] = 0.3), (s.uv[v * 2 + 1] = m[6]);
    s.part[v * 2 + 1] = 0;
  }
}
// A ring's `n` places, and the few more a line needs to come round smoothly.
export const loop = (n, fn) => Array.from({ length: n + 3 }, (_, i) => fn((((i - 1) % n) + n) % n, i));

// Something that glows: a drop of light under skin, `w` by `h`, that shines as the lamp `name` does. `edge`: one of a row
// that lights up to there.
export function drop(k, w, h, hex, name, { level = 1.6, edge = 0, high = 0.5, seg = 20 } = {}) {
  const s = { of: SHEET, c: rgb(hex).map(v => v + 0.02), metal: 0, rough: 0.3 },
    [u, v] = k.sheet.white,
    first = k.out.count,
    d = Math.min(w, h) * high,
    R = 5;
  for (let j = 0; j <= R; j++)
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * (Math.PI * 2),
        b = (j / R) * Math.PI * 0.5,
        r = Math.cos(b),
        n = [(Math.cos(a) * r) / w, (Math.sin(a) * r) / h, Math.sin(b) / d / 2];
      k.v((Math.cos(a) * r * w) / 2, (Math.sin(a) * r * h) / 2, Math.sin(b) * d, ...n, u, v, s, edge, LAMP[name], level);
    }
  for (let j = 0; j < R; j++)
    for (let i = 0; i < seg; i++) {
      const q = first + j * (seg + 1) + i;
      k.tri(q, q + 1, q + seg + 2);
      k.tri(q, q + seg + 2, q + seg + 1);
    }
}
