// The surface of a city's walls and roofs: metal, stone and glass told apart by what they give back of the sky. The third
// picture of such a material (SpecularTexture) says for every dot how much it gives back seen straight on (red), how smooth
// it is (green) and how far it is metal (blue). What it gives back is no picture of the city, only the sky as a blurred
// surface shows it, worked out from the light there is: the haze low down, warm on the sun's side and cool on the other, the
// light all round higher up, the city's own dark below, and the sun, small on glass and a long soft band on rough metal.
// A model asks for it with the shader MeshBumpSpecGlowCity.fx. It reads no picture more than any other wall does.
//
// Its lamps: the fourth channel of the second picture (NormalTexture) is no brightness but a number from 0 to 1 for every
// window: the city lights those with the highest first, as many as the time of day asks for (lighting.cityLit: how many of
// them, how strong; game/citylamps.js). So the same walls are nearly dark by day and full of light at night.
//
// A model whose corners have colours (`...C`): that is the tone of its walls, and its fourth number says how warm its windows are,
// from 0 (cool) to 1 (the material's own); over 1.5 the colour is that of a light, and the wall itself is grey.
//
// Its ways for people on foot (the shader MeshBumpSpecGlowCityRoad.fx) have no picture either: the lamps let into both edges
// are worked out from how far along and across the way a dot lies, which its picture's place says;
// lighting.cityLit: how strong they are. (Nothing drives there: what has an engine flies.)
//
// What tells its houses apart from far off is worked out from the place too, and costs no picture (cityWear): each quarter
// is a little warmer or colder and each stretch of houses lighter or darker, rain has run down the walls, roofs have been
// mended. Every pane hangs a little askew (cityPane), by its number, so that a front of glass does not mirror as one sheet, and
// what a smooth surface mirrors has clouds and a line of roofs in it. Deep down, lamps out of sight light patches of wall (cityDeep).
//
// Both are the same sum, for WebGL and for WebGPU (`P.` there: what is the same for the whole frame, gpu/programs.js).
export const CITY_SHADER = /^(mesh|rskin)bumpspecglowcity(road)?\.fx$/;

export const CITY_GLSL = `
uniform vec4 cityLit; uniform sampler2D cityGrain;
float sq(float x) { return x * x; }
vec4 cityGrainAt(vec2 at) { return textureLod(cityGrain, at, 0.0); }
// (step: how far apart two dots of the screen are there, in pictures: from far off a smaller copy is read)
vec4 cityGrainOf(vec2 at, float step) { return textureLod(cityGrain, at, log2(max(step * 256.0, 1.0))); }
// (a number of its own for every whole pair)
float cityHash(vec2 cell) { vec3 p = fract(floor(cell).xyx * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float cityNoise(vec2 p) { return cityGrainAt(p / 32.0).r; }
// (n: of the face itself, without its relief)
// (wide: the grain at.xy / 6080, which quarters and stretches of houses are told by)
vec3 cityWear(vec3 a, vec3 n, vec3 at, float dist, vec4 wide) {
  float house = smoothstep(0.22, 0.78, wide.r), quarter = smoothstep(0.25, 0.75, wide.a);
  vec3 c = max(mix(vec3(dot(a, vec3(0.3, 0.59, 0.11))), a, 1.45), vec3(0.0)) * mix(0.76, 1.26, house) * mix(vec3(1.08, 0.99, 0.88), vec3(0.9, 1.0, 1.11), quarter);
  float near = 1.0 - smoothstep(500.0, 2600.0, dist);
  if (abs(n.z) < 0.6) {
    // (a storey ends in another panel every few steps along, a little lighter, darker or of another age; and what has run down)
    float along = abs(n.x) > abs(n.y) ? at.y : at.x, row = floor(at.z / 19.6);
    vec4 run = cityGrainOf(vec2(along * 0.0049, at.z * 0.00034 + quarter), dist * 0.000004);
    float panel = cityHash(vec2(along / 46.0 + row * 0.37, row));
    c *= mix(1.2, 0.76, smoothstep(0.3, 0.85, mix(run.r, mix(run.r, run.g, 0.5), near))) * (0.8 + 0.4 * mix(panel, 0.5, smoothstep(1800.0, 5000.0, dist)));
    // (from far off its walls are flat: there wide bays and setbacks of several storeys take the place of the panels)
    float high = floor(at.z / 92.0 + cityHash(vec2(floor(along / 460.0), 3.0)));
    c *= 1.0 + (cityHash(vec2(along / 115.0 + high * 0.37, high)) - 0.5) * 0.55 * smoothstep(1800.0, 4200.0, dist);
  } else {
    vec4 mend = cityGrainOf(at.xy / 1376.0, dist * 0.000001);
    c *= mix(0.72, 1.26, smoothstep(0.25, 0.75, mix(mend.r, mix(mend.r, mend.g, 0.5), near)));
    // (from far off the roofs of a quarter are more of one colour: copper and sand in one, slate in the next)
    c = mix(c, dot(c, vec3(0.3, 0.59, 0.11)) * mix(vec3(1.24, 0.96, 0.68), vec3(0.8, 1.0, 1.2), quarter), 0.55 * smoothstep(500.0, 2600.0, dist));
  }
  return c;
}
// (what faces down sees only the city: less light, and by day the warm light the roofs and walls throw back)
vec3 cityForm(vec3 light, vec3 n) { return light * mix(vec3(0.62, 0.56, 0.5), vec3(1.0), smoothstep(-0.7, 0.35, n.z)); }
vec3 cityPane(vec3 n, float number, float dist) {
  if (number < 0.02 || dist > 1800.0) { return n; }
  float k = floor(number * 61.0);
  return n + (fract(k * vec3(0.618, 0.755, 0.57)) - 0.5) * 0.09 * (1.0 - dist / 1800.0);
}
vec3 cityDeep(vec3 a, vec3 n, vec3 at, float deep, vec4 wide) {
  if (deep < 0.15) { return vec3(0.0); }
  vec2 q = abs(n.z) < 0.6 ? vec2((abs(n.x) > abs(n.y) ? at.y : at.x) / 120.0, at.z / 85.0) : at.xy / 130.0;
  float pool = smoothstep(0.5, 0.95, cityNoise(q));
  return a * mix(vec3(1.0, 0.68, 0.4), vec3(0.52, 0.8, 0.9), smoothstep(0.42, 0.54, wide.a)) * pool * smoothstep(0.15, 0.6, deep) * mix(0.42, 0.75, smoothstep(0.1, 0.4, cityLit.x));
}
// A tunnel's own wall, floor and ceiling (game/sflandinside.js), its lamps' light on them with it. c: how far along (0 under a
// lamp), to the side (-1 to 1), how high (0 to 1), and less than nothing: its height, and behind the point how far apart its
// lamps are / 128 (512 more: one of its ribs, whose posts are plain plate). Every line in it is worked out, so it is sharp from near by, and as wide as a dot of the screen from far off.
// (how far x is from the next whole number of n)
float cityCell(float x, float n) { return abs(fract(x / n + 0.5) - 0.5) * n; }
// (a line w to each side of where d is 0; px: how wide a dot of the screen is there)
float cityLine(float d, float w, float px) { return clamp((w - d) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / px); }
vec3 cityInsideTint(float x) { return mix(vec3(1.0, 0.78, 0.54), vec3(0.6, 0.85, 1.0), smoothstep(0.55, 0.7, cityNoise(vec2(x / 420.0, 9.0)))); }
vec3 cityInsideAir(float x) { return cityInsideTint(x) * vec3(0.11, 0.112, 0.12); }
vec3 cityTunnel(vec4 c, vec3 at, vec3 n, vec3 v, float dist, vec3 bolts) {
  float tall = floor(-c.a), lamp = fract(-c.a) * 128.0, face = abs(dot(n, v)), px = dist * 0.00084 + 0.001, pxl = px / max(0.07, face);
  // (cast rings: one from lamp to lamp, or two where a rib stands between)
  bool rib = tall > 511.0, wall = abs(n.z) < 0.6, two = lamp > 50.0;
  float high = rib ? tall - 512.0 : tall;
  // (what stands out from its wall: a rib, the pipes from one to the next, a tray)
  bool out_ = rib || ((wall || abs(c.z - 0.5) < 0.46) && (1.0 - abs(c.y)) * high * 0.62 > 2.6);
  float ring = two ? 32.0 : lamp, s = two ? c.x : c.x + 0.5 * lamp, x = cityCell(s, ring), no = floor(s / ring), side = c.y > 0.0 ? 31.0 : 3.0;
  float under = cityCell(c.x, lamp);
  vec2 to = vec2(under, lamp - under), q;
  float age = cityHash(vec2(no, side)), lum, joint, lip = 0.0, shine = 0.0;
  vec3 a = mix(vec3(0.4, 0.38, 0.35), vec3(0.33, 0.35, 0.375), age);
  if (out_) {
    float up = c.z * high, low = 0.88 * high - up;
    vec2 beam = exp(-(to * to) / sq(9.0 + 0.3 * max(low, 0.0)));
    lum = ((beam.x + beam.y) * (low > 0.0 ? 1.15 / (1.0 + low * low / 1500.0) : exp(low * 0.16)) + 0.1 * c.z) * (0.72 + 0.28 * n.z);
    q = vec2(abs(n.x) > abs(n.y) ? at.y : at.x, wall ? up : (abs(n.x) > abs(n.y) ? at.x : at.y));
    float wet = cityNoise(vec2(s * 0.14, up * 0.03 + side));
    if (!rib && abs(c.z - 0.685) < 0.075) {
      // (a pipe: rust from its clamps down, a pale line where the light runs along it)
      float clip = cityLine(cityCell(s + 8.0, 16.0), 0.7, pxl);
      a = mix(mix(vec3(0.3, 0.25, 0.21), vec3(0.2, 0.17, 0.15), smoothstep(0.4, 0.75, wet)), vec3(0.34), clip) * (0.75 + 0.5 * smoothstep(0.2, 0.8, n.z));
      joint = cityLine(abs(cityCell(s + 8.0, 16.0) - 0.85), 0.12, pxl);
    } else {
      a = mix(vec3(0.33, 0.315, 0.29), vec3(0.27, 0.285, 0.305), age) * mix(1.14, 0.7, smoothstep(0.35, 0.8, wet)) * mix(0.62, 1.0, smoothstep(0.07, 0.13, c.z));
      joint = rib && wall ? max(cityLine(cityCell(up - 0.3 * high, 0.26 * high), 0.13, px), cityLine(abs(up - 0.1 * high), 0.2, px)) : 0.0;
      lip = rib && wall ? cityLine(abs(cityCell(up - 0.3 * high, 0.26 * high) - 0.24), 0.08, px) : 0.0;
    }
  } else if (wall) {
    float up = c.z * high, low = 0.88 * high - up, row = floor(up / 12.0), half_ = cityHash(vec2(row, no + side)) > 0.45 ? 0.5 : 1.0;
    vec2 beam = exp(-(to * to) / sq(6.0 + 0.3 * max(low, 0.0)));
    lum = (beam.x + beam.y) * (low > 0.0 ? 1.15 / (1.0 + low * low / 1500.0) : exp(low * 0.16)) + 0.1 * c.z;
    q = vec2(abs(n.x) > abs(n.y) ? at.y : at.x, up);
    float xs = cityCell(s, ring * half_);
    // (rain and rust from the joints: thin streaks where the wide ones are)
    vec4 run = cityGrainOf(vec2(s / 24.0, up / 700.0 + age), pxl / 24.0);
    float wet = cityNoise(vec2(s * 0.09, up * 0.028 + side));
    a *= (0.84 + 0.32 * cityHash(vec2(floor(s / (ring * half_)), row + side))) * (1.0 - 0.6 * smoothstep(0.08, 0.16, c.z) * smoothstep(0.42, 0.75, run.g) * smoothstep(0.3, 0.65, wet)) * mix(1.12, 0.72, smoothstep(0.35, 0.8, wet));
    joint = max(cityLine(x, 0.32, pxl), 0.75 * max(step(0.1, c.z) * cityLine(xs, 0.11, pxl), cityLine(cityCell(up, 12.0), 0.11, px)));
    lip = max(cityLine(abs(cityCell(up + 0.24, 12.0)), 0.09, px), step(0.1, c.z) * cityLine(abs(xs - 0.24), 0.07, pxl));
    // (bolts along the rings' joints)
    float bolt = length(vec2(x - 1.3, cityCell(up - 1.5, 3.0)));
    joint = max(joint, 0.7 * cityLine(bolt, 0.3, pxl)); lip = max(lip, 1.3 * cityLine(length(vec2(x - 1.25, cityCell(up - 1.58, 3.0))), 0.17, pxl));
    // (a grille in some rings, in a frame)
    vec2 g = vec2(x - 0.17 * ring, 0.18 * high - abs(up - 0.38 * high));
    float edge = min(g.x, g.y);
    if (cityHash(vec2(no, side + 2.0)) > 0.58 && edge > -0.8) {
      float slat = fract(up / 2.2), soft = clamp(px / 1.1, 0.0, 1.0);
      a = edge > 0.0 ? vec3(0.17, 0.172, 0.175) * mix(slat < 0.42 ? 0.12 : 0.6 + 1.1 * slat, 0.75, soft) : a * 0.85;
      joint = cityLine(abs(edge), 0.12, pxl); lip = cityLine(abs(edge + 0.65), 0.09, pxl);
    }
    // (three pipes on the wall, with a clamp every so often)
    float pipe = (c.z - 0.62) * 25.0;
    if (two) {
      // (the shade behind the real ones)
      a *= 1.0 - 0.5 * smoothstep(0.55, 0.6, c.z) * (1.0 - smoothstep(0.735, 0.76, c.z));
    } else if (pipe > 0.0 && pipe < 3.0) {
      float round_ = fract(pipe), clip = cityLine(cityCell(s + 0.25 * ring, ring * 0.5), 0.7, pxl);
      a = mix(vec3(0.31, 0.265, 0.225), vec3(0.33, 0.33, 0.33), clip) * (0.08 + 1.5 * round_ * (1.0 - smoothstep(0.8, 1.0, round_)) + 0.6 * cityLine(abs(round_ - 0.74) * high / 25.0, 0.16, px)) * mix(1.0, 0.75 + 0.5 * run.r, 1.0 - clip);
      joint = cityLine(abs(cityCell(s + 0.25 * ring, ring * 0.5) - 0.8), 0.12, pxl); lip = 0.0;
    }
    a *= mix(1.0, 0.55, step(c.z, 0.1));
    joint = max(joint, cityLine(abs(up - 0.1 * high), 0.2, px)); lip = max(lip, cityLine(abs(up - 0.1 * high + 0.4), 0.14, px));
  } else {
    float over = c.y * high * 0.62, foot = high * 0.6 - abs(over), row = floor(over / 16.0 + 0.5), t = s + (n.z > 0.0 ? ring * 0.5 * fract(row * 0.5) * 2.0 : 0.0);
    q = at.xy;
    vec2 beam = exp(-(to * to) / sq(lamp * 0.27));
    float mark = cityNoise(vec2(s * 0.03, over * 0.06));
    if (n.z > 0.0) {
      lum = (beam.x + beam.y) * (0.75 * exp(-sq(foot / 30.0)) + 0.16) + 0.07;
      float xs = cityCell(t, ring), ys = cityCell(over + 8.0, 16.0), bolt = length(vec2(xs - 0.9, ys - 0.9));
      vec4 run = cityGrainOf(vec2(s / 300.0, over / 9.0), pxl / 60.0);
      a = vec3(0.32, 0.345, 0.37) * (0.82 + 0.3 * cityHash(vec2(floor(t / ring), row))) * mix(1.1, 0.68, smoothstep(0.4, 0.8, mark)) * (1.0 - 0.22 * smoothstep(0.55, 0.85, run.g));
      joint = max(max(cityLine(xs, 0.12, pxl), cityLine(ys, 0.12, px)), 0.7 * cityLine(bolt, 0.28, pxl));
      lip = max(max(cityLine(abs(xs - 0.25), 0.08, pxl), cityLine(abs(ys - 0.25), 0.08, px)), cityLine(length(vec2(xs - 0.86, ys - 0.84)), 0.15, pxl));
      // (a drain along each side, with its bars)
      float drain = 1.9 - abs(abs(c.y) - 0.86) * high * 0.62;
      if (drain > -0.4 && c.z < 0.03) { a = vec3(0.2) * (drain > 0.0 ? mix(cityCell(s, 1.6) < 0.36 ? 1.5 : 0.1, 0.5, clamp(pxl / 0.8, 0.0, 1.0)) : 1.5); joint = 0.0; lip = 0.0; }
      shine = smoothstep(0.35, 0.7, mark) * 0.5 + 0.12;
    } else {
      lum = (beam.x + beam.y) * 0.42 * exp(-foot / 20.0) + 0.05;
      a *= mix(0.45, 1.0, smoothstep(3.0, 3.4, x));
      joint = max(cityLine(abs(x - 3.2), 0.25, pxl), 0.7 * cityLine(cityCell(over, 14.0), 0.14, px));
      lip = cityLine(cityCell(over + 0.3, 14.0), 0.1, px);
    }
  }
  // (grit: a coarse grain, and close by a finer one)
  float grit = cityGrainOf(q / 19.0, sqrt(px * pxl) / 19.0).b;
  if (px < 0.06) { grit = mix(grit, cityGrainAt(q.yx / 4.1).b, 0.5 * (1.0 - px / 0.06)); }
  a = a * (0.72 + 0.56 * grit) * (1.0 - 0.8 * joint) + 0.16 * lip * (1.0 - joint);
  vec3 tint = cityInsideTint(c.x);
  return a * (tint * (2.6 * lum / (1.0 + 0.3 * lum)) + mix(vec3(0.3, 0.32, 0.35), tint, 0.22) * 0.4 + bolts) + tint * lum * shine * (0.6 + 0.8 * grit) * sq(sq(1.0 - face)) * 0.5;
}
// (by night the moon is no lamp: it lights roofs, and hardly the walls down in a street)
float citySun(vec3 at) { return 1.0 - smoothstep(0.42, 0.68, cityLit.x) * (0.55 + 0.35 * (1.0 - smoothstep(-160.0, 20.0, at.z))); }
vec3 cityMirror(vec3 r, float rough, float lit, float deep) {
  vec2 way = sunDir.xy / max(length(sunDir.xy), 0.001);
  float side = 0.5 + 0.5 * dot(r.xy, way), soft = 0.08 + 0.5 * rough;
  vec3 low = mix(ambient * 1.05, fogTint * 1.1, mix(0.18, 1.0, side * side)), high = ambient * 1.15;
  vec3 c = mix(low, high, smoothstep(0.0, 0.55 + soft, r.z));
  c = mix(c * 0.2, c, smoothstep(-soft, 0.06 + soft * 0.4, r.z));
  // (down in a street the walls stand before the low sky)
  c *= 1.0 - 0.8 * clamp(deep * 3.0, 0.0, 1.0) * (1.0 - smoothstep(0.1, 0.75, r.z));
  c = mix(c, deepHaze.rgb * 1.6 + deepShade.rgb * 0.25, deep);
  if (rough < 0.42 && deep < 0.5) {
    // (a smooth one: roofs before the low sky, and the clouds over them)
    float clear = 1.0 - smoothstep(0.18, 0.42, rough), wide = max(length(r.xy), 0.001);
    float roofs = 0.05 + 0.3 * sq(cityHash(floor(vec2(r.x, r.y) / wide * 9.0 + 40.0))) + 0.1 * cityHash(floor(vec2(r.y, r.x) / wide * 23.0 + 70.0));
    float cloud = smoothstep(0.42, 0.78, cityNoise(r.xy / (max(r.z, 0.0) + 0.22) * 1.7 + 30.0)) * smoothstep(0.05, 0.3, r.z) * (1.0 - deep);
    c = mix(c, c * 1.12 + sunColor * 0.32 + ambient * 0.06, cloud * clear);
    c *= 1.0 - 0.62 * clear * (1.0 - smoothstep(roofs - 0.012, roofs + 0.012, r.z)) * smoothstep(-0.3, 0.0, r.z);
  }
  float s = max(dot(r, sunDir), 0.0);
  return c + sunColor * lit * pow(s, mix(700.0, 7.0, sqrt(rough))) * mix(5.0, 0.55, sqrt(rough));
}
// (a roof is dull with dust: under a high sun what lies level shines less)
// (and by night, lit from its windows and streets, it is dark; cityLit.x: how many windows are lit)
float cityLevel(vec3 n) { return 1.0 - 0.65 * smoothstep(0.85, 0.97, n.z) * smoothstep(0.25, 0.5, sunDir.z); }
float cityNight(vec3 n) { return 1.0 - 0.6 * smoothstep(0.75, 0.95, n.z) * smoothstep(0.42, 0.68, cityLit.x); }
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
  float from = 1.0 - cityLit.x, on = smoothstep(from - 0.03, from + 0.03, number), up = clamp((number - from) / max(cityLit.x, 0.05), 0.0, 1.0);
  // (the brightest few are the coolest; and from far off one sees no single window, only how many there are)
  vec3 near = mix(vec3(1.0, 0.9, 0.76), vec3(0.95, 1.03, 1.16), up * up) * on * (0.16 + 0.84 * pow(up, 1.5));
  return tone * mix(near, vec3(number * cityLit.x * 0.9), clamp(dist / 9000.0 - 0.35, 0.0, 0.8)) * cityLit.y;
}
// A way from above: a line of lamps along both edges and what they light. at: how far along (units) and across (-1 to 1).
// From far off it is one thin even line.
vec3 cityRoad(vec2 at, float dist) {
  float far = clamp(dist / 3000.0, 0.0, 1.0), e = abs(at.y);
  float row = exp(-sq((e - 0.8) / (0.07 + 0.2 * far))), lamp = mix(exp(-sq((fract(at.x / 8.0) - 0.5) * 8.0)), 0.3, far);
  return vec3(1.0, 0.76, 0.46) * (1.7 * row * lamp + 0.13 * exp(-sq((e - 0.7) / 0.45))) * cityLit.z;
}
// What the streets throw on the foot of the houses beside them. (The edge of a step gets none: it would be a bright line.)
vec3 cityFoot(vec3 albedo, vec3 n, float z) {
  return albedo * vec3(1.0, 0.68, 0.38) * cityLit.z * 1.1 * exp(-max(z, 0.0) / 13.0) * smoothstep(0.8, 3.0, z) * (1.0 - abs(n.z));
}`;

export const CITY_WGSL = `
@group(1) @binding(6) var grainT: texture_2d<f32>;
@group(1) @binding(7) var grainS: sampler;
fn sq(x: f32) -> f32 { return x * x; }
fn cityGrainAt(at: vec2f) -> vec4f { return textureSampleLevel(grainT, grainS, at, 0.0); }
fn cityGrainOf(at: vec2f, step: f32) -> vec4f { return textureSampleLevel(grainT, grainS, at, log2(max(step * 256.0, 1.0))); }
fn cityHash(cell: vec2f) -> f32 { var p = fract(floor(cell).xyx * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
fn cityNoise(p: vec2f) -> f32 { return cityGrainAt(p / 32.0).r; }
// (n: of the face itself, without its relief)
fn cityWear(a: vec3f, n: vec3f, at: vec3f, dist: f32, wide: vec4f) -> vec3f {
  let house = smoothstep(0.22, 0.78, wide.r); let quarter = smoothstep(0.25, 0.75, wide.a);
  var c = max(mix(vec3f(dot(a, vec3f(0.3, 0.59, 0.11))), a, 1.45), vec3f(0.0)) * mix(0.76, 1.26, house) * mix(vec3f(1.08, 0.99, 0.88), vec3f(0.9, 1.0, 1.11), quarter);
  let near = 1.0 - smoothstep(500.0, 2600.0, dist);
  if (abs(n.z) < 0.6) {
    // (a storey ends in another panel every few steps along, a little lighter, darker or of another age; and what has run down)
    let along = select(at.x, at.y, abs(n.x) > abs(n.y)); let row = floor(at.z / 19.6);
    let run = cityGrainOf(vec2f(along * 0.0049, at.z * 0.00034 + quarter), dist * 0.000004);
    let panel = cityHash(vec2f(along / 46.0 + row * 0.37, row));
    c *= mix(1.2, 0.76, smoothstep(0.3, 0.85, mix(run.r, mix(run.r, run.g, 0.5), near))) * (0.8 + 0.4 * mix(panel, 0.5, smoothstep(1800.0, 5000.0, dist)));
    // (from far off its walls are flat: there wide bays and setbacks of several storeys take the place of the panels)
    let high = floor(at.z / 92.0 + cityHash(vec2f(floor(along / 460.0), 3.0)));
    c *= 1.0 + (cityHash(vec2f(along / 115.0 + high * 0.37, high)) - 0.5) * 0.55 * smoothstep(1800.0, 4200.0, dist);
  } else {
    let mend = cityGrainOf(at.xy / 1376.0, dist * 0.000001);
    c *= mix(0.72, 1.26, smoothstep(0.25, 0.75, mix(mend.r, mix(mend.r, mend.g, 0.5), near)));
    // (from far off the roofs of a quarter are more of one colour: copper and sand in one, slate in the next)
    c = mix(c, dot(c, vec3f(0.3, 0.59, 0.11)) * mix(vec3f(1.24, 0.96, 0.68), vec3f(0.8, 1.0, 1.2), quarter), 0.55 * smoothstep(500.0, 2600.0, dist));
  }
  return c;
}
// (what faces down sees only the city: less light, and by day the warm light the roofs and walls throw back)
fn cityForm(light: vec3f, n: vec3f) -> vec3f { return light * mix(vec3f(0.62, 0.56, 0.5), vec3f(1.0), smoothstep(-0.7, 0.35, n.z)); }
fn cityPane(n: vec3f, number: f32, dist: f32) -> vec3f {
  if (number < 0.02 || dist > 1800.0) { return n; }
  let k = floor(number * 61.0);
  return n + (fract(k * vec3f(0.618, 0.755, 0.57)) - 0.5) * 0.09 * (1.0 - dist / 1800.0);
}
fn cityDeep(a: vec3f, n: vec3f, at: vec3f, deep: f32, wide: vec4f) -> vec3f {
  if (deep < 0.15) { return vec3f(0.0); }
  let q = select(at.xy / 130.0, vec2f(select(at.x, at.y, abs(n.x) > abs(n.y)) / 120.0, at.z / 85.0), abs(n.z) < 0.6);
  let pool = smoothstep(0.5, 0.95, cityNoise(q));
  return a * mix(vec3f(1.0, 0.68, 0.4), vec3f(0.52, 0.8, 0.9), smoothstep(0.42, 0.54, wide.a)) * pool * smoothstep(0.15, 0.6, deep) * mix(0.42, 0.75, smoothstep(0.1, 0.4, P.cityLit.x));
}
// A tunnel's own wall, floor and ceiling: as above.
fn cityCell(x: f32, n: f32) -> f32 { return abs(fract(x / n + 0.5) - 0.5) * n; }
fn cityLine(d: f32, w: f32, px: f32) -> f32 { return clamp((w - d) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * w / px); }
fn cityInsideTint(x: f32) -> vec3f { return mix(vec3f(1.0, 0.78, 0.54), vec3f(0.6, 0.85, 1.0), smoothstep(0.55, 0.7, cityNoise(vec2f(x / 420.0, 9.0)))); }
fn cityInsideAir(x: f32) -> vec3f { return cityInsideTint(x) * vec3f(0.11, 0.112, 0.12); }
fn cityTunnel(c: vec4f, at: vec3f, n: vec3f, v: vec3f, dist: f32, bolts: vec3f) -> vec3f {
  let tall = floor(-c.a); let lamp = fract(-c.a) * 128.0; let face = abs(dot(n, v)); let px = dist * 0.00084 + 0.001; let pxl = px / max(0.07, face);
  let rib = tall > 511.0; let wall = abs(n.z) < 0.6; let two = lamp > 50.0;
  let high = select(tall, tall - 512.0, rib);
  let out_ = rib || ((wall || abs(c.z - 0.5) < 0.46) && (1.0 - abs(c.y)) * high * 0.62 > 2.6);
  let ring = select(lamp, 32.0, two); let s = select(c.x + 0.5 * lamp, c.x, two); let x = cityCell(s, ring); let no = floor(s / ring); let side = select(3.0, 31.0, c.y > 0.0);
  let under = cityCell(c.x, lamp);
  let to = vec2f(under, lamp - under); var q: vec2f;
  let age = cityHash(vec2f(no, side)); var lum: f32; var joint: f32; var lip = 0.0; var shine = 0.0;
  var a = mix(vec3f(0.4, 0.38, 0.35), vec3f(0.33, 0.35, 0.375), age);
  if (out_) {
    let up = c.z * high; let low = 0.88 * high - up;
    let beam = exp(-(to * to) / sq(9.0 + 0.3 * max(low, 0.0)));
    lum = ((beam.x + beam.y) * (select(exp(low * 0.16), 1.15 / (1.0 + low * low / 1500.0), low > 0.0)) + 0.1 * c.z) * (0.72 + 0.28 * n.z);
    q = vec2f(select(at.x, at.y, abs(n.x) > abs(n.y)), select(select(at.y, at.x, abs(n.x) > abs(n.y)), up, wall));
    let wet = cityNoise(vec2f(s * 0.14, up * 0.03 + side));
    if (!rib && abs(c.z - 0.685) < 0.075) {
      let clip = cityLine(cityCell(s + 8.0, 16.0), 0.7, pxl);
      a = mix(mix(vec3f(0.3, 0.25, 0.21), vec3f(0.2, 0.17, 0.15), smoothstep(0.4, 0.75, wet)), vec3f(0.34), clip) * (0.75 + 0.5 * smoothstep(0.2, 0.8, n.z));
      joint = cityLine(abs(cityCell(s + 8.0, 16.0) - 0.85), 0.12, pxl);
    } else {
      a = mix(vec3f(0.33, 0.315, 0.29), vec3f(0.27, 0.285, 0.305), age) * mix(1.14, 0.7, smoothstep(0.35, 0.8, wet)) * mix(0.62, 1.0, smoothstep(0.07, 0.13, c.z));
      if (rib && wall) {
        let seam = cityCell(up - 0.3 * high, 0.26 * high);
        joint = max(cityLine(seam, 0.13, px), cityLine(abs(up - 0.1 * high), 0.2, px)); lip = cityLine(abs(seam - 0.24), 0.08, px);
      }
    }
  } else if (wall) {
    let up = c.z * high; let low = 0.88 * high - up; let row = floor(up / 12.0); let half_ = select(1.0, 0.5, cityHash(vec2f(row, no + side)) > 0.45);
    let beam = exp(-(to * to) / sq(6.0 + 0.3 * max(low, 0.0)));
    lum = (beam.x + beam.y) * (select(exp(low * 0.16), 1.15 / (1.0 + low * low / 1500.0), low > 0.0)) + 0.1 * c.z;
    q = vec2f(select(at.x, at.y, abs(n.x) > abs(n.y)), up);
    let xs = cityCell(s, ring * half_);
    let run = cityGrainOf(vec2f(s / 24.0, up / 700.0 + age), pxl / 24.0);
    let wet = cityNoise(vec2f(s * 0.09, up * 0.028 + side));
    a *= (0.84 + 0.32 * cityHash(vec2f(floor(s / (ring * half_)), row + side))) * (1.0 - 0.6 * smoothstep(0.08, 0.16, c.z) * smoothstep(0.42, 0.75, run.g) * smoothstep(0.3, 0.65, wet)) * mix(1.12, 0.72, smoothstep(0.35, 0.8, wet));
    joint = max(cityLine(x, 0.32, pxl), 0.75 * max(step(0.1, c.z) * cityLine(xs, 0.11, pxl), cityLine(cityCell(up, 12.0), 0.11, px)));
    lip = max(cityLine(abs(cityCell(up + 0.24, 12.0)), 0.09, px), step(0.1, c.z) * cityLine(abs(xs - 0.24), 0.07, pxl));
    let bolt = length(vec2f(x - 1.3, cityCell(up - 1.5, 3.0)));
    joint = max(joint, 0.7 * cityLine(bolt, 0.3, pxl)); lip = max(lip, 1.3 * cityLine(length(vec2f(x - 1.25, cityCell(up - 1.58, 3.0))), 0.17, pxl));
    let g = vec2f(x - 0.17 * ring, 0.18 * high - abs(up - 0.38 * high));
    let edge = min(g.x, g.y);
    if (cityHash(vec2f(no, side + 2.0)) > 0.58 && edge > -0.8) {
      let slat = fract(up / 2.2); let soft = clamp(px / 1.1, 0.0, 1.0);
      a = select(a * 0.85, vec3f(0.17, 0.172, 0.175) * mix(select(0.6 + 1.1 * slat, 0.12, slat < 0.42), 0.75, soft), edge > 0.0);
      joint = cityLine(abs(edge), 0.12, pxl); lip = cityLine(abs(edge + 0.65), 0.09, pxl);
    }
    let pipe = (c.z - 0.62) * 25.0;
    if (two) { a *= 1.0 - 0.5 * smoothstep(0.55, 0.6, c.z) * (1.0 - smoothstep(0.735, 0.76, c.z)); }
    else if (pipe > 0.0 && pipe < 3.0) {
      let round_ = fract(pipe); let clip = cityLine(cityCell(s + 0.25 * ring, ring * 0.5), 0.7, pxl);
      a = mix(vec3f(0.31, 0.265, 0.225), vec3f(0.33, 0.33, 0.33), clip) * (0.08 + 1.5 * round_ * (1.0 - smoothstep(0.8, 1.0, round_)) + 0.6 * cityLine(abs(round_ - 0.74) * high / 25.0, 0.16, px)) * mix(1.0, 0.75 + 0.5 * run.r, 1.0 - clip);
      joint = cityLine(abs(cityCell(s + 0.25 * ring, ring * 0.5) - 0.8), 0.12, pxl); lip = 0.0;
    }
    a *= mix(1.0, 0.55, step(c.z, 0.1));
    joint = max(joint, cityLine(abs(up - 0.1 * high), 0.2, px)); lip = max(lip, cityLine(abs(up - 0.1 * high + 0.4), 0.14, px));
  } else {
    let over = c.y * high * 0.62; let foot = high * 0.6 - abs(over); let row = floor(over / 16.0 + 0.5); let t = s + (select(0.0, ring * 0.5 * fract(row * 0.5) * 2.0, n.z > 0.0));
    q = at.xy;
    let beam = exp(-(to * to) / sq(lamp * 0.27));
    let mark = cityNoise(vec2f(s * 0.03, over * 0.06));
    if (n.z > 0.0) {
      lum = (beam.x + beam.y) * (0.75 * exp(-sq(foot / 30.0)) + 0.16) + 0.07;
      let xs = cityCell(t, ring); let ys = cityCell(over + 8.0, 16.0); let bolt = length(vec2f(xs - 0.9, ys - 0.9));
      let run = cityGrainOf(vec2f(s / 300.0, over / 9.0), pxl / 60.0);
      a = vec3f(0.32, 0.345, 0.37) * (0.82 + 0.3 * cityHash(vec2f(floor(t / ring), row))) * mix(1.1, 0.68, smoothstep(0.4, 0.8, mark)) * (1.0 - 0.22 * smoothstep(0.55, 0.85, run.g));
      joint = max(max(cityLine(xs, 0.12, pxl), cityLine(ys, 0.12, px)), 0.7 * cityLine(bolt, 0.28, pxl));
      lip = max(max(cityLine(abs(xs - 0.25), 0.08, pxl), cityLine(abs(ys - 0.25), 0.08, px)), cityLine(length(vec2f(xs - 0.86, ys - 0.84)), 0.15, pxl));
      let drain = 1.9 - abs(abs(c.y) - 0.86) * high * 0.62;
      if (drain > -0.4 && c.z < 0.03) { a = vec3f(0.2) * (select(1.5, mix(select(0.1, 1.5, cityCell(s, 1.6) < 0.36), 0.5, clamp(pxl / 0.8, 0.0, 1.0)), drain > 0.0)); joint = 0.0; lip = 0.0; }
      shine = smoothstep(0.35, 0.7, mark) * 0.5 + 0.12;
    } else {
      lum = (beam.x + beam.y) * 0.42 * exp(-foot / 20.0) + 0.05;
      a *= mix(0.45, 1.0, smoothstep(3.0, 3.4, x));
      joint = max(cityLine(abs(x - 3.2), 0.25, pxl), 0.7 * cityLine(cityCell(over, 14.0), 0.14, px));
      lip = cityLine(cityCell(over + 0.3, 14.0), 0.1, px);
    }
  }
  var grit = cityGrainOf(q / 19.0, sqrt(px * pxl) / 19.0).b;
  if (px < 0.06) { grit = mix(grit, cityGrainAt(q.yx / 4.1).b, 0.5 * (1.0 - px / 0.06)); }
  a = a * (0.72 + 0.56 * grit) * (1.0 - 0.8 * joint) + 0.16 * lip * (1.0 - joint);
  let tint = cityInsideTint(c.x);
  return a * (tint * (2.6 * lum / (1.0 + 0.3 * lum)) + mix(vec3f(0.3, 0.32, 0.35), tint, 0.22) * 0.4 + bolts) + tint * lum * shine * (0.6 + 0.8 * grit) * sq(sq(1.0 - face)) * 0.5;
}
// (by night the moon is no lamp: it lights roofs, and hardly the walls down in a street)
fn citySun(at: vec3f) -> f32 { return 1.0 - smoothstep(0.42, 0.68, P.cityLit.x) * (0.55 + 0.35 * (1.0 - smoothstep(-160.0, 20.0, at.z))); }
fn cityMirror(r: vec3f, rough: f32, lit: f32, deep: f32) -> vec3f {
  let way = P.sunDir.xy / max(length(P.sunDir.xy), 0.001);
  let side = 0.5 + 0.5 * dot(r.xy, way); let soft = 0.08 + 0.5 * rough;
  let low = mix(P.ambient * 1.05, P.fogTint * 1.1, mix(0.18, 1.0, side * side)); let high = P.ambient * 1.15;
  var c = mix(low, high, smoothstep(0.0, 0.55 + soft, r.z));
  c = mix(c * 0.2, c, smoothstep(-soft, 0.06 + soft * 0.4, r.z));
  c *= 1.0 - 0.8 * clamp(deep * 3.0, 0.0, 1.0) * (1.0 - smoothstep(0.1, 0.75, r.z));
  c = mix(c, P.deepHaze.rgb * 1.6 + P.deepShade.rgb * 0.25, deep);
  if (rough < 0.42 && deep < 0.5) {
    // (a smooth one: roofs before the low sky, and the clouds over them)
    let clear = 1.0 - smoothstep(0.18, 0.42, rough); let wide = max(length(r.xy), 0.001);
    let roofs = 0.05 + 0.3 * sq(cityHash(floor(vec2f(r.x, r.y) / wide * 9.0 + 40.0))) + 0.1 * cityHash(floor(vec2f(r.y, r.x) / wide * 23.0 + 70.0));
    let cloud = smoothstep(0.42, 0.78, cityNoise(r.xy / (max(r.z, 0.0) + 0.22) * 1.7 + 30.0)) * smoothstep(0.05, 0.3, r.z) * (1.0 - deep);
    c = mix(c, c * 1.12 + P.sunColor * 0.32 + P.ambient * 0.06, cloud * clear);
    c *= 1.0 - 0.62 * clear * (1.0 - smoothstep(roofs - 0.012, roofs + 0.012, r.z)) * smoothstep(-0.3, 0.0, r.z);
  }
  if (lit <= 0.0) { return c; }
  let s = max(dot(r, P.sunDir), 0.0);
  return c + P.sunColor * lit * pow(s, mix(700.0, 7.0, sqrt(rough))) * mix(5.0, 0.55, sqrt(rough));
}
fn cityLevel(n: vec3f) -> f32 { return 1.0 - 0.65 * smoothstep(0.85, 0.97, n.z) * smoothstep(0.25, 0.5, P.sunDir.z); }
fn cityNight(n: vec3f) -> f32 { return 1.0 - 0.6 * smoothstep(0.75, 0.95, n.z) * smoothstep(0.42, 0.68, P.cityLit.x); }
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
  let far = clamp(dist / 9000.0 - 0.35, 0.0, 0.8); let from0 = 1.0 - P.cityLit.x;
  if (number < from0 - 0.03 && far <= 0.0) { return vec3f(0.0); }
  let on = smoothstep(from0 - 0.03, from0 + 0.03, number); let up = clamp((number - from0) / max(P.cityLit.x, 0.05), 0.0, 1.0);
  let near = mix(vec3f(1.0, 0.9, 0.76), vec3f(0.95, 1.03, 1.16), up * up) * on * (0.16 + 0.84 * pow(up, 1.5));
  return tone * mix(near, vec3f(number * P.cityLit.x * 0.9), far) * P.cityLit.y;
}
fn cityRoad(at: vec2f, dist: f32) -> vec3f {
  let far = clamp(dist / 3000.0, 0.0, 1.0); let e = abs(at.y);
  let row = exp(-sq(abs(e - 0.8) / (0.07 + 0.2 * far))); let lamp = mix(exp(-sq(abs(fract(at.x / 8.0) - 0.5) * 8.0)), 0.3, far);
  return vec3f(1.0, 0.76, 0.46) * (1.7 * row * lamp + 0.13 * exp(-sq(abs(e - 0.7) / 0.45))) * P.cityLit.z;
}
// What the streets throw on the foot of the houses beside them. (The edge of a step gets none: it would be a bright line.)
fn cityFoot(albedo: vec3f, n: vec3f, z: f32) -> vec3f {
  if (z < 0.8 || z > 45.0) { return vec3f(0.0); }
  return albedo * vec3f(1.0, 0.68, 0.38) * P.cityLit.z * 1.1 * exp(-max(z, 0.0) / 13.0) * smoothstep(0.8, 3.0, z) * (1.0 - abs(n.z));
}`;

// how much rougher a wall looks with the distance: the small shapes in it are lost, and what they mirrored would flicker
export const CITY_FAR = 'min(0.35, distance(at, eye) / 9000.0)';
