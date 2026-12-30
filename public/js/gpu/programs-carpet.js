// The short grass about the eye in WebGPU, the twin of game/sfcarpet.js: change both together.
import { REACH } from '../game/sfcarpet.js';
import { GUST_WGSL } from '../game/sflandstate.js';
import { simple } from './programs.js';

export const sfCarpet = simple({
  name: 'sfCarpet',
  match: m => m.isShaderMaterial && m.name === 'sfCarpet',
  vertex: () => [
    ['blade', 4, 0],
    ['bow', 2, 1]
  ],
  perInstance: [
    ['at', 4, 2],
    ['color', 4, 3],
    ['up', 2, 4]
  ],
  params: [
    ['wind', 'v4'],
    ['high', 'f']
  ],
  code: () => `
struct VIn { @location(0) blade: vec4f, @location(1) bow: vec2f, @location(2) at: vec4f, @location(3) color: vec4f, @location(4) up: vec2f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vWorld: vec3f, @location(1) vColor: vec3f, @location(2) vNormal: vec3f, @location(3) vUp: f32 }
${GUST_WGSL}
@vertex fn vs(i: VIn) -> VOut {
  var o: VOut;
  let size = fract(i.at.w) / 0.7; let rank = floor(i.at.w) / 1000.0; let far = distance(P.cameraPosition, i.at.xyz);
  let keep = 1.0 - smoothstep(${(REACH * 0.3).toFixed(1)}, ${REACH.toFixed(1)}, far); let here = select(0.0, smoothstep(0.0, 0.12, keep - rank), size > 0.0);
  let level = sqrt(1.0 - dot(i.up, i.up));
  let foot = i.at.xyz + vec3f(i.blade.xy, -dot(i.blade.xy, i.up) / level);
  let to = P.cameraPosition - foot; let side = vec2f(-to.y, to.x) / max(length(to.xy), 0.01);
  let h = i.blade.w * D.high * size * here * (0.55 + 0.45 * keep); let gust = gustAt(foot.xy, D.wind);
  let wide = (0.24 + 0.0011 * far) * size * here;
  let lean = i.bow * h + D.wind.xy * h * D.wind.w * (0.25 + 0.9 * gust) + side * h * 0.12 * D.wind.w * sin(D.wind.z * 0.09 + i.at.x + i.at.y * 1.7);
  let bent = min(length(lean) / max(h, 0.001), 0.9);
  var tall = h * sqrt(1.0 - bent * bent * 0.8); tall = mix(min(tall, max(0.5 * to.z, 0.0)), tall, smoothstep(20.0, 80.0, far));
  o.vWorld = foot + vec3f(side * i.blade.z * wide + lean, tall);
  o.vUp = i.blade.w; o.vNormal = vec3f(i.up, level);
  o.vColor = i.color.rgb * i.color.a * (1.0 + 0.35 * gust * min(D.wind.w, 1.0) * i.blade.w);
  o.pos = glDepth(P.proj * P.view * vec4f(o.vWorld, 1.0));
  return o;
}
fn sunlit(wp: vec3f) -> f32 {
  if (P.shadowOn < 0.5) { return 1.0; }
  let p = (P.shadowMatrix * vec4f(wp + vec3f(0.0, 0.0, 2.0), 1.0)).xyz;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) { return 1.0; }
  let e = min(p.xy, 1.0 - p.xy);
  return mix(1.0, mix(max(P.shadowOn - 1.0, 0.0), 1.0, textureSampleCompareLevel(shadowMap, shadowS, p.xy, p.z - 0.0015)), smoothstep(0.0, 0.05, min(e.x, e.y)));
}
@fragment fn fs(i: VOut) -> @location(0) vec4f {
  let n = normalize(i.vNormal); let v = i.vWorld - P.cameraPosition; let far = length(v); let up = dot(n, P.fillDir); let open = sunlit(i.vWorld);
  let soft = (P.ambient + P.fillColor * max(0.0, 0.25 + 0.5 * up + 0.3125 * (1.5 * up * up - 0.5))) * mix(0.62, 1.12, i.vUp);
  let through = pow(max(dot(v / far, P.sunDir), 0.0), 3.0) * 0.5 * i.vUp;
  let c = i.vColor * mix(vec3f(0.66, 0.7, 0.62), vec3f(1.2, 1.18, 1.04), i.vUp) * (soft + P.sunColor * open * (max(dot(n, P.sunDir), 0.0) + through));
  let clear = select(1.0, clamp((P.fogRange.y - far) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  return vec4f(mix(P.fogTint, c, clear), 1.0);
}`
});
