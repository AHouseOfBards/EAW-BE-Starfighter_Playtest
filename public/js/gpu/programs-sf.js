// The Starfighter modes' own shaders for WebGPU, kept apart from the engine's. Each is the twin of a ShaderMaterial of
// ours: change both together.
import { PASS_WGSL, families, num, simple, texBinding, vec4 } from './programs.js';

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
  o.vUv = (vec2f(i.shape.y % 4.0, floor(i.shape.y / 4.0)) + i.position.xy * 0.49 + 0.5) * 0.25;
  o.vTint = i.tint; o.vLook = vec2f(i.shape.w, i.axis.w);
  let q = i.position.xy * i.at.w * vec2f(1.0, i.shape.z);
  let c = cos(i.shape.x); let s = sin(i.shape.x);
  var mv = P.view * vec4f(i.at.xyz, 1.0);
  if (i.axis.w > 1.5) {
    let n = i.axis.xyz;
    let e = normalize(select(vec3f(-n.y, n.x, 0.0), vec3f(1.0, 0.0, 0.0), abs(n.z) > 0.98));
    let f = cross(n, e);
    mv = P.view * vec4f(i.at.xyz + e * (q.x * c - q.y * s) + f * (q.x * s + q.y * c), 1.0);
  } else {
    var up = vec2f(-s, c); var tall = 1.0;
    if (i.axis.w > 0.5) {
      let a = (P.view * vec4f(i.axis.xyz, 0.0)).xy; let l = length(a);
      up = select(up, a / max(l, 1e-4), l > 0.05);
      tall = max(l, 0.4);
    }
    mv = vec4f(mv.xy + vec2f(up.y, -up.x) * q.x + up * q.y * tall, mv.zw);
  }
  o.vView = vec2f(-mv.z, i.at.w);
  o.pos = glDepth(P.proj * mv);
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let t = textureSample(mapT, mapS, v.vUv);
  let soft = select(softFade(v.pos, v.vView), 1.0, v.vLook.y > 1.5);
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
  let k = clamp(v.vP.y / max(v.vP.z, 1e-3), 0.0, 1.0); let past = select(max(0.0, v.vP.y - v.vP.z), v.vP.y, v.vP.y < 0.0);
  let ion = step(1.0, v.vTint.a); let beat = 0.5 + 0.5 * sin(v.vP.y * 2.3 + v.vTint.a * 6.2832);
  let r = mix(1.0, 0.55, k * k) * mix(1.0, 0.5 + 0.4 * beat, ion * smoothstep(0.0, 0.2, k));
  let d = length(vec2f(v.vP.x, past)) / r; let q = max(0.0, 1.0 - d * d);
  let core = exp(-d * d * 30.0) * mix(1.0, 0.2 + 0.5 * beat, ion * smoothstep(0.0, 0.2, k)); let body = exp(-d * d * 9.0) * step(d, 1.0);
  let fade = 1.0 - 0.92 * smoothstep(0.4, 1.0, k);
  let c = v.vTint.rgb * (body * 1.15 + q * q * 0.2) + mix(vec3f(1.0, 0.98, 0.94), vec3f(0.5, 0.75, 1.0) * 0.8, ion) * core;
  return vec4f(c * fade * v.vDim * step(d, 1.0), 1.0);
}`
});
// (and what dims the sky behind them over a land map)
const sfBoltShade = simple({
  ...boltTwin('sfBoltShade'),
  code: () => `${BOLT_WGSL}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let k = clamp(v.vP.y / max(v.vP.z, 1e-3), 0.0, 1.0); let past = select(max(0.0, v.vP.y - v.vP.z), v.vP.y, v.vP.y < 0.0);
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
  if (v.vF.y > 0.5) {
    let d = length(v.vN) - 1.0; var e = (0.85 * exp(-abs(d) * 45.0) + 0.3 * exp(-abs(d) * 8.0)) * lit;
    e = mix(e, 0.9 * bump((d - fall * 1.15) / 0.07) * (1.0 - fall) + e * (1.0 - fall), step(0.0001, fall)) * (1.0 - smoothstep(1.0, 1.2, d));
    return vec4f(mix(D.tint, vec3f(0.8, 0.94, 1.0), clamp(e * 0.8, 0.0, 1.0)) * e, e * 0.8);
  }
  let burn = fall * 1.55 - 0.5 * (1.0 - n.z) - 0.9 * a1 * a1 - 0.08; let edge = select(0.0, 1.6 * exp(-abs(burn) * 9.0) + 1.1 * exp(-fall * 8.0), fall > 0.0);
  a = select(a, 0.0, fall > 0.0 && burn > 0.0) + edge * (0.35 + net * 0.6);
  a = clamp(a * lit * select(1.0, 0.5, s < 0.0) + min(hit.x, 1.0) * 0.6, 0.0, 0.94);
  let c = mix(D.tint, vec3f(0.82, 0.95, 1.0), clamp(net * (0.2 + 0.35 * f) + rim * f * 0.55 + foot * 0.45 + hit.x + edge * 0.7, 0.0, 1.0));
  return vec4f(c * a, a);
}
`
});

// game/sflandwater.js: the water of a battle over a land map, what is under it and then its surface.
const SF_WATER = `
struct VIn { @location(0) position: vec3f, @location(1) depth: f32 }
struct VOut { @builtin(position) pos: vec4f, @location(0) vWorld: vec3f, @location(1) vMirror: vec4f, @location(2) vDepth: f32 }
fn cover(at: vec3f, depth: f32) -> f32 {
  let haze = select(1.0, clamp((P.fogRange.y - distance(P.cameraPosition, at)) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  return smoothstep(0.0, 1.0, depth * D.shore.y) * haze;
}
fn mirrored(c: f32) -> f32 { let k = 1.0 - c; return 0.32 + 0.64 * k * k * k; }
fn deep(depth: f32) -> f32 { return 1.0 - exp(-max(depth, 0.0) * D.shore.x * 1.3); }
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
    ['shore', 'v2']
  ],
  code: () => `${SF_WATER}${sfWaterVS('vec4f(0.0)')}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let a = cover(v.vWorld, v.vDepth); let c = clamp(normalize(P.cameraPosition - v.vWorld).z, 0.0, 1.0);
  return vec4f(mix(vec3f(1.0), mix(vec3f(1.0), D.tint, 0.4 + 0.6 * deep(v.vDepth)) * (1.0 - 0.93 * deep(v.vDepth)) * (1.0 - mirrored(c)), a), 1.0);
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
    ['bend', 'f'],
    ['wave', 'v4'],
    ['shore', 'v2']
  ],
  code: () => `${SF_WATER}${sfWaterVS('D.mirror * vec4f(i.position, 1.0)')}
fn slide(at: vec3f, r: vec4f, aside: f32) -> vec2f {
  return vec2f((at.x * cos(r.y) + at.y * sin(r.y)) / r.x + r.z * cos(r.w + aside) * D.time, at.y * cos(r.y) / r.x + r.z * sin(r.w + aside) * D.time);
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let to = P.cameraPosition - v.vWorld; let far = length(to); let eye = to / far;
  let w = D.wave; let fine = vec4f(w.x * 0.21, w.y + 0.9, w.z * 2.3, w.w + 0.5);
  let d = (textureSample(bumpT, bumpS, slide(v.vWorld, w, -0.7853982)).xy - 0.5) * 2.0 + (textureSample(bumpT, bumpS, slide(v.vWorld, w, 0.7853982)).xy - 0.5) * 2.0;
  var f = (textureSample(bumpT, bumpS, slide(v.vWorld, fine, -1.1)).xy - 0.5) * 2.0 + (textureSample(bumpT, bumpS, slide(v.vWorld, fine, 0.8)).xy - 0.5) * 2.0;
  f *= 1.0 / (1.0 + far * far / 810000.0);
  let n = normalize(vec3f(d * 0.09 + f * 0.13, 1.0));
  let F = mirrored(clamp(dot(n, eye), 0.0, 1.0));
  let r = textureSample(glassT, glassS, clamp((v.vMirror.xy + (d + f * 0.7) * D.bend) / v.vMirror.w, vec2f(0.002), vec2f(0.998))).rgb;
  let h = max(dot(n, normalize(eye + P.sunDir)), 0.0001);
  let open = smoothstep(0.12, 0.45, dot(r, vec3f(0.333)));
  let glare = P.sunColor * (pow(h, 900.0) * 2.2 + pow(h, 120.0) * 0.16) * open;
  let slope = length(vec2f(dpdx(v.vDepth), dpdy(v.vDepth))) / max(length(vec2f(length(dpdx(v.vWorld)), length(dpdy(v.vWorld)))), 0.0001);
  let side = v.vDepth / clamp(slope, 0.1, 0.8); let lump = textureSample(bumpT, bumpS, v.vWorld.xy / 130.0).x;
  let froth = textureSample(bumpT, bumpS, v.vWorld.xy / 23.0 + vec2f(D.time * 0.011, -D.time * 0.008)).x + 0.5 * textureSample(bumpT, bumpS, v.vWorld.yx / 9.0 - vec2f(D.time * 0.017, D.time * 0.012)).y;
  let lap = side - 4.0 - (lump - 0.5) * 22.0 - 3.0 * sin(D.time * 0.55 + lump * 14.0);
  let white = smoothstep(-3.5, 0.5, lap) * (1.0 - smoothstep(0.5, 7.0, lap)) * smoothstep(0.7, 0.92, froth) * (1.0 - smoothstep(700.0, 2400.0, far));
  return vec4f(((P.ambient + P.fillColor + P.sunColor * 0.6) * 0.4 * white + r * D.sheen * F + D.body * textureSample(ownT, ownS, slide(v.vWorld, vec4f(w.x * 6.0, w.yzw), 0.0)).rgb * deep(v.vDepth) * (1.0 - F) + glare) * cover(v.vWorld, v.vDepth), 1.0);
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

// Wind and pushes, for all that sways (game/sflandplant.js SWAY): a family made by `simple`, with a block of its own for them.
const PUSHES = 12;
const swaying = spec => {
  const at = (spec.textures || []).length * 2,
    fam = simple({ ...spec, code: (...a) => `struct Sway { wind: vec4f, push: array<vec4f, ${PUSHES}> }\n@group(1) @binding(${at}) var<uniform> S: Sway;\n${SWAY_WGSL}${spec.code(...a)}` });
  fam.layout = [...fam.layout, { binding: at, visibility: 3, buffer: { type: 'uniform' } }];
  fam.block = {
    size: (PUSHES + 1) * 16,
    fill(m, f) {
      vec4(f, 0, m.uniforms.wind.value);
      for (let i = 0; i < PUSHES; i++) vec4(f, i * 4 + 4, m.uniforms.push.value[i]);
    }
  };
  return fam;
};
const SWAY_WGSL = `
fn swayed(at: vec2f, h: f32, phase: f32, loose: f32, give: f32) -> vec3f {
  let w = S.wind.xy; let a = dot(at, w); let t = S.wind.w;
  let gust = 0.6 + 0.4 * sin(a * 0.011 - t * 1.25) + 0.22 * sin(a * 0.036 - t * 2.7 + at.x * 0.013);
  let far = (0.035 * h + 0.00042 * h * h) * S.wind.z * loose;
  var to = w * gust * far + vec2f(-w.y, w.x) * far * 0.3 * sin(t * 1.9 + phase * 6.3 + a * 0.02);
  let low = min(h, 13.0); var down = 0.0;
  for (var i = 0; i < ${PUSHES}; i++) {
    let p = S.push[i]; let d = at - p.xy; let r = length(d);
    let f = p.z * give * max(0.0, 1.0 - r / p.w) * (0.75 + 0.35 * sin(t * 21.0 + phase * 9.0));
    to += d / max(r, 1.0) * f * low; down += abs(f) * low;
  }
  let l = length(to); let most = max(h * 0.85, 0.001);
  to *= most / (most + l);
  return vec3f(to, -min(h * 0.75, down * 0.45 + dot(to, to) / (2.0 * max(h, 1.0))));
}
`;

// game/sflandplant.js: the trees and bushes of a battle over a land map.
const sfPlant = swaying({
  name: 'sfPlant',
  match: m => m.isShaderMaterial && m.name === 'sfPlant',
  textures: ['map'],
  vertex: () => [
    ['position', 3, 0],
    ['normal', 3, 1],
    ['uv', 2, 2],
    ['leaf', 4, 3]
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
    ['hazeSun', 'c3']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f, @location(3) leaf: vec4f, @location(4) own: vec4f, @location(5) seen: f32, @location(8) im0: vec4f, @location(9) im1: vec4f, @location(10) im2: vec4f, @location(11) im3: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vUv: vec2f, @location(1) vNormal: vec3f, @location(2) vWorld: vec3f, @location(3) vLeaf: vec4f, @location(4) vOwn: vec4f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let im = mat4x4f(i.im0, i.im1, i.im2, i.im3); let foot = i.im3.xyz;
  let k = select(1.0, 1.0 - smoothstep(0.82 * i.seen, i.seen, distance(P.cameraPosition.xy, foot.xy)), i.seen > 0.0);
  let at0 = (im * vec4f(i.position, 1.0)).xyz; var at = mix(foot, at0, k);
  let size = length(i.im0.xyz); let h = max(0.0, at.z - foot.z); let turn = fract(i.leaf.z); let phase = turn + i.own.x;
  at += swayed(mix(foot.xy, at.xy, D.look.z), h, i.own.x, D.look.y, D.look.z * (0.2 + 0.8 * i.leaf.x * i.leaf.w));
  at.z += i.leaf.x * i.leaf.w * (0.25 + 0.75 * S.wind.z) * min(size, 2.0) * 0.55 * sin(S.wind.w * (2.3 + turn) + phase * 6.283);
  o.vUv = i.uv; o.vWorld = at; o.vLeaf = vec4f(i.leaf.xy, select(smoothstep(0.78 * turn, 0.78 * turn + 0.22, clamp((distance(P.cameraPosition, foot) - 800.0) / 1300.0, 0.0, 1.0)), 0.0, i.leaf.z < 1.5), i.leaf.w); o.vNormal = normalize((im * vec4f(i.normal, 0.0)).xyz); o.vOwn = vec4f(i.own.yzw, h);
  o.pos = glDepth(P.proj * P.view * vec4f(at, 1.0));
  return o;
}
fn sunlit(wp: vec3f) -> f32 {
  if (P.shadowOn < 0.5) { return 1.0; }
  let p = (P.shadowMatrix * vec4f(wp, 1.0)).xyz;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) { return 1.0; }
  let e = min(p.xy, 1.0 - p.xy);
  return mix(1.0, textureSampleCompareLevel(shadowMap, shadowS, p.xy, p.z - 0.0022), smoothstep(0.0, 0.05, min(e.x, e.y)));
}
@fragment fn fs(i: VOut) -> @location(0) vec4f {
  let t = textureSample(mapT, mapS, i.vUv);
  let far = distance(P.cameraPosition, i.vWorld);
  let turned = abs(dot(normalize(cross(dpdx(i.vWorld), dpdy(i.vWorld))), (i.vWorld - P.cameraPosition) / far)); let off = smoothstep(350.0, 800.0, far);
  let board = i.vLeaf.w * (1.0 - smoothstep(mix(0.09, 0.02, off), mix(0.13, 0.05, off), turned));
  if (t.a <= mix(D.look.x * (1.0 - 0.3 * smoothstep(1500.0, 3000.0, far)), 1.01, max(i.vLeaf.z, board))) { discard; }
  var n = normalize(i.vNormal); let v = (i.vWorld - P.cameraPosition) / far;
  if (i.vLeaf.w < 0.5 && dot(n, v) > 0.0) { n = -n; }
  let up = n.z; let open = sunlit(i.vWorld + n * 2.0 + P.sunDir * 12.0 * i.vLeaf.w); let s = dot(n, P.sunDir);
  var soft = (P.ambient + P.fillColor * max(0.0, 0.25 + 0.5 * up + 0.3125 * (1.5 * up * up - 0.5))) * mix(0.82, 1.0, open);
  soft = mix(soft, vec3f(dot(soft, vec3f(0.3, 0.59, 0.11))) * 1.12, 0.45 * i.vLeaf.w);
  let sun = mix(max(s, 0.0), max(0.0, (s + 0.4) / 1.4), i.vLeaf.w); let through = pow(max(dot(v, P.sunDir), 0.0), 5.0) * i.vLeaf.w * 0.7;
  var c = t.rgb * mix(vec3f(1.0), D.look.w * i.vOwn.rgb, i.vLeaf.w);
  c *= D.emissive * 2.0 + D.diffuse * (soft * i.vLeaf.y * (1.0 - 0.45 * (1.0 - i.vLeaf.w) * exp(-i.vOwn.w * 0.25)) + P.sunColor * (0.09 * i.vLeaf.w + open * (sun * mix(1.0, i.vLeaf.y, 0.6) + through * vec3f(1.0, 1.1, 0.55))));
  let grey = 1.0 - smoothstep(0.02, 0.1, 1.0 - P.sunColor.b / max(P.sunColor.r, 0.01));
  c = mix(c, vec3f(dot(c, vec3f(0.3, 0.59, 0.11))), 0.36 * grey * i.vLeaf.w);
  let top = max(c.r, max(c.g, c.b)); let much = (top - min(c.r, min(c.g, c.b))) / max(top, 0.001);
  let most = mix(0.27, 0.44, smoothstep(0.32, 0.56, dot(P.fogTint, vec3f(0.3, 0.59, 0.11))));
  if (much > most) { c = mix(c, mix(vec3f(dot(c, vec3f(0.3, 0.59, 0.11))), c, (most + (much - most) * 0.4) / much), i.vLeaf.w); }
  let clear = select(1.0, clamp((P.fogRange.y - far) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  let to = i.vWorld.xy - P.cameraPosition.xy; let side = clamp(dot(to, P.sunDir.xy) / max(length(to) * length(P.sunDir.xy), 0.0001), 0.0, 1.0);
  return vec4f(mix(P.fogTint + D.hazeSun * side * side * side, c, clear), 1.0);
}`
});

// game/sflandtufts.js: the grass of a battle over a land map, each card turned to the eye.
const sfTuft = swaying({
  name: 'sfTuft',
  match: m => m.isShaderMaterial && m.name === 'sfTuft',
  textures: ['map'],
  vertex: () => [
    ['position', 3, 0],
    ['leaf', 3, 1],
    ['uv', 2, 2]
  ],
  perInstance: [
    ['instanceMatrix', 16, 8],
    ['ground', 4, 3],
    ['seen', 1, 4],
    ['slope', 2, 5]
  ],
  params: [
    ['bright', 'f'],
    ['fibre', 'f']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) leaf: vec3f, @location(2) uv: vec2f, @location(3) ground: vec4f, @location(4) seen: f32, @location(5) slope: vec2f, @location(8) im0: vec4f, @location(9) im1: vec4f, @location(10) im2: vec4f, @location(11) im3: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vUv: vec2f, @location(1) vWorld: vec3f, @location(2) vUp: f32, @location(3) vGround: vec4f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  var at = (mat4x4f(i.im0, i.im1, i.im2, i.im3) * vec4f(i.position, 1.0)).xyz; at.z += dot(i.slope, at.xy - i.im3.xy); let to = P.cameraPosition - at;
  let k = select(1.0, 1.0 - smoothstep(0.82 * i.seen, i.seen, distance(P.cameraPosition.xy, at.xy)), i.seen > 0.0);
  let size = length(i.im0.xyz) * k; let steep = clamp(to.z / max(length(to), 0.01), 0.0, 1.0);
  var d = to.xy / max(length(to.xy), 0.01);
  let c = cos(i.leaf.z); let s = sin(i.leaf.z);
  d = vec2f(d.x * c - d.y * s, d.x * s + d.y * c);
  let up = normalize(vec3f(-d * steep * 1.2, 1.0 - 0.4 * steep));
  o.vWorld = at + (vec3f(-d.y, d.x, 0.0) * i.leaf.x + up * (i.leaf.y - 0.9)) * size;
  o.vWorld += swayed(at.xy, i.leaf.y * size, i.leaf.z * 0.7 + at.x * 0.37, 4.0, 1.0);
  o.vUp = clamp(i.leaf.y / 10.0, 0.0, 1.0); o.vUv = i.uv; o.vGround = vec4f(i.ground.rgb * (0.8 + 0.34 * fract(i.leaf.z * 43.7 + at.x * 0.31)), i.ground.a);
  o.pos = glDepth(P.proj * P.view * vec4f(o.vWorld, 1.0));
  return o;
}
fn sunlit(wp: vec3f) -> f32 {
  if (P.shadowOn < 0.5) { return 1.0; }
  let p = (P.shadowMatrix * vec4f(wp + vec3f(0.0, 0.0, 3.0), 1.0)).xyz;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) { return 1.0; }
  let e = min(p.xy, 1.0 - p.xy);
  return mix(1.0, mix(0.5, 1.0, textureSampleCompareLevel(shadowMap, shadowS, p.xy, p.z - 0.0015)), smoothstep(0.0, 0.05, min(e.x, e.y)));
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let t = textureSample(mapT, mapS, v.vUv);
  let a = t.a + select(0.0, 0.15 * (1.0 - smoothstep(0.0, 0.3, v.vUp)), t.a > 0.2);
  let far = distance(P.cameraPosition, v.vWorld); let close = D.fibre * (1.0 - smoothstep(60.0, 260.0, far));
  let q = v.vUv.x * 210.0 + sin(v.vUv.y * 17.0) * 2.0;
  let petal = max(smoothstep(0.95, 1.1, t.b / max(t.g, 0.01)), smoothstep(1.02, 1.15, t.r / max(t.g, 0.01)) * (1.0 - smoothstep(0.3, 0.5, t.b / max(t.r, 0.01))));
  let line = mix(mix(fract(sin(floor(q) * 12.9898) * 43758.5453), fract(sin((floor(q) + 1.0) * 12.9898) * 43758.5453), smoothstep(0.0, 1.0, fract(q))), 0.6, petal);
  let edge = min(fract(v.vUv.y), 1.0 - fract(v.vUv.y)); let row = max(1.5 * fwidth(v.vUv.y), 0.6 / f32(textureDimensions(mapT).y));
  if (a < 0.35 || edge < row) { discard; }
  let root = v.vUv.x * 70.0; let blade = mix(fract(sin(floor(root) * 78.233) * 43758.5453) * (1.0 - abs(2.0 * fract(root) - 1.0)), 0.2, smoothstep(120.0, 400.0, far));
  if (v.vUp < 0.09 + 0.1 * blade) { discard; }
  var own = t.rgb * D.bright * min(dot(v.vGround.rgb, vec3f(0.299, 0.587, 0.114)), 0.4);
  own /= max(1.0, max(own.r, max(own.g, own.b)) / 0.62);
  var c = mix(v.vGround.rgb, own, (0.3 + 0.55 * v.vUp) * (1.0 - 0.92 * smoothstep(250.0, 1500.0, far))) * mix(0.92 - 0.34 * smoothstep(0.1, 0.34, v.vUp) + 0.54 * v.vUp, 0.76 + 0.2 * v.vUp, smoothstep(300.0, 2000.0, far)) * (1.0 + close * (line * 0.5 - 0.32 + 0.25 * smoothstep(0.55, 1.0, a)));
  let grey = vec3f(0.3, 0.59, 0.11);
  let base = max(dot(v.vGround.rgb, grey), 0.01);
  c = mix(v.vGround.rgb * min(dot(c, grey) / base, 0.88), c, mix(0.2, 1.0, smoothstep(0.32, 0.56, dot(P.fogTint, grey))));
  let open = sunlit(v.vWorld) * 2.0 - 1.0;
  c *= ((P.ambient + P.fillColor * max(P.fillDir.z, 0.0)) * mix(0.8, 1.0, open) + P.sunColor * max(P.sunDir.z, 0.0) * open) * v.vGround.a;
  let top = max(c.r, max(c.g, c.b)); let much = (top - min(c.r, min(c.g, c.b))) / max(top, 0.001);
  if (much > 0.42) { c = mix(vec3f(dot(c, vec3f(0.3, 0.59, 0.11))), c, (0.42 + (much - 0.42) * 0.4) / much); }
  let haze = select(1.0, clamp((P.fogRange.y - far) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  return vec4f(mix(P.fogTint, c, haze), 1.0);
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
    ...texBinding(15)
  ],
  textures: m => ['map', 'bump', 'clouds', ...GROUND_FINE, 'foot'].map(k => m.uniforms[k].value),
  block: {
    size: (GROUND_SLOTS * 4 + 3) * 16,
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
    }
  },
  params() {},
  code: () =>
    PASS_WGSL +
    `
struct Draw { model: mat4x4f, modelView: mat4x4f }
struct Ground { ${GROUND_LISTS.map(n => `${n}: array<vec4f, ${GROUND_SLOTS}>`).join(', ')}, cloudAt: vec3f, detail: f32, hazeSun: vec3f, wet: f32, footAt: vec4f }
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
@group(2) @binding(0) var<uniform> D: Draw;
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
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) { return 1.0; }
  let d = p.z - 0.0015; let o = P.shadowTexel * 1.3;
  var s = textureSampleCompareLevel(shadowMap, shadowS, p.xy, d);
  s += textureSampleCompareLevel(shadowMap, shadowS, p.xy + vec2f(-o, -o), d) + textureSampleCompareLevel(shadowMap, shadowS, p.xy + vec2f(o, -o), d) + textureSampleCompareLevel(shadowMap, shadowS, p.xy + vec2f(-o, o), d) + textureSampleCompareLevel(shadowMap, shadowS, p.xy + vec2f(o, o), d);
  let e = min(p.xy, 1.0 - p.xy);
  return mix(1.0, mix(0.5, 1.0, s / 5.0), smoothstep(0.0, 0.05, min(e.x, e.y)));
}
// (the haze at w: warmer toward the sun, as game/sflandsky.js has it)
fn hazeAt(w: vec3f, more: vec3f) -> vec3f {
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
    k = clamp((k - 0.5) * 1.6 + 0.5 + dot(q.rgb - t.rgb, vec3f(1.2)) * 4.0 * k * (1.0 - k), 0.0, 1.0);
    t = mix(t, q, k); if (relief > 0.0) { b = mix(b, textureSampleGrad(bumpT, bumpS, at + o + NEXT, bum, gx, gy).xyz, k); }
  }
  if (big > 0.0) {
    let l = TURN * at + 0.21; let lx = TURN * gx; let ly = TURN * gy;
    t = mix(t, textureSampleGrad(mapT, mapS, l, pic, lx, ly), big); if (relief > 0.0) { b = mix(b, mix(vec3f(0.5, 0.5, 1.0), textureSampleGrad(bumpT, bumpS, l, bum, lx, ly).xyz, 0.75), big); }
  }
  b = mix(vec3f(0.0, 0.0, 1.0), b * 2.0 - 1.0, relief);
  let wide = f32(textureDimensions(mapT).x); let near = -0.23 * log2(max(min(dot(gx, gx), dot(gy, gy)) * wide * wide, 0.000001)) - 0.12;
  if (broken && near > 0.0) {
    let mean = textureSampleLevel(mapT, mapS, at, pic, 12.0).rgb; let first = 1.0 - smoothstep(1.0, 2.0, near); let second = smoothstep(1.0, 2.0, near);
    var h = vec3f(0.0); var hb = vec2f(0.0);
    if (first > 0.0) { let a = SMALLER * at + 0.37; let ax = SMALLER * gx; let ay = SMALLER * gy; h += textureSampleGrad(mapT, mapS, a, pic, ax, ay).rgb * first; hb += (textureSampleGrad(bumpT, bumpS, a, bum, ax, ay).xy * 2.0 - 1.0) * first; }
    if (second > 0.0) { let a = SMALLEST * at + 0.71; let ax = SMALLEST * gx; let ay = SMALLEST * gy; h += textureSampleGrad(mapT, mapS, a, pic, ax, ay).rgb * second; hb += (textureSampleGrad(bumpT, bumpS, a, bum, ax, ay).xy * 2.0 - 1.0) * second; }
    let share = smoothstep(0.0, 1.0, near);
    t = vec4f(mix(t.rgb, mean, 0.3 * share) * mix(vec3f(1.0), clamp((h + 0.03) / (mean + 0.03), vec3f(0.4), vec3f(1.9)), 0.62 * share), t.a);
    b = vec3f(b.xy * (1.0 - 0.3 * share) + hb * 0.7 * share, b.z);
  }
  if (own) { t = vec4f(t.rgb * (1.0 + slow * vec3f(0.15, 0.13, 0.08)), t.a); }
  let kind = clamp(i32(G.matSpecular[i].w), 0, 3);
  let r = 1.0 / (length(U) * WIDE[kind]); let dots = min(dot(gx, gx), dot(gy, gy)) * r * r * 262144.0;
  if (G.detail > 0.5 && dots < 32.0) {
    var f = (fineOf(kind, at * r, gx * r, gy * r) * 2.0 - 1.0) * (1.0 - smoothstep(4.0, 32.0, dots));
    if (dots < 1.2) { f += (fineOf(kind, at.yx * r * 4.3, gx.yx * r * 4.3, gy.yx * r * 4.3).grba * 2.0 - 1.0) * 0.8 * (1.0 - smoothstep(0.1, 1.2, dots)); }
    f *= fract(G.matSpecular[i].w) * (0.3 + 0.7 * thick);
    t = vec4f(t.rgb * (1.0 + f.b * 0.5), t.a); b = vec3f(b.xy + f.rg * 0.6, b.z);
  }
  let Tv = normalize(U - n * dot(U, n)); let Bv = normalize(V - n * dot(V, n));
  bent += (Tv * b.x + Bv * b.y + n * b.z) * w;
  tint += t.rgb * G.matDiffuse[i].rgb * w; gloss += t.a * G.matSpecular[i].rgb * w; white += fract(G.matDiffuse[i].w) * 2.5 * w;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  vWorld = v.vWorld; part = v.vShade.y; thick = v.vShade.z; slow = v.vShade.w; far = distance(P.cameraPosition, vWorld);
  n = normalize(v.vNormal); dPx = dpdx(vWorld); dPy = dpdy(vWorld);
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
  let loud = max(tint.r, max(tint.g, tint.b)); let much = (loud - min(tint.r, min(tint.g, tint.b))) / max(loud, 0.001);
  if (much > 0.4) { tint = mix(vec3f(dot(tint, vec3f(0.3, 0.59, 0.11))), tint, (0.4 + (much - 0.4) * 0.38) / much); }
  let damp = (1.0 - smoothstep(0.0, 2.0 + 26.0 * thick * thick, vWorld.z - G.wet)) * (0.25 + 0.75 * thick); tint *= 1.0 - 0.42 * damp; gloss += 0.16 * damp;
  let up = dot(n, P.fillDir); let open = sunlit(vWorld) * 2.0 - 1.0;
  var soft = (P.ambient + P.fillColor * max(0.0, 0.25 + 0.5 * up + 0.3125 * (1.5 * up * up - 0.5))) * mix(0.8, 1.0, open * smoothstep(-0.02, 0.22, dot(n, P.sunDir))) * stood;
  let even = dot(soft, vec3f(0.3, 0.59, 0.11)); soft = mix(soft, even * (vec3f(0.19) + 0.56 * P.fogTint / max(dot(P.fogTint, vec3f(0.3, 0.59, 0.11)), 0.01)), white);
  var shine = clamp(dot(bent, normalize((P.cameraPosition - vWorld) / far + P.sunDir)), 0.0, 1.0); shine *= shine; shine *= shine; shine *= shine; shine *= shine;
  var c = tint * (P.sunColor * clamp(dot(bent, P.sunDir), 0.0, 1.0) * open + soft) + gloss * shine * 0.5 * open * P.sunColor;
  c *= cl;
  let clear = select(1.0, clamp((P.fogRange.y - far) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  c *= v.vShade.x * mix(P.fillColor / max(dot(P.fillColor, vec3f(0.3, 0.59, 0.11)), 0.01), vec3f(1.0), 0.35 + 0.65 * v.vShade.x);
  let over = max(c - 0.85, vec3f(0.0)); c = min(c, vec3f(0.85)) + 0.15 * over / (over + 0.15);
  return vec4f(mix(hazeAt(vWorld, G.hazeSun), c, clear), 1.0);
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
    col = mix(col, cloud, smoothstep(0.42, 0.86, s) * smoothstep(0.02, 0.36, z) * 0.8);
  } else if (D.look.x < 1.5) { let star = textureSampleGrad(coverT, coverS, v.vUv * D.look.z, mx * D.look.z, my * D.look.z); col += star.rgb * star.a * D.look.w * select(1.0, (1.0 - smoothstep(0.08, 0.4, dot(col, vec3f(0.3, 0.59, 0.11)))) * smoothstep(0.04, 0.35, z), D.look.w > 0.5); }
  col = select(col, 1.0 - 0.2 * exp(4.0 - col * 5.0), col > vec3f(0.8));
  col = mix(col, P.fogTint + D.hazeSun * side * side * side, exp(-max(0.0, z - 0.04) * 6.5) * (1.0 - smoothstep(0.25, 0.5, z)));
  }
  col += (fract(sin(dot(v.pos.xy, vec2f(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  return vec4f(col, 1.0);
}`
});

// game/sfcockpitlook.js: a whole cabin (sfPit), and its panes (sfPitGlass). Their light is a block of its own: `cabin`.
const PIT_ROWS = 19;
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
fn outTo(p: vec3f, d: vec3f) -> vec3f { let o = p - vec3f(0.0, cabin[2].w, cabin[3].w); let b = dot(o, d); let r = cabin[1].w; return normalize(o + d * (sqrt(max(b * b - dot(o, o) + r * r, 0.0)) - b)); }
fn openAt(p: vec3f, d: vec3f, lod: f32) -> f32 { return textureSampleLevel(maskT, maskS, round2(outTo(p, d)), lod).r; }
fn skyAt(d: vec3f) -> vec3f { return mix(cabin[3].rgb, cabin[2].rgb, 0.5 + 0.5 * dot(d, cabin[4].xyz)); }
fn seen(c0: vec3f, at: vec2f) -> vec3f { let c = 1.0 - exp(-c0 * 1.25); return pow(c, vec3f(1.0 / 2.2)) + (fract(52.9829189 * fract(dot(at, vec2f(0.06711056, 0.00583715)))) - 0.5) / 255.0; }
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
  let kind = v.vLook.x; var met = v.vLook.y; var rough = v.vLook.z; let edge = v.vLook.w; var emit = 0.0; var base = v.vTint.rgb; var d: vec4f; var glow = vec3f(0.0);
  if (kind < 3.5) {
    if (kind < 0.5) { d = textureSampleGrad(paintT, paintS, v.vUv, ux, uy); } else if (kind < 1.5) { d = textureSampleGrad(metalT, metalS, v.vUv, ux, uy); }
    else if (kind < 2.5) { d = textureSampleGrad(softT, softS, v.vUv, ux, uy); } else { d = textureSampleGrad(treadT, treadS, v.vUv, ux, uy); }
    base *= d.a * d.a * 2.0; rough += (d.b - 0.5) * 0.7;
  } else {
    let c = textureSampleGrad(sheetT, sheetS, v.vUv, ux, uy); d = textureSampleGrad(reliefT, reliefS, v.vUv, ux, uy);
    glow = c.rgb * c.rgb * v.vTint.rgb; base = glow; emit = c.a; rough = d.b; met = d.a;
  }
  let aN = abs(N); var q: vec2f; var qx: vec2f; var qy: vec2f;
  if (aN.y > aN.x && aN.y > aN.z) { q = vP.xz; qx = px.xz; qy = py.xz; } else if (aN.x > aN.z) { q = vP.zy; qx = px.zy; qy = py.zy; } else { q = vP.xy; qx = px.xy; qy = py.xy; }
  let w = textureSampleGrad(wearT, wearS, q * 1.7 + 0.37, qx * 1.7, qy * 1.7); let w2 = textureSampleGrad(wearT, wearS, q * 0.61, qx * 0.61, qy * 0.61);
  let ao = v.vTint.a;
  if (kind < 0.5) { let chip = smoothstep(0.0, 0.07, edge * select(0.5, 0.3, v.vPart.x < -0.5) + w.r * 0.62 + w2.b * 0.38 - 0.95 + cabin[11].w) * step(met, 0.5); base = mix(base, cabin[11].rgb * (0.7 + 0.6 * w.b), chip); met = mix(met, 0.9, chip); rough = mix(rough, 0.38, chip); }
  else if (kind < 1.5) { base *= 1.0 + edge * 0.5 * smoothstep(0.35, 0.65, w.r); rough -= edge * 0.12; }
  else if (kind < 3.5) { rough -= edge * 0.15; base *= 1.0 + edge * 0.35 * w.r; }
  if (v.vPart.x < -0.5 && kind < 0.5) { var c = q * vec2f(3.1, 2.3); c.x += floor(c.y) * 0.37; let i = floor(c); let g = abs(fract(c) - 0.5); let o = fract(sin(dot(i, vec2f(12.9, 78.2))) * 437.5); let e = max(abs(qx), abs(qy)) * 3.0 + 0.006;
    let seam = max(smoothstep(0.5 - e.x * 1.6, 0.5 - e.x * 0.6, g.x), smoothstep(0.5 - e.y * 1.6, 0.5 - e.y * 0.6, g.y)); base *= (0.8 + 0.28 * o) * (1.0 - 0.6 * seam) * (0.75 + 0.5 * w2.b); }
  if (v.vPart.x > 0.5) { base *= 0.25; }
  let dirt = smoothstep(0.44, 0.78, w2.g * 0.6 + w.g * 0.4 + (1.0 - ao) * 0.22) * (1.0 - emit);
  base *= 1.0 - 0.42 * dirt; rough = clamp(rough + 0.16 * dirt + (w.b - 0.5) * 0.12, 0.09, 1.0);
  let b = d.xy * 2.0 - 1.0; let p2 = cross(py, N); let p1 = cross(N, px); let T = p2 * ux.x + p1 * uy.x; let B = p2 * ux.y + p1 * uy.y;
  let inv = max(dot(T, T), dot(B, B)); if (inv > 0.0) { N = normalize(N + (T * b.x + B * b.y) / sqrt(inv)); }
  let hull = v.vPart.x < -0.5; let nv = clamp(dot(N, V), 0.02, 1.0); let F0 = mix(vec3f(0.04), base, met); let a = rough * rough;
  let L = cabin[0].xyz; let nl = max(dot(N, L), 0.0); var lit = 1.0; if (!hull && nl > 0.0) { lit = openAt(vP, L, 0.0); } let sun = cabin[1].rgb * (lit * nl * cabin[0].w * mix(0.35, 1.0, ao));
  var open = 1.0; if (!hull) { open = openAt(vP, N, 5.5); }; var amb = skyAt(N) * (0.12 + 0.88 * open) * ao;
  let R = reflect(-V, N); var env = skyAt(R) * select(openAt(vP, R, 1.0 + rough * 6.0), 1.0, hull) + skyAt(-R) * 0.06;
  for (var i = 0; i < 2; i++) { let g = cabin[5 + i]; var to = g.xyz - vP; let s2 = dot(to, to); to *= inverseSqrt(s2 + 1e-5); let c = cabin[7 + i].rgb / (1.0 + s2 * g.w) * select(1.0, 0.0, hull);
    amb += c * (0.35 + 0.65 * max(dot(N, to), 0.0)) * ao; env += c * 1.6 * pow(max(dot(R, to), 0.0), mix(40.0, 3.0, rough)); }
  if (cabin[10].w > 0.0) { let f = cabin[9].xyz; let hit = select(openAt(vP, f, 2.0), 1.0, hull); amb += cabin[10].rgb * (hit * max(dot(N, f), 0.0) + 0.12 * open) * ao; }
  let H = normalize(L + V); let nh = max(dot(N, H), 0.0); let vh = max(dot(V, H), 0.0); let F = F0 + (1.0 - F0) * pow(1.0 - vh, 5.0);
  let k = a * 0.5; let vis = 0.25 / ((nl * (1.0 - k) + k) * (nv * (1.0 - k) + k));
  let Fe = F0 + (max(vec3f(1.0 - rough), F0) - F0) * pow(1.0 - nv, 5.0);
  var col = base * (1.0 - met) * (sun + amb) + sun * F * min(ggx(nh, max(a, 0.03)) * vis, 12.0) + env * Fe * mix(0.5, 1.0, ao);
  var level = cabin[4].w; if (v.vPart.x > 0.5) { let n = i32(v.vPart.x + 0.5) - 1; level = cabin[12 + n / 4][n % 4]; }
  if (kind > 3.5 && edge > 0.0) { level = step(edge, level); }
  col += glow * emit * (level * v.vPart.y);
  return vec4f(seen(col, v.pos.xy), 1.0);
}`
});
const sfPitGlass = pit({
  name: 'sfPitGlass',
  textures: ['wear', 'mask'],
  fragment: `
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let V = normalize(-v.vP); var N = normalize(v.vN); if (dot(N, V) < 0.0) { N = -N; }
  let w = textureSample(wearT, wearS, v.vUv); let w2 = textureSample(wearT, wearS, v.vUv.yx * 0.43 + 0.2);
  let smear = smoothstep(0.42, 0.8, w.a * 0.6 + w2.a * 0.4); let hair = smoothstep(0.7, 0.78, w2.b);
  let into = max(dot(-V, cabin[0].xyz), 0.0); var s = into * into; s *= s; s *= s;
  var c = cabin[1].rgb * cabin[0].w * (smear * (0.012 + 0.16 * s) + hair * 0.05 * s + 0.012 * s);
  let fr = 0.03 + 0.5 * pow(1.0 - max(dot(N, V), 0.0), 5.0); let R = reflect(-V, N);
  for (var i = 0; i < 2; i++) { let g = cabin[5 + i]; var to = g.xyz - v.vP; let s2 = dot(to, to); to *= inverseSqrt(s2 + 1e-5); c += cabin[7 + i].rgb * fr * (0.05 + pow(max(dot(R, to), 0.0), 14.0)) / (1.0 + s2 * g.w) * (0.6 + smear); }
  c += skyAt(N) * smear * 0.012 + cabin[10].rgb * (smear * 0.03);
  return vec4f(c * v.vTint.rgb, 0.0);
}`
});

families.push(sfGround, sfSky, sfFx, sfBolt, sfBoltShade, sfStreak, sfDome, sfWaterBed, sfWaterTop, sfTuft, sfPlant, sfPit, sfPitGlass);
