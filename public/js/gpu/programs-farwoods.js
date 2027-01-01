// The far woods of a land battle in WebGPU, the twin of game/sffarwoods.js: change both together.
import { VIEWS } from '../game/farbake.js';
import { PLANT_LIGHT_WGSL, SUNLIT_WGSL, TUFTS_WGSL, roofWgsl } from './plantlight.js';
import { simple } from './programs.js';

const EDGE = 0.004,
  FADES = 0.82,
  COMES = 0.93,
  STAND = 2600; // (sffarwoods.js FAR_WOODS.stand)
const family = simple({
  name: 'sfFarWoods',
  depthFragment: () => true,
  modelView: false,
  match: m => m.isShaderMaterial && m.name === 'sfFarWoods',
  textures: ['colors', 'ways', 'roof', 'cloudMap'],
  vertex: () => [['position', 3, 0]],
  perInstance: [['instanceMatrix', 16, 8]],
  params: [
    ['look', 'v4'],
    ['diffuse', 'c3'],
    ['emissive', 'c3'],
    ['hazeSun', 'c3'],
    ['deep', 'v4'],
    ['cloudAt', 'v4']
  ],
  code: () => `${roofWgsl('D')}
struct VIn { @location(0) position: vec3f, @location(8) im0: vec4f, @location(9) im1: vec4f, @location(10) im2: vec4f, @location(11) im3: vec4f }
struct VOut { @builtin(position) pos: vec4f, @location(0) vOn: vec2f, @location(1) vWorld: vec3f, @location(2) @interpolate(flat) vOwn: vec4f, @location(3) @interpolate(flat) vTurn: vec2f, @location(4) @interpolate(flat) vReach: vec4f, @location(5) @interpolate(flat) vView: vec4f }
struct Seen { vWorld: vec3f, vLeaf: vec4f, vOwn: vec4f, vLit: f32 }
@vertex fn vs(q: VIn) -> VOut {
  var o: VOut; let a = q.im0; var reach = q.im1;
  let foot = a.xyz; let off = distance(P.cameraPosition, foot.xyz);
  let stand = q.im3.zw; let gone = select(smoothstep(${(COMES * STAND).toFixed(1)}, ${STAND.toFixed(1)}, distance(P.cameraPosition, vec3f(foot.xy + stand, foot.z))), 0.0, all(stand == vec2f(0.0)));
  var come = select(1.0, smoothstep(${FADES} * reach.w, ${COMES} * reach.w, off), reach.w > 0.0);
  let there = come; if (reach.x > 150.0) { reach = vec4f(reach.xyz * max(come, 0.01), reach.w); come = 1.0; }
  reach = vec4f(reach.xyz * max(1.0 - gone, 0.01), reach.w);
  let to = P.cameraPosition - foot - vec3f(0.0, 0.0, 0.5 * (reach.y + reach.z)); let far = length(to); let d = to / far;
  let up = asin(clamp(d.z, -1.0, 1.0)); let tilt = clamp((degrees(up) - ${VIEWS.low}.0) / ${VIEWS.step}.0, 0.0, ${VIEWS.tilts - 1}.0); let turn = (atan2(d.y, d.x) - a.w) / 6.2831853;
  o.vView = vec4f(tilt, (turn - floor(turn)) * ${VIEWS.turns}.0, q.im3.x, q.im3.y);
  o.vReach = vec4f(reach.xyz, 0.0); o.vTurn = vec2f(cos(a.w), sin(a.w)); o.vOwn = q.im2;
  let side = normalize(vec3f(-d.y, d.x, 0.0001)); let rise = cross(d, side);
  let level = cos(max(up, 0.0)); let steep = sin(max(up, 0.0)) + 0.2;
  o.vOn = vec2f(q.position.x * 2.0 * reach.x, mix(min(0.0, reach.y) - reach.x * steep, reach.z * min(1.0, level + 0.1) + reach.x * steep, q.position.y + 0.5));
  o.vWorld = foot + side * o.vOn.x + rise * o.vOn.y;
  let at = o.vWorld + (P.cameraPosition - o.vWorld) * min(0.4, 0.8 * reach.x / far) * (2.0 * come - 1.0);
  o.pos = select(vec4f(2.0, 2.0, 2.0, 1.0), glDepth(P.proj * P.view * vec4f(at, 1.0)), there > 0.0 && gone < 1.0);
  return o;
}
${SUNLIT_WGSL}
${TUFTS_WGSL}
@fragment fn fs(q: VOut) -> @location(0) vec4f {
  let dx = dpdx(q.vOn); let dy = dpdy(q.vOn);
  let m = smoothstep(vec2f(0.38), vec2f(0.62), fract(q.vView.xy)); let one = floor(q.vView.xy);
  var t = vec4f(0.0); var way = vec4f(0.0);
  for (var k = 0; k < 4; k++) {
    let far1 = vec2f(f32(k & 1), f32(k >> 1u)); let w2 = mix(1.0 - m, m, far1); let much = w2.x * w2.y; if (much <= 0.0) { continue; }
    let o1 = one + far1; let up0 = radians(${VIEWS.low}.0 + ${VIEWS.step}.0 * o1.x); let low = q.vReach.y * cos(up0) - q.vReach.x * sin(up0); let high = q.vReach.z * cos(up0) + q.vReach.x * sin(up0);
    let on = vec2f(q.vOn.x / q.vReach.x * 0.5 + 0.5, (q.vOn.y - low) / (high - low)); let views = vec2f(${VIEWS.turns}.0, ${VIEWS.tilts}.0); let size = vec2f(0.5 / q.vReach.x, -1.0 / (high - low)) / views;
    if (min(on.x, on.y) < ${EDGE} || max(on.x, on.y) > ${1 - EDGE} || q.vOn.y < -q.vReach.z * (0.02 + 0.06 * sin(up0))) { continue; }
    let at = (vec2f(o1.y % views.x, views.y - 1.0 - o1.x) + vec2f(on.x, 1.0 - on.y)) / views; let layer = i32(q.vView.z + 0.5);
    let c1 = textureSampleGrad(colorsT, colorsS, at, layer, dx * size, dy * size); let has = much * c1.a; if (has <= 0.0) { continue; }
    t += vec4f(c1.rgb, 1.0) * has; way += textureSampleGrad(waysT, waysS, at, layer, dx * size, dy * size) * has;
  }
  let two = 4.0 * m * (1.0 - m); let both = min(1.0, 3.0 * max(two.x, two.y));
  var least = 0.5; if (both > 0.0) { least = mix(0.5, 0.06 + 0.88 * tufts(vec3f(q.vOn.x, 17.0, q.vOn.y)), both); }
  if (t.a < least) { discard; }
  way /= t.a; t = vec4f(t.rgb / t.a, t.a);
  let n0 = way.xyz * 2.0 - 1.0; let n = normalize(vec3f(n0.x * q.vTurn.x - n0.y * q.vTurn.y, n0.x * q.vTurn.y + n0.y * q.vTurn.x, n0.z));
  let far = distance(P.cameraPosition, q.vWorld); let leaf = smoothstep(0.42, 0.58, way.a); let v = (q.vWorld - P.cameraPosition) / far;
  let light = mix(1.0, clamp((way.a - 0.6) / 0.4, 0.0, 1.0), leaf);
  let i = Seen(q.vWorld, vec4f(1.0, light, 0.0, leaf), vec4f(q.vOwn.yzw, max(0.0, q.vOn.y)), select(1.0, clamp((1.24 - 0.24 * dot(v, P.sunDir)) * (0.6 * light + 0.42 * dot(n, P.sunDir)), 0.0, 1.0), q.vView.w > 1.5));
  if (q.vView.w > 0.5 && q.vView.w < 1.5 && leaf > 0.5) {
    let s = dot(n, P.sunDir); let lit = clamp(1.3 * (0.72 * i.vLeaf.y + 0.42 * s), 0.0, 1.0) * sunlit(q.vWorld + n * 2.0 + P.sunDir * q.vReach.x, i.vOwn.w);
    let soft = (P.ambient + P.fillColor * max(0.0, 0.25 + 0.5 * n.z + 0.3125 * (1.5 * n.z * n.z - 0.5))) * (0.22 + 1.05 * i.vLeaf.y);
    let through = pow(max(dot(v, P.sunDir), 0.0), 4.0) * 0.8;
    let c = t.rgb * i.vOwn.rgb * (soft + P.sunColor * lit * (max(0.0, (s + 0.25) / 1.25) + through * vec3f(1.0, 1.1, 0.5)));
    let clear = select(1.0, clamp((P.fogRange.y - far) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
    let to = q.vWorld.xy - P.cameraPosition.xy; let side = clamp(dot(to, P.sunDir.xy) / max(length(to) * length(P.sunDir.xy), 0.0001), 0.0, 1.0);
    return vec4f(mix(P.fogTint + D.hazeSun * side * side * side, c, clear), 1.0);
  }
  var bark = t.rgb;
  let lamp = vec3f(0.0);
  ${PLANT_LIGHT_WGSL}
}`
});
// (its sheets have a layer for each kind of tree)
export const sfFarWoods = {
  ...family,
  code: (...a) => family.code(...a).replace(/var (colors|ways)T: texture_2d<f32>/g, 'var $1T: texture_2d_array<f32>'),
  layout: family.layout.map(e => (e.binding === 0 || e.binding === 2 ? { ...e, texture: { ...e.texture, viewDimension: '2d-array' } } : e))
};
