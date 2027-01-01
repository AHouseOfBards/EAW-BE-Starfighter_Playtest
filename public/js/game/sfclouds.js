// The clouds over a land map: they stand in the air with depth, light on the side the sun is and dark below, a craft flies
// past them and through them, and their shadows lie on the ground under them. In bad weather they are the storm's: a low torn
// ceiling for rain, a soft pale one for snow, and for sand banks of it that roll over the ground, with a wall of it all
// round. Drawing only: what the computer's pilots see, and what a missile holds on to, knows nothing of them.
//
// One picture, smaller than the screen, is worked out first each frame: for each of its dots the way out from the eye is gone
// along in steps through the layer the clouds are in, and it is kept how much cloud there is, how far off it begins and
// ends, and how light it is. That is then laid over the whole view once, before all that glows: by how far off the ground, a
// hull or a tree is there (WebGPU knows, `soft`), it hides none, some or all of it, so nothing has a hard edge in it. Where
// that is not known the picture is laid in a few layers, each as far off as its part of the cloud.
import * as THREE from 'three';
import { lighting } from '../model.js';
import { gfx } from '../gfx.js';
import { sunIn } from './sfcloudin.js';
import { COVER_TILE as TILE, FREE, SOLID } from './sflandtexwork.js';
import { work } from './sflandtex.js';
import { SF_PREFS } from './sfprefs.js';
import { landWind, weatherTime } from './sfweather.js';

// Each kind:
//   form    0 clouds with a flat foot and a round top, 1 a ceiling, torn below, 2 banks that lie on the ground
//   foot    where they begin and end, units over the highest ground of the battle (banks: over the lowest)
//   span    single clouds (a ceiling's: the scraps below it): where the lowest foot is, how much higher the highest, how
//           tall the flattest is and how much taller the tallest
//   rise    how much a ceiling's foot rises and falls
//   much    how much of the sky they cover
//   thick   how much of the view one unit of cloud takes
//   heap    how large their heaps are (units to a tile): the finer ones on them go by it
//   lit, dim    their light and their dark side, beside the light there is
//   shade   how much of the sun their shadow takes
//   drift   how fast they go beside the wind
//   haze    how much of the haze before them they have: a clear day's more than the ground, so that each row stands paler
//           than the one before it; a storm's would all be lost in it
const KINDS = {
  fair: { form: 0, foot: [200, 3300], span: [270, 1450, 130, 2250], rise: 0, much: 0.34, thick: 0.013, heap: 900, lit: 1.06, dim: 0.62, shade: 0.42, drift: 2, haze: 1.35 },
  rain: { form: 1, foot: [240, 1500], span: [250, 300, 90, 260], rise: 480, much: 0.7, thick: 0.01, heap: 1300, lit: 0.98, dim: 0.4, shade: 0, drift: 1.2, haze: 0.45 },
  snow: { form: 1, foot: [270, 1600], span: [280, 340, 100, 300], rise: 520, much: 0.7, thick: 0.0045, heap: 1700, lit: 1.03, dim: 0.74, shade: 0, drift: 0.8, haze: 0.5 },
  sand: { form: 2, foot: [-60, 2100], span: [0, 0, 1, 0], rise: 0, much: 0.4, thick: 0.018, heap: 1100, lit: 1.08, dim: 0.44, shade: 0, drift: 1, haze: 0.3 }
};
// How much of the sky fair clouds cover over each kind of land in the middle one of its battles.
const COVER = { DESERT: 0.2, VOLCANIC: 0.4, URBAN: 0.4, ARCTIC: 0.48, SWAMP: 0.56, FOREST: 0.52, TEMPERATE: 0.48 };
// How cloudy the battle of this seed is, 0 (nearly clear) to 1 (well covered): the same for all who are in it.
export const cloudiness = seed => (((seed * 0.618034) % 1) + 1) % 1;
// How much of the sky that is over land of this kind. Any land can have a clear day and a covered one; over a dry one more are clear.
const MOST = 1.1;
export const coverOver = (kind, seed) => MOST * (0.02 + 0.98 * cloudiness(seed) ** Math.log2(MOST / (COVER[String(kind || '').toUpperCase()] ?? 0.46)));
const FAR = 15000;
// By the setting for shaders: how many times smaller than the screen the picture is, and how many times longer its steps are.
const LEVELS = [null, [4, 1.5], [3, 1], [3, 1]];
const PLANES = 2880; // (units: after so many the planes that the steps end on, in the shader, are the same again)
const MEAN = '0.494'; // (of the heaps in the block: where the finer ones are too small to be seen, this stands for them)
const LAYERS = 4;

// ---- the shaders (each has its twin for WebGPU in gpu/programs-sf.js: change both together)

const QUAD = `
  varying vec2 vAt;
  void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
// Out: how light, how much, and how far off it begins and ends (as `far` below has it).
// `sun`: the way to it, and how far off one looks for clouds. `own`: the kind's span, the lowest foot as it is over the map; for banks how far the map reaches from its middle.
const MARCH = `
  uniform sampler2D solid, cover; uniform vec4 eye, right, up, ahead, layer, drift, sun, own;
  varying vec2 vAt;
  // (up.w: how far one has come through them; right.w: the form, and .25 more where the steps are half as long again)
  // (one dot of the block of cloud: its slice's place in the picture, and the next slice's with it)
  vec2 block(vec3 p) {
    p = fract(p); float z = p.z * 64.0, k = floor(z), f = z - k;
    vec2 at = (vec2(mod(k, 8.0), floor(k / 8.0)) * 66.0 + 1.0 + p.xy * 64.0) / 528.0;
    vec4 t = texture2D(solid, at); return mix(t.rg, t.ba, f);
  }
  // How much cloud there is at p (0 or less: none). fine: whether its small heaps are looked at (else their mean is taken, or
  // its outline would move as one comes nearer). Left in high: how high
  // in its cloud it is, 0 to 1, in bit: how much there is of its smallest heaps, in broad: how thick a ceiling is hereabouts, and in free: how far off the nearest is at least.
  float high, free, broad, bit;
  float cloud(vec3 p, float fine) {
    vec3 q = p + vec3(drift.xy, drift.z);
    // (its sides swell and draw in with the height, or a tall one would stand like a wall)
    vec2 at = q.xy + 22.0 * sin(p.z / vec2(150.0, 190.0) + q.yx / vec2(390.0, 430.0)), n = vec2(-1.0), torn = vec2(-1.0); vec4 m = texture2D(cover, at / ${TILE}.0); float d, rough = 1.0; high = (p.z - layer.x) / (layer.y - layer.x); free = 0.0; broad = 0.5; bit = ${MEAN};
    float c = clamp((m.r - 0.03) * 1.12, 0.0, 1.0), foot = p.z - own.x - m.g * own.y - 45.0 * sin(q.x / 170.0 + 1.3 * sin(q.y / 230.0)), tall = own.z + m.b * own.w;
    if (right.w < 0.5) {
      // (its heaps push its sides this far out: there is cloud beside its place on the map too, or they would end at a wall. Less at the foot, or it would stand there like a box)
      float most = clamp(tall * 0.65 - 60.0, 0.0, 540.0), push = most * (0.6 + 0.4 * smoothstep(0.0, 0.45, foot / tall)), out1 = m.a * ${FREE}.0;
      if (c <= 0.0 && out1 > 0.7 * push) { free = max(out1 - 0.7 * most - 110.0, 0.0); return -1.0; }
      // (far under and far over what is here it need not be looked for: a neighbour's heaps reach in from a little lower or higher)
      if (foot < -60.0 - 0.08 * own.y || foot > 1.7 * tall + 0.08 * own.y) return -1.0; rough = clamp(720.0 / tall, 0.4, 1.3);
      // (and it is made of round heaps from foot to top, drawn in a little at its foot; its sides are torn on the way up, or they hung in straight folds: by heaps too, for in waves they looked like marble from close by.
      // How high a heap hangs is asked where its cloud stands, not where it reaches to: between two clouds of unlike heights they would be cut off in long straight sides)
      if (push > 40.0) {
        n = block(q / eye.w); vec2 far = vec2(n.x - 0.6, mix((n.x - 0.6) * cos(p.z / 260.0), n.y - 0.6, 0.4));
        // (this heap doesn't reach as far as the nearest cloud)
        if (c <= 0.0 && m.a * ${(FREE * 0.92).toFixed(1)} > (length(far) + 0.14) * push) return -1.0;
        if (fine > 0.0) torn = block(q.yzx / (eye.w * 0.236)); vec4 o = texture2D(cover, (at + (far + 0.2 * min(fine, 1.0) * (torn - 0.5)) * push) / ${TILE}.0);
        c = clamp((o.r - 0.03) * 1.12, 0.0, 1.0); foot += (m.g - o.g) * own.y; tall = own.z + o.b * own.w;
      }
      // (towards its edge its foot rises: straight down to a flat foot, its side stood like a wall on a square corner)
      foot -= 0.28 * min(tall, 900.0) * (1.0 - smoothstep(0.1, 0.9, c)); high = foot / tall; if (c <= 0.0 || foot < -60.0 || high > 1.7) return -1.0;
      d = 1.25 * pow(c, 0.65) - high - 0.1 - 0.3 * (1.0 - smoothstep(0.0, 0.25, c)) - 0.16 * (1.0 - smoothstep(0.0, 0.3, high)); if (d < -0.45) return d; d = min(d, foot / 85.0);
    } else if (right.w < 1.5) {
      // (its foot rises and falls, it has gaps, and torn scraps hang below it)
      float wide = texture2D(cover, (p.yx + drift.yx) / ${TILE * 2.7} + 0.31).a, k = clamp((m.a - layer.z) * layer.w, 0.0, 1.0), h = (p.z - layer.x - drift.w * wide) / (layer.y - layer.x - drift.w);
      high = h; d = min((h - 0.55 * (1.0 - k)) * 2.2 - 0.1, (wide + 0.25 * (m.a - 0.5) - 0.37) * 5.0); broad = 0.6 * wide + 0.4 * m.a;
      if (c > 0.0) { float e = min(1.25 * pow(c, 0.65) - foot / tall - 0.35, foot / 60.0); if (e > d) { d = e; high = 0.35; } }
      if (d < -0.6) return d;
    } else {
      float k = clamp((m.a - layer.z) * layer.w, 0.0, 1.0), out1 = max(abs(p.x) / own.x, abs(p.y) / own.y), wall = smoothstep(0.8, 1.12, out1);
      d = k * 0.17 + wall * (0.5 + 0.45 * k) - high - 0.03; if (d < -0.45) return d;
    }
    if (n.x < 0.0) n = block(q / eye.w); d += (n.x - 0.62) * 0.62 * rough;
    if (d > -0.2) d += ((fine > 0.0 ? mix(${MEAN}, torn.x < 0.0 ? block(q.yzx / (eye.w * 0.236)).y : torn.y, min(fine, 1.0)) : ${MEAN}) - 0.6) * 0.26 * rough;
    // (close by the smallest ones are to be seen too)
    if (d > -0.1 && right.w < 0.5) { if (fine > 1.0) bit = mix(${MEAN}, block(q.zxy / (eye.w * 0.087)).y, fine - 1.0); d += (bit - 0.6) * 0.2 * max(rough, 0.7); }
    return d;
  }
  float odd(vec2 a) { return fract(a.x * 0.5 + a.y * a.y * 0.75); }
  // The next place to look at after t. All lie on planes across the view that stand still in the cloud while one flies (up.w): counted from the eye they would move on with it, and the cloud swam as one came nearer.
  float next(float t, float wide, float begin) { return (floor((t + up.w) / wide - begin + 0.002) + 1.0 + begin) * wide - up.w; }
  void main() {
    vec3 ray = ahead.xyz + right.xyz * vAt.x + up.xyz * vAt.y; float len = length(ray);
    // (from where to where the way out is in the layer: by how far ahead, not along the ray)
    float a = (layer.x - eye.z) / (abs(ray.z) < 1e-5 ? 1e-5 : ray.z), b = (layer.y - eye.z) / (abs(ray.z) < 1e-5 ? 1e-5 : ray.z);
    float t0 = max(min(a, b), 8.0), t1 = min(max(a, b), sun.w / len);
    if (t1 <= t0) { gl_FragColor = vec4(0.5, 0.0, 1.0, 1.0); return; }
    // (the planes lie a little further on from dot to dot, so that no steps show: sixteen beginnings to each four by four dots,
    // which is what EVEN takes together, so nothing of them is left)
    float n = 1.0 + 2.0 * fract(right.w), begin = odd(floor(gl_FragCoord.xy * 0.5)) * 0.25 + odd(floor(gl_FragCoord.xy)) + 0.03;
    float t = next(t0, n * (t0 < 130.0 * n ? 10.0 : t0 < 400.0 * n ? 20.0 : 40.0), begin), left = 1.0, light = 0.0, all = 0.0, first = 0.0, second = 0.0, last = 0.0, until = -1.0, dark = 0.0;
    float flat1 = max(length(ray.xy), 0.05);
    for (int i = 0; i < 400; i++) {
      if (left < 0.05 || t > t1) break;
      vec3 p = eye.xyz + ray * t; float d = cloud(p, 2.0 - smoothstep(4000.0, 9000.0, t) - smoothstep(1000.0, 3000.0, t)), h = clamp(high, 0.0, 1.0), vast = broad, small = bit;
      // (how long a step is in cloud, shortest near by and in its outer part, and how long outside)
      float off = t / (n * (0.8 + 0.4 * begin)), short1 = n * (off < 130.0 ? 10.0 : off < 400.0 ? 20.0 : off > 4500.0 || left < 0.25 ? 80.0 : off < 2600.0 && left > 0.6 ? 20.0 : 40.0), long1 = off < 400.0 ? 2.0 * short1 : off > 4500.0 ? 160.0 * n : 80.0 * n;
      // (a long one that ends in cloud is gone again in short ones, to find where the cloud begins)
      if (d > 0.0 && last > short1 * 1.6) { until = t; t = next(t - min(last, long1), short1, begin); last = 0.0; continue; }
      float dt = (d > -0.12 || t < until ? next(t, short1, begin) : next(max(t, t + free * 0.9 / flat1 - long1), long1, begin)) - t; last = dt;
      if (d > 0.0) {
        // (right about the view it comes in wisps, thick and thin: they go by as one flies, and it parts where one comes out)
        float wisp = right.w < 0.5 ? 1.0 - smoothstep(200.0, 600.0, t) : 0.0, thick = smoothstep(0.0, right.w < 0.5 ? 0.24 : 0.35, d) * ahead.w * mix(1.0, 2.2 * smoothstep(0.3, 0.75, small), wisp), take = 1.0 - exp(-thick * dt * len), w = left * take;
        // (how much of it the sun goes through on its way here, and what comes down from the sky and up from the ground)
        // (a ceiling hides the sun: there it need not be asked. Nor for what hardly shows)
        if (w > 0.07 || all == 0.0) dark = right.w > 0.5 && right.w < 1.5 ? 0.0 : max(cloud(p + sun.xyz * 55.0, 0.0), 0.0) * 55.0 + max(cloud(p + sun.xyz * 160.0, 0.0), 0.0) * 130.0;
        // (a ceiling is dark where it hangs low, and lighter up in its hollows, where it is thin; the foot of
        // a wall of sand is as light as the haze over the ground before it)
        // (close by the edge of a heap's shadow would show as a line: there it is dark by how thick it is instead)
        float l = right.w < 0.5 ? 0.72 * mix(exp(-1.6 * (d + 0.9 * wisp * (small - ${MEAN}))), exp(-dark * ahead.w * 1.5), smoothstep(80.0, 500.0, t)) + 0.28 * smoothstep(-0.1, 0.8, h) : right.w < 1.5 ? clamp(0.12 + 1.05 * h + 0.4 * (0.3 - d) + 2.0 * (0.52 - vast), 0.0, 1.0) : clamp(0.6 * exp(-dark * ahead.w * 0.9) + 0.55 * smoothstep(0.0, 0.6, h) - 0.2 * smoothstep(0.1, 0.6, d) + 0.6 * (1.0 - smoothstep(0.03, 0.24 + 0.22 * smoothstep(3500.0, 8000.0, t), h)) * smoothstep(1500.0, 4500.0, t), 0.0, 1.0);
        light += w * l; all += w; first += w * t; second += w * t * t; left -= w;
      }
      t += dt;
    }
    // (what it fades to a long way off is the haze)
    float k = max(all, 1e-5), mid = first / k, wide = sqrt(max(second / k - mid * mid, 0.0));
    if (all < 0.002) { gl_FragColor = vec4(0.5, 0.0, log2(max(t0, 16.0) / 16.0) / 10.5, log2(max(t0 + 200.0, 16.0) / 16.0) / 10.5); return; }
    gl_FragColor = vec4(light / k, min(1.0, all * 1.0527), log2(max(mid - 1.6 * wide, 16.0) / 16.0) / 10.5, log2(max(mid + 1.6 * wide, 17.0) / 16.0) / 10.5);
  }`;
// Its dots differ from one to the next by where their steps began: four by four of them are taken together, which has each
// beginning once. (what lies in no cloud says nothing of how far off it is)
const EVEN = `
  uniform sampler2D low;
  void main() {
    ivec2 at = ivec2(gl_FragCoord.xy), end = textureSize(low, 0) - 1; vec4 s = vec4(0.0);
    for (int i = 0; i < 16; i++) { vec4 q = texelFetch(low, clamp(at + ivec2(i % 4, i / 4) - 1, ivec2(0), end), 0); s += vec4(q.r, 1.0, q.b, q.a) * (q.g + 1e-5); }
    gl_FragColor = vec4(s.r / s.g, s.g / 16.0, s.b / s.g, s.a / s.g);
  }`;
// Lays it over the view. `mode`: how many layers it comes in, 1 / that, whether how far off things are is known, and how much
// of the haze it has (a wall of sand is to be seen through some of it).
const LAY_VERT = `
  uniform vec4 mode;
  varying vec2 vAt; varying float vLayer;
  void main() { vAt = position.xy; vLayer = (float(gl_InstanceID) + 0.5) * mode.y; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const LAY = `
  uniform sampler2D low; uniform vec4 right, up, ahead, mode, sun, flash; uniform vec3 eye, bright, dim, glare, fogTint; uniform vec2 fogRange; uniform mat4 projectionMatrix;
  varying vec2 vAt; varying float vLayer;
  void main() {
    // (EVEN's four by four lie half a dot further on)
    vec4 s = texture2D(low, vAt * 0.5 + 0.5 - 0.5 / vec2(textureSize(low, 0))); if (s.g < 0.006) discard;
    vec3 ray = ahead.xyz + right.xyz * vAt.x + up.xyz * vAt.y; float len = length(ray);
    float a = exp2(s.b * 10.5) * 16.0, b = max(exp2(s.a * 10.5) * 16.0, a + 60.0), mid = 0.5 * (a + b), at = mix(a, b, vLayer);
    float show = 1.0 - pow(1.0 - min(s.g, 0.995), mode.y);
    float to = clamp(dot(ray / len, sun.xyz), 0.0, 1.0), clear = fogRange.y > 0.0 ? clamp((fogRange.y - mid * len * mode.w) / max(1.0, fogRange.y - fogRange.x), 0.0, 1.0) : 1.0;
    vec3 c = mix(dim, bright, s.r) + glare * pow(to, 10.0) * (1.0 - 0.75 * s.g) * s.r;
    vec2 away = (eye + ray * mid).xy - flash.xy; c += flash.w * exp(-dot(away, away) / (flash.z * flash.z)) * (0.4 + 0.6 * (1.0 - s.r));
    show *= smoothstep(0.0, 0.25, clear);
    // (each layer is rounded to a step of the screen's colours, and a thin one ended at a hard edge: noise of one step spreads that)
    float noise = mode.y < 1.0 ? fract(52.9829189 * fract(dot(gl_FragCoord.xy + vLayer * 97.0, vec2(0.06711056, 0.00583715)))) - 0.5 : 0.0;
    gl_FragColor = vec4(mix(fogTint, c, clear) * show + noise / 255.0, show);
    vec4 z = projectionMatrix * vec4(0.0, 0.0, -at, 1.0); gl_FragDepth = clamp(z.z / z.w * 0.5 + 0.5, 0.0, 1.0);
  }`;

// The thin clouds far above, that no craft reaches: one flat sheet of them, drawn where there is sky. `kinds`: how much of
// it is streaks, ripples and veil, and in how much of the sky there is any; `deck`: how closed a veil lies over all of it;
// `place`: how high they are, how wide the picture lies, and how far it has gone.
const HIGH_VERT = `
  varying vec2 vAt;
  void main() { vAt = position.xy; vec4 z = projectionMatrix * vec4(0.0, 0.0, -${FAR * 4}.0, 1.0); gl_Position = vec4(position.xy, z.z / z.w, 1.0); }`;
const HIGH = `
  uniform sampler2D high; uniform vec4 right, up, ahead, sun, kinds, place; uniform vec3 eye, bright, dim, glare, fogTint; uniform float deck;
  varying vec2 vAt;
  void main() {
    vec3 ray = ahead.xyz + right.xyz * vAt.x + up.xyz * vAt.y; float len = length(ray), el = ray.z / len;
    vec2 q = (eye.xy + ray.xy * ((place.x - eye.z) / max(ray.z, 0.0001)) + place.zw) / place.y;
    vec4 a = texture2D(high, q), b = texture2D(high, q.yx * 2.7 + 0.37);
    if (el < 0.015) discard;
    float some = smoothstep(1.0 - kinds.w, 1.45 - kinds.w, a.a), torn = smoothstep(0.35, 0.95, a.b * 0.75 + b.b * 0.35);
    float s = a.r * kinds.x * (0.6 + 0.6 * b.b) + a.g * kinds.y * smoothstep(0.35, 0.75, b.a) * (0.35 + 0.65 * torn) + torn * kinds.z;
    float show = clamp(s, 0.0, 1.0) * some; show = max(show, deck * (0.72 + 0.28 * smoothstep(0.2, 0.7, a.b)));
    // (thin, it is as light as the sun makes it; a closed one is dark where it is thick)
    float to = clamp(dot(ray / len, sun.xyz), 0.0, 1.0), l = mix(1.0 - 0.25 * show, 1.0 - smoothstep(0.3, 0.7, a.a * 0.55 + a.b * 0.35 + b.b * 0.1), deck);
    vec3 c = mix(dim, bright, l) + glare * pow(to, 8.0) * (1.0 - 0.6 * show);
    float near = smoothstep(0.03, 0.3, el); show *= smoothstep(0.015, 0.14, el);
    gl_FragColor = vec4(mix(fogTint, c, near) * show, show);
  }`;

// What is left of the light in their shadow, for what stands on the ground: the picture the ground itself has it from.
export const SHADE_GLSL = `
  uniform sampler2D cloudMap; uniform vec3 cloudAt;
  vec3 overcast(vec2 at) { return cloudAt.z > 0.0 ? texture2D(cloudMap, (at + cloudAt.xy) / cloudAt.z).rgb : vec3(1.0); }`;

const _v = new THREE.Vector3();
const quad = () => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  g.instanceCount = 1;
  return g;
};
const picture = (data, w, h) => {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
};

const small = t => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  return t;
};

// What each kind has far above: how high (units over the highest ground), how much of the sky at least and at most has some,
// how closed it is, how much it shows, how light its dark side is beside its light one, and how fast it goes beside the wind.
const ABOVE = {
  fair: { up: 5200, some: [0.12, 0.95], deck: 0, show: 0.8, dim: 0.86, drift: 1.2 },
  rain: { up: 3300, some: [0.5, 0.5], deck: 0.92, show: 0, dim: 0.62, drift: 0.7 },
  snow: { up: 4000, some: [1, 1], deck: 0.6, show: 0.35, dim: 0.8, drift: 0.4 }
};
const SHEET = 27000; // (units to one picture of them)

export class LandClouds {
  // `sky`: what the map's own sky is like ({ above: its colour overhead }).
  constructor(renderer, world, land, sky) {
    Object.assign(this, { renderer, world, land });
    this.kind = land.weather?.kind || 'fair';
    const K = (this.look = { ...KINDS[this.kind] });
    if (this.kind === 'fair') K.much = coverOver(land.source.terrainType, land.seed || 0);
    const V = (x = 0, y = 0, z = 0, w = 0) => ({ value: new THREE.Vector4(x, y, z, w) }),
      C = () => ({ value: new THREE.Color() }),
      // (over a city they hang above its common roofs, not among them; only its great towers go up through them)
      floor = K.form === 2 ? land.lo : land.hi + (land.made?.clouds?.[this.kind] || 0),
      { right, up, ahead, sun } = { right: V(0, 0, 0, K.form), up: V(), ahead: V(0, 0, 0, K.thick), sun: V(0, 0, 1, FAR) },
      own = K.form === 2 ? V(land.halfX, land.halfY) : V(floor + K.span[0], ...K.span.slice(1));
    this.uniforms = { right, up, ahead, sun };
    this.march = new THREE.Mesh(
      quad(),
      new THREE.ShaderMaterial({
        name: 'sfCloudMarch',
        vertexShader: QUAD,
        fragmentShader: MARCH,
        depthTest: false,
        depthWrite: false,
        blending: THREE.NoBlending,
        uniforms: { ...this.uniforms, solid: { value: null }, cover: { value: null }, eye: V(0, 0, 0, K.heap), layer: V(floor + K.foot[0], floor + K.foot[1], 0.5, 2), drift: V(0, 0, 0, K.rise), own }
      })
    );
    this.even = new THREE.Mesh(
      quad(),
      new THREE.ShaderMaterial({ name: 'sfCloudEven', vertexShader: QUAD, fragmentShader: EVEN, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { low: { value: null } } })
    );
    const day = lighting.fogTint;
    this.over = new THREE.Mesh(
      quad(),
      new THREE.ShaderMaterial({
        name: 'sfCloudLay',
        vertexShader: LAY_VERT,
        fragmentShader: LAY,
        transparent: true,
        premultipliedAlpha: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        uniforms: { ...this.uniforms, low: { value: null }, mode: V(1, 1), flash: V(0, 0, 1300, 0), eye: { value: new THREE.Vector3() }, bright: C(), dim: C(), glare: C(), fogTint: day, fogRange: lighting.fogRange }
      })
    );
    // (from battle to battle another mix of kinds, and a sky full of them, half full or nearly clear)
    const H = ABOVE[this.kind],
      seed = land.seed || 0,
      part = k => (((seed * k) % 1) + 1) % 1,
      [a, b, c] = [part(0.7548777), part(0.5698403), part(0.3819661)],
      all = Math.max(a, b, c);
    this.from = [b, c];
    if (H) {
      this.high = new THREE.Mesh(
        quad(),
        new THREE.ShaderMaterial({
          name: 'sfCloudHigh',
          vertexShader: HIGH_VERT,
          fragmentShader: HIGH,
          transparent: true,
          premultipliedAlpha: true,
          depthWrite: false,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
          blendSrcAlpha: THREE.ZeroFactor,
          blendDstAlpha: THREE.OneFactor,
          uniforms: {
            ...this.uniforms,
            high: { value: null },
            kinds: V((H.show * a) / all, (0.75 * H.show * b) / all, (0.6 * H.show * c) / all, H.some[0] + (H.some[1] - H.some[0]) * cloudiness(seed)),
            place: V(floor + H.up, SHEET),
            deck: { value: H.deck },
            eye: this.over.material.uniforms.eye,
            bright: C(),
            dim: C(),
            glare: C(),
            fogTint: day
          }
        })
      );
      // (over the sky, under all else that is seen through)
      this.high.renderOrder = -0.5;
      this.high.visible = false;
      renderer.scene.add(this.high);
    }
    for (const m of [this.march, this.even, this.over, this.high]) if (m) m.frustumCulled = false;
    // (over the water and what lies on the ground, under smoke, shots and all that glows)
    this.over.renderOrder = 4.4;
    this.over.visible = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.march);
    this.second = new THREE.Scene();
    this.second.add(this.even);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.colours(sky);
    renderer.scene.add(this.over);
    this.ready = SF_PREFS.clouds ? this.make() : Promise.resolve();
  }

  // Their pictures, made the first time they are to be seen: a pilot who has them off waits for none.
  make() {
    const K = this.look;
    // (those far above come later: they take longer to make)
    return (this.making ||= Promise.all([
      work('cloud', { much: this.kind === 'fair' ? K.much : 0.3, single: this.kind === 'fair' }).then(p => p && this.fill(p.mips)),
      this.high && work('cloudhigh', {}).then(p => p && this.fillHigh(p.mips[0].data))
    ]));
  }

  // Their light and dark side: as light as the hour is, in the colours of its sun and its sky.
  colours(sky) {
    const K = this.look,
      { bright, dim, glare } = this.over.material.uniforms,
      air = lighting.fogTint.value,
      sun = lighting.sunColor.value,
      top = Math.max(sun.r, sun.g, sun.b, 0.05),
      light = Math.max(air.r, air.g, air.b),
      above = new THREE.Color(...(sky?.above || air.toArray()));
    if (this.kind === 'fair') {
      // (as white as the haze is light, warm by the sun; the dark side has the sky in it)
      const k = Math.min(0.94, light * 1.12 + 0.03),
        // (under a red sky more of both: white and grey ones looked cut out of another day)
        red = Math.max(0, Math.min(1, (1.6 * (above.r - above.b)) / Math.max(above.r, 0.05))),
        // (its rose rather than the sun's yellow, or they look like dust)
        glow = new THREE.Color().copy(sun).multiplyScalar(1 / top).lerp(above.clone().multiplyScalar(1 / Math.max(above.r, above.g, above.b, 0.05)), 0.7 * red),
        warm = 0.28 + 0.06 * red;
      bright.value.setRGB(...['r', 'g', 'b'].map(c => k * (1 - warm + warm * glow[c])));
      // (in a land with a light of its own they have it, in a dark one most of all)
      const own = Math.min(0.9, 2 * (1 - Math.min(air.r, air.g, air.b) / Math.max(light, 0.01))) * (1 - 0.5 * Math.min(1, light));
      bright.value.multiply(new THREE.Color(1, 1, 1).lerp(new THREE.Color().copy(air).multiplyScalar(1 / Math.max(light, 0.01)), own));
      dim.value.copy(air).multiplyScalar(K.dim).lerp(above.clone().multiplyScalar(0.8), 0.25 + 0.25 * red);
      // (where they are as light as can be already, the sun behind them adds little: their heaps would be lost in the glare)
      const spare = Math.max(0.05, 0.99 - Math.max(...bright.value.toArray()));
      glare.value.copy(sun).multiplyScalar(Math.min(spare, 0.35 * Math.min(1, light + 0.1)) / top);
    } else {
      bright.value.copy(air).multiplyScalar(K.lit);
      dim.value.copy(air).multiplyScalar(K.dim);
      glare.value.setRGB(0, 0, 0);
    }
    if (this.high) {
      // (thin ones are lighter than the sky they lie on, by day and by night; a deck is near the haze)
      const U = this.high.material.uniforms,
        k = this.kind === 'fair' ? 0.35 : 0;
      U.bright.value.copy(bright.value).lerp(new THREE.Color(1, 1, 1), k * Math.min(1, light)).multiplyScalar(this.kind === 'fair' ? 1 : 1.08);
      // (as the clouds painted on the sky are: its colour, made light)
      const top1 = Math.max(above.r, above.g, above.b, 0.01);
      if (k) U.bright.value.lerp(above.clone().multiplyScalar(Math.min(1, light) / top1).lerp(new THREE.Color(1, 1, 1), 0.45 * Math.min(1, light)), 0.7);
      // (over a dark land they are faint)
      U.bright.value.lerp(air, 0.55 * (1 - Math.min(1, light * 1.4)));
      U.dim.value.copy(U.bright.value).multiplyScalar(ABOVE[this.kind].dim);
      U.glare.value.copy(glare.value).multiplyScalar(1.3);
    }
  }

  fill([solid, cover]) {
    if (this.gone) return;
    const { data } = cover,
      n = Math.round(Math.sqrt(data.length / 4)),
      { layer } = this.march.material.uniforms,
      { much, shade } = this.look;
    if (this.kind === 'fair') this.made = { solid: solid.data, cover: data, side: n, heap: this.look.heap };
    if (this.kind !== 'fair') {
      const sorted = Uint8Array.from({ length: data.length / 4 }, (_, i) => data[i * 4 + 3]).sort(),
        from = sorted[Math.floor(sorted.length * (1 - much))] / 255,
        most = sorted[Math.floor(sorted.length * 0.995)] / 255;
      layer.value.z = from;
      layer.value.w = 1 / Math.max(0.05, most - from);
    }
    const T = (this.pictures = [picture(solid.data, SOLID.wide, SOLID.wide), picture(data, n, n)]),
      C = T[1];
    C.wrapS = C.wrapT = THREE.RepeatWrapping;
    if (shade) {
      const dark = new Uint8Array(data.length),
        // (torn at the edge, by a slice of what the clouds are made of: a whole number of times over the picture)
        cell = SOLID.wide / SOLID.across,
        slice = v => 2 * cell + 1 + (((v * 23 * SOLID.n) / n) | 0) % SOLID.n;
      for (let i = 0; i < data.length; i += 4) {
        const x = (i >> 2) % n,
          y = (i >> 2) / n,
          torn = solid.data[(slice(y) * SOLID.wide + slice(x)) * 4] / 255 - 0.55,
          k = Math.max(0, Math.min(1, (data[i] / 255 - 0.12 + 0.35 * torn) / 0.4)) * (data[i] ? 1 : 0),
          s = k * k * (3 - 2 * k) * shade;
        dark.set([255 * (1 - s), 255 * (1 - s * 0.94), 255 * (1 - s * 0.85), 255], i);
      }
      T.push((this.shades = small(picture(dark, n, n))));
    }
    this.march.material.uniforms.solid.value = T[0];
    this.march.material.uniforms.cover.value = T[1];
  }

  fillHigh(data) {
    if (this.gone) return;
    const n = Math.round(Math.sqrt(data.length / 4)),
      t = (this.sheet = small(picture(data, n, n)));
    t.anisotropy = 4;
    this.high.material.uniforms.high.value = t;
  }

  // The shadow they throw goes in place of the map's own picture of one, for the ground and all that stands or flies over it:
  // { map, at (as lighting.cloudAt has it) }, or null.
  get shadow() {
    // (off: nor the map's own picture of one, or shadows would go over the ground under an empty sky)
    if (!SF_PREFS.clouds) return (this.none ||= { map: picture(new Uint8Array(4).fill(255), 1, 1), at: new THREE.Vector3(0, 0, TILE) });
    if (!this.shades || !this.level) return null;
    const s = lighting.sunDir.value,
      { drift, layer } = this.march.material.uniforms,
      // (their middle, seen from the ground along the sun)
      k = (layer.value.x + 0.2 * (layer.value.y - layer.value.x) - (this.land.lo + this.land.hi) / 2) / Math.max(0.25, s.z);
    return { map: this.shades, at: (this.at ||= new THREE.Vector3()).set(drift.value.x + s.x * k, drift.value.y + s.y * k, TILE) };
  }

  // (off in Flight Settings: nothing of them is worked out or drawn)
  get level() {
    return !SF_PREFS.clouds ? null : LEVELS[Math.max(0, Math.min(3, gfx.shader | 0))];
  }

  // `flash`: the lightning there is now.
  frame(dt, flash = 0) {
    if (!SF_PREFS.clouds) return;
    this.make();
    const wind = landWind(this.land, 0),
      U = this.march.material.uniforms,
      go = weatherTime(this.world) * wind.speed * this.look.drift;
    // (the cover goes with the wind and the heaps rise through it, so their shapes change on the way; each battle begins
    // over another part of it)
    const [ox, oy] = this.from;
    U.drift.value.set(ox * TILE - wind.x * go, oy * TILE - wind.y * go, -weatherTime(this.world) * 4, this.look.rise);
    if (this.high) {
      const far = weatherTime(this.world) * wind.speed * ABOVE[this.kind].drift,
        P = this.high.material.uniforms.place.value;
      P.z = ox * SHEET - wind.x * far;
      P.w = oy * SHEET - wind.y * far;
    }
    const F = this.over.material.uniforms.flash.value;
    // (each flash somewhere else in the cloud)
    if (flash > 0.02 && this.dark) {
      const a = Math.random() * 6.283,
        e = this.renderer.camera.position,
        d = 700 + Math.random() * 1700;
      F.x = e.x + Math.cos(a) * d;
      F.y = e.y + Math.sin(a) * d;
    }
    this.dark = flash <= 0.02;
    F.w = flash * 0.65 * SF_PREFS.flash;
  }

  // How much of the sun is left for the pilot's craft `u`, 1 out of cloud (sfcloudin.js). It comes and goes in a moment, not at once.
  sunFor(u, dt) {
    const { drift, own } = this.march.material.uniforms,
      now = u && this.made && this.level ? sunIn({ ...this.made, drift: drift.value, own: own.value }, this.look.thick, u, lighting.sunDir.value) : 1;
    this.sunLeft = (this.sunLeft ?? now) + (now - (this.sunLeft ?? now)) * (1 - Math.exp(-dt / 0.3));
    return this.sunLeft;
  }

  // How far the eye has gone through them, the way it looks. A turn alone counts for nothing: the planes turn with it.
  pass(eye, ahead) {
    const { drift, up } = this.march.material.uniforms,
      at = [eye.x + drift.value.x, eye.y + drift.value.y, eye.z + drift.value.z],
      was = this.eyeWas || at,
      gone = up.value.w + (at[0] - was[0]) * ahead.x + (at[1] - was[1]) * ahead.y + (at[2] - was[2]) * ahead.z;
    up.value.w = ((gone % PLANES) + PLANES) % PLANES;
    this.eyeWas = at;
  }

  // The picture of them, from where the camera is: before the frame is drawn.
  draw(r) {
    const L = this.level,
      on = !!(L && this.pictures);
    this.over.visible = on;
    if (this.high) this.high.visible = !!(L && this.sheet);
    if (!on) return;
    const cam = this.renderer.camera,
      pr = r.getPixelRatio?.() || 1,
      w = Math.max(8, Math.round((this.renderer.width * pr) / L[0])),
      h = Math.max(8, Math.round((this.renderer.height * pr) / L[0]));
    if (this.targets?.[0].width !== w || this.targets[0].height !== h) {
      for (const t of this.targets || []) t.dispose();
      this.targets = [0, 1].map(() => {
        const t = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
        t.texture.colorSpace = THREE.NoColorSpace;
        t.texture.generateMipmaps = false;
        t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter;
        return t;
      });
      this.even.material.uniforms.low.value = this.targets[0].texture;
      this.over.material.uniforms.low.value = this.targets[1].texture;
    }
    cam.updateMatrixWorld();
    const { right, up, ahead, sun } = this.uniforms,
      e = cam.matrixWorld.elements,
      tan = 1 / cam.projectionMatrix.elements[5],
      wide = 1 / cam.projectionMatrix.elements[0],
      set = (u, x, y, z) => ((u.value.x = x), (u.value.y = y), (u.value.z = z));
    set(right, e[0] * wide, e[1] * wide, e[2] * wide);
    set(up, e[4] * tan, e[5] * tan, e[6] * tan);
    set(ahead, -e[8], -e[9], -e[10]);
    right.value.w = this.look.form + (L[1] - 1) / 2;
    set(sun, ...lighting.sunDir.value.toArray());
    _v.setFromMatrixPosition(cam.matrixWorld);
    this.pass(_v, ahead.value);
    set(this.march.material.uniforms.eye, ..._v.toArray());
    this.over.material.uniforms.eye.value.copy(_v);
    // (past where the haze has them whole there is nothing to look for)
    const end = lighting.fogRange.value.y;
    sun.value.w = end > 0 ? Math.min(FAR, end / this.look.haze) : FAR;
    // (WebGPU knows how far off what is behind it is, unless that is switched off)
    const soft = !!r.isWebGPURenderer || r === this.renderer.gpu,
      known = soft && gfx.soft !== false && r.softOn !== false,
      many = known ? 1 : LAYERS;
    this.over.material.depthTest = !known;
    this.over.geometry.instanceCount = many;
    this.over.material.uniforms.mode.value.set(many, 1 / many, known ? 1 : 0, this.look.haze);
    r.gpuLabel = 'clouds';
    r.setRenderTarget(this.targets[0]);
    r.render(this.scene, this.camera);
    r.setRenderTarget(this.targets[1]);
    r.render(this.second, this.camera);
    r.setRenderTarget(null);
  }

  dispose() {
    this.gone = true;
    this.over.removeFromParent();
    this.high?.removeFromParent();
    for (const t of this.targets || []) t.dispose();
    for (const t of [...(this.pictures || []), this.sheet, this.none?.map]) t?.dispose();
    for (const m of [this.march, this.even, this.over, this.high]) {
      if (!m) continue;
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}
