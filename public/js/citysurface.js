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
// A model whose corners have colours (`...C`): that is the tone of its walls, and its fourth number says how warm its windows are,
// from 0 (cool) to 1 (the material's own); over 1.5 the colour is that of a light, and the wall itself is grey.
//
// Its ways for people on foot (the shader MeshBumpSpecGlowCityRoad.fx) have no picture either: the lamps let into both edges
// are worked out from how far along and across the way a dot lies, which its picture's place says;
// lighting.lamps: how strong they are. (Nothing drives there: what has an engine flies.)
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
// (a roof is dull with dust: under a high sun what lies level shines less)
// (and by night, lit from its windows and streets, it is dark; lamps.x: how many windows are lit)
uniform vec4 lamps;
float cityLevel(vec3 n) { return 1.0 - 0.65 * smoothstep(0.85, 0.97, n.z) * smoothstep(0.25, 0.5, normalize(sunDir).z); }
float cityNight(vec3 n) { return 1.0 - 0.6 * smoothstep(0.75, 0.95, n.z) * smoothstep(0.42, 0.68, lamps.x); }
vec3 citySurface(vec3 albedo, vec3 light, vec3 st, vec3 n, vec3 v, float lit, float deep, float far) {
  float rough = clamp(1.0 - st.g + far, 0.03, 1.0), nv = clamp(dot(n, v), 0.0, 1.0);
  float f = st.r + max(0.0, max(st.g, st.r) * 0.92 - st.r) * pow(1.0 - nv, 5.0);
  vec3 own = mix(vec3(1.0), min(albedo * 3.2, vec3(1.25)), st.b);
  return (albedo * light * (1.0 - 0.45 * st.b) * (1.0 - f) + cityMirror(reflect(-v, n), rough, lit * cityLevel(n), deep) * f * own) * cityNight(n);
}
vec3 cityTone(vec4 c) { return c.a > 1.5 ? vec3(0.45) : c.rgb; }
// (a window's own tint is in the picture: cityHue takes it out of its dark glass)
// (what is darker than plain glass there is shade in a room, and stays dimmer)
vec3 cityHue(vec3 base) { float m = max(max(base.r, base.g), max(base.b, 0.004)); return base / m * min(1.0, m * m / 0.0361); }
vec3 cityLight(vec4 c, vec3 own) { return c.a > 1.5 ? c.rgb : mix(vec3(0.79, 0.92, 1.0), own, c.a); }
vec3 cityLamps(vec3 tone, float number, float dist) {
  float from = 1.0 - lamps.x, on = smoothstep(from - 0.03, from + 0.03, number), up = clamp((number - from) / max(lamps.x, 0.05), 0.0, 1.0);
  // (the brightest few are the coolest; and from far off one sees no single window, only how many there are)
  vec3 near = mix(vec3(1.0, 0.9, 0.76), vec3(0.95, 1.03, 1.16), up * up) * on * (0.16 + 0.84 * pow(up, 1.5));
  return tone * mix(near, vec3(number * lamps.x * 0.9), clamp(dist / 9000.0 - 0.35, 0.0, 0.8)) * lamps.y;
}
float sq(float x) { return x * x; }
// A way from above: a line of lamps along both edges and what they light. at: how far along (units) and across (-1 to 1).
// From far off it is one thin even line.
vec3 cityRoad(vec2 at, float dist) {
  float far = clamp(dist / 3000.0, 0.0, 1.0), e = abs(at.y);
  float row = exp(-sq((e - 0.8) / (0.07 + 0.2 * far))), lamp = mix(exp(-sq((fract(at.x / 8.0) - 0.5) * 8.0)), 0.3, far);
  return vec3(1.0, 0.76, 0.46) * (1.7 * row * lamp + 0.13 * exp(-sq((e - 0.7) / 0.45))) * lamps.z;
}
// What the streets throw on the foot of the houses beside them. (The edge of a step gets none: it would be a bright line.)
vec3 cityFoot(vec3 albedo, vec3 n, float z) {
  return albedo * vec3(1.0, 0.68, 0.38) * lamps.z * 1.1 * exp(-max(z, 0.0) / 13.0) * smoothstep(0.8, 3.0, z) * (1.0 - abs(n.z));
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
  if (lit <= 0.0) { return c; }
  let s = max(dot(r, normalize(P.sunDir)), 0.0);
  return c + P.sunColor * lit * pow(s, mix(700.0, 7.0, sqrt(rough))) * mix(5.0, 0.55, sqrt(rough));
}
fn cityLevel(n: vec3f) -> f32 { return 1.0 - 0.65 * smoothstep(0.85, 0.97, n.z) * smoothstep(0.25, 0.5, normalize(P.sunDir).z); }
fn cityNight(n: vec3f) -> f32 { return 1.0 - 0.6 * smoothstep(0.75, 0.95, n.z) * smoothstep(0.42, 0.68, P.lamps.x); }
fn citySurface(albedo: vec3f, light: vec3f, st: vec3f, n: vec3f, v: vec3f, lit: f32, deep: f32, far: f32) -> vec3f {
  let rough = clamp(1.0 - st.g + far, 0.03, 1.0); let nv = clamp(dot(n, v), 0.0, 1.0);
  let f = st.r + max(0.0, max(st.g, st.r) * 0.92 - st.r) * pow(1.0 - nv, 5.0);
  let own = mix(vec3f(1.0), min(albedo * 3.2, vec3f(1.25)), st.b);
  return (albedo * light * (1.0 - 0.45 * st.b) * (1.0 - f) + cityMirror(reflect(-v, n), rough, lit * cityLevel(n), deep) * f * own) * cityNight(n);
}
fn cityTone(c: vec4f) -> vec3f { return select(c.rgb, vec3f(0.45), c.a > 1.5); }
fn cityHue(base: vec3f) -> vec3f { let m = max(max(base.r, base.g), max(base.b, 0.004)); return base / m * min(1.0, m * m / 0.0361); }
fn cityLight(c: vec4f, own: vec3f) -> vec3f { return select(mix(vec3f(0.79, 0.92, 1.0), own, c.a), c.rgb, c.a > 1.5); }
fn cityLamps(tone: vec3f, number: f32, dist: f32) -> vec3f {
  let far = clamp(dist / 9000.0 - 0.35, 0.0, 0.8); let from0 = 1.0 - P.lamps.x;
  if (number < from0 - 0.03 && far <= 0.0) { return vec3f(0.0); }
  let on = smoothstep(from0 - 0.03, from0 + 0.03, number); let up = clamp((number - from0) / max(P.lamps.x, 0.05), 0.0, 1.0);
  let near = mix(vec3f(1.0, 0.9, 0.76), vec3f(0.95, 1.03, 1.16), up * up) * on * (0.16 + 0.84 * pow(up, 1.5));
  return tone * mix(near, vec3f(number * P.lamps.x * 0.9), far) * P.lamps.y;
}
fn sq(x: f32) -> f32 { return x * x; }
fn cityRoad(at: vec2f, dist: f32) -> vec3f {
  let far = clamp(dist / 3000.0, 0.0, 1.0); let e = abs(at.y);
  let row = exp(-sq(abs(e - 0.8) / (0.07 + 0.2 * far))); let lamp = mix(exp(-sq(abs(fract(at.x / 8.0) - 0.5) * 8.0)), 0.3, far);
  return vec3f(1.0, 0.76, 0.46) * (1.7 * row * lamp + 0.13 * exp(-sq(abs(e - 0.7) / 0.45))) * P.lamps.z;
}
// What the streets throw on the foot of the houses beside them. (The edge of a step gets none: it would be a bright line.)
fn cityFoot(albedo: vec3f, n: vec3f, z: f32) -> vec3f {
  if (z < 0.8 || z > 45.0) { return vec3f(0.0); }
  return albedo * vec3f(1.0, 0.68, 0.38) * P.lamps.z * 1.1 * exp(-max(z, 0.0) / 13.0) * smoothstep(0.8, 3.0, z) * (1.0 - abs(n.z));
}`;

// how much rougher a wall looks with the distance: the small shapes in it are lost, and what they mirrored would flicker
export const CITY_FAR = 'min(0.35, distance(at, eye) / 9000.0)';
