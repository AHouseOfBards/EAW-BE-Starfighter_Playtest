// The Starfighter modes' own shaders for WebGPU, kept apart from the engine's. Each is the twin of a ShaderMaterial of
// ours: change both together.
import { families, simple } from './programs.js';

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
const sfBolt = simple({
  name: 'sfBolt',
  match: m => m.isShaderMaterial && m.name === 'sfBolt',
  vertex: () => [['position', 3, 0]],
  perInstance: [
    ['boltAt', 4, 1],
    ['boltWay', 4, 2],
    ['boltTint', 4, 3]
  ],
  code: () => `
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
}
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
  return vec4f((r * D.sheen * F + D.body * textureSample(ownT, ownS, slide(v.vWorld, vec4f(w.x * 6.0, w.yzw), 0.0)).rgb * deep(v.vDepth) * (1.0 - F) + glare) * cover(v.vWorld, v.vDepth), 1.0);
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

// game/sflandtufts.js: the grass of a battle over a land map, each card turned to the eye.
const sfTuft = simple({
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
    ['ground', 4, 3]
  ],
  params: [['bright', 'f']],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) leaf: vec3f, @location(2) uv: vec2f, @location(3) ground: vec4f, @location(8) im0: vec4f, @location(9) im1: vec4f, @location(10) im2: vec4f, @location(11) im3: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vUv: vec2f, @location(1) vWorld: vec3f, @location(2) vUp: f32, @location(3) vGround: vec4f }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let at = (mat4x4f(i.im0, i.im1, i.im2, i.im3) * vec4f(i.position, 1.0)).xyz; let to = P.cameraPosition - at;
  let size = length(i.im0.xyz); let steep = clamp(to.z / max(length(to), 0.01), 0.0, 1.0);
  var d = to.xy / max(length(to.xy), 0.01);
  let c = cos(i.leaf.z); let s = sin(i.leaf.z);
  d = vec2f(d.x * c - d.y * s, d.x * s + d.y * c);
  let up = normalize(vec3f(-d * steep * 1.2, 1.0 - 0.4 * steep));
  o.vWorld = at + (vec3f(-d.y, d.x, 0.0) * i.leaf.x + up * i.leaf.y) * size;
  o.vUp = clamp(i.leaf.y / 10.0, 0.0, 1.0); o.vUv = i.uv; o.vGround = i.ground;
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
  let a = t.a * smoothstep(0.0, 0.25, v.vUp);
  if (a < 0.2) { discard; }
  let far = distance(P.cameraPosition, v.vWorld);
  let own = t.rgb * D.bright * min(dot(v.vGround.rgb, vec3f(0.299, 0.587, 0.114)), 0.62);
  var c = mix(v.vGround.rgb, own, (0.3 + 0.55 * v.vUp) * (1.0 - 0.6 * smoothstep(700.0, 3200.0, far))) * (0.78 + 0.34 * v.vUp);
  let light = P.ambient + P.fillColor * max(P.fillDir.z, 0.0) + P.fillColor2 * max(P.fillDir2.z, 0.0) + P.sunColor * max(P.sunDir.z, 0.0);
  c *= light * sunlit(v.vWorld) * v.vGround.a;
  let haze = select(1.0, clamp((P.fogRange.y - far) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  return vec4f(mix(P.fogTint, c, haze), a);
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
  let a = textureSample(noiseT, noiseS, q * 0.21 + vec2f(D.look.x * 0.0021, D.look.x * 0.0008)).r;
  let b = textureSample(noiseT, noiseS, q * 0.57 + vec2f(-D.look.x * 0.003, D.look.x * 0.0017)).g;
  let n = (a * 0.65 + b * 0.35 - 0.5) * 2.0;
  let c = D.above * (1.0 + n * D.look.y) + D.above * D.look.z * (0.5 + smoothstep(0.0, 0.7, n) * 2.0);
  return vec4f(mix(D.air, c, smoothstep(0.05, 0.5, up)), 1.0);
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
    ['tint', 'c3']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) seed: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vP: vec3f, @location(1) vA: f32 }
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let veil = step(1.0, i.seed.w); let k = fract(i.seed.w); let box = D.fall.w * select(1.0, 2.0, k > 0.5);
  var at = (fract(i.seed.xyz + D.fall.xyz / box) - 0.5) * box;
  let t = D.look.x;
  at += D.look.y * vec3f(sin(t * 1.7 + k * 90.0), sin(t * 1.3 + k * 170.0), 0.6 * sin(t * 2.1 + k * 240.0)) * (1.0 - veil);
  let far = length(at); let wide = mix(min(D.size.x * (0.6 + 0.8 * fract(k * 37.0)), far * (0.003 + 0.016 * D.look.y * D.look.y)), D.size.y, veil);
  let show = mix(D.look.z, D.look.w, veil) * (1.0 - smoothstep(0.36, 0.5, far / box)) * smoothstep(mix(2.5, D.size.y * 0.8, veil), mix(7.0, D.size.y * 2.0, veil), far);
  let A = (P.view * vec4f(at, 0.0)).xyz; let w = (P.view * vec4f(D.way.xyz, 0.0)).xyz * (1.0 + veil); let B = A + w;
  let eye = normalize(mix(A, B, 0.5)); var side = cross(w, eye); let sl = length(side);
  side = select(vec3f(1.0, 0.0, 0.0), side / max(sl, 1e-6), sl > 1e-4);
  var up = cross(eye, side); if (dot(up, w) < 0.0) { up = -up; }
  let s = max(wide, -A.z * D.size.z);
  o.vP = vec3f(i.position.x, i.position.y, abs(dot(w, up)) / s);
  o.vA = show * min(1.0, wide / s) * select(0.0, 1.0, A.z < -1.6 && B.z < -1.6);
  let p = mix(A - up * s, B + up * s, i.position.y) + side * i.position.x * s;
  o.pos = select(vec4f(2.0, 2.0, 2.0, 1.0), glDepth(P.proj * vec4f(p, 1.0)), o.vA > 0.002);
  return o;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let n = v.vP.z + 2.0; let y = v.vP.y * n; let soft = max(1.0, n * 0.3);
  let ends = clamp(y / soft, 0.0, 1.0) * clamp((n - y) / soft, 0.0, 1.0); let q = 1.0 - v.vP.x * v.vP.x;
  let a = v.vA * q * q * ends * (2.0 - ends);
  return vec4f(D.tint * a, a * D.size.w);
}`
});

// game/sfweatherview.js: what the weather leaves on a cockpit's glass.
const sfGlass = simple({
  name: 'sfGlass',
  match: m => m.isShaderMaterial && m.name === 'sfGlass',
  vertex: () => [['position', 3, 0]],
  textures: ['beads', 'noise'],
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
@vertex fn vs(i: VIn) -> VOut { var o: VOut; o.vD = i.position; o.pos = glDepth(P.proj * D.modelView * vec4f(i.position, 1.0)); return o; }
fn hash(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn noiseAt(p: vec2f) -> vec4f { return textureSampleLevel(noiseT, noiseS, p, 0.0); }
fn streaks(at: vec2f, lanes: f32, gone: f32, most: f32, kind: f32) -> vec4f {
  let p = vec2f(at.x * lanes, at.y * lanes - gone); let g = at.y * lanes;
  let lane = floor(p.x); let n = hash(vec2f(glMod(lane, lanes), lanes)); let y = p.y * 0.42 - gone * n * 0.5 + n * 19.0;
  let cell = floor(y); let h = hash(vec2f(glMod(lane, lanes) + 7.0, cell));
  if (h > most) { return vec4f(0.0); }
  let f = y - cell; let k = fract(h * 57.0); let head = 0.8 + 0.14 * k;
  let x = fract(p.x) - 0.5 - 0.2 * sin(g * 1.3 + n * 40.0) - 0.12 * sin(g * 3.1 + n * 9.0);
  let r = mix(0.07, 0.27, k * k) * select(1.0, 0.8, kind > 0.5);
  let q = vec2f(x, (f - head) / 0.42) / r; let d = length(q); let drop = 1.0 - smoothstep(0.72, 1.0, d);
  let t = clamp(f / head, 0.0, 1.0); let w = r * (0.18 + 0.62 * t * t); let beady = 0.75 + 0.25 * sin(g * 9.0 + h * 30.0);
  let tail = (1.0 - smoothstep(0.55, 1.0, abs(x) / (w * beady))) * step(f, head) * t * (0.35 + 0.65 * t);
  let lean = select(vec2f(x / w, 0.0), q, drop > 0.01);
  return vec4f(lean, max(drop, tail * 0.75), drop);
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let d = normalize(v.vD); let O = D.flow.xyz; let above = D.above; let below = D.below;
  let time = D.look.x; let kind = D.look.y; let much = D.look.z; let fast = clamp(D.look.w, 0.0, 1.0); let aim = smoothstep(0.9, 0.985, -d.z);
  let e1 = normalize(cross(vec3f(0.0, 1.0, 0.0), O)); let e2 = cross(O, e1);
  let q = vec2f(dot(d, e1), dot(d, e2));
  let l = max(length(q), 1e-4); let c = dot(d, O); let out1 = log(l / (1.0 + c + 1e-3)) * 0.1591549;
  let at = vec2f(atan2(q.y, q.x) * 0.1591549 + 0.5, out1); let ray = q / l;
  let tr = (e1 * ray.x + e2 * ray.y) * c - O * l; let ta = e2 * ray.x - e1 * ray.y;
  let p = d.xy / (1.0 - min(d.z, 0.9)) / D.run.w; let near = smoothstep(0.05, 0.22, l);
  let b1 = textureSample(beadsT, beadsS, p * 3.3); let b2 = textureSample(beadsT, beadsS, p * 7.1 + 0.37); let cloud = noiseAt(p * 1.4);
  if (D.flow.w > 0.5) {
    let line = floor(p.y * 260.0); let g = hash(floor(p * 300.0) + floor(time * 24.0) * 3.7); let band = step(0.93, hash(vec2f(floor(p.y * 22.0 + time * 3.0), floor(time * 9.0))));
    let bad = smoothstep(0.45, 0.8, noiseAt(p * 0.5 + vec2f(time * 0.13, time * 0.31)).r + 0.12 * sin(time * 1.7));
    var a = much * (0.06 + 0.2 * bad + 0.2 * band) * (1.0 - 0.6 * aim) * (0.4 + 0.6 * step(0.5, fract(line * 0.5)));
    a *= 0.35 + g;
    return vec4f(mix(below, above, g) * 1.25 * a, a);
  }
  if (kind < 0.5) {
    let t1 = fract(time * (0.09 + 0.24 * fast) + b1.a); let t2 = fract(time * (0.13 + 0.3 * fast) + b2.a);
    let k1 = smoothstep(0.42, 0.62, noiseAt(p * 0.8 + 0.3).a) * b1.b * smoothstep(0.0, 0.06, t1) * (1.0 - smoothstep(0.45, 0.8, t1)); let k2 = smoothstep(0.3, 0.62, cloud.b) * b2.b * smoothstep(0.0, 0.05, t2) * (1.0 - smoothstep(0.4, 0.75, t2)) * 0.8;
    let s1 = streaks(at, 48.0 / floor(D.run.w + 0.5), D.run.x, (0.25 + 0.4 * fast) * much, 0.0); let s2 = streaks(at + 0.013, 86.0 / floor(D.run.w + 0.5), D.run.y, (0.24 + 0.46 * fast) * much, 0.0);
    var lean = vec3f((b1.xy - 0.5) * 2.0 * k1 + (b2.xy - 0.5) * 2.0 * k2, 0.0);
    var cover = max(k1, k2);
    if (s1.z * near > cover) { cover = s1.z * near; lean = ta * s1.x + tr * s1.y; }
    if (s2.z * near * 0.8 > cover) { cover = s2.z * near * 0.8; lean = ta * s2.x + tr * s2.y; }
    let rise = dot(lean, D.up.xyz); let edge = clamp(length(lean), 0.0, 1.0);
    var col = mix(above * 1.18, below, smoothstep(-0.55, 0.65, rise)) * (1.0 - 0.45 * edge * edge);
    let glint = smoothstep(0.35, 0.55, rise) * (1.0 - smoothstep(0.62, 0.8, edge)) * cover;
    col += (above * 0.8 + 0.25) * glint * 0.7 + D.up.w * 0.6;
    let wet = 0.10 * much * (0.45 + cloud.g) * (1.0 - 0.75 * aim); let a = max(cover * (0.5 + 0.28 * edge) * (1.0 - 0.86 * aim), wet);
    col = mix(mix(above, below, 0.35), col, clamp(cover * 3.0, 0.0, 1.0));
    return vec4f(col * a, a);
  }
  let rim = 1.0 - smoothstep(0.35, 0.93, -d.z); let slow = select(0.0, 1.0, kind > 1.5);
  let s1 = streaks(at, 44.0, D.run.x, (0.12 + 0.3 * fast) * much * (1.0 - slow), 1.0); let s2 = streaks(at + 0.031, 80.0, D.run.y, (0.16 + 0.34 * fast) * much, 1.0);
  let t2 = fract(time * (0.2 + 0.4 * fast) + b2.a); let fleck = b2.b * smoothstep(0.0, 0.03, t2) * (1.0 - smoothstep(0.15, 0.5, t2)) * (1.0 - slow);
  let blown = noiseAt(vec2f(at.x * 9.0, at.y * 1.1 - D.run.z * 0.05)).b; let fine = noiseAt(vec2f(at.x * 26.0, at.y * 3.0 - D.run.z * 0.16)).r;
  var smear = max(max(s1.z * (0.45 + 0.4 * s1.w), s2.z * (0.35 + 0.4 * s2.w)) * near, fleck * 0.85);
  var crust = 0.0; var col = above;
  if (kind < 1.5) {
    let ice = noiseAt(p * 3.1).g * 0.55 + noiseAt(p * 7.7).r * 0.45;
    crust = smoothstep(1.06 - 0.74 * rim, 1.4 - 0.62 * rim, ice + 0.35 + 0.25 * cloud.r) * 0.72 + 0.06 * much;
    col = mix(above, vec3f(max(above.g, 0.5)), 0.35) * (0.94 + 0.2 * (ice - 0.5));
  } else {
    crust = (0.05 + 0.34 * rim) * (0.35 + 1.1 * cloud.g) + 0.16 * smoothstep(0.55, 0.85, blown) * much + 0.13 * smoothstep(0.62, 0.8, fine) * much;
    col = mix(above, below, 0.45) * (0.92 + 0.25 * (fine - 0.5));
  }
  let a = clamp(max(smear * (1.0 - 0.8 * aim), crust * (1.0 - 0.8 * aim)), 0.0, 0.9);
  col = mix(col, above * 1.06, smear) + D.up.w * 0.3;
  return vec4f(col * a, a);
}`
});

families.push(sfFx, sfBolt, sfStreak, sfDome, sfWaterBed, sfWaterTop, sfTuft, sfOvercast, sfFall, sfGlass);
