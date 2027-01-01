// Haze and shade that change with the height, from the <Depths> of a battle over land: warm above the roofs of a city, say,
// and cold in the streets far below. The shaders of the ground, of what stands on it and of craft read it (model.js,
// d3d9/material.js, terrain.js, groundmaterials.js, and gpu/programs.js for WebGPU); without a row nothing changes.
//
//   <Depths From="0" To="-600" Haze="0.05 0.14 0.16" Shade="0.1 0.22 0.25" />

import { colorOf } from './effectrows.js';

const BRIGHTEST = 4; // times white

// { from, to, haze, shade } of a <Depths>, or null without one that says anything.
export function readDepths(node, warn = text => console.warn(text)) {
  if (!node) return null;
  const from = parseFloat(node.attrs.From),
    to = parseFloat(node.attrs.To),
    haze = colorOf(node.attrs.Haze, BRIGHTEST),
    shade = colorOf(node.attrs.Shade, BRIGHTEST);
  if (!(from > to && Number.isFinite(from - to))) warn('Depths: From has to be higher than To');
  else if (!haze && !shade) warn('Depths: it needs a Haze or a Shade of three numbers');
  else return { from, to, haze, shade };
  return null;
}

// depths: from readDepths, or null for the same haze and shade at every height. lighting: model.js
// throughAir: the haze of the depths counts only as far as the way from the eye goes through them (the city of the
// Starfighter modes, sflandview.js): from high over the roofs the bottom of a city lies in the pale air above it for the
// most part, and was a black hole there.
export function setDepths(lighting, depths, throughAir = false) {
  const { from = 0, to = 0, haze = null, shade = null } = depths || {};
  lighting.depths.value.set(from, depths ? 1 / (from - to) : 0, throughAir ? 1 : 0);
  lighting.deepHaze.value.set(...(haze || [0, 0, 0]), haze ? 1 : 0);
  lighting.deepShade.value.set(...(shade || [0, 0, 0]), shade ? 1 : 0);
}

// hazeAt: the colour of the haze at a place. shadeShare: how far the light all round, all but that of the sun, has gone
// over into deepShade there. hazeShare: how much of the haze is that of the depths. Surfaces with a shader of a mod leave
// both out through the air (modHazeAt, modShadeShare). The second is its twin for WebGPU.
export const DEPTHS_GLSL = `
uniform vec3 depths; uniform vec4 deepHaze, deepShade;
float deepAt(vec3 place) { return clamp((depths.x - place.z) * depths.y, 0.0, 1.0); }
float deepAir(vec3 place) { return deepAt(place) * min(1.0, (depths.x - place.z) / max(1.0, max(cameraPosition.z, depths.x) - place.z)); }
float hazeShare(vec3 place) { return deepHaze.a * (depths.z > 0.5 ? smoothstep(0.0, 0.75, deepAir(place)) : deepAt(place)); }
vec3 hazeAt(vec3 place) { return mix(fogTint, deepHaze.rgb, hazeShare(place)); }
float shadeShare(vec3 place) { return deepShade.a * deepAt(place); }
vec3 modHazeAt(vec3 place) { return depths.z > 0.5 ? fogTint : hazeAt(place); }
float modShadeShare(vec3 place) { return depths.z > 0.5 ? 0.0 : shadeShare(place); }`;
export const DEPTHS_WGSL = `
fn deepAt(place: vec3f) -> f32 { return clamp((P.depths.x - place.z) * P.depths.y, 0.0, 1.0); }
fn deepAir(place: vec3f) -> f32 { return deepAt(place) * min(1.0, (P.depths.x - place.z) / max(1.0, max(P.cameraPosition.z, P.depths.x) - place.z)); }
fn hazeShare(place: vec3f) -> f32 { return P.deepHaze.a * select(deepAt(place), smoothstep(0.0, 0.75, deepAir(place)), P.depths.z > 0.5); }
fn hazeAt(place: vec3f) -> vec3f { return mix(P.fogTint, P.deepHaze.rgb, hazeShare(place)); }
fn shadeShare(place: vec3f) -> f32 { return P.deepShade.a * deepAt(place); }
fn modHazeAt(place: vec3f) -> vec3f { return select(hazeAt(place), P.fogTint, P.depths.z > 0.5); }
fn modShadeShare(place: vec3f) -> f32 { return select(shadeShare(place), 0.0, P.depths.z > 0.5); }`;

// Up to four layers of mist that lie level over the whole map, each at its own height: over the roofs of a city, say, in
// its canyons, and between the levels under them. A layer is thickest at its height and thins out up and down; how much of
// it a line of sight goes through is worked out exactly, so it neither swims nor ends in a line from any height, also from
// within. layers: [{ at (height), wide (how far up and down it is still a third as thick), thick (at its height, a unit),
// tint, warm (how much of the haze's light toward the sun it takes, 0 to 1) }], or null for none. lighting: model.js
export function setMist(lighting, layers) {
  const four = [0, 1, 2, 3].map(i => layers?.[i]),
    all = key => four.map(l => l?.[key] ?? 0);
  lighting.mistAt.value.set(...all('at'));
  lighting.mistWide.value.set(...four.map(l => l?.wide || 1));
  lighting.mistThick.value.set(...all('thick'));
  lighting.mistTint.value.fromArray(four.flatMap(l => [...(l?.tint || [0, 0, 0]), l?.warm || 0]));
}

// inMist: the colour c of what lies at a place, as it is seen through the mist before it. It lies in patches, large ones,
// thick where the next layer is thin. (WebGPU: MIST_WGSL, the same sum.)
export const MIST_GLSL = `
uniform vec4 mistAt, mistWide, mistThick; uniform mat4 mistTint;
vec3 inMist(vec3 c, vec3 at, vec3 eye, vec2 sun, vec3 warm) {
  if (dot(mistThick, vec4(1.0)) <= 0.0) return c;
  vec3 way = at - eye;
  float up = abs(way.z) < 1.0 ? 1.0 : way.z;
  vec4 a = (vec4(eye.z) - mistAt) / mistWide, b = a + up / mistWide;
  float patches = 0.6 * sin(at.x / 900.0 + 1.3 * sin(at.y / 1300.0)) * sin(at.y / 760.0 + 1.1 * sin(at.x / 1050.0));
  vec4 t = mistThick * mistWide * (b * inversesqrt(1.0 + b * b) - a * inversesqrt(1.0 + a * a)) * (length(way) / up) * (1.0 + patches * vec4(1.0, -1.0, 1.0, -1.0));
  float all = dot(t, vec4(1.0));
  vec4 m = mistTint * t / max(all, 1e-5);
  float side = clamp(dot(way.xy, sun) / max(length(way.xy) * length(sun), 0.0001), 0.0, 1.0);
  return mix(c, m.rgb + warm * m.a * side * side * side, 1.0 - exp(-all));
}`;

export const MIST_WGSL = `
fn inMist(c: vec3f, at: vec3f) -> vec3f {
  if (dot(P.mistThick, vec4f(1.0)) <= 0.0) { return c; }
  let way = at - P.cameraPosition; let up = select(way.z, 1.0, abs(way.z) < 1.0);
  let a = (vec4f(P.cameraPosition.z) - P.mistAt) / P.mistWide; let b = a + up / P.mistWide;
  let patches = 0.6 * sin(at.x / 900.0 + 1.3 * sin(at.y / 1300.0)) * sin(at.y / 760.0 + 1.1 * sin(at.x / 1050.0));
  let t = P.mistThick * P.mistWide * (b * inverseSqrt(1.0 + b * b) - a * inverseSqrt(1.0 + a * a)) * (length(way) / up) * (1.0 + patches * vec4f(1.0, -1.0, 1.0, -1.0));
  let all = dot(t, vec4f(1.0));
  let m = P.mistTint * t / max(all, 1e-5);
  let side = clamp(dot(way.xy, P.sunDir.xy) / max(length(way.xy) * length(P.sunDir.xy), 0.0001), 0.0, 1.0);
  return mix(c, m.rgb + P.hazeWarm.rgb * m.a * side * side * side, 1.0 - exp(-all));
}`;
