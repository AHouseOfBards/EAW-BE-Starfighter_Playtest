// The surface of a city's walls and roofs: metal, stone and glass told apart by what they give back of the sky. The third
// picture of such a material (SpecularTexture) says for every dot how much it gives back seen straight on (red), how smooth
// it is (green) and how far it is metal (blue). What it gives back is no picture of the city, only the sky as a blurred
// surface shows it, worked out from the light there is: the haze low down, warm on the sun's side and cool on the other, the
// light all round higher up, the city's own dark below, and the sun, small on glass and a long soft band on rough metal.
// A model asks for it with the shader MeshBumpSpecGlowCity.fx. It reads no picture more than any other wall does.
//
// Its lamps: the fourth channel of the second picture (NormalTexture) is no brightness but a number from 0 to 1 for every
// window: the city lights those with the highest first, as many as the time of day asks for (lighting.lamps: how many of
// them, how strong; game/citylamps.js). So the same walls are nearly dark by day and full of light at night.
//
// Its streets (the shader MeshBumpSpecGlowCityRoad.fx) have no picture either: lamps and traffic are worked out from how far
// along and across the street a dot lies, which its picture's place says; lighting.lamps: their strength, and the way driven.
//
// Both are the same sum, for WebGL and for WebGPU (`P.` there: what is the same for the whole frame, gpu/programs.js).
export const CITY_SHADER = /^(mesh|rskin)bumpspecglowcity(road)?\.fx$/;

export const CITY_GLSL = `
vec3 cityMirror(vec3 r, float rough, float lit, float deep) {
  vec2 way = sunDir.xy / max(length(sunDir.xy), 0.001);
  float side = 0.5 + 0.5 * dot(r.xy, way), soft = 0.08 + 0.5 * rough;
  vec3 low = mix(ambient * 1.05, fogTint * 1.1, mix(0.18, 1.0, side * side)), high = ambient * 1.15;
  vec3 c = mix(low, high, smoothstep(0.0, 0.55 + soft, r.z));
  c = mix(c * 0.2, c, smoothstep(-soft, 0.06 + soft * 0.4, r.z));
  // (down in a street the walls stand before the low sky)
  c *= 1.0 - 0.8 * clamp(deep * 3.0, 0.0, 1.0) * (1.0 - smoothstep(0.1, 0.75, r.z));
  c = mix(c, deepHaze.rgb * 1.6 + deepShade.rgb * 0.25, deep);
  float s = max(dot(r, normalize(sunDir)), 0.0);
  return c + sunColor * lit * pow(s, mix(700.0, 7.0, sqrt(rough))) * mix(5.0, 0.55, sqrt(rough));
}
vec3 citySurface(vec3 albedo, vec3 light, vec3 st, vec3 n, vec3 v, float lit, float deep, float far) {
  float rough = clamp(1.0 - st.g + far, 0.03, 1.0), nv = clamp(dot(n, v), 0.0, 1.0);
  float f = st.r + max(0.0, max(st.g, st.r) * 0.92 - st.r) * pow(1.0 - nv, 5.0);
  vec3 own = mix(vec3(1.0), min(albedo * 3.2, vec3(1.25)), st.b);
  return albedo * light * (1.0 - 0.45 * st.b) * (1.0 - f) + cityMirror(reflect(-v, n), rough, lit, deep) * f * own;
}
uniform vec4 lamps;
vec3 cityLamps(vec3 tone, float number, float dist) {
  float from = 1.0 - lamps.x, on = smoothstep(from - 0.03, from + 0.03, number), up = clamp((number - from) / max(lamps.x, 0.05), 0.0, 1.0);
  // (the brightest few are the coolest; and from far off one sees no single window, only how many there are)
  vec3 near = mix(vec3(1.0, 0.9, 0.76), vec3(0.95, 1.03, 1.16), up * up) * on * (0.4 + 0.6 * up);
  return tone * mix(near, vec3(number * lamps.x * 0.9), clamp(dist / 9000.0 - 0.35, 0.0, 0.8)) * lamps.y;
}
float sq(float x) { return x * x; }
// A street from above: a line of lamps along both edges and what they light, and between them the traffic, white one way
// and red the other. at: how far along (units) and across (-1 to 1). From far off it is one thin even line.
vec3 cityRoad(vec2 at, float dist) {
  float far = clamp(dist / 3000.0, 0.0, 1.0), e = abs(at.y), side = sign(at.y);
  float row = exp(-sq((e - 0.8) / (0.07 + 0.2 * far))), lamp = mix(exp(-sq((fract(at.x / 8.0) - 0.5) * 8.0)), 0.3, far);
  float s = (at.x - side * lamps.w) / 16.0, k = mod(floor(s), 25.0), there = step(0.5, fract(sin(k * 12.9898 + side * 3.7) * 43758.5));
  float car = mix(there * exp(-sq((fract(s) - 0.5) * 11.0)), 0.09, far) * exp(-sq((e - 0.36) / 0.13));
  vec3 c = vec3(1.0, 0.76, 0.46) * (1.7 * row * lamp + 0.13 * exp(-sq((e - 0.7) / 0.45)));
  return (c + mix(vec3(1.0, 0.92, 0.8), vec3(1.0, 0.26, 0.16), step(0.0, side)) * car * 1.6) * lamps.z;
}
// What the streets throw on the foot of the houses beside them.
vec3 cityFoot(vec3 albedo, vec3 n, float z) {
  return albedo * vec3(1.0, 0.68, 0.38) * lamps.z * 1.1 * exp(-max(z, 0.0) / 13.0) * step(-0.5, z) * (1.0 - abs(n.z));
}`;

export const CITY_WGSL = `
fn cityMirror(r: vec3f, rough: f32, lit: f32, deep: f32) -> vec3f {
  let way = P.sunDir.xy / max(length(P.sunDir.xy), 0.001);
  let side = 0.5 + 0.5 * dot(r.xy, way); let soft = 0.08 + 0.5 * rough;
  let low = mix(P.ambient * 1.05, P.fogTint * 1.1, mix(0.18, 1.0, side * side)); let high = P.ambient * 1.15;
  var c = mix(low, high, smoothstep(0.0, 0.55 + soft, r.z));
  c = mix(c * 0.2, c, smoothstep(-soft, 0.06 + soft * 0.4, r.z));
  c *= 1.0 - 0.8 * clamp(deep * 3.0, 0.0, 1.0) * (1.0 - smoothstep(0.1, 0.75, r.z));
  c = mix(c, P.deepHaze.rgb * 1.6 + P.deepShade.rgb * 0.25, deep);
  let s = max(dot(r, normalize(P.sunDir)), 0.0);
  return c + P.sunColor * lit * pow(s, mix(700.0, 7.0, sqrt(rough))) * mix(5.0, 0.55, sqrt(rough));
}
fn citySurface(albedo: vec3f, light: vec3f, st: vec3f, n: vec3f, v: vec3f, lit: f32, deep: f32, far: f32) -> vec3f {
  let rough = clamp(1.0 - st.g + far, 0.03, 1.0); let nv = clamp(dot(n, v), 0.0, 1.0);
  let f = st.r + max(0.0, max(st.g, st.r) * 0.92 - st.r) * pow(1.0 - nv, 5.0);
  let own = mix(vec3f(1.0), min(albedo * 3.2, vec3f(1.25)), st.b);
  return albedo * light * (1.0 - 0.45 * st.b) * (1.0 - f) + cityMirror(reflect(-v, n), rough, lit, deep) * f * own;
}
fn cityLamps(tone: vec3f, number: f32, dist: f32) -> vec3f {
  let from0 = 1.0 - P.lamps.x; let on = smoothstep(from0 - 0.03, from0 + 0.03, number); let up = clamp((number - from0) / max(P.lamps.x, 0.05), 0.0, 1.0);
  let near = mix(vec3f(1.0, 0.9, 0.76), vec3f(0.95, 1.03, 1.16), up * up) * on * (0.4 + 0.6 * up);
  return tone * mix(near, vec3f(number * P.lamps.x * 0.9), clamp(dist / 9000.0 - 0.35, 0.0, 0.8)) * P.lamps.y;
}
fn sq(x: f32) -> f32 { return x * x; }
// A street from above: a line of lamps along both edges and what they light, and between them the traffic, white one way
// and red the other. at: how far along (units) and across (-1 to 1). From far off it is one thin even line.
fn cityRoad(at: vec2f, dist: f32) -> vec3f {
  let far = clamp(dist / 3000.0, 0.0, 1.0); let e = abs(at.y); let side = sign(at.y);
  let row = exp(-sq(abs(e - 0.8) / (0.07 + 0.2 * far))); let lamp = mix(exp(-sq(abs(fract(at.x / 8.0) - 0.5) * 8.0)), 0.3, far);
  let s = (at.x - side * P.lamps.w) / 16.0; let k = floor(s) - 25.0 * floor(floor(s) / 25.0); let there = step(0.5, fract(sin(k * 12.9898 + side * 3.7) * 43758.5));
  let car = mix(there * exp(-sq(abs(fract(s) - 0.5) * 11.0)), 0.09, far) * exp(-sq(abs(e - 0.36) / 0.13));
  let c = vec3f(1.0, 0.76, 0.46) * (1.7 * row * lamp + 0.13 * exp(-sq(abs(e - 0.7) / 0.45)));
  return (c + mix(vec3f(1.0, 0.92, 0.8), vec3f(1.0, 0.26, 0.16), step(0.0, side)) * car * 1.6) * P.lamps.z;
}
// What the streets throw on the foot of the houses beside them.
fn cityFoot(albedo: vec3f, n: vec3f, z: f32) -> vec3f {
  return albedo * vec3f(1.0, 0.68, 0.38) * P.lamps.z * 1.1 * exp(-max(z, 0.0) / 13.0) * step(-0.5, z) * (1.0 - abs(n.z));
}`;

// how much rougher a wall looks with the distance: the small shapes in it are lost, and what they mirrored would flicker
export const CITY_FAR = 'min(0.35, distance(at, eye) / 9000.0)';
