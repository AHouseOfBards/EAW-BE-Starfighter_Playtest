// The light a plant is in, in WebGPU (game/sflandplant.js SUNLIT and PLANT_LIGHT, game/sflandroof.js ROOF_GLSL): change both together.
// game/sflandroof.js: what is over a place in a wood, its mist, and what a wet face shows of the sky. `of`: the block that has `deep`.
export const roofWgsl = of => `
fn skyAt(at: vec2f) -> vec4f { return textureSampleLevel(roofT, roofS, at * ${of}.deep.w + 0.5, 0.0); }
fn skyOver(r: vec4f, n: vec3f, h: f32) -> f32 {
  let high = smoothstep(30.0, 300.0, h);
  return mix(1.0, mix(0.34 + 0.8 * r.r, 1.0, high) * clamp(1.0 + 1.1 * (1.0 - high) * dot(n.xy, r.gb * 2.0 - 1.0), 0.45, 1.7), ${of}.deep.y);
}
fn thrown(p: vec2f) -> f32 { return select(1.0 - smoothstep(-300.0, 0.0, max(abs(p.x) - 0.5 / ${of}.deep.w, abs(p.y) - floor(${of}.deep.z))), 1.0, ${of}.deep.y <= 0.0); }
fn inWood(p: vec3f, h: f32, sun: vec3f) -> f32 {
  if (${of}.deep.y <= 0.0) { return 1.0; }
  let low = max(sun.z, 0.3); let q = p.xy - sun.xy * (p.z / low);
  let n = 0.5 + 0.25 * sin(q.x * 0.061 + 2.0 * sin(q.y * 0.037)) + 0.25 * sin(q.y * 0.071 + 2.0 * sin(q.x * 0.043));
  let gets = pow(max(skyAt(p.xy + sun.xy / low * 60.0).r, 0.02), 1.4 * max(0.0, 1.0 - h / 320.0) / low);
  return mix(1.0, smoothstep(-0.22, 0.22, gets - n), ${of}.deep.y);
}
fn mistAt(r: vec4f, h: f32, far: f32) -> f32 { let q = far / 720.0; return fract(${of}.deep.z) * (1.0 - exp(-q * q)) * exp(-h / (60.0 + 190.0 * r.a)) * (0.3 + 0.7 * r.a); }
fn wetOf(n: vec3f, v: vec3f, sky: vec3f) -> vec3f {
  let r = reflect(v, n);
  let edge = 1.0 - max(dot(n, -v), 0.0); let f = 0.03 + 0.97 * edge * edge * edge * edge * edge; var top = max(dot(n, normalize(vec3f(0.0, 0.0, 1.0) - v)), 0.0);
  top *= top; top *= top; top *= top; top *= top;
  return sky * (0.6 * f * smoothstep(-0.25, 0.5, r.z) + 0.2 * top);
}
`;

export const SUNLIT_WGSL = `fn sunlit(wp: vec3f, h: f32) -> f32 {
  if (P.shadowOn < 0.5) { return 1.0; }
  let least = max(P.shadowOn - 1.0, 0.0); let past = mix(least, 1.0, inWood(wp, h, P.sunDir)); let p = (P.shadowMatrix * vec4f(wp, 1.0)).xyz;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) { return past; }
  let e = min(p.xy, 1.0 - p.xy);
  return mix(past, mix(past, 1.0, thrown(wp.xy)) * mix(least, 1.0, textureSampleCompareLevel(shadowMap, shadowS, p.xy, p.z - 0.0022)), smoothstep(0.0, 0.05, min(e.x, e.y)));
}`;

// (from `bark`, its picture's colour, and `i`, which has vWorld, vLeaf, vOwn and vLit)
export const PLANT_LIGHT_WGSL = `var over = vec4f(1.0, 0.5, 0.5, 0.0); var sky = 1.0; var mist = 0.0; var wet = 0.0; let bushy = step(1.3, D.look.y);
  if (D.deep.y > 0.0) {
    over = skyAt(i.vWorld.xy); sky = skyOver(over, n, i.vOwn.w) * (1.0 - D.deep.y * mix(0.72 * exp(-i.vOwn.w / 5.0), 0.6 * exp(-i.vOwn.w / 3.0) * bushy, i.vLeaf.w)); mist = mistAt(over, i.vOwn.w, far);
    let grey0 = dot(bark, vec3f(0.3, 0.59, 0.11));
    bark = mix(bark, vec3f(0.2, 0.14, 0.09) * (0.5 + 2.0 * grey0), 0.75 * (1.0 - i.vLeaf.w) * exp(-i.vOwn.w / 2.6));
    wet = D.deep.x * mix(0.6, 1.0, max(over.r, smoothstep(60.0, 260.0, i.vOwn.w)));
    bark = max(mix(vec3f(dot(bark, vec3f(0.3, 0.59, 0.11))), bark, 1.0 + 0.3 * wet), vec3f(0.0)) * (1.0 - wet * mix(0.26, 0.12, i.vLeaf.w));
  }
  let up = n.z; let open = i.vLit * sunlit(i.vWorld + n * 2.0 + P.sunDir * 12.0 * i.vLeaf.w, i.vOwn.w); let s = dot(n, P.sunDir);
  var soft = (P.ambient + P.fillColor * max(0.0, 0.25 + 0.5 * up + 0.3125 * (1.5 * up * up - 0.5))) * mix(0.82, 1.0, open);
  soft = mix(soft, vec3f(dot(soft, vec3f(0.3, 0.59, 0.11))) * 1.12, 0.45 * i.vLeaf.w);
  let above = (P.ambient + P.fillColor) * sky; soft *= sky;
  let sun = mix(max(s, 0.0), max(0.0, (s + 0.4) / 1.4), i.vLeaf.w); let through = pow(max(dot(v, P.sunDir), 0.0), 5.0) * i.vLeaf.w * 0.7;
  var c = bark * mix(vec3f(1.0), D.look.w * i.vOwn.rgb, i.vLeaf.w);
  c *= D.emissive * 2.0 + D.diffuse * (soft * i.vLeaf.y * (1.0 - 0.45 * (1.0 - i.vLeaf.w) * exp(-i.vOwn.w * 0.25)) + P.sunColor * (0.09 * i.vLeaf.w + open * (sun * mix(1.0, i.vLeaf.y, 0.6) + through * vec3f(1.0, 1.1, 0.55))));
  c += bark * D.look.w * i.vOwn.rgb * above * vec3f(0.16, 0.18, 0.08) * (D.deep.y * bushy * i.vLeaf.w * i.vLeaf.y);
  if (D.cloudAt.z > 0.0) { c *= textureSampleLevel(cloudMapT, cloudMapS, (i.vWorld.xy + D.cloudAt.xy) / D.cloudAt.z, 0.0).rgb; }
  let grey = 1.0 - smoothstep(0.02, 0.1, 1.0 - P.sunColor.b / max(P.sunColor.r, 0.01));
  c = mix(c, vec3f(dot(c, vec3f(0.3, 0.59, 0.11))), 0.36 * grey * i.vLeaf.w * (1.0 - 0.5 * D.deep.y));
  let top = max(c.r, max(c.g, c.b)); let much = (top - min(c.r, min(c.g, c.b))) / max(top, 0.001);
  let most = mix(mix(0.34, 0.44, smoothstep(0.32, 0.56, dot(P.fogTint, vec3f(0.3, 0.59, 0.11)))), 0.5, D.deep.y);
  if (much > most) { c = mix(c, mix(vec3f(dot(c, vec3f(0.3, 0.59, 0.11))), c, (most + (much - most) * 0.4) / much), i.vLeaf.w); }
  c += bark * mix(vec3f(1.0), D.look.w * i.vOwn.rgb, i.vLeaf.w) * lamp * 2.6;
  if (wet > 0.0) { c += wetOf(n, v, above) * wet * mix(0.55 + 0.45 * smoothstep(0.1, 0.4, dot(bark, vec3f(1.0))), 0.4 * smoothstep(0.35, 0.8, dot(bark, vec3f(1.0)) * D.look.w), i.vLeaf.w); }
  let clear = select(1.0, clamp((P.fogRange.y - far) / max(1.0, P.fogRange.y - P.fogRange.x), 0.0, 1.0), P.fogRange.y > 0.0);
  let to = i.vWorld.xy - P.cameraPosition.xy; let side = clamp(dot(to, P.sunDir.xy) / max(length(to) * length(P.sunDir.xy), 0.0001), 0.0, 1.0);
  return vec4f(mix(P.fogTint + D.hazeSun * side * side * side, c, clear * (1.0 - mist)), 1.0);`;

// Twin of sflandplant.js TUFTS.
export const TUFTS_WGSL = `fn tufts(p: vec3f) -> f32 {
  let q = p * vec3f(1.25, 1.25, 0.5) + 1.4 * sin(p.yzx * 0.6 + vec3f(0.0, 2.1, 4.2)); let s = sin(q + 0.6 * q.zxy);
  return clamp(smoothstep(-2.3, 2.3, s.x + s.y + s.z), 0.002, 0.998);
}`;
