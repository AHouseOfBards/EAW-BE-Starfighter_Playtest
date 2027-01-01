// The light of a battle over a land map that does not come straight from the sun. The map's own has one even amount of it
// and two weak lamps from the side, and what the sun did not reach was nearly black. Here it comes from the sky above, in
// the sky's colour, and a little less of it back up from the ground, in the ground's: models and ground alike have it
// (model.js lighting: `ambient` from below, `fillColor` more from above). And where a thing meets the ground, the ground
// about its foot is a little darker, as less of the sky is seen from there.
import * as THREE from 'three';
import { lighting } from '../model.js';
import { isMade, PLANT } from './sflandthings.js';
import { stonesOf } from './sflandseat.js';

const clamp = v => Math.max(0, Math.min(1, v));
const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
// `c` as light of brightness 1, `much` of it in its own colour. (a nearly black one has no colour to speak of)
const hueOf = (c, much) => {
  const l = lum(c) + 0.06;
  return c.map(v => 1 + ((v + 0.06) / l - 1) * much);
};
// How much of the light on level ground comes back from below, and from our own maps' dark soil.
const BACK = 0.76,
  SOIL = 0.42;

// Sets it. `sky`: the colour overhead (0 to 1 each), `ground`: the ground's; `soil`: it is a wood of ours.
export function skyLight(sky, ground, soil = false) {
  const A = lighting.ambient.value,
    F = lighting.fillColor.value,
    all = lum(A.toArray()) + lum(F.toArray()) * Math.max(0.35, lighting.fillDir.value.z),
    // (half of it as the map's own lamps have it: under a yellow sky all shade was brown)
    own = hueOf(
      A.toArray().map((v, i) => v + F.toArray()[i]),
      0.7
    ),
    S = lighting.sunColor.value.toArray(),
    // (a cold light under a warm sky, as on Kessel: its rock is that cold in the shade too, and does not go brown)
    cold = clamp((3 * (S[2] - S[0])) / Math.max(...S, 0.01)) * clamp((4 * (sky[0] - sky[2])) / Math.max(...sky, 0.01)),
    ice = hueOf(S, 0.36),
    up = hueOf(sky, 0.5).map((v, i) => (((v + own[i]) / 2) * (1 - cold) + ice[i] * cold) * all),
    down = hueOf(ground, 0.25).map((v, i) => Math.min(up[i], v * all * (soil ? SOIL : BACK)));
  A.setRGB(...down);
  // (what fillTerm gives a face that looks straight up: model.js)
  F.setRGB(...up.map((v, i) => (v - down[i]) / 1.0625));
  lighting.fillColor2.value.setRGB(0, 0, 0);
  lighting.fillDir.value.set(0, 0, 1);
  lighting.fillWrap.value = 1;
}

const FINE = 2048; // (dots to a side of the picture below)
const TREE = /(?<!s)tree|palm|maple|(?<!s)pine|canopy|bamboo|shroom/i,
  GRASS = /grass|grnd|groundcover|tulip|flower/i,
  LOW = /grass|grnd|groundcover|weed|fern|cattail|tulip|bush|vine|flower/i;

// How much of the sky's light the ground has at each place of `land`, by what stands on it: { map, at (how a place in
// the world is one in it) }.
export function footShade(land) {
  const reach = Math.max(land.halfX, land.halfY) + 1600,
    k = FINE / (2 * reach),
    dots = new Uint8Array(FINE * FINE).fill(255);
  // Darkens by `much` round (x, y): all of it within the oval of half sides `a` and `b` turned to (c, s), less over `soft`.
  const dim = (x, y, a, b, c, s, soft, much) => {
    const r = Math.hypot(a, b) + soft * 2.4,
      i0 = Math.max(0, Math.floor((x - r + reach) * k)),
      i1 = Math.min(FINE - 1, Math.ceil((x + r + reach) * k)),
      j0 = Math.max(0, Math.floor((y - r + reach) * k)),
      j1 = Math.min(FINE - 1, Math.ceil((y + r + reach) * k));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const dx = (i + 0.5) / k - reach - x,
          dy = (j + 0.5) / k - reach - y,
          u = dx * c + dy * s,
          v = dy * c - dx * s,
          far = Math.hypot(u, v),
          // (how far out the oval reaches that way)
          q = far > 0 && a > 0 ? Math.max(0, far - far / Math.hypot(u / a, v / b)) / soft : far / soft;
        // (less where others already do: a bed of ferns was a black patch)
        if (q < 2.4) dots[j * FINE + i] *= 1 - much * Math.exp(-q * q) * Math.min(1, Math.max(0, (dots[j * FINE + i] - 90) / 100));
      }
  };
  for (const t of land.things.list) {
    const name = t.type.name + t.file,
      b = t.shape?.box;
    if (t.wide > 700 || Math.abs(t.x) > reach || Math.abs(t.y) > reach) continue;
    if (TREE.test(name)) {
      // (the foot of its trunk, and all that is under its leaves)
      if (land.made?.wood) dim(t.x, t.y, 1, 1, 1, 0, Math.max(5, Math.min(46, t.tall * 0.085)), 0.68);
      else dim(t.x, t.y, 1, 1, 1, 0, Math.min(10, 6 + t.tall * 0.05), 0.55);
      dim(t.x, t.y, 0, 0, 1, 0, Math.max(8, Math.min(70, t.wide * 0.55)), 0.2);
    } else if (LOW.test(name) || PLANT.test(name)) dim(t.x, t.y, 0, 0, 1, 0, Math.max(6, Math.min(26, t.wide * 0.6)), GRASS.test(name) ? 0.14 : land.made?.wood ? 0.42 : 0.3);
    // (what is made has a picture of its own shade: sflandfloor.js)
    else if (b && t.tall > 2 && !t.hangs && !isMade(t)) {
      const m = t.m,
        l = Math.hypot(m[0], m[1]) || 1,
        w = Math.hypot(m[4], m[5]) || 1,
        stones = stonesOf(t.shape) || [{ lo: b, hi: b.slice(3) }];
      // (each stone of a heap by itself: one box for all of them was a dark square on the snow)
      for (const { lo, hi } of stones) {
        const x = (lo[0] + hi[0]) / 2,
          y = (lo[1] + hi[1]) / 2,
          tall = (hi[2] - lo[2]) * l;
        dim(m[12] + m[0] * x + m[4] * y, m[13] + m[1] * x + m[5] * y, ((hi[0] - lo[0]) / 2) * l * 0.85, ((hi[1] - lo[1]) / 2) * w * 0.85, m[0] / l, m[1] / l, Math.max(4, Math.min(30, 3 + tall * 0.3)), (stones.length > 1 ? 0.3 : 0.42) * Math.min(1, 0.35 + tall / 30));
      }
    }
  }
  // (nothing at its edges, whose dots go on as far as the land does: a rock there drew a dark stripe to the horizon)
  const EDGE = 48;
  for (let j = 0; j < FINE; j++)
    for (let i = 0; i < FINE; i++) {
      const e = Math.min(i, j, FINE - 1 - i, FINE - 1 - j);
      if (e < EDGE) dots[j * FINE + i] = 255 - (255 - dots[j * FINE + i]) * Math.max(0, (e - 8) / (EDGE - 8));
    }
  const map = new THREE.DataTexture(dots, FINE, FINE, THREE.RedFormat);
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  // (its smaller copies made here: WebGPU makes them for pictures of four channels only, and left black ones, which had all the
  // ground black from some way off)
  map.mipmaps = smallerOf(dots, FINE);
  map.generateMipmaps = false;
  map.unpackAlignment = 1;
  map.needsUpdate = true;
  return { map, at: new THREE.Vector4(1 / (2 * reach), 0.5, 0, 0) };
}

// `dots`, `n` to a side, and all its smaller copies, each half the last.
export function smallerOf(dots, n) {
  const out = [{ data: dots, width: n, height: n }];
  while (n > 1) {
    const from = out[out.length - 1].data,
      m = n >> 1,
      to = new Uint8Array(m * m);
    for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) to[y * m + x] = (from[2 * y * n + 2 * x] + from[2 * y * n + 2 * x + 1] + from[(2 * y + 1) * n + 2 * x] + from[(2 * y + 1) * n + 2 * x + 1] + 2) >> 2;
    out.push({ data: to, width: m, height: m });
    n = m;
  }
  return out;
}

// How open to the sky each place of a grid of heights `h` (`nx` by `ny`, `wide` between them) is by the lie of the land: 1
// on a rise or a plain, less at the foot of a slope. `light(i, j)`: how light the ground is there, 0 to 1: snow and pale sand
// throw most of what they get back into their hollows, which looked dirty when they were as dark as those of earth.
export function hollows(h, nx, ny, wide, light = () => 0) {
  const dark = new Float32Array(nx * ny),
    soft = new Float32Array(nx * ny);
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      let sum = 0;
      for (const r of [2, 6]) {
        const l = Math.max(0, x - r),
          q = Math.min(nx - 1, x + r),
          u = Math.max(0, y - r) * nx,
          d = Math.min(ny - 1, y + r) * nx,
          mean = (h[y * nx + l] + h[y * nx + q] + h[u + x] + h[d + x] + h[u + l] + h[u + q] + h[d + l] + h[d + q]) / 8,
          deep = Math.max(0, ((mean - h[y * nx + x]) / (r * wide)) * 0.8);
        // (it comes on slowly, and nears its most without a line where that is reached)
        sum += 0.3 * (1 - Math.exp(-(deep * deep) / (0.3 * deep + 0.012)));
      }
      const pale = Math.max(0, Math.min(1, (light(x, y) - 0.3) / 0.35));
      dark[y * nx + x] = sum * (1 - 0.3 * pale * pale * (3 - 2 * pale));
    }
  // (no edges where the ground changes, either)
  for (const [from, to, step, n, m] of [
    [dark, soft, 1, nx, ny],
    [soft, dark, nx, ny, nx]
  ])
    for (let b = 0; b < m; b++)
      for (let a = 0; a < n; a++) {
        const at = k => from[(step === 1 ? b * nx : b) + Math.max(0, Math.min(n - 1, k)) * step];
        to[(step === 1 ? b * nx : b) + a * step] = (at(a - 2) + 2 * at(a - 1) + 3 * at(a) + 2 * at(a + 1) + at(a + 2)) / 9;
      }
  return dark.map(v => 1 - v);
}
