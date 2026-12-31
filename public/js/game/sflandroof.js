// The deep shade of a wood on our own land maps: how much of the sky each place under the trees has, where it comes from, and
// what lies in the low places; and how wet the land is. Trees, stones, ferns, ground and streams are all lit by it
// (sflandplant.js, sflandtex.js, sflandbrook.js): the sky's light is the same everywhere without it, and under a grey sky,
// where no sun draws shadows, trunk and bough and soil were one flat olive.
import * as THREE from 'three';

const FINE = 512; // (dots to a side of the picture below)
const COARSE = 128;
// How far past the battle's edge trees stand that throw shadows (units), as sfremake.js maps have them.
const THROWN = 1300;
const TREE = /(?<!s)tree|palm|maple|(?<!s)pine/i;

const none = new THREE.DataTexture(new Uint8Array([255, 128, 128, 0]), 1, 1, THREE.RGBAFormat);
none.needsUpdate = true;
const dark = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat);
dark.needsUpdate = true;
// `roof`: red: how much of the sky is seen from the ground there; green, blue: which way most of it lies; alpha: how low the
// place lies among what is round it. `deep`: how wet it all is, how deep the shade goes, how thick the mist lies (0: none of
// it, as on every other map; its whole part: how far north and south trees throw shadows), and what turns a place in the
// world into one in the picture, which goes as far east and west as they do. `glow`: the light lamps throw on the ground there.
export const ROOF = { roof: { value: none }, glow: { value: dark }, deep: { value: new THREE.Vector4(0, 0, 0, 0) } };

const clamp = v => Math.max(0, Math.min(1, v));

// `a` (`n` to a side) made softer over `r` dots, twice.
function soften(a, n, r) {
  let from = a;
  for (let pass = 0; pass < 4; pass++) {
    const to = new Float32Array(n * n),
      across = pass % 2 === 0,
      at = (b, k) => from[across ? b * n + k : k * n + b];
    for (let b = 0; b < n; b++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += at(b, Math.max(0, Math.min(n - 1, k)));
      for (let k = 0; k < n; k++) {
        to[across ? b * n + k : k * n + b] = sum / (2 * r + 1);
        sum += at(b, Math.min(n - 1, k + r + 1)) - at(b, Math.max(0, k - r));
      }
    }
    from = to;
  }
  return from;
}

// Sets it for `land`. `wet`, `mist`: 0 to 1. Returns what frees it.
export function layRoof(land, { wet = 0, shade = 1, mist = 0 } = {}) {
  const reach = land.halfX + THROWN,
    k = FINE / (2 * reach),
    over = new Float32Array(FINE * FINE);
  for (const t of land.things.list) {
    if (!TREE.test(t.type.name + t.file) || !(t.tall > 40)) continue;
    // (its crown, whose edge is thin)
    const r = Math.max(14, t.wide * 0.42),
      x = (t.x + reach) * k,
      y = (t.y + reach) * k,
      R = r * 1.6 * k;
    for (let j = Math.max(0, Math.floor(y - R)); j <= Math.min(FINE - 1, y + R); j++)
      for (let i = Math.max(0, Math.floor(x - R)); i <= Math.min(FINE - 1, x + R); i++) {
        const q = Math.hypot(i + 0.5 - x, j + 0.5 - y) / (r * k);
        over[j * FINE + i] += 0.75 * Math.exp(-q * q * 1.3);
      }
  }
  // (past the trees that stand there it is the same wood, whose trees are only seen from far off: sffarwoods.js)
  let sum = 0,
    many = 0;
  const pastOf = o => Math.max(Math.abs(((o % FINE) + 0.5) / k - reach) - land.halfX, Math.abs((Math.floor(o / FINE) + 0.5) / k - reach) - land.halfY);
  over.forEach((v, o) => pastOf(o) > 100 && pastOf(o) < THROWN - 300 && ((sum += v), many++));
  const usual = sum / Math.max(1, many);
  over.forEach((v, o) => {
    const much = clamp((pastOf(o) - THROWN + 300) / 400);
    over[o] = v * (1 - much) + usual * much;
  });
  // (from the ground one sees up to the crowns on a slant: about 100 units round)
  const open = soften(
      over.map(v => Math.exp(-v)),
      FINE,
      Math.max(1, Math.round(38 * k))
    ),
    c = COARSE,
    high = Float32Array.from({ length: c * c }, (_, i) => land.surfaceAt((((i % c) + 0.5) / c - 0.5) * 2 * reach, ((Math.floor(i / c) + 0.5) / c - 0.5) * 2 * reach)),
    round = soften(high, c, Math.max(1, Math.round((420 * c) / (2 * reach)))),
    low = soften(
      high.map((v, i) => clamp(0.3 + (round[i] - v) / 110)),
      c,
      1
    ),
    dots = new Uint8Array(FINE * FINE * 4);
  for (let j = 0, o = 0; j < FINE; j++)
    for (let i = 0; i < FINE; i++, o += 4) {
      const at = (x, y) => open[Math.max(0, Math.min(FINE - 1, y)) * FINE + Math.max(0, Math.min(FINE - 1, x))],
        gx = at(i + 2, j) - at(i - 2, j),
        gy = at(i, j + 2) - at(i, j - 2),
        l = Math.hypot(gx, gy) * 3.2,
        s = l > 1 ? 1 / l : 1;
      // (between the coarse ones)
      const u = Math.max(0, ((i + 0.5) * c) / FINE - 0.5),
        v = Math.max(0, ((j + 0.5) * c) / FINE - 0.5),
        a = Math.min(c - 2, Math.floor(u)),
        b = Math.min(c - 2, Math.floor(v)),
        p = Math.min(1, u - a),
        q = Math.min(1, v - b),
        z = (low[b * c + a] * (1 - p) + low[b * c + a + 1] * p) * (1 - q) + (low[(b + 1) * c + a] * (1 - p) + low[(b + 1) * c + a + 1] * p) * q;
      dots[o] = 255 * at(i, j);
      dots[o + 1] = 127.5 + 127.5 * gx * 3.2 * s;
      dots[o + 2] = 127.5 + 127.5 * gy * 3.2 * s;
      dots[o + 3] = 255 * z;
    }
  const map = new THREE.DataTexture(dots, FINE, FINE, THREE.RGBAFormat);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  ROOF.roof.value = map;
  ROOF.deep.value.set(wet, shade, Math.floor(land.halfY + THROWN) + Math.min(mist, 0.99), 1 / (2 * (land.halfX + THROWN)));
  return () => {
    map.dispose();
    if (ROOF.roof.value === map) noRoof();
  };
}

// The light of the lamps `list`, [{ x, y, r, color }], on what grows about them, in a picture that lies as the roof's does: `none`
// of it where there is no roof. Returns what frees it.
const LIT = 1024;
export function layGlow(list) {
  const { y, w } = ROOF.deep.value;
  if (!(y > 0) || !list.length) return () => {};
  const sum = new Float32Array(LIT * LIT * 3),
    k = LIT * w,
    dots = new Uint8Array(LIT * LIT * 4).fill(255);
  for (const l of list) {
    const x = l.x * k + LIT / 2,
      q = l.y * k + LIT / 2,
      r = l.r * k;
    for (let j = Math.max(0, Math.floor(q - r)); j <= Math.min(LIT - 1, q + r); j++)
      for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(LIT - 1, x + r); i++) {
        const far = Math.min(1, Math.hypot(i + 0.5 - x, j + 0.5 - q) / r),
          much = (1 - far) ** 2 * (1 + 2 * far);
        for (let c = 0; c < 3; c++) sum[(j * LIT + i) * 3 + c] += l.color[c] * much;
      }
  }
  for (let o = 0; o < LIT * LIT; o++) for (let c = 0; c < 3; c++) dots[o * 4 + c] = 255 * clamp(sum[o * 3 + c]);
  const map = new THREE.DataTexture(dots, LIT, LIT, THREE.RGBAFormat);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  ROOF.glow.value = map;
  return () => {
    map.dispose();
    if (ROOF.glow.value === map) ROOF.glow.value = dark;
  };
}
export function noRoof() {
  ROOF.roof.value = none;
  ROOF.glow.value = dark;
  ROOF.deep.value.set(0, 0, 0, 0);
}

// (gpu/programs-sf.js has the same: change both together)
// `skyAt`: what is over (x, y); `skyOver`: how much of the sky's light a face that looks along n has, `h` over the ground;
// `inWood`: how much of the sun gets to a place in a wood too far off for the shadow map, `h` over the ground: less, the lower
// it lies and the closer the trees stand, in patches as large as crowns;
// `thrown`: whether the trees there throw shadows (1), or are only seen;
// `mistAt`: how much mist lies between here and there, `far` off.
export const ROOF_GLSL = `
  uniform sampler2D roof; uniform vec4 deep;
  vec4 skyAt(vec2 at) { return textureLod(roof, at * deep.w + 0.5, 0.0); }
  float skyOver(vec4 r, vec3 n, float h) {
    float high = smoothstep(30.0, 300.0, h);
    return mix(1.0, mix(0.34 + 0.8 * r.r, 1.0, high) * clamp(1.0 + 1.1 * (1.0 - high) * dot(n.xy, r.gb * 2.0 - 1.0), 0.45, 1.7), deep.y);
  }
  float thrown(vec2 p) { return deep.y <= 0.0 ? 1.0 : 1.0 - smoothstep(-300.0, 0.0, max(abs(p.x) - 0.5 / deep.w, abs(p.y) - floor(deep.z))); }
  float inWood(vec3 p, float h, vec3 sun) {
    if (deep.y <= 0.0) return 1.0;
    float low = max(sun.z, 0.3); vec2 q = p.xy - sun.xy * (p.z / low);
    float n = 0.5 + 0.25 * sin(q.x * 0.061 + 2.0 * sin(q.y * 0.037)) + 0.25 * sin(q.y * 0.071 + 2.0 * sin(q.x * 0.043));
    float gets = pow(max(skyAt(p.xy + sun.xy / low * 60.0).r, 0.02), 1.4 * max(0.0, 1.0 - h / 320.0) / low);
    return mix(1.0, smoothstep(-0.22, 0.22, gets - n), deep.y);
  }
  float mistAt(vec4 r, float h, float far) { float q = far / 720.0; return fract(deep.z) * (1.0 - exp(-q * q)) * exp(-h / (60.0 + 190.0 * r.a)) * (0.3 + 0.7 * r.a); }
  // What a wet face shows of the sky: 'n' its way, 'v' the look at it, 'sky' the light over it.
  vec3 wetOf(vec3 n, vec3 v, vec3 sky) {
    vec3 r = reflect(v, n);
    float edge = 1.0 - max(dot(n, -v), 0.0), f = 0.03 + 0.97 * edge * edge * edge * edge * edge, top = max(dot(n, normalize(vec3(0.0, 0.0, 1.0) - v)), 0.0);
    top *= top; top *= top; top *= top; top *= top;
    return sky * (0.6 * f * smoothstep(-0.25, 0.5, r.z) + 0.2 * top);
  }`;
