// How the weather of a raid on a ground base looks (sfweather.js says which there is): the light, the sky and the haze it
// gives the land, what falls or blows past the view, and what it leaves on the glass of whichever cockpit is flown from.
// Drawing only, and all of it made here: every page does it for itself, and none of it is sent.
import * as THREE from 'three';
import { lighting } from '../model.js';
import { gfx } from '../gfx.js';
import { weatherLevel, weatherNews } from './sfweather.js';

// Each kind:
//   haze    where it starts and where nothing shows through it any more (units); `gusts` how much nearer that comes as
//           a gust goes through (the share of it), with more in the air then and faster
//   air     its own colour, and how much of that the haze takes (the rest is the map's own haze)
//   sun     the share of the sun that comes through; `round` that of the light from all round
//   sky     how bright the cloud overhead is beside the haze, and how much its shapes show
//   fall    what comes past: how fast it falls and is blown (units a second), half its width, how many, how much it
//           shows, its colour beside the air's (added), how long a shutter smears it (s), how much it flutters, how much
//           of itself it hides behind it, and the share of them that are wide soft veils, with their width and strength
const LOOKS = {
  rain: { haze: [200, 5600], gusts: 0.12, air: [0.5, 0.56, 0.62], own: 0.7, sun: 0.38, round: 0.92, sky: [0.62, 0.5], fall: { down: 95, wind: 22, wide: 0.035, count: 3400, show: 0.5, pale: 0.3, smear: 0.034, flutter: 0, solid: 0.55, veils: 0.012, veil: [26, 0.05] } },
  snow: { haze: [250, 5200], gusts: 0.3, air: [0.76, 0.8, 0.86], own: 0.75, sun: 0.62, round: 0.68, sky: [0.88, 0.25], fall: { down: 17, wind: 30, wide: 0.12, count: 3000, show: 0.92, pale: 0.35, smear: 0.016, flutter: 0.9, solid: 0.95, veils: 0.02, veil: [26, 0.1] } },
  sand: { haze: [300, 5600], gusts: 0.36, air: [0.8, 0.65, 0.46], own: 0.8, sun: 0.42, round: 0.62, sky: [0.9, 0.35], fall: { down: 3, wind: 95, wide: 0.055, count: 3600, show: 0.75, pale: 0.3, smear: 0.034, flutter: 0.3, solid: 0.9, veils: 0.045, veil: [22, 0.24] } }
};
const KIND = { rain: 0, snow: 1, sand: 2 };

// What each cockpit looks out through, where it is not a plain canopy (sfcockpitvariants.js COCKPITS):
//   from   where on it the air meets the glass and runs outward from (right, up, back): below the nose of a canopy, about
//          the middle of a round window that faces ahead
//   drops  how large the drops on it are
//   screen a picture of the outside in place of a window: the weather breaks it up, and nothing wets it
const CANOPY = { from: [0, -0.62, -1], drops: 1 };
const WINDOW = { from: [0, -0.16, -1], drops: 1 };
const LENS = { from: [0, 0, -1], drops: 1.9 };
const SCREEN = { from: [0, 0, -1], drops: 1, screen: true };
export const GLASS = {
  tie_standard: WINDOW,
  tie_interceptor: WINDOW,
  tie_bomber: WINDOW,
  tie_defender: WINDOW,
  tie_phantom: WINDOW,
  tie_advanced: WINDOW,
  slave1: WINDOW,
  rebel_falcon: WINDOW,
  gen_gunboat: WINDOW,
  gen_droid: LENS,
  halo_banshee: SCREEN,
  halo_seraph: SCREEN,
  halo_cov_heavy: SCREEN
};
export const glassOf = variant => GLASS[variant] || CANOPY;

// --- the map's light under it

// A copy of a map's environment `env` as weather W makes it.
export function weatherEnv(env, W) {
  const L = W && LOOKS[W.kind];
  if (!L || !env) return env;
  const was = env.fog?.color || [0.75, 0.8, 0.85],
    // (as bright as the hour is: a night's rain is dark)
    day = Math.min(1, Math.max(0.3, 0.35 + 0.75 * Math.max(...was))),
    air = L.air.map((c, i) => c * day * L.own + was[i] * (0.55 + 0.45 * Math.max(...L.air)) * (1 - L.own)),
    most = Math.max(...air),
    // the light's own colour goes over to the air's
    under = (c, k) => c.map((v, i) => v * k * (0.45 + (0.55 * air[i]) / most));
  return {
    ...env,
    fog: { ...env.fog, color: air },
    ambient: under(env.ambient, L.round),
    lights: env.lights.map((l, i) => ({ ...l, color: under(l.color, i ? L.round : L.sun), specular: (l.specular || [1, 1, 1]).map(c => c * (i ? 1 : L.sun * 0.5)) }))
  };
}

// --- the shaders (each has its twin for WebGPU in gpu/programs-sf.js: change both together)

const SKY_VERT = `
  varying vec3 vD;
  void main() { vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = vec4(p.xy, 0.0, p.w); }`;
const SKY_FRAG = `
  uniform vec3 air; uniform vec3 above; uniform vec4 look; uniform sampler2D noise;
  varying vec3 vD;
  void main() {
    vec3 d = normalize(vD);
    float up = max(d.z, 0.0);
    vec2 q = d.xy / (up + 0.28);
    float a = texture2D(noise, q * 0.21 + vec2(look.x * 0.0021, look.x * 0.0008)).r, b = texture2D(noise, q * 0.57 + vec2(-look.x * 0.003, look.x * 0.0017)).g;
    float n = (a * 0.65 + b * 0.35 - 0.5) * 2.0;
    vec3 c = above * (1.0 + n * look.y) + above * look.z * (0.5 + smoothstep(0.0, 0.7, n) * 2.0);
    gl_FragColor = vec4(mix(air, c, smoothstep(0.05, 0.5, up)), 1.0);
  }`;

// Drops, flakes or grains in a box that goes with the view, each let in again on the other side as it leaves: `fall.xyz`
// is how far the air has moved past the view (units), `fall.w` the box's size. Those of the second half are in a box
// twice as large. `way` is how far one goes past the view while a shutter is open, `size` half its width, that of a veil,
// the least it is drawn at (a share of its distance) and how much of what is behind it hides. (One close by is no bar
// across the view: only a flake, which flutters, shows large.)
const FALL_VERT = `
  attribute vec4 seed;
  uniform vec4 fall; uniform vec4 way; uniform vec4 size; uniform vec4 look; uniform vec3 tint;
  varying vec3 vP; varying float vA;
  void main() {
    float veil = step(1.0, seed.w), k = fract(seed.w), box = fall.w * (k > 0.5 ? 2.0 : 1.0);
    vec3 at = (fract(seed.xyz + fall.xyz / box) - 0.5) * box;
    at += look.y * vec3(sin(look.x * 1.7 + k * 90.0), sin(look.x * 1.3 + k * 170.0), 0.6 * sin(look.x * 2.1 + k * 240.0)) * (1.0 - veil);
    float far = length(at), wide = mix(min(size.x * (0.6 + 0.8 * fract(k * 37.0)), far * (0.003 + 0.016 * look.y * look.y)), size.y, veil);
    float show = mix(look.z, look.w, veil) * (1.0 - smoothstep(0.36, 0.5, far / box)) * smoothstep(mix(2.5, size.y * 0.8, veil), mix(7.0, size.y * 2.0, veil), far);
    vec3 A = (viewMatrix * vec4(at, 0.0)).xyz, w = (viewMatrix * vec4(way.xyz, 0.0)).xyz * (1.0 + veil), B = A + w;
    vec3 eye = normalize(mix(A, B, 0.5)), side = cross(w, eye);
    float sl = length(side);
    side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);
    vec3 up = cross(eye, side); if (dot(up, w) < 0.0) up = -up;
    float s = max(wide, -A.z * size.z);
    vP = vec3(position.x, position.y, abs(dot(w, up)) / s);
    vA = show * min(1.0, wide / s) * (A.z < -1.6 && B.z < -1.6 ? 1.0 : 0.0);
    vec3 p = mix(A - up * s, B + up * s, position.y) + side * position.x * s;
    gl_Position = vA > 0.002 ? projectionMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const FALL_FRAG = `
  uniform vec4 size; uniform vec3 tint;
  varying vec3 vP; varying float vA;
  void main() {
    float n = vP.z + 2.0, y = vP.y * n, soft = max(1.0, n * 0.3);
    float ends = clamp(y / soft, 0.0, 1.0) * clamp((n - y) / soft, 0.0, 1.0), q = 1.0 - vP.x * vP.x;
    float a = vA * q * q * ends * (2.0 - ends);
    gl_FragColor = vec4(tint * a, a * size.w);
  }`;

// What is on the glass, by the way each point of it is seen from the seat (right, up, back): it goes with the craft, not
// with the pilot's head. look: time, kind, how much, speed (0 to 1 and over). run: how far the first and second lot of
// streaks have run, how far dust has, and how large the drops are. flow: where the air meets the glass (its w: 1 for a
// screen). up: the world's up (w: a flash of lightning).
const GLASS_VERT = `
  varying vec3 vD;
  void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const GLASS_FRAG = `
  uniform vec4 look, run, flow, up; uniform vec3 above, below;
  uniform sampler2D beads, noise;
  varying vec3 vD;
  vec4 noiseAt(vec2 p) { return textureLod(noise, p, 0.0); }
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  // One lot of streaks in lanes that run outward from the flow's middle. Gives which way the water's face leans (aside,
  // outward), how much is there, and how much of that is its head.
  vec4 streaks(vec2 at, float lanes, float gone, float most, float kind) {
    vec2 p = vec2(at.x * lanes, at.y * lanes - gone);
    float g = at.y * lanes;
    float lane = floor(p.x), n = hash(vec2(mod(lane, lanes), lanes)), y = p.y * 0.42 - gone * n * 0.5 + n * 19.0, cell = floor(y), h = hash(vec2(mod(lane, lanes) + 7.0, cell));
    if (h > most) return vec4(0.0);
    float f = y - cell, k = fract(h * 57.0), head = 0.8 + 0.14 * k, x = fract(p.x) - 0.5 - 0.2 * sin(g * 1.3 + n * 40.0) - 0.12 * sin(g * 3.1 + n * 9.0);
    float r = mix(0.07, 0.27, k * k) * (kind > 0.5 ? 0.8 : 1.0);
    vec2 q = vec2(x, (f - head) / 0.42) / r;
    float d = length(q), drop = 1.0 - smoothstep(0.72, 1.0, d);
    float t = clamp(f / head, 0.0, 1.0), w = r * (0.18 + 0.62 * t * t), beady = 0.75 + 0.25 * sin(g * 9.0 + h * 30.0);
    float tail = (1.0 - smoothstep(0.55, 1.0, abs(x) / (w * beady))) * step(f, head) * t * (0.35 + 0.65 * t);
    vec2 lean = drop > 0.01 ? q : vec2(x / w, 0.0);
    return vec4(lean, max(drop, tail * 0.75), drop);
  }
  void main() {
    vec3 d = normalize(vD), O = flow.xyz;
    float time = look.x, kind = look.y, much = look.z, fast = clamp(look.w, 0.0, 1.0), aim = smoothstep(0.9, 0.985, -d.z);
    vec3 e1 = normalize(cross(vec3(0.0, 1.0, 0.0), O)), e2 = cross(O, e1);
    vec2 q = vec2(dot(d, e1), dot(d, e2));
    float l = max(length(q), 1e-4), c = dot(d, O), out1 = log(l / (1.0 + c + 1e-3)) * 0.1591549;
    vec2 at = vec2(atan(q.y, q.x) * 0.1591549 + 0.5, out1), ray = q / l;
    vec3 tr = (e1 * ray.x + e2 * ray.y) * c - O * l, ta = e2 * ray.x - e1 * ray.y;
    vec2 p = d.xy / (1.0 - min(d.z, 0.9)) / run.w;
    float near = smoothstep(0.05, 0.22, l);
    if (flow.w > 0.5) {
      // a screen: its picture breaks up
      float line = floor(p.y * 260.0), g = hash(floor(p * 300.0) + floor(time * 24.0) * 3.7), band = step(0.93, hash(vec2(floor(p.y * 22.0 + time * 3.0), floor(time * 9.0))));
      float bad = smoothstep(0.45, 0.8, noiseAt(p * 0.5 + vec2(time * 0.13, time * 0.31)).r + 0.12 * sin(time * 1.7));
      float a = much * (0.06 + 0.2 * bad + 0.2 * band) * (1.0 - 0.6 * aim) * (0.4 + 0.6 * step(0.5, fract(line * 0.5)));
      vec3 s = mix(below, above, g) * 1.25;
      a *= 0.35 + g;
      gl_FragColor = vec4(s * a, a);
      return;
    }
    vec4 b1 = texture2D(beads, p * 3.3), b2 = texture2D(beads, p * 7.1 + 0.37), cloud = noiseAt(p * 1.4);
    if (kind < 0.5) {
      // rain: beads that sit until the wind takes them, and runs of water
      float t1 = fract(time * (0.09 + 0.24 * fast) + b1.a), t2 = fract(time * (0.13 + 0.3 * fast) + b2.a);
      float k1 = b1.b * smoothstep(0.0, 0.06, t1) * (1.0 - smoothstep(0.45, 0.8, t1)), k2 = b2.b * smoothstep(0.0, 0.05, t2) * (1.0 - smoothstep(0.4, 0.75, t2)) * 0.8;
      // (in patches: a pane is never wet all over alike)
      k1 *= smoothstep(0.42, 0.62, noiseAt(p * 0.8 + 0.3).a);
      k2 *= smoothstep(0.3, 0.62, cloud.b);
      vec4 s1 = streaks(at, 48.0 / floor(run.w + 0.5), run.x, (0.25 + 0.4 * fast) * much, 0.0), s2 = streaks(at + 0.013, 86.0 / floor(run.w + 0.5), run.y, (0.24 + 0.46 * fast) * much, 0.0);
      vec3 lean = vec3((b1.xy - 0.5) * 2.0 * k1 + (b2.xy - 0.5) * 2.0 * k2, 0.0);
      float cover = max(k1, k2);
      if (s1.z * near > cover) { cover = s1.z * near; lean = ta * s1.x + tr * s1.y; }
      if (s2.z * near * 0.8 > cover) { cover = s2.z * near * 0.8; lean = ta * s2.x + tr * s2.y; }
      float rise = dot(lean, up.xyz), edge = clamp(length(lean), 0.0, 1.0);
      // (a drop shows the world upside down, dark at its rim, with a glint)
      vec3 col = mix(above * 1.18, below, smoothstep(-0.55, 0.65, rise)) * (1.0 - 0.45 * edge * edge);
      float glint = smoothstep(0.35, 0.55, rise) * (1.0 - smoothstep(0.62, 0.8, edge)) * cover;
      col += (above * 0.8 + 0.25) * glint * 0.7 + up.w * 0.6;
      float wet = 0.10 * much * (0.45 + cloud.g) * (1.0 - 0.75 * aim), a = max(cover * (0.5 + 0.28 * edge) * (1.0 - 0.86 * aim), wet);
      col = mix(mix(above, below, 0.35), col, clamp(cover * 3.0, 0.0, 1.0));
      gl_FragColor = vec4(col * a, a);
      return;
    }
    // the rest: flecks that strike and smear away, and what stays on the glass, thicker away from the middle of it
    float rim = 1.0 - smoothstep(0.35, 0.93, -d.z), slow = kind > 1.5 ? 1.0 : 0.0;
    vec4 s1 = streaks(at, 44.0, run.x, (0.12 + 0.3 * fast) * much * (1.0 - slow), 1.0), s2 = streaks(at + 0.031, 80.0, run.y, (0.16 + 0.34 * fast) * much, 1.0);
    float t2 = fract(time * (0.2 + 0.4 * fast) + b2.a), fleck = b2.b * smoothstep(0.0, 0.03, t2) * (1.0 - smoothstep(0.15, 0.5, t2)) * (1.0 - slow);
    float blown = noiseAt(vec2(at.x * 9.0, at.y * 1.1 - run.z * 0.05)).b, fine = noiseAt(vec2(at.x * 26.0, at.y * 3.0 - run.z * 0.16)).r;
    float smear = max(max(s1.z * (0.45 + 0.4 * s1.w), s2.z * (0.35 + 0.4 * s2.w)) * near, fleck * 0.85);
    float crust;
    vec3 col;
    if (kind < 1.5) {
      float ice = noiseAt(p * 3.1).g * 0.55 + noiseAt(p * 7.7).r * 0.45;
      crust = smoothstep(1.06 - 0.74 * rim, 1.4 - 0.62 * rim, ice + 0.35 + 0.25 * cloud.r) * 0.72 + 0.06 * much;
      col = mix(above, vec3(max(above.g, 0.5)), 0.35) * (0.94 + 0.2 * (ice - 0.5));
    } else {
      crust = (0.05 + 0.34 * rim) * (0.35 + 1.1 * cloud.g) + 0.16 * smoothstep(0.55, 0.85, blown) * much + 0.13 * smoothstep(0.62, 0.8, fine) * much;
      col = mix(above, below, 0.45) * (0.92 + 0.25 * (fine - 0.5));
    }
    float a = clamp(max(smear * (1.0 - 0.8 * aim), crust * (1.0 - 0.8 * aim)), 0.0, 0.9);
    col = mix(col, above * 1.06, smear) + up.w * 0.3;
    gl_FragColor = vec4(col * a, a);
  }`;

const over = {
  transparent: true,
  premultipliedAlpha: true,
  depthWrite: false,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor
};

// --- its textures, made once a page

function texture(size, data) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
const roll = seed => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// Four cloudy noises that meet themselves at the edges, each filling 0 to 1.
function cloudy(S = 256) {
  const out = new Uint8Array(S * S * 4),
    rnd = roll(11);
  for (let c = 0; c < 4; c++) {
    const sum = new Float32Array(S * S);
    for (let n = 4, k = 1; n <= 64; n *= 2, k *= 0.55) {
      const g = Float32Array.from({ length: n * n }, rnd);
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          const u = (x / S) * n,
            v = (y / S) * n,
            i = Math.floor(u),
            j = Math.floor(v),
            fu = u - i,
            fv = v - j,
            a = fu * fu * (3 - 2 * fu),
            b = fv * fv * (3 - 2 * fv),
            i1 = (i + 1) % n,
            j1 = (j + 1) % n;
          sum[y * S + x] += k * ((g[j * n + i] * (1 - a) + g[j * n + i1] * a) * (1 - b) + (g[j1 * n + i] * (1 - a) + g[j1 * n + i1] * a) * b);
        }
    }
    let lo = Infinity,
      hi = -Infinity;
    for (const v of sum) (lo = Math.min(lo, v)), (hi = Math.max(hi, v));
    for (let i = 0; i < sum.length; i++) out[i * 4 + c] = (255 * (sum[i] - lo)) / (hi - lo);
  }
  return texture(S, out);
}

// Beads of water: which way each point of one leans (r, g), how much of it is there (b), and a number of each bead's own
// (a), which also covers the space about it.
function beady(S = 512) {
  const out = new Uint8Array(S * S * 4).map((_, i) => (i % 4 < 2 ? 128 : 0)),
    near = new Float32Array(S * S).fill(1e9),
    rnd = roll(5),
    list = [];
  for (let n = 0; n < 6000 && list.length < 300; n++) {
    const r = 1.8 + 14 * rnd() ** 4,
      x = rnd() * S,
      y = rnd() * S;
    const gap = (a, b) => Math.min(Math.abs(a - b), S - Math.abs(a - b));
    if (list.some(o => Math.hypot(gap(o.x, x), gap(o.y, y)) < (o.r + r) * 1.25)) continue;
    list.push({ x, y, r, own: Math.floor(rnd() * 255), a: rnd() * 6.28, b: rnd() * 6.28, f: 0.84 + rnd() * 0.32 });
  }
  for (const o of list) {
    const R = Math.ceil(o.r * 1.6);
    for (let j = -R; j <= R; j++)
      for (let i = -R; i <= R; i++) {
        const x = ((Math.round(o.x) + i) % S + S) % S,
          y = ((Math.round(o.y) + j) % S + S) % S,
          k = y * S + x,
          t = Math.atan2(j, i),
          r = o.r * (1 + 0.09 * Math.sin(2 * t + o.a) + 0.06 * Math.sin(3 * t + o.b)),
          u = i / (r * o.f),
          v = j / (r / o.f),
          d = Math.hypot(u, v);
        if (d >= near[k]) continue;
        near[k] = d;
        out[k * 4 + 3] = o.own;
        const e = Math.min(1, d);
        out[k * 4] = 127.5 + 127.5 * (d > 0 ? u / d : 0) * e;
        out[k * 4 + 1] = 127.5 + 127.5 * (d > 0 ? v / d : 0) * e;
        out[k * 4 + 2] = 255 * Math.max(0, Math.min(1, ((1 - d) * r) / 1.6));
      }
  }
  return texture(S, out);
}
let made = null;
const textures = () => (made ||= { noise: cloudy(), beads: beady() });

const _q = new THREE.Quaternion(),
  _v = new THREE.Vector3(),
  _to = new THREE.Vector3();
const wrap = (v, m) => v - Math.floor(v / m) * m;

// Gusts come and go, 0 to 1, the same on every page.
function gustAt(time) {
  const s = Math.sin(time * 0.42) + 0.6 * Math.sin(time * 1.03 + 1) + 0.35 * Math.sin(time * 1.9 + 2),
    k = Math.min(1, Math.max(0, (s + 0.5) / 1.9));
  return k * k * (3 - 2 * k);
}

export class LandWeather {
  // `root` takes what falls; the sky goes behind everything, and the glass in the cockpit.
  constructor(renderer, world, land, root) {
    this.renderer = renderer;
    this.world = world;
    this.kind = land.weather.kind;
    this.look = LOOKS[this.kind];
    this.haze = [...this.look.haze];
    this.time = 0;
    this.run = [0, 0, 0];
    this.gone = new THREE.Vector3();
    this.last = null;
    this.flash = 0;
    const { noise, beads } = textures(),
      F = this.look.fall,
      air = lighting.fogTint.value,
      above = new THREE.Color().copy(air).multiplyScalar(this.look.sky[0]);
    // the cloud overhead, in place of the map's sky
    this.sky = new THREE.Mesh(
      new THREE.SphereGeometry(900, 32, 24),
      new THREE.ShaderMaterial({
        name: 'sfOvercast',
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
        uniforms: { air: { value: air }, above: { value: above }, look: { value: new THREE.Vector4(0, this.look.sky[1], 0, 0) }, noise: { value: noise } }
      })
    );
    this.sky.frustumCulled = false;
    this.sky.renderOrder = 1000;
    renderer.bgScene.add(this.sky);
    // what falls
    const geo = new THREE.InstancedBufferGeometry(),
      N = Math.round(F.count * (0.4 + 0.6 * Math.min(1, gfx.particle ?? 1))),
      veils = Math.round(N * F.veils),
      seed = new Float32Array(N * 4),
      rnd = roll(29);
    // (its last few are the veils: their number is one over)
    for (let i = 0; i < N; i++) seed.set([rnd(), rnd(), rnd(), rnd() * 0.998 + (i >= N - veils ? 1 : 0)], i * 4);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    geo.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4));
    geo.instanceCount = N;
    const tint = new THREE.Color(...air.toArray().map(c => Math.max(0.02, F.pale > 0 ? c + (1 - c) * F.pale : c * (1 + F.pale * 2))));
    this.fall = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        name: 'sfFall',
        vertexShader: FALL_VERT,
        fragmentShader: FALL_FRAG,
        side: THREE.DoubleSide,
        ...over,
        uniforms: {
          fall: { value: new THREE.Vector4(0, 0, 0, 110) },
          way: { value: new THREE.Vector4() },
          size: { value: new THREE.Vector4(F.wide, F.veil[0], 0.0007, F.solid) },
          look: { value: new THREE.Vector4(0, F.flutter, F.show, F.veil[1]) },
          tint: { value: tint }
        }
      })
    );
    this.fall.frustumCulled = false;
    this.fall.renderOrder = 6;
    root.add(this.fall);
    // the glass
    this.glass = new THREE.Mesh(
      new THREE.SphereGeometry(1.34, 48, 32),
      new THREE.ShaderMaterial({
        name: 'sfGlass',
        vertexShader: GLASS_VERT,
        fragmentShader: GLASS_FRAG,
        side: THREE.BackSide,
        ...over,
        uniforms: {
          look: { value: new THREE.Vector4(0, KIND[this.kind], 1, 0) },
          run: { value: new THREE.Vector4(0, 0, 0, 1) },
          flow: { value: new THREE.Vector4(0, 0, -1, 0) },
          up: { value: new THREE.Vector4(0, 1, 0, 0) },
          above: { value: new THREE.Color().copy(air).multiplyScalar(this.kind === 'rain' ? 1.05 : 1) },
          below: { value: new THREE.Color(...air.toArray().map((c, i) => c * (this.kind === 'sand' ? 0.78 : 0.36) * [1, 1.02, 0.98][i])) },
          beads: { value: beads },
          noise: { value: noise }
        }
      })
    );
    this.glass.frustumCulled = false;
    this.glass.renderOrder = 5;
  }

  // `flash`: the lightning there is now (sflanddress.js).
  frame(dt, flash = 0) {
    const { renderer, world } = this,
      cam = renderer.camera,
      eye = cam.position,
      chase = renderer.chase,
      F = this.look.fall,
      level = weatherLevel(world.time),
      gust = gustAt(world.time);
    this.time += dt;
    this.haze[1] = this.look.haze[1] * (1 - this.look.gusts * gust);
    this.flash += (flash - this.flash) * Math.min(1, dt * 30);
    for (const s of renderer.skydomes) s.root.visible = false;
    const sky = this.sky.material.uniforms.look.value;
    sky.x = this.time;
    sky.z = this.flash * 1.4;
    // how the air goes past the view
    this.last ||= eye.clone();
    _v.copy(eye).sub(this.last);
    this.last.copy(eye);
    const cut = _v.length() > 60,
      U = this.fall.material.uniforms,
      box = U.fall.value.w * 2,
      blow = F.wind * (0.8 + 0.6 * gust);
    if (cut) _v.set(0, 0, 0);
    _to.set(blow, blow * 0.35, -F.down);
    this.gone.addScaledVector(_to, dt).sub(_v);
    this.gone.set(wrap(this.gone.x, box), wrap(this.gone.y, box), wrap(this.gone.z, box));
    U.fall.value.set(this.gone.x, this.gone.y, this.gone.z, box / 2);
    if (dt > 0 && !cut) {
      _to.addScaledVector(_v, -1 / dt).multiplyScalar(F.smear);
      const l = _to.length();
      if (l > 16) _to.multiplyScalar(16 / l);
      this.smear ||= _to.clone();
      this.smear.lerp(_to, Math.min(1, dt * 12));
      U.way.value.set(this.smear.x, this.smear.y, this.smear.z, 0);
    }
    U.look.value.x = this.time;
    U.look.value.z = Math.min(1, F.show * level * (0.75 + 0.5 * gust));
    U.look.value.w = F.veil[1] * level * (0.35 + 1.3 * gust);
    this.onGlass(dt, level, chase);
    this.tell();
  }

  onGlass(dt, level, chase) {
    const pit = chase?.cockpit,
      G = this.glass;
    if (!pit) return;
    if (G.parent !== pit.interior) {
      pit.interior.add(G);
      G.updateMatrixWorld(true);
    }
    if (!pit.root.visible) return;
    const suit = glassOf(pit.builtVariant),
      U = G.material.uniforms,
      pace = Math.min(1.4, Math.max(0, chase.speedNorm || 0) + 0.4 * (chase.boosting || 0));
    // (the runs go on from where they were as the speed changes)
    this.run[0] = wrap(this.run[0] + dt * (0.5 + 5.5 * pace), 4096);
    this.run[1] = wrap(this.run[1] + dt * (0.7 + 8 * pace), 4096);
    this.run[2] = wrap(this.run[2] + dt * (1.2 + 5 * pace), 1000);
    U.look.value.set(wrap(this.time, 1000), KIND[this.kind], level, pace);
    U.run.value.set(this.run[0], this.run[1], this.run[2], suit.drops);
    _v.set(...suit.from).normalize();
    U.flow.value.set(_v.x, _v.y, _v.z, suit.screen ? 1 : 0);
    _v.set(0, 0, 1).applyQuaternion(_q.copy(pit.root.quaternion).invert());
    U.up.value.set(_v.x, _v.y, _v.z, this.flash);
  }

  // One plate as the pilot first has the craft: what the weather is, and what it does.
  tell() {
    if (this.told || !this.renderer.chase?.on) return;
    const ui = globalThis.game?.ui,
      lead = ui?.flownLead?.();
    if (!lead || lead.hyper || ui.sfCutscene) return;
    this.told = true;
    ui.sfNotices?.show('news', { text: weatherNews(this.kind) }, 6000);
  }

  dispose() {
    for (const m of [this.sky, this.fall, this.glass]) {
      m.parent?.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
