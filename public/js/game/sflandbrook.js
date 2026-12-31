// The running water of our own land maps (sfremake.js): streams and pools whose sheets lie in the map as models. Its bed
// shows through it, moved by the ripples, and goes dark where it is deep; it has the wood and the sky over it in it, more the
// flatter it is looked at; ripples run down it with the stream, and break white in the shallows. Nothing is mirrored for it.
import * as THREE from 'three';
import { ROOF, ROOF_GLSL } from './sflandroof.js';
import { lighting } from '../model.js';

// (as the models' own: across it 0.5 to 1.5, along it one to every 96 units, falling the way it runs. Where one bends over
// into a fall it is one sheet with it, and along it 0 is where it bends)
const time = { value: 0 };
// How much of a shaft of sun there is to see: all of it on a fair day, less under a lower or weaker sun, and none in rain, a
// storm or at night. `own`, `now`: the map's environment as it is, and as the weather makes it.
const beam = { value: 1 };
const lit = env => (env?.lights?.[0] ? 0.3 * env.lights[0].color[0] + 0.59 * env.lights[0].color[1] + 0.11 * env.lights[0].color[2] : 0);
export function shaftLight(own, now) {
  const was = lit(own),
    through = was > 0 ? lit(now) / was : 0,
    k = Math.min(1, Math.max(0, (through - 0.45) / 0.5));
  // (the sun's alone, high or low: by moonlight, 0.36 on Endor, there are none)
  beam.value = k * Math.min(1, Math.max(0, (was - 0.42) / 0.24));
  return beam.value;
}
export const brookTick = dt => (time.value = (time.value + dt) % 3600);
// What of it the model `file` is: 0 a pool, 1 a stream, 1.25 its mouth, which lies on a lake and thins out over it (along it 0 is where nothing of it is left), 2 a stream and its fall, 3 a veil before one, 4 foam, 5 spray, 6 a shaft of sun.
export const brookKind = file => (/_SHAFT_/i.test(file) ? 6 : /POOL/i.test(file) ? 0 : /MOUTH/i.test(file) ? 1.25 : /LIP|FALL/i.test(file) ? 2 : /VEIL/i.test(file) ? 3 : /FOAM/i.test(file) ? 4 : /MIST/i.test(file) ? 5 : 1);

// (gpu/programs-sf.js has its twin for WebGPU: change both together)
const VERT = `
  varying vec2 vUv; varying vec3 vWorld;
  void main() { vec4 at = instanceMatrix * vec4(position, 1.0); vUv = uv; vWorld = at.xyz; gl_Position = projectionMatrix * viewMatrix * at; }`;
const FRAG = `
  uniform sampler2D bed; uniform float time, runs, beam;
  uniform vec3 sunDir, sunColor, fillColor, ambient, fogTint; uniform vec2 fogRange;
  uniform highp sampler2DShadow shadowMap; uniform mat4 shadowMatrix; uniform float shadowOn;
  varying vec2 vUv; varying vec3 vWorld;
  ${ROOF_GLSL}
  float sunlit(vec3 wp) {
    if (shadowOn < 0.5) return 1.0;
    vec3 p = (shadowMatrix * vec4(wp, 1.0)).xyz;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
    vec2 e = min(p.xy, 1.0 - p.xy);
    return mix(1.0, texture(shadowMap, vec3(p.xy, p.z - 0.0022)), smoothstep(0.0, 0.05, min(e.x, e.y)));
  }
  float dot4(vec2 c) { vec3 q = fract(vec3(c.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  // (smooth noise, 0 to 1, and how it rises)
  vec3 rise(vec2 p) {
    vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f), g = 6.0 * f * (1.0 - f);
    float a = dot4(i), b = dot4(i + vec2(1.0, 0.0)), c = dot4(i + vec2(0.0, 1.0)), d = dot4(i + vec2(1.0, 1.0)), k = a - b - c + d;
    return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, g * (vec2(b - a, c - a) + k * u.yx));
  }
  void main() {
    vec3 to = cameraPosition - vWorld; float far = length(to); vec3 eye = to / far;
    vec4 fallen = vec4(0.0); float turn = 0.0;
    // (what falls or lies in the air: 2 a stream that falls, 3 the white veils before it, 4 the foam where it strikes, 5 spray, 6 a shaft of sun)
    if (runs > 1.5) {
      vec3 lit = ambient + fillColor * 0.6 + sunColor * sunlit(vWorld + vec3(0.0, 0.0, 6.0)) * 0.4;
      float hazy = fogRange.y > 0.0 ? clamp((fogRange.y - far) / max(1.0, fogRange.y - fogRange.x), 0.0, 1.0) : 1.0, soft = 1.0 - smoothstep(300.0, 900.0, far), alpha;
      vec3 col0;
      if (runs > 5.5) {
        // (gone where a sheet of it is looked at along itself: that was a hard bright line in the sky)
        col0 = texture2D(bed, vUv).rgb; alpha = smoothstep(0.08, 0.6, abs(dot(normalize(cross(dFdx(vWorld), dFdy(vWorld))), eye)));
        gl_FragColor = vec4(col0 * hazy * beam, alpha); return;
      } else if (runs > 4.5) {
        vec2 d = vUv * 2.0 - 1.0;
        float puff = rise(vec2(vWorld.x + vWorld.y, vWorld.z - time * 5.0) / 13.0 + time * 0.15).x * 0.65 + rise(vec2(vWorld.x - vWorld.y, vWorld.z - time * 8.0) / 5.0).x * 0.35;
        alpha = pow(max(0.0, 1.0 - length(d)), 1.3) * smoothstep(0.15, 0.85, puff) * 0.5;
        col0 = mix(fogTint, vec3(0.93, 0.96, 0.97), 0.6) * lit * 1.05;
      } else if (runs > 3.5) {
        float g = vUv.y * 96.0 / 40.0, w = 0.55 * rise(vWorld.xy / 5.5 + time * vec2(0.7, -0.5)).x + 0.45 * rise(vWorld.xy / 1.9 - time * vec2(0.9, 0.6)).x;
        alpha = smoothstep(g * 0.95 - 0.12, g * 0.95 + 0.2, w) * (1.0 - smoothstep(0.75, 1.0, g)) * 0.92;
        col0 = mix(vec3(0.6, 0.7, 0.7), vec3(0.95, 0.97, 0.97), w) * lit;
      } else {
        // (strands of three sizes, the thin ones the faster, wavering; more and more of them apart the longer it has fallen)
        float along = vUv.y * -96.0, fell = max(0.0, along), thin = runs - 2.0, x = (vUv.x - 1.0) * 74.0 + 0.5 * (rise(vec2(vUv.x * 11.4, along / 17.0 - time * 2.2)).x - 0.5);
        float y = along - time * 46.0; turn = mix(smoothstep(-9.0, 7.0, along), 1.0, thin);
        vec3 f1 = rise(vec2(x / 6.5 + 40.0, y / 90.0)), f2 = rise(vec2(x / 2.1 + 70.0, (y - time * 9.0) / 52.0)), f3 = rise(vec2(x / 0.75 + 90.0, (y - time * 17.0) / 24.0));
        float d = 0.42 * f1.x + 0.36 * f2.x + 0.22 * mix(0.5, f3.x, soft), apart = smoothstep(0.0, 70.0, fell);
        float low = mix(0.14, 0.3, apart) + 0.13 * thin;
        alpha = smoothstep(low, low + 0.2, d) * mix(0.96, 0.72, thin);
        // (whole where it bends over; its sides are strands too, and no veil has a top edge)
        alpha = mix(1.0, alpha, mix(smoothstep(0.0, 16.0, along), 1.0, thin));
        alpha *= mix(smoothstep(0.0, 7.0, 46.0 - abs(vUv.x - 1.0) * 74.0 + 16.0 * (f1.x - 0.5) + 9.0 * (f2.x - 0.5) + 30.0 * (1.0 - turn)), smoothstep(6.0, 34.0, along + 14.0 * (f2.x - 0.5)), thin);
        // (clear at its lip, where the rock shows dark through it, and white once it is broken up)
        float white = clamp(smoothstep(low + 0.02, low + 0.36, d) * mix(0.1, 1.0, smoothstep(0.0, 22.0, fell)) + 0.35 * thin, 0.0, 1.0);
        col0 = mix(vec3(0.13, 0.19, 0.17), vec3(0.93, 0.96, 0.97), white) * lit * mix(0.8, 1.0, f2.x);
      }
      fallen = vec4(mix(fogTint, col0, hazy), alpha);
      if (runs > 2.5) { gl_FragColor = fallen; return; }
    }
    vec2 ux = dFdx(vUv), uy = dFdy(vUv);
    // (up the stream, along the ground: where the picture runs only lengthwise)
    vec2 up = (dFdx(vWorld).xy * uy.x - dFdy(vWorld).xy * ux.x) * sign(ux.y * uy.x - uy.y * ux.x);
    up = dot(up, up) > 1e-12 ? normalize(up) : vec2(1.0, 0.0);
    vec2 aside = vec2(-up.y, up.x), q = vec2((vUv.x - 1.0) * 74.0, vUv.y * 96.0);
    if (runs < 0.5) q = vWorld.xy;
    float fade = 1.0 / (1.0 + far * far / 160000.0), flow = min(runs, 1.0);
    vec3 a = rise(vec2(q.x / 9.0, (q.y + time * 15.0 * flow) / 17.0 + time * 0.3 * (1.0 - flow))), b = rise(vec2(q.x / 3.7 + 5.0, (q.y + time * 24.0 * flow) / 6.0 - time * 0.5)), c = rise(vec2(q.x / 1.5 + 9.0, (q.y + time * 31.0 * flow) / 2.4 + time * 0.8));
    vec2 s = a.yz * vec2(0.11, 0.06) + b.yz * vec2(0.12, 0.08) + c.yz * vec2(0.1, 0.07) * fade;
    vec3 n = normalize(vec3(-(aside * s.x + up * s.y) * mix(0.16, 0.6, fade), 1.0));
    float shoal = rise(vec2(q.x / 23.0 + 3.0, q.y / 60.0)).x, depth = clamp(1.0 - abs(vUv.x - 1.0) * 1.5, 0.0, 1.0);
    // (a pool is shallow at its edge)
    if (runs < 0.5) depth = 1.0 - smoothstep(0.2, 0.62, vUv.y);
    depth = depth * (0.35 + 1.1 * shoal);
    float down = max(eye.z, 0.0), F = 0.03 + 0.97 * pow(1.0 - max(dot(n, eye), 0.0), 5.0), open = sunlit(vWorld);
    vec3 light = ambient + fillColor * 0.6 + sunColor * open * max(sunDir.z, 0.0);
    // (its bed, seen where the ripples bend it to)
    vec3 stones = texture2D(bed, (vWorld.xy - eye.xy / max(eye.z, 0.3) * 4.0 * depth - n.xy * 9.0 * (0.4 + depth)) / 58.0).rgb;
    float path = depth * (0.9 + 0.9 / max(eye.z, 0.35));
    vec3 bodyLit = stones * light * 0.8 * exp(-path * vec3(0.8, 0.5, 0.58)) + vec3(0.07, 0.115, 0.095) * light * (1.0 - exp(-path));
    // (what stands and shines over it, 200 up: boughs, and the sky between them)
    vec3 r = reflect(-eye, n); r.z = max(r.z, 0.06);
    vec2 roof = vWorld.xy + r.xy / r.z * min(200.0, 60.0 + far * 0.4);
    float gaps = 0.62 * rise(roof / 46.0).x + 0.38 * rise(roof / 13.0).x, sky = smoothstep(0.42, 0.74, gaps + 0.12 * r.z);
    // (looked at flat, one dot has many of them in it)
    vec2 fx = dFdx(roof), fy = dFdy(roof);
    sky = mix(sky, 0.34, smoothstep(2.0, 16.0, max(length(fx), length(fy)))); gaps = mix(gaps, 0.5, smoothstep(2.0, 16.0, max(length(fx), length(fy))));
    vec3 over = mix(vec3(0.075, 0.095, 0.06) * (0.6 + gaps) + 0.12 * fogTint * (1.0 - r.z), fogTint * 1.25, sky);
    float h = max(dot(n, normalize(eye + sunDir)), 0.0001);
    vec3 col = mix(bodyLit, over, F) + sunColor * open * (pow(h, 500.0) * 2.6 + pow(h, 60.0) * 0.07);
    // (white where it runs over stones just under it: a lace of bubbles, torn open, whose holes show the water)
    // (and all over it where it runs down a step)
    float tilt = runs > 1.5 ? 0.0 : smoothstep(0.05, 0.17, length(vec2(dFdx(vWorld.z) * dFdy(vWorld).y - dFdy(vWorld.z) * dFdx(vWorld).y, dFdy(vWorld.z) * dFdx(vWorld).x - dFdx(vWorld.z) * dFdy(vWorld).x)) / max(abs(dFdx(vWorld).x * dFdy(vWorld).y - dFdx(vWorld).y * dFdy(vWorld).x), 1e-9));
    float rough = smoothstep(0.56, 0.98, 0.42 * tilt + shoal * 0.35 + 0.65 * rise(vec2(q.x / 7.0 + 40.0, q.y / 26.0)).x + 0.08 * (b.x - 0.5)) * flow, froth = smoothstep(0.42, 0.8, 0.6 * b.x + 0.4 * c.x + 0.25 * rough);
    vec2 w = vec2(q.x * 0.8 + q.y * 0.6, q.y * 0.8 - q.x * 0.6) + time * 13.0 * flow * vec2(0.6, 0.8) + 2.6 * vec2(rise(q / 2.7 + 11.0).x, rise(q / 2.3 + 51.0).x); float lace = 1.0 - min(abs(rise(w / vec2(3.1, 2.6)).x - 0.5), abs(rise(w / vec2(1.4, 1.2) + 31.0).x - 0.5) * 1.3) * 4.2;
    lace = mix(0.45, clamp(lace, 0.0, 1.0), 1.0 / (1.0 + far * far / 40000.0));
    col = mix(col, vec3(0.7, 0.75, 0.74) * light, rough * froth * (0.16 + 0.5 * lace));
    float clear = fogRange.y > 0.0 ? clamp((fogRange.y - far) / max(1.0, fogRange.y - fogRange.x), 0.0, 1.0) : 1.0;
    if (deep.y > 0.0) { vec4 r0 = skyAt(vWorld.xy); col *= mix(1.0, skyOver(r0, vec3(0.0, 0.0, 1.0), 0.0), 0.7); clear *= 1.0 - mistAt(r0, 0.0, far); }
    // (a mouth: less of it the further out it is, torn by the lake's own water, and none along its sides)
    float left = 1.0;
    if (runs > 1.1 && runs < 1.5) left = smoothstep(0.0, 190.0, q.y + 90.0 * (rise(vWorld.xy / 41.0).x - 0.6) + 26.0 * (rise(vWorld.xy / 9.0).x - 0.5)) * mix(1.0 - smoothstep(0.4, 0.95, abs(vUv.x - 1.0)), 1.0, smoothstep(110.0, 210.0, q.y));
    gl_FragColor = mix(vec4(mix(fogTint, col, clear), left), fallen, turn);
  }`;

// What such water is drawn with, `from` its model's own material, whose picture is its bed. `kind`: brookKind.
export function brookLook(from, kind) {
  const { sunDir, sunColor, fillColor, ambient, fogTint, fogRange, shadowMap, shadowMatrix, shadowOn } = lighting;
  return new THREE.ShaderMaterial({ name: 'sfBrook', vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, blending: kind === 6 ? THREE.AdditiveBlending : THREE.NormalBlending, transparent: kind > 1, depthWrite: kind <= 1 || kind === 2, uniforms: { bed: from.uniforms.map, time, runs: { value: kind }, beam, ...ROOF, sunDir, sunColor, fillColor, ambient, fogTint, fogRange, shadowMap, shadowMatrix, shadowOn } });
}
