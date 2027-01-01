// The leaves of a crown in WebGPU, the twin of game/sfcrown.js: change both together.
import { COMES, FADES, SWAPS } from '../game/sflandplant.js';
import { TUFTS_WGSL } from './plantlight.js';
import { swaying } from './swaying.js';

export const sfCrown = swaying({
  name: 'sfCrown',
  depthFragment: () => true,
  modelView: false,
  match: m => m.isShaderMaterial && m.name === 'sfCrown',
  textures: ['map'],
  vertex: () => [
    ['position', 3, 0],
    ['normal', 3, 1],
    ['uv', 2, 2],
    ['middle', 4, 3],
    ['light', 4, 6]
  ],
  perInstance: [
    ['instanceMatrix', 16, 8],
    ['own', 4, 4],
    ['seen', 1, 5]
  ],
  params: [
    ['look', 'v4'],
    ['hazeSun', 'c3']
  ],
  code: () => `
struct VIn { @location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f, @location(3) middle: vec4f, @location(4) own: vec4f, @location(5) seen: f32, @location(6) light: vec4f, @location(8) im0: vec4f, @location(9) im1: vec4f, @location(10) im2: vec4f, @location(11) im3: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vUv: vec2f, @location(1) vNormal: vec3f, @location(2) vWorld: vec3f, @location(3) vOwn: vec3f, @location(4) vLit: vec4f }
fn unlike(p: vec3f, one: f32, half_: f32) -> vec4f {
  let q = p / half_ * 2.6 + one * vec3f(41.0, 67.0, 53.0); let s = sin(q.yzx + 0.7 * sin(q.zxy * 1.3));
  return vec4f(s * vec3f(0.24, 0.24, 0.16) * half_, smoothstep(-0.82, -0.62, sin(q.x * 1.1 + 1.7) * sin(q.y * 1.2) + 0.5 * sin(q.z * 1.4 + 0.6)));
}
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let im = mat4x4f(i.im0, i.im1, i.im2, i.im3); let foot = i.im3.xyz; let size = length(i.im0.xyz);
  let ends = i.seen >= ${SWAPS}.0; let until = select(i.seen, i.seen - ${4 * SWAPS}.0, ends);
  let gone = select(0.0, smoothstep(${FADES} * until, until, distance(P.cameraPosition, foot.xyz)), until > 0.0);
  let k = select(1.0 - gone, step(gone, 0.999), ends);
  let keep = clamp(pow(D.look.y / max(distance(P.cameraPosition, foot), 1.0), 0.9), 0.1, 1.0); let rank = floor(i.middle.w) / 1024.0; let phase = fract(i.middle.w);
  let wide = min(2.4, inverseSqrt(keep)) * (1.0 - smoothstep(0.8 * keep, keep, rank * 0.999));
  let other = unlike(i.middle.xyz, i.own.x, D.look.w);
  let at0 = (im * vec4f(i.middle.xyz + other.xyz + (i.position - i.middle.xyz) * wide * other.w, 1.0)).xyz; var at = mix(foot, at0, k);
  let h = max(0.0, at.z - foot.z); let out = min(1.0, length(i.middle.xy) / D.look.w);
  at += swayed(mix(foot.xy, at.xy, D.look.z), h, i.own.x, 1.0, D.look.z * (0.2 + 0.8 * out));
  at.z += out * (0.25 + 0.75 * S.wind.z) * min(size, 2.0) * 0.5 * sin(S.wind.w * (2.3 + phase) + (phase + i.own.x) * 6.283);
  let sun = vec3f(dot(i.im0.xyz, P.sunDir), dot(i.im1.xyz, P.sunDir), dot(i.im2.xyz, P.sunDir)) / size;
  o.vLit = vec4f(clamp(1.3 * (i.light.w + dot(i.light.xyz, sun)), 0.0, 1.0), clamp(i.light.w + 0.5 * i.light.z, 0.0, 1.0), size * D.look.w, select(0.0, smoothstep(${COMES} * until, until, distance(P.cameraPosition, foot.xyz)), ends));
  o.vUv = i.uv; o.vWorld = at; o.vOwn = i.own.yzw * (0.8 + 0.4 * phase); o.vNormal = (im * vec4f(i.normal, 0.0)).xyz / size;
  o.pos = glDepth(P.proj * P.view * vec4f(at, 1.0));
  return o;
}
fn sunlit(wp: vec3f) -> f32 {
  if (P.shadowOn < 0.5) { return 1.0; }
  let p = (P.shadowMatrix * vec4f(wp, 1.0)).xyz;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) { return 1.0; }
  let e = min(p.xy, 1.0 - p.xy);
  return mix(1.0, mix(max(P.shadowOn - 1.0, 0.0), 1.0, textureSampleCompareLevel(shadowMap, shadowS, p.xy, p.z - 0.0022)), smoothstep(0.0, 0.05, min(e.x, e.y)));
}
${TUFTS_WGSL}
@fragment fn fs(i: VOut) -> @location(0) vec4f {
  let t = textureSample(mapT, mapS, i.vUv);
  if (i.vLit.w > tufts(i.vWorld)) { discard; }
  let to = i.vWorld - P.cameraPosition; let far = length(to); let v = to / far;
  let turned = abs(dot(normalize(cross(dpdx(i.vWorld), dpdy(i.vWorld))), v)); let off = smoothstep(350.0, 900.0, far);
  let board = 1.0 - smoothstep(mix(0.1, 0.02, off), mix(0.2, 0.06, off), turned);
  let to0 = S.watch.xyz - P.cameraPosition; let along = clamp(dot(to, to0) / max(dot(to0, to0), 1.0), 0.0, 1.0); let wide = mix(16.0, S.watch.w, along);
  let hides = select(0.0, 1.0 - smoothstep(0.7 * wide, 1.3 * wide, distance(i.vWorld, P.cameraPosition + to0 * along)), S.watch.w > 0.0);
  if (t.a <= mix(D.look.x * (1.0 - 0.3 * off), 1.01, max(hides, board))) { discard; }
  let n = normalize(i.vNormal); let s = dot(n, P.sunDir); let up = n.z;
  let lit = i.vLit.x * sunlit(i.vWorld + n * 2.0 + P.sunDir * i.vLit.z);
  let soft = (P.ambient + P.fillColor * max(0.0, 0.25 + 0.5 * up + 0.3125 * (1.5 * up * up - 0.5))) * (0.22 + 1.05 * i.vLit.y);
  let through = pow(max(dot(v, P.sunDir), 0.0), 4.0) * 0.8;
  var c = t.rgb * i.vOwn * (soft + P.sunColor * lit * (max(0.0, (s + 0.25) / 1.25) + through * vec3f(1.0, 1.1, 0.5)));
  let clear = select(1.0, clamp((P.fogRange.y - far) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  let side = clamp(dot(to.xy, P.sunDir.xy) / max(length(to.xy) * length(P.sunDir.xy), 0.0001), 0.0, 1.0);
  return vec4f(mix(P.fogTint + D.hazeSun * side * side * side, c, clear), 1.0);
}`
});
