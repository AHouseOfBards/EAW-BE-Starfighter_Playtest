// What the Hero abilities' looks are drawn with (sfherofx.js says which, where and when): bands of light, balls of energy
// about a craft, a skin of light on its own hull, and flat fronts and flares. Each is one batch and one shader, with its
// shapes made of one sheet of noise painted at load (no picture files), so that nothing has a hard edge or a flat fill.
// The light an effect throws on the hulls near it goes to the engine's own point lights (heroLamp).
//
// (each shader has a WebGPU twin in gpu/programs-sf.js, under the same name: change both together)
import * as THREE from 'three';
import { len } from './sfquickmath.js';
import { boltLights, lighting } from '../model.js';
import { extraFxOn } from './extrafx.js';
import { SF_PREFS } from './sfprefs.js';
import { wrap } from './sfheroshape.js';

// ---- the noise: red soft clouds, green thin veins, blue fine grain; each from 0 to 1, and it repeats
const SIDE = 256;
let grainMade = null;
function grain() {
  if (grainMade) return grainMade;
  const hash = (x, y, s) => {
    let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1440662683)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  // (`n` cells across, the last joined to the first)
  const layer = (n, s) => (x, y) => {
    const X = (x / SIDE) * n,
      Y = (y / SIDE) * n,
      i = Math.floor(X),
      j = Math.floor(Y),
      u = X - i,
      v = Y - j,
      a = u * u * (3 - 2 * u),
      b = v * v * (3 - 2 * v),
      i1 = (i + 1) % n,
      j1 = (j + 1) % n;
    return (hash(i, j, s) * (1 - a) + hash(i1, j, s) * a) * (1 - b) + (hash(i, j1, s) * (1 - a) + hash(i1, j1, s) * a) * b;
  };
  const soft = [4, 8, 16, 32, 64].map((n, k) => layer(n, 11 + k)),
    vein = [5, 10, 20, 40].map((n, k) => layer(n, 31 + k)),
    fine = [64, 128].map((n, k) => layer(n, 51 + k)),
    F = [0, 1, 2].map(() => new Float32Array(SIDE * SIDE));
  for (let y = 0, o = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++, o++) {
      let k = 0.5;
      for (const f of soft) ((F[0][o] += f(x, y) * k), (k *= 0.5));
      k = 0.55;
      for (const f of vein) ((F[1][o] += (1 - Math.abs(2 * f(x, y) - 1)) ** 2 * k), (k *= 0.5));
      F[2][o] = fine[0](x, y) * 0.5 + fine[1](x, y) * 0.5;
    }
  const data = new Uint8Array(SIDE * SIDE * 4);
  F.forEach((f, c) => {
    let lo = Infinity,
      hi = -Infinity;
    for (const v of f) ((lo = Math.min(lo, v)), (hi = Math.max(hi, v)));
    for (let o = 0; o < f.length; o++) data[o * 4 + c] = ((f[o] - lo) / (hi - lo)) * 255;
  });
  for (let o = 3; o < data.length; o += 4) data[o] = 255;
  const t = new THREE.DataTexture(data, SIDE, SIDE, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return (grainMade = t);
}

const LIGHT = {
  transparent: true,
  depthWrite: false,
  side: THREE.DoubleSide,
  blending: THREE.CustomBlending,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  // (the picture's own alpha is left as it was)
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor
};

// ---- bands of light. Each piece runs from one point to the next with the way it is bent at both, so that a row of them
// is one smooth band, turned to the eye. `style`: 0 plasma, streaming along it; 1 an electric arc; 2 vapour that tears as
// it thins; 3 packets of data; 4 smoke, which hides what is behind it; 5 a spark, thin at both ends.
export const BAND = { plasma: 0, arc: 1, vapour: 2, data: 3, smoke: 4, spark: 5 };
const BAND_VERT = `attribute vec4 bandA; attribute vec4 bandB; attribute vec4 bendA; attribute vec4 bendB; attribute vec4 bandTint; attribute vec4 bandLook;
  varying vec4 vP; varying vec4 vTint; varying vec2 vLook;
  void main() {
    float y = position.y;
    vec3 p = (viewMatrix * vec4(mix(bandA.xyz, bandB.xyz, y), 1.0)).xyz, w = (viewMatrix * vec4(mix(bendA.xyz, bendB.xyz, y), 0.0)).xyz;
    float far = length(p), wide = mix(bandA.w, bandB.w, y), s = max(wide, far * 0.0008);
    vec3 side = cross(w, p / max(far, 1e-3));
    float l = length(side);
    side = l > 1e-4 ? side / l : vec3(1.0, 0.0, 0.0);
    // (it is gone before it comes too near the eye, where it would be a bar across the picture)
    // (nor seen from its end, where it would fold over itself)
    float near = smoothstep(1.5, 9.0, far / (1.0 + wide)) * smoothstep(0.03, 0.2, l);
    vP = vec4(position.x, mix(bendA.w, bendB.w, y), y, far);
    vTint = vec4(bandTint.rgb, mix(bandTint.a, bandLook.x, y) * near * mix(0.35, 1.0, wide / s)); vLook = vec2(bandLook.y, bandLook.z);
    gl_Position = projectionMatrix * vec4(p + side * position.x * s, 1.0); }`;
const BAND_FRAG = `uniform sampler2D grain; varying vec4 vP; varying vec4 vTint; varying vec2 vLook;
  float hash(float p) { return fract(sin(p * 12.9898) * 43758.5453); }
  void main() {
    float x = vP.x, u = vP.y, t = vLook.y, s = vLook.x, g = max(0.0, 1.0 - x * x), A = vTint.a;
    float slow = s > 1.5 ? 0.12 : 1.0;
    vec4 n1 = texture2D(grain, vec2(u * 0.09 - t * 1.1 * slow, x * 0.16 + 0.3)), n2 = texture2D(grain, vec2(u * 0.21 - t * 1.9 * slow, x * 0.27 + 0.71));
    vec3 hot = mix(vTint.rgb, vec3(1.0), 0.72), c; float a = 0.0, hide = 0.0;
    if (s < 0.5) {
      a = g * g * (0.18 + 0.75 * n1.r + 0.75 * n2.g * n2.g);
      c = (vTint.rgb * a + hot * exp(-x * x * 26.0) * g * (0.35 + 0.75 * n1.r)) * A;
    } else if (s < 1.5) {
      c = (hot * exp(-x * x * 90.0) * 1.5 + vTint.rgb * exp(-x * x * 9.0) * g * 0.5) * A;
    } else if (s < 2.5) {
      a = g * smoothstep(1.0 - A, 1.75 - A, n1.r * 0.75 + n2.r * 0.45 + g * 0.35) * min(1.0, A * 1.6);
      c = vTint.rgb * a * (0.75 + 0.6 * n2.g);
    } else if (s < 3.5) {
      float row = floor((x + 1.0) * 2.5), run = u * (1.1 + 0.5 * hash(row)) - t * (7.0 + 5.0 * hash(row + 7.0)), bit = step(0.52, hash(floor(run) + row * 17.0));
      float cell = bit * (1.0 - smoothstep(0.36, 0.5, abs(fract(run) - 0.5))) * (1.0 - smoothstep(0.3, 0.5, abs(fract((x + 1.0) * 2.5) - 0.5)));
      c = (vTint.rgb * (cell * g * 1.1 + g * g * 0.22) + hot * cell * g * 0.35) * A;
    } else if (s < 4.5) {
      a = g * smoothstep(0.15, 0.85, n1.r * 0.7 + n2.r * 0.35 + g * 0.45 - (1.0 - A) * 0.55) * min(1.0, A * 1.5);
      c = vTint.rgb * (0.55 + 0.7 * n2.r) * a; hide = a * 0.92;
    } else {
      float e = 4.0 * vP.z * (1.0 - vP.z);
      c = (vTint.rgb * g * g + hot * exp(-x * x * 16.0) * g) * e * A;
    }
    gl_FragColor = vec4(c, hide); }`;

// ---- balls of energy: a ball with axes of its own about a craft. Clear in the middle, bright where it is seen edge on.
// `mode`: 0 a shield; 1 a shot glancing off one (only round `hit`); 2 a wave of static; 3 a solid ball, lit; 4 a shield of
// hexagons; 5 a bow wave (its front only); 6 streaks that wheel about it, open between. `rise` 0 to 1: how far back from its nose it is drawn; `fade` 0 to 1: how much
// of it has burnt away.
export const BALL = { shield: 0, splash: 1, static: 2, solid: 3, hex: 4, bow: 5, swirl: 6 };
const BALL_VERT = `attribute vec4 ballX; attribute vec4 ballY; attribute vec4 ballZ; attribute vec4 ballTint; attribute vec4 ballLook; attribute vec4 ballHit;
  varying vec3 vN; varying vec3 vP; varying vec4 vTint; varying vec4 vLook; varying vec4 vHit; varying vec3 vW;
  void main() {
    // (never quite a ball: it breathes and bends, all but a shot's splash and a solid one)
    vec3 p = position; if (ballLook.x < 0.5 || (ballLook.x > 1.5 && (ballLook.x < 2.5 || ballLook.x > 3.5))) p *= 1.0 + 0.055 * sin(p.x * 3.1 + p.z * 2.3 + ballLook.y * 1.3) + 0.045 * sin(p.y * 4.3 - p.x * 1.9 - ballLook.y * 1.7);
    vec3 at = vec3(ballX.w, ballY.w, ballZ.w) + ballX.xyz * p.x + ballY.xyz * p.y + ballZ.xyz * p.z;
    vP = p; vW = cameraPosition - at; vTint = ballTint; vLook = ballLook; vHit = ballHit;
    vN = ballX.xyz * p.x / dot(ballX.xyz, ballX.xyz) + ballY.xyz * p.y / dot(ballY.xyz, ballY.xyz) + ballZ.xyz * p.z / dot(ballZ.xyz, ballZ.xyz);
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0); }`;
const BALL_FRAG = `uniform sampler2D grain; varying vec3 vN; varying vec3 vP; varying vec4 vTint; varying vec4 vLook; varying vec4 vHit; varying vec3 vW;
  float hash(float p) { return fract(sin(p * 12.9898) * 43758.5453); }
  float bump(float x) { return exp(-x * x); }
  vec2 hexes(vec2 p) {
    vec2 r = vec2(1.0, 1.7320508), h = r * 0.5, a = mod(p, r) - h, b = mod(p - h, r) - h, g = dot(a, a) < dot(b, b) ? a : b, q = abs(g), id = p - g;
    return vec2(0.5 - max(dot(q, h), q.x), hash(floor(id.x * 2.0 + 0.5) * 1.7 + floor(id.y * 2.0 + 0.5) * 9.1)); }
  void main() {
    vec3 p = normalize(vP), n = normalize(vN); float s = dot(n, normalize(vW)), f = 1.0 - abs(s), m = vLook.x, t = vLook.y, A = vTint.a;
    vec2 q = p.yz / (1.0 + abs(p.x)); float slot = floor(t * 17.0);
    bool noisy = m > 1.5 && m < 2.5, bow = m > 4.5 && m < 5.5;
    vec2 q1 = noisy ? q * 1.1 + hash(slot) * 3.0 : bow ? vec2(p.x * 0.25 + t * 1.7, atan(p.z, abs(p.y)) * 0.6) : q * 0.62 + vec2(p.x * 0.3 - t * 0.16, t * 0.05);
    vec2 q2 = noisy ? q * vec2(4.0, 13.0) + hash(slot + 9.0) * 5.0 : bow ? vec2(p.x * 0.5 + t * 2.9, atan(p.z, abs(p.y)) * 1.1) : q * 1.15 + vec2(p.x * 0.55 + t * 0.11, 0.4 - t * 0.09);
    vec4 a1 = texture2D(grain, q1), a2 = texture2D(grain, q2);
    vec3 hot = mix(vTint.rgb, vec3(1.0), 0.65), c = vec3(0.0); float a = 0.0, hide = 0.0, rim = f * f * 1.25;
    if (m < 0.5 || m > 5.5 || (m > 3.5 && m < 4.5)) {
      float x = p.x + (a1.r - 0.5) * 0.25, front = 1.25 - 2.5 * vLook.z, on = smoothstep(front - 0.02, front + 0.06, x), edge = vLook.z < 1.0 ? exp(-abs(x - front) * 11.0) : 0.0;
      float veins = pow(a1.g, 3.0) * 0.7 + pow(a2.g, 4.0) * 0.6, lit;
      if (m < 0.5) lit = rim * (0.22 + 1.1 * a1.r * a1.r + 0.45 * a2.r) + veins * (0.08 + 1.1 * f * f) + edge * (0.35 + veins);
      else if (m > 5.5) {
        float blade = 0.5 + 0.5 * sin(3.0 * atan(p.z, p.y) + p.x * 4.5 - t * 3.4 + (a1.r - 0.5) * 2.4); blade *= blade; blade *= blade;
        lit = blade * (0.34 + 0.8 * f) * (0.3 + 1.5 * a2.r) * smoothstep(0.2, 0.9, length(p.yz)) + edge * (0.35 + veins);
      } else {
        vec2 h = hexes(q * 7.0); float line = 1.0 - smoothstep(0.0, 0.07, h.x), beat = 0.5 + 0.5 * sin(t * 5.0 + h.y * 40.0);
        lit = rim * 0.75 + (line * 0.55 + beat * beat * 0.2) * (0.05 + f * f * 0.7) + edge * (0.35 + line);
      }
      float burn = a1.r * 0.7 + a2.r * 0.3 - vLook.w * 1.1;
      a = lit * on * smoothstep(-0.02, 0.12, burn) + (vLook.w > 0.0 ? 0.7 * exp(-abs(burn) * 22.0) * (0.15 + f) : 0.0);
      c = mix(vTint.rgb, hot, clamp(a * 0.7 + edge * 0.5, 0.0, 1.0)) * a;
    } else if (m < 1.5) {
      float d = distance(p, vHit.xyz), k = vHit.w, e = 1.0 - (1.0 - k) * (1.0 - k), r = 0.95 * e, w = 0.05 + 0.1 * e;
      float ring = bump((d - r) / w) + 0.55 * bump((d - r * 0.55) / w), web = exp(-d * d * 3.2) * (0.15 + pow(a2.g, 2.0) * 1.6);
      vec2 h = hexes(q * 7.0); if (vLook.z > 0.5) web = exp(-d * d * 3.2) * (1.0 - smoothstep(0.0, 0.09, h.x) + 0.35 * h.y);
      a = (ring * (0.4 + 0.9 * a1.r) * 0.8 + web * 0.9 + bump(d / 0.16) * (1.0 - k) * 1.4) * (1.0 - k) * (1.0 - k);
      c = mix(vTint.rgb, hot, clamp(a, 0.0, 1.0)) * a;
    } else if (m < 2.5) {
      float bandAt = floor((p.x * 0.7 + p.z) * 13.0 + hash(slot) * 5.0), torn = step(0.42, hash(bandAt + slot * 3.1));
      a = (f * f * 2.0 + 0.05) * smoothstep(0.3, 0.75, a1.r) * (0.35 + 1.1 * smoothstep(0.35, 0.85, a2.b)) * (0.3 + 0.7 * torn);
      c = mix(vTint.rgb, hot, 0.25 * a2.b) * a;
    } else if (m < 3.5) {
      float lit = 0.18 + 0.75 * max(0.0, dot(n, normalize(vec3(0.4, -0.3, 0.85)))) + 0.5 * rim, to = dot(p, vHit.xyz), eye = smoothstep(0.92, 0.96, to) * vHit.w;
      // (a droid's: plates with seams between them, and a dark socket round its eye)
      lit *= 1.0 - vHit.w * max(0.65 * exp(-abs(p.z) * 26.0), max(0.65 * exp(-abs(abs(p.x) - 0.5) * 30.0), 0.8 * smoothstep(0.82, 0.86, to)));
      c = vTint.rgb * lit * (0.75 + 0.4 * a2.r) + vec3(1.0, 0.16, 0.08) * eye * 1.4; hide = 1.0; if (s < 0.0) discard;
    } else {
      float x = max(0.0, p.x); a = x * x * (f * f * 0.9 + 0.12) * (0.2 + 1.5 * pow(a1.g, 2.0) * a2.r + 0.5 * a2.g * a2.g);
      c = mix(vTint.rgb, hot, clamp(a, 0.0, 1.0)) * a;
    }
    // (its far side shows through, fainter)
    // (and it thins to nothing well before its outline, and lies in drifting banks: no drawn line round it)
    float bank = 0.5 + 0.5 * sin(p.x * 2.3 + p.y * 3.1 - t * 0.9) * sin(p.z * 2.9 - p.x * 1.7 + t * 0.7);
    float melt = m > 2.5 && m < 3.5 ? 1.0 : m > 0.5 && m < 1.5 ? smoothstep(0.0, 0.5, abs(s)) : smoothstep(0.0, 0.85, abs(s)) * (0.55 + 1.5 * bank * bank);
    gl_FragColor = vec4(c * A * melt * (s < 0.0 ? 0.45 : 1.0), hide * A); }`;

// ---- a skin of light on a craft's own hull: its model drawn once more, only adding light. `mode`: 0 energy running over
// it; 1 metal heated round the points `lamp` (mirrored left and right, up and down); 2 faults, that creep along it in surges while its panels cut out; 3 a cloak; 4
// static; 5 held, with waves running to its nose;
// 6 cut by a Seismic Charge (`cut`: { p, n, t, wave, far, keep }, in the battle's own space). `sweep` is a front that crosses it: { x, wide, keep }, with `keep` 1 it
// is lit ahead of it only, -1 behind it only, 0 all over.
// 7 a field on the skin round the hull (field() below), lamp.x further off. lamp.y is what kind: 0 a shield, 1 one of hexagons, 2 light that
// runs along it, 3 torn static, 4 a bow wave; lamp.z how far back from its nose it is up, lamp.w how much has burnt away.
export const SKIN = { energy: 0, heat: 1, faults: 2, cloak: 3, static: 4, held: 5, cut: 6, field: 7 };
// Twelve steps over a hull's skin (its points and which way each faces) from one of its points, bending as an arc does. The
// points stand a little nearer to the hull than the skin.
function walk(P, N, half, seed) {
  const rnd = k => (Math.abs(Math.sin(seed * 78.233 + k * 12.9898 + 4.1) * 43758.5453) % 1),
    step = half * (0.09 + 0.07 * rnd(1)),
    out = [],
    d = [rnd(2) - 0.5, rnd(3) - 0.5, rnd(4) - 0.5];
  let i = Math.floor(rnd(5) * (P.length / 3)) * 3;
  for (let k = 0; k < 12; k++) {
    out.push([...[0, 1, 2].map(j => P[i + j] - N[i + j] * half * 0.055), N[i], N[i + 1], N[i + 2]]);
    const l = Math.hypot(...d) || 1,
      to = [0, 1, 2].map(j => P[i + j] + (d[j] / l + (rnd(9 + k * 3 + j) - 0.5) * 1.1) * step);
    let best = i,
      least = Infinity;
    for (let q = 0; q < P.length; q += 3) {
      if (q === i) continue;
      const e = (P[q] - to[0]) ** 2 + (P[q + 1] - to[1]) ** 2 + (P[q + 2] - to[2]) ** 2;
      if (e < least) ((least = e), (best = q));
    }
    // (it goes on the way it went, along the hull)
    for (let j = 0; j < 3; j++) d[j] = (d[j] / l) * 0.5 + (P[best + j] - P[i + j]) / step;
    i = best;
  }
  return out;
}
const SKIN_VERT = `uniform mat4 frame; uniform vec4 look; uniform vec4 lamp; varying vec3 vN; varying vec3 vC; varying vec3 vO; varying vec3 vW;
  void main() {
    vec3 q = position; if (look.x > 6.5) q += normal * lamp.x / length(modelMatrix[0].xyz);
    vO = mat3(frame) * normal; vec4 w = modelMatrix * vec4(q, 1.0); vW = cameraPosition - w.xyz; vN = mat3(modelMatrix) * normal;
    vC = (frame * vec4(position, 1.0)).xyz;
    vec4 v = viewMatrix * w; v.xyz *= 0.9985; gl_Position = projectionMatrix * v; }`;
const SKIN_FRAG = `uniform sampler2D grain; uniform vec3 tint; uniform float power; uniform vec4 look; uniform vec4 sweep; uniform vec4 lamp;
  varying vec3 vN; varying vec3 vC; varying vec3 vO; varying vec3 vW;
  float hash(float p) { return fract(sin(p * 12.9898) * 43758.5453); }
  vec2 hexes(vec2 p) {
    vec2 r = vec2(1.0, 1.7320508), h = r * 0.5, a = mod(p, r) - h, b = mod(p - h, r) - h, g = dot(a, a) < dot(b, b) ? a : b, q = abs(g), id = p - g;
    return vec2(0.5 - max(dot(q, h), q.x), hash(floor(id.x * 2.0 + 0.5) * 1.7 + floor(id.y * 2.0 + 0.5) * 9.1)); }
  void main() {
    float m = look.x, t = look.y, f = 1.0 - abs(dot(normalize(vN), normalize(vW))), rim = pow(clamp(f, 0.0, 1.0), look.w);
    vec3 w = abs(vO), c = vC; vec2 p = w.y > max(w.x, w.z) ? c.xz : w.z > w.x ? c.xy : c.yz;
    float slot = floor(t * 19.0); bool noisy = m > 3.5 && m < 4.5;
    // (a field's two patterns lie on it from above and from the side, so that neither has a seam)
    bool sheet = m > 6.5; vec2 p2 = sheet ? vec2(c.x + c.y * 0.2, c.z * 1.4 + c.y * 0.35) : p; if (sheet) p = vec2(c.x, c.y + c.z * 0.5);
    vec4 a1 = texture2D(grain, p * 0.42 * sweep.w + (noisy ? vec2(hash(slot), hash(slot + 3.0)) : vec2(t * 0.21, t * 0.04)));
    vec4 a2 = texture2D(grain, p2 * (noisy ? 2.3 : 0.83) * sweep.w + (noisy ? vec2(hash(slot + 5.0), hash(slot + 7.0)) : vec2(t * 0.37, 0.4 - t * 0.09)));
    float d = c.x + (a1.r - 0.5) * 0.3 - sweep.x, on = sweep.z > 0.5 ? smoothstep(-0.04, 0.04, d) : sweep.z < -0.5 ? 1.0 - smoothstep(-0.04, 0.04, d) : 1.0, edge = exp(-abs(d) / max(sweep.y, 0.001));
    float a; vec3 hot = mix(tint, vec3(1.0), 0.6);
    if (m > 6.5) {
      // (a field that lies close round the hull: thin at its outline, so that no line is drawn there, in banks that drift)
      float kind = lamp.y, s = abs(dot(normalize(vN), normalize(vW))), front = 1.25 - 2.5 * lamp.z, x1 = c.x + (a1.r - 0.5) * 0.3, lit1, run = 0.5 + 0.5 * sin(c.x * 9.0 - t * 6.0 + a1.r * 5.0);
      float bank = 0.35 + 1.3 * smoothstep(0.3, 0.75, a1.r * 0.65 + a2.r * 0.35), seam = lamp.z < 1.0 ? exp(-abs(x1 - front) * 12.0) : 0.0;
      if (kind < 0.5) lit1 = (0.16 + 0.5 * f + 0.9 * pow(a2.g, 3.0)) * bank;
      else if (kind < 1.5) { vec2 h = hexes(vec2(c.x, c.z) * 11.0), h2 = hexes(c.xy * vec2(6.0, 11.0)); h = mix(h, h2, smoothstep(0.55, 0.7, w.z / length(w))); lit1 = 0.12 + 0.35 * f + (1.0 - smoothstep(0.0, 0.08, h.x)) * 0.8 * bank + 0.25 * smoothstep(0.7, 1.0, sin(t * 3.0 + h.y * 40.0)); }
      else if (kind < 2.5) lit1 = (0.1 + 0.4 * f + 1.5 * run * run * run * a2.r) * bank;
      else if (kind < 3.5) lit1 = smoothstep(0.36, 0.7, a1.r) * (0.14 + 1.5 * pow(0.5 + 0.5 * sin(a2.r * 24.0 + a1.r * 9.0 + hash(slot) * 6.3), 5.0)) * (0.45 + 0.55 * hash(slot + 11.0));
      else lit1 = pow(max(0.0, dot(normalize(vO), vec3(1.0, 0.0, 0.0))), 2.0) * (0.3 + 1.4 * a2.r * run);
      float burn1 = a1.r * 0.7 + a2.r * 0.3 - lamp.w * 1.1; lit1 *= smoothstep(sweep.x, sweep.x + 0.28, c.x);
      a = (lit1 * smoothstep(front - 0.03, front + 0.08, x1) * smoothstep(-0.02, 0.12, burn1) + seam * (0.4 + a2.g)) * smoothstep(0.02, 0.75, s) * power;
      // (its far side is hardly seen, and it never fills up to white)
      // (look.z: how far it keeps to the hull's edges, so that the hull's own markings are seen through it)
      a *= mix(1.0, smoothstep(0.08, 0.62, f), look.z);
      a = 0.62 * (1.0 - exp(-1.2 * a)) * (dot(vN, vW) < 0.0 ? 0.2 : 1.0);
      gl_FragColor = vec4(mix(tint, hot, clamp(a * 0.5 + seam * 0.4, 0.0, 1.0)) * a, 0.0); return;
    }
    if (m > 5.5) {
      // (a white line where the sheet goes through it, that cools; a line of light where the front is passing; and the sheet's light on what faces it)
      vec3 q = cameraPosition - vW - sweep.xyz, n = normalize(vN); float r = length(q), h = dot(q, lamp.xyz), age = t - r / look.z, thin = max(0.7, length(vW) * 0.0011);
      n *= dot(n, vW) < 0.0 ? -1.0 : 1.0;
      float in1 = step(0.0, age) * step(r, look.w), h1 = h + (texture2D(grain, q.xy * 0.03 + q.z * 0.02).r - 0.5) * 2.2, old = max(age, 0.0);
      float scar = (exp(-abs(h1) / thin) * exp(-old * 1.1) + 0.45 * exp(-abs(h1) / (thin * 5.0)) * exp(-old * 2.2)) * in1 * lamp.w;
      float front = exp(-abs(age) * look.z / (thin * 4.5)) * step(r, look.w + 6.0) * (0.35 + 0.65 * f) * (lamp.w > 0.9 ? exp(-abs(h) / 7.0) : 1.0), lit = max(0.0, -sign(h) * dot(n, lamp.xyz)) * exp(-abs(h) / 45.0) * exp(-old * 1.9) * in1;
      vec3 warm = mix(vec3(1.0, 0.42, 0.12), hot, exp(-old * 1.7));
      gl_FragColor = vec4((warm * scar * 2.0 + hot * front * 1.3 + tint * lit * 0.75) * power, 0.0); return;
    }
    if (m < 0.5) {
      a = (rim * 1.1 + (pow(a1.g, 3.0) + 0.8 * pow(a2.g, 4.0)) * (0.25 + 0.6 * f)) * on * smoothstep(look.z - 0.02, look.z + 0.14, a1.r * 0.7 + a2.r * 0.3 + 0.02) + edge * (0.5 + a2.g);
    } else if (m < 1.5) {
      vec3 q = vec3(c.x, abs(c.y), abs(c.z)) - lamp.xyz; q.x *= q.x < 0.0 ? 0.45 : 1.0;
      float h = max(0.0, 1.0 - length(q) / lamp.w); h = h * h * (0.7 + 0.6 * a1.r) * power;
      gl_FragColor = vec4(tint * h * 1.5 + hot * h * h * 1.1 + vec3(1.0, 0.9, 0.75) * h * h * h * h, 0.0); return;
    } else if (m < 2.5) {
      float surge = fract(a1.r * 1.7 - t * 0.85), crawl = exp(-surge * 4.5) + 0.12, cut = 0.35 + 0.65 * step(0.35, fract(a2.r * 2.3 + hash(slot)));
      a = (pow(a1.g, 5.0) * 3.2 + pow(a2.g, 7.0) * 2.6) * crawl * cut + rim * (0.25 + 0.5 * crawl) * cut + edge * (0.3 + a2.g);
    } else if (m < 3.5) {
      a = (rim * (0.25 + 1.5 * a1.r * a2.r) + pow(a2.g, 5.0) * 0.25) * on + edge * (0.35 + 0.9 * a2.g);
    } else if (m < 4.5) {
      a = smoothstep(0.45, 0.8, a1.r) * (step(0.6, a2.b) * (0.25 + 0.9 * f) + a2.g * a2.g * 0.4) + rim * 0.25;
    } else {
      float wave = 0.5 + 0.5 * sin(c.x * 11.0 - t * 17.0 + a1.r * 3.0);
      a = rim * 0.85 + wave * wave * wave * wave * (0.12 + 0.55 * a2.r);
    }
    a *= power; gl_FragColor = vec4(mix(tint, hot, clamp(a * 0.6, 0.0, 1.0)) * a, 0.0); }`;

// ---- flat fronts and flares: `mode` 0 a shock front; 1 a Seismic Charge's sheet of light (`t` 0 to 1 as it
// spreads, past 1 as it goes out); 2 a mark closing on a target; 3 a flare, all
// round; 4 a disc of exhaust. One with no way of its own (`n` null) faces the eye.
export const FRONT = { shock: 0, seismic: 1, mark: 2, flare: 3, disc: 4 };
const FRONT_VERT = `attribute vec4 frontAt; attribute vec4 frontWay; attribute vec4 frontTint; attribute vec4 frontLook;
  varying vec2 vP; varying vec4 vTint; varying vec4 vLook;
  void main() {
    vP = position.xy; vTint = frontTint; vLook = frontLook;
    float c = cos(frontWay.w), s = sin(frontWay.w); vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c) * frontAt.w; vec4 v;
    if (dot(frontWay.xyz, frontWay.xyz) < 0.1) v = viewMatrix * vec4(frontAt.xyz, 1.0) + vec4(q, 0.0, 0.0);
    else {
      vec3 n = frontWay.xyz, e = normalize(abs(n.z) > 0.98 ? vec3(1.0, 0.0, 0.0) : vec3(-n.y, n.x, 0.0)), f = cross(n, e);
      v = viewMatrix * vec4(frontAt.xyz + e * q.x + f * q.y, 1.0);
    }
    gl_Position = projectionMatrix * v; }`;
const FRONT_FRAG = `uniform sampler2D grain; varying vec2 vP; varying vec4 vTint; varying vec4 vLook;
  float bump(float x) { return exp(-x * x); }
  void main() {
    float r = length(vP), m = vLook.x, t = vLook.y, w = vLook.z; vec2 e = vP / max(r, 1e-3);
    bool sheet = m > 0.5 && m < 1.5;
    vec4 a1 = texture2D(grain, sheet ? e * 1.55 + vec2(vLook.w + r * 0.05, t * 0.05) : e * 0.45 + vec2(vLook.w, r * 0.22 - t * 0.35));
    vec4 a2 = texture2D(grain, sheet ? e * 3.7 + vec2(vLook.w, r * 0.09 - t * 0.12) : e * 1.3 + vec2(r * 0.1 - t * 0.12, vLook.w));
    vec3 hot = mix(vTint.rgb, vec3(1.0), 0.7), c; float d = r - 0.86, a;
    if (m < 0.5) {
      a = (d > 0.0 ? bump(d / (0.35 * w)) : exp(d / w)) * (0.12 + 1.1 * a1.r * a1.r + 0.6 * a2.g * a2.g);
      c = mix(vTint.rgb, hot, clamp(a * 0.6, 0.0, 1.0)) * a * step(r, 1.0) * (1.0 - smoothstep(0.93, 1.0, r));
    } else if (m < 1.5) {
      // (late: as it goes out, from the middle, its rim parted into arcs, each streak ending at a length of its own)
      float x = r / 0.86, off1 = x * (1.0 + 0.016 * (a1.r - 0.5)) - 1.0, k = clamp(t, 0.0, 1.0), late = smoothstep(0.8, 1.5, t), th = atan(vP.y, vP.x);
      float arc = 0.5 + 0.22 * sin(th * 3.0 + vLook.w * 40.0) + 0.16 * sin(th * 7.0 - vLook.w * 23.0) + 0.5 * (a1.r - 0.5), part = (t - 0.86) * 2.2;
      float rim = (off1 > 0.0 ? bump(off1 / (0.4 * w)) : exp(off1 / w)) * (0.12 + 1.15 * a1.g * a1.r * 2.0) * smoothstep(part - 0.15, part + 0.2, arc) * clamp(1.0 - (t - 1.0) / 0.4, 0.0, 1.0);
      float ray = a1.g * a1.g * 1.1 + pow(a2.b, 3.0) * 1.3, gone = (t - 0.62) * 1.2 + 0.35 * late * (0.5 - arc), heart = exp(-x * x * 7.0) * (1.0 - k) * (1.0 - k);
      float tip = 1.0 + 0.07 * a2.g + late * (0.5 * a2.r + 0.3 * a1.g - 0.42), soft1 = mix(0.05, 0.34, late);
      float open = smoothstep(gone - 0.4, gone + 0.12, x) * (1.0 - smoothstep(tip - soft1, tip + 0.03, x)) * (1.0 - smoothstep(1.06, 1.16, x));
      a = (0.07 * (1.0 - late) + 0.66 * ray) * (0.07 + 1.05 * (x < 1.0 ? exp((x - 1.0) * 5.5) : exp((1.0 - x) * 24.0)) + 1.7 * heart) * open;
      c = mix(vTint.rgb, hot, clamp(0.35 * ray + heart, 0.0, 1.0)) * a + mix(hot, vec3(1.0), 0.65) * rim * 1.9 + hot * heart * 0.55;
    } else if (m < 2.5) {
      float q = min(abs(vP.x), abs(vP.y)) / max(r, 1e-3), arc = smoothstep(0.30, 0.46, q), at = r - 0.74;
      a = (bump(at / 0.022) + 0.28 * exp(-abs(at) * 14.0)) * arc + bump((r - 0.52) / 0.02) * 0.35 * step(0.5, fract((atan(vP.y, vP.x) / 6.2831853 + t * 0.12) * 24.0)) + w * exp(-r * r * 6.0) * 0.4;
      c = mix(vTint.rgb, hot, clamp(a * 0.5 + w * 0.4, 0.0, 1.0)) * a * (1.0 - smoothstep(0.85, 1.0, r));
    } else if (m < 3.5) {
      float out1 = max(0.0, 1.0 - r), rays = pow(a2.g, 3.0) * exp(-r * 5.0) * 0.9, bar = exp(-abs(vP.y) * 55.0) * pow(max(0.0, 1.0 - abs(vP.x)), 3.0) * w;
      c = hot * (exp(-r * r * 60.0) * 1.3 + bar * 0.5) + vTint.rgb * (exp(-r * r * 9.0) * 0.45 + rays + bar * 0.35) * out1 * (0.9 + 0.2 * a1.r);
    } else {
      a = max(0.0, 1.0 - r * r); a = a * a * (0.25 + 0.6 * a1.r) + bump((r - 0.6) / 0.16) * 0.35 * a1.r; c = mix(vTint.rgb, hot, 0.3) * a;
    }
    gl_FragColor = vec4(c * vTint.a, 0.0); }`;

// ---- chunks of stone: each a ball cut flat on 13 sides (its own way for each `seed`), with axes of its own, in the map's
// own light and with the picture of the rock it came off (`stoneOf`; `own` 0: plain stone of its own colour). `heat` is how
// hot its first side still is, where it was cut; rockLamp is the way to a light and how strong that is.
const ROCK_FACE = `vec4 face(vec3 p, float seed) {
    vec4 b = vec4(0.0, 0.0, 1.0, 0.0);
    for (int i = 0; i < 13; i++) {
      float j = float(i), z = 0.92 - j * 0.153, w = sqrt(1.0 - z * z), k = dot(p, vec3(w * cos(j * 2.4), w * sin(j * 2.4), z)) / (0.5 + 0.5 * fract(sin(j * 1.7 + seed) * 43.7));
      if (k > b.w) b = vec4(w * cos(j * 2.4), w * sin(j * 2.4), z, k);
    }
    return b; }`;
const ROCK_VERT = `attribute vec4 rockX; attribute vec4 rockY; attribute vec4 rockZ; attribute vec4 rockTint; attribute vec4 rockLook; attribute vec4 rockLamp;
  varying vec3 vP; varying vec3 vX; varying vec3 vY; varying vec3 vZ; varying vec4 vTint; varying vec4 vLook; varying vec4 vLamp; varying vec3 vW;
  ${ROCK_FACE}
  void main() {
    vec3 p = position / face(normalize(position), rockLook.x).w, at = vec3(rockX.w, rockY.w, rockZ.w) + rockX.xyz * p.x + rockY.xyz * p.y + rockZ.xyz * p.z;
    vP = p; vX = rockX.xyz / dot(rockX.xyz, rockX.xyz); vY = rockY.xyz / dot(rockY.xyz, rockY.xyz); vZ = rockZ.xyz / dot(rockZ.xyz, rockZ.xyz);
    vTint = rockTint; vLook = rockLook; vLamp = rockLamp; vW = cameraPosition - at;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0); }`;
const ROCK_FRAG = `uniform sampler2D grain; uniform sampler2D stone; uniform vec3 sunDir, sunColor, fillDir, fillColor, fillDir2, fillColor2, ambient;
  varying vec3 vP; varying vec3 vX; varying vec3 vY; varying vec3 vZ; varying vec4 vTint; varying vec4 vLook; varying vec4 vLamp; varying vec3 vW;
  ${ROCK_FACE}
  float lit(float x) { return max(0.0, 0.25 + 0.5 * x + 0.3125 * (1.5 * x * x - 0.5)); }
  void main() {
    vec4 b = face(normalize(vP), vLook.x); vec3 w = abs(b.xyz);
    vec2 uv = (w.z > max(w.x, w.y) ? vP.xy : w.x > w.y ? vP.yz : vP.xz) * 0.4 + vLook.x * 0.37;
    vec4 g = texture2D(grain, uv); vec3 own = texture2D(stone, uv).rgb, n = normalize(vX * b.x + vY * b.y + vZ * b.z);
    if (dot(n, vW) < 0.0) discard;
    n = normalize(n + (g.rgb - 0.5) * 0.45);
    vec3 c = (vLook.z > 0.5 ? own : vTint.rgb * (0.5 + 0.8 * g.r)) * (ambient + 0.08 + sunColor * lit(dot(n, sunDir)) + fillColor * lit(dot(n, fillDir)) + fillColor2 * lit(dot(n, fillDir2)));
    c += vec3(0.25, 0.55, 1.0) * max(0.0, dot(n, vLamp.xyz)) * vLamp.w * (0.4 + 0.6 * g.r);
    c += mix(vec3(1.0, 0.4, 0.1), vec3(0.75, 0.9, 1.0), vLook.y) * step(0.9, b.z) * vLook.y * (0.6 + 0.9 * g.g);
    gl_FragColor = vec4(c * vTint.a, vTint.a); }`;

// (for tools/test-sf-hero-looks.mjs)
export const HERO_SHADERS = { sfHeroBand: [BAND_VERT, BAND_FRAG], sfHeroBall: [BALL_VERT, BALL_FRAG], sfHeroSkin: [SKIN_VERT, SKIN_FRAG], sfHeroFront: [FRONT_VERT, FRONT_FRAG], sfHeroRock: [ROCK_VERT, ROCK_FRAG] };

const material = (name, uniforms = {}) => new THREE.ShaderMaterial({ name, uniforms: { grain: { value: grain() }, ...uniforms }, vertexShader: HERO_SHADERS[name][0], fragmentShader: HERO_SHADERS[name][1], ...LIGHT });

// One batch: `shape` drawn once for each entry, with its numbers in `names`, four each.
class Batch {
  constructor(name, shape, names, max, order, uniforms) {
    this.max = max;
    this.count = 0;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', shape.attributes.position);
    geo.setIndex(shape.index);
    this.arrays = names.map(() => new Float32Array(max * 4));
    this.attrs = names.map((n, k) => {
      const a = new THREE.InstancedBufferAttribute(this.arrays[k], 4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(n, a);
      return a;
    });
    geo.instanceCount = 0;
    this.mesh = new THREE.Mesh(geo, material(name, uniforms));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
  }
  // (`v`: all the entry's numbers, in the order of the batch's names)
  put(v) {
    if (this.count >= this.max) return;
    const i = this.count++ * 4;
    for (let k = 0, o = 0; k < this.arrays.length; k++, o += 4) {
      const A = this.arrays[k];
      A[i] = v[o];
      A[i + 1] = v[o + 1];
      A[i + 2] = v[o + 2];
      A[i + 3] = v[o + 3];
    }
  }
  end() {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (!this.count) return;
    for (const a of this.attrs) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * 4);
      a.needsUpdate = true;
    }
  }
}

const quad = (x0, y0) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([x0, y0, 0, 1, y0, 0, 1, 1, 0, x0, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
};
const NO_HIT = [0, 0, 0, 0],
  FACES = { x: 0, y: 0, z: 0 },
  MOST_SKINS = 160, // the most hull parts lit at once
  SKIN_FAR = 1800; // and how far off a craft still has its skin

export class HeroLight {
  constructor(scene) {
    this.scene = scene || null;
    this.bands = new Batch('sfHeroBand', quad(-1, 0), ['bandA', 'bandB', 'bendA', 'bendB', 'bandTint', 'bandLook'], 5000, 5.3);
    this.balls = new Batch('sfHeroBall', new THREE.SphereGeometry(1, 40, 24).rotateZ(-Math.PI / 2), ['ballX', 'ballY', 'ballZ', 'ballTint', 'ballLook', 'ballHit'], 220, 5.2);
    this.fronts = new Batch('sfHeroFront', quad(-1, -1), ['frontAt', 'frontWay', 'frontTint', 'frontLook'], 400, 5.15);
    const { sunDir, sunColor, fillDir, fillColor, fillDir2, fillColor2, ambient } = lighting;
    this.rocks = new Batch('sfHeroRock', new THREE.SphereGeometry(1, 14, 9), ['rockX', 'rockY', 'rockZ', 'rockTint', 'rockLook', 'rockLamp'], 640, 5.05, { stone: { value: grain() }, sunDir, sunColor, fillDir, fillColor, fillDir2, fillColor2, ambient });
    this.batches = [this.bands, this.balls, this.fronts, this.rocks];
    this.skins = [];
    this.skinN = 0;
    this.bent = new Map(); // (part -> its bent copy)
    this.shapes = new Map(); // (kind of craft and its wings -> the skin round it)
    this.ways = new WeakMap(); // (the ways of its arcs, for each skin)
    this.worn = new Map(); // (craft -> which it has)
    this.asked = new Map(); // (craft -> the frame ahead() last looked at it)
    this.stood = new Map(); // (craft -> the frame its model was last put in place)
    this.jobs = []; // (skins being made)
    this.frame = 0;
    for (const b of this.batches) scene?.add(b.mesh);
  }
  begin(eye, sat = -1) {
    this.eye = eye;
    this.sat = sat; // (the craft its viewer sits in)
    this.frame++;
    for (const b of this.batches) b.count = 0;
    this.skinN = 0;
  }
  end() {
    this.shaping();
    for (const b of this.batches) b.end();
    for (let i = 0; i < this.skins.length; i++) this.skins[i].visible = i < this.skinN;
    for (const [o, e] of this.bent)
      if (this.frame - e.used > 300) {
        e.g.setIndex(null); // (its craft's own)
        e.g.dispose();
        this.bent.delete(o);
      }
  }
  // (nothing of it on show: another mode, or no ability on)
  clear() {
    this.begin(this.eye, this.sat);
    this.end();
  }

  // A band through `P` ({ x, y, z }): `wide(k)` and `alpha(k)` for k from 0 at the first point to 1 at the last; `t` moves
  // what streams along it, one length of its pattern being `grainAt` units.
  band(P, wide, alpha, c, style, t = 0, grainAt = 1) {
    const n = P.length,
      B = this.bands,
      [A0, A1, A2, A3, A4, A5] = B.arrays;
    if (n < 2) return;
    let u = 0,
      w0 = wide(0),
      a0 = alpha(0),
      // (which way it runs at the first point)
      tx = P[1].x - P[0].x,
      ty = P[1].y - P[0].y,
      tz = P[1].z - P[0].z,
      l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
    tx /= l;
    ty /= l;
    tz /= l;
    for (let i = 1; i < n; i++) {
      const p = P[i - 1],
        q = P[i],
        r = i + 1 < n ? P[i + 1] : q,
        k = i / (n - 1),
        w1 = wide(k),
        a1 = alpha(k),
        dx = q.x - p.x,
        dy = q.y - p.y,
        dz = q.z - p.z,
        u1 = u + Math.sqrt(dx * dx + dy * dy + dz * dz) / grainAt;
      let x = r.x - p.x,
        y = r.y - p.y,
        z = r.z - p.z;
      l = Math.sqrt(x * x + y * y + z * z) || 1;
      x /= l;
      y /= l;
      z /= l;
      if ((a0 > 0.004 || a1 > 0.004) && B.count < B.max) {
        const o = B.count++ * 4;
        A0[o] = p.x;
        A0[o + 1] = p.y;
        A0[o + 2] = p.z;
        A0[o + 3] = w0;
        A1[o] = q.x;
        A1[o + 1] = q.y;
        A1[o + 2] = q.z;
        A1[o + 3] = w1;
        A2[o] = tx;
        A2[o + 1] = ty;
        A2[o + 2] = tz;
        A2[o + 3] = u;
        A3[o] = x;
        A3[o + 1] = y;
        A3[o + 2] = z;
        A3[o + 3] = u1;
        A4[o] = c[0];
        A4[o + 1] = c[1];
        A4[o + 2] = c[2];
        A4[o + 3] = a0;
        A5[o] = a1;
        A5[o + 1] = style;
        A5[o + 2] = t;
        A5[o + 3] = 0;
      }
      u = u1;
      tx = x;
      ty = y;
      tz = z;
      w0 = w1;
      a0 = a1;
    }
  }
  // A spark `half` long each way about p, along d.
  spark(p, d, half, w, c, a) {
    if (a > 0.004) this.bands.put([p.x - d.x * half, p.y - d.y * half, p.z - d.z * half, w, p.x + d.x * half, p.y + d.y * half, p.z + d.z * half, w, d.x, d.y, d.z, 0, d.x, d.y, d.z, 1, c[0], c[1], c[2], a, a, BAND.spark, 0, 0]);
  }
  // A ball about p with the axes X, Y, Z (as long as it is wide each way).
  ball(p, X, Y, Z, c, a, mode, t, rise = 1, fade = 0, hit = NO_HIT) {
    if (a > 0.004) this.balls.put([X.x, X.y, X.z, p.x, Y.x, Y.y, Y.z, p.y, Z.x, Z.y, Z.z, p.z, c[0], c[1], c[2], a, mode, t, rise, fade, hit[0], hit[1], hit[2], hit[3]]);
  }
  // A chunk of stone about p, with the axes X, Y, Z; `lamp` is [way to a light x, y, z, how strong].
  rock(p, X, Y, Z, c, a, seed, heat, lamp = NO_HIT, own = 0) {
    if (a > 0.01) this.rocks.put([X.x, X.y, X.z, p.x, Y.x, Y.y, Y.z, p.y, Z.x, Z.y, Z.z, p.z, c[0], c[1], c[2], a, seed, heat, own, 0, lamp[0], lamp[1], lamp[2], lamp[3]]);
  }
  // Takes the picture of the rock `obj` for the chunks; whether it has one.
  stoneOf(obj) {
    let map = null;
    obj?.traverse(o => (map ||= o.isMesh && !o.material?.transparent && o.material?.uniforms?.map?.value?.isTexture ? o.material.uniforms.map.value : null));
    if (map) this.rocks.mesh.material.uniforms.stone.value = map;
    return !!map;
  }
  // A flat front of radius r about p, square to n (null: to the eye).
  front(p, r, n, c, a, mode, t = 0, wide = 0.1, seed = 0, spin = 0) {
    const w = n || FACES;
    if (a > 0.004) this.fronts.put([p.x, p.y, p.z, r, w.x, w.y, w.z, spin, c[0], c[1], c[2], a, mode, t, wide, seed]);
  }

  // Light on the hull of u itself, part by part as its model stands now.
  skin(u, c, power, mode, t, { rim = 2.5, fade = 0, x = 0, wide = 0.001, keep = 0, scale = 1, lamp = null, cut = null } = {}) {
    // (a pilot does not see the hull they sit in: its light alone would lie across their window)
    if (!(power > 0.025) || !u.obj || !this.scene || u.id === this.sat) return;
    if (len(this.eye.x - u.x, this.eye.y - u.y, this.eye.z - (u.z || 0)) > SKIN_FAR) return;
    const L = hullParts(u);
    if (!L) return;
    this.place(u, L);
    _inv.copy(u.obj.matrixWorld).invert();
    _in.multiplyMatrices(L.frame, _inv);
    for (const o of L.parts) {
      if (!shown(o, u.obj)) continue;
      if (this.skinN >= MOST_SKINS) return;
      const m = (this.skins[this.skinN] ||= this.newSkin());
      this.skinN++;
      m.geometry = L.bent.has(o) ? this.posed(o, L.bent.get(o)) : o.geometry;
      const U = m.material.uniforms;
      U.frame.value.multiplyMatrices(_in, o.matrixWorld);
      U.tint.value.setRGB(c[0], c[1], c[2]);
      U.power.value = power;
      U.look.value.set(mode, t, fade, rim);
      U.sweep.value.set(x, wide, keep, scale);
      if (lamp) U.lamp.value.set(lamp[0], lamp[1], lamp[2], lamp[3]);
      if (cut) {
        U.look.value.set(SKIN.cut, cut.t, cut.wave, cut.far);
        U.sweep.value.set(cut.p.x, cut.p.y, cut.p.z, 1);
        U.lamp.value.set(cut.n.x, cut.n.y, cut.n.z, cut.keep);
      }
      m.matrixWorld.copy(o.matrixWorld);
    }
  }
  // A field close round the hull of u (sfheroshape.js), `puff` further off than it lies; `kind`, `rise` and `fade`: SKIN.field.
  // `edges` (0 to 1): how far it keeps to the hull's edges. `stern`: nothing of it is drawn aft of there (-1 its tail, where its
  // width is no more than its length). False where its model's points are not at hand.
  field(u, c, power, kind, t, puff = 0, rise = 1, fade = 0, edges = 0, stern = -9) {
    if (!(power > 0.025)) return true;
    if (!u.obj || !this.scene) return false;
    if (len(this.eye.x - u.x, this.eye.y - u.y, this.eye.z - (u.z || 0)) > SKIN_FAR || this.skinN >= MOST_SKINS) return true;
    const L = hullParts(u);
    if (!L) return false;
    this.place(u, L);
    // (how its parts stand is looked at a few times a second)
    const g = ((this.frame + u.id) % 6 && this.worn.get(u.id)?.g) || this.shapeOf(u, L);
    if (!g) return false;
    const m = (this.skins[this.skinN] ||= this.newSkin()),
      U = m.material.uniforms;
    this.skinN++;
    m.geometry = g;
    U.frame.value.copy(L.frame);
    U.tint.value.setRGB(c[0], c[1], c[2]);
    U.power.value = power;
    U.look.value.set(SKIN.field, t, edges, 2);
    U.sweep.value.set(stern, 0.001, 0, 1);
    U.lamp.value.set(puff, kind, rise, fade);
    m.matrixWorld.copy(u.obj.matrixWorld);
    return true;
  }
  // A way along the hull of u for an arc to take, one of a few kept for each craft's skin (by `seed`): points close on it, one
  // step apart. Null while there is no skin to go by.
  arcOn(u, seed) {
    const way = this.wayOn(u, seed),
      m = u.obj?.matrixWorld.elements;
    return way && way.map(p => ({ x: m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y: m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], z: m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14] }));
  }
  // The place `k` (0 to 1) along such a way: { x, y, z, n: which way the hull faces there }, or null.
  standOn(u, seed, k) {
    const way = this.wayOn(u, seed);
    if (!way) return null;
    const at = Math.min(0.9999, Math.max(0, k)) * (way.length - 1),
      a = way[Math.floor(at)],
      b = way[Math.floor(at) + 1],
      p = a.map((v, i) => v + (b[i] - v) * (at % 1)),
      m = u.obj.matrixWorld.elements,
      turned = [0, 1, 2].map(i => m[i] * p[3] + m[i + 4] * p[4] + m[i + 8] * p[5]),
      l = Math.hypot(...turned) || 1;
    return { x: m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y: m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], z: m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14], n: { x: turned[0] / l, y: turned[1] / l, z: turned[2] / l } };
  }
  wayOn(u, seed) {
    const g = this.worn.get(u.id)?.g;
    if (!g || !u.obj) return null;
    let kept = this.ways.get(g);
    if (!kept) {
      g.computeBoundingBox();
      const { min, max } = g.boundingBox;
      this.ways.set(g, (kept = { half: Math.max(max.x - min.x, max.y - min.y, max.z - min.z) / 2.17, all: [] }));
    }
    const i = seed % 24;
    return (kept.all[i] ||= walk(g.attributes.position.array, g.attributes.normal.array, kept.half, i));
  }
  // Its hull's parts put where the craft is now, once a frame however many lights it wears.
  place(u, L) {
    if (this.stood.get(u.id) === this.frame) return;
    this.stood.set(u.id, this.frame);
    u.obj.updateWorldMatrix(true, false);
    for (const o of L.chain) {
      if (o.matrixAutoUpdate) o.updateMatrix();
      o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
    }
  }
  // The skin round its hull as its parts stand now, one for each kind of craft and way its wings are set. One whose wings are
  // moving keeps the one it has until they rest. A new one is made over a few frames, and is undefined until then: `ahead` has it
  // ready before a Hero needs it.
  ahead(u) {
    const had = this.asked.get(u.id);
    if (this.frame - (had ?? -99) < 40 || !u.obj || len(this.eye.x - u.x, this.eye.y - u.y, this.eye.z - (u.z || 0)) > SKIN_FAR) return;
    this.asked.set(u.id, this.frame);
    const L = hullParts(u);
    if (L) (this.place(u, L), this.shapeOf(u, L));
  }
  shaping() {
    const till = performance.now() + 0.7;
    while (this.jobs.length && performance.now() < till) {
      const j = this.jobs[0],
        r = j.work.next();
      if (!r.done) continue;
      this.shapes.set(j.key, r.value);
      this.jobs.shift();
    }
  }
  shapeOf(u, L) {
    const had = this.worn.get(u.id);
    if (had?.seen === this.frame) return had.g;
    if (had) had.seen = this.frame;
    const set = L.parts.map(o => (shown(o, u.obj) ? Array.from(L.bent.get(o)?.mats || REST, v => Math.round(v * 4)).join() + '/' + o.rotation.toArray().slice(0, 3).map(v => Math.round(v * 6)).join() : '-')).join('|');
    if (had && (had.set === set || (had.next === set ? G_NOW() - had.at < 0.25 : ((had.next = set), (had.at = G_NOW()), true)))) return had.g;
    const key = `${u.type?.name}|${set}`;
    let g = this.shapes.get(key);
    if (g === undefined) {
      if (this.jobs.some(j => j.key === key)) return had?.g;
      const v = new THREE.Vector3(),
        to = new THREE.Matrix4();
      _inv.copy(u.obj.matrixWorld).invert();
      const home = _inv.clone();
      const work = wrap(add => {
        for (const o of L.parts) {
          if (!shown(o, u.obj)) continue;
          const geo = L.bent.has(o) ? this.posed(o, L.bent.get(o)) : o.geometry,
            P = geo.attributes.position.array,
            I = geo.index?.array;
          if (!P?.length || (geo.index && !I?.length)) continue;
          to.multiplyMatrices(home, o.matrixWorld);
          const n = I ? I.length : P.length / 3,
            q = [];
          for (let i = 0; i + 2 < n; i += 3) {
            for (let k = 0; k < 3; k++) {
              const j = (I ? I[i + k] : i + k) * 3;
              v.set(P[j], P[j + 1], P[j + 2]).applyMatrix4(to);
              q[k * 3] = v.x;
              q[k * 3 + 1] = v.y;
              q[k * 3 + 2] = v.z;
            }
            add(...q);
          }
        }
      });
      // (the first step reads the points, as they stand now)
      const first = work.next();
      if (!first.done) return (this.jobs.push({ key, work }), had?.g);
      this.shapes.set(key, (g = first.value));
    }
    this.worn.set(u.id, { set, g, seen: this.frame });
    return g;
  }
  // The points of a part that bones move, as they stand now (a copy of its own, kept while it is on show).
  posed(o, skin) {
    let e = this.bent.get(o);
    if (!e) {
      const g = new THREE.BufferGeometry(),
        n = o.geometry.attributes.position.count;
      for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
      g.setIndex(o.geometry.index);
      this.bent.set(o, (e = { g, was: null, used: 0 }));
    }
    e.used = this.frame;
    const mats = skin.mats || REST; // (none until its bones first move)
    if (e.was?.length === mats.length && e.was.every((v, i) => v === mats[i])) return e.g;
    e.was = Float32Array.from(mats);
    const { position, normal } = e.g.attributes,
      A = o.geometry.attributes;
    if (mats === REST) {
      position.array.set(A.position.array);
      normal.array.set(A.normal.array);
    } else bend(A, mats, position.array, normal.array);
    position.needsUpdate = normal.needsUpdate = true;
    return e.g;
  }
  newSkin() {
    const m = new THREE.Mesh(undefined, material('sfHeroSkin', { frame: { value: new THREE.Matrix4() }, tint: { value: new THREE.Color() }, power: { value: 1 }, look: { value: new THREE.Vector4() }, sweep: { value: new THREE.Vector4() }, lamp: { value: new THREE.Vector4(0, 0, 0, 1) } }));
    m.frustumCulled = false;
    m.renderOrder = 5;
    m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false;
    this.scene.add(m);
    return m;
  }
  dispose() {
    for (const m of [...this.batches.map(b => b.mesh), ...this.skins]) {
      this.scene?.remove(m);
      m.material.dispose();
    }
    for (const b of this.batches) b.mesh.geometry.dispose(); // (a skin's is its craft's)
    for (const e of this.bent.values()) e.g.dispose();
    this.bent.clear();
    for (const g of this.shapes.values()) g?.dispose();
    this.shapes.clear();
    this.worn.clear();
    this.asked.clear();
    this.stood.clear();
    this.jobs.length = 0;
  }
}

const REST = [];
const G_NOW = () => performance.now() / 1000;
const _inv = new THREE.Matrix4(),
  _in = new THREE.Matrix4();
const unit = (x, y, z) => {
  const l = len(x, y, z) || 1;
  return { x: x / l, y: y / l, z: z / l };
};
function shown(o, root) {
  // (the root itself is out of sight for one whose craft is hidden: its own light still shows where it was)
  for (let n = o; n && n !== root; n = n.parent) if (!n.visible) return false;
  return true;
}
// The single stones of a rock field's model ({ x, y, z, r } in the battle), found as the pieces of its meshes that hang
// together; what they are is kept with each mesh's points.
const stones = new WeakMap();
export function stonesOf(obj) {
  const out = [];
  obj.updateWorldMatrix(true, true);
  obj.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry?.attributes.position?.array?.length || !shown(o, obj) || o.material?.transparent) return;
    const e = o.matrixWorld.elements,
      s = len(e[0], e[1], e[2]);
    for (const [x, y, z, r] of piecesOf(o.geometry)) out.push({ x: e[0] * x + e[4] * y + e[8] * z + e[12], y: e[1] * x + e[5] * y + e[9] * z + e[13], z: e[2] * x + e[6] * y + e[10] * z + e[14], r: r * s });
  });
  return out;
}
function piecesOf(geo) {
  let list = stones.get(geo);
  if (list) return list;
  const P = geo.attributes.position.array,
    I = geo.index?.array,
    n = geo.attributes.position.count,
    at = new Map(),
    up = [],
    root = a => {
      while (up[a] !== a) a = up[a] = up[up[a]];
      return a;
    };
  // (points in one place are one, whichever faces they belong to)
  const id = Array.from({ length: n }, (_, i) => {
    const k = `${Math.round(P[i * 3] * 50)},${Math.round(P[i * 3 + 1] * 50)},${Math.round(P[i * 3 + 2] * 50)}`;
    let v = at.get(k);
    if (v === undefined) (at.set(k, (v = up.length)), up.push(v));
    return v;
  });
  for (let i = 0; i + 2 < (I ? I.length : n); i += 3) {
    const a = root(id[I ? I[i] : i]);
    for (const j of [i + 1, i + 2]) up[root(id[I ? I[j] : j])] = a;
  }
  const boxes = new Map();
  for (let i = 0; i < n; i++) {
    const k = root(id[i]);
    let b = boxes.get(k);
    if (!b) boxes.set(k, (b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]));
    for (let c = 0; c < 3; c++) ((b[c] = Math.min(b[c], P[i * 3 + c])), (b[c + 3] = Math.max(b[c + 3], P[i * 3 + c])));
  }
  list = [...boxes.values()].map(b => [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, (b[3] - b[0] + b[4] - b[1] + b[5] - b[2]) / 6]);
  stones.set(geo, list);
  return list;
}
// The parts of a craft's model that are hull, not its lights; `bent` has those that bones move. `frame` turns a place in the
// craft's own space into x ahead, y to its left and z up, from -1 to 1 over its length.
const parts = new WeakMap();
function hullParts(u) {
  if (!u.model?.box) return null;
  let L = parts.get(u.model);
  if (L) return L;
  const list = [],
    skins = new Map((u.model.skins || []).map(k => [k.mesh, k])),
    bent = new Map();
  u.obj.traverse(o => {
    const m = o.material,
      A = o.geometry?.attributes;
    if (!o.isMesh || o.isInstancedMesh || !m || Array.isArray(m) || !A?.position || !A.normal) return;
    if (m.transparent || m.userData.additive || o.parent?.isMesh) return;
    if (A.skinIndex) {
      if (!skins.has(o) || !A.position.array?.length) return;
      bent.set(o, skins.get(o));
    }
    list.push(o);
  });
  const b = u.model.box,
    half = Math.max(1e-3, (b.max.x - b.min.x) / 2, (b.max.y - b.min.y) / 2);
  // (a model faces its own -y, with its left at +x)
  // (all that lies between its root and its parts, from the root out)
  const chain = new Set(),
    link = o => {
      if (!o || o === u.obj || chain.has(o)) return;
      link(o.parent);
      chain.add(o);
    };
  for (const o of list) link(o);
  L = { parts: list, chain: [...chain], bent, frame: new THREE.Matrix4().set(0, -1 / half, 0, 0, 1 / half, 0, 0, 0, 0, 0, 1 / half, 0, 0, 0, 0, 1) };
  if (list.length) parts.set(u.model, L);
  return L;
}
// Bends the points of `A` as the bones of `mats` stand, into `pos` and `nrm`.
function bend(A, mats, pos, nrm) {
  const P = A.position.array,
    N = A.normal.array,
    I = A.skinIndex.array,
    K = A.skinWeight.array,
    n = A.position.count;
  pos.fill(0);
  nrm.fill(0);
  for (let v = 0; v < n; v++) {
    const i = v * 3;
    for (let k = 0; k < 4; k++) {
      const w = K[v * 4 + k];
      if (!w) continue;
      const o = I[v * 4 + k] * 16;
      for (let c = 0; c < 3; c++) {
        pos[i + c] += (mats[o + c] * P[i] + mats[o + 4 + c] * P[i + 1] + mats[o + 8 + c] * P[i + 2] + mats[o + 12 + c]) * w;
        nrm[i + c] += (mats[o + c] * N[i] + mats[o + 4 + c] * N[i + 1] + mats[o + 8 + c] * N[i + 2]) * w;
      }
    }
  }
}

// A light at p that falls on every hull within `reach`, as a shot's does (extrafx.js). The nearest shots' come first.
export function heroLamp(p, reach, c, power) {
  power *= SF_PREFS.flash;
  const N = boltLights.boltN,
    A = boltLights.boltAt.value;
  if (!(power > 0.02) || N.value >= A.length || !extraFxOn()) return;
  A[N.value].set(p.x, p.y, p.z, reach);
  boltLights.boltTint.value[N.value].set(c[0], c[1], c[2], power);
  N.value++;
}
