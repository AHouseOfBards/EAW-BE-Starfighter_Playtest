// game/sfhaze.js LandHaze: the haze over land by distance and height, laid over what is drawn already.
import { simple } from './programs.js';

export const sfHaze = simple({
  name: 'sfHaze',
  match: m => m.isShaderMaterial && m.name === 'sfHaze',
  vertex: () => [['position', 3, 0]],
  soft: true,
  params: [
    ...['right', 'up', 'ahead', 'air'].map(k => [k, 'v4']),
    ['tint', 'c3'],
    ['hazeSun', 'c3']
  ],
  code: () => `
struct VOut { @builtin(position) pos: vec4f, @location(0) vAt: vec2f }
@vertex fn vs(@location(0) position: vec3f) -> VOut { var o: VOut; o.vAt = position.xy; o.pos = glScreen(vec4f(position.xy, 0.0, 1.0)); return o; }
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let d = textureLoad(sceneD, min(vec2i(v.pos.xy), vec2i(textureDimensions(sceneD)) - 1), 0).r;
  // (the sky has a haze of its own)
  if (P.soft < 0.5 || d <= 0.0 || d >= 1.0) { discard; }
  let solid = select(P.proj[3][2] / (d * 2.0 - 1.0 + P.proj[2][2]), P.revNear / d, P.revNear > 0.0);
  let ray = (D.ahead.xyz + D.right.xyz * v.vAt.x + D.up.xyz * v.vAt.y) * solid;
  // how much of it lies on the way there, from the height of the view to the height of what is seen
  let a = max(P.cameraPosition.z - D.air.x, 0.0) * D.air.y; let b = max(P.cameraPosition.z + ray.z - D.air.x, 0.0) * D.air.y; let k = b - a;
  let thick = select((exp(-a) - exp(-b)) / k, exp(-0.5 * (a + b)), abs(k) < 0.01);
  let hid = D.air.w * (1.0 - exp(-length(ray) * D.air.z * thick));
  if (hid < 0.004) { discard; }
  // (it goes over into the colour of the horizon as the plain haze takes what is there, or all behind that stood as a strip of
  // another colour under the sky; and a grain too fine to see, or it lay in steps)
  let gone = clamp((length(ray) - P.fogRange.x) / max(P.fogRange.y - P.fogRange.x, 1.0), 0.0, 1.0);
  let side = clamp(dot(ray.xy, P.sunDir.xy) / max(length(ray.xy) * length(P.sunDir.xy), 0.0001), 0.0, 1.0);
  let c = mix(D.tint, P.fogTint + D.hazeSun * side * side * side, select(0.0, gone, P.fogRange.y > 0.0));
  return vec4f(c + (fract(sin(dot(v.pos.xy, vec2f(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0 / hid, hid);
}`
});
