// What the living ships' cabins are made of (sfcabinsgrown.js), next to what all the others are (sfcockpitlook.js): coral or
// bark, bone or stem, flesh or leaf, sinew. Their surfaces are laid on from three sides at once by where a place is, so that
// a rib runs into a wall with no seam; bone and flesh begin where the coral's height lets them, not along a line; hollows are
// dark and ridges rubbed; and thin places let light through and glow. The light of the ship's own organs on what is near them,
// and how much of the windows each place sees, are worked out once when the cabin is made (`lightGrown`).
//
// The WebGPU twins are `sfPitGrown`, `sfPitSekot` and `sfPitCov` in gpu/programs-sf.js: change both together.

import { LIGHT, PIT_VERT, ROWS, noise, random, reliefOf } from './sfcockpitlook.js';
import { GROWN, SINEW } from './sfcabinsclay.js';

const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The nearest of `c` by `c` scattered places to every dot of the square, which repeats: `fn(dot, how far in cells, how far the
// next one, a number of its own 0 to 1)`. (`e`: how many up the picture, if they are to be long or flat.)
function cells(n, c, r, fn, e = c) {
  const px = Float32Array.from({ length: c * e }, r),
    py = Float32Array.from({ length: c * e }, r),
    own = Float32Array.from({ length: c * e }, r),
    k = c / n,
    m = e / n;
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const u = x * k,
        v = y * m,
        i = u | 0,
        j = v | 0;
      let a = 9,
        b = 9,
        id = 0;
      for (let q = -1; q < 2; q++)
        for (let p = -1; p < 2; p++) {
          const w = ((j + q + e) % e) * c + ((i + p + c) % c),
            dx = i + p + px[w] - u,
            dy = j + q + py[w] - v,
            d = dx * dx + dy * dy;
          if (d < a) (b = a), (a = d), (id = w);
          else if (d < b) b = d;
        }
      fn(y * n + x, Math.sqrt(a), Math.sqrt(b), own[id]);
    }
}
const sheets = (n, k) => Array.from({ length: k }, () => new Float32Array(n * n));
// A picture of heights 0 to 1 (its fourth channel), its slopes and how rough it is.
const made = (h, R, n, deep) => {
  let lo = 1e9,
    hi = -1e9;
  for (const v of h) (lo = Math.min(lo, v)), (hi = Math.max(hi, v));
  const t = h.map(v => (v - lo) / (hi - lo));
  return reliefOf(h, n, n, deep, R, t);
};

export const GROWN_SURFACES = {
  // Rock that polyps built: crusts one over the other, their edges broken, pores of three sizes with a lip round each
  coral(n) {
    const r = random(71),
      [h, a, b, w, R] = sheets(n, 5);
    for (const [c, g] of [[4, 1], [9, 0.6], [19, 0.36], [41, 0.2]]) noise(a, n, c, g, r);
    for (const [c, g] of [[7, 0.8], [23, 0.5], [70, 0.3]]) noise(b, n, c, g, r);
    noise(w, n, 90, 0.5, r);
    noise(w, n, 230, 0.5, r);
    for (let i = 0; i < n * n; i++) {
      const s = a[i] * 3.2 + 8,
        f = s - Math.floor(s);
      h[i] = (Math.floor(s) + smoothstep(0.68, 0.98, f)) * 1.1 + a[i] * 1.2 - Math.abs(b[i]) * 1.5 + w[i] * 0.75;
      R[i] = 0.62 + 0.16 * w[i] - 0.1 * b[i];
    }
    for (const [c, most, deep, share] of [[13, 0.4, 6, 0.5], [31, 0.44, 3.2, 0.55], [84, 0.46, 1.5, 0.6]])
      cells(n, c, r, (i, d, _, own) => {
        if (own > share) return;
        const q = d / (most * (0.45 + 0.55 * (own / share)));
        if (q < 1) (h[i] -= deep * (1 - q ** 4)), (R[i] += 0.14 * (1 - q));
        else if (q < 1.5) h[i] += deep * 0.24 * (1.5 - q) * 2;
      });
    return made(h, R, n, 0.2);
  },
  // Old bone: long grain, pores in rows along it, and a few cracks
  bone(n) {
    const r = random(83),
      [h, a, R] = sheets(n, 3);
    noise(h, n, 40, 0.7, r, 5);
    noise(h, n, 120, 0.4, r, 12);
    noise(h, n, 9, 1.2, r, 3);
    noise(a, n, 11, 1, r);
    noise(R, n, 13, 0.12, r);
    cells(n, 7, r, (i, d, e, own) => { const c = e - d; if (own > 0.35 && c < 0.035) h[i] -= 2.4 * (1 - c / 0.035); });
    cells(n, 60, r, (i, d, _, own) => { if (own < 0.3 + 0.3 * a[i] && d < 0.3) h[i] -= 2.2 * (1 - (d / 0.3) ** 3); });
    for (let i = 0; i < n * n; i++) R[i] += 0.5 + 0.05 * a[i];
    return made(h, R, n, 0.2);
  },
  // Flesh: folds that wander and never cross, small blisters on them, wet
  flesh(n) {
    const r = random(97),
      [h, a, b, w, R] = sheets(n, 5);
    for (const [c, g] of [[6, 1], [13, 0.5]]) noise(a, n, c, g, r), noise(b, n, c, g, r);
    noise(w, n, 27, 1, r);
    noise(w, n, 58, 0.35, r);
    noise(R, n, 8, 0.14, r);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x,
          u = (x + Math.round(a[i] * n * 0.035) + n) % n,
          v = (y + Math.round(b[i] * n * 0.035) + n) % n,
          f = Math.min(1, Math.abs(w[v * n + u]) * 2.1);
        h[i] = 5.2 * f * f * (3 - 2 * f) + a[i] * 0.9;
        R[i] += 0.36 + 0.2 * (1 - f);
      }
    cells(n, 72, r, (i, d) => { const q = Math.max(0, 1 - d / 0.62); h[i] += 0.85 * q * q * (3 - 2 * q); });
    return made(h, R, n, 0.17);
  },
  // Sinew: strands side by side (they run up the picture), some thick, some split
  sinew(n) {
    const r = random(103),
      [h, a, b, R] = sheets(n, 4);
    noise(a, n, 5, 1, r, 3);
    noise(b, n, 26, 1, r, 2);
    noise(h, n, 90, 0.6, r, 4);
    noise(h, n, 260, 0.35, r, 8);
    noise(R, n, 17, 0.12, r, 5);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x,
          f = Math.abs(Math.sin((x / n) * Math.PI * 22 + a[i] * 3.4 + b[i] * 0.7));
        h[i] += 3 * Math.sqrt(f);
        R[i] += 0.4 + 0.18 * (1 - f);
      }
    return made(h, R, n, 0.2);
  },
  // Bark: plates that part along sharp cracks, longer than wide (they run up the picture), finer cracks across each, fibres and
  // grit in their skin, a pale crust here and there
  bark(n) {
    const r = random(181),
      [h, a, b, f, w, R] = sheets(n, 6),
      crack = Float32Array.from({ length: n * n }, () => 1);
    for (const [c, g] of [[6, 1], [15, 0.6], [37, 0.3]]) noise(a, n, c, g, r), noise(b, n, c, g, r);
    noise(f, n, 170, 0.7, r, 46);
    noise(f, n, 330, 0.5, r, 120);
    noise(w, n, 90, 0.5, r);
    noise(w, n, 260, 0.6, r);
    noise(R, n, 13, 0.14, r);
    // (each net is drawn, and then taken from a place a little beside, so that no crack runs straight)
    for (const [c, e, wide, deep, bend, some] of [[17, 5, 0.15, 5, 0.026, 0], [44, 17, 0.14, 2.4, 0.013, 0.2], [96, 44, 0.2, 0.8, 0.005, 0.4]]) {
      const net = new Float32Array(n * n);
      cells(n, c, r, (i, d1, d2, own) => (net[i] = own < some ? 1 : smoothstep(wide * 0.12, wide * (0.6 + 0.9 * own), d2 - d1)), e);
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const i = y * n + x,
            u = (x + Math.round(a[i] * n * bend) + n) % n,
            v = (y + Math.round(b[i] * n * bend) + n) % n,
            q = net[v * n + u];
          // (some stretches of a crack have grown shut again)
          const open = smoothstep(-0.75, 0.15, a[(i + n * 311) % (n * n)] + (deep > 4 ? 0.35 : 0));
          h[i] -= deep * (1 - q) * open;
          crack[i] = Math.min(crack[i], 1 - (1 - q) * open * (deep < 2 ? 0.5 : 1));
        }
    }
    for (let i = 0; i < n * n; i++) {
      const crust = smoothstep(0.35, 0.75, a[i] * 0.7 + w[i] * 0.45);
      h[i] += crack[i] * (f[i] * 2 + w[i] * 1.1 + a[i] * 1.6 + crust * 1.2);
      R[i] += 0.7 - 0.1 * crack[i] + 0.09 * f[i] + 0.1 * crust;
    }
    return made(h, R, n, 0.2);
  },
  // A stem: skin with fine fibres (they run up the picture), split here and there, and small pale slits that lie across it
  stem(n) {
    const r = random(191),
      [h, a, b, R] = sheets(n, 4);
    for (const [c, g] of [[7, 1], [19, 0.5]]) noise(a, n, c, g, r), noise(b, n, c, g, r);
    noise(h, n, 80, 0.55, r, 22);
    noise(h, n, 210, 0.7, r, 60);
    noise(h, n, 340, 0.45, r, 200);
    noise(h, n, 48, 0.6, r);
    noise(R, n, 11, 0.1, r);
    const net = new Float32Array(n * n);
    cells(n, 34, r, (i, d1, d2, own) => (net[i] = smoothstep(0.02, 0.1 + 0.12 * own, d2 - d1)), 6);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x,
          shut = smoothstep(-0.1, 0.5, a[(i + n * 311) % (n * n)] + b[i] * 0.5),
          q = 1 - (1 - net[((y + Math.round(b[i] * n * 0.03) + n) % n) * n + ((x + Math.round(a[i] * n * 0.016) + n) % n)]) * (1 - shut);
        h[i] += 2.2 * q + a[i] * 0.8;
        R[i] += 0.5 + 0.12 * (1 - q) + 0.05 * h[i] * 0.2;
      }
    cells(n, 26, r, (i, d, _, own) => {
      const q = d / (0.3 + 0.3 * own);
      if (own < 0.4 && q < 1) h[i] += 2.1 * (1 - q * q) - 3.4 * Math.max(0, 1 - q * 2.6);
    }, 70);
    return made(h, R, n, 0.17);
  },
  // A leaf: skin between fine veins that part into a net, a finer net inside that, clouded where it is older
  leaf(n) {
    const r = random(199),
      [h, a, R] = sheets(n, 3);
    for (const [c, g] of [[4, 1.5], [9, 1.1], [23, 0.7], [60, 0.4]]) noise(a, n, c, g, r);
    noise(R, n, 11, 0.1, r);
    cells(n, 26, r, (i, d, e) => { const q = smoothstep(0, 0.13, e - d); h[i] += 0.85 * q; R[i] += 0.06 * (1 - q); });
    cells(n, 74, r, (i, d, e) => (h[i] += 0.7 * smoothstep(0, 0.2, e - d)));
    cells(n, 170, r, (i, d, e) => (h[i] += 0.45 * smoothstep(0, 0.35, e - d)));
    for (let i = 0; i < n * n; i++) (h[i] += a[i]), (R[i] += 0.4);
    return made(h, R, n, 0.12);
  },
  // Metal folded and drawn out many times: bands that wander, hardly to be felt
  alloy(n) {
    const r = random(131),
      [h, a, b, w, R] = sheets(n, 5);
    for (const [c, g] of [[3, 1], [7, 0.5], [15, 0.22]]) noise(a, n, c, g, r);
    for (const [c, g] of [[5, 1], [11, 0.5]]) noise(b, n, c, g, r);
    noise(w, n, 140, 0.4, r, 3);
    noise(R, n, 6, 0.1, r);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x,
          u = (x + Math.round(b[i] * n * 0.05) + n) % n,
          v = (y + Math.round(a[i] * n * 0.05) + n) % n,
          f = a[v * n + u]; // (clouds, and no rings in them: those looked like a fault of the picture)
        h[i] = f * 0.55 + 0.25 * a[i] + w[i] * 0.12;
        R[i] += 0.5 + 0.07 * f + 0.06 * w[i];
      }
    return made(h, R, n, 0.05);
  },
  // Long bands drawn the whole length of a plate, a fine line beside each, and here and there a slot let into one
  chased(n) {
    const r = random(149),
      [h, w, R] = sheets(n, 3);
    noise(w, n, 60, 0.35, r, 4);
    noise(R, n, 9, 0.08, r);
    const rows = [],
      slots = [];
    for (let y = 0; y < 1; ) {
      let t = [0.035, 0.05, 0.09, 0.16][Math.floor(r() * 4)];
      if (1 - y - t < 0.05) t = 1 - y;
      rows.push([y, y + t, r()]);
      if (t > 0.08 && r() < 0.75) slots.push([r(), y + t / 2, 0.05 + 0.12 * r(), 0.007 + 0.006 * r()]);
      y += t;
    }
    for (let y = 0; y < n; y++) {
      const v = y / n,
        [y0, y1, own] = rows.find(q => v < q[1]),
        d = Math.min(v - y0, y1 - v),
        lip = smoothstep(0, 0.005, d),
        line = own > 0.3 ? 1 - smoothstep(0.0006, 0.002, Math.abs(v - y0 - 0.011)) : 0;
      for (let x = 0; x < n; x++) {
        const i = y * n + x;
        let slot = 0;
        for (const [sx, sy, sl, sr] of slots) {
          const u = Math.abs(((x / n - sx + 1.5) % 1) - 0.5),
            e = Math.hypot(Math.max(0, u - sl), v - sy) - sr;
          slot = Math.max(slot, 1 - smoothstep(-0.0035, 0.0005, e));
        }
        h[i] = 5.5 * lip - 2.2 * line - 4.5 * slot + ((v - y0) / (y1 - y0)) * 1.4 + w[i] * 0.3 + own * 0.7;
        R[i] += 0.42 + 0.14 * (own - 0.5) + 0.3 * (1 - lip) + 0.12 * line + 0.15 * slot + 0.1 * w[i];
      }
    }
    return made(h, R, n, 0.16);
  },
  // Padding pressed into small hexagons
  hexes(n) {
    const r = random(157),
      [h, w, R] = sheets(n, 3),
      a = 26,
      b = 30; // (rows and columns that repeat: near enough to even sides)
    noise(w, n, 110, 0.5, r);
    noise(R, n, 9, 0.1, r);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x,
          u = (x / n) * a,
          v = (y / n) * b;
        let d1 = 9,
          d2 = 9;
        for (let q = Math.floor(v) - 1; q < v + 2; q++)
          for (let p = Math.floor(u) - 1; p < u + 2; p++) {
            const e = Math.hypot(p + (q & 1 ? 0.5 : 0) - u, (q - v) * 0.866);
            if (e < d1) (d2 = d1), (d1 = e);
            else if (e < d2) d2 = e;
          }
        const f = smoothstep(0.02, 0.26, d2 - d1);
        h[i] = 3.4 * f + 0.5 * (1 - d1) + w[i] * 0.35;
        R[i] += 0.5 + 0.14 * (1 - f) + 0.08 * w[i];
      }
    return made(h, R, n, 0.2);
  },
  // Ribbed rubber (its ribs lie across the picture's height)
  ribs(n) {
    const r = random(163),
      [h, w, R] = sheets(n, 3);
    noise(w, n, 80, 0.4, r);
    noise(R, n, 9, 0.08, r);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = y * n + x,
          f = Math.sqrt(Math.abs(Math.sin((y / n) * Math.PI * 24)));
        h[i] = 4 * f + w[i] * 0.4;
        R[i] += 0.5 + 0.1 * (1 - f);
      }
    return made(h, R, n, 0.2);
  }
};

// ---------------------------------------------------------------- the material

// As sfcockpitlook.js, but: paint, metal, soft and tread are coral, bone, flesh and sinew; a corner of the skin has bone, how rough and flesh in `look`
// and in `uv` how much of the windows it sees (what sees none of them gets no sun either: the map of the windows knows no walls inside) and how much light goes through it (sinew: those two in place of bone and flesh);
// `part.y` is the light of the organs near by, whose color is in cabin[7].w, [8].w and [9].w.
const frag = own => `precision highp float;
uniform sampler2D paint; uniform sampler2D metal; uniform sampler2D soft; uniform sampler2D tread; uniform sampler2D wear; uniform sampler2D sheet; uniform sampler2D relief;
varying vec3 vP; varying vec3 vN; varying vec2 vUv; varying vec4 vTint; varying vec4 vLook; varying vec2 vPart;
${LIGHT}
float ggx(float nh, float a) { float a2 = a * a; float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
vec3 W3, PX, PY;
// (rough, height) and into b how it leans
vec2 three(sampler2D t, float s, vec3 o, float deep, inout vec3 b) { vec2 r = vec2(0.0); vec4 d; vec3 p = vP * s + o;
  if (W3.x > 0.02) { d = textureGrad(t, p.zy, PX.zy * s, PY.zy * s); r += d.ba * W3.x; b.zy += (d.xy * 2.0 - 1.0) * W3.x * deep; }
  if (W3.y > 0.02) { d = textureGrad(t, p.xz, PX.xz * s, PY.xz * s); r += d.ba * W3.y; b.xz += (d.xy * 2.0 - 1.0) * W3.y * deep; }
  if (W3.z > 0.02) { d = textureGrad(t, p.xy, PX.xy * s, PY.xy * s); r += d.ba * W3.z; b.xy += (d.xy * 2.0 - 1.0) * W3.z * deep; }
  return r; }
void main() {
  vec3 N = normalize(vN), V = normalize(-vP); bool hull = vPart.x < -0.5; if (dot(N, V) < 0.0 && hull) N = -N;
  PX = dFdx(vP); PY = dFdy(vP); vec2 ux = dFdx(vUv), uy = dFdy(vUv);
  W3 = abs(N); W3 *= W3; W3 *= W3; W3 = max(W3 / (W3.x + W3.y + W3.z) - 0.02, 0.0); W3 /= W3.x + W3.y + W3.z;
  float kind = vLook.x, rough = vLook.z, met = 0.0, emit = 0.0, ao = vTint.a, win = 1.0, clear = 0.0, meat = 0.0, near = 0.0, lamp = 0.0; vec3 base = vTint.rgb, glow = vec3(0.0), b = vec3(0.0);
  vec2 stain = three(wear, 0.8, vec3(0.31), 0.0, b); b = vec3(0.0);
  if (kind > 3.5 && kind < 4.5) {
    vec4 c = textureGrad(sheet, vUv, ux, uy), d = textureGrad(relief, vUv, ux, uy);
    glow = c.rgb * c.rgb * vTint.rgb; base = glow; emit = c.a; rough = d.b; met = d.a; win = 0.3; lamp = step(rough, 5.0) * step(vLook.z, 0.4);
    vec2 e = d.xy * 2.0 - 1.0; vec3 p2 = cross(PY, N), p1 = cross(N, PX), T = p2 * ux.x + p1 * uy.x, B = p2 * ux.y + p1 * uy.y; float inv = max(dot(T, T), dot(B, B)); if (inv > 0.0) b = (T * e.x + B * e.y) / sqrt(inv);
    if (lamp > 0.5) { vec3 b2 = vec3(0.0); vec2 f = three(soft, 11.0, vec3(0.7), 0.8, b2); b = b2; float c0 = max(dot(N, V), 0.0); glow *= (0.1 + 1.25 * c0 * c0) * (0.45 + 0.8 * f.y); rough = 0.16; }
  } else if (kind > 5.5) {
    vec4 d = textureGrad(tread, vUv, ux, uy); float h = d.a; win = vLook.y; clear = vLook.w; near = vPart.y; meat = 1.0;
    base *= mix(vec3(0.2, 0.13, 0.12), vec3(1.25, 1.2, 1.15), h) * (0.7 + 0.6 * stain.y); rough += (d.b - 0.5) * 0.8 + 0.2 * (1.0 - h);
    vec2 e = d.xy * 2.0 - 1.0; vec3 p2 = cross(PY, N), p1 = cross(N, PX), T = p2 * ux.x + p1 * uy.x, B = p2 * ux.y + p1 * uy.y; float inv = max(dot(T, T), dot(B, B)); if (inv > 0.0) b = (T * e.x + B * e.y) * 1.2 / sqrt(inv);
    ao *= 0.35 + 0.65 * h;
  } else {
${own}  }
  N = normalize(N + b); rough = clamp(rough, 0.14, 1.0); float turned = dot(N, V), nv = clamp(turned, 0.02, 1.0), a = rough * rough; vec3 F0 = mix(vec3(0.04), base, met), own = vec3(cabin[7].w, cabin[8].w, cabin[9].w);
  if (hull) win = 1.0;
  vec3 L = cabin[0].xyz; float nd = dot(N, L), nl = max(nd, 0.0), through = max(clear, meat * 0.12), lit = 1.0; if (!hull && (nl > 0.0 || through > 0.01)) { lit = openAt(vP, L, kind > 4.5 ? 2.4 : 0.0); if (kind > 4.5) lit *= smoothstep(0.01, 0.13, win); }
  vec3 sun = cabin[1].rgb * (lit * cabin[0].w), sunD = sun * (nl * mix(0.3, 1.0, ao) + through * max(0.35 - nd, 0.0) * vec3(1.0, 0.45, 0.28));
  vec3 amb = skyAt(N) * (0.035 + 1.25 * win) * ao; if (!hull) amb += cabin[12].rgb * (0.8 - 0.2 * dot(N, L)) * ao;
  vec3 R = reflect(-V, N), env = skyAt(R) * (hull ? 1.0 : openAt(vP, R, max(2.0 + rough * 6.0, 5.6 * meat)) * (kind > 4.5 ? smoothstep(0.0, 0.1, win) : 1.0)) + skyAt(-R) * 0.04;
  for (int i = 0; i < 2; i++) { vec4 g = cabin[5 + i]; vec3 to = g.xyz - vP; float s2 = dot(to, to); to *= inversesqrt(s2 + 1e-5); vec3 c = cabin[7 + i].rgb / (1.0 + s2 * g.w) * (hull ? 0.0 : 1.0);
    amb += c * (0.2 + 0.8 * max(dot(N, to), 0.0)) * ao; env += c * 1.6 * pow(max(dot(R, to), 0.0), mix(40.0, 3.0, rough)); }
  amb += own * near * mix(0.4, 1.0, ao);
  if (cabin[10].w > 0.0) { vec3 f = cabin[9].xyz; float hit = hull ? 1.0 : openAt(vP, f, 2.0); amb += cabin[10].rgb * (hit * max(dot(N, f), 0.0) + 0.12 * win) * ao; }
  vec3 H = normalize(L + V); float nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0); vec3 F = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0);
  float k = a * 0.5, vis = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)); vec3 Fe = (F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0)) * (1.0 - 0.7 * rough); if (kind > 4.5) Fe *= smoothstep(-0.3, 0.04, turned); // (a skin in a fold that leans away from him is no mirror)
  vec3 col = base * (1.0 - met) * (sunD + amb) + sun * nl * F * min(ggx(nh, max(a, 0.03)) * vis, 12.0) * ao + (env + own * near * 0.5) * Fe * ao;
  // (thin skin: lit from behind by the sky, and by what glows in it)
  if (kind > 4.5) col += (own * cabin[${ROWS}].x * (0.5 + 0.5 * nv) * smoothstep(0.8, 0.99, kind > 5.5 ? 0.0 : vUv.y) + skyAt(-N) * win * 0.16) * clear * clear * (0.25 + 2.2 * base / (max(base.r, max(base.g, base.b)) + 0.02));
  int n = int(vPart.x + 0.5) - 1; float level = cabin[4].w, edge = vLook.w; bool one = kind < 4.5 && vPart.x > 0.5; if (one) level = cabin[${ROWS} + n / 4][n % 4];
  if (kind < 4.5 && edge > 0.0) level = step(edge, level);
  if (lamp > 0.5) col = col * 0.3 + glow * (0.035 + min(level * vPart.y, 3.0) * 0.8);
  else if (one) { float ink = smoothstep(0.015, 0.05, emit) * (1.0 - smoothstep(0.12, 0.8, emit)), on = smoothstep(0.16, 0.24, level / clamp(cabin[4].w / 0.55, 0.4, 1.0)); col = col * 0.25 * (1.0 - 0.96 * ink * on) + glow * (0.63 * ink * (1.0 - on) + min(emit, emit * emit * 1.15) * level * vPart.y * (1.0 - ink)); }
  else if (emit > 0.02 && emit < 0.12) col += glow * emit * 7.0; else if (kind < 4.5) col += glow * emit * level * vPart.y;
  gl_FragColor = vec4(seen(col, gl_FragCoord.xy), 1.0);
}`;
// Coral, and the bone and flesh that come out of it. `crust`, `stem`: how the pictures of the first two are laid on.
const living = (crust, stem) => `    float bone = vLook.y, flesh = vLook.w; win = vUv.x; clear = vUv.y; near = vPart.y;
    ${crust}
    float h = clamp(c.y * 0.6 + big * 0.56 - 0.07, 0.0, 1.0);
    float wb = smoothstep(0.3, 0.7, bone + (0.5 - h) * 0.7 * step(0.02, bone)), wf = smoothstep(0.3, 0.7, flesh + (0.5 - h) * 0.7 * step(0.02, flesh));
    // coral: black in its pores, its own color between, rubbed pale where it stands out
    float rub = smoothstep(0.62, 0.95, h + (stain.y - 0.5) * 0.7), wet = smoothstep(0.52, 0.7, stain.y) * (1.0 - smoothstep(0.45, 0.75, h));
    vec3 col = base * mix(0.12, 1.15, smoothstep(0.12, 0.72, h)) * mix(vec3(1.1, 0.94, 0.86), vec3(0.88, 0.96, 1.12), smoothstep(0.4, 0.6, stain.y)) * (0.6 + 0.8 * stain.x); col = mix(col, vec3(dot(col, vec3(0.4))) * vec3(2.1, 1.9, 1.7) + 0.012, rub * 0.55);
    float rg = rough + (c.x - 0.5) * 0.7 - rub * 0.12 - wet * 0.36, dark = 0.25 + 0.75 * smoothstep(0.05, 0.6, h); b = b1;
    if (wb > 0.004) { vec3 b2 = vec3(0.0); ${stem}
      col = mix(col, base * mix(vec3(0.3, 0.2, 0.13), vec3(1.15), smoothstep(0.1, 0.75, d.y)) * mix(vec3(0.72, 0.6, 0.48), vec3(1.05), smoothstep(0.35, 0.65, stain.y)), wb); rg = mix(rg, rough + (d.x - 0.5) * 0.6, wb); dark = mix(dark, 0.45 + 0.55 * d.y, wb); b = mix(b, b2, wb); h = mix(h, d.y, wb); }
    if (wf > 0.004) { vec3 b2 = vec3(0.0); vec2 d = three(soft, 4.6, vec3(0.57), 0.8, b2), d2 = three(soft, 13.0, vec3(0.2), 0.35, b2); float f = d.y * 0.75 + d2.y * 0.25;
      col = mix(col, base * mix(vec3(0.5, 0.36, 0.36), vec3(1.15, 1.08, 1.05), smoothstep(0.1, 0.8, f)) * (0.65 + 0.7 * stain.y), wf); rg = mix(rg, rough + (d.x - 0.45) * 0.9, wf); dark = mix(dark, 0.35 + 0.65 * f, wf); b = mix(b, b2, wf); h = mix(h, f, wf); meat = wf; }
    base = col; rough = rg; ao *= dark; clear *= smoothstep(0.05, 0.75, h);
`;
const CORAL = living(
  `vec3 b1 = vec3(0.0); vec2 c = three(paint, 3.1, vec3(0.0), 1.0, b1); if (hull) c = mix(c, three(paint, 0.5, vec3(0.2), 1.0, b1), 0.5); float big = three(paint, 0.83, vec3(0.4), 1.0, b1).y;`,
  `vec2 d = three(metal, 4.0, vec3(0.13), 0.9, b2);`
);
export const GROWN_LOOK = { grown: true, name: 'sfPitGrown', vertexShader: PIT_VERT, fragmentShader: frag(CORAL), surfaces: ['coral', 'bone', 'flesh', 'sinew'] };
// The same, of what a ship from Zonama Sekot is grown of: bark, stem, leaf and tendril.
// (Each twice over, large and fine, since the pilot has it right before his eyes; clouds of tone instead of the coral's hollows.)
const WOOD = living(
  `vec3 b1 = vec3(0.0); vec2 c = three(paint, 3.4, vec3(0.0), 1.0, b1) * 0.62 + three(paint, 9.7, vec3(0.27), 0.7, b1) * 0.38; float big = 0.25 + 0.5 * stain.x;`,
  `vec2 d = three(metal, 5.2, vec3(0.13), 0.9, b2) * 0.6 + three(metal, 14.0, vec3(0.41), 0.6, b2) * 0.4;`
);
export const SEKOT_LOOK = { ...GROWN_LOOK, name: 'sfPitSekot', fragmentShader: frag(WOOD), surfaces: ['bark', 'stem', 'leaf', 'sinew'] };

// The Covenant's: metal near to black, chased and polished in places, with a damask of oil colors that only its highlights show,
// and padding of small hexagons. A corner has how polished it is and how much of it is padding in `look`, how much of it is
// chased in `uv`.
const ALLOY = `    float polish = vLook.y, pad = vLook.w, chased = vUv.y; win = vUv.x; near = vPart.y; clear = 0.0;
    vec3 b1 = vec3(0.0); vec2 c = three(paint, hull ? 0.6 : 1.7, vec3(0.1), 0.6, b1); met = 0.74;
    float scuff = smoothstep(0.5, 0.72, stain.y * 0.55 + stain.x * 0.5) * (1.0 - 0.6 * polish), dark = 1.0;
    vec3 col = base * (0.8 + 0.4 * c.y) * (0.7 + 0.6 * stain.y); col += vec3(0.03, 0.03, 0.036) * scuff;
    float rg = mix(rough, 0.17, polish) + (c.x - 0.5) * 0.5 * (1.0 - 0.6 * polish) + scuff * 0.16; b = b1 * (1.0 - 0.75 * polish);
    float wc = smoothstep(0.3, 0.7, chased), wp = smoothstep(0.35, 0.65, pad);
    if (wc > 0.004) { vec3 b2 = vec3(0.0); vec2 d = three(metal, 2.3, vec3(0.43), 1.1, b2); col *= mix(1.0, 0.28 + 1.0 * d.y, wc); rg += (d.x - 0.5) * 0.8 * wc; dark = mix(1.0, 0.3 + 0.7 * smoothstep(0.05, 0.45, d.y), wc); b += b2 * wc; }
    if (wp > 0.004) { vec3 b2 = vec3(0.0); vec2 d = three(soft, 6.5, vec3(0.0), 0.9, b2); col = mix(col, vec3(0.019, 0.0185, 0.022) * (0.35 + 1.1 * d.y) * (0.7 + 0.6 * stain.x), wp); met = mix(met, 0.0, wp); rg = mix(rg, 0.62 + (d.x - 0.5) * 0.5 - 0.14 * scuff, wp); dark = mix(dark, 0.4 + 0.6 * d.y, wp); b = mix(b, b2, wp); }
    float film = c.y * 0.28 + stain.y * 0.45 + 0.9 * max(dot(normalize(N + b), V), 0.0); vec3 oil = 0.5 + 0.5 * cos(6.2832 * (film + vec3(0.0, 0.36, 0.7)));
    base = col * mix(vec3(1.0), 0.45 + 1.15 * oil, 0.3 * met); rough = rg; ao *= dark;
`;
export const COVENANT_LOOK = { grown: true, name: 'sfPitCov', vertexShader: PIT_VERT, fragmentShader: frag(ALLOY), surfaces: ['alloy', 'chased', 'hexes', 'ribs'] };

// ---------------------------------------------------------------- the light that stays where it is

// For every corner of the cabin's own skins: how much of the windows it sees, and how much it gets from `lamps`, [x, y, z,
// how strong]. Both are looked up in a map of the room, two centimetres to a cell, in which light goes in 44 directions.
export function lightGrown(k, lamps = []) {
  const N = 76,
    c = 0.03,
    half = (N * c) / 2,
    at = v => Math.floor((v + half) / c),
    solid = new Uint8Array(N * N * N),
    s = k.inside,
    p = s.pos;
  for (let t = 0; t < s.idx.length; t += 3) {
    const [a, b, d] = [s.idx[t] * 3, s.idx[t + 1] * 3, s.idx[t + 2] * 3],
      n = Math.ceil(Math.max(Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]), Math.hypot(p[d] - p[a], p[d + 1] - p[a + 1], p[d + 2] - p[a + 2])) / (c * 0.8)) || 1;
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const u = i / n,
          v = j / n,
          [x, y, z] = [0, 1, 2].map(q => at(p[a + q] + (p[b + q] - p[a + q]) * u + (p[d + q] - p[a + q]) * v));
        if (x >= 0 && y >= 0 && z >= 0 && x < N && y < N && z < N) solid[(z * N + y) * N + x] = 1;
      }
  }
  const dirs = Array.from({ length: 44 }, (_, i) => {
      const y = 1 - (2 * i + 1) / 44,
        a = i * 2.39996,
        r = Math.sqrt(1 - y * y);
      return [Math.cos(a) * r, y, Math.sin(a) * r];
    }),
    // (a cell's light: how much, and which way it comes from)
    known = new Map(),
    light = (i, j, l) => {
      const key = (l * N + j) * N + i;
      let e = known.get(key);
      if (e) return e;
      e = [0, 0, 0, 0];
      for (const d of dirs)
        for (let q = 1.6; ; q += 1) {
          const u = Math.floor(i + 0.5 + d[0] * q),
            v = Math.floor(j + 0.5 + d[1] * q),
            w = Math.floor(l + 0.5 + d[2] * q);
          if (u < 0 || v < 0 || w < 0 || u >= N || v >= N || w >= N) {
            e[0] += 1 / 44;
            for (let r = 0; r < 3; r++) e[r + 1] += d[r] / 44;
            break;
          }
          if (solid[(w * N + v) * N + u]) break;
        }
      known.set(key, e);
      return e;
    };
  for (const shape of [k.inside, ...k.moving.filter(m => !m.hull).map(m => m.shape)])
    for (let v = 0; v < shape.count; v++) {
      const kind = shape.look[v * 4];
      if (kind !== GROWN && kind !== SINEW) continue;
      const [x, y, z] = shape.pos.slice(v * 3, v * 3 + 3),
        [a, b, d] = shape.nor.slice(v * 3, v * 3 + 3);
      // the eight cells about a place just off the surface
      const q = [x + a * 0.04, y + b * 0.04, z + d * 0.04].map(g => (g + half) / c - 0.5),
        f = q.map(Math.floor);
      let win = 0,
        sum = 0;
      for (let i = 0; i < 8; i++) {
        const g = [i & 1, (i >> 1) & 1, i >> 2],
          [u, w, l] = f.map((o, r) => Math.max(0, Math.min(N - 1, o + g[r])));
        if (solid[(l * N + w) * N + u]) continue;
        const m = g.reduce((o, r, h) => o * (r ? q[h] - f[h] : 1 - q[h] + f[h]), 1) + 1e-4,
          e = light(u, w, l);
        win += m * Math.max(0, e[0] * 0.5 + (e[1] * a + e[2] * b + e[3] * d) * 1.0);
        sum += m;
      }
      win = sum ? Math.min(1, (win / sum) * 2) : 0;
      let near = 0;
      for (const o of lamps) {
        const g = [o[0] - x, o[1] - y, o[2] - z],
          l2 = g[0] * g[0] + g[1] * g[1] + g[2] * g[2];
        if (l2 > 0.3) continue;
        const l = Math.sqrt(l2),
          on = (g[0] * a + g[1] * b + g[2] * d) / (l + 1e-4);
        near += (o[3] * Math.max(0, (on + 0.25) / 1.25) * (1 - l2 / 0.3) ** 2) / (0.0009 + l2);
      }
      if (kind === GROWN) shape.uv[v * 2] = win;
      else shape.look[v * 4 + 1] = win;
      shape.part[v * 2 + 1] = near;
    }
  // Where the skin folds, a corner may look out through the wall: it gets no more than those it hangs together with.
  const sum = new Float32Array(s.count),
    num = new Uint16Array(s.count);
  for (let t = 0; t < s.idx.length; t += 3)
    for (let i = 0; i < 3; i++) {
      const v = s.idx[t + i];
      if (s.look[v * 4] !== GROWN) continue;
      for (const o of [s.idx[t + ((i + 1) % 3)], s.idx[t + ((i + 2) % 3)]]) (sum[v] += s.uv[o * 2]), num[v]++;
    }
  for (let v = 0; v < s.count; v++) if (num[v]) s.uv[v * 2] = Math.min(s.uv[v * 2], (sum[v] / num[v]) * 1.5 + 0.02);
}
