// What a cockpit is made of and how it is lit (the cabins: sfcockpitcabins.js, their parts: sfcockpitkit.js).
//
// One material draws a whole cabin, so all that stands still in it is one draw. Every vertex says which surface it is of
// (worn paint, bare metal, leather, floor plate, or the cabin's own sheet of panels), and the light is worked out in the
// cabin's own frame: the sun comes in through the shape of the windows, so the shadows of the struts sweep over the cabin as
// the craft turns; the sky and the land light what faces the glass; the screens cast a glow; shots and blasts light it
// from their side. All of the surfaces are made here, in code.
//
// The WebGPU twin is `sfPit` and `sfPitGlass` in gpu/programs-sf.js: change both together.

import * as THREE from '../../vendor/three/build/three.module.js';

// The surfaces a part can be of (Kit's skins name them).
export const PAINT = 0,
  METAL = 1,
  SOFT = 2,
  TREAD = 3,
  SHEET = 4;

// The lamps and lit legends whose light follows the craft (CockpitView.update sets them, 0 to 1). A part says which one it
// is by its place here.
export const LAMPS = [
  'power', // lit while the craft has power: it falters with an ion hit
  'panel', // the back lights of the panels
  'shield', // how much shield is left
  'shieldLow', // blinks: the shield is nearly gone, or down
  'hull', // blinks: under half a hull
  'fire', // blinks fast: under a quarter of it
  'ion', // an ion hit has hold of the craft
  'boost', // the afterburner is on
  'heat', // the guns near overheating
  'gunsLocked', // they cannot fire
  'arm1', // a torpedo or missile left in each tube: six lamps
  'arm2',
  'arm3',
  'arm4',
  'arm5',
  'arm6',
  'lock', // locking on, and steady once it has
  'warn', // an enemy is locked on to this craft or has fired a missile at it
  'open', // S-foils in attack position
  'shut', // S-foils closed for cruise
  'alt', // the other way to fire is ready
  'target', // a target is picked
  'comms', // the wingmen have an order
  'droid', // the astromech at work, or the flight computer: it flickers
  // levels, for bars (Kit.bar)
  'thrust',
  'hullLeft',
  'heatNow', // of the guns: 1 is overheated
  'speed'
];
export const LAMP = Object.fromEntries(LAMPS.map((n, i) => [n, i + 1]));
const ROWS = 13; // rows of `cabin` before the lamps

// ---------------------------------------------------------------- the surfaces

// A square of smooth noise that repeats: `cells` across, from the generator `rnd`, added into `out` at `gain`.
export function noise(out, n, cells, gain, rnd, cellsY = cells) {
  const g = new Float32Array(cells * cellsY).map(() => rnd() * 2 - 1),
    row = new Float32Array(n * cellsY),
    X = new Int32Array(n),
    F = new Float32Array(n);
  for (let x = 0; x < n; x++) {
    const p = (x * cells) / n,
      i = Math.floor(p),
      f = p - i;
    X[x] = i;
    F[x] = f * f * (3 - 2 * f);
  }
  for (let y = 0; y < cellsY; y++)
    for (let x = 0; x < n; x++) {
      const a = g[y * cells + X[x]],
        b = g[y * cells + ((X[x] + 1) % cells)];
      row[y * n + x] = (a + (b - a) * F[x]) * gain;
    }
  for (let y = 0; y < n; y++) {
    const p = (y * cellsY) / n,
      i = Math.floor(p),
      f0 = p - i,
      f = f0 * f0 * (3 - 2 * f0),
      a = i * n,
      b = ((i + 1) % cellsY) * n,
      o = y * n;
    for (let x = 0; x < n; x++) out[o + x] += row[a + x] + (row[b + x] - row[a + x]) * f;
  }
}

export function random(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const byte = v => (v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0);

// Heights to a picture: the slope in the first two channels, then how rough it is and its tone.
function reliefOf(h, n, m, deep, rough, tone, out = new Uint8Array(n * m * 4)) {
  for (let y = 0; y < m; y++) {
    const u = ((y + m - 1) % m) * n,
      d = ((y + 1) % m) * n,
      o = y * n;
    for (let x = 0; x < n; x++) {
      const i = o + x,
        l = x ? i - 1 : i + n - 1,
        r = x < n - 1 ? i + 1 : i - n + 1;
      const sx = (h[l] - h[r]) * deep,
        sy = (h[u + x] - h[d + x]) * deep,
        k = 0.5 / Math.sqrt(1 + sx * sx + sy * sy);
      out[i * 4] = byte(0.5 + sx * k);
      out[i * 4 + 1] = byte(0.5 + sy * k);
      out[i * 4 + 2] = byte(rough ? rough[i] : 0.5);
      out[i * 4 + 3] = byte(tone ? tone[i] : 0.7);
    }
  }
  return out;
}

function pixels(data, w, h, wrap = true, name = '') {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.name = name;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

// Each surface: 0.3 of a metre across (Kit), so 1024 dots stay sharp at the widest screens. `n`: the size.
const MAKE = {
  // Sprayed paint: the faint dimpling of a spray gun, runs of fine scratches, dust in the lows
  paint(n) {
    const r = random(11),
      h = new Float32Array(n * n),
      t = new Float32Array(n * n),
      R = new Float32Array(n * n);
    noise(h, n, n >> 3, 0.055, r);
    noise(h, n, n >> 2, 0.05, r);
    noise(t, n, 5, 0.03, r);
    noise(t, n, 23, 0.025, r);
    noise(t, n, 160, 0.02, r);
    noise(R, n, 9, 0.12, r);
    noise(R, n, 70, 0.08, r);
    for (let i = 0; i < n * n; i++) (t[i] += 0.7), (R[i] += 0.5);
    scratch(h, t, R, n, 90, r, 0.5, 0.04);
    return reliefOf(h, n, n, 0.5, R, t);
  },
  // Metal finished on a belt: lines all one way, pits, stains
  metal(n) {
    const r = random(23),
      h = new Float32Array(n * n),
      t = new Float32Array(n * n),
      R = new Float32Array(n * n);
    noise(h, n, 6, 0.07, r, n >> 1);
    noise(h, n, 14, 0.035, r, n);
    noise(t, n, 4, 0.05, r);
    noise(t, n, 11, 0.035, r, n >> 2);
    noise(t, n, 60, 0.03, r);
    noise(R, n, 7, 0.14, r);
    noise(R, n, 40, 0.06, r, 90);
    for (let i = 0; i < n * n; i++) (t[i] += 0.68), (R[i] += 0.48);
    scratch(h, t, R, n, 50, r, 0.7, 0.05);
    return reliefOf(h, n, n, 0.45, R, t);
  },
  // Leather and rubbered cloth: a net of small shallow creases round soft cells, about a millimetre across
  soft(n) {
    const r = random(37),
      h = new Float32Array(n * n),
      t = new Float32Array(n * n),
      R = new Float32Array(n * n),
      c = 112,
      k = n / c;
    const px = new Float32Array(c * c),
      py = new Float32Array(c * c);
    for (let i = 0; i < c * c; i++) (px[i] = r()), (py[i] = r());
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const u = x / k,
          v = y / k,
          i = u | 0,
          j = v | 0;
        let a = 9,
          b = 9;
        for (let q = -1; q < 2; q++)
          for (let p = -1; p < 2; p++) {
            const w = ((j + q + c) % c) * c + ((i + p + c) % c),
              dx = i + p + px[w] - u,
              dy = j + q + py[w] - v,
              d = dx * dx + dy * dy;
            if (d < a) (b = a), (a = d);
            else if (d < b) b = d;
          }
        const e = Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) * 2.6);
        h[y * n + x] = e * (2 - e) * 1.3;
        t[y * n + x] = 0.6 + 0.1 * e;
        R[y * n + x] = 0.62 - 0.16 * e;
      }
    noise(h, n, 9, 0.9, r);
    noise(t, n, 6, 0.05, r);
    noise(R, n, 5, 0.12, r);
    return reliefOf(h, n, n, 0.24, R, t);
  },
  // Floor plate: raised lozenges two ways, their tops rubbed bright by boots, dirt between
  tread(n) {
    const r = random(41),
      h = new Float32Array(n * n),
      t = new Float32Array(n * n),
      R = new Float32Array(n * n),
      c = 10,
      k = n / c;
    noise(t, n, 5, 0.09, r);
    noise(t, n, 60, 0.05, r);
    noise(h, n, n >> 3, 0.3, r);
    noise(R, n, 8, 0.12, r);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const i = Math.floor(x / k),
          j = Math.floor(y / k),
          u = x / k - i - 0.5,
          v = y / k - j - 0.5,
          s = (i + j) & 1 ? 1 : -1;
        const a = (u + v * s) * 0.707,
          b = (v * s - u) * 0.707,
          d = Math.hypot(a / 0.42, b / 0.11),
          up = Math.max(0, Math.min(1, (1.12 - d) * 3));
        const q = y * n + x;
        h[q] += up * up * (3 - 2 * up) * 9;
        t[q] += 0.54 + 0.22 * up;
        R[q] += 0.66 - 0.26 * up;
      }
    scratch(h, t, R, n, 60, r, 0.6, 0.07);
    return reliefOf(h, n, n, 0.4, R, t);
  },
  // Wear that all of them share, laid at a larger size: chips and rubbing, grime, long scuffs, and smears for the glass
  wear(n) {
    const r = random(53),
      a = [0, 1, 2, 3].map(() => new Float32Array(n * n)),
      out = new Uint8Array(n * n * 4);
    for (const [c, g] of [[7, 0.3], [19, 0.24], [47, 0.2], [120, 0.17], [250, 0.12]]) noise(a[0], n, c, g, r);
    for (const [c, g] of [[4, 0.3], [9, 0.26], [21, 0.2], [60, 0.1]]) noise(a[1], n, c, g, r);
    for (const [c, d, g] of [[5, 90, 0.35], [9, 180, 0.3], [24, 240, 0.2]]) noise(a[2], n, c, g, r, d);
    for (const [c, d, g] of [[3, 11, 0.4], [7, 30, 0.3], [31, 17, 0.14], [90, 90, 0.1]]) noise(a[3], n, c, g, r, d);
    for (let i = 0; i < n * n; i++) for (let k = 0; k < 4; k++) out[i * 4 + k] = byte(0.5 + a[k][i] * 0.62);
    return out;
  }
};

// Hair scratches: `count` of them, `bright` lighter where they cut.
function scratch(h, t, R, n, count, r, cut, bright) {
  for (let i = 0; i < count; i++) {
    let x = r() * n,
      y = r() * n;
    const a = r() * 6.283,
      l = n * (0.03 + 0.16 * r() * r()),
      s = 0.4 + 0.6 * r(),
      bend = (r() - 0.5) * 0.004;
    for (let k = 0; k < l; k++) {
      const w = s * Math.min(1, k / 12, (l - k) / 12),
        q = (((y | 0) + n) % n) * n + (((x | 0) + n) % n);
      h[q] -= cut * w;
      t[q] += bright * w;
      R[q] -= 0.1 * w;
      x += Math.cos(a + bend * k);
      y += Math.sin(a + bend * k);
    }
  }
}

// The surfaces, by name, made in sfcockpitlink.js's worker. 1024 dots each, or as many fewer as the player's
// texture detail says (`mip`: halved so many times).
export const SURFACES = ['paint', 'metal', 'soft', 'tread', 'wear'];
// (more of them, that only some cabins need: `look` in sfcockpitcabins.js)
export const moreSurfaces = more => Object.assign(MAKE, more);
export const surfaceSize = (name, mip = 0) => (name === 'wear' ? 512 : 1024) >> Math.min(2, mip);
export const surfacePixels = (name, n) => MAKE[name](n);
const surfaces = {};
export const haveSurface = name => !!surfaces[name];
export function takeSurface(name, data) {
  const n = Math.sqrt(data.length / 4);
  surfaces[name] ||= pixels(data, n, n, true, 'pit ' + name);
}

// ---------------------------------------------------------------- the windows

const MASK_W = 1024,
  MASK_H = 512;

// The windows as seen from the middle of the cabin, all the way round (across: from behind round by the left; up:
// straight down to straight up). White is open. The sun's light is looked up in it. What stands at the panes (of `inside`, the
// cabin packed, all that is `far` from the middle or nearly), such as the frame of a canopy, throws its shadow in the cabin.
export function windowPixels(windows, mid, inside, far) {
  const W = MASK_W,
    H = MASK_H,
    // (filled in at twice the size, or a slanting edge comes down the wall in steps)
    F = W * 2,
    m = new Uint8Array(F * H * 2),
    bars = new Uint8Array(F * H * 2),
    fill = roundMap(m, F, H * 2, mid, true),
    bar = roundMap(bars, F, H * 2, mid);
  for (const w of windows) for (let i = 1; i < w.length - 1; i++) fill(w[0], w[i], w[i + 1]);
  const { position: p, index } = inside,
    at = i => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]],
    clear = q => Math.hypot(q[0] - mid[0], q[1] - mid[1], q[2] - mid[2]) > far * 0.75;
  for (let i = 0; i < index.length; i += 3) {
    const t = [at(index[i]), at(index[i + 1]), at(index[i + 2])];
    if (t.every(clear)) bar(...t);
  }
  for (let i = 0; i < m.length; i++) if (bars[i]) m[i] = 0;
  // (soft edges: the sun is not a point, and what it comes by is not sharp)
  const b = new Float32Array(W * H),
    out = new Uint8Array(W * H * 4),
    soft = [1, 3, 5, 6, 5, 3, 1],
    half = new Float32Array(W * H);
  for (let y = 0; y < H * 2; y++) for (let x = 0; x < F; x++) half[(y >> 1) * W + (x >> 1)] += m[y * F + x] / 4;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let n = 0;
      for (let i = -3; i < 4; i++) n += half[y * W + ((x + i + W) % W)] * soft[i + 3];
      b[y * W + x] = n / 24;
    }
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let n = 0;
      for (let i = -3; i < 4; i++) n += b[Math.max(0, Math.min(H - 1, y + i)) * W + x] * soft[i + 3];
      out.fill(byte(n / 24), (y * W + x) * 4, (y * W + x) * 4 + 4);
    }
  return out;
}

// What the pilot's eye meets, all the way round: 1 where part of the cabin or of the craft outside it stands, 0 where the
// sky is seen (`shapes`: packed, sfcockpitkit.js packShape). A sun behind any of it has no flare.
const SIGHT_W = 720,
  SIGHT_H = 360;
export function sightMap(shapes) {
  const m = new Uint8Array(SIGHT_W * SIGHT_H),
    fill = roundMap(m, SIGHT_W, SIGHT_H, [0, 0, 0]);
  for (const { position: p, index } of shapes) {
    const at = i => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
    for (let i = 0; i < index.length; i += 3) fill(at(index[i]), at(index[i + 1]), at(index[i + 2]));
  }
  return m;
}
// How much of the sun's disc is hidden so (0 to 1), when it is that way (`d`, in the cabin's frame). What is behind its
// middle counts most: a window post is hardly wider than the disc, and a flare on top of one looks to be in the cabin.
export function sightShut(map, d) {
  const u = (Math.atan2(d.x, -d.z) / (2 * Math.PI) + 0.5) * SIGHT_W - 0.5,
    v = (Math.asin(Math.max(-1, Math.min(1, d.y))) / Math.PI + 0.5) * SIGHT_H - 0.5,
    x = Math.round(u),
    y = Math.round(v);
  let n = 0,
    all = 0;
  for (let j = -1; j < 2; j++)
    for (let i = -1; i < 2; i++) {
      const w = Math.max(0, 1.5 - Math.abs(x + i - u)) * Math.max(0, 1.5 - Math.abs(y + j - v));
      n += w * map[Math.max(0, Math.min(SIGHT_H - 1, y + j)) * SIGHT_W + ((x + i + SIGHT_W) % SIGHT_W)];
      all += w;
    }
  return Math.min(1, (1.4 * n) / all);
}

// Fills triangles into the map `m`, W by H, of all that is seen round `mid`: each is cut in small ones, each filled in as
// it falls on the map.
function roundMap(m, W, H, mid, fine = false) {
  const at = p => {
    const x = p[0] - mid[0],
      y = p[1] - mid[1],
      z = p[2] - mid[2],
      l = Math.hypot(x, y, z);
    return [(Math.atan2(x, -z) / (2 * Math.PI) + 0.5) * W, (Math.asin(y / l) / Math.PI + 0.5) * H];
  };
  const mixed = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const fill = (a, b, c, deep = 0) => {
    const A = at(a),
      B = at(b),
      C = at(c);
    // (across the seam behind the pilot, a corner is taken round to the others' side)
    for (const p of [B, C]) {
      if (p[0] - A[0] > W / 2) p[0] -= W;
      if (A[0] - p[0] > W / 2) p[0] += W;
    }
    const x0 = Math.min(A[0], B[0], C[0]),
      x1 = Math.max(A[0], B[0], C[0]),
      y0 = Math.min(A[1], B[1], C[1]),
      y1 = Math.max(A[1], B[1], C[1]);
    // (near straight up and down a straight edge is a sharp curve on the map: smaller pieces there, or a window's light has a
    // scalloped edge)
    const most = (fine ? Math.max(4, 14 * Math.cos(Math.max(Math.abs(y0 / H - 0.5), Math.abs(y1 / H - 0.5)) * Math.PI)) : 14) * Math.max(1, W / MASK_W);
    if (deep < 7 && (x1 - x0 > most || y1 - y0 > most)) {
      const ab = mixed(a, b),
        bc = mixed(b, c),
        ca = mixed(c, a);
      fill(a, ab, ca, deep + 1);
      fill(ab, b, bc, deep + 1);
      fill(ca, bc, c, deep + 1);
      fill(ab, bc, ca, deep + 1);
      return;
    }
    const s = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]);
    if (Math.abs(s) < 1e-6) return;
    for (let y = Math.max(0, Math.floor(y0)); y <= Math.min(H - 1, Math.ceil(y1)); y++)
      for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
        const px = x + 0.5,
          py = y + 0.5;
        const u = ((B[0] - A[0]) * (py - A[1]) - (B[1] - A[1]) * (px - A[0])) / s,
          v = ((C[1] - A[1]) * (px - A[0]) - (C[0] - A[0]) * (py - A[1])) / s;
        if (u >= -0.02 && v >= -0.02 && u + v <= 1.02) m[y * W + (((x % W) + W) % W)] = 1;
      }
  };
  return fill;
}
export function windowMask(data) {
  const t = pixels(data, MASK_W, MASK_H, true, 'pit windows');
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.anisotropy = 1;
  return t;
}

// How much of the cabin the sun falls into (0 to 1): what lies there lit throws its light round the rest.
const LIT = [[0, 0, 0], [0, -0.3, -0.45], [-0.35, -0.3, -0.25], [0.35, -0.3, -0.25], [0, -0.45, -0.1], [-0.3, -0.05, 0.05], [0.3, -0.05, 0.05], [0, -0.15, 0.25]];
export const sunIn = (data, rows) => LIT.reduce((n, p) => n + openFrom(data, rows, ...p), 0) / (255 * LIT.length);
// (outTo and round2 of the shader below, for one line of sight; `rows`: the cabin's light, which lightCabin has set)
function openFrom(data, rows, px, py, pz) {
  const d = rows[0],
    y = py - rows[2].w,
    z = pz - rows[3].w,
    b = px * d.x + y * d.y + z * d.z,
    o = Math.hypot(px, y, z),
    r = Math.max(rows[1].w, o * 1.15),
    far = Math.sqrt(Math.max(b * b - o * o + r * r, 0)) - b,
    X = px + d.x * far,
    Y = y + d.y * far,
    Z = z + d.z * far,
    at = Math.floor((Math.atan2(X, -Z) / (2 * Math.PI) + 0.5) * MASK_W) % MASK_W,
    up = Math.min(MASK_H - 1, Math.max(0, Math.floor((Math.asin(Math.max(-1, Math.min(1, Y / Math.hypot(X, Y, Z)))) / Math.PI + 0.5) * MASK_H)));
  return data[(up * MASK_W + at) * 4];
}

// ---------------------------------------------------------------- the material

export const PIT_VERT = `attribute vec4 tint; attribute vec4 look; attribute vec2 part;
varying vec3 vP; varying vec3 vN; varying vec2 vUv; varying vec4 vTint; varying vec4 vLook; varying vec2 vPart;
void main() { vP = position; vN = normal; vUv = uv; vTint = tint; vLook = look; vPart = part; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// cabin[0] the sun: which way (in the cabin's frame), and how strong; [1] its color, and how far the windows are;
// [2] the light from above, and the height of the cabin's middle; [3] from below, and its depth; [4] which way is up, and
// how lit the panels are; [5] and [6] the screens' glow: where, and how far it carries; [7] and [8] its colors;
// [9] a shot's or a blast's light: which way, and [10] its color, and 1 while there is any (and how far the eye has narrowed, looking into the sun: on top of the 1, or below 0); [11] the metal under the paint, and how worn the paint is; [12] the sunlight that what is lit throws round the cabin, and how much of the sky no roof covers. Then the lamps.
export const LIGHT = `
uniform vec4 cabin[${ROWS + 7}]; uniform sampler2D mask;
const float PI = 3.14159265;
// (which window is seen from p along d: the windows stand on a ball, never inside the part that is lit)
vec2 round2(vec3 d) { return vec2(atan(d.x, -d.z) / (2.0 * PI) + 0.5, asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5); }
vec3 outTo(vec3 p, vec3 d) { vec3 o = p - vec3(0.0, cabin[2].w, cabin[3].w); float b = dot(o, d); float r = max(cabin[1].w, length(o) * 1.15); return normalize(o + d * (sqrt(max(b * b - dot(o, o) + r * r, 0.0)) - b)); }
float openAt(vec3 p, vec3 d, float lod) { return textureLod(mask, round2(outTo(p, d)), lod).r; }
vec3 skyAt(vec3 d) { return mix(cabin[3].rgb, cabin[2].rgb, 0.5 + 0.5 * dot(d, cabin[4].xyz)); }
// (White paint in full sun keeps its shapes: what is brighter than most things are is held back, more the brighter it is.)
vec3 held(vec3 c) { float m = max(c.r, max(c.g, c.b)), o = max(0.0, m - 0.6); return c * ((m - o + o / (1.0 + 1.1 * o)) / max(m, 0.001)); }
// (The hull outside, in full sun: it goes by how light it is there, not by each dot of it, so that seams and rivets stay as
// much darker than the plates as they are painted.)
float calm(vec3 c) { float m = max(c.r, max(c.g, c.b)), o = max(0.0, m - 0.5); return (m - o + o / (1.0 + 2.0 * o)) / max(m, 0.001); }
// (A lamp's pane in the sun: a lit one must still stand out beside those that are out.)
vec3 pane(vec3 c) { float m = max(c.r, max(c.g, c.b)), o = max(0.0, m - 0.08); return c * ((m - o + o / (1.0 + 12.0 * o)) / max(m, 0.001)); }
vec3 seen(vec3 c, vec2 at) { float z = cabin[10].w; c = 1.0 - exp(-c * (1.25 - 0.45 * (z > 0.5 ? z - 1.0 : -z))); return pow(c, vec3(1.0 / 2.2)) + (fract(52.9829189 * fract(dot(at, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; }
`;

const FRAG = `precision highp float;
uniform sampler2D paint; uniform sampler2D metal; uniform sampler2D soft; uniform sampler2D tread; uniform sampler2D wear; uniform sampler2D sheet; uniform sampler2D relief;
varying vec3 vP; varying vec3 vN; varying vec2 vUv; varying vec4 vTint; varying vec4 vLook; varying vec2 vPart;
${LIGHT}
float ggx(float nh, float a) { float a2 = a * a; float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
void main() {
  vec3 N = normalize(vN); vec3 V = normalize(-vP); if (dot(N, V) < 0.0 && vPart.x < -0.5) N = -N;
  vec2 ux = dFdx(vUv), uy = dFdy(vUv); vec3 px = dFdx(vP), py = dFdy(vP);
  float kind = vLook.x, met = vLook.y, rough = vLook.z, edge = vLook.w, emit = 0.0; if (kind < 0.5 && edge >= 1.0) edge = 1.0 - smoothstep(0.0015, 0.006, (1.0 - abs(edge - 2.0)) * vPart.y * (vPart.x < -0.5 ? 0.4 : 1.0)); vec3 base = vTint.rgb, glow = vec3(0.0); vec4 d;
  if (kind < 3.5) {
    if (kind < 0.5) d = textureGrad(paint, vUv, ux, uy); else if (kind < 1.5) d = textureGrad(metal, vUv, ux, uy);
    else if (kind < 2.5) d = textureGrad(soft, vUv * 2.5, ux * 2.5, uy * 2.5); else d = textureGrad(tread, vUv, ux, uy);
    base *= d.a * d.a * 2.0; rough += (d.b - 0.5) * 0.7;
  } else {
    vec4 c = textureGrad(sheet, vUv, ux, uy); d = textureGrad(relief, vUv, ux, uy);
    glow = c.rgb * c.rgb * vTint.rgb; base = glow; emit = c.a; rough = d.b; met = d.a;
  }
  vec3 aN = abs(N); vec2 q, qx, qy;
  if (aN.y > aN.x && aN.y > aN.z) { q = vP.xz; qx = px.xz; qy = py.xz; } else if (aN.x > aN.z) { q = vP.zy; qx = px.zy; qy = py.zy; } else { q = vP.xy; qx = px.xy; qy = py.xy; }
  vec4 w = textureGrad(wear, q * 1.7 + 0.37, qx * 1.7, qy * 1.7); vec4 w2 = textureGrad(wear, q * 0.61, qx * 0.61, qy * 0.61);
  // (where a round thing turns from one of those planes to the next they fade into each other, or it shows as patches)
  float m1 = max(aN.x, max(aN.y, aN.z)), m2 = max(min(aN.x, aN.y), min(max(aN.x, aN.y), aN.z)), over = smoothstep(0.72, 1.0, m2 / m1) * 0.5;
  if (over > 0.0) { vec2 o, ox, oy;
    if (aN.y == m2) { o = vP.xz; ox = px.xz; oy = py.xz; } else if (aN.x == m2) { o = vP.zy; ox = px.zy; oy = py.zy; } else { o = vP.xy; ox = px.xy; oy = py.xy; }
    w = mix(w, textureGrad(wear, o * 1.7 + 0.37, ox * 1.7, oy * 1.7), over); w2 = mix(w2, textureGrad(wear, o * 0.61, ox * 0.61, oy * 0.61), over); }
  float ao = vTint.a;
  if (kind < 0.5) { float chip = edge * (vPart.x < -0.5 ? 0.3 : 0.5) + w.r * 0.62 + w2.g * 0.38 - 0.93 + cabin[11].w - 0.6 * (1.0 - smoothstep(0.35, 0.75, ao)); if (chip > -0.2 && met < 0.5) { vec4 w3 = textureGrad(wear, q.yx * 6.7, qx.yx * 6.7, qy.yx * 6.7); chip = smoothstep(0.0, 0.22, chip + (w3.r + w3.g - 1.0) * 0.4); } else chip = 0.0; base = mix(base, cabin[11].rgb * (0.38 + 0.34 * w.g), chip); met = mix(met, 0.75, chip); rough = mix(rough, 0.5, chip); }
  else if (kind < 1.5) { base *= 1.0 + edge * 0.5 * smoothstep(0.35, 0.65, w.r); rough -= edge * 0.12; }
  else if (kind < 3.5) { rough -= edge * 0.15; base *= 1.0 + edge * 0.35 * w.r; }
  // (outside, plates: each its own shade, with a dark seam and streaks behind it)
  if (vPart.x < -0.5 && kind < 0.5) { vec2 c = q * vec2(1.15, 0.9), i = floor(c), f = c - i; float o = fract(sin(dot(i, vec2(12.9, 78.2))) * 437.5), o2 = fract(o * 57.3), at = 0.25 + 0.5 * o2, wide = max(length(qx), length(qy));
    // (metres to the nearest seam: a plate's own edges, and in most of them one cut across or along it)
    vec2 b = (0.5 - abs(f - 0.5)) / vec2(1.15, 0.9); float cut = o < 0.45 ? abs(f.x - at) / 1.15 : o < 0.85 ? abs(f.y - at) / 0.9 : 1.0, side = o < 0.45 ? step(at, f.x) : o < 0.85 ? step(at, f.y) : 0.0;
    float gap = min(min(b.x, b.y), cut), run = gap == b.x || (gap == cut && o < 0.45) ? q.y : q.x, seam = (1.0 - smoothstep(0.002, 0.002 + wide * 1.3, gap)) * min(1.0, 0.012 / (wide + 0.004));
    float rivet = (1.0 - smoothstep(0.005, 0.005 + wide, length(vec2(gap - 0.03, (fract(run * 11.0) - 0.5) / 11.0)))) * (1.0 - smoothstep(0.003, 0.008, wide));
    base *= (0.93 + 0.13 * fract(o * 91.7 + side * 0.41)) * (1.0 - 0.5 * seam) * (1.0 - 0.3 * rivet) * (0.92 + 0.16 * w2.b); }
  if (vPart.x > 0.5) base *= 0.25;
  float dirt = smoothstep(0.44, 0.78, w2.g * 0.6 + w.g * 0.4 + (1.0 - ao) * 0.22) * (1.0 - emit);
  base *= 1.0 - 0.42 * dirt; rough = clamp(rough + 0.16 * dirt + (w.b - 0.5) * 0.12, 0.09, 1.0);
  vec3 N0 = N; vec2 b = d.xy * 2.0 - 1.0; vec3 p2 = cross(py, N), p1 = cross(N, px); vec3 T = p2 * ux.x + p1 * uy.x, B = p2 * ux.y + p1 * uy.y;
  float inv = max(dot(T, T), dot(B, B)); if (inv > 0.0) { inv = 1.0 / sqrt(inv); N = normalize(N + (T * b.x + B * b.y) * inv); }
  // (which window a brushed metal gives back is asked with its lines nearly flat, or each line answers for itself: black and white like a bar code)
  if (kind > 0.5 && kind < 1.5) N0 = normalize(mix(N0, N, 0.08)); else N0 = N;
  bool hull = vPart.x < -0.5; float nv = clamp(dot(N, V), 0.02, 1.0); vec3 F0 = mix(vec3(0.04), base, met); float a = rough * rough;
  vec3 L = cabin[0].xyz; float nl = max(dot(N, L), 0.0); float lit = 1.0; if (!hull && nl > 0.0) lit = openAt(vP, L, 0.0); vec3 sun = cabin[1].rgb * (lit * nl * cabin[0].w * mix(0.35, 1.0, ao));
  float open = hull ? 1.0 : openAt(vP, N0, 5.5); vec3 amb = skyAt(N) * (0.12 + 0.88 * open) * ao; if (!hull) amb += cabin[12].rgb * (0.8 - 0.2 * dot(N, L)) * ao;
  vec3 R = reflect(-V, N); vec3 env = skyAt(R) * (hull ? 1.0 : openAt(vP, reflect(-V, N0), 2.0 + rough * 6.0 + 1.6 * (1.0 - met))) + skyAt(-R) * 0.06;
  for (int i = 0; i < 2; i++) { vec4 g = cabin[5 + i]; vec3 to = g.xyz - vP; float s2 = dot(to, to); to *= inversesqrt(s2 + 1e-5); vec3 c = cabin[7 + i].rgb / (1.0 + s2 * g.w) * (hull ? 0.0 : 1.0);
    amb += c * (0.35 + 0.65 * max(dot(N, to), 0.0)) * ao; env += c * 1.6 * pow(max(dot(R, to), 0.0), mix(40.0, 3.0, rough)); }
  if (cabin[10].w > 0.0) { vec3 f = cabin[9].xyz; float hit = hull ? 1.0 : openAt(vP, f, 2.0); amb += cabin[10].rgb * (hit * max(dot(N, f), 0.0) + 0.12 * open) * ao; }
  vec3 H = normalize(L + V); float nh = max(dot(N, H), 0.0), vh = max(dot(V, H), 0.0); vec3 F = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0);
  float k = a * 0.5; float vis = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
  vec3 Fe = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0);
  // (what paint gives back of the windows keeps something of its color, or a violet wall is grey wherever a window shines on it)
  Fe *= mix((1.0 - 0.8 * rough) * mix(vec3(1.0), base / (max(base.r, max(base.g, base.b)) + 0.01), 0.9), vec3(1.0), met);
  vec3 col = base * (1.0 - met) * (sun + amb) + sun * F * min(ggx(nh, max(a, 0.03)) * vis, 12.0) + env * Fe * mix(0.5, 1.0, ao); col = hull && kind < 3.5 ? col * calm(vTint.rgb * (sun + amb)) : vPart.x > 0.5 ? pane(col) : held(col);
  int n = int(vPart.x + 0.5) - 1; float level = cabin[4].w; if (vPart.x > 0.5) level = cabin[${ROWS} + n / 4][n % 4];
  if (kind > 3.5 && edge > 0.0) level = step(edge, level); 
  if (vPart.x > 0.5) { float ink = smoothstep(0.015, 0.05, emit) * (1.0 - smoothstep(0.12, 0.8, emit)), on = smoothstep(0.16, 0.24, level / clamp(cabin[4].w / 0.55, 0.4, 1.0)); col = col * (1.0 - 0.96 * ink * on) + glow * (0.63 * ink * (1.0 - on) + min(emit, emit * emit * 1.15) * level * vPart.y * (1.0 - ink)); }
  else if (emit > 0.02 && emit < 0.12) col += glow * emit * 7.0; else col += glow * emit * level * vPart.y; // (a sign's letters: pale while it is out, dark while it is lit, to their soft edges; an ion hit dims the lamp, not what its word is)
  gl_FragColor = vec4(seen(col, gl_FragCoord.xy), 1.0);
}`;

// The panes: next to nothing until the sun is behind them, when the wiped smears show, and a ghost of the lit panels low down.
const GLASS_FRAG = `precision highp float;
uniform sampler2D wear;
varying vec3 vP; varying vec3 vN; varying vec2 vUv; varying vec4 vTint; varying vec4 vLook; varying vec2 vPart;
${LIGHT}
void main() {
  vec3 V = normalize(-vP), N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
  vec4 w = texture(wear, vUv); vec4 w2 = texture(wear, vUv.yx * 0.43 + 0.2);
  float smear = smoothstep(0.34, 1.0, w.a * 0.6 + w2.a * 0.4); float hair = smoothstep(0.64, 0.98, w2.b);
  float into = max(dot(-V, cabin[0].xyz), 0.0); float s = into * into; s *= s; s *= s;
  // (round the sun the whole pane is misty and its dust stands out in points. Of its many fine scratches those shine that lie
  // across the way to the sun, so together they make rings round it)
  float near = s * s; near *= near; float dust = smoothstep(0.8, 0.86, texture(wear, vUv * 7.3 + 0.11).r), fine = 0.0;
  smear *= 0.5 + 0.5 * smoothstep(0.25, 0.75, w2.g);
  if (near > 0.004) for (int i = 0; i < 2; i++) { vec2 q = round2(-V) * vec2(2.0 * PI, PI) / (0.021 + 0.016 * float(i)) + 7.3 * float(i), id = floor(q), f = q - id - 0.5; float h = fract(sin(dot(id, vec2(12.9, 78.2))) * 437.5), h2 = fract(h * 57.3), a = h * PI; vec2 l = vec2(cos(a), sin(a)); vec3 side = normalize(cross(V, vec3(0.0, 1.0, 0.01))), to = cabin[0].xyz - V * dot(cabin[0].xyz, V); vec2 way = normalize(vec2(-dot(to, side), dot(to, cross(side, V))) + 1e-5);
    fine += smoothstep(0.94, 1.0, 1.0 - abs(dot(way, l))) * (1.0 - smoothstep(0.012, 0.05, abs(f.x * l.y - f.y * l.x + (h2 - 0.5) * 0.4))) * (1.0 - smoothstep(0.2, 0.42, abs(dot(f, l)))) * h2; }
  vec3 c = cabin[1].rgb * cabin[0].w * (smear * (0.012 + 0.012 * s) + hair * 0.02 * s + fine * 0.5 * near + dust * (0.02 * s + 0.06 * near) + 0.016 * s + 0.06 * near + 0.1 * near * near);
  float fr = 0.03 + 0.5 * pow(1.0 - max(dot(N, V), 0.0), 5.0); vec3 R = reflect(-V, N);
  for (int i = 0; i < 2; i++) { vec4 g = cabin[5 + i]; vec3 to = g.xyz - vP; float s2 = dot(to, to); to *= inversesqrt(s2 + 1e-5); c += cabin[7 + i].rgb * fr * (0.05 + pow(max(dot(R, to), 0.0), 14.0)) / (1.0 + s2 * g.w) * (0.6 + smear); }
  c += skyAt(N) * smear * 0.012 * cabin[12].w + cabin[10].rgb * (smear * 0.03);
  gl_FragColor = vec4(min(c * vTint.rgb, 1.0), 0.0);
}`;

// The light in a cabin, which all its parts share.
export function cabinLight() {
  return { value: Array.from({ length: ROWS + 7 }, () => new THREE.Vector4()) };
}

// `look`: another shader for what is solid, with four surfaces of its own in place of the first four (sfcockpitgrown.js).
export function pitMaterials({ sheet = null, relief = null, mask = null, light, look = null }) {
  const u = name => ({ value: surfaces[name] || null }),
    [paint, metal, soft, tread] = look?.surfaces || SURFACES;
  const solid = new THREE.ShaderMaterial({
    name: look?.name || 'sfPit',
    vertexShader: PIT_VERT,
    fragmentShader: look?.fragmentShader || FRAG,
    uniforms: { cabin: light, paint: u(paint), metal: u(metal), soft: u(soft), tread: u(tread), wear: u('wear'), sheet: { value: sheet }, relief: { value: relief }, mask: { value: mask } }
  });
  const glass = new THREE.ShaderMaterial({
    name: 'sfPitGlass',
    vertexShader: PIT_VERT,
    fragmentShader: GLASS_FRAG,
    uniforms: { cabin: light, wear: u('wear'), mask: { value: mask } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcColorFactor // (over a pale sky too the mist round the sun leaves what is behind it to be seen)
  });
  return { solid, glass };
}

export const sheetTexture = (data, w, h, name) => pixels(data, w, h, false, name);
export { reliefOf, ROWS };

// ---------------------------------------------------------------- the light, frame by frame

const _q = new THREE.Quaternion(),
  _d = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _up = new THREE.Vector3();

// Sets a cabin's light from the battle's (`lighting`, and `bolts`: the lights of shots and blasts near by, both of
// model.js). `q`: the craft's orientation, `eye`: where it is. `glow`: [[x, y, z, reach], [r, g, b]] twice.
// `seen`: the sun of the battle's picture (sfsun.js sunNow), `flood`: how much of the cabin it falls into (sunIn),
// `dazzled`: how far the pilot's eye has narrowed (0 to 1), `open`: how much of the sky overhead no roof covers.
export function lightCabin(rows, lighting, bolts, q, eye, glow, gain, land, bare, worn = 0, seen = null, flood = 0, dazzled = 0, open = 1) {
  const inv = _q.copy(q).invert(),
    L = lighting;
  _d.copy(seen ? seen.dir : L.sunDir.value).applyQuaternion(inv).normalize();
  const sun = L.sunColor.value,
    top = Math.max(sun.r, sun.g, sun.b, 0.05);
  // (a sun is never so faint in here that nothing in the cabin has a lit side; but under storm clouds it is faint, and comes
  // from all over the sky)
  const storm = !!seen?.storm,
    share = seen ? seen.seen : 1;
  const haze = L.fogTint?.value,
    day = (land && seen?.day) || 0;
  rows[0].set(_d.x, _d.y, _d.z, ((land ? 2.1 : 2.4) + 1.1 * day) * share * (storm ? 0.35 : 1));
  const k = Math.max(storm ? 0.2 : land ? 0.6 + 0.55 * day : 0.75, Math.min(1.4, top)) / top;
  rows[1].x = sun.r * k * 0.9 + 0.08;
  rows[1].y = sun.g * k * 0.9 + 0.08;
  rows[1].z = sun.b * k * 0.9 + 0.08;
  const A = L.ambient.value,
    f1 = L.fillColor.value,
    f2 = L.fillColor2.value,
    d1 = L.fillDir.value,
    d2 = L.fillDir2.value;
  // The sky's two halves: what each of the lights gives to the side facing up, and to the side facing down.
  const side = (row, s, least, all) => {
    const a = 0.45 + 0.4 * s * d1.z,
      b = 0.45 + 0.4 * s * d2.z,
      c = land ? 0.2 + 0.2 * s : 0.1;
    let r = A.r * 0.6 + f1.r * a + f2.r * b + sun.r * c,
      g = A.g * 0.6 + f1.g * a + f2.g * b + sun.g * c,
      v = A.b * 0.6 + f1.b * a + f2.b * b + sun.b * c;
    const m = (r + g + v) / 3;
    // (the darkest nebula still gives this much, in its own color)
    const up = Math.max(least, Math.min(all, m)) / Math.max(m, 0.02),
      e = m < 0.02 ? least : 0;
    row.x = r * up + e;
    row.y = g * up + e;
    row.z = v * up + e * 1.1;
  };
  const sky = (1 - 0.3 * day) * (0.55 + 0.45 * open);
  side(rows[2], 1, land ? 0.7 * sky : 0.34, land ? 1.1 * sky : 0.6);
  side(rows[3], -1, land ? 0.3 * sky : 0.2, land ? 0.6 * sky : 0.4);
  if (seen && !storm) {
    // The sun's light that lies in the cabin goes round it again, and over a land map the ground throws some up at it, more
    // where it is pale (the haze over it is, too).
    const lit = 0.17 * flood * share,
      F = haze,
      up = land ? 0.22 * share * Math.max(0, seen.dir.z) : 0,
      pale = F ? 0.45 + 0.9 * Math.max(F.r, F.g, F.b) : 1;
    for (const [row, much] of [[rows[2], lit * 0.6], [rows[3], lit]]) {
      row.x += rows[1].x * much;
      row.y += rows[1].y * much;
      row.z += rows[1].z * much;
    }
    if (up) {
      rows[3].x += rows[1].x * up * pale * (F ? 0.4 + 0.6 * F.r : 1);
      rows[3].y += rows[1].y * up * pale * (F ? 0.4 + 0.6 * F.g : 1);
      rows[3].z += rows[1].z * up * pale * (F ? 0.4 + 0.6 * F.b : 1);
    }
  }
  // (in space nothing else lights a wall that the sun itself misses, and it falls in hard: what it strikes lights up the rest)
  // (and the lamps and screens never leave it all black)
  const bounce = seen && !land ? Math.min(0.8, 1.5 * Math.sqrt(flood)) * share : 0,
    own = seen && !land ? 0.05 : 0;
  rows[12].set(rows[1].x * bounce + own, rows[1].y * bounce + own, rows[1].z * bounce + own, open);
  _up.set(0, 0, 1).applyQuaternion(inv);
  rows[4].x = _up.x;
  rows[4].y = _up.y;
  rows[4].z = _up.z;
  for (let i = 0; i < 2; i++) {
    const g = glow[i];
    rows[5 + i].set(...g[0]);
    rows[7 + i].set(g[1][0] * gain, g[1][1] * gain, g[1][2] * gain, 0);
  }
  // Shots and blasts: one light, from the middle of them all.
  _c.set(0, 0, 0);
  let r = 0,
    g = 0,
    b = 0;
  const n = bolts?.boltN.value || 0;
  for (let i = 0; i < n; i++) {
    const at = bolts.boltAt.value[i],
      t = bolts.boltTint.value[i];
    _d.set(at.x - eye.x, at.y - eye.y, at.z - eye.z);
    const l = _d.length(),
      s = Math.max(0, 1 - l / (at.w * 1.6 || 1));
    if (s <= 0) continue;
    const p = s * s * Math.min(3, t.w);
    _c.addScaledVector(_d, p / (l || 1));
    r += t.x * p;
    g += t.y * p;
    b += t.z * p;
  }
  if (_c.lengthSq() > 1e-8) _c.applyQuaternion(inv).normalize();
  else _c.set(0, 1, 0);
  rows[9].set(_c.x, _c.y, _c.z, 0);
  const cap = Math.min(1, 1.6 / Math.max(r, g, b, 0.01));
  rows[10].set(r * cap, g * cap, b * cap, r + g + b > 0.004 ? 1 + dazzled : -dazzled);
  rows[11].set(bare[0], bare[1], bare[2], worn);
}
