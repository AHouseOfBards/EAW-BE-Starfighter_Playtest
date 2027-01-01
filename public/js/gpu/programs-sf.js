// The Starfighter modes' own shaders for WebGPU, kept apart from the engine's. Each is the twin of a ShaderMaterial of
// ours: change both together.
import { CUT_ENDS, PASS_WGSL, families, num, simple, texBinding, vec4 } from './programs.js';
import { sfHaze } from './programs-sfhaze.js';
import { swaying } from './swaying.js';
import { PLANT_LIGHT_WGSL, SUNLIT_WGSL, TUFTS_WGSL, roofWgsl } from './plantlight.js';
import { sfFarWoods } from './programs-farwoods.js';
import { DETAILS } from '../game/sflandtexwork.js';
import { COMES, LATER, SWAP } from '../game/sflandplant.js';
import { BEDS_WGSL } from '../game/sfrock.js';
import { sfCarpet } from './programs-carpet.js';
import { sfCrown } from './programs-crown.js';

// game/sffx.js FxBatch: flames, smoke, scorches, sparks and wreckage, cut from one sheet of shapes.
const sfFx = simple({
  name: 'sfFx',
  textures: ['map'],
  soft: true,
  match: m => m.isShaderMaterial && m.name === 'sfFx',
  vertex: () => [['position', 3, 0]],
  perInstance: [
    ['fxAt', 4, 1],
    ['fxTint', 4, 2],
    ['fxShape', 4, 3],
    ['fxAxis', 4, 4]
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) at: vec4f, @location(2) tint: vec4f, @location(3) shape: vec4f, @location(4) axis: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vUv: vec2f, @location(1) vTint: vec4f, @location(2) vLook: vec2f, @location(3) vView: vec2f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  o.vUv = (vec2f(i.shape.y % 4.0, floor(i.shape.y / 4.0)) + i.position.xy * 0.49 + 0.5) * vec2f(0.25, 0.2);
  o.vTint = i.tint; o.vLook = vec2f(i.shape.w, i.axis.w);
  let q = i.position.xy * i.at.w * vec2f(1.0, i.shape.z);
  let c = cos(i.shape.x); let s = sin(i.shape.x);
  var mv = P.view * vec4f(i.at.xyz, 1.0);
  if (i.axis.w > 1.5 && i.axis.w < 2.5) {
    let n = i.axis.xyz;
    let e = normalize(select(vec3f(-n.y, n.x, 0.0), vec3f(1.0, 0.0, 0.0), abs(n.z) > 0.98));
    let f = cross(n, e);
    mv = P.view * vec4f(i.at.xyz + e * (q.x * c - q.y * s) + f * (q.x * s + q.y * c), 1.0);
  } else {
    var up = vec2f(-s, c); var tall = 1.0;
    if (i.axis.w > 0.5 && i.axis.w < 1.5) {
      let a = (P.view * vec4f(i.axis.xyz, 0.0)).xy; let l = length(a);
      up = select(up, a / max(l, 1e-4), l > 0.05);
      tall = max(l, 0.4);
    }
    mv = vec4f(mv.xy + vec2f(up.y, -up.x) * q.x + up * q.y * tall, mv.zw);
  }
  o.pos = glDepth(P.proj * mv);
  if (i.axis.w > 2.5) {
    let clip = o.pos;
    mv.z = min(mv.z + i.at.w, mv.z * 0.2);
    let near = glDepth(P.proj * mv);
    o.pos = vec4f(clip.xy, near.z / near.w * clip.w, clip.w);
  }
  o.vView = vec2f(-mv.z, i.at.w);
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let t = textureSample(mapT, mapS, v.vUv);
  let soft = select(softFade(v.pos, v.vView), 1.0, v.vLook.y > 1.5 && v.vLook.y < 2.5);
  let a = clamp(t.g * v.vTint.a, 0.0, 1.0) * soft;
  let hot = clamp((0.88 - v.vLook.x) * 20.0, 0.0, 1.0) * step(0.0, v.vLook.x) * t.r * t.r * t.r;
  let c = v.vTint.rgb * (0.3 + 0.9 * t.r) + vec3f(1.0, 0.72, 0.36) * hot;
  return vec4f(c * a, a * max(0.0, v.vLook.x));
}`
});

// game/sfbolts.js ShipBolts: ships' and craft's laser and ion shots.
const boltTwin = name => ({
  name,
  match: m => m.isShaderMaterial && m.name === name,
  vertex: () => [['position', 3, 0]],
  perInstance: [
    ['boltAt', 4, 1],
    ['boltWay', 4, 2],
    ['boltTint', 4, 3]
  ]
});
const BOLT_WGSL = `
struct VIn { @location(0) position: vec3f, @location(1) at: vec4f, @location(2) way: vec4f, @location(3) tint: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vP: vec3f, @location(1) vTint: vec4f, @location(2) vDim: f32 }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let A = (P.view * vec4f(i.at.xyz, 1.0)).xyz; let w = (P.view * vec4f(i.way.xyz, 0.0)).xyz; let B = A - w * i.way.w;
  let eye = normalize(A); var side = cross(w, eye); let sl = length(side);
  side = select(vec3f(1.0, 0.0, 0.0), side / max(sl, 1e-6), sl > 1e-4);
  var up = cross(eye, side); if (dot(up, w) < 0.0) { up = -up; }
  let s = max(i.at.w, -A.z * 0.0014); let n = i.way.w * abs(dot(w, up)) / s;
  o.vDim = 0.35 + 0.65 * i.at.w / s; o.vTint = i.tint;
  o.vP = vec3f(i.position.x, mix(-1.0, n + 1.0, i.position.y), n);
  o.pos = glDepth(P.proj * vec4f(mix(A + up * s, B - up * s, i.position.y) + side * i.position.x * s, 1.0));
  return o;
}`;
const sfBolt = simple({
  ...boltTwin('sfBolt'),
  code: () => `${BOLT_WGSL}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let k = clamp(v.vP.y / max(v.vP.z, select(2.0, 1e-3, v.vTint.a < 0.0)), 0.0, 1.0); let past = select(max(0.0, v.vP.y - v.vP.z), v.vP.y, v.vP.y < 0.0);
  let ion = step(1.0, v.vTint.a); let beat = 0.5 + 0.5 * sin(v.vP.y * 2.3 + v.vTint.a * 6.2832);
  let trail = step(v.vTint.a, -0.001); let r = mix(mix(1.0, 0.55, k * k) * mix(1.0, 0.5 + 0.4 * beat, ion * smoothstep(0.0, 0.2, k)), 1.0, trail);
  let d = length(vec2f(v.vP.x, past)) / r; let q = max(0.0, 1.0 - d * d);
  let core = (1.0 - trail) * exp(-d * d * 30.0) * mix(1.0, 0.2 + 0.5 * beat, ion * smoothstep(0.0, 0.2, k)); let body = exp(-d * d * 9.0) * step(d, 1.0);
  let fade = mix(1.0 - 0.92 * smoothstep(0.4, 1.0, k), mix(1.0, -v.vTint.a, k) * min(1.0, 3.0 * min(k, 1.0 - k)), trail);
  let c = v.vTint.rgb * (body * 1.15 + q * q * 0.2) + mix(vec3f(1.0, 0.98, 0.94), vec3f(0.5, 0.75, 1.0) * 0.8, ion) * core;
  return vec4f(c * fade * v.vDim * step(d, 1.0), 1.0);
}`
});
// (and what dims the sky behind them over a land map)
const sfBoltShade = simple({
  ...boltTwin('sfBoltShade'),
  code: () => `${BOLT_WGSL}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let k = clamp(v.vP.y / max(v.vP.z, 2.0), 0.0, 1.0); let past = select(max(0.0, v.vP.y - v.vP.z), v.vP.y, v.vP.y < 0.0);
  let d = length(vec2f(v.vP.x, past)) / mix(1.0, 0.55, k * k); let q = max(0.0, 1.0 - d * d); let near = (v.vDim - 0.35) / 0.65;
  let a = exp(-d * d * 7.0) * q * q * (1.0 - smoothstep(0.25, 1.0, k)) * near * near * 0.92;
  let c = v.vTint.rgb / max(max(v.vTint.r, v.vTint.g), max(v.vTint.b, 1e-3));
  return vec4f(1.0 - a * (1.0 - c * c), 1.0);
}`
});

// game/sflandshield.js BaseShield: the dome over a ground base's command center.
const sfDome = simple({
  name: 'sfDome',
  match: m => m.isShaderMaterial && m.name === 'sfDome',
  vertex: () => [
    ['position', 3, 0],
    ['uv', 2, 1]
  ],
  textures: ['web', 'warp'],
  params: [
    ['tint', 'c3'],
    ['look', 'v4'],
    ['h0', 'v4'],
    ['h1', 'v4'],
    ['h2', 'v4'],
    ['h3', 'v4'],
    ['h4', 'v4'],
    ['h5', 'v4']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) uv: vec2f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vN: vec3f, @location(1) vP: vec3f, @location(2) vF: vec2f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let w = D.model * vec4f(i.position, 1.0);
  o.vN = i.position; o.vP = w.xyz; o.vF = i.uv;
  o.pos = glDepth(P.proj * P.view * w);
  return o;
}
fn domeHash(p: f32) -> f32 { return fract(sin(p * 127.1) * 43758.5453); }
fn unsteady(t: f32) -> f32 { let i = floor(t); return mix(domeHash(i), domeHash(i + 1.0), smoothstep(0.0, 1.0, t - i)); }
fn bump(x: f32) -> f32 { return exp(-x * x); }
// (a hit: rings running out from it as far as it is strong, the energy round it stirred up, and a small bright middle)
fn ripple(h: vec4f, n: vec3f) -> vec2f {
  if (h.w < 0.0) { return vec2f(0.0); }
  let s = length(h.xyz); let d = distance(n, h.xyz / s); let k = 1.0 - h.w; var e = 1.0 - k * k; let w = 0.008 + 0.05 * s;
  return vec2f((bump((d - s * e) / w) + 0.6 * bump((d - s * e * 0.62) / w)) * k + 0.8 * bump(d / (s * 0.2)) * k * k * k, bump(d / (s * 0.9)) * k);
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let t = D.look.x; let weak = D.look.z; let fall = D.look.w; let lit = D.look.y * mix(1.0, 0.5 + 0.5 * unsteady(t * 9.0), weak);
  let n = normalize(v.vN);
  let s = dot(n, normalize(P.cameraPosition - v.vP)); let f = 1.0 - abs(s);
  var q = n.xy / (1.0 + n.z);
  let band = floor(n.z * 16.0 + t * 2.0);
  q += weak * step(0.8, domeHash(band + floor(t * 8.0) * 7.0)) * 0.05 * (domeHash(band) - 0.5);
  let w = textureSample(warpT, warpS, q * 1.3 + vec2f(t * 0.03, -t * 0.021)).xy - 0.5;
  let a1 = textureSample(webT, webS, q * 3.4 + w * 0.2 + vec2f(t * 0.012, t * 0.02)).r; let a2 = textureSample(webT, webS, q * 5.3 - w * 0.16 + vec2f(0.37 - t * 0.017, t * 0.009)).r;
  let net = smoothstep(0.42, 1.0, a1) * 0.8 + smoothstep(0.45, 1.0, a2) * 0.55;
  let up = max(n.z - v.vF.x, 0.0); let foot = 0.55 * exp(-up * 11.0) + 0.7 * exp(-up * 60.0); let rim = f * f * f;
  let sweep = 1.15 - fract(t * 0.13) * 1.5; let wave = select(bump((n.z - sweep) / 0.02), exp((sweep - n.z) * 9.0), n.z > sweep);
  let hit = ripple(D.h0, n) + ripple(D.h1, n) + ripple(D.h2, n) + ripple(D.h3, n) + ripple(D.h4, n) + ripple(D.h5, n);
  var a = 0.12 + net * (0.27 + 0.34 * f + 0.3 * wave + 0.7 * hit.y) + rim * 0.6 + foot * 0.6;
  let thin = textureSample(warpT, warpS, q * 0.33 + vec2f(t * 0.05, -t * 0.035)).g + 0.16 * sin(t * 5.0 + n.x * 4.0);
  a *= mix(1.0, 0.22 + 0.78 * smoothstep(0.38, 0.62, thin), weak);
  a += weak * net * 0.75 * exp(-abs(thin - 0.5) * 16.0);
  let near = select(1.0, clamp((P.fogRange.y - distance(P.cameraPosition, v.vP)) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  let air = mix(0.3, 1.0, near) * mix(smoothstep(0.03, 0.65, up), 1.0, smoothstep(0.1, 0.55, near));
  if (v.vF.y > 0.5) {
    let d = length(v.vN) - 1.0; var e = (0.85 * exp(-abs(d) * 45.0) + 0.3 * exp(-abs(d) * 8.0)) * lit;
    e = mix(e, 0.9 * bump((d - fall * 1.15) / 0.07) * (1.0 - fall) + e * (1.0 - fall), step(0.0001, fall)) * (1.0 - smoothstep(1.0, 1.2, d));
    return vec4f(mix(D.tint, vec3f(0.8, 0.94, 1.0), clamp(e * 0.8, 0.0, 1.0)) * e, e * 0.8) * air;
  }
  let burn = fall * 1.55 - 0.5 * (1.0 - n.z) - 0.9 * a1 * a1 - 0.08; let edge = select(0.0, 1.6 * exp(-abs(burn) * 9.0) + 1.1 * exp(-fall * 8.0), fall > 0.0);
  a = select(a, 0.0, fall > 0.0 && burn > 0.0) + edge * (0.35 + net * 0.6);
  a = clamp(a * lit * select(1.0, 0.5, s < 0.0) + min(hit.x, 1.0) * 0.6, 0.0, 0.94);
  let c = mix(D.tint, vec3f(0.82, 0.95, 1.0), clamp(net * (0.2 + 0.35 * f) + rim * f * 0.55 + foot * 0.45 + hit.x + edge * 0.7, 0.0, 1.0));
  return vec4f(c * a, a) * air;
}
`
});

// game/sflandwater.js: the water of a battle over a land map, what is under it and then its surface.
const SF_WATER = `
struct VIn { @location(0) position: vec3f, @location(1) depth: f32 }
struct VOut { @builtin(position) pos: vec4f, @location(0) vWorld: vec3f, @location(1) vMirror: vec4f, @location(2) vDepth: f32 }
fn cover(at: vec3f, depth: f32) -> f32 {
  let haze = select(1.0, clamp((P.fogRange.y - distance(P.cameraPosition, at)) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  return smoothstep(0.0, 1.0, depth * 0.2) * haze;
}
fn mirrored(c: f32, rough: f32) -> f32 { return 0.02 + 0.98 * pow(1.0 - c, 5.0 - 11.0 * rough) / (1.0 + 22.7 * pow(rough, 1.5)); }
fn deep(depth: f32) -> f32 { return 1.0 - exp(-max(depth, 0.0) * D.shore * 1.3); }
`;
const sfWaterVS = at => `
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  o.vWorld = i.position; o.vDepth = i.depth; o.vMirror = ${at};
  o.pos = glDepth(P.proj * D.modelView * vec4f(i.position, 1.0));
  return o;
}`;
const sfWaterIn = () => [
  ['position', 3, 0],
  ['depth', 1, 1]
];
const sfWaterBed = simple({
  name: 'sfWaterBed',
  match: m => m.isShaderMaterial && m.name === 'sfWaterBed',
  vertex: sfWaterIn,
  params: [
    ['tint', 'c3'],
    ['rough', 'f'],
    ['shore', 'f']
  ],
  code: () => `${SF_WATER}${sfWaterVS('vec4f(0.0)')}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let a = cover(v.vWorld, v.vDepth); let c = clamp(normalize(P.cameraPosition - v.vWorld).z, 0.0, 1.0);
  return vec4f(mix(vec3f(1.0), mix(vec3f(1.0), D.tint, 0.4 + 0.6 * deep(v.vDepth)) * (1.0 - 0.93 * deep(v.vDepth)) * (1.0 - mirrored(c, D.rough)), a), 1.0);
}`
});
const sfWaterTop = simple({
  name: 'sfWaterTop',
  match: m => m.isShaderMaterial && m.name === 'sfWaterTop',
  vertex: sfWaterIn,
  textures: ['bump', 'glass', 'own'],
  params: [
    ['mirror', 'm4'],
    ['sheen', 'c3'],
    ['time', 'f'],
    ['body', 'c3'],
    ['shore', 'f'],
    ['wave', 'v4'],
    ['seen', 'v2'],
    ['weather', 'v2']
  ],
  code: () => `${SF_WATER}${sfWaterVS('D.mirror * vec4f(i.position, 1.0)')}
var<private> storm: vec4f; var<private> dull: f32; var<private> laps: f32;
fn some(p: vec2f) -> f32 { return fract(sin(dot(p - 289.0 * floor(p / 289.0), vec2f(12.9898, 78.233))) * 43758.5453); }
fn falls(p: vec2f, toward: vec2f) -> vec3f {
  var all = vec3f(0.0);
  for (var i = 0.0; i < 3.0; i += 1.0) {
    let q = p / (mix(1.8, 2.6, step(0.001, storm.y)) + 1.2 * i) + i * 17.3; let cell = floor(q);
    let clock = D.time * mix(1.5, 0.6, step(0.001, storm.y)) + some(cell + i * 31.0) * 40.0; let life = fract(clock); let whole = floor(clock); let turn = whole - 97.0 * floor(whole / 97.0);
    let to = q - cell - 0.32 - 0.36 * vec2f(some(cell + turn), some(cell.yx + turn + 53.0));
    let r = length(to); let k = (r - life * 0.29) / 0.03;
    let slope = to / max(r, 0.001) * k * exp(-k * k) * 2.3 * (1.0 - life) * storm.x;
    all += vec3f(-slope, storm.x * ((1.0 - smoothstep(0.0, 0.2, life)) * (1.0 - smoothstep(0.015, 0.06, r)) + 0.8 * (1.0 - life) * (1.0 - life) * exp(-k * k) * (0.6 - 0.4 * dot(to, toward) / max(r, 0.001))) + storm.y * (1.0 - life) * (1.0 - smoothstep(0.02, 0.05, r)));
  }
  return all;
}
fn slide(at: vec3f, r: vec4f, aside: f32) -> vec2f {
  return vec2f((at.x * cos(r.y) + at.y * sin(r.y)) / r.x + r.z * cos(r.w + aside) * D.time, at.y * cos(r.y) / r.x + r.z * sin(r.w + aside) * D.time);
}
fn mirrorAt(m: vec4f, eye: vec3f, lean: vec2f, reach: f32) -> vec3f {
  var way = reflect(-eye, normalize(vec3f(lean, 1.0)));
  way.z = abs(way.z);
  let p = m + D.mirror * vec4f((way - vec3f(-eye.xy, eye.z)) * reach, 0.0);
  let low = vec2f(floor(D.seen.x / 4096.0), D.seen.x % 4096.0) / 2048.0; let high = vec2f(floor(D.seen.y / 4096.0), D.seen.y % 4096.0) / 2048.0;
  return textureSampleLevel(glassT, glassS, high - abs(high - low - abs(p.xy / max(p.w, 0.01) - low)), 0.0).rgb;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  laps = step(D.weather.y, 1.5);
  storm = vec4f(select(vec3f(0.0), vec3f(1.0), abs(floor(D.weather.x) - vec3f(0.0, 1.0, 2.0)) < vec3f(0.5)) * fract(D.weather.x), D.weather.y - 2.0 * (1.0 - laps));
  dull = dot(storm.xyz, vec3f(0.38, 0.55, 0.55));
  let to = P.cameraPosition - v.vWorld; let far = length(to); let eye = to / far;
  let w = D.wave; let fine = vec4f(w.x * 0.21, w.y + 0.9, w.z * 2.3, w.w + 0.5);
  let d = (textureSample(bumpT, bumpS, slide(v.vWorld, w, -0.7853982)).xy - 0.5) * 2.0 + (textureSample(bumpT, bumpS, slide(v.vWorld, w, 0.7853982)).xy - 0.5) * 2.0;
  var f = (textureSample(bumpT, bumpS, slide(v.vWorld, fine, -1.1)).xy - 0.5) * 2.0 + (textureSample(bumpT, bumpS, slide(v.vWorld, fine, 0.8)).xy - 0.5) * 2.0;
  let small = 1.0 / (1.0 + far * far / 810000.0); let close = 1.0 - smoothstep(70.0, 230.0, far); let rough = 0.05 + 0.07 * storm.w;
  f *= (1.0 + 1.3 * storm.w) * small;
  var hit = vec3f(0.0); if (close > 0.0 && storm.x + storm.y > 0.0) { hit = falls(v.vWorld.xy, eye.xy / max(length(eye.xy), 0.001)) * close; }
  let n = normalize(vec3f(d * (0.09 + 0.05 * storm.w) + f * 0.13 + hit.xy * 0.3, 1.0));
  let F = mirrored(clamp(dot(n, eye), 0.0, 1.0), rough);
  let lean = (d * 0.35 + f * 0.65) * rough + hit.xy * 0.2; let along = eye.xy / max(length(eye.xy), 0.001) * rough * (1.4 - small);
  let reach = 60.0 + 0.6 * far; let m = v.vMirror;
  var r = mirrorAt(m, eye, lean, reach) * 0.3 + (mirrorAt(m, eye, lean + along * 0.5, reach) + mirrorAt(m, eye, lean - along * 0.5, reach)) * 0.22 + (mirrorAt(m, eye, lean + along, reach) + mirrorAt(m, eye, lean - along, reach)) * 0.13;
  let h = max(dot(n, normalize(eye + P.sunDir)), 0.0001);
  let open = smoothstep(0.12, 0.45, dot(r, vec3f(0.333)));
  let glare = P.sunColor * (pow(h, 900.0) * 2.2 + pow(h, 120.0) * 0.16) * open * (1.0 - 0.8 * dull);
  r = mix(r, P.fogTint * 0.8, dull) * (1.0 - 0.3 * storm.y);
  let slope = length(vec2f(dpdx(v.vDepth), dpdy(v.vDepth))) / max(length(vec2f(length(dpdx(v.vWorld)), length(dpdy(v.vWorld)))), 0.0001);
  let side = v.vDepth / clamp(slope, 0.1, 0.8); let lump = textureSample(bumpT, bumpS, v.vWorld.xy / 130.0).x;
  let froth = textureSample(bumpT, bumpS, v.vWorld.xy / 23.0 + vec2f(D.time * 0.011, -D.time * 0.008)).x + 0.5 * textureSample(bumpT, bumpS, v.vWorld.yx / 9.0 - vec2f(D.time * 0.017, D.time * 0.012)).y;
  let lap = side - 4.0 - (lump - 0.5) * 22.0 - 3.0 * sin(D.time * 0.55 + lump * 14.0);
  let white = smoothstep(-3.5, 0.5, lap) * (1.0 - smoothstep(0.5, 7.0, lap)) * smoothstep(0.7, 0.92, froth) * (1.0 - smoothstep(700.0, 2400.0, far)) * laps;
  let deepest = mix(D.body * textureSample(ownT, ownS, slide(v.vWorld, vec4f(w.x * 6.0, w.yzw), 0.0)).rgb * (1.0 - 0.35 * storm.y), P.fogTint * 0.4, 0.6 * storm.z) * deep(v.vDepth);
  let lies = P.fogTint * 0.1 * storm.z * smoothstep(0.15, 0.95, lump);
  return vec4f(((P.ambient + P.fillColor + P.sunColor * 0.6) * (0.4 * white + 0.55 * hit.z) + r * D.sheen * F + deepest * (1.0 - F) + lies + glare) * cover(v.vWorld, v.vDepth), 1.0);
}`
});

// game/sfhyperstreaks.js Streaks: the lines a ship jumping in or out of hyperspace is smeared into.
const sfStreak = simple({
  name: 'sfStreak',
  match: m => m.isShaderMaterial && m.name === 'sfStreak',
  vertex: () => [['position', 3, 0]],
  perInstance: [
    ['lineAt', 4, 1],
    ['lineWay', 4, 2],
    ['lineTint', 4, 3],
    ['lineLook', 4, 4]
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) at: vec4f, @location(2) way: vec4f, @location(3) tint: vec4f, @location(4) look: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vP: vec3f, @location(1) vTint: vec4f, @location(2) vLook: vec2f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  var A = (P.view * vec4f(i.at.xyz, 1.0)).xyz; var B = A + (P.view * vec4f(i.way.xyz, 0.0)).xyz;
  let near = -4.0;
  if (A.z > near && B.z < near) { A = mix(A, B, (A.z - near) / (A.z - B.z)); }
  else if (B.z > near && A.z < near) { B = mix(B, A, (B.z - near) / (B.z - A.z)); }
  let w = B - A; let eye = normalize(mix(A, B, 0.5)); var side = cross(w, eye); let sl = length(side);
  side = select(vec3f(1.0, 0.0, 0.0), side / max(sl, 1e-6), sl > 1e-4);
  var up = cross(eye, side); if (dot(up, w) < 0.0) { up = -up; }
  let sa = max(i.at.w, -A.z * i.look.y); let sb = max(i.at.w, -B.z * i.look.y); let s = mix(sa, sb, i.position.y);
  let dim = mix(0.4 + 0.6 * i.at.w / sa, 0.4 + 0.6 * i.at.w / sb, i.position.y);
  o.vP = vec3f(i.position.x, i.position.y, abs(dot(w, up)) / max(max(sa, sb), 1e-4));
  o.vTint = vec4f(i.tint.rgb, i.tint.a * dim); o.vLook = i.look.xz;
  let at = mix(A - up * sa, B + up * sb, i.position.y) + side * i.position.x * s;
  o.pos = glDepth(P.proj * vec4f(at, 1.0));
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let n = v.vP.z + 2.0; let y = v.vP.y * n; let cap = min(1.0, n * 0.5); let soft = max(1.0, n * 0.22);
  let ends = clamp(y / soft, 0.0, 1.0) * clamp((n - y) / soft, 0.0, 1.0);
  let q = 1.0 - v.vP.x * v.vP.x;
  let a = v.vTint.a * q * q * ends * (2.0 - ends) * mix(1.0, v.vP.y, v.vLook.x) * cap;
  return vec4f(v.vTint.rgb * a, clamp(a * v.vLook.y, 0.0, 1.0));
}`
});


// game/sflandplant.js: the trees and bushes of a battle over a land map.
const solidOf = m => m?.uniforms?.look?.value.x < 0;
const sfPlant = swaying({
  name: 'sfPlant',
  depthFragment: m => !solidOf(m),
  // (leaves stand before leaves many times over, and each was lit: twiceOf)
  twice: true,
  // (wood and stone have no holes: sflandplant.js FRAG)
  variant: m => (solidOf(m) ? 'solid' : ''),
  modelView: false,
  match: m => m.isShaderMaterial && m.name === 'sfPlant',
  textures: ['map', 'roof', 'cloudMap', 'glow'],
  vertex: () => [
    ['position', 3, 0],
    ['normal', 3, 1],
    ['uv', 2, 2],
    ['leaf', 4, 3],
    ['light', 4, 6]
  ],
  perInstance: [
    ['instanceMatrix', 16, 8],
    ['own', 4, 4],
    ['seen', 1, 5]
  ],
  params: [
    ['look', 'v4'],
    ['diffuse', 'c3'],
    ['emissive', 'c3'],
    ['hazeSun', 'c3'],
    ['rough', 'f'],
    ['deep', 'v4'],
    ['cloudAt', 'v4'],
    ['reach', 'v4']
  ],
  code: m => `${roofWgsl('D')}
struct VIn { @location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f, @location(3) leaf: vec4f, @location(4) own: vec4f, @location(5) seen: f32, @location(6) light: vec4f, @location(8) im0: vec4f, @location(9) im1: vec4f, @location(10) im2: vec4f, @location(11) im3: vec4f }
struct VOut { @invariant @builtin(position) pos: vec4f, @location(0) vUv: vec2f, @location(1) vNormal: vec3f, @location(2) vWorld: vec3f, @location(3) vLeaf: vec4f, @location(4) vOwn: vec4f, @location(5) vSwap: f32, @location(6) vLit: f32, @location(7) vLamp: vec3f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let im = mat4x4f(i.im0, i.im1, i.im2, i.im3); let foot = i.im3.xyz;
  let told = floor(i.seen / 100000.0); let until = i.seen - told * 100000.0; let gone = distance(P.cameraPosition, foot.xyz); let late = told > 9.5;
  let turns = select(told, told - 10.0, late); let swap = smoothstep(${SWAP[0]}.0, ${SWAP[1]}.0, gone / select(1.0, ${LATER.toFixed(1)}, late));
  let ends = turns > 3.5; let going = select(0.0, smoothstep(0.82 * until, until, gone), until > 0.0); let turn0 = select(turns, turns - 4.0, ends);
  o.vSwap = select(select(swap - 1.0, swap, turn0 < 1.5), 0.0, turn0 < 0.5);
  if (ends && going > 0.0) { o.vSwap = smoothstep(${COMES} * until, until, gone); }
  var k = select(1.0 - going, 1.0, ends);
  if (abs(o.vSwap) > 0.999) { k = 0.0; }
  let size = length(i.im0.xyz); let round = D.reach.y * size * 1.15 + 12.0; let mid = P.proj * P.view * vec4f(foot + i.im2.xyz * D.reach.x, 1.0);
  if (k <= 0.0 || (D.reach.y > 0.0 && (mid.w < -round || abs(mid.x) > mid.w + round * length(vec2f(1.0, P.proj[0][0])) || abs(mid.y) > mid.w + round * length(vec2f(1.0, P.proj[1][1]))))) { o.pos = vec4f(2.0, 2.0, 2.0, 1.0); return o; }
  let at0 = (im * vec4f(i.position, 1.0)).xyz; var at = mix(foot, at0, k);
  if (D.look.x <= 0.0 && ends && o.vSwap > 0.0) { at = vec3f(mix(foot.xy, at.xy, 1.0 - smoothstep(0.15, 0.7, o.vSwap)), at.z); }
  let h = max(0.0, at.z - foot.z); let turn = fract(i.leaf.z); let phase = turn + i.own.x;
  at += swayed(mix(foot.xy, at.xy, D.look.z), h, i.own.x, D.look.y, D.look.z * (0.2 + 0.8 * i.leaf.x * i.leaf.w));
  at.z += i.leaf.x * i.leaf.w * (0.25 + 0.75 * S.wind.z) * min(size, 2.0) * 0.55 * sin(S.wind.w * (2.3 + turn) + phase * 6.283);
  o.vLamp = select(vec3f(0.0), textureSampleLevel(glowT, glowS, at.xy * D.deep.w + 0.5, 0.0).rgb * exp(-h / 34.0), D.deep.y > 0.0);
  o.vLit = clamp(1.3 * (i.light.w + dot((im * vec4f(i.light.xyz, 0.0)).xyz, P.sunDir) / size), 0.0, 1.0);
  o.vUv = i.uv; o.vWorld = at; o.vLeaf = vec4f(i.leaf.xy, select(smoothstep(0.78 * turn, 0.78 * turn + 0.22, clamp((distance(P.cameraPosition, foot) - 800.0) / 1300.0, 0.0, 1.0)), 0.0, i.leaf.z < 1.5), i.leaf.w); o.vNormal = normalize((im * vec4f(i.normal, 0.0)).xyz); o.vOwn = vec4f(i.own.yzw, h);
  o.pos = glDepth(P.proj * P.view * vec4f(at, 1.0));
  return o;
}
${SUNLIT_WGSL}
${TUFTS_WGSL}
@fragment fn fs(i: VOut) -> @location(0) vec4f {
  let t = textureSample(mapT, mapS, i.vUv);
  let far = distance(P.cameraPosition, i.vWorld);
  ${solidOf(m) ? '' : `if (i.vSwap != 0.0) { let h = tufts(i.vWorld); if ((i.vSwap > 0.0 && i.vSwap > h) || (i.vSwap < 0.0 && h - 1.0 >= i.vSwap)) { discard; } }`}
  let turned = abs(dot(normalize(cross(dpdx(i.vWorld), dpdy(i.vWorld))), (i.vWorld - P.cameraPosition) / far)); let off = smoothstep(350.0, 800.0, far);
  let board = i.vLeaf.w * (1.0 - smoothstep(mix(0.09, 0.02, off), mix(0.13, 0.05, off), turned));
  let to0 = S.watch.xyz - P.cameraPosition; let along = clamp(dot(i.vWorld - P.cameraPosition, to0) / max(dot(to0, to0), 1.0), 0.0, 1.0); let wide = mix(16.0, S.watch.w, along);
  let hides = select(0.0, 1.0 - smoothstep(0.7 * wide, 1.3 * wide, distance(i.vWorld, P.cameraPosition + to0 * along)), S.watch.w * i.vLeaf.w > 0.0);
  ${solidOf(m) ? '' : 'if (t.a <= mix(D.look.x * (1.0 - 0.3 * smoothstep(1500.0, 3000.0, far)), 1.01, max(hides, max(i.vLeaf.z, board)))) { discard; }'}
  ${CUT_ENDS}
  var n = normalize(i.vNormal); let v = (i.vWorld - P.cameraPosition) / far;
  if (i.vLeaf.w < 0.5 && dot(n, v) > 0.0) { n = -n; }
  let gx = dpdx(i.vUv); let gy = dpdy(i.vUv); let wx = dpdx(i.vWorld); let wy = dpdy(i.vWorld);
  var bark = t.rgb;
  if (D.rough > 0.0 && i.vLeaf.w < 0.5) {
    let Y = vec3f(0.3, 0.59, 0.11); let a = cross(wy, n); let b = cross(n, wx); let d = dot(wx, a); let y0 = dot(t.rgb, Y);
    n = normalize(abs(d) * n - sign(d) * D.rough * ((dot(textureSampleGrad(mapT, mapS, i.vUv + gx, gx, gy).rgb, Y) - y0) * a + (dot(textureSampleGrad(mapT, mapS, i.vUv + gy, gx, gy).rgb, Y) - y0) * b));
      // (moss, on what faces up, about the foot, and on the side away from the sun)
      let low = exp(-i.vOwn.w / 34.0); let away = 0.5 - 0.5 * dot(n.xy, P.sunDir.xy) / max(length(P.sunDir.xy), 0.01); let patches = sin(i.vWorld.x * 0.19 + 2.0 * sin(i.vWorld.z * 0.11)) * sin(i.vWorld.y * 0.23 + 1.7 * sin(i.vWorld.z * 0.083 + i.vWorld.x * 0.05));
      let moss = smoothstep(0.52, 0.95, low * (0.3 + 0.52 * away) + 0.75 * smoothstep(0.2, 0.75, n.z) + 0.2 * patches + 0.9 * (y0 - 0.22));
      bark = mix(bark, vec3f(0.17, 0.225, 0.08) * (0.45 + 2.0 * y0), 0.85 * moss);
  }
  let lamp = i.vLamp;
  ${PLANT_LIGHT_WGSL}
}`
});

// game/sflandbrook.js: the running water of our own land maps.
const sfBrook = simple({
  name: 'sfBrook',
  match: m => m.isShaderMaterial && m.name === 'sfBrook',
  textures: ['bed', 'roof'],
  vertex: () => [
    ['position', 3, 0],
    ['uv', 2, 1]
  ],
  perInstance: [['instanceMatrix', 16, 8]],
  params: [
    ['time', 'f'],
    ['runs', 'f'],
    ['beam', 'f'],
    ['deep', 'v4']
  ],
  code: () => `${roofWgsl('D')}
struct VIn { @location(0) position: vec3f, @location(1) uv: vec2f, @location(8) im0: vec4f, @location(9) im1: vec4f, @location(10) im2: vec4f, @location(11) im3: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vUv: vec2f, @location(1) vWorld: vec3f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let at = mat4x4f(i.im0, i.im1, i.im2, i.im3) * vec4f(i.position, 1.0);
  o.vUv = i.uv; o.vWorld = at.xyz; o.pos = glDepth(P.proj * P.view * at);
  return o;
}
fn sunlit(wp: vec3f) -> f32 {
  if (P.shadowOn < 0.5) { return 1.0; }
  let p = (P.shadowMatrix * vec4f(wp, 1.0)).xyz;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) { return 1.0; }
  let e = min(p.xy, 1.0 - p.xy);
  return mix(1.0, textureSampleCompareLevel(shadowMap, shadowS, p.xy, p.z - 0.0022), smoothstep(0.0, 0.05, min(e.x, e.y)));
}
fn dot4(c: vec2f) -> f32 { var q = fract(vec3f(c.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn rise(p: vec2f) -> vec3f {
  let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f); let g = 6.0 * f * (1.0 - f);
  let a = dot4(i); let b = dot4(i + vec2f(1.0, 0.0)); let c = dot4(i + vec2f(0.0, 1.0)); let d = dot4(i + vec2f(1.0, 1.0)); let k = a - b - c + d;
  return vec3f(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, g * (vec2f(b - a, c - a) + k * u.yx));
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let to = P.cameraPosition - v.vWorld; let far = length(to); let eye = to / far; let time = D.time; let runs = D.runs;
    var fallen = vec4f(0.0); var turn = 0.0;
    // (what falls or lies in the air: 2 a stream that falls, 3 the white veils before it, 4 the foam where it strikes, 5 spray, 6 a shaft of sun)
    if (runs > 1.5) {
      let lit = P.ambient + P.fillColor * 0.6 + P.sunColor * sunlit(v.vWorld + vec3f(0.0, 0.0, 6.0)) * 0.4;
      let hazy = select(1.0, clamp((P.fogRange.y - far) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0); let soft = 1.0 - smoothstep(300.0, 900.0, far); var alpha = 0.0;
      var col0 = vec3f(0.0);
      if (runs > 5.5) {
        return vec4f(textureSample(bedT, bedS, v.vUv).rgb * hazy * D.beam, smoothstep(0.08, 0.6, abs(dot(normalize(cross(dpdx(v.vWorld), dpdy(v.vWorld))), eye))));
      } else if (runs > 4.5) {
        let d = v.vUv * 2.0 - 1.0;
        let puff = rise(vec2f(v.vWorld.x + v.vWorld.y, v.vWorld.z - time * 5.0) / 13.0 + time * 0.15).x * 0.65 + rise(vec2f(v.vWorld.x - v.vWorld.y, v.vWorld.z - time * 8.0) / 5.0).x * 0.35;
        alpha = pow(max(0.0, 1.0 - length(d)), 1.3) * smoothstep(0.15, 0.85, puff) * 0.5;
        col0 = mix(P.fogTint, vec3f(0.93, 0.96, 0.97), 0.6) * lit * 1.05;
      } else if (runs > 3.5) {
        let g = v.vUv.y * 96.0 / 40.0; let w = 0.55 * rise(v.vWorld.xy / 5.5 + time * vec2f(0.7, -0.5)).x + 0.45 * rise(v.vWorld.xy / 1.9 - time * vec2f(0.9, 0.6)).x;
        alpha = smoothstep(g * 0.95 - 0.12, g * 0.95 + 0.2, w) * (1.0 - smoothstep(0.75, 1.0, g)) * 0.92;
        col0 = mix(vec3f(0.6, 0.7, 0.7), vec3f(0.95, 0.97, 0.97), w) * lit;
      } else {
        // (strands of three sizes, the thin ones the faster, wavering; more and more of them apart the longer it has fallen)
        let along = v.vUv.y * -96.0; let fell = max(0.0, along); let thin = runs - 2.0; let x = (v.vUv.x - 1.0) * 74.0 + 0.5 * (rise(vec2f(v.vUv.x * 11.4, along / 17.0 - time * 2.2)).x - 0.5);
        let y = along - time * 46.0; turn = mix(smoothstep(-9.0, 7.0, along), 1.0, thin);
        let f1 = rise(vec2f(x / 6.5 + 40.0, y / 90.0)); let f2 = rise(vec2f(x / 2.1 + 70.0, (y - time * 9.0) / 52.0)); let f3 = rise(vec2f(x / 0.75 + 90.0, (y - time * 17.0) / 24.0));
        let d = 0.42 * f1.x + 0.36 * f2.x + 0.22 * mix(0.5, f3.x, soft); let apart = smoothstep(0.0, 70.0, fell);
        let low = mix(0.14, 0.3, apart) + 0.13 * thin;
        alpha = smoothstep(low, low + 0.2, d) * mix(0.96, 0.72, thin);
        // (whole where it bends over; its sides are strands too, and no veil has a top edge)
        alpha = mix(1.0, alpha, mix(smoothstep(0.0, 16.0, along), 1.0, thin));
        alpha *= mix(smoothstep(0.0, 7.0, 46.0 - abs(v.vUv.x - 1.0) * 74.0 + 16.0 * (f1.x - 0.5) + 9.0 * (f2.x - 0.5) + 30.0 * (1.0 - turn)), smoothstep(6.0, 34.0, along + 14.0 * (f2.x - 0.5)), thin);
        // (clear at its lip, where the rock shows dark through it, and white once it is broken up)
        let white = clamp(smoothstep(low + 0.02, low + 0.36, d) * mix(0.1, 1.0, smoothstep(0.0, 22.0, fell)) + 0.35 * thin, 0.0, 1.0);
        col0 = mix(vec3f(0.13, 0.19, 0.17), vec3f(0.93, 0.96, 0.97), white) * lit * mix(0.8, 1.0, f2.x);
      }
      fallen = vec4f(mix(P.fogTint, col0, hazy), alpha);
      if (runs > 2.5) { return fallen; }
    }
  let ux = dpdx(v.vUv); let uy = dpdy(v.vUv);
  var up = (dpdx(v.vWorld).xy * uy.x - dpdy(v.vWorld).xy * ux.x) * sign(ux.y * uy.x - uy.y * ux.x);
  up = select(vec2f(1.0, 0.0), up / max(length(up), 1e-6), dot(up, up) > 1e-12);
  let aside = vec2f(-up.y, up.x); var q = vec2f((v.vUv.x - 1.0) * 74.0, v.vUv.y * 96.0);
  if (runs < 0.5) { q = v.vWorld.xy; }
  let fade = 1.0 / (1.0 + far * far / 160000.0); let flow = min(runs, 1.0);
  let a = rise(vec2f(q.x / 9.0, (q.y + time * 15.0 * flow) / 17.0 + time * 0.3 * (1.0 - flow))); let b = rise(vec2f(q.x / 3.7 + 5.0, (q.y + time * 24.0 * flow) / 6.0 - time * 0.5)); let c = rise(vec2f(q.x / 1.5 + 9.0, (q.y + time * 31.0 * flow) / 2.4 + time * 0.8));
  let s = a.yz * vec2f(0.11, 0.06) + b.yz * vec2f(0.12, 0.08) + c.yz * vec2f(0.1, 0.07) * fade;
  let n = normalize(vec3f(-(aside * s.x + up * s.y) * mix(0.16, 0.6, fade), 1.0));
  let shoal = rise(vec2f(q.x / 23.0 + 3.0, q.y / 60.0)).x; var deep = clamp(1.0 - abs(v.vUv.x - 1.0) * 1.5, 0.0, 1.0);
  if (runs < 0.5) { deep = 1.0 - smoothstep(0.2, 0.62, v.vUv.y); }
  deep = deep * (0.35 + 1.1 * shoal);
  let F = 0.03 + 0.97 * pow(1.0 - clamp(dot(n, eye), 0.0, 1.0), 5.0); let open = sunlit(v.vWorld);
  let light = P.ambient + P.fillColor * 0.6 + P.sunColor * open * max(P.sunDir.z, 0.0);
  let stones = textureSample(bedT, bedS, (v.vWorld.xy - eye.xy / max(eye.z, 0.3) * 4.0 * deep - n.xy * 9.0 * (0.4 + deep)) / 58.0).rgb;
  let path = deep * (0.9 + 0.9 / max(eye.z, 0.35));
  let bodyLit = stones * light * 0.8 * exp(-path * vec3f(0.8, 0.5, 0.58)) + vec3f(0.07, 0.115, 0.095) * light * (1.0 - exp(-path));
  var r = reflect(-eye, n); r.z = max(r.z, 0.06);
  let roof = v.vWorld.xy + r.xy / r.z * min(200.0, 60.0 + far * 0.4);
  var gaps = 0.62 * rise(roof / 46.0).x + 0.38 * rise(roof / 13.0).x; var sky = smoothstep(0.42, 0.74, gaps + 0.12 * r.z);
  let wide = smoothstep(2.0, 16.0, max(length(dpdx(roof)), length(dpdy(roof)))); sky = mix(sky, 0.34, wide); gaps = mix(gaps, 0.5, wide);
  let over = mix(vec3f(0.075, 0.095, 0.06) * (0.6 + gaps) + 0.12 * P.fogTint * (1.0 - r.z), P.fogTint * 1.25, sky);
  let h = max(dot(n, normalize(eye + P.sunDir)), 0.0001);
  var col = mix(bodyLit, over, F) + P.sunColor * open * (pow(h, 500.0) * 2.6 + pow(h, 60.0) * 0.07);
  let wx = dpdx(v.vWorld); let wy = dpdy(v.vWorld);
  let tilt = select(smoothstep(0.05, 0.17, length(vec2f(wx.z * wy.y - wy.z * wx.y, wy.z * wx.x - wx.z * wy.x)) / max(abs(wx.x * wy.y - wx.y * wy.x), 1e-9)), 0.0, runs > 1.5);
  let rough = smoothstep(0.56, 0.98, 0.42 * tilt + shoal * 0.35 + 0.65 * rise(vec2f(q.x / 7.0 + 40.0, q.y / 26.0)).x + 0.08 * (b.x - 0.5)) * flow; let froth = smoothstep(0.42, 0.8, 0.6 * b.x + 0.4 * c.x + 0.25 * rough);
  let w = vec2f(q.x * 0.8 + q.y * 0.6, q.y * 0.8 - q.x * 0.6) + time * 13.0 * flow * vec2f(0.6, 0.8) + 2.6 * vec2f(rise(q / 2.7 + 11.0).x, rise(q / 2.3 + 51.0).x); var lace = 1.0 - min(abs(rise(w / vec2f(3.1, 2.6)).x - 0.5), abs(rise(w / vec2f(1.4, 1.2) + 31.0).x - 0.5) * 1.3) * 4.2;
  lace = mix(0.45, clamp(lace, 0.0, 1.0), 1.0 / (1.0 + far * far / 40000.0));
  col = mix(col, vec3f(0.7, 0.75, 0.74) * light, rough * froth * (0.16 + 0.5 * lace));
  var clear = select(1.0, clamp((P.fogRange.y - far) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  if (D.deep.y > 0.0) { let r0 = skyAt(v.vWorld.xy); col *= mix(1.0, skyOver(r0, vec3f(0.0, 0.0, 1.0), 0.0), 0.7); clear *= 1.0 - mistAt(r0, 0.0, far); }
  var left = 1.0;
  if (runs > 1.1 && runs < 1.5) { left = smoothstep(0.0, 190.0, q.y + 90.0 * (rise(v.vWorld.xy / 41.0).x - 0.6) + 26.0 * (rise(v.vWorld.xy / 9.0).x - 0.5)) * mix(1.0 - smoothstep(0.4, 0.95, abs(v.vUv.x - 1.0)), 1.0, smoothstep(110.0, 210.0, q.y)); }
  return mix(vec4f(mix(P.fogTint, col, clear), left), fallen, turn);
}`
});

// game/sflandtufts.js: the grass of a battle over a land map, each card turned to the eye.
const sfTuft = simple({
  name: 'sfTuft',
  modelView: false,
  match: m => m.isShaderMaterial && m.name === 'sfTuft',
  textures: ['map', 'cloudMap'],
  vertex: () => [
    ['position', 3, 0],
    ['leaf', 3, 1],
    ['uv', 2, 2]
  ],
  perInstance: [
    ['instanceMatrix', 16, 8],
    ['ground', 4, 3],
    ['seen', 1, 4],
    ['slope', 2, 5],
    ['bend', 4, 6]
  ],
  params: [
    ['bright', 'f'],
    ['cloudAt', 'v4']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) leaf: vec3f, @location(2) uv: vec2f, @location(3) ground: vec4f, @location(4) seen: f32, @location(5) slope: vec2f, @location(6) bend: vec4f, @location(8) im0: vec4f, @location(9) im1: vec4f, @location(10) im2: vec4f, @location(11) im3: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vUv: vec2f, @location(1) vWorld: vec3f, @location(2) vUp: f32, @location(3) vGround: vec4f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  var at = (mat4x4f(i.im0, i.im1, i.im2, i.im3) * vec4f(i.position, 1.0)).xyz;
  let off = at.xy - i.im3.xy; at.z += dot(i.slope, off) + dot(i.bend, vec4f(off * off, off.x * off.y, 1.0)); let to = P.cameraPosition - at;
  let k = select(1.0, 1.0 - smoothstep(0.82 * i.seen, i.seen, distance(P.cameraPosition.xy, at.xy)), i.seen > 0.0);
  let size = length(i.im0.xyz) * k; let steep = clamp(to.z / max(length(to), 0.01), 0.0, 1.0);
  var d = to.xy / max(length(to.xy), 0.01);
  let c = cos(i.leaf.z); let s = sin(i.leaf.z);
  d = vec2f(d.x * c - d.y * s, d.x * s + d.y * c);
  let up = normalize(vec3f(-d * steep * 1.2, 1.0 - 0.4 * steep));
  var rise = up * i.leaf.y * size;
  rise.z = mix(min(rise.z, max(0.5 * to.z, 0.0)), rise.z, smoothstep(40.0, 120.0, length(to)));
  o.vWorld = at + vec3f(-d.y, d.x, 0.0) * i.leaf.x * size + rise;
  o.vUp = clamp(i.leaf.y / 10.0, 0.0, 1.0); o.vUv = i.uv; o.vGround = i.ground;
  o.pos = glDepth(P.proj * P.view * vec4f(o.vWorld, 1.0));
  return o;
}
fn sunlit(wp: vec3f) -> f32 {
  if (P.shadowOn < 0.5) { return 1.0; }
  let p = (P.shadowMatrix * vec4f(wp + vec3f(0.0, 0.0, 3.0), 1.0)).xyz;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) { return 1.0; }
  let e = min(p.xy, 1.0 - p.xy);
  return mix(1.0, mix(0.5 * P.shadowOn, 1.0, textureSampleCompareLevel(shadowMap, shadowS, p.xy, p.z - 0.0015)), smoothstep(0.0, 0.05, min(e.x, e.y)));
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let t = textureSample(mapT, mapS, v.vUv);
  let a = t.a * smoothstep(0.0, 0.25, v.vUp);
  if (a < 0.2) { discard; }
  let far = distance(P.cameraPosition, v.vWorld);
  var own = t.rgb * D.bright * min(dot(v.vGround.rgb, vec3f(0.299, 0.587, 0.114)), 0.62);
  let top = max(own.r, max(own.g, own.b)); let loud = smoothstep(0.5, 0.8, (top - min(own.r, min(own.g, own.b))) / max(top, 0.001)) * smoothstep(0.12, 0.3, top);
  own = mix(own, vec3f(dot(own, vec3f(0.299, 0.587, 0.114))), 0.4 * loud) * (1.0 - 0.25 * loud);
  var c = mix(v.vGround.rgb, own, (0.3 + 0.55 * v.vUp) * (1.0 - 0.6 * smoothstep(700.0, 3200.0, far))) * (0.78 + 0.34 * v.vUp);
  let light = P.ambient + P.fillColor * max(P.fillDir.z, 0.0) + P.fillColor2 * max(P.fillDir2.z, 0.0) + P.sunColor * max(P.sunDir.z, 0.0);
  c *= light * sunlit(v.vWorld) * v.vGround.a * mix(0.86, 1.0, smoothstep(0.32, 0.56, dot(P.fogTint, vec3f(0.3, 0.59, 0.11))));
  if (D.cloudAt.z > 0.0) { c *= textureSampleLevel(cloudMapT, cloudMapS, (v.vWorld.xy + D.cloudAt.xy) / D.cloudAt.z, 0.0).rgb; }
  let haze = select(1.0, clamp((P.fogRange.y - far) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  return vec4f(mix(P.fogTint, c, haze), a);
}`
});

// game/sflandtex.js: the ground of a battle over a land map.
const GROUND_SLOTS = 64,
  GROUND_LISTS = ['planeU', 'planeV', 'matDiffuse', 'matSpecular'],
  GROUND_FINE = ['fineA', 'fineB', 'fineC', 'fineD'];
const sfGround = {
  name: 'sfGround',
  match: m => m.isShaderMaterial && m.name === 'sfGround',
  key: () => 'sfGround',
  attributes: () => ({
    vertex: [
      ['position', 3, 0],
      ['normal', 3, 1],
      ['layers', 4, 2],
      ['corner', 2, 3],
      ['shade', 4, 4]
    ],
    instance: []
  }),
  layout: [
    ...texBinding(0, 'float', '2d-array'),
    ...texBinding(2, 'float', '2d-array'),
    ...texBinding(4),
    ...GROUND_FINE.flatMap((_, k) => texBinding(6 + k * 2)),
    { binding: 14, visibility: 3, buffer: { type: 'uniform' } },
    ...texBinding(15),
    ...texBinding(17)
  ],
  textures: m => ['map', 'bump', 'clouds', ...GROUND_FINE, 'foot', 'roof'].map(k => m.uniforms[k].value),
  block: {
    size: (GROUND_SLOTS * 4 + 5) * 16,
    fill(m, f) {
      const U = m.uniforms;
      GROUND_LISTS.forEach((name, q) => {
        for (let k = 0; k < GROUND_SLOTS; k++) vec4(f, (q * GROUND_SLOTS + k) * 4, U[name].value[k]);
      });
      const c = U.cloudAt.value,
        o = GROUND_SLOTS * 16;
      f[o] = c.x;
      f[o + 1] = c.y;
      f[o + 2] = c.z;
      f[o + 3] = num(U.detail);
      const s = U.hazeSun.value;
      f[o + 4] = s.r;
      f[o + 5] = s.g;
      f[o + 6] = s.b;
      f[o + 7] = U.wet.value;
      vec4(f, o + 8, U.footAt.value);
      vec4(f, o + 12, U.deep.value);
      vec4(f, o + 16, U.strata.value);
    }
  },
  params() {},
  code: () =>
    PASS_WGSL +
    `
struct Draw { model: mat4x4f, modelView: mat4x4f }
struct Ground { ${GROUND_LISTS.map(n => `${n}: array<vec4f, ${GROUND_SLOTS}>`).join(', ')}, cloudAt: vec3f, detail: f32, hazeSun: vec3f, wet: f32, footAt: vec4f, deep: vec4f, strata: vec4f }
@group(1) @binding(0) var mapT: texture_2d_array<f32>;
@group(1) @binding(1) var mapS: sampler;
@group(1) @binding(2) var bumpT: texture_2d_array<f32>;
@group(1) @binding(3) var bumpS: sampler;
@group(1) @binding(4) var cloudsT: texture_2d<f32>;
@group(1) @binding(5) var cloudsS: sampler;
${GROUND_FINE.map((n, k) => `@group(1) @binding(${6 + k * 2}) var ${n}T: texture_2d<f32>;\n@group(1) @binding(${7 + k * 2}) var ${n}S: sampler;`).join('\n')}
@group(1) @binding(14) var<uniform> G: Ground;
@group(1) @binding(15) var footT: texture_2d<f32>;
@group(1) @binding(16) var footS: sampler;
@group(1) @binding(17) var roofT: texture_2d<f32>;
@group(1) @binding(18) var roofS: sampler;
${roofWgsl('G')}@group(2) @binding(0) var<uniform> D: Draw;
struct VIn { @location(0) position: vec3f, @location(1) normal: vec3f, @location(2) layers: vec4f, @location(3) corner: vec2f, @location(4) shade: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vCorner: vec2f, @location(1) vNormal: vec3f, @location(2) vWorld: vec3f, @location(3) vShade: vec4f, @location(4) @interpolate(flat) vLayers: vec4f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  o.vCorner = i.corner; o.vLayers = i.layers; o.vShade = i.shade;
  o.vNormal = i.normal; o.vWorld = i.position;
  o.pos = glDepth(P.proj * D.modelView * vec4f(i.position, 1.0));
  return o;
}
fn sunlit(wp: vec3f) -> f32 {
  if (P.shadowOn < 0.5) { return 1.0; }
  let p = (P.shadowMatrix * vec4f(wp + vec3f(0.0, 0.0, 1.5), 1.0)).xyz;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) { return mix(0.5 * P.shadowOn, 1.0, inWood(wp, 0.0, P.sunDir)); }
  let d = p.z - 0.0015; let o = P.shadowTexel * 1.3;
  var s = textureSampleCompareLevel(shadowMap, shadowS, p.xy, d);
  s += textureSampleCompareLevel(shadowMap, shadowS, p.xy + vec2f(-o, -o), d) + textureSampleCompareLevel(shadowMap, shadowS, p.xy + vec2f(o, -o), d) + textureSampleCompareLevel(shadowMap, shadowS, p.xy + vec2f(-o, o), d) + textureSampleCompareLevel(shadowMap, shadowS, p.xy + vec2f(o, o), d);
  let e = min(p.xy, 1.0 - p.xy);
  return mix(0.5 * P.shadowOn, 1.0, mix(inWood(wp, 0.0, P.sunDir), s / 5.0 * mix(inWood(wp, 0.0, P.sunDir), 1.0, thrown(wp.xy)), smoothstep(0.0, 0.05, min(e.x, e.y))));
}
// (the haze at w: warmer toward the sun, as game/sflandsky.js has it)
fn sunnyHaze(w: vec3f, more: vec3f) -> vec3f {
  let to = w.xy - P.cameraPosition.xy; let side = clamp(dot(to, P.sunDir.xy) / max(length(to) * length(P.sunDir.xy), 0.0001), 0.0, 1.0);
  return P.fogTint + more * side * side * side;
}
var<private> n: vec3f;
var<private> dPx: vec3f;
var<private> dPy: vec3f;
var<private> tint: vec3f;
var<private> gloss: vec3f;
var<private> bent: vec3f;
var<private> white: f32;
var<private> stone: f32;
var<private> day: f32;
var<private> calm: f32;
var<private> more: f32;
var<private> vWorld: vec3f;
var<private> part: f32;
var<private> thick: f32;
var<private> slow: f32;
var<private> far: f32;
const TURN = mat2x2f(0.421, 0.089, -0.089, 0.421);
const WIDE = array<f32, 4>(46.0, 27.0, 21.0, 44.0);
const NEXT = vec2f(0.387, 0.619);
const SMALLER = mat2x2f(4.1, 2.3, -2.3, 4.1);
const SMALLEST = mat2x2f(-7.6, 20.7, -20.7, -7.6);
fn fineOf(kind: i32, at: vec2f, gx: vec2f, gy: vec2f) -> vec4f {
  if (kind == 0) { return textureSampleGrad(fineAT, fineAS, at, gx, gy); }
  if (kind == 1) { return textureSampleGrad(fineBT, fineBS, at, gx, gy); }
  if (kind == 2) { return textureSampleGrad(fineCT, fineCS, at, gx, gy); }
  return textureSampleGrad(fineDT, fineDS, at, gx, gy);
}
${BEDS_WGSL}
fn lay(i: i32, U: vec3f, V: vec3f, w: f32) {
  let at = vec2f(dot(U, vWorld), dot(V, vWorld)); let gx = vec2f(dot(U, dPx), dot(V, dPx)); let gy = vec2f(dot(U, dPy), dot(V, dPy));
  let pic = i32(G.planeU[i].w + 0.5); let bum = i32(G.planeV[i].w + 0.5);
  let own = G.matDiffuse[i].w > 0.5; let broken = own && G.detail > 0.5;
  let big = select(0.0, smoothstep(0.0, 0.14, thick - mix(1.1, 0.42, smoothstep(300.0, 1600.0, far))), broken);
  var k = select(0.0, smoothstep(0.42, 0.58, fract(part)), broken);
  var o = select(vec2f(0.0), floor(part) * NEXT, broken);
  if (k >= 1.0) { o += NEXT; }
  var t = vec4f(0.0); var b = vec3f(0.5, 0.5, 1.0);
  let relief = 1.0 - smoothstep(2500.0, 4000.0, far);
  if (big < 1.0) { t = textureSampleGrad(mapT, mapS, at + o, pic, gx, gy); if (relief > 0.0) { b = textureSampleGrad(bumpT, bumpS, at + o, bum, gx, gy).xyz; } }
  if (big < 1.0 && k > 0.0 && k < 1.0) {
    let q = textureSampleGrad(mapT, mapS, at + o + NEXT, pic, gx, gy);
    k = clamp((k - 0.5) * 1.6 + 0.5 + dot(q.rgb - t.rgb, vec3f(1.2)) * 4.0 * k * (1.0 - k) * more, 0.0, 1.0);
    t = mix(t, q, k); if (relief > 0.0) { b = mix(b, textureSampleGrad(bumpT, bumpS, at + o + NEXT, bum, gx, gy).xyz, k); }
  }
  if (big > 0.0) {
    let l = TURN * at + 0.21; let lx = TURN * gx; let ly = TURN * gy;
    t = mix(t, textureSampleGrad(mapT, mapS, l, pic, lx, ly), big); if (relief > 0.0) { b = mix(b, mix(vec3f(0.5, 0.5, 1.0), textureSampleGrad(bumpT, bumpS, l, bum, lx, ly).xyz, 0.75), big); }
  }
  let wide = f32(textureDimensions(mapT).x); let near = -0.23 * log2(max(min(dot(gx, gx), dot(gy, gy)) * wide * wide, 0.000001)) - 0.12;
  if (broken && more < 1.0) { let s = max(7.0, 14.0 * exp2((near + 0.12) / 0.46)); t = vec4f(mix(t.rgb, textureSampleGrad(mapT, mapS, at + o, pic, gx * s, gy * s).rgb, 0.6 * (1.0 - more) * (1.0 - big)), t.a); }
  b = mix(vec3f(0.0, 0.0, 1.0), b * 2.0 - 1.0, relief);
  if (broken && near > 0.0) {
    let mean = textureSampleLevel(mapT, mapS, at, pic, 12.0).rgb; let first = 1.0 - smoothstep(1.0, 2.0, near); let second = smoothstep(1.0, 2.0, near);
    var h = vec3f(0.0); var hb = vec2f(0.0);
    if (first > 0.0) { let a = SMALLER * at + 0.37; let ax = SMALLER * gx; let ay = SMALLER * gy; h += textureSampleGrad(mapT, mapS, a, pic, ax, ay).rgb * first; hb += (textureSampleGrad(bumpT, bumpS, a, bum, ax, ay).xy * 2.0 - 1.0) * first; }
    if (second > 0.0) { let a = SMALLEST * at + 0.71; let ax = SMALLEST * gx; let ay = SMALLEST * gy; h += textureSampleGrad(mapT, mapS, a, pic, ax, ay).rgb * second; hb += (textureSampleGrad(bumpT, bumpS, a, bum, ax, ay).xy * 2.0 - 1.0) * second; }
    let share = smoothstep(0.0, 1.0, near);
    t = vec4f(mix(t.rgb, mean, 0.3 * share * more) * mix(vec3f(1.0), clamp((h + 0.03) / (mean + 0.03), vec3f(0.4), vec3f(1.9)), share * mix(0.5, 0.62, more)), t.a);
    b = vec3f(b.xy * (1.0 - 0.3 * share * more) + hb * 0.7 * share * more, b.z);
  }
  if (own) { t = vec4f(t.rgb * (1.0 + slow * vec3f(0.15, 0.13, 0.08)), t.a); }
  let kind = clamp(i32(G.matSpecular[i].w), 0, 3);
  let r = 1.0 / (length(U) * WIDE[kind]); let dots = min(dot(gx, gx), dot(gy, gy)) * r * r * 262144.0;
  if (G.detail > 0.5 && dots < 32.0) {
    var f = (fineOf(kind, at * r, gx * r, gy * r) * 2.0 - 1.0) * (1.0 - smoothstep(4.0, 32.0, dots));
    if (dots < 1.2) { f += (fineOf(kind, at.yx * r * 4.3, gx.yx * r * 4.3, gy.yx * r * 4.3).grba * 2.0 - 1.0) * 0.8 * (1.0 - smoothstep(0.1, 1.2, dots)); }
    f *= fract(G.matSpecular[i].w) * (0.3 + 0.7 * thick);
    t = vec4f(t.rgb * (1.0 + f.b * mix(0.8, 0.5, more)), t.a); b = vec3f(b.xy + f.rg * 0.6 * more, b.z);
  }
  b = vec3f(b.xy * calm * more, b.z);
  let Tv = normalize(U - n * dot(U, n)); let Bv = normalize(V - n * dot(V, n));
  bent += (Tv * b.x + Bv * b.y + n * b.z) * w;
  tint += t.rgb * G.matDiffuse[i].rgb * w; gloss += t.a * G.matSpecular[i].rgb * w; white += fract(G.matDiffuse[i].w) * 2.5 * w; if (kind == ${DETAILS.indexOf('rock')} && own) { stone += w; }
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  vWorld = v.vWorld; part = v.vShade.y; thick = v.vShade.z; slow = v.vShade.w; far = distance(P.cameraPosition, vWorld);
  n = normalize(v.vNormal); dPx = dpdx(vWorld); dPy = dpdy(vWorld);
  day = smoothstep(0.32, 0.56, dot(P.fogTint, vec3f(0.3, 0.59, 0.11))); calm = mix(1.0, clamp(P.sunDir.z * 1.5, 0.3, 1.0), day); more = smoothstep(0.78, 0.98, calm);
  let cl = textureSample(cloudsT, cloudsS, (vWorld.xy + G.cloudAt.xy) / G.cloudAt.z).rgb;
  let stood = textureSample(footT, footS, vWorld.xy * G.footAt.x + G.footAt.y).r;
  let Ly = v.vLayers;
  var w = vec4f((1.0 - v.vCorner.x) * (1.0 - v.vCorner.y), v.vCorner.x * (1.0 - v.vCorner.y), (1.0 - v.vCorner.x) * v.vCorner.y, v.vCorner.x * v.vCorner.y);
  if (Ly.y == Ly.x) { w.x += w.y; w.y = 0.0; }
  if (Ly.z == Ly.x) { w.x += w.z; w.z = 0.0; } else if (Ly.z == Ly.y) { w.y += w.z; w.z = 0.0; }
  if (Ly.w == Ly.x) { w.x += w.w; w.w = 0.0; } else if (Ly.w == Ly.y) { w.y += w.w; w.w = 0.0; } else if (Ly.w == Ly.z) { w.z += w.w; w.w = 0.0; }
  w = max(w - 0.08, vec4f(0.0)); w /= w.x + w.y + w.z + w.w;
  let side = smoothstep(0.42, 0.58, abs(n.x) / max(abs(n.x) + abs(n.y), 0.0001));
  let last = select(select(select(3, 6, w.y > 0.0), 9, w.z > 0.0), 12, w.w > 0.0);
  for (var q = 0; q < last; q++) {
    let c = q / 3; let way = q - c * 3; var share = w[c];
    if (share <= 0.0) { q += 2 - way; continue; }
    let i = clamp(i32(Ly[c] + 0.5), 0, ${GROUND_SLOTS - 1});
    var U = G.planeU[i].xyz; var V = G.planeV[i].xyz;
    let size = length(U); let top = smoothstep(0.5, 0.64, abs(dot(n, cross(U, V))) / (size * size));
    if (way == 0) { share *= top; if (top >= 1.0) { q += 2; } }
    else { share *= (1.0 - top) * select(1.0 - side, side, way == 1); U = select(vec3f(size, 0.0, 0.0), vec3f(0.0, size, 0.0), way == 1); V = vec3f(0.0, 0.0, -size);
      if (abs(n.z) > 0.8) { U = vec3f(size, 0.0, 0.0); V = vec3f(0.0, -size, 0.0); } }
    if (share > 0.0) { lay(i, U, V, share); }
  }
  if (G.strata.x + G.strata.w > 0.0 && stone > 0.02 && n.z < 0.93) {
    let steep = stone * (1.0 - smoothstep(0.72, 0.93, n.z)); let aside = vec2f(-n.y, n.x) / max(length(n.xy), 0.001);
    let beds = bedsOf(vWorld, aside, max(length(dPx), length(dPy)), G.strata);
    tint *= mix(1.0, beds.x, steep); bent += (vec3f(0.0, 0.0, 1.0) * beds.y + vec3f(aside, 0.0) * beds.z) * steep;
  }
  let loud = max(tint.r, max(tint.g, tint.b)); let much = (loud - min(tint.r, min(tint.g, tint.b))) / max(loud, 0.001);
  if (much > 0.4) { tint = mix(vec3f(dot(tint, vec3f(0.3, 0.59, 0.11))), tint, (0.4 + (much - 0.4) * 0.65) / much); }
  let damp = (1.0 - smoothstep(0.0, 2.0 + 26.0 * thick * thick, vWorld.z - G.wet)) * (0.25 + 0.75 * thick); tint *= 1.0 - 0.42 * damp; gloss += 0.16 * damp;
  if (G.deep.y > 0.0) { tint = mix(tint, vec3f(0.085, 0.118, 0.05) * (0.5 + 2.4 * dot(tint, vec3f(0.3, 0.59, 0.11))), 0.8 * (1.0 - thrown(vWorld.xy)) * smoothstep(600.0, 1800.0, far)); }
  var roofed = vec4f(1.0, 0.5, 0.5, 0.0); var sky = 1.0; var mist = 0.0; var soaked = 0.0;
  if (G.deep.y > 0.0) { roofed = skyAt(vWorld.xy); sky = skyOver(roofed, n, 0.0); mist = mistAt(roofed, 0.0, far); soaked = G.deep.x * (0.55 + 0.45 * thick); tint = max(mix(vec3f(dot(tint, vec3f(0.3, 0.59, 0.11))), tint, 1.0 + 0.25 * soaked), vec3f(0.0)) * (1.0 - 0.4 * soaked); }
  let up = dot(n, P.fillDir); let open = sunlit(vWorld) * 2.0 - 1.0;
  var soft = (P.ambient + P.fillColor * max(0.0, 0.25 + 0.5 * up + 0.3125 * (1.5 * up * up - 0.5))) * mix(0.8, 1.0, open * smoothstep(-0.02, 0.22, dot(n, P.sunDir))) * stood * sky;
  let rise = bent - n; soft *= clamp(1.0 + mix(1.9, 0.3, max(day, smoothstep(0.25, 0.7, dot(P.sunColor, vec3f(0.3, 0.59, 0.11))))) * (dot(rise.xy, P.sunDir.xy) / max(length(P.sunDir.xy), 0.2) + 0.4 * rise.z), 0.5, 1.6);
  soft += P.sunColor * (max(P.sunDir.z, 0.0) * 0.42 * (1.0 - n.z) * (1.0 - smoothstep(-0.05, 0.4, dot(n, P.sunDir))));
  let even = dot(soft, vec3f(0.3, 0.59, 0.11)); soft = mix(soft, even * (vec3f(0.19) + 0.56 * P.fogTint / max(dot(P.fogTint, vec3f(0.3, 0.59, 0.11)), 0.01)), white);
  var shine = clamp(dot(bent, normalize((P.cameraPosition - vWorld) / far + P.sunDir)), 0.0, 1.0); shine *= shine; shine *= shine; shine *= shine; shine *= shine;
  var c = tint * (P.sunColor * clamp(dot(bent, P.sunDir), 0.0, 1.0) * open + soft) + gloss * shine * 0.5 * open * P.sunColor;
  if (soaked > 0.0) { c += wetOf(normalize(bent), (vWorld - P.cameraPosition) / far, (P.ambient + P.fillColor) * sky) * soaked * 0.75; }
  c *= cl * mix(0.87, 1.0, day);
  let clear = select(1.0, clamp((P.fogRange.y - far) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  c *= v.vShade.x * mix(P.fillColor / max(dot(P.fillColor, vec3f(0.3, 0.59, 0.11)), 0.01), vec3f(1.0), 0.35 + 0.65 * v.vShade.x);
  let over = max(c - 0.85, vec3f(0.0)); c = min(c, vec3f(0.85)) + 0.15 * over / (over + 0.15);
  return vec4f(mix(sunnyHaze(vWorld, G.hazeSun), c, clear * (1.0 - mist)) + (fract(sin(dot(v.pos.xy, vec2f(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0, 1.0);
}`
};

// game/sflandsky.js: the sky of a battle over a land map.
const sfSky = simple({
  name: 'sfSky',
  match: m => m.isShaderMaterial && m.name === 'sfSky',
  textures: ['map', 'cover', 'puffs'],
  vertex: () => [
    ['position', 3, 0],
    ['uv', 2, 1]
  ],
  params: [
    ['look', 'v4'],
    ['range', 'v4'],
    ['over', 'v4'],
    ['bright', 'c3'],
    ['dye', 'c3'],
    ['hazeSun', 'c3']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) uv: vec2f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vUv: vec2f, @location(1) vDir: vec3f }
@vertex fn vs(i: VIn) -> VOut { var o: VOut; o.vUv = i.uv; o.vDir = (D.model * vec4f(i.position, 1.0)).xyz - P.cameraPosition; o.pos = glDepth(P.proj * D.modelView * vec4f(i.position, 1.0)); return o; }
fn heaps(q: vec2f, gx: vec2f, gy: vec2f) -> f32 {
  let b = textureSampleGrad(coverT, coverS, q * 0.16 + D.over.xy, gx * 0.16, gy * 0.16);
  let big = clamp((mix(dot(b.rgb, vec3f(0.3, 0.59, 0.11)), b.a, D.range.z) - D.range.x) * D.range.y, 0.0, 1.0);
  return big * 0.5 + textureSampleGrad(puffsT, puffsS, q * 0.21 + D.over.xy * 1.3 + vec2f(0.3, 0.0), gx * 0.21, gy * 0.21).r * 0.5 + D.range.w;
}
fn wisps(q: vec2f, gx: vec2f, gy: vec2f) -> f32 {
  return (textureSampleGrad(puffsT, puffsS, q * 0.7 + D.over.xy * 4.4, gx * 0.7, gy * 0.7).g - 0.5) * 0.24 + (textureSampleGrad(puffsT, puffsS, q.yx * 1.9 + D.over.yx * 11.9, gx.yx * 1.9, gy.yx * 1.9).r - 0.5) * 0.1;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let d = normalize(v.vDir); let z = max(d.z, 0.0);
  let p = d.xy / (z + 0.09); let gx = dpdx(p); let gy = dpdy(p); let mx = dpdx(v.vUv); let my = dpdy(v.vUv);
  let side = clamp(dot(d.xy, P.sunDir.xy) / max(length(d.xy) * length(P.sunDir.xy), 0.0001), 0.0, 1.0);
  var col = P.fogTint + D.hazeSun * side * side * side;
  if (d.z > 0.0) {
  col = textureSampleGrad(mapT, mapS, v.vUv, mx, my).rgb * select(1.0, 0.95, D.look.x < 0.5);
  let toSun = clamp(dot(d, P.sunDir), 0.0, 1.0); let power = D.look.y; let warmth = toSun * toSun * toSun * toSun * toSun;
  let warm = P.sunColor / max(max(P.sunColor.r, max(P.sunColor.g, P.sunColor.b)), 0.01);
  if (D.look.x < 1.5) { col += warm * power * (warmth * 0.1 + pow(toSun, 60.0) * 0.22 + smoothstep(0.99965, 0.99985, toSun) * 1.2); }
  if (D.look.x < 0.5) {
    let h = heaps(p, gx, gy); let s = h + wisps(p, gx, gy); let t = heaps(p + P.sunDir.xy / max(length(P.sunDir.xy), 0.01) * 0.22, gx, gy);
    let thick = smoothstep(0.6, 1.1, s); let lit = clamp(0.85 + (h - t) * 2.2 + (s - h) * 0.8 - thick * 0.5, 0.0, 1.0);
    let cloud = D.bright * mix(vec3f(0.66, 0.7, 0.77), vec3f(1.0), lit) + warm * warmth * 0.14 * (1.0 - thick) * power;
    var made = mix(col, cloud, smoothstep(0.42, 0.86, s) * smoothstep(0.02, 0.36, z) * 0.8);
    if (D.look.w > 0.0) {
      let c = textureSampleGrad(coverT, coverS, vec2f(v.vUv.x * D.look.z + D.over.z, v.vUv.y * D.look.z), mx * D.look.z, my * D.look.z);
      let game = textureSampleGrad(mapT, mapS, v.vUv, mx, my).rgb + c.rgb * c.a * 0.35;
      made = mix(made, game * (1.0 + (s - h) * 0.4 * smoothstep(0.05, 0.4, z)) + warm * pow(toSun, 60.0) * 0.12 * power, D.look.w);
    }
    col = made;
  } else if (D.look.x < 1.5) { let star = textureSampleGrad(coverT, coverS, v.vUv * D.look.z, mx * D.look.z, my * D.look.z); col += star.rgb * star.a * D.look.w * select(1.0, (1.0 - smoothstep(0.08, 0.4, dot(col, vec3f(0.3, 0.59, 0.11)))) * smoothstep(0.04, 0.35, z), D.look.w > 0.5); }
  col *= D.dye;
  let low = select(0.0, D.look.w, D.look.x < 0.5);
  col = mix(col, select(col, 1.0 - 0.2 * exp(4.0 - col * 5.0), col > vec3f(0.8)), 1.0 - low);
  col = mix(col, P.fogTint + D.hazeSun * side * side * side, mix(exp(-max(0.0, z - 0.04) * 6.5) * (1.0 - smoothstep(0.25, 0.5, z)), 1.0 - smoothstep(-0.02, 0.2, z), low));
  }
  col = mix(col, P.deepHaze.rgb, P.deepHaze.a * smoothstep(0.4, 0.8, (P.depths.x - P.cameraPosition.z) * P.depths.y) * (1.0 - smoothstep(0.03, 0.15, d.z)));
  col += (fract(sin(dot(v.pos.xy, vec2f(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  return vec4f(col, 1.0);
}`
});

// game/sflandglow.js: the light in the air about glowing plants, and the mist in the hollows of their land.
const sfHalo = simple({
  name: 'sfHalo',
  match: m => m.isShaderMaterial && m.name === 'sfHalo',
  soft: true,
  vertex: () => [['position', 3, 0]],
  perInstance: [
    ['haloAt', 4, 1],
    ['haloTint', 4, 2]
  ],
  params: [
    ['time', 'f'],
    ['mist', 'f']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) at: vec4f, @location(2) tint: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vP: vec2f, @location(1) vTint: vec4f, @location(2) vView: vec2f, @location(3) vQ: vec2f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let to = P.cameraPosition - i.at.xyz; let far = length(to); let r = i.at.w;
  let side = normalize(vec3f(-to.y, to.x, 0.0001)); let up = mix(normalize(cross(to, side)), vec3f(0.0, 0.0, 1.0), D.mist);
  let clear = select(1.0, clamp((P.fogRange.y - far) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  let show = clear * smoothstep(r * mix(0.5, 0.7, D.mist), r * mix(1.5, 2.4, D.mist), far);
  let p = i.at.xyz + (side * i.position.x + up * i.position.y * mix(1.0, 0.26, D.mist)) * r;
  let mv = P.view * vec4f(p, 1.0);
  o.vP = i.position.xy; o.vTint = vec4f(i.tint.rgb * show, i.tint.a); o.vView = vec2f(-mv.z, r); o.vQ = vec2f(dot(p, side) / 130.0 + D.time * 0.05, p.z / 34.0 + i.tint.a * 40.0);
  o.pos = select(vec4f(2.0, 2.0, 2.0, 1.0), glDepth(P.proj * mv), show > 0.004);
  return o;
}
fn dot4(c: vec2f) -> f32 { var q = fract(vec3f(c.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn rise(p: vec2f) -> f32 { let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f); return mix(mix(dot4(i), dot4(i + vec2f(1.0, 0.0)), u.x), mix(dot4(i + vec2f(0.0, 1.0)), dot4(i + vec2f(1.0, 1.0)), u.x), u.y); }
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let k = max(0.0, 1.0 - dot(v.vP, v.vP)); var a = mix(k * k * k, k * k, D.mist);
  let wisp = 0.6 * rise(v.vQ) + 0.4 * rise(v.vQ * 2.7 + D.time * 0.09); a *= mix(1.0, smoothstep(0.2, 0.8, wisp), D.mist);
  a *= softFade(v.pos, v.vView);
  return vec4f(v.vTint.rgb * a, 1.0);
}`
});

// game/sfherolight.js: the Hero abilities' bands of light, balls of energy, skins of light on a hull, and flat fronts.
const HERO_HASH = `
fn heroHash(p: f32) -> f32 { return fract(sin(p * 12.9898) * 43758.5453); }
fn heroBump(x: f32) -> f32 { return exp(-x * x); }
fn heroMod(p: vec2f, r: vec2f) -> vec2f { return p - r * floor(p / r); }
fn heroHex(p: vec2f) -> vec2f {
  let r = vec2f(1.0, 1.7320508); let h = r * 0.5; let a = heroMod(p, r) - h; let b = heroMod(p - h, r) - h;
  let g = select(b, a, dot(a, a) < dot(b, b)); let q = abs(g); let id = p - g;
  return vec2f(0.5 - max(dot(q, h), q.x), heroHash(floor(id.x * 2.0 + 0.5) * 1.7 + floor(id.y * 2.0 + 0.5) * 9.1));
}`;
const fours = names => names.map((n, i) => [n, 4, i + 1]);
const sfHeroBand = simple({
  name: 'sfHeroBand',
  match: m => m.isShaderMaterial && m.name === 'sfHeroBand',
  textures: ['grain'],
  soft: true,
  vertex: () => [['position', 3, 0]],
  perInstance: fours(['bandA', 'bandB', 'bendA', 'bendB', 'bandTint', 'bandLook']),
  code: () => `${HERO_HASH}
struct VIn { @location(0) position: vec3f, @location(1) A: vec4f, @location(2) B: vec4f, @location(3) TA: vec4f, @location(4) TB: vec4f, @location(5) tint: vec4f, @location(6) look: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vP: vec4f, @location(1) vTint: vec4f, @location(2) vLook: vec2f, @location(3) vView: vec2f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let y = i.position.y;
  let p = (P.view * vec4f(mix(i.A.xyz, i.B.xyz, y), 1.0)).xyz; let w = (P.view * vec4f(mix(i.TA.xyz, i.TB.xyz, y), 0.0)).xyz;
  let far = length(p); let wide = mix(i.A.w, i.B.w, y); let s = max(wide, far * 0.0008);
  var side = cross(w, p / max(far, 1e-3));
  let l = length(side);
  side = select(vec3f(1.0, 0.0, 0.0), side / max(l, 1e-6), l > 1e-4);
  let near = smoothstep(1.5, 9.0, far / (1.0 + wide)) * smoothstep(0.03, 0.2, l);
  o.vP = vec4f(i.position.x, mix(i.TA.w, i.TB.w, y), y, far);
  o.vTint = vec4f(i.tint.rgb, mix(i.tint.a, i.look.x, y) * near * mix(0.35, 1.0, wide / s)); o.vLook = i.look.yz; o.vView = vec2f(-p.z, s);
  o.pos = glDepth(P.proj * vec4f(p + side * i.position.x * s, 1.0));
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let x = v.vP.x; let u = v.vP.y; let t = v.vLook.y; let s = v.vLook.x; let g = max(0.0, 1.0 - x * x); let A = v.vTint.a;
  let slow = select(1.0, 0.12, s > 1.5);
  let n1 = textureSample(grainT, grainS, vec2f(u * 0.09 - t * 1.1 * slow, x * 0.16 + 0.3)); let n2 = textureSample(grainT, grainS, vec2f(u * 0.21 - t * 1.9 * slow, x * 0.27 + 0.71));
  let soft = softFade(v.pos, v.vView);
  let hot = mix(v.vTint.rgb, vec3f(1.0), 0.72); var c = vec3f(0.0); var a = 0.0; var hide = 0.0;
  if (s < 0.5) {
    a = g * g * (0.18 + 0.75 * n1.r + 0.75 * n2.g * n2.g);
    c = (v.vTint.rgb * a + hot * exp(-x * x * 26.0) * g * (0.35 + 0.75 * n1.r)) * A;
  } else if (s < 1.5) {
    c = (hot * exp(-x * x * 90.0) * 1.5 + v.vTint.rgb * exp(-x * x * 9.0) * g * 0.5) * A;
  } else if (s < 2.5) {
    a = g * smoothstep(1.0 - A, 1.75 - A, n1.r * 0.75 + n2.r * 0.45 + g * 0.35) * min(1.0, A * 1.6);
    c = v.vTint.rgb * a * (0.75 + 0.6 * n2.g);
  } else if (s < 3.5) {
    let row = floor((x + 1.0) * 2.5); let run = u * (1.1 + 0.5 * heroHash(row)) - t * (7.0 + 5.0 * heroHash(row + 7.0)); let bit = step(0.52, heroHash(floor(run) + row * 17.0));
    let cell = bit * (1.0 - smoothstep(0.36, 0.5, abs(fract(run) - 0.5))) * (1.0 - smoothstep(0.3, 0.5, abs(fract((x + 1.0) * 2.5) - 0.5)));
    c = (v.vTint.rgb * (cell * g * 1.1 + g * g * 0.22) + hot * cell * g * 0.35) * A;
  } else if (s < 4.5) {
    a = g * smoothstep(0.15, 0.85, n1.r * 0.7 + n2.r * 0.35 + g * 0.45 - (1.0 - A) * 0.55) * min(1.0, A * 1.5);
    c = v.vTint.rgb * (0.55 + 0.7 * n2.r) * a; hide = a * 0.92;
  } else {
    let e = 4.0 * v.vP.z * (1.0 - v.vP.z);
    c = (v.vTint.rgb * g * g + hot * exp(-x * x * 16.0) * g) * e * A;
  }
  return vec4f(c, hide) * soft;
}`
});
const sfHeroBall = simple({
  name: 'sfHeroBall',
  match: m => m.isShaderMaterial && m.name === 'sfHeroBall',
  textures: ['grain'],
  vertex: () => [['position', 3, 0]],
  perInstance: fours(['ballX', 'ballY', 'ballZ', 'ballTint', 'ballLook', 'ballHit']),
  code: () => `${HERO_HASH}
struct VIn { @location(0) position: vec3f, @location(1) X: vec4f, @location(2) Y: vec4f, @location(3) Z: vec4f, @location(4) tint: vec4f, @location(5) look: vec4f, @location(6) hit: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vN: vec3f, @location(1) vP: vec3f, @location(2) vTint: vec4f, @location(3) vLook: vec4f, @location(4) vHit: vec4f, @location(5) vW: vec3f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  var p = i.position; if (i.look.x < 0.5 || (i.look.x > 1.5 && (i.look.x < 2.5 || i.look.x > 3.5))) { p *= 1.0 + 0.055 * sin(p.x * 3.1 + p.z * 2.3 + i.look.y * 1.3) + 0.045 * sin(p.y * 4.3 - p.x * 1.9 - i.look.y * 1.7); }
  let at = vec3f(i.X.w, i.Y.w, i.Z.w) + i.X.xyz * p.x + i.Y.xyz * p.y + i.Z.xyz * p.z;
  o.vP = p; o.vW = P.cameraPosition - at; o.vTint = i.tint; o.vLook = i.look; o.vHit = i.hit;
  o.vN = i.X.xyz * p.x / dot(i.X.xyz, i.X.xyz) + i.Y.xyz * p.y / dot(i.Y.xyz, i.Y.xyz) + i.Z.xyz * p.z / dot(i.Z.xyz, i.Z.xyz);
  o.pos = glDepth(P.proj * P.view * vec4f(at, 1.0));
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let p = normalize(v.vP); let n = normalize(v.vN); let s = dot(n, normalize(v.vW)); let f = 1.0 - abs(s); let m = v.vLook.x; let t = v.vLook.y; let A = v.vTint.a;
  let q = p.yz / (1.0 + abs(p.x)); let slot = floor(t * 17.0);
  let noisy = m > 1.5 && m < 2.5; let bow = m > 4.5 && m < 5.5; let turn = atan2(p.z, abs(p.y));
  let q1 = select(select(q * 0.62 + vec2f(p.x * 0.3 - t * 0.16, t * 0.05), vec2f(p.x * 0.25 + t * 1.7, turn * 0.6), bow), q * 1.1 + heroHash(slot) * 3.0, noisy);
  let q2 = select(select(q * 1.15 + vec2f(p.x * 0.55 + t * 0.11, 0.4 - t * 0.09), vec2f(p.x * 0.5 + t * 2.9, turn * 1.1), bow), q * vec2f(4.0, 13.0) + heroHash(slot + 9.0) * 5.0, noisy);
  let a1 = textureSample(grainT, grainS, q1); let a2 = textureSample(grainT, grainS, q2);
  let hot = mix(v.vTint.rgb, vec3f(1.0), 0.65); var c = vec3f(0.0); var a = 0.0; var hide = 0.0; let rim = f * f * 1.25;
  if (m < 0.5 || m > 5.5 || (m > 3.5 && m < 4.5)) {
    let x = p.x + (a1.r - 0.5) * 0.25; let front = 1.25 - 2.5 * v.vLook.z; let on = smoothstep(front - 0.02, front + 0.06, x); let edge = select(0.0, exp(-abs(x - front) * 11.0), v.vLook.z < 1.0);
    let veins = pow(a1.g, 3.0) * 0.7 + pow(a2.g, 4.0) * 0.6; var lit = 0.0;
    if (m < 0.5) { lit = rim * (0.22 + 1.1 * a1.r * a1.r + 0.45 * a2.r) + veins * (0.08 + 1.1 * f * f) + edge * (0.35 + veins); }
    else if (m > 5.5) {
      var blade = 0.5 + 0.5 * sin(3.0 * atan2(p.z, p.y) + p.x * 4.5 - t * 3.4 + (a1.r - 0.5) * 2.4); blade *= blade; blade *= blade;
      lit = blade * (0.34 + 0.8 * f) * (0.3 + 1.5 * a2.r) * smoothstep(0.2, 0.9, length(p.yz)) + edge * (0.35 + veins);
    } else {
      let h = heroHex(q * 7.0); let line = 1.0 - smoothstep(0.0, 0.07, h.x); let beat = 0.5 + 0.5 * sin(t * 5.0 + h.y * 40.0);
      lit = rim * 0.75 + (line * 0.55 + beat * beat * 0.2) * (0.05 + f * f * 0.7) + edge * (0.35 + line);
    }
    let burn = a1.r * 0.7 + a2.r * 0.3 - v.vLook.w * 1.1;
    a = lit * on * smoothstep(-0.02, 0.12, burn) + select(0.0, 0.7 * exp(-abs(burn) * 22.0) * (0.15 + f), v.vLook.w > 0.0);
    c = mix(v.vTint.rgb, hot, clamp(a * 0.7 + edge * 0.5, 0.0, 1.0)) * a;
  } else if (m < 1.5) {
    let d = distance(p, v.vHit.xyz); let k = v.vHit.w; let e = 1.0 - (1.0 - k) * (1.0 - k); let r = 0.95 * e; let w = 0.05 + 0.1 * e;
    let ring = heroBump((d - r) / w) + 0.55 * heroBump((d - r * 0.55) / w); var web = exp(-d * d * 3.2) * (0.15 + a2.g * a2.g * 1.6);
    let h = heroHex(q * 7.0); if (v.vLook.z > 0.5) { web = exp(-d * d * 3.2) * (1.0 - smoothstep(0.0, 0.09, h.x) + 0.35 * h.y); }
    a = (ring * (0.4 + 0.9 * a1.r) * 0.8 + web * 0.9 + heroBump(d / 0.16) * (1.0 - k) * 1.4) * (1.0 - k) * (1.0 - k);
    c = mix(v.vTint.rgb, hot, clamp(a, 0.0, 1.0)) * a;
  } else if (m < 2.5) {
    let bandAt = floor((p.x * 0.7 + p.z) * 13.0 + heroHash(slot) * 5.0); let torn = step(0.42, heroHash(bandAt + slot * 3.1));
    a = (f * f * 2.0 + 0.05) * smoothstep(0.3, 0.75, a1.r) * (0.35 + 1.1 * smoothstep(0.35, 0.85, a2.b)) * (0.3 + 0.7 * torn);
    c = mix(v.vTint.rgb, hot, 0.25 * a2.b) * a;
  } else if (m < 3.5) {
    if (s < 0.0) { discard; }
    let lit = 0.18 + 0.75 * max(0.0, dot(n, normalize(vec3f(0.4, -0.3, 0.85)))) + 0.5 * rim; let to = dot(p, v.vHit.xyz); let eye = smoothstep(0.92, 0.96, to) * v.vHit.w;
    let plate = 1.0 - v.vHit.w * max(0.65 * exp(-abs(p.z) * 26.0), max(0.65 * exp(-abs(abs(p.x) - 0.5) * 30.0), 0.8 * smoothstep(0.82, 0.86, to)));
    c = v.vTint.rgb * lit * plate * (0.75 + 0.4 * a2.r) + vec3f(1.0, 0.16, 0.08) * eye * 1.4; hide = 1.0;
  } else {
    let x = max(0.0, p.x); a = x * x * (f * f * 0.9 + 0.12) * (0.2 + 1.5 * a1.g * a1.g * a2.r + 0.5 * a2.g * a2.g);
    c = mix(v.vTint.rgb, hot, clamp(a, 0.0, 1.0)) * a;
  }
  let bank = 0.5 + 0.5 * sin(p.x * 2.3 + p.y * 3.1 - t * 0.9) * sin(p.z * 2.9 - p.x * 1.7 + t * 0.7);
  let melt = select(select(smoothstep(0.0, 0.85, abs(s)) * (0.55 + 1.5 * bank * bank), smoothstep(0.0, 0.5, abs(s)), m > 0.5 && m < 1.5), 1.0, m > 2.5 && m < 3.5);
  return vec4f(c * A * melt * select(1.0, 0.45, s < 0.0), hide * A);
}`
});
const sfHeroSkin = simple({
  name: 'sfHeroSkin',
  match: m => m.isShaderMaterial && m.name === 'sfHeroSkin',
  textures: ['grain'],
  vertex: () => [
    ['position', 3, 0],
    ['normal', 3, 1]
  ],
  params: [
    ['frame', 'm4'],
    ['tint', 'c3'],
    ['power', 'f'],
    ['look', 'v4'],
    ['sweep', 'v4'],
    ['lamp', 'v4']
  ],
  code: () => `${HERO_HASH}
struct VIn { @location(0) position: vec3f, @location(1) normal: vec3f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vN: vec3f, @location(1) vC: vec3f, @location(2) vO: vec3f, @location(3) vW: vec3f }
fn turnOf(m: mat4x4f, n: vec3f) -> vec3f { return (m * vec4f(n, 0.0)).xyz; }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let q = i.position + select(vec3f(0.0), i.normal * D.lamp.x / length(D.model[0].xyz), D.look.x > 6.5);
  o.vO = turnOf(D.frame, i.normal); let w = D.model * vec4f(q, 1.0); o.vW = P.cameraPosition - w.xyz; o.vN = turnOf(D.model, i.normal);
  o.vC = (D.frame * vec4f(i.position, 1.0)).xyz;
  let v = P.view * w; o.pos = glDepth(P.proj * vec4f(v.xyz * 0.9985, 1.0));
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let look = D.look; let sweep = D.sweep; let lamp = D.lamp; let tint = D.tint; let power = D.power;
  let m = look.x; let t = look.y; let f = 1.0 - abs(dot(normalize(v.vN), normalize(v.vW))); let rim = pow(clamp(f, 0.0, 1.0), look.w);
  let w = abs(v.vO); let c = v.vC; let sheet = m > 6.5; let p0 = select(select(c.yz, c.xy, w.z > w.x), c.xz, w.y > max(w.x, w.z));
  let p = select(p0, vec2f(c.x, c.y + c.z * 0.5), sheet); let p2 = select(p0, vec2f(c.x + c.y * 0.2, c.z * 1.4 + c.y * 0.35), sheet);
  let slot = floor(t * 19.0); let noisy = m > 3.5 && m < 4.5;
  let a1 = textureSample(grainT, grainS, p * 0.42 * sweep.w + select(vec2f(t * 0.21, t * 0.04), vec2f(heroHash(slot), heroHash(slot + 3.0)), noisy));
  let a2 = textureSample(grainT, grainS, p2 * select(0.83, 2.3, noisy) * sweep.w + select(vec2f(t * 0.37, 0.4 - t * 0.09), vec2f(heroHash(slot + 5.0), heroHash(slot + 7.0)), noisy));
  let d = c.x + (a1.r - 0.5) * 0.3 - sweep.x; let ahead = smoothstep(-0.04, 0.04, d); let on = select(select(1.0, 1.0 - ahead, sweep.z < -0.5), ahead, sweep.z > 0.5); let edge = exp(-abs(d) / max(sweep.y, 0.001));
  var a = 0.0; let hot = mix(tint, vec3f(1.0), 0.6);
  let q0 = P.cameraPosition - v.vW - sweep.xyz; let a3 = textureSample(grainT, grainS, q0.xy * 0.03 + q0.z * 0.02);
  if (m > 6.5) {
    // (a field that lies close round the hull: thin at its outline, so that no line is drawn there, in banks that drift)
    let kind = lamp.y; let s = abs(dot(normalize(v.vN), normalize(v.vW))); let front = 1.25 - 2.5 * lamp.z; let x1 = c.x + (a1.r - 0.5) * 0.3; var lit1 = 0.0; let run = 0.5 + 0.5 * sin(c.x * 9.0 - t * 6.0 + a1.r * 5.0);
    let bank = 0.35 + 1.3 * smoothstep(0.3, 0.75, a1.r * 0.65 + a2.r * 0.35); let seam = select(0.0, exp(-abs(x1 - front) * 12.0), lamp.z < 1.0);
    if (kind < 0.5) { lit1 = (0.16 + 0.5 * f + 0.9 * pow(a2.g, 3.0)) * bank; }
    else if (kind < 1.5) { let h = mix(heroHex(vec2f(c.x, c.z) * 11.0), heroHex(c.xy * vec2f(6.0, 11.0)), smoothstep(0.55, 0.7, w.z / length(w))); lit1 = 0.12 + 0.35 * f + (1.0 - smoothstep(0.0, 0.08, h.x)) * 0.8 * bank + 0.25 * smoothstep(0.7, 1.0, sin(t * 3.0 + h.y * 40.0)); }
    else if (kind < 2.5) { lit1 = (0.1 + 0.4 * f + 1.5 * run * run * run * a2.r) * bank; }
    else if (kind < 3.5) { lit1 = smoothstep(0.36, 0.7, a1.r) * (0.14 + 1.5 * pow(0.5 + 0.5 * sin(a2.r * 24.0 + a1.r * 9.0 + heroHash(slot) * 6.3), 5.0)) * (0.45 + 0.55 * heroHash(slot + 11.0)); }
    else { lit1 = pow(max(0.0, dot(normalize(v.vO), vec3f(1.0, 0.0, 0.0))), 2.0) * (0.3 + 1.4 * a2.r * run); }
    let burn1 = a1.r * 0.7 + a2.r * 0.3 - lamp.w * 1.1; lit1 *= smoothstep(sweep.x, sweep.x + 0.28, c.x);
    a = (lit1 * smoothstep(front - 0.03, front + 0.08, x1) * smoothstep(-0.02, 0.12, burn1) + seam * (0.4 + a2.g)) * smoothstep(0.02, 0.75, s) * power;
    a *= mix(1.0, smoothstep(0.08, 0.62, f), look.z);
    a = 0.62 * (1.0 - exp(-1.2 * a)) * select(1.0, 0.2, dot(v.vN, v.vW) < 0.0);
    return vec4f(mix(tint, hot, clamp(a * 0.5 + seam * 0.4, 0.0, 1.0)) * a, 0.0);
  }
  if (m > 5.5) {
    var n = normalize(v.vN); let r = length(q0); let h = dot(q0, lamp.xyz); let age = t - r / look.z; let thin = max(0.7, length(v.vW) * 0.0011);
    n *= select(1.0, -1.0, dot(n, v.vW) < 0.0);
    let in1 = step(0.0, age) * step(r, look.w); let h1 = h + (a3.r - 0.5) * 2.2; let old = max(age, 0.0);
    let scar = (exp(-abs(h1) / thin) * exp(-old * 1.1) + 0.45 * exp(-abs(h1) / (thin * 5.0)) * exp(-old * 2.2)) * in1 * lamp.w;
    let front = exp(-abs(age) * look.z / (thin * 4.5)) * step(r, look.w + 6.0) * (0.35 + 0.65 * f) * select(1.0, exp(-abs(h) / 7.0), lamp.w > 0.9); let lit = max(0.0, -sign(h) * dot(n, lamp.xyz)) * exp(-abs(h) / 45.0) * exp(-old * 1.9) * in1;
    let warm = mix(vec3f(1.0, 0.42, 0.12), hot, exp(-old * 1.7));
    return vec4f((warm * scar * 2.0 + hot * front * 1.3 + tint * lit * 0.75) * power, 0.0);
  }
  if (m < 0.5) {
    a = (rim * 1.1 + (pow(a1.g, 3.0) + 0.8 * pow(a2.g, 4.0)) * (0.25 + 0.6 * f)) * on * smoothstep(look.z - 0.02, look.z + 0.14, a1.r * 0.7 + a2.r * 0.3 + 0.02) + edge * (0.5 + a2.g);
  } else if (m < 1.5) {
    var q = vec3f(c.x, abs(c.y), abs(c.z)) - lamp.xyz; q.x *= select(1.0, 0.45, q.x < 0.0);
    var h = max(0.0, 1.0 - length(q) / lamp.w); h = h * h * (0.7 + 0.6 * a1.r) * power;
    return vec4f(tint * h * 1.5 + hot * h * h * 1.1 + vec3f(1.0, 0.9, 0.75) * h * h * h * h, 0.0);
  } else if (m < 2.5) {
    let surge = fract(a1.r * 1.7 - t * 0.85); let crawl = exp(-surge * 4.5) + 0.12; let cut = 0.35 + 0.65 * step(0.35, fract(a2.r * 2.3 + heroHash(slot)));
    a = (pow(a1.g, 5.0) * 3.2 + pow(a2.g, 7.0) * 2.6) * crawl * cut + rim * (0.25 + 0.5 * crawl) * cut + edge * (0.3 + a2.g);
  } else if (m < 3.5) {
    a = (rim * (0.25 + 1.5 * a1.r * a2.r) + pow(a2.g, 5.0) * 0.25) * on + edge * (0.35 + 0.9 * a2.g);
  } else if (m < 4.5) {
    a = smoothstep(0.45, 0.8, a1.r) * (step(0.6, a2.b) * (0.25 + 0.9 * f) + a2.g * a2.g * 0.4) + rim * 0.25;
  } else {
    let wave = 0.5 + 0.5 * sin(c.x * 11.0 - t * 17.0 + a1.r * 3.0);
    a = rim * 0.85 + wave * wave * wave * wave * (0.12 + 0.55 * a2.r);
  }
  a *= power;
  return vec4f(mix(tint, hot, clamp(a * 0.6, 0.0, 1.0)) * a, 0.0);
}`
});
const sfHeroFront = simple({
  name: 'sfHeroFront',
  match: m => m.isShaderMaterial && m.name === 'sfHeroFront',
  textures: ['grain'],
  vertex: () => [['position', 3, 0]],
  perInstance: fours(['frontAt', 'frontWay', 'frontTint', 'frontLook']),
  code: () => `${HERO_HASH}
struct VIn { @location(0) position: vec3f, @location(1) at: vec4f, @location(2) way: vec4f, @location(3) tint: vec4f, @location(4) look: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vP: vec2f, @location(1) vTint: vec4f, @location(2) vLook: vec4f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  o.vP = i.position.xy; o.vTint = i.tint; o.vLook = i.look;
  let c = cos(i.way.w); let s = sin(i.way.w); let q = vec2f(i.position.x * c - i.position.y * s, i.position.x * s + i.position.y * c) * i.at.w;
  let n = i.way.xyz; let flat1 = dot(n, n) >= 0.1;
  let e = normalize(select(vec3f(-n.y, n.x, 0.0), vec3f(1.0, 0.0, 0.0), abs(n.z) > 0.98 || !flat1)); let f = cross(n, e);
  let v = select(P.view * vec4f(i.at.xyz, 1.0) + vec4f(q, 0.0, 0.0), P.view * vec4f(i.at.xyz + e * q.x + f * q.y, 1.0), flat1);
  o.pos = glDepth(P.proj * v);
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let r = length(v.vP); let m = v.vLook.x; let t = v.vLook.y; let w = v.vLook.z; let e = v.vP / max(r, 1e-3);
  let sheet = m > 0.5 && m < 1.5;
  let a1 = textureSample(grainT, grainS, select(e * 0.45 + vec2f(v.vLook.w, r * 0.22 - t * 0.35), e * 1.55 + vec2f(v.vLook.w + r * 0.05, t * 0.05), sheet));
  let a2 = textureSample(grainT, grainS, select(e * 1.3 + vec2f(r * 0.1 - t * 0.12, v.vLook.w), e * 3.7 + vec2f(v.vLook.w, r * 0.09 - t * 0.12), sheet));
  let hot = mix(v.vTint.rgb, vec3f(1.0), 0.7); var c = vec3f(0.0); let d = r - 0.86; var a = 0.0;
  if (m < 0.5) {
    a = select(exp(min(d, 0.0) / w), heroBump(d / (0.35 * w)), d > 0.0) * (0.12 + 1.1 * a1.r * a1.r + 0.6 * a2.g * a2.g);
    c = mix(v.vTint.rgb, hot, clamp(a * 0.6, 0.0, 1.0)) * a * step(r, 1.0) * (1.0 - smoothstep(0.93, 1.0, r));
  } else if (m < 1.5) {
    let x = r / 0.86; let off1 = x * (1.0 + 0.016 * (a1.r - 0.5)) - 1.0; let k = clamp(t, 0.0, 1.0); let late = smoothstep(0.8, 1.5, t); let th = atan2(v.vP.y, v.vP.x);
    let arc = 0.5 + 0.22 * sin(th * 3.0 + v.vLook.w * 40.0) + 0.16 * sin(th * 7.0 - v.vLook.w * 23.0) + 0.5 * (a1.r - 0.5); let part = (t - 0.86) * 2.2;
    let rim = select(exp(min(off1, 0.0) / w), heroBump(off1 / (0.4 * w)), off1 > 0.0) * (0.12 + 1.15 * a1.g * a1.r * 2.0) * smoothstep(part - 0.15, part + 0.2, arc) * clamp(1.0 - (t - 1.0) / 0.4, 0.0, 1.0);
    let ray = a1.g * a1.g * 1.1 + a2.b * a2.b * a2.b * 1.3; let gone = (t - 0.62) * 1.2 + 0.35 * late * (0.5 - arc); let heart = exp(-x * x * 7.0) * (1.0 - k) * (1.0 - k);
    let tip = 1.0 + 0.07 * a2.g + late * (0.5 * a2.r + 0.3 * a1.g - 0.42); let soft1 = mix(0.05, 0.34, late);
    let open = smoothstep(gone - 0.4, gone + 0.12, x) * (1.0 - smoothstep(tip - soft1, tip + 0.03, x)) * (1.0 - smoothstep(1.06, 1.16, x));
    a = (0.07 * (1.0 - late) + 0.66 * ray) * (0.07 + 1.05 * select(exp((1.0 - x) * 24.0), exp((x - 1.0) * 5.5), x < 1.0) + 1.7 * heart) * open;
    c = mix(v.vTint.rgb, hot, clamp(0.35 * ray + heart, 0.0, 1.0)) * a + mix(hot, vec3f(1.0), 0.65) * rim * 1.9 + hot * heart * 0.55;
  } else if (m < 2.5) {
    let q = min(abs(v.vP.x), abs(v.vP.y)) / max(r, 1e-3); let arc = smoothstep(0.30, 0.46, q); let at = r - 0.74;
    a = (heroBump(at / 0.022) + 0.28 * exp(-abs(at) * 14.0)) * arc + heroBump((r - 0.52) / 0.02) * 0.35 * step(0.5, fract((atan2(v.vP.y, v.vP.x) / 6.2831853 + t * 0.12) * 24.0)) + w * exp(-r * r * 6.0) * 0.4;
    c = mix(v.vTint.rgb, hot, clamp(a * 0.5 + w * 0.4, 0.0, 1.0)) * a * (1.0 - smoothstep(0.85, 1.0, r));
  } else if (m < 3.5) {
    let out1 = max(0.0, 1.0 - r); let rays = a2.g * a2.g * a2.g * exp(-r * 5.0) * 0.9; let bar = exp(-abs(v.vP.y) * 55.0) * pow(max(0.0, 1.0 - abs(v.vP.x)), 3.0) * w;
    c = hot * (exp(-r * r * 60.0) * 1.3 + bar * 0.5) + v.vTint.rgb * (exp(-r * r * 9.0) * 0.45 + rays + bar * 0.35) * out1 * (0.9 + 0.2 * a1.r);
  } else {
    a = max(0.0, 1.0 - r * r); a = a * a * (0.25 + 0.6 * a1.r) + heroBump((r - 0.6) / 0.16) * 0.35 * a1.r; c = mix(v.vTint.rgb, hot, 0.3) * a;
  }
  return vec4f(c * v.vTint.a, 0.0);
}`
});

const sfHeroRock = simple({
  name: 'sfHeroRock',
  match: m => m.isShaderMaterial && m.name === 'sfHeroRock',
  textures: ['grain', 'stone'],
  vertex: () => [['position', 3, 0]],
  perInstance: fours(['rockX', 'rockY', 'rockZ', 'rockTint', 'rockLook', 'rockLamp']),
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) X: vec4f, @location(2) Y: vec4f, @location(3) Z: vec4f, @location(4) tint: vec4f, @location(5) look: vec4f, @location(6) lamp: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vP: vec3f, @location(1) vX: vec3f, @location(2) vY: vec3f, @location(3) vZ: vec3f, @location(4) vTint: vec4f, @location(5) vLook: vec4f, @location(6) vLamp: vec4f, @location(7) vW: vec3f }
fn face(p: vec3f, seed: f32) -> vec4f {
  var b = vec4f(0.0, 0.0, 1.0, 0.0);
  for (var i = 0; i < 13; i++) {
    let j = f32(i); let z = 0.92 - j * 0.153; let w = sqrt(1.0 - z * z); let q = vec3f(w * cos(j * 2.4), w * sin(j * 2.4), z);
    let k = dot(p, q) / (0.5 + 0.5 * fract(sin(j * 1.7 + seed) * 43.7));
    if (k > b.w) { b = vec4f(q, k); }
  }
  return b;
}
fn lit(x: f32) -> f32 { return max(0.0, 0.25 + 0.5 * x + 0.3125 * (1.5 * x * x - 0.5)); }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let p = i.position / face(normalize(i.position), i.look.x).w; let at = vec3f(i.X.w, i.Y.w, i.Z.w) + i.X.xyz * p.x + i.Y.xyz * p.y + i.Z.xyz * p.z;
  o.vP = p; o.vX = i.X.xyz / dot(i.X.xyz, i.X.xyz); o.vY = i.Y.xyz / dot(i.Y.xyz, i.Y.xyz); o.vZ = i.Z.xyz / dot(i.Z.xyz, i.Z.xyz);
  o.vTint = i.tint; o.vLook = i.look; o.vLamp = i.lamp; o.vW = P.cameraPosition - at;
  o.pos = glDepth(P.proj * P.view * vec4f(at, 1.0));
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let b = face(normalize(v.vP), v.vLook.x); let w = abs(b.xyz);
  let uv = select(select(v.vP.xz, v.vP.yz, w.x > w.y), v.vP.xy, w.z > max(w.x, w.y)) * 0.4 + v.vLook.x * 0.37;
  let g = textureSample(grainT, grainS, uv); let own = textureSample(stoneT, stoneS, uv).rgb; var n = normalize(v.vX * b.x + v.vY * b.y + v.vZ * b.z);
  if (dot(n, v.vW) < 0.0) { discard; }
  n = normalize(n + (g.rgb - 0.5) * 0.45);
  var c = select(v.vTint.rgb * (0.5 + 0.8 * g.r), own, v.vLook.z > 0.5) * (P.ambient + 0.08 + P.sunColor * lit(dot(n, P.sunDir)) + P.fillColor * lit(dot(n, P.fillDir)) + P.fillColor2 * lit(dot(n, P.fillDir2)));
  c += vec3f(0.25, 0.55, 1.0) * max(0.0, dot(n, v.vLamp.xyz)) * v.vLamp.w * (0.4 + 0.6 * g.r);
  c += mix(vec3f(1.0, 0.4, 0.1), vec3f(0.75, 0.9, 1.0), v.vLook.y) * step(0.9, b.z) * v.vLook.y * (0.6 + 0.9 * g.g);
  return vec4f(c * v.vTint.a, v.vTint.a);
}`
});

// game/sfcockpitlook.js: a whole cabin (sfPit), and its panes (sfPitGlass). Their light is a block of its own: `cabin`.
const PIT_ROWS = 20;
function pit(spec) {
  const at = spec.textures.length * 2,
    f = simple({
      ...spec,
      match: m => m.isShaderMaterial && m.name === spec.name,
      vertex: () => [
        ['position', 3, 0],
        ['normal', 3, 1],
        ['uv', 2, 2],
        ['tint', 4, 3],
        ['look', 4, 4],
        ['part', 2, 5]
      ],
      code: () => `
@group(1) @binding(${at}) var<uniform> cabin: array<vec4f, ${PIT_ROWS}>;
struct VIn { @location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f, @location(3) tint: vec4f, @location(4) look: vec4f, @location(5) part: vec2f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vP: vec3f, @location(1) vN: vec3f, @location(2) vUv: vec2f, @location(3) vTint: vec4f, @location(4) vLook: vec4f, @location(5) vPart: vec2f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  o.vP = i.position; o.vN = i.normal; o.vUv = i.uv; o.vTint = i.tint; o.vLook = i.look; o.vPart = i.part;
  o.pos = glDepth(P.proj * D.modelView * vec4f(i.position, 1.0));
  return o;
}
const PI = 3.14159265;
fn round2(d: vec3f) -> vec2f { return vec2f(atan2(d.x, -d.z) / (2.0 * PI) + 0.5, asin(clamp(d.y, -1.0, 1.0)) / PI + 0.5); }
fn outTo(p: vec3f, d: vec3f) -> vec3f { let o = p - vec3f(0.0, cabin[2].w, cabin[3].w); let b = dot(o, d); let r = max(cabin[1].w, length(o) * 1.15); return normalize(o + d * (sqrt(max(b * b - dot(o, o) + r * r, 0.0)) - b)); }
fn openAt(p: vec3f, d: vec3f, lod: f32) -> f32 { return textureSampleLevel(maskT, maskS, round2(outTo(p, d)), lod).r; }
fn skyAt(d: vec3f) -> vec3f { return mix(cabin[3].rgb, cabin[2].rgb, 0.5 + 0.5 * dot(d, cabin[4].xyz)); }
fn held(c: vec3f) -> vec3f { let m = max(c.r, max(c.g, c.b)); let o = max(0.0, m - 0.6); return c * ((m - o + o / (1.0 + 1.1 * o)) / max(m, 0.001)); }
fn pane(c: vec3f) -> vec3f { let m = max(c.r, max(c.g, c.b)); let o = max(0.0, m - 0.08); return c * ((m - o + o / (1.0 + 12.0 * o)) / max(m, 0.001)); }
fn calm(c: vec3f) -> f32 { let m = max(c.r, max(c.g, c.b)); let o = max(0.0, m - 0.5); return (m - o + o / (1.0 + 2.0 * o)) / max(m, 0.001); }
fn seen(c0: vec3f, at: vec2f) -> vec3f { let z = cabin[10].w; let c = 1.0 - exp(-c0 * (1.25 - 0.45 * select(-z, z - 1.0, z > 0.5))); return pow(c, vec3f(1.0 / 2.2)) + (fract(52.9829189 * fract(dot(at, vec2f(0.06711056, 0.00583715)))) - 0.5) / 255.0; }
${spec.fragment}`
    });
  f.layout.push({ binding: at, visibility: 3, buffer: { type: 'uniform' } });
  f.block = {
    size: PIT_ROWS * 16,
    fill(m, f32) {
      m.uniforms.cabin.value.forEach((v, i) => v.toArray(f32, i * 4));
    }
  };
  return f;
}
const sfPit = pit({
  name: 'sfPit',
  textures: ['paint', 'metal', 'soft', 'tread', 'wear', 'sheet', 'relief', 'mask'],
  fragment: `
fn ggx(nh: f32, a: f32) -> f32 { let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let vP = v.vP; var N = normalize(v.vN); let V = normalize(-vP); if (dot(N, V) < 0.0 && v.vPart.x < -0.5) { N = -N; }
  let ux = dpdx(v.vUv); let uy = -dpdy(v.vUv); let px = dpdx(vP); let py = -dpdy(vP);
  let kind = v.vLook.x; var met = v.vLook.y; var rough = v.vLook.z; var edge = v.vLook.w; if (kind < 0.5 && edge >= 1.0) { edge = 1.0 - smoothstep(0.0015, 0.006, (1.0 - abs(edge - 2.0)) * v.vPart.y * select(1.0, 0.4, v.vPart.x < -0.5)); } var emit = 0.0; var base = v.vTint.rgb; var d: vec4f; var glow = vec3f(0.0);
  if (kind < 3.5) {
    if (kind < 0.5) { d = textureSampleGrad(paintT, paintS, v.vUv, ux, uy); } else if (kind < 1.5) { d = textureSampleGrad(metalT, metalS, v.vUv, ux, uy); }
    else if (kind < 2.5) { d = textureSampleGrad(softT, softS, v.vUv * 2.5, ux * 2.5, uy * 2.5); } else { d = textureSampleGrad(treadT, treadS, v.vUv, ux, uy); }
    base *= d.a * d.a * 2.0; rough += (d.b - 0.5) * 0.7;
  } else {
    let c = textureSampleGrad(sheetT, sheetS, v.vUv, ux, uy); d = textureSampleGrad(reliefT, reliefS, v.vUv, ux, uy);
    glow = c.rgb * c.rgb * v.vTint.rgb; base = glow; emit = c.a; rough = d.b; met = d.a;
  }
  let aN = abs(N); var q: vec2f; var qx: vec2f; var qy: vec2f;
  if (aN.y > aN.x && aN.y > aN.z) { q = vP.xz; qx = px.xz; qy = py.xz; } else if (aN.x > aN.z) { q = vP.zy; qx = px.zy; qy = py.zy; } else { q = vP.xy; qx = px.xy; qy = py.xy; }
  var w = textureSampleGrad(wearT, wearS, q * 1.7 + 0.37, qx * 1.7, qy * 1.7); var w2 = textureSampleGrad(wearT, wearS, q * 0.61, qx * 0.61, qy * 0.61);
  let m1 = max(aN.x, max(aN.y, aN.z)); let m2 = max(min(aN.x, aN.y), min(max(aN.x, aN.y), aN.z)); let over = smoothstep(0.72, 1.0, m2 / m1) * 0.5;
  if (over > 0.0) { var o: vec2f; var ox: vec2f; var oy: vec2f;
    if (aN.y == m2) { o = vP.xz; ox = px.xz; oy = py.xz; } else if (aN.x == m2) { o = vP.zy; ox = px.zy; oy = py.zy; } else { o = vP.xy; ox = px.xy; oy = py.xy; }
    w = mix(w, textureSampleGrad(wearT, wearS, o * 1.7 + 0.37, ox * 1.7, oy * 1.7), over); w2 = mix(w2, textureSampleGrad(wearT, wearS, o * 0.61, ox * 0.61, oy * 0.61), over); }
  let ao = v.vTint.a;
  if (kind < 0.5) { var chip = edge * select(0.5, 0.3, v.vPart.x < -0.5) + w.r * 0.62 + w2.g * 0.38 - 0.93 + cabin[11].w - 0.6 * (1.0 - smoothstep(0.35, 0.75, ao)); if (chip > -0.2 && met < 0.5) { let w3 = textureSampleGrad(wearT, wearS, q.yx * 6.7, qx.yx * 6.7, qy.yx * 6.7); chip = smoothstep(0.0, 0.22, chip + (w3.r + w3.g - 1.0) * 0.4); } else { chip = 0.0; } base = mix(base, cabin[11].rgb * (0.38 + 0.34 * w.g), chip); met = mix(met, 0.75, chip); rough = mix(rough, 0.5, chip); }
  else if (kind < 1.5) { base *= 1.0 + edge * 0.5 * smoothstep(0.35, 0.65, w.r); rough -= edge * 0.12; }
  else if (kind < 3.5) { rough -= edge * 0.15; base *= 1.0 + edge * 0.35 * w.r; }
  if (v.vPart.x < -0.5 && kind < 0.5) { let c = q * vec2f(1.15, 0.9); let i = floor(c); let f = c - i; let o = fract(sin(dot(i, vec2f(12.9, 78.2))) * 437.5); let o2 = fract(o * 57.3); let at = 0.25 + 0.5 * o2; let wide = max(length(qx), length(qy));
    let b = (0.5 - abs(f - 0.5)) / vec2f(1.15, 0.9); let cut = select(select(1.0, abs(f.y - at) / 0.9, o < 0.85), abs(f.x - at) / 1.15, o < 0.45); let side = select(select(0.0, step(at, f.y), o < 0.85), step(at, f.x), o < 0.45);
    let gap = min(min(b.x, b.y), cut); let run = select(q.x, q.y, gap == b.x || (gap == cut && o < 0.45)); let seam = (1.0 - smoothstep(0.002, 0.002 + wide * 1.3, gap)) * min(1.0, 0.012 / (wide + 0.004));
    let rivet = (1.0 - smoothstep(0.005, 0.005 + wide, length(vec2f(gap - 0.03, (fract(run * 11.0) - 0.5) / 11.0)))) * (1.0 - smoothstep(0.003, 0.008, wide));
    base *= (0.93 + 0.13 * fract(o * 91.7 + side * 0.41)) * (1.0 - 0.5 * seam) * (1.0 - 0.3 * rivet) * (0.92 + 0.16 * w2.b); }
  if (v.vPart.x > 0.5) { base *= 0.25; }
  let dirt = smoothstep(0.44, 0.78, w2.g * 0.6 + w.g * 0.4 + (1.0 - ao) * 0.22) * (1.0 - emit);
  base *= 1.0 - 0.42 * dirt; rough = clamp(rough + 0.16 * dirt + (w.b - 0.5) * 0.12, 0.09, 1.0);
  var N0 = N; let b = d.xy * 2.0 - 1.0; let p2 = cross(py, N); let p1 = cross(N, px); let T = p2 * ux.x + p1 * uy.x; let B = p2 * ux.y + p1 * uy.y;
  let inv = max(dot(T, T), dot(B, B)); if (inv > 0.0) { N = normalize(N + (T * b.x + B * b.y) / sqrt(inv)); }
  if (kind > 0.5 && kind < 1.5) { N0 = normalize(mix(N0, N, 0.08)); } else { N0 = N; }
  let hull = v.vPart.x < -0.5; let nv = clamp(dot(N, V), 0.02, 1.0); let F0 = mix(vec3f(0.04), base, met); let a = rough * rough;
  let L = cabin[0].xyz; let nl = max(dot(N, L), 0.0); var lit = 1.0; if (!hull && nl > 0.0) { lit = openAt(vP, L, 0.0); } let sun = cabin[1].rgb * (lit * nl * cabin[0].w * mix(0.35, 1.0, ao));
  var open = 1.0; if (!hull) { open = openAt(vP, N0, 5.5); }; var amb = skyAt(N) * (0.12 + 0.88 * open) * ao; if (!hull) { amb += cabin[12].rgb * (0.8 - 0.2 * dot(N, L)) * ao; }
  let R = reflect(-V, N); var env = skyAt(R) * select(openAt(vP, reflect(-V, N0), 2.0 + rough * 6.0 + 1.6 * (1.0 - met)), 1.0, hull) + skyAt(-R) * 0.06;
  for (var i = 0; i < 2; i++) { let g = cabin[5 + i]; var to = g.xyz - vP; let s2 = dot(to, to); to *= inverseSqrt(s2 + 1e-5); let c = cabin[7 + i].rgb / (1.0 + s2 * g.w) * select(1.0, 0.0, hull);
    amb += c * (0.35 + 0.65 * max(dot(N, to), 0.0)) * ao; env += c * 1.6 * pow(max(dot(R, to), 0.0), mix(40.0, 3.0, rough)); }
  if (cabin[10].w > 0.0) { let f = cabin[9].xyz; let hit = select(openAt(vP, f, 2.0), 1.0, hull); amb += cabin[10].rgb * (hit * max(dot(N, f), 0.0) + 0.12 * open) * ao; }
  let H = normalize(L + V); let nh = max(dot(N, H), 0.0); let vh = max(dot(V, H), 0.0); let F = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0);
  let k = a * 0.5; let vis = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
  var Fe = F0 + (max(vec3f(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0);
  Fe *= mix((1.0 - 0.8 * rough) * mix(vec3f(1.0), base / (max(base.r, max(base.g, base.b)) + 0.01), 0.9), vec3f(1.0), met);
  var col = base * (1.0 - met) * (sun + amb) + sun * F * min(ggx(nh, max(a, 0.03)) * vis, 12.0) + env * Fe * mix(0.5, 1.0, ao); if (hull && kind < 3.5) { col *= calm(v.vTint.rgb * (sun + amb)); } else if (v.vPart.x > 0.5) { col = pane(col); } else { col = held(col); }
  var level = cabin[4].w; if (v.vPart.x > 0.5) { let n = i32(v.vPart.x + 0.5) - 1; level = cabin[13 + n / 4][n % 4]; }
  if (kind > 3.5 && edge > 0.0) { level = step(edge, level); }
  if (v.vPart.x > 0.5) { let ink = smoothstep(0.015, 0.05, emit) * (1.0 - smoothstep(0.12, 0.8, emit)); let on = smoothstep(0.16, 0.24, level / clamp(cabin[4].w / 0.55, 0.4, 1.0)); col = col * (1.0 - 0.96 * ink * on) + glow * (0.63 * ink * (1.0 - on) + min(emit, emit * emit * 1.15) * level * v.vPart.y * (1.0 - ink)); }
  else if (emit > 0.02 && emit < 0.12) { col += glow * emit * 7.0; } else { col += glow * emit * level * v.vPart.y; }
  return vec4f(seen(col, v.pos.xy), 1.0);
}`
});
// game/sfcockpitgrown.js: the living ships' cabins (paint, metal, soft and tread are coral, bone, flesh and sinew).
const living = (name, own) => pit({
  name,
  textures: ['paint', 'metal', 'soft', 'tread', 'wear', 'sheet', 'relief', 'mask'],
  fragment: `
fn ggx(nh: f32, a: f32) -> f32 { let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
var<private> W3: vec3f; var<private> PX: vec3f; var<private> PY: vec3f; var<private> AT: vec3f;
fn three(t: texture_2d<f32>, ts: sampler, s: f32, o: vec3f, deep: f32, b: ptr<function, vec3f>) -> vec2f { var r = vec2f(0.0); let p = AT * s + o;
  if (W3.x > 0.02) { let d = textureSampleGrad(t, ts, p.zy, PX.zy * s, PY.zy * s); r += d.ba * W3.x; let e = (d.xy * 2.0 - 1.0) * W3.x * deep; *b += vec3f(0.0, e.y, e.x); }
  if (W3.y > 0.02) { let d = textureSampleGrad(t, ts, p.xz, PX.xz * s, PY.xz * s); r += d.ba * W3.y; let e = (d.xy * 2.0 - 1.0) * W3.y * deep; *b += vec3f(e.x, 0.0, e.y); }
  if (W3.z > 0.02) { let d = textureSampleGrad(t, ts, p.xy, PX.xy * s, PY.xy * s); r += d.ba * W3.z; let e = (d.xy * 2.0 - 1.0) * W3.z * deep; *b += vec3f(e.x, e.y, 0.0); }
  return r; }
fn lean(e: vec2f, N: vec3f, ux: vec2f, uy: vec2f) -> vec3f { let p2 = cross(PY, N); let p1 = cross(N, PX); let T = p2 * ux.x + p1 * uy.x; let B = p2 * ux.y + p1 * uy.y; let inv = max(dot(T, T), dot(B, B)); if (inv > 0.0) { return (T * e.x + B * e.y) / sqrt(inv); } return vec3f(0.0); }
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let vP = v.vP; AT = vP; let vTint = v.vTint; let vLook = v.vLook; let vPart = v.vPart; let vUv = v.vUv;
  var N = normalize(v.vN); let V = normalize(-vP); let hull = vPart.x < -0.5; if (dot(N, V) < 0.0 && hull) { N = -N; }
  PX = dpdx(vP); PY = -dpdy(vP); let ux = dpdx(vUv); let uy = -dpdy(vUv);
  W3 = abs(N); W3 *= W3; W3 *= W3; W3 = max(W3 / (W3.x + W3.y + W3.z) - 0.02, vec3f(0.0)); W3 /= W3.x + W3.y + W3.z;
  let kind = vLook.x; var rough = vLook.z; var met = 0.0; var emit = 0.0; var ao = vTint.a; var win = 1.0; var clear = 0.0; var meat = 0.0; var near = 0.0; var lamp = 0.0; var base = vTint.rgb; var glow = vec3f(0.0); var b = vec3f(0.0);
  let stain = three(wearT, wearS, 0.8, vec3f(0.31), 0.0, &b); b = vec3f(0.0);
  if (kind > 3.5 && kind < 4.5) {
    let c = textureSampleGrad(sheetT, sheetS, vUv, ux, uy); let d = textureSampleGrad(reliefT, reliefS, vUv, ux, uy);
    glow = c.rgb * c.rgb * vTint.rgb; base = glow; emit = c.a; rough = d.b; met = d.a; win = 0.3; lamp = step(rough, 5.0) * step(vLook.z, 0.4);
    b = lean(d.xy * 2.0 - 1.0, N, ux, uy);
    if (lamp > 0.5) { var b2 = vec3f(0.0); let f = three(softT, softS, 11.0, vec3f(0.7), 0.8, &b2); b = b2; let c0 = max(dot(N, V), 0.0); glow *= (0.1 + 1.25 * c0 * c0) * (0.45 + 0.8 * f.y); rough = 0.16; }
  } else if (kind > 5.5) {
    let d = textureSampleGrad(treadT, treadS, vUv, ux, uy); let h = d.a; win = vLook.y; clear = vLook.w; near = vPart.y; meat = 1.0;
    base *= mix(vec3f(0.2, 0.13, 0.12), vec3f(1.25, 1.2, 1.15), h) * (0.7 + 0.6 * stain.y); rough += (d.b - 0.5) * 0.8 + 0.2 * (1.0 - h);
    b = lean((d.xy * 2.0 - 1.0) * 1.2, N, ux, uy);
    ao *= 0.35 + 0.65 * h;
  } else {
${own}  }
  N = normalize(N + b); rough = clamp(rough, 0.14, 1.0); let turned = dot(N, V); let nv = clamp(turned, 0.02, 1.0); let a = rough * rough; let F0 = mix(vec3f(0.04), base, met); let own = vec3f(cabin[7].w, cabin[8].w, cabin[9].w);
  if (hull) { win = 1.0; }
  let L = cabin[0].xyz; let nd = dot(N, L); let nl = max(nd, 0.0); let through = max(clear, meat * 0.12); var lit = 1.0; if (!hull && (nl > 0.0 || through > 0.01)) { lit = openAt(vP, L, select(0.0, 2.4, kind > 4.5)); if (kind > 4.5) { lit *= smoothstep(0.01, 0.13, win); } }
  let sun = cabin[1].rgb * (lit * cabin[0].w); let sunD = sun * (nl * mix(0.3, 1.0, ao) + through * max(0.35 - nd, 0.0) * vec3f(1.0, 0.45, 0.28));
  var amb = skyAt(N) * (0.035 + 1.25 * win) * ao; if (!hull) { amb += cabin[12].rgb * (0.8 - 0.2 * dot(N, L)) * ao; }
  let R = reflect(-V, N); var see = 1.0; if (!hull) { see = openAt(vP, R, max(2.0 + rough * 6.0, 5.6 * meat)); if (kind > 4.5) { see *= smoothstep(0.0, 0.1, win); } } var env = skyAt(R) * see + skyAt(-R) * 0.04;
  for (var i = 0; i < 2; i++) { let g = cabin[5 + i]; var to = g.xyz - vP; let s2 = dot(to, to); to *= inverseSqrt(s2 + 1e-5); let c = cabin[7 + i].rgb / (1.0 + s2 * g.w) * select(1.0, 0.0, hull);
    amb += c * (0.2 + 0.8 * max(dot(N, to), 0.0)) * ao; env += c * 1.6 * pow(max(dot(R, to), 0.0), mix(40.0, 3.0, rough)); }
  amb += own * near * mix(0.4, 1.0, ao);
  if (cabin[10].w > 0.0) { let f = cabin[9].xyz; var hit = 1.0; if (!hull) { hit = openAt(vP, f, 2.0); } amb += cabin[10].rgb * (hit * max(dot(N, f), 0.0) + 0.12 * win) * ao; }
  let H = normalize(L + V); let nh = max(dot(N, H), 0.0); let vh = max(dot(V, H), 0.0); let F = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0);
  let k = a * 0.5; let vis = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k)); var Fe = (F0 + (max(vec3f(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0)) * (1.0 - 0.7 * rough); if (kind > 4.5) { Fe *= smoothstep(-0.3, 0.04, turned); }
  var col = base * (1.0 - met) * (sunD + amb) + sun * nl * F * min(ggx(nh, max(a, 0.03)) * vis, 12.0) * ao + (env + own * near * 0.5) * Fe * ao;
  if (kind > 4.5) { col += (own * cabin[13].x * (0.5 + 0.5 * nv) * select(smoothstep(0.8, 0.99, vUv.y), 0.0, kind > 5.5) + skyAt(-N) * win * 0.16) * clear * clear * (0.25 + 2.2 * base / (max(base.r, max(base.g, base.b)) + 0.02)); }
  let n = i32(vPart.x + 0.5) - 1; var level = cabin[4].w; let edge = vLook.w; let one = kind < 4.5 && vPart.x > 0.5; if (one) { level = cabin[13 + n / 4][n % 4]; }
  if (kind < 4.5 && edge > 0.0) { level = step(edge, level); }
  if (lamp > 0.5) { col = col * 0.3 + glow * (0.035 + min(level * vPart.y, 3.0) * 0.8); }
  else if (one) { let ink = smoothstep(0.015, 0.05, emit) * (1.0 - smoothstep(0.12, 0.8, emit)); let on = smoothstep(0.16, 0.24, level / clamp(cabin[4].w / 0.55, 0.4, 1.0)); col = col * 0.25 * (1.0 - 0.96 * ink * on) + glow * (0.63 * ink * (1.0 - on) + min(emit, emit * emit * 1.15) * level * vPart.y * (1.0 - ink)); }
  else if (emit > 0.02 && emit < 0.12) { col += glow * emit * 7.0; } else if (kind < 4.5) { col += glow * emit * level * vPart.y; }
  return vec4f(seen(col, v.pos.xy), 1.0);
}`
});
const grown = (crust, stem) => `    let bone = vLook.y; let flesh = vLook.w; win = vUv.x; clear = vUv.y; near = vPart.y;
    ${crust}
    var h = clamp(c.y * 0.6 + big * 0.56 - 0.07, 0.0, 1.0);
    let wb = smoothstep(0.3, 0.7, bone + (0.5 - h) * 0.7 * step(0.02, bone)); let wf = smoothstep(0.3, 0.7, flesh + (0.5 - h) * 0.7 * step(0.02, flesh));
    let rub = smoothstep(0.62, 0.95, h + (stain.y - 0.5) * 0.7); let wet = smoothstep(0.52, 0.7, stain.y) * (1.0 - smoothstep(0.45, 0.75, h));
    var col = base * mix(0.12, 1.15, smoothstep(0.12, 0.72, h)) * mix(vec3f(1.1, 0.94, 0.86), vec3f(0.88, 0.96, 1.12), smoothstep(0.4, 0.6, stain.y)) * (0.6 + 0.8 * stain.x); col = mix(col, vec3f(dot(col, vec3f(0.4))) * vec3f(2.1, 1.9, 1.7) + 0.012, rub * 0.55);
    var rg = rough + (c.x - 0.5) * 0.7 - rub * 0.12 - wet * 0.36; var dark = 0.25 + 0.75 * smoothstep(0.05, 0.6, h); b = b1;
    if (wb > 0.004) { var b2 = vec3f(0.0); ${stem}
      col = mix(col, base * mix(vec3f(0.3, 0.2, 0.13), vec3f(1.15), smoothstep(0.1, 0.75, d.y)) * mix(vec3f(0.72, 0.6, 0.48), vec3f(1.05), smoothstep(0.35, 0.65, stain.y)), wb); rg = mix(rg, rough + (d.x - 0.5) * 0.6, wb); dark = mix(dark, 0.45 + 0.55 * d.y, wb); b = mix(b, b2, wb); h = mix(h, d.y, wb); }
    if (wf > 0.004) { var b2 = vec3f(0.0); let d = three(softT, softS, 4.6, vec3f(0.57), 0.8, &b2); let d2 = three(softT, softS, 13.0, vec3f(0.2), 0.35, &b2); let f = d.y * 0.75 + d2.y * 0.25;
      col = mix(col, base * mix(vec3f(0.5, 0.36, 0.36), vec3f(1.15, 1.08, 1.05), smoothstep(0.1, 0.8, f)) * (0.65 + 0.7 * stain.y), wf); rg = mix(rg, rough + (d.x - 0.45) * 0.9, wf); dark = mix(dark, 0.35 + 0.65 * f, wf); b = mix(b, b2, wf); h = mix(h, f, wf); meat = wf; }
    base = col; rough = rg; ao *= dark; clear *= smoothstep(0.05, 0.75, h);
`;
const sfPitGrown = living('sfPitGrown', grown(
  `var b1 = vec3f(0.0); var c = three(paintT, paintS, 3.1, vec3f(0.0), 1.0, &b1); if (hull) { c = mix(c, three(paintT, paintS, 0.5, vec3f(0.2), 1.0, &b1), 0.5); } let big = three(paintT, paintS, 0.83, vec3f(0.4), 1.0, &b1).y;`,
  `let d = three(metalT, metalS, 4.0, vec3f(0.13), 0.9, &b2);`
));
const sfPitSekot = living('sfPitSekot', grown(
  `var b1 = vec3f(0.0); let c = three(paintT, paintS, 3.4, vec3f(0.0), 1.0, &b1) * 0.62 + three(paintT, paintS, 9.7, vec3f(0.27), 0.7, &b1) * 0.38; let big = 0.25 + 0.5 * stain.x;`,
  `let d = three(metalT, metalS, 5.2, vec3f(0.13), 0.9, &b2) * 0.6 + three(metalT, metalS, 14.0, vec3f(0.41), 0.6, &b2) * 0.4;`
));
const sfPitCov = living('sfPitCov', `    let polish = vLook.y; let pad = vLook.w; let chased = vUv.y; win = vUv.x; near = vPart.y; clear = 0.0;
    var b1 = vec3f(0.0); let c = three(paintT, paintS, select(1.7, 0.6, hull), vec3f(0.1), 0.6, &b1); met = 0.74;
    let scuff = smoothstep(0.5, 0.72, stain.y * 0.55 + stain.x * 0.5) * (1.0 - 0.6 * polish); var dark = 1.0;
    var col = base * (0.8 + 0.4 * c.y) * (0.7 + 0.6 * stain.y); col += vec3f(0.03, 0.03, 0.036) * scuff;
    var rg = mix(rough, 0.17, polish) + (c.x - 0.5) * 0.5 * (1.0 - 0.6 * polish) + scuff * 0.16; b = b1 * (1.0 - 0.75 * polish);
    let wc = smoothstep(0.3, 0.7, chased); let wp = smoothstep(0.35, 0.65, pad);
    if (wc > 0.004) { var b2 = vec3f(0.0); let d = three(metalT, metalS, 2.3, vec3f(0.43), 1.1, &b2); col *= mix(1.0, 0.28 + 1.0 * d.y, wc); rg += (d.x - 0.5) * 0.8 * wc; dark = mix(1.0, 0.3 + 0.7 * smoothstep(0.05, 0.45, d.y), wc); b += b2 * wc; }
    if (wp > 0.004) { var b2 = vec3f(0.0); let d = three(softT, softS, 6.5, vec3f(0.0), 0.9, &b2); col = mix(col, vec3f(0.019, 0.0185, 0.022) * (0.35 + 1.1 * d.y) * (0.7 + 0.6 * stain.x), wp); met = mix(met, 0.0, wp); rg = mix(rg, 0.62 + (d.x - 0.5) * 0.5 - 0.14 * scuff, wp); dark = mix(dark, 0.4 + 0.6 * d.y, wp); b = mix(b, b2, wp); }
    let film = c.y * 0.28 + stain.y * 0.45 + 0.9 * max(dot(normalize(N + b), V), 0.0); let oil = 0.5 + 0.5 * cos(6.2832 * (film + vec3f(0.0, 0.36, 0.7)));
    base = col * mix(vec3f(1.0), 0.45 + 1.15 * oil, 0.3 * met); rough = rg; ao *= dark;
`);
const sfPitGlass = pit({
  name: 'sfPitGlass',
  textures: ['wear', 'mask'],
  fragment: `
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let V = normalize(-v.vP); var N = normalize(v.vN); if (dot(N, V) < 0.0) { N = -N; }
  let w = textureSample(wearT, wearS, v.vUv); let w2 = textureSample(wearT, wearS, v.vUv.yx * 0.43 + 0.2);
  var smear = smoothstep(0.34, 1.0, w.a * 0.6 + w2.a * 0.4); let hair = smoothstep(0.64, 0.98, w2.b);
  let into = max(dot(-V, cabin[0].xyz), 0.0); var s = into * into; s *= s; s *= s;
  var near = s * s; near *= near; let dust = smoothstep(0.8, 0.86, textureSample(wearT, wearS, v.vUv * 7.3 + 0.11).r); var fine = 0.0;
  smear *= 0.5 + 0.5 * smoothstep(0.25, 0.75, w2.g);
  if (near > 0.004) { for (var i = 0; i < 2; i++) { let q = round2(-V) * vec2f(2.0 * PI, PI) / (0.021 + 0.016 * f32(i)) + 7.3 * f32(i); let id = floor(q); let f = q - id - 0.5; let h = fract(sin(dot(id, vec2f(12.9, 78.2))) * 437.5); let h2 = fract(h * 57.3); let a = h * PI; let l = vec2f(cos(a), sin(a)); let side = normalize(cross(V, vec3f(0.0, 1.0, 0.01))); let to = cabin[0].xyz - V * dot(cabin[0].xyz, V); let way = normalize(vec2f(-dot(to, side), dot(to, cross(side, V))) + 1e-5);
    fine += smoothstep(0.94, 1.0, 1.0 - abs(dot(way, l))) * (1.0 - smoothstep(0.012, 0.05, abs(f.x * l.y - f.y * l.x + (h2 - 0.5) * 0.4))) * (1.0 - smoothstep(0.2, 0.42, abs(dot(f, l)))) * h2; } }
  var c = cabin[1].rgb * cabin[0].w * (smear * (0.012 + 0.012 * s) + hair * 0.02 * s + fine * 0.5 * near + dust * (0.02 * s + 0.06 * near) + 0.016 * s + 0.06 * near + 0.1 * near * near);
  let fr = 0.03 + 0.5 * pow(1.0 - max(dot(N, V), 0.0), 5.0); let R = reflect(-V, N);
  for (var i = 0; i < 2; i++) { let g = cabin[5 + i]; var to = g.xyz - v.vP; let s2 = dot(to, to); to *= inverseSqrt(s2 + 1e-5); c += cabin[7 + i].rgb * fr * (0.05 + pow(max(dot(R, to), 0.0), 14.0)) / (1.0 + s2 * g.w) * (0.6 + smear); }
  c += skyAt(N) * smear * 0.012 * cabin[12].w + cabin[10].rgb * (smear * 0.03);
  return vec4f(min(c * v.vTint.rgb, vec3f(1.0)), 0.0);
}`
});

// game/sfweatherview.js: the cloud over a ground base in bad weather, in place of the map's sky.
const sfOvercast = simple({
  name: 'sfOvercast',
  match: m => m.isShaderMaterial && m.name === 'sfOvercast',
  vertex: () => [['position', 3, 0]],
  textures: ['noise'],
  params: [
    ['air', 'c3'],
    ['above', 'c3'],
    ['look', 'v4']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vD: vec3f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut; o.vD = i.position;
  let p = P.proj * vec4f((P.view * vec4f(i.position, 0.0)).xyz, 1.0);
  o.pos = vec4f(p.x, -p.y, 0.5 * p.w, p.w);
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let d = normalize(v.vD); let up = max(d.z, 0.0); let q = d.xy / (up + 0.28);
  let go = vec2f(cos(D.look.w), sin(D.look.w)) * D.look.x;
  let a = textureSample(noiseT, noiseS, q * 0.21 - go * 0.0023).r;
  let b = textureSample(noiseT, noiseS, q * 0.57 - go * 0.0041).g;
  let n = (a * 0.65 + b * 0.35 - 0.5) * 2.0;
  let c = D.above * (1.0 + n * D.look.y) + D.above * D.look.z * (0.5 + smoothstep(0.0, 0.7, n) * 2.0);
  return vec4f(mix(D.air, c, smoothstep(0.05, 0.5, up)), 1.0);
}`
});

// game/sfwaterwake.js
const sfWaterWake = simple({
  name: 'sfWaterWake',
  match: m => m.isShaderMaterial && m.name === 'sfWaterWake',
  vertex: () => [['position', 3, 0]],
  perInstance: ['from', 'to', 'fromThrow', 'toThrow', 'look', 'fromTurn', 'toTurn'].map((field, i) => [field, 4, i + 1]),
  params: [
    ['tint', 'c3'],
    ['own', 'v4'],
    ['sun', 'v4']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) start: vec4f, @location(2) end: vec4f, @location(3) startThrow: vec4f, @location(4) endThrow: vec4f, @location(5) look: vec4f, @location(6) startTurn: vec4f, @location(7) endTurn: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vPlace: vec4f, @location(1) vLook: vec4f, @location(2) vFace: vec3f, @location(3) vAway: vec4f }
fn aside(t: f32) -> f32 { return (1.0 - exp(-1.5 * t)) / 1.5; }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let x = i.position.x; let y = i.position.y; let at = mix(i.start, i.end, x); let thrown = mix(i.startThrow, i.endThrow, x);
  let t = at.w; var z = 0.45; let c = y * 2.0 - 1.0; var wet = 1.0; var above = 0.0; var off = thrown.xy * thrown.z * c;
  let turn = mix(i.startTurn, i.endTurn, x); let ahead = turn.xy / max(length(turn.xy), 1e-3); var back = vec2f(0.0);
  above = thrown.z * c;
  if (i.look.z > 1.5) {
    z = thrown.z * y * (0.35 + 0.65 * (1.0 - exp(-1.6 * t)));
    above = z;
    off = thrown.xy * (0.4 + y) * aside(t);
  } else if (i.look.z < 0.5) {
    z = thrown.z * y * t - 31.0 * t * t;
    above = z;
    wet = smoothstep(0.0, 0.3, t);
    z = max(z, 0.2);
    back = -ahead * 34.0 * y * y;
    off = thrown.xy * (pow(y, 1.6) + 0.1) * aside(t) + back * aside(t);
  }
  let p = vec3f(at.xy + off, at.z + z); let away = p - P.cameraPosition; let far = length(away);
  wet *= smoothstep(3.0, 18.0, far);
  let rises = vec3f((thrown.xy * 1.6 * pow(max(y, 0.02), 0.6) + back * 2.0 / max(y, 0.02)) * aside(t), thrown.z * t) + vec3f(0.0, 0.0, 1e-3);
  let along = vec3f(turn.xy + thrown.xy * (pow(y, 1.6) + 0.1) * exp(-1.5 * t) * turn.z, turn.w * y * t + (thrown.z * y - 62.0 * t) * turn.z);
  let face = cross(along, rises);
  o.vFace = face / max(length(face), 1e-6); o.vAway = vec4f(away, above);
  if (D.own.w > 0.0) {
    let line = D.own.xyz - P.cameraPosition; let k = dot(away, line) / max(dot(line, line), 1e-3);
    wet *= 1.0 - 0.88 * smoothstep(0.0, 0.25, k) * (1.0 - smoothstep(0.85, 1.3, k)) * (1.0 - smoothstep(0.0, 9.0, length(away - line * k) - D.own.w * k * 0.5));
  }
  o.vPlace = vec4f(mix(i.look.x, i.look.y, x), y, t, thrown.w * wet);
  o.vLook = vec4f(i.look.z, i.look.w, D.sun.w * pow(max(dot(away / max(far, 1e-3), D.sun.xyz), 0.0), 5.0), 1.0 - smoothstep(120.0, 700.0, far));
  o.pos = glDepth(P.proj * P.view * vec4f(p, 1.0));
  return o;
}
fn hash(p: vec2f) -> f32 { var q = fract(p * vec2f(0.1031, 0.1137)); q += dot(q, q.yx + 33.33); return fract((q.x + q.y) * q.x); }
fn wisp(p: vec2f) -> f32 {
  let i = floor(p); let r = fract(p); let f = r * r * (3.0 - 2.0 * r);
  return mix(mix(hash(i), hash(i + vec2f(1.0, 0.0)), f.x), mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0, 1.0)), f.x), f.y);
}
fn turned(p: vec2f) -> f32 { return wisp(vec2f(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8)); }
fn drop(p: vec2f) -> f32 {
  let i = floor(p); let k = hash(i + vec2f(31.0, 7.0)); let l = hash(i + vec2f(5.0, 53.0)); let size = 0.1 + 0.14 * k;
  return (1.0 - smoothstep(0.0, size, length(p - i - 0.5 - (vec2f(k, l * 1.8 - 0.8) - 0.5) * 0.56))) * smoothstep(0.45, 0.6, l);
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let a = v.vPlace.x; let y = v.vPlace.y; let t = v.vPlace.z; let seed = v.vLook.y; var thick = 0.0; var light = 1.0;
  if (v.vLook.x > 1.5) {
    let old = t / 2.8; let soft = turned(vec2f(a * 0.05 + seed, y * 1.3 - t * 0.15)) * 0.6 + turned(vec2f(a * 0.13 + t * 0.2, y * 2.6 + seed)) * 0.4;
    thick = smoothstep(0.22, 0.75, soft) * smoothstep(0.0, 0.25, y) * (1.0 - y) * (1.0 - y * y) * 1.6 * smoothstep(0.1, 0.7, t) * (1.0 - old) * smoothstep(10.0, 50.0, length(v.vAway.xyz));
    thick *= (1.0 - 0.94 * smoothstep(0.06, 0.34, -v.vAway.z / max(length(v.vAway.xyz), 1e-3))) * smoothstep(0.3, 0.62, turned(vec2f(a * 0.035 - seed, y * 0.7 + seed * 1.3)));
    thick *= smoothstep(0.03, 0.3, abs(dot(v.vFace, v.vAway.xyz)) / max(length(v.vFace) * length(v.vAway.xyz), 1e-4));
    light = 0.96 + v.vLook.z;
  } else if (v.vLook.x < 0.5) {
    let old = t / 1.8; let s = a + (turned(vec2f(a * 0.09, y * 2.0 + seed)) - 0.5) * 12.0 * y; let high = y * 26.0;
    let top = wisp(vec2f(s * 0.13, seed + 7.0)) * 0.42 + 0.56; let h = y / top;
    let torn = turned(vec2f(s * 0.16 + seed, high * 0.15)) * 0.5 + turned(vec2f(s * 0.41, high * 0.36 + seed)) * 0.3 + turned(vec2f(s * 1.05 + seed, high * 0.8)) * 0.2;
    let need = 0.16 + 0.3 * h + 0.34 * old;
    let sheet = smoothstep(need, need + 0.34, torn) * (1.0 - 0.4 * h) * (0.32 + 0.68 * smoothstep(0.32, 0.74, turned(vec2f(s * 0.62 + torn * 5.0, high * 0.17 - seed)) * 0.55 + turned(vec2f(s * 1.7 - seed, high * 0.5 + torn * 4.0)) * 0.45));
    let drops = (drop(vec2f(s * 0.95 + seed, high * 0.8)) + 0.7 * drop(vec2f(s * 1.9, high * 1.55 + seed))) * smoothstep(need - 0.26, need + 0.06, torn) * v.vLook.w * (0.3 + 0.7 * smoothstep(12.0, 60.0, length(v.vAway.xyz)));
    let mist = (0.16 + 0.2 * turned(vec2f(s * 0.12, h * 1.4 + t))) * (1.0 - h) * (1.0 - 0.5 * old);
    thick = (0.72 * sheet + 0.75 * drops + max(mist, 0.0)) * (1.0 - smoothstep(0.8, 1.0, h)) * (1.0 - old * old * old) * smoothstep(0.0, 0.16, y);
    thick *= smoothstep(0.06, 0.5, abs(dot(v.vFace, v.vAway.xyz)) / max(length(v.vFace) * length(v.vAway.xyz), 1e-4));
    thick *= smoothstep(0.0, 2.5, v.vAway.w) * smoothstep(4.0, 22.0, length(v.vAway.xyz));
    light = 0.92 + 0.12 * torn + 0.1 * drops + v.vLook.z * (1.0 - 0.6 * sheet);
  } else {
    let drawn = select(1.0, 0.3, v.vLook.x > 1.1);
    let old = t / 3.4; let over = v.vAway.w; let c = min(1.0, abs(y * 2.0 - 1.0) * (0.6 + 1.1 * turned(vec2f(a * 0.08 - seed, y * 1.5 + seed))));
    let torn = turned(vec2f(a * 0.11 * drawn + seed, over * 0.13)) * 0.45 + turned(vec2f(a * 0.29 * drawn, over * 0.33 - seed)) * 0.33 + turned(vec2f(a * 0.7 + seed, over * 0.95)) * 0.22;
    let broken = smoothstep(0.36, 0.7, turned(vec2f(a * 0.05 * drawn + seed, seed * 1.7 + over * 0.05)));
    let need = 0.12 + 0.4 * old + 0.5 * c + 0.4 * broken + 0.2 * (1.0 - drawn);
    // (open like lace, or a patch would be one smooth white shape)
    let lace = 1.0 - abs(2.0 * turned(vec2f(a * 0.8 * drawn + seed + torn * 3.0, over * 1.0)) - 1.0) * 0.6 - abs(2.0 * turned(vec2f(a * 2.3 * drawn, over * 2.6 + seed + torn * 4.0)) - 1.0) * 0.4;
    thick = smoothstep(need, need + 0.36, torn) * (1.0 - c * c) * (1.0 - old) * smoothstep(0.0, 0.1, t) * (1.0 - 0.45 * broken) * (1.0 + 0.9 * exp(-2.2 * t)) * (0.42 + 0.58 * smoothstep(0.36, 0.86, lace)) * (0.55 + 0.45 * drawn);
  }
  return vec4f(D.tint * light, clamp(thick * v.vPlace.w, 0.0, 0.78));
}`
});

// game/sfweatherview.js: the rain, snow, sand or ash that comes past the view.
const sfFall = simple({
  name: 'sfFall',
  match: m => m.isShaderMaterial && m.name === 'sfFall',
  vertex: () => [['position', 3, 0]],
  perInstance: [['seed', 4, 1]],
  params: [
    ['fall', 'v4'],
    ['way', 'v4'],
    ['size', 'v4'],
    ['look', 'v4'],
    ['tint', 'c3'],
    ['haze', 'c3']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) seed: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vP: vec3f, @location(1) vA: f32, @location(2) vK: vec2f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let veil = step(1.0, i.seed.w); let k = fract(i.seed.w); let box = D.fall.w * mix(select(1.0, 2.0, k > 0.5), 4.0, veil);
  var at = (fract(i.seed.xyz + D.fall.xyz / box) - 0.5) * box;
  let t = D.look.x;
  at += D.look.y * vec3f(sin(t * 1.7 + k * 90.0), sin(t * 1.3 + k * 170.0), 0.6 * sin(t * 2.1 + k * 240.0)) * (1.0 - veil);
  let far = length(at); let wide = mix(min(D.size.x * (0.6 + 0.8 * fract(k * 37.0)), far * (0.002 + 0.0105 * D.look.y * D.look.y)), D.size.y, veil);
  let show = mix(D.look.z, D.look.w, veil) * (1.0 - smoothstep(0.36, 0.5, far / box)) * smoothstep(mix(4.0, D.size.y * 1.5, veil), mix(13.0, D.size.y * 3.6, veil), far);
  let A = (P.view * vec4f(at, 0.0)).xyz; let w = (P.view * vec4f(D.way.xyz, 0.0)).xyz * (1.0 + veil); let B = A + w;
  let eye = normalize(mix(A, B, 0.5)); var side = cross(w, eye); let sl = length(side);
  side = select(vec3f(1.0, 0.0, 0.0), side / max(sl, 1e-6), sl > 1e-4);
  var up = cross(eye, side); if (dot(up, w) < 0.0) { up = -up; }
  let s = max(wide, -A.z * D.size.z);
  o.vP = vec3f(i.position.x, i.position.y, abs(dot(w, up)) / s); o.vK = vec2f(veil, k);
  o.vA = show * min(1.0, wide / s) * select(0.0, 1.0, A.z < -1.6 && B.z < -1.6);
  let p = mix(A - up * s, B + up * s, i.position.y) + side * i.position.x * s;
  o.pos = select(vec4f(2.0, 2.0, 2.0, 1.0), glDepth(P.proj * vec4f(p, 1.0)), o.vA > 0.002);
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  if (v.vK.x > 0.5) {
    let x = v.vP.x; let u = v.vP.y * 2.0 - 1.0; let h = v.vK.y * 60.0;
    let m = 0.24 * sin(5.0 * x + h + 2.1 * sin(3.1 * u + h * 1.7)) + 0.2 * sin(7.3 * u + h * 2.3 + 1.7 * sin(4.7 * x + h * 0.6));
    let f = clamp(1.0 - 1.5 * (x * x + u * u) + m, 0.0, 1.0); let b = v.vA * f * f * (3.0 - 2.0 * f);
    return vec4f(D.haze * (1.0 - 0.3 * D.way.w * fract(v.vK.y * 53.0)) * b, b);
  }
  let R = D.way.w; let h = v.vK.y * 70.0;
  let n = v.vP.z + 2.0; let y = v.vP.y * n; let soft = max(1.0, n * mix(0.3, 0.45, R));
  let ends = clamp(y / soft, 0.0, 1.0) * clamp((n - y) / soft, 0.0, 1.0); let x = (v.vP.x - 0.45 * R * sin(v.vP.y * 4.5 + h)) / (1.0 - 0.5 * R); let q = max(0.0, 1.0 - x * x);
  let broken = 1.0 - 0.85 * R * smoothstep(-0.3, 0.6, sin(v.vP.y * (5.0 + 7.0 * fract(v.vK.y * 11.0)) + h * 1.9)) * min(1.0, n * 0.08);
  let a = v.vA * q * q * ends * (2.0 - ends) * broken;
  return vec4f(D.tint * (1.0 - 0.6 * R * fract(v.vK.y * 53.0)) * a, a * D.size.w);
}`
});

// game/sfweatherview.js: what the weather leaves on a cockpit's glass.
const sfGlass = simple({
  name: 'sfGlass',
  match: m => m.isShaderMaterial && m.name === 'sfGlass',
  vertex: () => [['position', 3, 0]],
  textures: ['noise', 'rim'],
  params: [
    ['look', 'v4'],
    ['run', 'v4'],
    ['flow', 'v4'],
    ['up', 'v4'],
    ['above', 'c3'],
    ['below', 'c3']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vD: vec3f }
@vertex fn vs(i: VIn) -> VOut { var o: VOut; o.vD = i.position; o.pos = glDepth(P.proj * vec4f((D.modelView * vec4f(i.position, 1.0)).xyz * 1.3, 1.0)); return o; }
fn hash(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn noiseAt(p: vec2f) -> vec4f { return textureSampleLevel(noiseT, noiseS, p, 0.0); }
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let d = normalize(v.vD); let O = D.flow.xyz; let above = D.above; let below = D.below;
  let time = D.look.x; let kind = D.look.y; let much = D.look.z; let fast = clamp(D.look.w, 0.0, 1.0); let aim = smoothstep(0.9, 0.985, -d.z);
  let e1 = normalize(cross(vec3f(0.0, 1.0, 0.0), O)); let e2 = cross(O, e1);
  let q = vec2f(dot(d, e1), dot(d, e2));
  let l = max(length(q), 1e-4); let c = dot(d, O); let out1 = log(l / (1.0 + c + 1e-3)) * 0.1591549;
  let at = vec2f(atan2(q.y, q.x) * 0.1591549 + 0.5, out1); let p = d.xy / (1.0 - min(d.z, 0.9)) / D.run.w;
  if (D.flow.w > 0.5) {
    let line = floor(p.y * 260.0); let g = hash(floor(p * 300.0) + floor(time * 24.0) * 3.7); let band = step(0.93, hash(vec2f(floor(p.y * 22.0 + time * 3.0), floor(time * 9.0))));
    let bad = smoothstep(0.45, 0.8, noiseAt(p * 0.5 + vec2f(time * 0.13, time * 0.31)).r + 0.12 * sin(time * 1.7));
    var a = much * (0.65 + 0.7 * fast) * (0.06 + 0.2 * bad + 0.2 * band) * (1.0 - 0.6 * aim) * (0.4 + 0.6 * step(0.5, fract(line * 0.5)));
    a *= 0.35 + g;
    return vec4f(mix(below, above, g) * 1.25 * a, a);
  }
  let cloud = noiseAt(p * 1.4);
  let bend = step(1.5, kind) * (noiseAt(p * 0.7).g - 0.5) * 0.7;
  let blown = noiseAt(vec2f(at.x * 9.0 + bend * 0.5, at.y * 1.1 - D.run.z * 0.05)).b; let fine = noiseAt(vec2f(at.x * 26.0 + bend, at.y * 3.0 - D.run.z * 0.16)).r; let moving = smoothstep(0.15, 0.7, fast);
  let rim = 1.0 - smoothstep(0.5, 0.95, -d.z);
  var col = above; var a = 0.0;
  if (kind < 0.5) {
    a = much * mix(0.10 * (0.45 + cloud.g), 0.05 + 0.13 * smoothstep(0.5, 0.85, fine), moving) * (1.0 - 0.75 * aim);
    col = mix(above, below, 0.35);
    let way = vec2f(atan2(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0)));
    let e = textureSampleLevel(rimT, rimS, way / 2.6179939 + 0.5, 0.0);
    let to = mix(-D.up.xyz, normalize(d * c - O), smoothstep(0.1, 0.55, fast));
    let h = max(length(d.xz), 0.2); let into = dot(vec2f((to.z * d.x - to.x * d.z) / h, to.y * h - d.y * dot(to.xz, d.xz) / h), e.yz * 2.0 - 1.0);
    let bank = smoothstep(0.42, 0.95, e.x + 0.3 * (cloud.r - 0.5)) * clamp(into * 1.4, 0.0, 1.0) * much * (0.65 + 0.5 * fine);
    col = mix(col, mix(below, above, 0.25 + 0.7 * smoothstep(0.55, 0.8, e.x)), bank); a = mix(a, 0.42, bank);
  } else if (kind < 1.5) {
    let way = vec2f(atan2(d.x, -d.z), asin(clamp(d.y, -1.0, 1.0))); let w = p + 0.05 * (noiseAt(p * 2.3).rg - 0.5);
    let vein = 1.0 - abs(2.0 * noiseAt(w * 13.0).r - 1.0); let needle = 1.0 - abs(2.0 * noiseAt(w * 34.0).g - 1.0); let grain = noiseAt(p * 47.0 + 0.3).b;
    let cover = textureSampleLevel(rimT, rimS, way / 2.6179939 + 0.5, 0.0).x + 0.2 * (1.0 - smoothstep(0.42, 0.88, -d.z)) + 0.55 * (noiseAt(p * 3.1).g - 0.5) + 0.3 * (needle - 0.6) + 0.2 * (vein - 0.6) - 0.5 - 0.3 * moving;
    let thick = smoothstep(0.05, 0.75, cover); let ice = min(1.0, 0.35 * pow(max(vein, 0.0), 6.0) + 0.55 * pow(max(needle, 0.0), 4.0) * (0.4 + 0.9 * grain));
    a = min(0.93, smoothstep(0.0, 0.06, cover) * (0.16 + 0.62 * thick * (0.7 + 0.5 * grain) + 0.42 * ice));
    a = max(a, 0.3 * smoothstep(0.58, 0.85, fine) * moving * much) * (1.0 - 0.8 * aim);
    col = mix(mix(above, below, 0.25), mix(above, vec3f(1.0), 0.6), min(1.0, 1.2 * ice + thick * (0.35 + 0.6 * grain)));
  } else {
    a = min(0.72, (0.07 + 0.95 * rim) * (0.15 + 1.5 * cloud.g)) * (1.0 - 0.65 * moving) + (0.3 * smoothstep(0.5, 0.8, blown) + 0.6 * smoothstep(0.55, 0.78, fine) * smoothstep(0.35, 0.65, noiseAt(p * 2.3 + D.run.z * 0.01).g)) * moving * much;
    let rush = smoothstep(0.28, 0.46, fast); let sheet = noiseAt(vec2f(at.x * 9.0 + bend * 0.5, at.y * 6.0 - D.run.z * 0.3)).g * 0.6 + noiseAt(vec2f(at.x * 17.0 + bend, at.y * 11.0 - D.run.z * 0.62)).b * 0.4;
    a = mix(a, (0.1 * rim + 0.2 * smoothstep(0.42, 0.72, sheet) * (0.45 + 0.55 * rim)) * much, rush);
    a *= 1.0 - (0.7 + 0.2 * moving) * aim;
    col = mix(below * (0.8 + 0.3 * (fine - 0.5) * moving), mix(above, below, 0.6), rush);
  }
  col += D.up.w * 0.3;
  return vec4f(col * a, a);
}`
});

// game/sfweatherview.js: one drop, flake or grain on that glass.
const sfDrop = simple({
  name: 'sfDrop',
  match: m => m.isShaderMaterial && m.name === 'sfDrop',
  vertex: () => [['position', 3, 0]],
  perInstance: [
    ['place', 4, 1],
    ['trail', 4, 2],
    ['lie', 4, 3]
  ],
  textures: ['world'],
  params: [
    ['look', 'v4'],
    ['up', 'v4'],
    ['ahead', 'v4'],
    ['sun', 'v4'],
    ['shot', 'v4'],
    ['above', 'c3'],
    ['below', 'c3'],
    ['shine', 'c3']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) place: vec4f, @location(2) trail: vec4f, @location(3) lie: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vQ: vec3f, @location(1) vS: vec3f, @location(2) vT: vec3f, @location(3) vO: vec4f, @location(4) vP: vec3f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let N = i.lie.xyz; var at = i.place.xyz; let down = -(D.up.xyz - N * dot(D.up.xyz, N));
  let r = max(i.place.w, 1e-6); var n = length(i.trail.xyz) / r; var dry = i.lie.w - 2.0; let x = i.position.x * 1.25; var y = 0.0;
  var ax = -i.trail.xyz / r + select(vec3f(0.0), down * 0.4 + vec3f(0.0, -0.001, 0.0), dry < 0.0); ax = normalize(ax - N * dot(ax, N) + vec3f(0.0, 1e-6, 0.0));
  let s = cross(N, ax);
  if (dry < 0.0) { let e = 1.0 + min(2.4, n * 0.13); y = mix(-1.25 * e - n, 1.25 * e, i.position.y); }
  else {
    let bead = smoothstep(0.25, 0.8, dry + 0.3 * (i.trail.w - 0.5)); at += i.trail.xyz * (0.5 + 0.8 * bead * (i.trail.w - 0.5));
    n = max(0.5 * n * (1.0 - bead), 0.001); y = (i.position.y * 2.0 - 1.0) * (n + 1.25 * bead); dry += 2.0;
  }
  var lift = vec3f(0.0);
  if (dry < 0.0 && D.look.x < 1.5) {
    let V = normalize(at); let c = dot(N, V); let sl = sqrt(max(1.0 - c * c, 1e-4)); let g = (V - N * c) / sl;
    lift = -N * sign(c) * clamp(dot(s * x + ax * y, g), -1.4, 1.4) * (sqrt(c * c + 0.25 * sl * sl) - abs(c)) / sl;
  }
  o.vQ = vec3f(x, y, n); o.vS = s; o.vT = ax; o.vP = at; o.vO = vec4f(i.trail.w, smoothstep(0.9, 0.985, -normalize(at).z), dry, 0.0);
  o.pos = select(vec4f(2.0, 2.0, 2.0, 1.0), glDepth(P.proj * vec4f((D.modelView * vec4f(at + (s * x + ax * y + lift) * r, 1.0)).xyz * 1.3, 1.0)), i.place.w > 0.0);
  return o;
}
fn through(v: VOut, lean: vec3f, glint: f32) -> vec3f {
  var N = cross(v.vS, v.vT); N *= sign(dot(N, v.vP)); let U = D.up.xyz - N * dot(D.up.xyz, N); let lu = length(U);
  let e = normalize(normalize(v.vP) * 0.7 + N * 0.5 - lean * 1.15 - D.up.xyz * (1.3 * (1.0 - lu) * dot(lean, U) / max(lu, 0.15)));
  let rise = clamp(dot(e, D.up.xyz), -1.0, 1.0);
  let uv = vec2f(atan2(dot(e, cross(D.up.xyz, D.ahead.xyz)), dot(e, D.ahead.xyz)) * 0.1591549 + 0.5, asin(rise) * 0.3183099 + 0.5);
  let s = max(dot(e, D.sun.xyz), 0.0); let b = max(dot(e, D.shot.xyz), 0.0); var q = s * s; q *= q; q *= q;
  let c = textureSampleLevel(worldT, worldS, uv, 0.0).rgb * (1.0 + 0.28 * smoothstep(-0.05, 0.3, rise));
  let g = lean - 0.62 * (D.sun.xyz - N * dot(D.sun.xyz, N)); let wink = 0.5 + 0.5 * sin(dot(v.vP, D.sun.xyz + D.ahead.xyz) * 70.0 + v.vO.x * 40.0); let spot = max(1.0 - 22.0 * dot(g, g), 0.0);
  return c + glint * (vec3f(D.sun.w) * (1.5 * spot * wink * wink + 0.25 * q * q + pow(s, 90.0)) + D.shine * (0.3 * pow(b, 6.0) + pow(b, 40.0))) + D.up.w * (0.25 + 0.5 * smoothstep(0.0, 0.5, rise));
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let n = v.vQ.z; var a = 0.0; var col = vec3f(0.0);
  if (v.vO.z > 1.5) {
    let dry = v.vO.z - 2.0; let bead = smoothstep(0.25, 0.8, dry + 0.3 * (v.vO.x - 0.5)); let y = max(abs(v.vQ.y) - n, 0.0) * sign(v.vQ.y);
    let q = vec2f(v.vQ.x * (1.0 + 0.25 * sin(v.vQ.y * 1.1 + v.vO.x * 40.0) * bead), y);
    let size = mix(1.0, 0.35 + 0.65 * fract(v.vO.x * 13.7), bead); let d = length(q) / size;
    a = (1.0 - smoothstep(mix(0.2, 0.6, bead), 1.0, d)) * (1.0 - smoothstep(0.6, 1.0, dry)) * mix(mix(0.3, 0.5, D.look.z) * (1.0 - 0.6 * dry), 0.7 * step(fract(v.vO.x * 5.3), 0.45), bead) * (1.0 - min(1.0, bead * 5.0) * (1.0 - bead) * smoothstep(-1.4, 0.5, abs(v.vQ.y) - n));
    col = through(v, (v.vS * q.x + v.vT * q.y) * mix(0.6, 1.0 / size, bead), bead) * (1.0 - 0.18 * min(1.0, d * d));
  } else {
    let e = 1.0 + min(2.4, n * 0.13); let th = atan2(v.vQ.y, v.vQ.x);
    let run = select(1.0, 1.0 + 1.2 * step(0.68, fract(v.vO.x * 7.3)), D.look.x < 0.5);
    let bent = max(0.0, 0.17 * run - 0.2) + run * (0.1 * sin(2.0 * th + v.vO.x * 6.3) + 0.07 * sin(3.0 * th + v.vO.x * 17.0)) / e;
    let q = vec2f(v.vQ.x, v.vQ.y / e) * (1.0 + bent);
    let d = length(q); let head = 1.0 - smoothstep(0.76, 1.0, d);
    let t = clamp(-v.vQ.y / (n + 0.001), 0.0, 1.0); let w = 0.78 * (1.0 - t) * (0.94 + 0.06 * sin(v.vQ.y * 2.2 + v.vO.x * 30.0)) + 0.02;
    let tail = (1.0 - smoothstep(0.5, 1.0, abs(v.vQ.x) / w)) * step(v.vQ.y, 0.0) * (1.0 - t) * smoothstep(0.4, 1.6, n);
    if (D.look.x < 0.5) {
      let lean = select(v.vS * (v.vQ.x / w), v.vS * q.x + v.vT * q.y, head > 0.01);
      var edge = min(1.0, dot(lean, lean)); edge *= edge;
      a = max(head * (0.72 + 0.16 * edge), tail * mix(0.42, 0.8, D.look.z));
      col = through(v, lean, head) * (1.0 - 0.3 * edge);
    } else if (D.look.x < 1.5) {
      a = max((1.0 - smoothstep(0.6, 1.0, d)) * 0.8, tail * 0.5);
      col = mix(mix(D.above, vec3f(1.0), 0.45), mix(D.above, D.below, 0.26), smoothstep(0.35, 0.95, max(d, 1.0 - head))) + D.up.w * 0.5;
    } else {
      a = max(head * 0.85, tail * 0.7);
      col = mix(D.above, D.below, 0.85) * (0.62 + 0.4 * v.vO.x) + D.up.w * 0.5;
    }
  }
  a *= D.look.y * (1.0 - 0.72 * v.vO.y);
  if (a < 0.004) { discard; }
  return vec4f(col * a, a);
}`
});

// game/sflandshadow.js: the dark on the ground under a thing, which fades into the haze as the ground does.
const sfShade = simple({
  name: 'sfShade',
  match: m => m.isShaderMaterial && m.name === 'sfShade',
  variant: m => (m.vertexColors ? 'C' : ''),
  vertex: m => [['position', 3, 0], ['uv', 2, 1], ...(m.vertexColors ? [['color', 3, 2]] : [])],
  textures: ['map'],
  code: m => `
struct VIn { @location(0) position: vec3f, @location(1) uv: vec2f${m.vertexColors ? ', @location(2) color: vec3f' : ''} }
struct VOut { @builtin(position) pos: vec4f, @location(0) vUv: vec2f, @location(1) vCol: vec3f, @location(2) vAt: vec3f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut; o.vUv = i.uv; o.vCol = ${m.vertexColors ? 'i.color' : 'vec3f(1.0)'}; o.vAt = (D.model * vec4f(i.position, 1.0)).xyz;
  o.pos = glDepth(P.proj * (D.modelView * vec4f(i.position, 1.0)));
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let h = select(1.0, clamp((P.fogRange.y - distance(P.cameraPosition, v.vAt)) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  return vec4f(textureSample(mapT, mapS, v.vUv).rgb * v.vCol * h * h, 1.0);
}`
});

// game/sflandshadow.js: the shadow map of what stands still, laid into the one of this frame. (It is the pass's own shadow
// map while that is drawn.)
const sfShadeCopy = simple({
  name: 'sfShadeCopy',
  depthFragment: () => true,
  match: m => m.isShaderMaterial && m.name === 'sfShadeCopy',
  vertex: () => [['position', 3, 0]],
  code: () => `
struct FOut { @builtin(frag_depth) depth: f32, @location(0) color: vec4f }
@vertex fn vs(@location(0) position: vec3f) -> @builtin(position) vec4f { return vec4f(position.xy, 0.5, 1.0); }
@fragment fn fs(@builtin(position) at: vec4f) -> FOut { return FOut(textureLoad(shadowMap, vec2i(at.xy), 0), vec4f(1.0)); }`
});

// game/sflanddress.js: the land game's marks on the ground, which there have no haze: ours go with the air before them.
for (const name of ['decals', 'coloredDecals']) {
  const f = families.find(f => f.name === name);
  families.unshift({
    ...f,
    name: name + 'Hazed',
    match: m => !!m.userData?.hazed && f.match(m),
    key: (m, instanced) => f.key(m, instanced) + '|hazed',
    code: (m, instanced) =>
      f.code(m, instanced).replace('throughCloud(place.xyz)', 'throughHaze(place.xyz)')
        .replace('@vertex fn vs', `fn throughHaze(at: vec3f) -> f32 {
  let hz = select(1.0, clamp((P.fogRange.y - distance(P.cameraPosition, at)) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  return hz * hz * throughCloud(at);
}
@vertex fn vs`)
  });
}
// game/sfsystems.js laySoot: the soot round a Deep Strike target's lost engines.
const sfSoot = simple({
  name: 'sfSoot',
  match: m => m.isShaderMaterial && m.name === 'sfSoot',
  vertex: () => [
    ['position', 3, 0],
    ['soot', 1, 1]
  ],
  params: [
    ['black', 'c3'],
    ['risen', 'f']
  ],
  code: () => `
struct VOut { @builtin(position) pos: vec4f, @location(0) vSoot: f32 }
@vertex fn vs(@location(0) position: vec3f, @location(1) soot: f32) -> VOut {
  var o: VOut;
  let p = D.modelView * vec4f(position, 1.0);
  o.pos = glDepth(P.proj * vec4f(p.xyz * 0.9992, 1.0)); o.vSoot = soot;
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f { return vec4f(D.black, v.vSoot * D.risen); }`
});

// game/sfenginelight.js EngineLight: the disc, halo and flame of every engine nozzle.
const sfEngine = simple({
  name: 'sfEngine',
  match: m => m.isShaderMaterial && m.name === 'sfEngine',
  vertex: () => [['position', 3, 0]],
  perInstance: fours(['engAt', 'engBack', 'engSide', 'engTint', 'engLook']),
  params: [
    ['time', 'f'],
    ['pix', 'f']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) at: vec4f, @location(2) back: vec4f, @location(3) side: vec4f, @location(4) tint: vec4f, @location(5) look: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vP: vec4f, @location(1) vTint: vec4f, @location(2) vLook: vec4f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let A = (P.view * vec4f(i.at.xyz, 1.0)).xyz; let B = (P.view * vec4f(i.back.xyz, 0.0)).xyz; let S = (P.view * vec4f(i.side.xyz, 0.0)).xyz; let U = cross(S, B);
  let far = max(length(A), 1e-3); let w = i.at.w; let h = i.side.w; let m = min(w, h); let L = i.back.w; let part = i.position.z;
  let E = -A / far; let q = i.position.xy; let face = dot(E, B); let own = step(0.5, i.look.w) * step(i.look.w, 1.5); let slot = step(1.8, max(w / h, h / w)); var broad = 0.0;
  var p: vec3f; var a: f32;
  if (part < 0.5) {
    p = A + S * q.x * w + U * q.y * h + B * m * 0.08;
    a = smoothstep(0.02, 0.3, face) * step(0.0, i.look.y);
  } else if (part < 1.5) {
    var X = S - E * dot(S, E); let l = length(X);
    if (l > 0.05) { X = X / l; } else { X = normalize(U - E * dot(U, E)); }
    let Y = cross(E, X);
    let ex = max(m, max(abs(dot(S, X)) * w, abs(dot(U, X)) * h)); let ey = max(m, max(abs(dot(S, Y)) * w, abs(dot(U, Y)) * h)); let k = max(0.3, 1.0 - m * 1.2 / far);
    p = (A + B * m * 0.5 + (X * q.x * ex + Y * q.y * ey) * i.look.z) * k;
    a = smoothstep(-0.35, 0.7, face);
  } else {
    var side = cross(B, E); let l = length(side); let y = q.y * 0.5 + 0.5;
    side = side / max(l, 1e-4);
    let half = length(vec2f(dot(S, side) * w, dot(U, side) * h));
    p = A + B * (y * (L + 0.3 * m) - 0.3 * m) + side * q.x * half;
    a = smoothstep(mix(0.04, 0.05, own), mix(0.32, 0.24, own), l) * smoothstep(0.05, 0.6, L / m);
    let across = abs(dot(S, side)); let up = abs(dot(U, side));
    broad = slot * select(step(across, up), step(up, across), w > h);
    a = a * mix(1.0, smoothstep(0.35, 0.7, l) * smoothstep(0.8, 0.96, max(across, up)), slot);
  }
  let shake = select(0.08, 0.0, i.look.w > 1.5);
  a = a * (1.0 + shake * (0.6 * sin(D.time * 47.0 + i.look.y) + 0.4 * sin(D.time * 69.0 + i.look.y * 2.3)));
  o.vP = vec4f(q, part, select(2.0 * m / (far * D.pix), broad, part > 1.5));
  o.vTint = vec4f(i.tint.rgb, i.tint.a * a); o.vLook = vec4f(i.look.x, w / h, i.look.z, i.look.y);
  o.pos = glDepth(P.proj * vec4f(p, 1.0));
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let t = v.vTint.rgb; var c: vec3f; let x = v.vP.x; let y = v.vP.y; let r = v.vLook.y;
  let bar = step(1.8, max(r, 1.0 / r));
  let hot = mix(t, vec3f(1.0), mix(0.25 + 0.7 * v.vLook.x, 0.1 + 0.4 * v.vLook.x, bar));
  if (v.vP.z < 0.5) {
    let d = mix(length(v.vP.xy), pow(x * x * x * x + y * y * y * y, 0.25), bar);
    let across = select(d, select(x, y, r > 1.0), bar > 0.5); let core = exp(-across * across * mix(9.0, 3.4, v.vLook.x));
    let big = smoothstep(36.0, 130.0, v.vP.w);
    let rings = 0.5 + 0.5 * cos(d * 21.0 - D.time * 0.7 + v.vLook.w); let petals = 0.5 + 0.5 * cos(atan2(y, x) * 12.0 + v.vLook.w); let ribs = 0.5 + 0.5 * cos(select(y / r, x * r, r > 1.0) * 7.0);
    let made = mix(mix(0.55 + 0.45 * rings, 1.0, 0.45 * petals), 0.72 + 0.28 * ribs, bar);
    c = (t * mix(0.5 + 0.35 * core, 0.45, bar) + hot * core * mix(0.95, 0.5, bar)) * (1.0 - smoothstep(0.8, 1.0, d)) * mix(1.0, made, big * (1.0 - 0.75 * core));
  } else if (v.vP.z < 1.5) {
    let d = length(v.vP.xy); let g = min(max(0.0, 1.0 - d), mix(0.3, 1.0, step(0.0, v.vLook.w)));
    c = (t * g * g * 0.62 + hot * exp(-d * d * 16.0) * 0.3 * step(0.0, v.vLook.w)) * mix(1.0, 0.5, bar);
  } else {
    let k = clamp(y * 0.5 + 0.5, 0.0, 1.0); let n = x / mix(1.0, 0.28, pow(k, 0.8)); let edge = 1.0 - smoothstep(0.64, 1.0, x * x); let g = mix(exp(-n * n * 4.0), 0.7, v.vP.w) * edge;
    let s = 1.0 - k;
    c = (t * g * 0.8 + hot * mix(exp(-n * n * 15.0), 0.3 * edge, v.vP.w) * s * s * 0.85) * pow(s, 1.35) * smoothstep(0.0, 0.1, k);
  }
  c *= v.vTint.a;
  let m = min(1.0, max(c.r, max(c.g, c.b)));
  return vec4f(c, 0.65 * m * m);
}`
});

// game/sfclouds.js: the clouds over a land map, worked out in a picture smaller than the screen (march), and laid over it.
// (its tile: TILE there)
const CLOUD_TILE = 21000,
  CLOUD_FREE = 2000,
  CLOUD_MEAN = '0.494';
const sfCloudMarch = simple({
  name: 'sfCloudMarch',
  match: m => m.isShaderMaterial && m.name === 'sfCloudMarch',
  vertex: () => [['position', 3, 0]],
  textures: ['solid', 'cover'],
  params: ['eye', 'right', 'up', 'ahead', 'layer', 'drift', 'sun', 'own'].map(k => [k, 'v4']),
  code: () => `
struct VIn { @location(0) position: vec3f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vAt: vec2f }
@vertex fn vs(i: VIn) -> VOut { var o: VOut; o.vAt = i.position.xy; o.pos = glScreen(vec4f(i.position.xy, 0.0, 1.0)); return o; }
fn block(q: vec3f) -> vec2f {
  let p = fract(q); let z = p.z * 64.0; let k = floor(z); let f = z - k;
  let at = (vec2f(glMod(k, 8.0), floor(k / 8.0)) * 66.0 + 1.0 + p.xy * 64.0) / 528.0;
  let t = textureSampleLevel(solidT, solidS, at, 0.0); return mix(t.rg, t.ba, f);
}
var<private> high: f32; var<private> free: f32; var<private> broad: f32; var<private> bit: f32;
fn cloud(p: vec3f, fine: f32) -> f32 {
  let q = p + D.drift.xyz; let at = q.xy + 22.0 * sin(p.z / vec2f(150.0, 190.0) + q.yx / vec2f(390.0, 430.0)); var n = vec2f(-1.0); var torn = vec2f(-1.0); let m = textureSampleLevel(coverT, coverS, at / ${CLOUD_TILE}.0, 0.0); var d: f32; var rough = 1.0; high = (p.z - D.layer.x) / (D.layer.y - D.layer.x); free = 0.0; broad = 0.5; bit = ${CLOUD_MEAN};
  var c = clamp((m.r - 0.03) * 1.12, 0.0, 1.0); var foot = p.z - D.own.x - m.g * D.own.y - 45.0 * sin(q.x / 170.0 + 1.3 * sin(q.y / 230.0)); var tall = D.own.z + m.b * D.own.w;
  if (D.right.w < 0.5) {
    let most = clamp(tall * 0.65 - 60.0, 0.0, 540.0); let push = most * (0.6 + 0.4 * smoothstep(0.0, 0.45, foot / tall)); let out1 = m.a * ${CLOUD_FREE}.0;
    if (c <= 0.0 && out1 > 0.7 * push) { free = max(out1 - 0.7 * most - 110.0, 0.0); return -1.0; }
    if (foot < -60.0 - 0.08 * D.own.y || foot > 1.7 * tall + 0.08 * D.own.y) { return -1.0; } rough = clamp(720.0 / tall, 0.4, 1.3);
    if (push > 40.0) {
      n = block(q / D.eye.w); let far = vec2f(n.x - 0.6, mix((n.x - 0.6) * cos(p.z / 260.0), n.y - 0.6, 0.4));
      if (c <= 0.0 && m.a * ${(CLOUD_FREE * 0.92).toFixed(1)} > (length(far) + 0.14) * push) { return -1.0; }
      if (fine > 0.0) { torn = block(q.yzx / (D.eye.w * 0.236)); } let o = textureSampleLevel(coverT, coverS, (at + (far + 0.2 * min(fine, 1.0) * (torn - 0.5)) * push) / ${CLOUD_TILE}.0, 0.0);
      c = clamp((o.r - 0.03) * 1.12, 0.0, 1.0); foot += (m.g - o.g) * D.own.y; tall = D.own.z + o.b * D.own.w;
    }
    foot -= 0.28 * min(tall, 900.0) * (1.0 - smoothstep(0.1, 0.9, c)); high = foot / tall; if (c <= 0.0 || foot < -60.0 || high > 1.7) { return -1.0; }
    d = 1.25 * pow(c, 0.65) - high - 0.1 - 0.3 * (1.0 - smoothstep(0.0, 0.25, c)) - 0.16 * (1.0 - smoothstep(0.0, 0.3, high)); if (d < -0.45) { return d; } d = min(d, foot / 85.0);
  } else if (D.right.w < 1.5) {
    let wide = textureSampleLevel(coverT, coverS, (p.yx + D.drift.yx) / ${CLOUD_TILE * 2.7} + 0.31, 0.0).a; let k = clamp((m.a - D.layer.z) * D.layer.w, 0.0, 1.0); let h = (p.z - D.layer.x - D.drift.w * wide) / (D.layer.y - D.layer.x - D.drift.w);
    high = h; d = min((h - 0.55 * (1.0 - k)) * 2.2 - 0.1, (wide + 0.25 * (m.a - 0.5) - 0.37) * 5.0); broad = 0.6 * wide + 0.4 * m.a;
    if (c > 0.0) { let e = min(1.25 * pow(c, 0.65) - foot / tall - 0.35, foot / 60.0); if (e > d) { d = e; high = 0.35; } }
    if (d < -0.6) { return d; }
  } else {
    let k = clamp((m.a - D.layer.z) * D.layer.w, 0.0, 1.0); let out1 = max(abs(p.x) / D.own.x, abs(p.y) / D.own.y); let wall = smoothstep(0.8, 1.12, out1);
    d = k * 0.17 + wall * (0.5 + 0.45 * k) - high - 0.03; if (d < -0.45) { return d; }
  }
  if (n.x < 0.0) { n = block(q / D.eye.w); } d += (n.x - 0.62) * 0.62 * rough;
  if (d > -0.2) { var one: f32 = ${CLOUD_MEAN}; if (fine > 0.0) { if (torn.x < 0.0) { torn = block(q.yzx / (D.eye.w * 0.236)); } one = mix(one, torn.y, min(fine, 1.0)); } d += (one - 0.6) * 0.26 * rough; }
  if (d > -0.1 && D.right.w < 0.5) { if (fine > 1.0) { bit = mix(bit, block(q.zxy / (D.eye.w * 0.087)).y, fine - 1.0); } d += (bit - 0.6) * 0.2 * max(rough, 0.7); }
  return d;
}
fn odd(a: vec2f) -> f32 { return fract(a.x * 0.5 + a.y * a.y * 0.75); }
fn next(t: f32, wide: f32, begin: f32) -> f32 { return (floor((t + D.up.w) / wide - begin + 0.002) + 1.0 + begin) * wide - D.up.w; }
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let ray = D.ahead.xyz + D.right.xyz * v.vAt.x + D.up.xyz * v.vAt.y; let len = length(ray); let eye = D.eye.xyz;
  let rz = select(ray.z, 1e-5, abs(ray.z) < 1e-5); let a = (D.layer.x - eye.z) / rz; let b = (D.layer.y - eye.z) / rz;
  let t0 = max(min(a, b), 8.0); let t1 = min(max(a, b), D.sun.w / len);
  if (t1 <= t0) { return vec4f(0.5, 0.0, 1.0, 1.0); }
  let n = 1.0 + 2.0 * fract(D.right.w); let begin = odd(floor(v.pos.xy * 0.5)) * 0.25 + odd(floor(v.pos.xy)) + 0.03;
  var last = 0.0; var until = -1.0; var dark = 0.0; var left = 1.0; var light = 0.0; var all = 0.0; var first = 0.0; var second = 0.0;
  var t = next(t0, n * select(select(40.0, 20.0, t0 < 400.0 * n), 10.0, t0 < 130.0 * n), begin);
  let flat1 = max(length(ray.xy), 0.05);
  for (var i = 0; i < 400; i++) {
    if (left < 0.05 || t > t1) { break; }
    let p = eye + ray * t; let d = cloud(p, 2.0 - smoothstep(4000.0, 9000.0, t) - smoothstep(1000.0, 3000.0, t)); let vast = broad; let small = bit; let h = clamp(high, 0.0, 1.0);
    let off = t / (n * (0.8 + 0.4 * begin)); var short1 = 40.0; if (off < 130.0) { short1 = 10.0; } else if (off < 400.0) { short1 = 20.0; } else if (off > 4500.0 || left < 0.25) { short1 = 80.0; } else if (off < 2600.0 && left > 0.6) { short1 = 20.0; }
    short1 *= n; var long1 = 80.0 * n; if (off < 400.0) { long1 = 2.0 * short1; } else if (off > 4500.0) { long1 = 160.0 * n; }
    if (d > 0.0 && last > short1 * 1.6) { until = t; t = next(t - min(last, long1), short1, begin); last = 0.0; continue; }
    var dt = next(max(t, t + free * 0.9 / flat1 - long1), long1, begin) - t; if (d > -0.12 || t < until) { dt = next(t, short1, begin) - t; } last = dt;
    if (d > 0.0) {
      let wisp = select(0.0, 1.0 - smoothstep(200.0, 600.0, t), D.right.w < 0.5);
      let thick = smoothstep(0.0, select(0.35, 0.24, D.right.w < 0.5), d) * D.ahead.w * mix(1.0, 2.2 * smoothstep(0.3, 0.75, small), wisp); let take = 1.0 - exp(-thick * dt * len); let w = left * take;
      if ((w > 0.07 || all == 0.0) && (D.right.w < 0.5 || D.right.w > 1.5)) { dark = max(cloud(p + D.sun.xyz * 55.0, 0.0), 0.0) * 55.0 + max(cloud(p + D.sun.xyz * 160.0, 0.0), 0.0) * 130.0; }
      var l = clamp(0.6 * exp(-dark * D.ahead.w * 0.9) + 0.55 * smoothstep(0.0, 0.6, h) - 0.2 * smoothstep(0.1, 0.6, d) + 0.6 * (1.0 - smoothstep(0.03, 0.24 + 0.22 * smoothstep(3500.0, 8000.0, t), h)) * smoothstep(1500.0, 4500.0, t), 0.0, 1.0);
      if (D.right.w < 0.5) { l = 0.72 * mix(exp(-1.6 * (d + 0.9 * wisp * (small - ${CLOUD_MEAN}))), exp(-dark * D.ahead.w * 1.5), smoothstep(80.0, 500.0, t)) + 0.28 * smoothstep(-0.1, 0.8, h); }
      else if (D.right.w < 1.5) { l = clamp(0.12 + 1.05 * h + 0.4 * (0.3 - d) + 2.0 * (0.52 - vast), 0.0, 1.0); }
      light += w * l; all += w; first += w * t; second += w * t * t; left -= w;
    }
    t += dt;
  }
  if (all < 0.002) { return vec4f(0.5, 0.0, log2(max(t0, 16.0) / 16.0) / 10.5, log2(max(t0 + 200.0, 16.0) / 16.0) / 10.5); }
  let mid = first / all; let wide = sqrt(max(second / all - mid * mid, 0.0));
  return vec4f(light / all, min(1.0, all * 1.0527), log2(max(mid - 1.6 * wide, 16.0) / 16.0) / 10.5, log2(max(mid + 1.6 * wide, 17.0) / 16.0) / 10.5);
}`
});
const sfCloudEven = simple({
  name: 'sfCloudEven',
  match: m => m.isShaderMaterial && m.name === 'sfCloudEven',
  vertex: () => [['position', 3, 0]],
  textures: ['low'],
  params: [],
  code: () => `
@vertex fn vs(@location(0) position: vec3f) -> @builtin(position) vec4f { return glScreen(vec4f(position.xy, 0.0, 1.0)); }
@fragment fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let at = vec2i(pos.xy); let end = vec2i(textureDimensions(lowT)) - 1; var s = vec4f(0.0);
  for (var i = 0; i < 16; i++) { let q = textureLoad(lowT, clamp(at + vec2i(i % 4, i / 4) - 1, vec2i(0), end), 0); s += vec4f(q.r, 1.0, q.b, q.a) * (q.g + 1e-5); }
  return vec4f(s.r / s.g, s.g / 16.0, s.b / s.g, s.a / s.g);
}`
});
const sfCloudLay = simple({
  name: 'sfCloudLay',
  match: m => m.isShaderMaterial && m.name === 'sfCloudLay',
  vertex: () => [['position', 3, 0]],
  textures: ['low'],
  soft: true,
  params: [
    ...['right', 'up', 'ahead', 'mode', 'flash'].map(k => [k, 'v4']),
    ['bright', 'c3'],
    ['dim', 'c3'],
    ['glare', 'c3']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @builtin(instance_index) ii: u32 }
struct VOut { @builtin(position) pos: vec4f, @location(0) vAt: vec2f, @location(1) vLayer: f32 }
struct FOut { @location(0) color: vec4f, @builtin(frag_depth) depth: f32 }
@vertex fn vs(i: VIn) -> VOut { var o: VOut; o.vAt = i.position.xy; o.vLayer = (f32(i.ii) + 0.5) * D.mode.y; o.pos = glScreen(vec4f(i.position.xy, 0.0, 1.0)); return o; }
@fragment fn fs(v: VOut) -> FOut {
  let s = textureSampleLevel(lowT, lowS, v.vAt * 0.5 + 0.5 - 0.5 / vec2f(textureDimensions(lowT)), 0.0); if (s.g < 0.006) { discard; }
  let ray = D.ahead.xyz + D.right.xyz * v.vAt.x + D.up.xyz * v.vAt.y; let len = length(ray);
  let a = exp2(s.b * 10.5) * 16.0; let b = max(exp2(s.a * 10.5) * 16.0, a + 60.0); let mid = 0.5 * (a + b); let at = mix(a, b, v.vLayer);
  var show = 1.0 - pow(1.0 - min(s.g, 0.995), D.mode.y);
  // (how far off what is behind it is)
  if (D.mode.z > 0.5 && P.soft > 0.5) {
    let d = textureLoad(sceneD, min(vec2i(v.pos.xy), vec2i(textureDimensions(sceneD)) - 1), 0).r;
    if (d > 0.0 && d < 1.0) {
      let n = d * 2.0 - 1.0; let solid = select(P.proj[3][2] / (n + P.proj[2][2]), P.revNear / d, P.revNear > 0.0);
      show *= smoothstep(a, b, solid);
    }
  }
  let to = clamp(dot(ray / len, P.sunDir), 0.0, 1.0); let clear = select(1.0, clamp((P.fogRange.y - mid * len * D.mode.w) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  var c = mix(D.dim, D.bright, s.r) + D.glare * pow(max(to, 1e-4), 10.0) * (1.0 - 0.75 * s.g) * s.r;
  let away = (P.cameraPosition + ray * mid).xy - D.flash.xy; c += D.flash.w * exp(-dot(away, away) / (D.flash.z * D.flash.z)) * (0.4 + 0.6 * (1.0 - s.r));
  show *= smoothstep(0.0, 0.25, clear);
  var o: FOut; o.color = vec4f(mix(P.fogTint, c, clear) * show, show);
  o.depth = clamp(select((P.proj[3][2] / at - P.proj[2][2]) * 0.5 + 0.5, P.revNear / at, P.revNear > 0.0), 0.0, 1.0);
  return o;
}`
});
// (the thin ones far above: one flat sheet, where there is sky)
const sfCloudHigh = simple({
  name: 'sfCloudHigh',
  match: m => m.isShaderMaterial && m.name === 'sfCloudHigh',
  vertex: () => [['position', 3, 0]],
  textures: ['high'],
  params: [
    ...['right', 'up', 'ahead', 'kinds', 'place'].map(k => [k, 'v4']),
    ['bright', 'c3'],
    ['dim', 'c3'],
    ['glare', 'c3'],
    ['deck', 'f']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vAt: vec2f }
@vertex fn vs(i: VIn) -> VOut { var o: VOut; o.vAt = i.position.xy; o.pos = glScreen(vec4f(i.position.xy, 0.0, 1.0)); o.pos.z = clamp(select((P.proj[3][2] / 60000.0 - P.proj[2][2]) * 0.5 + 0.5, P.revNear / 60000.0, P.revNear > 0.0), 0.0, 1.0); return o; }
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let ray = D.ahead.xyz + D.right.xyz * v.vAt.x + D.up.xyz * v.vAt.y; let len = length(ray); let el = ray.z / len;
  let q = (P.cameraPosition.xy + ray.xy * ((D.place.x - P.cameraPosition.z) / max(ray.z, 0.0001)) + D.place.zw) / D.place.y;
  let a = textureSample(highT, highS, q); let b = textureSample(highT, highS, q.yx * 2.7 + 0.37);
  if (el < 0.015) { discard; }
  let some = smoothstep(1.0 - D.kinds.w, 1.45 - D.kinds.w, a.a); let torn = smoothstep(0.35, 0.95, a.b * 0.75 + b.b * 0.35);
  let s = a.r * D.kinds.x * (0.6 + 0.6 * b.b) + a.g * D.kinds.y * smoothstep(0.35, 0.75, b.a) * (0.35 + 0.65 * torn) + torn * D.kinds.z;
  var show = clamp(s, 0.0, 1.0) * some; show = max(show, D.deck * (0.72 + 0.28 * smoothstep(0.2, 0.7, a.b)));
  let to = clamp(dot(ray / len, P.sunDir), 0.0, 1.0); let l = mix(1.0 - 0.25 * show, 1.0 - smoothstep(0.3, 0.7, a.a * 0.55 + a.b * 0.35 + b.b * 0.1), D.deck);
  let c = mix(D.dim, D.bright, l) + D.glare * pow(max(to, 1e-4), 8.0) * (1.0 - 0.6 * show);
  let near = smoothstep(0.03, 0.3, el); show *= smoothstep(0.015, 0.14, el);
  return vec4f(mix(P.fogTint, c, near) * show, show);
}`
});

// game/sflandworn.js: the buildings and guns of a raid's base, worn and with the map's ground on them: the land game's own way to
// draw a model, with this between its picture and its light. (the ground's colour and height go in numbers of the draw block
// that such a model has no use for)
const land = families.find(f => f.name === 'model');
const WORN = colorize => `
var<private> wornShine: f32;
fn dHash(p0: vec3f) -> f32 { var p = fract(fma(p0, vec3f(0.3183099), vec3f(0.1))); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
fn worn(base: vec4f, v: VOut, front: bool) -> vec3f {
  let soil = vec3f(D.shininess, D.glow, D.time); let foot3 = vec3f(D.uvScrollRate, D.alphaRef);
  let q = v.vObjPos * D.detailScale; let N = normalize(v.vNormal) * select(-1.0, 1.0, front);
  let tall = floor(foot3.z); let wet = fract(foot3.z) * 2.0; let high = select(v.vWorldPos.z - foot3.x, q.z, foot3.x < -1e5); let share = high / tall;
  let kind = floor(D.colorization.a * 0.5); let bare = D.colorization.a - 2.0 * kind;
  let close = 1.0 - smoothstep(250.0, 900.0, distance(P.cameraPosition, v.vWorldPos)); let wall = 1.0 - abs(N.z);
  let big = dNoise(q * 0.043); let mid = dNoise(q * 0.17 + 5.0); let grit = mix(0.5, 0.6 * dNoise(q.yzx * 0.83 + q * 0.4 + 11.0) + 0.4 * dNoise(q * 2.3 - q.zxy * 0.9), close);
  let fine = (1.0 - smoothstep(90.0, 260.0, distance(P.cameraPosition, v.vWorldPos))) * (dNoise(q * 5.3 + q.yzx * 1.7) - 0.5);
  let G = normalize(cross(dpdx(q), dpdy(q)) + 1e-9);
  var c = base.rgb;
  let l = dot(c, vec3f(0.3, 0.59, 0.11));
  c = mix(c, l * vec3f(1.0, 0.985, 0.95), 0.25) * mix(1.0, 0.66, smoothstep(0.3, 0.85, l));
  ${
    colorize
      ? `let shown = select(0.0, smoothstep(0.5, 0.54, share), kind > 1.5); let coat = mix(D.colorization.rgb, vec3f(0.3, 0.3, 0.32), bare * (1.0 - shown));
  let pl = dot(coat, vec3f(0.3, 0.59, 0.11)); let inner = smoothstep(0.6, 0.97, textureSampleLevel(mapT, mapS, v.vUv, 5.0).a);
  let old = mix(vec3f(pl), coat, 0.68 + 0.12 * shown) * (0.72 + 0.2 * shown) + 0.05;
  let left = 1.0 - smoothstep(-0.13, 0.13, big * 0.4 + mid * 0.25 + grit * 0.35 + fine * 0.2 - mix(0.72, 0.42 + 0.22 * shown, inner));
  c *= mix(vec3f(1.0), mix(vec3f(0.8, 0.79, 0.77), old, left), base.a);`
      : ''
  }
  var p = select(vec2f(dot(q.xy, normalize(vec2f(-G.y, G.x) + 1e-6)), q.z), q.xy, abs(G.z) > 0.8) / vec2f(13.0, 9.0);
  let along = floor(p.x);
  p.x += 0.37 * floor(p.y);
  let e = min(fract(p), 1.0 - fract(p)) * vec2f(13.0, 9.0);
  let gap = min(e.x, e.y);
  c *= 1.0 + close * (0.14 * dHash(vec3f(floor(p), 3.0)) - 0.07) - close * 0.34 * (1.0 - smoothstep(0.05, 0.22, gap));
  let bolt = length(e - 0.75);
  c *= 1.0 + (1.0 - smoothstep(110.0, 330.0, distance(P.cameraPosition, v.vWorldPos))) * (0.1 * (1.0 - smoothstep(0.1, 0.16, bolt)) - 0.3 * smoothstep(0.1, 0.16, bolt) * (1.0 - smoothstep(0.18, 0.28, bolt)));
  if (kind > 0.5 && kind < 1.5) {
    var bar = smoothstep(0.36, 0.37, share) * (1.0 - smoothstep(0.51, 0.52, share)) * smoothstep(0.3, 0.5, wall) * step(0.2, dHash(vec3f(along, floor(atan2(N.y, N.x) * 2.0), 7.0)));
    bar *= 1.0 - smoothstep(-0.1, 0.1, big * 0.35 + grit * 0.45 + mid * 0.2 + fine * 0.2 - 0.66);
    let mark = mix(vec3f(dot(D.colorization.rgb, vec3f(0.3, 0.59, 0.11))), D.colorization.rgb, 0.8) * 1.15 + 0.05;
    c = mix(c, (0.25 + 0.75 * dot(c, vec3f(0.3, 0.59, 0.11)) * 2.0) * mark, 0.85 * bar);
    c *= 1.0 - 0.45 * smoothstep(0.085, 0.09, share) * (1.0 - smoothstep(0.105, 0.11, share));
  }
  let run = dNoise(vec3f(q.xy * 0.42, q.z * 0.035));
  c *= (0.84 + 0.3 * mix(big, mid, 0.5)) * (0.94 + 0.12 * grit + 0.16 * fine);
  c *= mix(vec3f(1.0), vec3f(0.66, 0.62, 0.56), wall * smoothstep(0.48, 0.8, run) * 0.75);
  let white = smoothstep(0.5, 0.72, min(soil.r, min(soil.g, soil.b)));
  let up = high / foot3.y; let flat1 = smoothstep(0.55, 0.92, N.z);
  var foot = 1.0 - smoothstep(0.0, 0.35 + 0.95 * mix(mid, run, 0.4), up);
  foot *= mix(1.0, smoothstep(0.4, 0.62, 0.55 * big + 0.45 * mid), flat1 * (1.0 - white));
  let lies = flat1 * mix(0.45 * smoothstep(0.42, 0.75, mix(big, mid, 0.45)), smoothstep(0.16, 0.42, mix(big, mid, 0.35)), white);
  let dirt = max(foot * (0.72 + 0.28 * grit), lies);
  c = mix(c, soil * (0.86 + 0.28 * grit + 0.2 * fine), dirt);
  wornShine = (1.0 - 0.8 * dirt) * (0.55 + 0.9 * wet);
  return c * (1.0 - 0.22 * wet);
}
`;
const swapped = (code, from, to) => {
  const at = typeof from === 'string' ? code.indexOf(from) : code.search(from);
  if (at < 0) throw Error('sfWorn: the model shader has changed');
  return code.replace(from, () => to);
};
const sfWorn = {
  ...land,
  name: 'sfWorn',
  match: m => m.isShaderMaterial && m.name === 'sfWorn',
  key: (m, instanced, opts) => land.key(m, instanced, opts) + '|worn',
  code(m, instanced, opts) {
    if (opts === true || opts?.depthOnly) return land.code(m, instanced, opts);
    const paint = !!m.defines.COLORIZE;
    let code = swapped(land.code(m, instanced, opts), /\{\n {4}let q = v\.vObjPos[^]*?dNoise\(q \* 0\.35\)\);\n {2}\}/, 'gloss *= wornShine;');
    code = swapped(code, 'let gn = n;', 'let gn = normalize(v.vNormal) * select(-1.0, 1.0, front);');
    if (paint) code = swapped(code, 'albedo = mix(albedo, albedo * D.colorization.rgb, base.a);', '');
    code = swapped(code, 'var albedo = base.rgb;', 'var albedo = worn(base, v, front);');
    return swapped(code, '@fragment fn fs', WORN(paint) + '@fragment fn fs');
  },
  params(m, f, o) {
    const U = m.uniforms,
      soil = U.wornSoil.value,
      foot = U.wornFoot.value;
    land.params(m, f, o);
    [f[o + 11], f[o + 19], f[o + 26]] = [soil.r, soil.g, soil.b];
    [f[o + 22], f[o + 23], f[o + 31]] = [foot.x, foot.y, foot.z];
  }
};

families.push(
  sfCloudHigh,
  sfCloudMarch,
  sfCloudEven,
  sfCloudLay,
  sfSoot,
  sfGround,
  sfSky,
  sfFx,
  sfShade,
  sfBolt,
  sfBoltShade,
  sfStreak,
  sfDome,
  sfWaterBed,
  sfWaterTop,
  sfTuft,
  sfPlant,
  sfOvercast,
  sfHalo,
  sfFall,
  sfGlass,
  sfDrop,
  sfHeroBand,
  sfHeroBall,
  sfHeroSkin,
  sfHeroFront,
  sfHeroRock,
  sfPit,
  sfPitGrown,
  sfPitSekot,
  sfPitCov,
  sfPitGlass,
  sfEngine,
  sfHaze,
  sfShadeCopy,
  sfBrook,
  sfCrown,
  sfFarWoods,
  sfCarpet,
  sfWaterWake,
  sfWorn
);
