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
// What tells its houses apart from far off is worked out from the place too, and costs no picture (cityWear): each quarter
// is a little warmer or colder and each stretch of houses lighter or darker, rain has run down the walls, roofs have been
// mended. Every pane hangs a little askew (cityPane), by its number, so that a front of glass does not mirror as one sheet, and
// what a smooth surface mirrors has clouds and a line of roofs in it. Deep down, lamps out of sight light patches of wall (cityDeep).
//
// Both are the same sum, for WebGL and for WebGPU (`P.` there: what is the same for the whole frame, gpu/programs.js).
export const CITY_SHADER = /^(mesh|rskin)bumpspecglowcity(road)?\.fx$/;

export const CITY_GLSL = `
uniform vec4 lamps; uniform sampler2D cityGrain;
float sq(float x) { return x * x; }
vec4 cityGrainAt(vec2 at) { return textureLod(cityGrain, at, 0.0); }
float cityHash(vec2 cell) { return cityGrainAt((floor(cell) + 0.5) / 256.0).b; }
float cityNoise(vec2 p) { return cityGrainAt(p / 32.0).r; }
// (n: of the face itself, without its relief)
vec3 cityWear(vec3 a, vec3 n, vec3 at, float dist) {
  vec4 wide = cityGrainAt(at.xy / 6080.0);
  float house = smoothstep(0.22, 0.78, wide.r), quarter = smoothstep(0.25, 0.75, wide.a);
  vec3 c = max(mix(vec3(dot(a, vec3(0.3, 0.59, 0.11))), a, 1.45), vec3(0.0)) * mix(0.76, 1.26, house) * mix(vec3(1.08, 0.99, 0.88), vec3(0.9, 1.0, 1.11), quarter);
  float near = 1.0 - smoothstep(500.0, 2600.0, dist);
  if (abs(n.z) < 0.6) {
    // (a storey ends in another panel every few steps along, a little lighter, darker or of another age; and what has run down)
    float along = abs(n.x) > abs(n.y) ? at.y : at.x, row = floor(at.z / 19.6);
    vec4 run = cityGrainAt(vec2(along * 0.0049, at.z * 0.00034 + quarter));
    float panel = cityHash(vec2(along / 46.0 + row * 0.37, row));
    return c * mix(1.2, 0.76, smoothstep(0.3, 0.85, mix(run.r, mix(run.r, run.g, 0.5), near))) * (0.8 + 0.4 * mix(panel, 0.5, smoothstep(1800.0, 5000.0, dist)));
  }
  // (the lowest floor of all is a grating, closed with plates in many places)
  if (at.z < -1040.0 && n.z > 0.6) {
    vec2 i = at.xy / vec2(74.0, 52.0), w = abs(fract(i) - 0.5);
    float shut = cityHash(i), worn = cityGrainAt(at.xy / 700.0).g;
    if (shut > 0.42) { c = mix(vec3(0.15, 0.14, 0.13), vec3(0.24, 0.21, 0.18), fract(shut * 7.0)) * (0.7 + 0.6 * worn) * (1.0 - 0.6 * step(0.48, max(w.x, w.y))); }
    return c * (0.6 + 0.7 * wide.g);
  }
  vec4 mend = cityGrainAt(at.xy / 1376.0);
  return c * mix(0.72, 1.26, smoothstep(0.25, 0.75, mix(mend.r, mix(mend.r, mend.g, 0.5), near)));
}
// (what faces down sees only the city: less light, and by day the warm light the roofs and walls throw back)
vec3 cityForm(vec3 light, vec3 n) { return light * mix(vec3(0.62, 0.56, 0.5), vec3(1.0), smoothstep(-0.7, 0.35, n.z)); }
vec3 cityPane(vec3 n, float number, float dist) {
  if (number < 0.02 || dist > 1800.0) { return n; }
  float k = floor(number * 61.0);
  return normalize(n + (fract(k * vec3(0.618, 0.755, 0.57)) - 0.5) * 0.09 * (1.0 - dist / 1800.0));
}
vec3 cityDeep(vec3 a, vec3 n, vec3 at, float deep) {
  if (deep < 0.15) { return vec3(0.0); }
  vec2 q = abs(n.z) < 0.6 ? vec2((abs(n.x) > abs(n.y) ? at.y : at.x) / 120.0, at.z / 85.0) : at.xy / 130.0;
  float pool = smoothstep(0.5, 0.95, cityNoise(q)), kind = cityGrainAt(at.xy / 7200.0 + 0.3).a;
  return a * mix(vec3(1.0, 0.68, 0.4), vec3(0.52, 0.8, 0.9), smoothstep(0.4, 0.64, kind)) * pool * smoothstep(0.15, 0.6, deep) * mix(0.42, 0.75, smoothstep(0.1, 0.4, lamps.x));
}
// A tunnel's own wall, floor and ceiling (game/sflandinside.js). p: how far along, to the side (-1 to 1) and up (0 to 1).
// How much light its lamps, in both walls under the ceiling, throw there: they burn at every time of day.
vec3 cityInsideLight(vec3 p, vec3 n) {
  vec3 tint = mix(vec3(1.0, 0.66, 0.36), vec3(0.62, 0.86, 1.0), smoothstep(0.55, 0.7, cityNoise(vec2(p.x / 420.0, 9.0))));
  float side = abs(p.y), ring = 0.72 + 0.28 * cos(p.x * 0.098175);
  float wall = (0.16 + 0.95 * exp(-3.2 * abs(0.88 - p.z))) * ring, level = n.z > 0.0 ? 0.3 + 0.3 * side * side : 0.13 + 0.6 * sq(side * side);
  return tint * mix(wall, level, smoothstep(0.5, 0.8, abs(n.z))) * 2.1 + vec3(0.09, 0.1, 0.11);
}
vec3 cityInsideAir(float x) { return mix(vec3(0.12, 0.08, 0.05), vec3(0.06, 0.09, 0.11), smoothstep(0.55, 0.7, cityNoise(vec2(x / 420.0, 9.0)))); }
// What it is made of: cast rings with a joint every 32 units, pipes along the walls, and soot, wet and wear.
vec3 cityInside(vec3 p, vec3 n) {
  float x = fract(p.x / 32.0), joint = smoothstep(0.0, 0.022, min(x, 1.0 - x)), side = p.y > 0.0 ? 31.0 : 3.0;
  float age = cityHash(vec2(floor(p.x / 32.0), side)), stain = cityNoise(vec2(p.x * 0.09, p.z * 2.6 + side)), fine = cityNoise(vec2(p.x * 0.9, (abs(n.z) < 0.6 ? p.z * 60.0 : p.y * 45.0)));
  vec3 c = mix(vec3(0.33, 0.315, 0.29), vec3(0.27, 0.29, 0.31), age) * (0.72 + 0.3 * age) * (0.78 + 0.34 * fine);
  if (abs(n.z) < 0.6) {
    // (three pipes, a kerb, and what has run down from the joints)
    float pipe = fract((p.z - 0.62) * 25.0), on = step(0.62, p.z) * step(p.z, 0.74);
    c *= 1.0 - 0.5 * smoothstep(0.35, 0.8, stain) * (1.0 - 0.5 * p.z);
    c = mix(c, vec3(0.3, 0.2, 0.14) * (0.25 + 1.5 * pipe * (1.0 - pipe) * 2.0), on);
    c *= mix(0.55, 1.0, smoothstep(0.1, 0.13, p.z)) * mix(0.5, 1.0, joint);
    float plate = step(0.2, p.z) * step(p.z, 0.56) * step(0.62, cityHash(vec2(floor(p.x / 32.0), side + 2.0))) * step(0.16, x) * step(x, 0.84);
    float slat = smoothstep(0.2, 0.5, abs(fract(p.z * 36.0) - 0.5) * 2.0);
    return mix(c, vec3(0.13, 0.135, 0.14) * (0.35 + 0.9 * slat), plate);
  }
  if (n.z < 0.0) { return c * mix(0.35, 0.8, abs(p.y)) * mix(0.3, 1.0, smoothstep(0.1, 0.16, min(x, 1.0 - x))); }
  // (the floor: worn in the middle, a drain along each side)
  float drain = 1.0 - smoothstep(0.012, 0.03, abs(abs(p.y) - 0.86));
  return c * mix(1.05, 0.6, smoothstep(0.4, 0.8, stain)) * mix(0.55, 1.0, joint) * (1.0 - 0.75 * drain);
}
// (by night the moon is no lamp: it lights roofs, and hardly the walls down in a street)
float citySun(vec3 at) { return 1.0 - smoothstep(0.42, 0.68, lamps.x) * (0.55 + 0.35 * (1.0 - smoothstep(-160.0, 20.0, at.z))); }
vec3 cityMirror(vec3 r, float rough, float lit, float deep) {
  vec2 way = sunDir.xy / max(length(sunDir.xy), 0.001);
  float side = 0.5 + 0.5 * dot(r.xy, way), soft = 0.08 + 0.5 * rough;
  vec3 low = mix(ambient * 1.05, fogTint * 1.1, mix(0.18, 1.0, side * side)), high = ambient * 1.15;
  vec3 c = mix(low, high, smoothstep(0.0, 0.55 + soft, r.z));
  c = mix(c * 0.2, c, smoothstep(-soft, 0.06 + soft * 0.4, r.z));
  // (down in a street the walls stand before the low sky)
  c *= 1.0 - 0.8 * clamp(deep * 3.0, 0.0, 1.0) * (1.0 - smoothstep(0.1, 0.75, r.z));
  c = mix(c, deepHaze.rgb * 1.6 + deepShade.rgb * 0.25, deep);
  if (rough < 0.42) {
    // (a smooth one: roofs before the low sky, and the clouds over them)
    float clear = 1.0 - smoothstep(0.18, 0.42, rough), wide = max(length(r.xy), 0.001);
    float roofs = 0.05 + 0.3 * sq(cityHash(floor(vec2(r.x, r.y) / wide * 9.0 + 40.0))) + 0.1 * cityHash(floor(vec2(r.y, r.x) / wide * 23.0 + 70.0));
    float cloud = smoothstep(0.42, 0.78, cityNoise(r.xy / (max(r.z, 0.0) + 0.22) * 1.7 + 30.0)) * smoothstep(0.05, 0.3, r.z) * (1.0 - deep);
    c = mix(c, c * 1.12 + sunColor * 0.32 + ambient * 0.06, cloud * clear);
    c *= 1.0 - 0.62 * clear * (1.0 - smoothstep(roofs - 0.012, roofs + 0.012, r.z)) * smoothstep(-0.3, 0.0, r.z);
  }
  float s = max(dot(r, normalize(sunDir)), 0.0);
  return c + sunColor * lit * pow(s, mix(700.0, 7.0, sqrt(rough))) * mix(5.0, 0.55, sqrt(rough));
}
// (a roof is dull with dust: under a high sun what lies level shines less)
// (and by night, lit from its windows and streets, it is dark; lamps.x: how many windows are lit)
float cityLevel(vec3 n) { return 1.0 - 0.65 * smoothstep(0.85, 0.97, n.z) * smoothstep(0.25, 0.5, normalize(sunDir).z); }
float cityNight(vec3 n) { return 1.0 - 0.6 * smoothstep(0.75, 0.95, n.z) * smoothstep(0.42, 0.68, lamps.x); }
vec3 citySurface(vec3 albedo, vec3 light, vec3 st, vec3 n, vec3 v, float lit, float deep, float far) {
  float rough = clamp(1.0 - st.g + far, 0.03, 1.0), nv = clamp(dot(n, v), 0.0, 1.0);
  float base = max(st.r, 0.17 * smoothstep(0.6, 0.8, st.g) * (1.0 - st.b)), f = base + max(0.0, max(st.g, st.r) * 0.92 - base) * pow(1.0 - nv, 5.0);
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
@group(1) @binding(6) var grainT: texture_2d<f32>;
@group(1) @binding(7) var grainS: sampler;
fn sq(x: f32) -> f32 { return x * x; }
fn cityGrainAt(at: vec2f) -> vec4f { return textureSampleLevel(grainT, grainS, at, 0.0); }
fn cityHash(cell: vec2f) -> f32 { return cityGrainAt((floor(cell) + 0.5) / 256.0).b; }
fn cityNoise(p: vec2f) -> f32 { return cityGrainAt(p / 32.0).r; }
// (n: of the face itself, without its relief)
fn cityWear(a: vec3f, n: vec3f, at: vec3f, dist: f32) -> vec3f {
  let wide = cityGrainAt(at.xy / 6080.0);
  let house = smoothstep(0.22, 0.78, wide.r); let quarter = smoothstep(0.25, 0.75, wide.a);
  var c = max(mix(vec3f(dot(a, vec3f(0.3, 0.59, 0.11))), a, 1.45), vec3f(0.0)) * mix(0.76, 1.26, house) * mix(vec3f(1.08, 0.99, 0.88), vec3f(0.9, 1.0, 1.11), quarter);
  let near = 1.0 - smoothstep(500.0, 2600.0, dist);
  if (abs(n.z) < 0.6) {
    // (a storey ends in another panel every few steps along, a little lighter, darker or of another age; and what has run down)
    let along = select(at.x, at.y, abs(n.x) > abs(n.y)); let row = floor(at.z / 19.6);
    let run = cityGrainAt(vec2f(along * 0.0049, at.z * 0.00034 + quarter));
    let panel = cityHash(vec2f(along / 46.0 + row * 0.37, row));
    return c * mix(1.2, 0.76, smoothstep(0.3, 0.85, mix(run.r, mix(run.r, run.g, 0.5), near))) * (0.8 + 0.4 * mix(panel, 0.5, smoothstep(1800.0, 5000.0, dist)));
  }
  // (the lowest floor of all is a grating, closed with plates in many places)
  if (at.z < -1040.0 && n.z > 0.6) {
    let i = at.xy / vec2f(74.0, 52.0); let w = abs(fract(i) - 0.5);
    let shut = cityHash(i); let worn = cityGrainAt(at.xy / 700.0).g;
    if (shut > 0.42) { c = mix(vec3f(0.15, 0.14, 0.13), vec3f(0.24, 0.21, 0.18), fract(shut * 7.0)) * (0.7 + 0.6 * worn) * (1.0 - 0.6 * step(0.48, max(w.x, w.y))); }
    return c * (0.6 + 0.7 * wide.g);
  }
  let mend = cityGrainAt(at.xy / 1376.0);
  return c * mix(0.72, 1.26, smoothstep(0.25, 0.75, mix(mend.r, mix(mend.r, mend.g, 0.5), near)));
}
// (what faces down sees only the city: less light, and by day the warm light the roofs and walls throw back)
fn cityForm(light: vec3f, n: vec3f) -> vec3f { return light * mix(vec3f(0.62, 0.56, 0.5), vec3f(1.0), smoothstep(-0.7, 0.35, n.z)); }
fn cityPane(n: vec3f, number: f32, dist: f32) -> vec3f {
  if (number < 0.02 || dist > 1800.0) { return n; }
  let k = floor(number * 61.0);
  return normalize(n + (fract(k * vec3f(0.618, 0.755, 0.57)) - 0.5) * 0.09 * (1.0 - dist / 1800.0));
}
fn cityDeep(a: vec3f, n: vec3f, at: vec3f, deep: f32) -> vec3f {
  if (deep < 0.15) { return vec3f(0.0); }
  let q = select(at.xy / 130.0, vec2f(select(at.x, at.y, abs(n.x) > abs(n.y)) / 120.0, at.z / 85.0), abs(n.z) < 0.6);
  let pool = smoothstep(0.5, 0.95, cityNoise(q)); let kind = cityGrainAt(at.xy / 7200.0 + 0.3).a;
  return a * mix(vec3f(1.0, 0.68, 0.4), vec3f(0.52, 0.8, 0.9), smoothstep(0.4, 0.64, kind)) * pool * smoothstep(0.15, 0.6, deep) * mix(0.42, 0.75, smoothstep(0.1, 0.4, P.lamps.x));
}
// A tunnel's own wall, floor and ceiling (game/sflandinside.js). p: how far along, to the side (-1 to 1) and up (0 to 1).
// How much light its P.lamps, in both walls under the ceiling, throw there: they burn at every time of day.
fn cityInsideLight(p: vec3f, n: vec3f) -> vec3f {
  let tint = mix(vec3f(1.0, 0.66, 0.36), vec3f(0.62, 0.86, 1.0), smoothstep(0.55, 0.7, cityNoise(vec2f(p.x / 420.0, 9.0))));
  let side = abs(p.y); let ring = 0.72 + 0.28 * cos(p.x * 0.098175);
  let wall = (0.16 + 0.95 * exp(-3.2 * abs(0.88 - p.z))) * ring; let level = select(0.13 + 0.6 * sq(side * side), 0.3 + 0.3 * side * side, n.z > 0.0);
  return tint * mix(wall, level, smoothstep(0.5, 0.8, abs(n.z))) * 2.1 + vec3f(0.09, 0.1, 0.11);
}
fn cityInsideAir(x: f32) -> vec3f { return mix(vec3f(0.12, 0.08, 0.05), vec3f(0.06, 0.09, 0.11), smoothstep(0.55, 0.7, cityNoise(vec2f(x / 420.0, 9.0)))); }
// What it is made of: cast rings with a joint every 32 units, pipes along the walls, and soot, wet and wear.
fn cityInside(p: vec3f, n: vec3f) -> vec3f {
  let x = fract(p.x / 32.0); let joint = smoothstep(0.0, 0.022, min(x, 1.0 - x)); let side = select(3.0, 31.0, p.y > 0.0);
  let age = cityHash(vec2f(floor(p.x / 32.0), side)); let stain = cityNoise(vec2f(p.x * 0.09, p.z * 2.6 + side)); let fine = cityNoise(vec2f(p.x * 0.9, select(p.y * 45.0, p.z * 60.0, abs(n.z) < 0.6)));
  var c = mix(vec3f(0.33, 0.315, 0.29), vec3f(0.27, 0.29, 0.31), age) * (0.72 + 0.3 * age) * (0.78 + 0.34 * fine);
  if (abs(n.z) < 0.6) {
    // (three pipes, a kerb, and what has run down from the joints)
    let pipe = fract((p.z - 0.62) * 25.0); let on = step(0.62, p.z) * step(p.z, 0.74);
    c *= 1.0 - 0.5 * smoothstep(0.35, 0.8, stain) * (1.0 - 0.5 * p.z);
    c = mix(c, vec3f(0.3, 0.2, 0.14) * (0.25 + 1.5 * pipe * (1.0 - pipe) * 2.0), on);
    c *= mix(0.55, 1.0, smoothstep(0.1, 0.13, p.z)) * mix(0.5, 1.0, joint);
    let plate = step(0.2, p.z) * step(p.z, 0.56) * step(0.62, cityHash(vec2f(floor(p.x / 32.0), side + 2.0))) * step(0.16, x) * step(x, 0.84);
    let slat = smoothstep(0.2, 0.5, abs(fract(p.z * 36.0) - 0.5) * 2.0);
    return mix(c, vec3f(0.13, 0.135, 0.14) * (0.35 + 0.9 * slat), plate);
  }
  if (n.z < 0.0) { return c * mix(0.35, 0.8, abs(p.y)) * mix(0.3, 1.0, smoothstep(0.1, 0.16, min(x, 1.0 - x))); }
  // (the floor: worn in the middle, a drain along each side)
  let drain = 1.0 - smoothstep(0.012, 0.03, abs(abs(p.y) - 0.86));
  return c * mix(1.05, 0.6, smoothstep(0.4, 0.8, stain)) * mix(0.55, 1.0, joint) * (1.0 - 0.75 * drain);
}
// (by night the moon is no lamp: it lights roofs, and hardly the walls down in a street)
fn citySun(at: vec3f) -> f32 { return 1.0 - smoothstep(0.42, 0.68, P.lamps.x) * (0.55 + 0.35 * (1.0 - smoothstep(-160.0, 20.0, at.z))); }
fn cityMirror(r: vec3f, rough: f32, lit: f32, deep: f32) -> vec3f {
  let way = P.sunDir.xy / max(length(P.sunDir.xy), 0.001);
  let side = 0.5 + 0.5 * dot(r.xy, way); let soft = 0.08 + 0.5 * rough;
  let low = mix(P.ambient * 1.05, P.fogTint * 1.1, mix(0.18, 1.0, side * side)); let high = P.ambient * 1.15;
  var c = mix(low, high, smoothstep(0.0, 0.55 + soft, r.z));
  c = mix(c * 0.2, c, smoothstep(-soft, 0.06 + soft * 0.4, r.z));
  c *= 1.0 - 0.8 * clamp(deep * 3.0, 0.0, 1.0) * (1.0 - smoothstep(0.1, 0.75, r.z));
  c = mix(c, P.deepHaze.rgb * 1.6 + P.deepShade.rgb * 0.25, deep);
  if (rough < 0.42) {
    // (a smooth one: roofs before the low sky, and the clouds over them)
    let clear = 1.0 - smoothstep(0.18, 0.42, rough); let wide = max(length(r.xy), 0.001);
    let roofs = 0.05 + 0.3 * sq(cityHash(floor(vec2f(r.x, r.y) / wide * 9.0 + 40.0))) + 0.1 * cityHash(floor(vec2f(r.y, r.x) / wide * 23.0 + 70.0));
    let cloud = smoothstep(0.42, 0.78, cityNoise(r.xy / (max(r.z, 0.0) + 0.22) * 1.7 + 30.0)) * smoothstep(0.05, 0.3, r.z) * (1.0 - deep);
    c = mix(c, c * 1.12 + P.sunColor * 0.32 + P.ambient * 0.06, cloud * clear);
    c *= 1.0 - 0.62 * clear * (1.0 - smoothstep(roofs - 0.012, roofs + 0.012, r.z)) * smoothstep(-0.3, 0.0, r.z);
  }
  if (lit <= 0.0) { return c; }
  let s = max(dot(r, normalize(P.sunDir)), 0.0);
  return c + P.sunColor * lit * pow(s, mix(700.0, 7.0, sqrt(rough))) * mix(5.0, 0.55, sqrt(rough));
}
fn cityLevel(n: vec3f) -> f32 { return 1.0 - 0.65 * smoothstep(0.85, 0.97, n.z) * smoothstep(0.25, 0.5, normalize(P.sunDir).z); }
fn cityNight(n: vec3f) -> f32 { return 1.0 - 0.6 * smoothstep(0.75, 0.95, n.z) * smoothstep(0.42, 0.68, P.lamps.x); }
fn citySurface(albedo: vec3f, light: vec3f, st: vec3f, n: vec3f, v: vec3f, lit: f32, deep: f32, far: f32) -> vec3f {
  let rough = clamp(1.0 - st.g + far, 0.03, 1.0); let nv = clamp(dot(n, v), 0.0, 1.0);
  let base = max(st.r, 0.17 * smoothstep(0.6, 0.8, st.g) * (1.0 - st.b)); let f = base + max(0.0, max(st.g, st.r) * 0.92 - base) * pow(1.0 - nv, 5.0);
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
