// How the weather of a raid on a ground base looks (sfweather.js says which there is): the light, the sky and the haze it
// gives the land, what falls or blows past the view, and what it leaves on the glass of whichever cockpit is flown from.
// Drawing only, and all of it made here: every page does it for itself, and none of it is sent.
import * as THREE from 'three';
import { lighting } from '../model.js';
import { setParticleAir } from '../particles.js';
import { gfx } from '../gfx.js';
import { CELL } from './sffxcells.js';
import { GlassDrops, RIM, panesOf, rimPicture } from './sfglassdrops.js';
import { GlassWorld } from './sfglassworld.js';
import { landWind, weatherLevel, weatherNews, weatherTime } from './sfweather.js';

// Each kind:
//   haze    where it starts and where nothing shows through it any more (units); `gusts` how much nearer that comes as
//           a gust goes through (the share of it), with more in the air then and faster
//   air     its own colour, and how much of that the haze takes (the rest is the map's own haze)
//   sun     the share of the sun that comes through; `round` that of the light from all round
//   shade   how light the shadows are that it still throws (1: none)
//   wet     how much more a hull shines of the light it has, wet all over
//   sky     how bright the cloud overhead is beside the haze, and how much its shapes show
//   fall    what comes past: how fast it falls and is blown (units a second), half its width, how many, how much it
//           shows, how `rough` its streaks are (bent, broken and of many shades: 1, or none), its colour beside the air's (added), how long a shutter smears it (s), how much it flutters, how much
//           of itself it hides behind it, and the share of them that are wide soft veils, with their width and strength
const LOOKS = {
  rain: { haze: [200, 5600], gusts: 0.12, air: [0.5, 0.56, 0.62], own: 0.7, sun: 0.34, shade: 0.9, wet: 1.5, round: 0.9, sky: [0.62, 0.5], fall: { down: 95, wind: 30, wide: 0.035, count: 3400, show: 0.5, pale: 0.3, smear: 0.034, flutter: 0, solid: 0.55, veils: 0.02, veil: [40, 0.1] } },
  snow: { haze: [250, 5200], gusts: 0.3, air: [0.76, 0.79, 0.83], own: 0.75, grey: 0.75, sun: 0.62, shade: 0.9, round: 0.68, sky: [0.88, 0.25], fall: { down: 17, wind: 30, wide: 0.12, count: 3000, show: 0.92, pale: 0.35, smear: 0.016, flutter: 0.9, solid: 0.95, veils: 0.03, veil: [40, 0.16] } },
  sand: { haze: [300, 5600], gusts: 0.36, air: [0.8, 0.65, 0.46], own: 0.8, sun: 0.42, shade: 0.85, round: 0.62, sky: [0.9, 0.35], fall: { down: 3, wind: 130, wide: 0.13, count: 7500, show: 0.95, pale: 0.1, smear: 0.016, flutter: 0.3, rough: 1, solid: 0.95, veils: 0.05, veil: [40, 0.5] } }
};
// The mist craft leave behind (spray): from what speed on, all of it at which, how far from the view, on how many craft at
// most, how many puffs each and how thick.
const SPRAY = { slow: 110, fast: 340, far: 420, most: 4, n: 18, thick: 0.34, own: Array.from({ length: 18 }, (_, i) => (i * 0.618034 + 0.31) % 1) };
const KIND = { rain: 0, snow: 1, sand: 2 };
// What it does to water (sflandwater.js): how much `falls` on it, how `rough` the wind makes it, in a lull and as much more
// in a gust, and how `dull` that and the grey air leave what it mirrors. Snow stills it.
const ON_WATER = {
  rain: { rough: [0.55, 0.45], dull: 0.35 },
  snow: { rough: [0.05, 0.2], dull: 0.5 },
  sand: { rough: [0.4, 0.5], dull: 0.5 }
};

// Fills `storm` with how much rain, snow and dust falls on the water at `time` (weatherTime) and how rough it is, and
// returns how dull it is.
export function weatherOnWater(land, time, storm) {
  const { kind } = land.weather,
    { rough, dull } = ON_WATER[kind];
  storm.set(0, 0, 0, rough[0] + rough[1] * landWind(land, time).gust).setComponent(KIND[kind], weatherLevel(time));
  return dull;
}

// What each cockpit looks out through, where it is not a plain canopy (sfcockpitvariants.js COCKPITS, or the cabin's own name
// in sfcockpitcabins.js). Where its panes are comes from the cabin itself: nothing is on it but on them.
//   from   where on it the air meets the glass and runs outward from (right, up, back): below the nose of a canopy, about
//          the middle of a round window that faces ahead
//   drops  how large what is on it is beside its real size
//   spread how far from ahead there is glass to see them on, at the height of the eye (radians; measured from the panes, 1.2 at most)
//   screen a picture of the outside in place of a window: the weather breaks it up, and nothing wets it
const CANOPY = { from: [0, -0.62, -1], drops: 1, spread: 1.2 };
const WINDOW = { from: [0, -0.16, -1], drops: 1, spread: 0.63 };
const LENS = { from: [0, 0, -1], drops: 1, spread: 1 };
const SCREEN = { from: [0, 0, -1], drops: 1, spread: 1, screen: true };
export const GLASS = {
  // (canopies as they come, glass almost all round)
  ...Object.fromEntries(
    (
      'rebel_xwing rebel_ywing halo_broadsword rebel_bwing rebel_awing rebel_vwing rebel_z95 zann_houndstooth ' +
      'zann_pirate zann_skipray gen_republic gen_separatist gen_royal gen_veteran gen_hutt gen_corporate halo_sabre ' +
      'halo_longsword torrent ntb morning_star t_wing h_wing cutlass pursuer janah ntb_wedge porax hex_bomber scyk ' +
      'fang actis rebel_ewing a9 gen_mandalorian vong_skipper davaab vong_chamber sekotan'
    )
      .split(' ')
      .map(id => [id, CANOPY])
  ),
  tie_standard: WINDOW,
  rebel_falcon: { ...WINDOW, spread: 1.2 },
  tie_interceptor: WINDOW,
  tie_bomber: WINDOW,
  tie_defender: WINDOW,
  tie_advanced: { ...WINDOW, spread: 0.6 },
  tie_phantom: { ...WINDOW, spread: 0.66 },
  slave1: { ...CANOPY, spread: 1.16 },
  zann_starviper: { ...CANOPY, spread: 0.99 },
  zann_ig2000: { ...CANOPY, spread: 0.6 },
  gen_droid: { ...LENS, spread: 1.2 },
  gen_chiss: { ...CANOPY, spread: 0.65 },
  gen_gunboat: { ...WINDOW, spread: 0.95 },
  halo_banshee: { ...SCREEN, spread: 0.48 },
  halo_seraph: { ...SCREEN, spread: 1.2 },
  halo_cov_heavy: { ...SCREEN, spread: 1.2 },
  k_wing: { ...CANOPY, spread: 0.49 },
  tie_v38: { ...WINDOW, spread: 1.2 },
  scimitar: { ...CANOPY, spread: 0.63 },
  ginivex: { ...CANOPY, spread: 1.07 },
  umbaran: { ...CANOPY, spread: 1.17 },
  kimogila: { ...CANOPY, spread: 0.58 },
  missile_boat: { ...CANOPY, spread: 1.06 },
  gauntlet: { ...CANOPY, spread: 0.99 },
  besuliik: { ...CANOPY, spread: 0.51 }
};
// A craft with a cabin of its own (sfcockpitcabins.js) goes by that, and any other by the cockpit it is flown from.
export const glassOf = (cabin, cockpit) => GLASS[cabin] || GLASS[cockpit] || CANOPY;

// How what falls goes over the ground (units a second; up is up) with the wind blowing toward `wind` (radians): the same
// all battle.
export function airOf(kind, wind) {
  const F = LOOKS[kind].fall;
  return [Math.cos(wind) * F.wind, Math.sin(wind) * F.wind, -F.down];
}
// The way one streak of it lies, and how long, for a craft going `going` (over the ground x and y, and its speed). From
// outside it lies as it falls, whatever the craft does; a pilot looking out ahead sees it come at them, the more the
// faster. It never lies up the world, and only what is level of the craft's way counts.
const BEND = { inside: 1.8, outside: 0.08 };
export function streakWay(air, going, smear, inside) {
  const all = Math.hypot(...air),
    level = Math.hypot(going[0], going[1]),
    bend = level > 1 ? ((inside ? BEND.inside : BEND.outside) * all * Math.min(1, level / 260)) / level : 0,
    way = [air[0] - going[0] * bend, air[1] - going[1] * bend, air[2]],
    long = Math.min(15, (all + going[2]) * smear) / Math.hypot(...way);
  return way.map(v => v * long);
}

// --- the map's light under it

// A copy of a map's environment `env` as weather W makes it.
export function weatherEnv(env, W) {
  const L = W && LOOKS[W.kind];
  if (!L || !env) return env;
  const sky = env.fog?.color || [0.75, 0.8, 0.85],
    // (snow cloud takes the blue out of a fair sky)
    was = sky.map(c => c + (Math.max(...sky) * 0.94 - c) * (L.grey || 0)),
    // (as bright as the hour is: a night's rain is dark)
    day = Math.min(1, Math.max(0.3, 0.35 + 0.75 * Math.max(...was))),
    // (a land with a colour of its own, sfland.js AIR `dye`, keeps most of it: rain made Umbara's violet grey)
    own = env.dye ? L.own * 0.25 : L.own,
    air = L.air.map((c, i) => c * day * own + was[i] * (0.55 + 0.45 * Math.max(...L.air)) * (1 - own)),
    most = Math.max(...air),
    // the light's own colour goes over to the air's
    under = (c, k) => c.map((v, i) => v * k * (0.45 + (0.55 * air[i]) / most));
  return {
    ...env,
    fog: { ...env.fog, color: air },
    ambient: under(env.ambient, L.round),
    lights: env.lights.map((l, i) => ({ ...l, color: under(l.color, i ? L.round : L.sun), specular: (l.specular || [1, 1, 1]).map(c => c * (i ? 1 : L.wet || L.sun * 0.5)) }))
  };
}

// The colour overhead in weather W, whose environment is `env`: its cloud's.
export const overcast = (W, env) => env.fog.color.map(c => c * (LOOKS[W.kind]?.sky[0] ?? 1));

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
    vec2 q = d.xy / (up + 0.28), go = vec2(cos(look.w), sin(look.w)) * look.x;
    float a = texture2D(noise, q * 0.21 - go * 0.0023).r, b = texture2D(noise, q * 0.57 - go * 0.0041).g;
    float n = (a * 0.65 + b * 0.35 - 0.5) * 2.0;
    vec3 c = above * (1.0 + n * look.y) + above * look.z * (0.5 + smoothstep(0.0, 0.7, n) * 2.0);
    gl_FragColor = vec4(mix(air, c, smoothstep(0.05, 0.5, up)), 1.0);
  }`;

// Drops, flakes or grains in a box that goes with the view, each let in again on the other side as it leaves: `fall.xyz`
// is how far the air has moved past the view (units), `fall.w` the box's size. Those of the second half are in a box
// twice as large, and the veils' is four times. `way` is how far one goes past the view while a shutter is open, `size` half its width, that of a veil,
// the least it is drawn at (a share of its distance) and how much of what is behind it hides. (One close by is no bar
// across the view: only a flake, which flutters, shows large.)
const FALL_VERT = `
  attribute vec4 seed;
  uniform vec4 fall; uniform vec4 way; uniform vec4 size; uniform vec4 look; uniform vec3 tint;
  varying vec3 vP; varying float vA; varying vec2 vK;
  void main() {
    float veil = step(1.0, seed.w), k = fract(seed.w), box = fall.w * mix(k > 0.5 ? 2.0 : 1.0, 4.0, veil);
    vec3 at = (fract(seed.xyz + fall.xyz / box) - 0.5) * box;
    at += look.y * vec3(sin(look.x * 1.7 + k * 90.0), sin(look.x * 1.3 + k * 170.0), 0.6 * sin(look.x * 2.1 + k * 240.0)) * (1.0 - veil);
    float far = length(at), wide = mix(min(size.x * (0.6 + 0.8 * fract(k * 37.0)), far * (0.002 + 0.0105 * look.y * look.y)), size.y, veil);
    float show = mix(look.z, look.w, veil) * (1.0 - smoothstep(0.36, 0.5, far / box)) * smoothstep(mix(4.0, size.y * 1.5, veil), mix(13.0, size.y * 3.6, veil), far);
    vec3 A = (viewMatrix * vec4(at, 0.0)).xyz, w = (viewMatrix * vec4(way.xyz, 0.0)).xyz * (1.0 + veil), B = A + w;
    vec3 eye = normalize(mix(A, B, 0.5)), side = cross(w, eye);
    float sl = length(side);
    side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);
    vec3 up = cross(eye, side); if (dot(up, w) < 0.0) up = -up;
    float s = max(wide, -A.z * size.z);
    vP = vec3(position.x, position.y, abs(dot(w, up)) / s); vK = vec2(veil, k);
    vA = show * min(1.0, wide / s) * (A.z < -1.6 && B.z < -1.6 ? 1.0 : 0.0);
    vec3 p = mix(A - up * s, B + up * s, position.y) + side * position.x * s;
    gl_Position = vA > 0.002 ? projectionMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const FALL_FRAG = `
  uniform vec4 size; uniform vec4 way; uniform vec3 tint; uniform vec3 haze;
  varying vec3 vP; varying float vA; varying vec2 vK;
  void main() {
    if (vK.x > 0.5) {
      // (a veil: a ragged drift of the haze itself, gone before the edge of the square it is drawn on)
      float x = vP.x, u = vP.y * 2.0 - 1.0, h = vK.y * 60.0;
      float m = 0.24 * sin(5.0 * x + h + 2.1 * sin(3.1 * u + h * 1.7)) + 0.2 * sin(7.3 * u + h * 2.3 + 1.7 * sin(4.7 * x + h * 0.6));
      float f = clamp(1.0 - 1.5 * (x * x + u * u) + m, 0.0, 1.0), b = vA * f * f * (3.0 - 2.0 * f);
      gl_FragColor = vec4(haze * (1.0 - 0.3 * way.w * fract(vK.y * 53.0)) * b, b);
      return;
    }
    float n = vP.z + 2.0, y = vP.y * n, soft = max(1.0, n * mix(0.3, 0.45, way.w)), h = vK.y * 70.0;
    float ends = clamp(y / soft, 0.0, 1.0) * clamp((n - y) / soft, 0.0, 1.0), x = (vP.x - 0.45 * way.w * sin(vP.y * 4.5 + h)) / (1.0 - 0.5 * way.w), q = max(0.0, 1.0 - x * x);
    float broken = 1.0 - 0.85 * way.w * smoothstep(-0.3, 0.6, sin(vP.y * (5.0 + 7.0 * fract(vK.y * 11.0)) + h * 1.9)) * min(1.0, n * 0.08);
    float a = vA * q * q * ends * (2.0 - ends) * broken;
    gl_FragColor = vec4(tint * (1.0 - 0.6 * way.w * fract(vK.y * 53.0)) * a, a * size.w);
  }`;

// What is on the glass, by the way each point of it is seen from the seat (right, up, back): it goes with the craft, not
// with the pilot's head. look: time, kind, how much, speed (0 to 1 and over). run: how far the first and second lot of
// streaks have run, how far dust has, and how large the drops are. flow: where the air meets the glass (its w: 1 for a
// screen). up: the world's up (w: a flash of lightning).
// What is on a pane is as deep as if it lay 1.3 times as far off, straight behind where it is seen: it never moves against
// the frame, and a strut or a lamp that stands a little outside its own glass still hides what is behind it.
const DEEP = `
  vec4 behind(vec3 at) { vec4 v = modelViewMatrix * vec4(at, 1.0); return projectionMatrix * vec4(v.xyz * 1.3, 1.0); }`;
const GLASS_VERT = `
  varying vec3 vD;${DEEP}
  void main() { vD = position; gl_Position = behind(position); }`;
const GLASS_FRAG = `
  uniform vec4 look, run, flow, up; uniform vec3 above, below;
  uniform sampler2D noise, rim;
  varying vec3 vD;
  vec4 noiseAt(vec2 p) { return textureLod(noise, p, 0.0); }
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  void main() {
    vec3 d = normalize(vD), O = flow.xyz;
    float time = look.x, kind = look.y, much = look.z, fast = clamp(look.w, 0.0, 1.0), aim = smoothstep(0.9, 0.985, -d.z);
    vec3 e1 = normalize(cross(vec3(0.0, 1.0, 0.0), O)), e2 = cross(O, e1);
    vec2 q = vec2(dot(d, e1), dot(d, e2));
    float l = max(length(q), 1e-4), c = dot(d, O), out1 = log(l / (1.0 + c + 1e-3)) * 0.1591549;
    vec2 at = vec2(atan(q.y, q.x) * 0.1591549 + 0.5, out1), p = d.xy / (1.0 - min(d.z, 0.9)) / run.w;
    if (flow.w > 0.5) {
      // a screen: its picture breaks up
      float line = floor(p.y * 260.0), g = hash(floor(p * 300.0) + floor(time * 24.0) * 3.7), band = step(0.93, hash(vec2(floor(p.y * 22.0 + time * 3.0), floor(time * 9.0))));
      float bad = smoothstep(0.45, 0.8, noiseAt(p * 0.5 + vec2(time * 0.13, time * 0.31)).r + 0.12 * sin(time * 1.7));
      float a = much * (0.65 + 0.7 * fast) * (0.06 + 0.2 * bad + 0.2 * band) * (1.0 - 0.6 * aim) * (0.4 + 0.6 * step(0.5, fract(line * 0.5)));
      vec3 s = mix(below, above, g) * 1.25;
      a *= 0.35 + g;
      gl_FragColor = vec4(s * a, a);
      return;
    }
    vec4 cloud = noiseAt(p * 1.4);
    // (what streams along it at speed: outward, in ragged threads)
    float bend = step(1.5, kind) * (noiseAt(p * 0.7).g - 0.5) * 0.7, blown = noiseAt(vec2(at.x * 9.0 + bend * 0.5, at.y * 1.1 - run.z * 0.05)).b, fine = noiseAt(vec2(at.x * 26.0 + bend, at.y * 3.0 - run.z * 0.16)).r, moving = smoothstep(0.15, 0.7, fast);
    vec3 col;
    float a;
    if (kind < 0.5) {
      // rain: the film of water under the drops, thinner and in threads as the air takes it
      a = much * mix(0.10 * (0.45 + cloud.g), 0.05 + 0.13 * smoothstep(0.5, 0.85, fine), moving) * (1.0 - 0.75 * aim);
      col = mix(above, below, 0.35);
      // (it gathers along the frame, on the side it is driven to: down when slow, back when fast)
      vec2 way = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0)));
      vec4 e = textureLod(rim, way / 2.6179939 + 0.5, 0.0);
      vec3 to = mix(-up.xyz, normalize(d * c - O), smoothstep(0.1, 0.55, fast));
      float h = max(length(d.xz), 0.2), into = dot(vec2((to.z * d.x - to.x * d.z) / h, to.y * h - d.y * dot(to.xz, d.xz) / h), e.yz * 2.0 - 1.0);
      float bank = smoothstep(0.42, 0.95, e.x + 0.3 * (cloud.r - 0.5)) * clamp(into * 1.4, 0.0, 1.0) * much * (0.65 + 0.5 * fine);
      col = mix(col, mix(below, above, 0.25 + 0.7 * smoothstep(0.55, 0.8, e.x)), bank); a = mix(a, 0.42, bank);
    } else if (kind < 1.5) {
      // snow: ice that grows in needles from the frame when slow, and loose snow that streams off when fast
      vec2 way = vec2(atan(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0))), w = p + 0.05 * (noiseAt(p * 2.3).rg - 0.5);
      float vein = 1.0 - abs(2.0 * noiseAt(w * 13.0).r - 1.0), needle = 1.0 - abs(2.0 * noiseAt(w * 34.0).g - 1.0), grain = noiseAt(p * 47.0 + 0.3).b;
      float cover = textureLod(rim, way / 2.6179939 + 0.5, 0.0).x + 0.2 * (1.0 - smoothstep(0.42, 0.88, -d.z)) + 0.55 * (noiseAt(p * 3.1).g - 0.5) + 0.3 * (needle - 0.6) + 0.2 * (vein - 0.6) - 0.5 - 0.3 * moving;
      float thick = smoothstep(0.05, 0.75, cover), ice = min(1.0, 0.35 * pow(vein, 6.0) + 0.55 * pow(needle, 4.0) * (0.4 + 0.9 * grain));
      a = min(0.93, smoothstep(0.0, 0.06, cover) * (0.16 + 0.62 * thick * (0.7 + 0.5 * grain) + 0.42 * ice));
      a = max(a, 0.3 * smoothstep(0.58, 0.85, fine) * moving * much) * (1.0 - 0.8 * aim);
      col = mix(mix(above, below, 0.25), mix(above, vec3(1.0), 0.6), min(1.0, 1.2 * ice + thick * (0.35 + 0.6 * grain)));
    } else {
      // sand: dust that settles when slow, is blown off in thin trails when faster, and past cruise goes by in short, soft
      // sheets (long trails there look like hair on the glass)
      float rim = 1.0 - smoothstep(0.5, 0.95, -d.z);
      a = min(0.72, (0.07 + 0.95 * rim) * (0.15 + 1.5 * cloud.g)) * (1.0 - 0.65 * moving) + (0.3 * smoothstep(0.5, 0.8, blown) + 0.6 * smoothstep(0.55, 0.78, fine) * smoothstep(0.35, 0.65, noiseAt(p * 2.3 + run.z * 0.01).g)) * moving * much;
      float rush = smoothstep(0.28, 0.46, fast), sheet = noiseAt(vec2(at.x * 9.0 + bend * 0.5, at.y * 6.0 - run.z * 0.3)).g * 0.6 + noiseAt(vec2(at.x * 17.0 + bend, at.y * 11.0 - run.z * 0.62)).b * 0.4;
      a = mix(a, (0.1 * rim + 0.2 * smoothstep(0.42, 0.72, sheet) * (0.45 + 0.55 * rim)) * much, rush);
      a *= 1.0 - (0.7 + 0.2 * moving) * aim;
      col = mix(below * (0.8 + 0.3 * (fine - 0.5) * moving), mix(above, below, 0.6), rush);
    }
    col += up.w * 0.3;
    gl_FragColor = vec4(col * a, a);
  }`;

// One drop, flake or grain of what is on the glass, or a piece of the wet way behind one (sfglassdrops.js has `place`, `trail`
// and `lie`). It lies in its pane. look: the kind, how plain they are, and the craft's speed (0 to 1). up, ahead: the world's own up and its x as the
// craft has them (up's w: a flash of lightning). sun: the way to the sun, and how much of it comes through. shot, shine: the
// same of the shots and blasts near by, and their colour. world: all that lies about the craft (sfglassworld.js).
const DROP_VERT = `
  attribute vec4 place; attribute vec4 trail; attribute vec4 lie;
  uniform vec4 look; uniform vec4 up;
  varying vec3 vQ; varying vec3 vS; varying vec3 vT; varying vec4 vO; varying vec3 vP;${DEEP}
  void main() {
    vec3 N = lie.xyz, at = place.xyz, down = -(up.xyz - N * dot(up.xyz, N));
    float r = max(place.w, 1e-6), l = length(trail.xyz), n = l / r, dry = lie.w - 2.0, y, x = position.x * 1.25;
    // (its axis: the way it runs, or down where it sits)
    vec3 ax = -trail.xyz / r + (dry < 0.0 ? down * 0.4 + vec3(0.0, -0.001, 0.0) : vec3(0.0)); ax = normalize(ax - N * dot(ax, N) + vec3(0.0, 1e-6, 0.0));
    vec3 s = cross(N, ax);
    if (dry < 0.0) { float e = 1.0 + min(2.4, n * 0.13); y = mix(-1.25 * e - n, 1.25 * e, position.y); }
    else {
      // (a wet way draws together as it dries: a bead here and there, and nothing between)
      float bead = smoothstep(0.25, 0.8, dry + 0.3 * (trail.w - 0.5)); at += trail.xyz * (0.5 + 0.8 * bead * (trail.w - 0.5));
      n = max(0.5 * n * (1.0 - bead), 0.001); y = (position.y * 2.0 - 1.0) * (n + 1.25 * bead); dry += 2.0;
    }
    vec3 lift = vec3(0.0);
    // (a drop stands up from the glass: seen at a slant it is not as flat as a disc there would be)
    if (dry < 0.0 && look.x < 1.5) {
      vec3 V = normalize(at); float c = dot(N, V), sl = sqrt(max(1.0 - c * c, 1e-4)); vec3 g = (V - N * c) / sl;
      lift = -N * sign(c) * clamp(dot(s * x + ax * y, g), -1.4, 1.4) * (sqrt(c * c + 0.25 * sl * sl) - abs(c)) / sl;
    }
    vQ = vec3(x, y, n); vS = s; vT = ax; vP = at; vO = vec4(trail.w, smoothstep(0.9, 0.985, -normalize(at).z), dry, 0.0);
    gl_Position = place.w > 0.0 ? behind(at + (s * x + ax * y + lift) * r) : vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const DROP_FRAG = `
  uniform vec4 look, up, ahead, sun, shot; uniform vec3 above, below, shine;
  uniform sampler2D world;
  varying vec3 vQ; varying vec3 vS; varying vec3 vT; varying vec4 vO; varying vec3 vP;
  // (a drop shows what is behind it small and upside down, with the sun and any shot near by a bright point in it)
  vec3 through(vec3 lean, float glint) {
    vec3 N = cross(vS, vT); N *= sign(dot(N, vP)); vec3 U = up.xyz - N * dot(up.xyz, N); float lu = length(U);
    // (seen at a slant a drop bends it more: on a pane that leans back the ground is still along its upper side)
    vec3 e = normalize(normalize(vP) * 0.7 + N * 0.5 - lean * 1.15 - up.xyz * (1.3 * (1.0 - lu) * dot(lean, U) / max(lu, 0.15)));
    float rise = clamp(dot(e, up.xyz), -1.0, 1.0);
    vec2 uv = vec2(atan(dot(e, cross(up.xyz, ahead.xyz)), dot(e, ahead.xyz)) * 0.1591549 + 0.5, asin(rise) * 0.3183099 + 0.5);
    float s = max(dot(e, sun.xyz), 0.0), b = max(dot(e, shot.xyz), 0.0), q = s * s; q *= q; q *= q;
    vec3 c = textureLod(world, uv, 0.0).rgb * (1.0 + 0.28 * smoothstep(-0.05, 0.3, rise));
    // (and a point of light on the sun's side of it, that winks as the drop goes on its way or the craft turns)
    vec3 g = lean - 0.62 * (sun.xyz - N * dot(sun.xyz, N)); float wink = 0.5 + 0.5 * sin(dot(vP, sun.xyz + ahead.xyz) * 70.0 + vO.x * 40.0), spot = max(1.0 - 22.0 * dot(g, g), 0.0);
    return c + glint * (vec3(sun.w) * (1.5 * spot * wink * wink + 0.25 * q * q + pow(s, 90.0)) + shine * (0.3 * pow(b, 6.0) + pow(b, 40.0))) + up.w * (0.25 + 0.5 * smoothstep(0.0, 0.5, rise));
  }
  void main() {
    float n = vQ.z, a; vec3 col;
    if (vO.z > 1.5) {
      float dry = vO.z - 2.0, bead = smoothstep(0.25, 0.8, dry + 0.3 * (vO.x - 0.5)), y = max(abs(vQ.y) - n, 0.0) * sign(vQ.y);
      vec2 q = vec2(vQ.x * (1.0 + 0.25 * sin(vQ.y * 1.1 + vO.x * 40.0) * bead), y);
      float d = length(q);
      float size = mix(1.0, 0.35 + 0.65 * fract(vO.x * 13.7), bead); d /= size;
      a = (1.0 - smoothstep(mix(0.2, 0.6, bead), 1.0, d)) * (1.0 - smoothstep(0.6, 1.0, dry)) * mix(mix(0.3, 0.5, look.z) * (1.0 - 0.6 * dry), 0.7 * step(fract(vO.x * 5.3), 0.45), bead) * (1.0 - min(1.0, bead * 5.0) * (1.0 - bead) * smoothstep(-1.4, 0.5, abs(vQ.y) - n));
      col = through((vS * q.x + vT * q.y) * mix(0.6, 1.0 / size, bead), bead) * (1.0 - 0.18 * min(1.0, d * d));
    } else {
      float e = 1.0 + min(2.4, n * 0.13), th = atan(vQ.y, vQ.x);
      // (no two the same shape, and the faster the plainer; some are two that have run together)
      float run = look.x < 0.5 ? 1.0 + 1.2 * step(0.68, fract(vO.x * 7.3)) : 1.0;
      float bent = max(0.0, 0.17 * run - 0.2) + run * (0.1 * sin(2.0 * th + vO.x * 6.3) + 0.07 * sin(3.0 * th + vO.x * 17.0)) / e;
      vec2 q = vec2(vQ.x, vQ.y / e) * (1.0 + bent);
      float d = length(q), head = 1.0 - smoothstep(0.76, 1.0, d);
      float t = clamp(-vQ.y / (n + 0.001), 0.0, 1.0), w = 0.78 * (1.0 - t) * (0.94 + 0.06 * sin(vQ.y * 2.2 + vO.x * 30.0)) + 0.02;
      float tail = (1.0 - smoothstep(0.5, 1.0, abs(vQ.x) / w)) * step(vQ.y, 0.0) * (1.0 - t) * smoothstep(0.4, 1.6, n);
      if (look.x < 0.5) {
        vec3 lean = head > 0.01 ? vS * q.x + vT * q.y : vS * (vQ.x / w);
        float edge = min(1.0, dot(lean, lean)); edge *= edge;
        a = max(head * (0.72 + 0.16 * edge), tail * mix(0.42, 0.8, look.z));
        col = through(lean, head) * (1.0 - 0.3 * edge);
      } else if (look.x < 1.5) {
        // (a flake: thick in the middle, ragged and wet at its rim)
        a = max((1.0 - smoothstep(0.6, 1.0, d)) * 0.8, tail * 0.5);
        col = mix(mix(above, vec3(1.0), 0.45), mix(above, below, 0.26), smoothstep(0.35, 0.95, max(d, 1.0 - head))) + up.w * 0.5;
      } else {
        a = max(head * 0.85, tail * 0.7);
        col = mix(above, below, 0.85) * (0.62 + 0.4 * vO.x) + up.w * 0.5;
      }
    }
    a *= look.y * (1.0 - 0.72 * vO.y);
    if (a < 0.004) discard;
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
// (how near a pane's edge is, for the glass: nothing until its cockpit is known)
function rimMap() {
  const t = new THREE.DataTexture(new Uint8Array(RIM * RIM * 4), RIM, RIM, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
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

let made = null;
const textures = () => (made ||= { noise: cloudy() });

const _q = new THREE.Quaternion(),
  _v = new THREE.Vector3(),
  _to = new THREE.Vector3(),
  _white = new THREE.Color(1, 1, 1);
const wrap = (v, m) => v - Math.floor(v / m) * m;

export class LandWeather {
  // `root` takes what falls; the sky goes behind everything, and the glass in the cockpit.
  constructor(renderer, world, land, root) {
    this.renderer = renderer;
    this.world = world;
    this.kind = land.weather.kind;
    this.look = LOOKS[this.kind];
    this.haze = [...this.look.haze];
    // (under cloud the shadows are faint)
    lighting.shadowTint.value.setScalar(this.look.shade);
    land.shade = this.look.shade;
    this.land = land;
    this.wind = land.windTo || 0;
    this.air = airOf(this.kind, this.wind);
    this.drops = new GlassDrops(this.kind);
    this.about = this.kind === 'rain' ? new GlassWorld(land, this.look.sky[0]) : null;
    this.time = 0;
    this.near = [];
    // (a mist is paler than the air it is in)
    this.mist = new THREE.Color().copy(lighting.fogTint.value).lerp(_white, 0.35);
    this.run = 0;
    this.turn = [0, 0];
    this.unseen = 9;
    this.gone = new THREE.Vector3();
    this.last = null;
    this.flash = 0;
    const { noise } = textures(),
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
        uniforms: { air: { value: air }, above: { value: above }, look: { value: new THREE.Vector4(0, this.look.sky[1], 0, this.wind) }, noise: { value: noise } }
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
          tint: { value: tint },
          haze: { value: air }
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
        side: THREE.DoubleSide,
        ...over,
        uniforms: {
          look: { value: new THREE.Vector4(0, KIND[this.kind], 1, 0) },
          run: { value: new THREE.Vector4(0, 0, 0, 1) },
          flow: { value: new THREE.Vector4(0, 0, -1, 0) },
          up: { value: new THREE.Vector4(0, 1, 0, 0) },
          above: { value: new THREE.Color().copy(air).multiplyScalar(this.kind === 'rain' ? 1.05 : 1) },
          below: { value: new THREE.Color(...air.toArray().map((c, i) => c * (this.kind === 'sand' ? 0.78 : 0.36) * [1, 1.02, 0.98][i])) },
          noise: { value: noise },
          rim: { value: (this.rim = rimMap()) }
        }
      })
    );
    this.glass.frustumCulled = false;
    this.glass.renderOrder = 5;
    const on = new THREE.InstancedBufferGeometry(),
      many = a => new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage);
    on.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    on.setIndex([0, 1, 2, 0, 2, 3]);
    for (const k of ['place', 'trail', 'lie']) on.setAttribute(k, many(this.drops[k]));
    on.instanceCount = this.drops.all;
    const G = this.glass.material.uniforms;
    this.beads = new THREE.Mesh(
      on,
      new THREE.ShaderMaterial({
        name: 'sfDrop',
        vertexShader: DROP_VERT,
        fragmentShader: DROP_FRAG,
        side: THREE.DoubleSide,
        ...over,
        uniforms: {
          look: { value: new THREE.Vector4(KIND[this.kind], 1, 0, 0) },
          up: G.up,
          ahead: { value: new THREE.Vector4(1, 0, 0, 0) },
          sun: { value: new THREE.Vector4(0, 1, 0, 0) },
          shot: { value: new THREE.Vector4(0, 1, 0, 0) },
          above: G.above,
          below: G.below,
          shine: { value: new THREE.Color(0, 0, 0) },
          world: { value: this.about?.picture || noise }
        }
      })
    );
    this.beads.frustumCulled = false;
    this.beads.renderOrder = 5.1;
  }

  // `flash`: the lightning there is now (sflanddress.js).
  frame(dt, flash = 0) {
    const { renderer, world } = this,
      cam = renderer.camera,
      eye = cam.position,
      chase = renderer.chase,
      F = this.look.fall,
      clock = weatherTime(world),
      level = weatherLevel(clock),
      gust = landWind(this.land, clock).gust;
    this.time += dt;
    this.haze[1] = this.look.haze[1] * (1 - this.look.gusts * gust);
    setParticleAir({ eye, near: this.haze[0], end: this.haze[1] });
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
      box = U.fall.value.w * 4;
    if (cut) _v.set(0, 0, 0);
    // (it falls and is blown the same way all battle: a gust only brings more of it)
    this.gone.addScaledVector(_to.set(...this.air), dt).sub(_v);
    this.gone.set(wrap(this.gone.x, box), wrap(this.gone.y, box), wrap(this.gone.z, box));
    U.fall.value.set(this.gone.x, this.gone.y, this.gone.z, box / 4);
    // the way its streaks lie: by the craft's own way through the air, never by how the view swings or shakes
    const pose = chase?.on ? chase.flightPose : null,
      inside = !!pose && chase.mode === 'cockpit',
      v = pose ? pose.speed || 0 : 0,
      cp = pose ? Math.cos(pose.pitch) : 0,
      ease = cut || !this.going || inside !== this.inside ? 1 : 1 - Math.exp(-dt * 2.2);
    this.going ||= [0, 0, 0];
    this.inside = inside;
    this.going[0] += (v * cp * (pose ? Math.cos(pose.heading) : 0) - this.going[0]) * ease;
    this.going[1] += (v * cp * (pose ? Math.sin(pose.heading) : 0) - this.going[1]) * ease;
    this.going[2] += (v - this.going[2]) * ease;
    U.way.value.set(...streakWay(this.air, this.going, F.smear, inside), F.rough || 0);
    U.look.value.x = this.time;
    U.look.value.z = Math.min(1, F.show * level * (0.75 + 0.5 * gust));
    U.look.value.w = F.veil[1] * level * (0.35 + 1.3 * gust);
    this.onGlass(dt, level, chase);
    this.tell();
  }

  // What runs off the wings and nose of a craft at speed: a thin mist of rain, or snow or sand it has gone through. Only
  // the few nearest the view have any (their places come from the battle as it is shown).
  spray(smoke, eye) {
    const { world, near } = this,
      S = SPRAY;
    near.length = 0;
    for (const u of world.units) {
      if (!u.isFighter || u.dead || !((u.speed || 0) > S.slow) || (u.hyper && !u.hyper.shown)) continue;
      const d = (u.x - eye.x) ** 2 + (u.y - eye.y) ** 2 + ((u.z || 0) - eye.z) ** 2;
      // (none round a pilot looking out of it)
      if (d < S.far * S.far && d > 64) near.push({ u, d });
    }
    if (near.length > S.most) near.sort((a, b) => a.d - b.d).length = S.most;
    const c = this.mist,
      pale = this.kind === 'sand' ? 0.8 : 1;
    for (const { u, d } of near) {
      const cp = Math.cos(u.pitch || 0),
        sp = Math.sin(u.pitch || 0),
        ch = Math.cos(u.heading),
        sh = Math.sin(u.heading),
        cr = Math.cos(u.roll || 0),
        sr = Math.sin(u.roll || 0),
        half = Math.max(4, Math.min(14, u.visualRadius || 10)),
        fast = Math.min(1, (u.speed - S.slow) / (S.fast - S.slow)),
        long = half * (0.9 + 2.2 * fast),
        a = pale * S.thick * fast * (1 - Math.sqrt(d) / S.far);
      if (a < 0.01) continue;
      for (let i = 0; i < S.n; i++) {
        const own = S.own[i],
          t = (this.time * (1.6 + 2 * fast) * (0.8 + 0.4 * own) + i / S.n + own * 7) % 1,
          // (one in four comes off the nose, the rest off the wings)
          nose = i % 4 === 0,
          side = nose ? (own - 0.5) * 0.3 * half : (i & 1 ? 1 : -1) * half * (0.35 + 0.45 * own),
          on = (nose ? 0.5 : -0.1) * half - t * long,
          up = 0.05 * half + (nose ? 0.1 * half * (1 + t) : 0),
          // right is (sh, -ch, 0) with no roll
          x = ch * cp * on + (sh * cr - ch * sp * sr) * side - ch * sp * up,
          y = sh * cp * on + (-ch * cr - sh * sp * sr) * side - sh * sp * up,
          z = sp * on + cp * sr * side + cp * up;
        smoke.add(u.x + x, u.y + y, (u.z || 0) + z, half * (0.1 + 0.34 * t), c.r, c.g, c.b, a * Math.min(1, t * 6) * (1 - t) ** 1.4, CELL.smoke + (i & 3), own * 6.3 + t * 1.5, 1, 0.92);
      }
    }
  }

  onGlass(dt, level, chase) {
    const pit = chase?.cockpit,
      G = this.glass;
    if (!pit) return;
    if (G.parent !== pit.interior) {
      pit.interior.add(G, this.beads);
      pit.interior.updateMatrixWorld(true);
    }
    const D = this.drops;
    if (pit.making) D.fresh = true;
    if (pit.making || !pit.root.visible || chase.mode !== 'cockpit') {
      // (whoever looks out next finds it as wet as it should be)
      this.unseen += dt;
      if (this.unseen > 1.5) D.fresh = true;
      return;
    }
    if (this.cabin !== pit.cabin) this.onPanes(pit);
    if (D.fresh) D.r.fill(0), D.place.fill(0);
    this.unseen = 0;
    const suit = glassOf(pit.builtCabin, pit.builtVariant),
      U = G.material.uniforms,
      now = pit.root.quaternion,
      back = _q.copy(now).invert();
    // how the craft turns (right and up, radians a second), smoothed
    if (dt > 0) {
      this.was ||= now.clone();
      this.was.invert().multiply(now);
      const w = this.was,
        k = (w.w < 0 ? -2 : 2) / dt,
        ease = Math.min(1, dt * 6),
        most = q => Math.max(-2.5, Math.min(2.5, q * k));
      this.turn[0] += (-most(w.y) - this.turn[0]) * ease;
      this.turn[1] += (most(w.x) - this.turn[1]) * ease;
      this.was.copy(now);
    }
    const up = _v.set(0, 0, 1).applyQuaternion(back).toArray(),
      wind = _v.set(this.air[0], this.air[1], 0).normalize().applyQuaternion(back).toArray(),
      from = _v.set(...suit.from).normalize().toArray();
    D.step(dt, { speed: chase.flightPose?.speed || 0, much: level, up, wind, turn: this.turn, from, drops: suit.drops, spread: suit.spread });
    this.run = wrap(this.run + dt * 6 * D.pace ** 1.5, 1000);
    U.look.value.set(wrap(this.time, 1000), KIND[this.kind], level, D.pace);
    U.run.value.set(0, 0, this.run, suit.drops);
    U.flow.value.set(...from, suit.screen ? 1 : 0);
    U.up.value.set(...up, this.flash);
    this.beads.visible = !suit.screen;
    const B = this.beads.material.uniforms,
      { place, trail, lie } = this.beads.geometry.attributes;
    B.look.value.z = D.pace;
    B.ahead.value.set(..._v.set(1, 0, 0).applyQuaternion(back).toArray(), 0);
    // (under cloud the sun is a pale patch: faint, but it is where the light comes from)
    B.sun.value.set(..._v.copy(lighting.sunDir.value).applyQuaternion(back).normalize().toArray(), 0.9 * this.look.sun);
    const rows = pit.cabin?.light;
    if (rows) {
      B.shot.value.copy(rows[9]);
      B.shine.value.setRGB(rows[10].x, rows[10].y, rows[10].z);
    }
    this.about?.look(this.renderer.camera.position);
    place.needsUpdate = trail.needsUpdate = lie.needsUpdate = true;
  }

  // The weather goes on the panes of the cockpit that is flown from, by their directions from the seat.
  onPanes(pit) {
    this.cabin = pit.cabin;
    const pane = pit.cabin && pit.procedural.children.find(o => o.userData.glass)?.geometry;
    this.drops.panes = pane ? panesOf(pane.attributes.position.array, pane.index.array) : null;
    this.drops.fresh = true;
    this.drops.r.fill(0);
    this.drops.place.fill(0);
    if (!pane) return;
    this.rim.image.data.set(rimPicture(this.drops.panes));
    this.rim.needsUpdate = true;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pane.attributes.position.array.slice(), 3));
    g.setIndex(new THREE.BufferAttribute(pane.index.array.slice(), 1));
    this.glass.geometry.dispose();
    this.glass.geometry = g;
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
    setParticleAir(null);
    lighting.shadowTint.value.setScalar(-1);
    this.land.shade = 0;
    for (const m of [this.sky, this.fall, this.glass, this.beads]) {
      m.parent?.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
    this.rim.dispose();
    this.about?.dispose();
  }
}
