// What the ground of a battle over a land map is drawn with. The land game's own material (terrain.js) is for a camera
// high over it: pictures of 512 dots over some 200 units, laid from straight above. Flown over low they were blurred, ran
// down every steep slope and showed how they repeat. This one is made for that, from the same pictures:
//   each picture is kept as large as its file has it, up to PICTURE.most, and a small one is enlarged (sflandtexwork.js);
//   on slopes a picture is laid from the side;
//   it does not repeat in rows: every so far another part of it goes on, blended in;
//   fine detail of the ground's own kind (rock, earth, grass, snow), made from numbers, is seen close by and fades with
//   its size on the screen, so there is no line where it ends.
// Nothing here is set for any one map: a mod's own maps and pictures go the same way.
import * as THREE from 'three';
import { loadDDS, loadTexture, loadTextureCanvas } from '../dds.js';
import { gfx } from '../gfx.js';
import { ROOF, ROOF_GLSL } from './sflandroof.js';
import { lighting } from '../model.js';
import { noise } from './sfland.js';
import { WORK, DETAILS, SMALL } from './sflandtexwork.js';
import { shiftOf } from './sfgroundlooks.js';
import { BEDS_GLSL, strataOf } from './sfrock.js';

// The size of every picture in the ground: as the largest of its files, within these. Bumps show less: at most half.
export const PICTURE = { least: 1024, most: 2048, bump: 1024, detail: 512 };
// No picture is brighter than this in all: a pure white one burns out in the sun, and its hills with it.
const BRIGHT = 215;
// (as many layers as the land game's ground can have: terrain.js)
const SLOTS = 64;
// How wide each of DETAILS lies (units; the twin has these numbers of its own).
export const WIDE = [46, 27, 21, 44];
// What the haze takes on toward the sun, on top of lighting.fogTint (sflandsky.js), for all that fades into it.
export const hazeSun = { value: new THREE.Color(0, 0, 0) };

const clamp = THREE.MathUtils.clamp;

// ---- workers

// (`quick`: small jobs the page waits for one after the other, which would stand behind the large ones)
const crews = { heavy: null, quick: null },
  waiting = new Map();
let last = 0,
  resting = 0,
  broken = false;
const WEIGHT = { tree: 4, floor: 6, about: 3, foot: 0.3, detail: 2, sky: 3, cloud: 3, cloudhigh: 5 }; // (how long each takes, a picture being 1)
function stop(name) {
  for (const w of crews[name] || []) w.terminate();
  crews[name] = null;
}
function fail() {
  broken = true;
  stop('heavy');
  stop('quick');
  for (const { what, job, done } of waiting.values()) done(alone(what, job));
  waiting.clear();
}
async function alone(what, job) {
  await new Promise(r => setTimeout(r));
  try {
    return WORK[what](job);
  } catch (e) {
    console.warn('land picture:', e.message);
    return null;
  }
}
// Has `what` of sflandtexwork.js done with `job`; null if it cannot be. The workers go once nothing is left to do (the quick
// ones with forgetSmalls: their jobs come one at a time).
export function work(what, job) {
  if (broken || typeof Worker === 'undefined') return alone(what, job);
  const name = what === 'smalls' ? 'quick' : 'heavy';
  try {
    if (!crews[name]) {
      // (both lots together leave the page and its graphics two of the PC's threads)
      const free = (globalThis.navigator?.hardwareConcurrency || 4) - 2,
        few = free < 6 ? 1 : 2,
        many = name === 'quick' ? few : Math.max(1, Math.min(10, free - few));
      crews[name] = Array.from({ length: many }, () => {
        const w = new Worker(new URL('./sflandtexwork.js', import.meta.url), { type: 'module' });
        w.load = 0;
        w.onerror = fail;
        w.onmessage = ({ data }) => {
          const q = waiting.get(data.id);
          waiting.delete(data.id);
          if (q) w.load -= q.weight;
          if (data.error) console.warn('land picture:', data.error);
          q?.done(data.made || null);
          if ([...waiting.values()].some(o => o.name === name)) return;
          if (name === 'heavy') return stop(name);
          // (should the land never be finished, they go by themselves)
          clearTimeout(resting);
          resting = setTimeout(forgetSmalls, 4000);
        };
        return w;
      });
    }
  } catch {
    fail();
    return alone(what, job);
  }
  return new Promise(done => {
    const id = ++last,
      weight = WEIGHT[what] || 1,
      w = crews[name].reduce((a, b) => (b.load < a.load ? b : a));
    waiting.set(id, { what, job, done, name, weight });
    w.load += weight;
    w.postMessage({ id, what, job });
  });
}

// The picture of file `name` made small, as sflandtexwork.js smallsOf has it, or null. Read back from a canvas of the page
// each took as long as a frame or several, a hundred times over while a land was laid.
const smalls = new Map();
export function smallsOf(name) {
  if (!smalls.has(name)) smalls.set(name, small(name).catch(() => null));
  return smalls.get(name);
}
export function forgetSmalls() {
  smalls.clear();
  if (![...waiting.values()].some(o => o.name === 'quick')) stop('quick');
}
async function small(name) {
  const dds = await loadDDS(name, true).catch(() => null),
    job = dds?.mipmaps?.length ? forWork({ ...dds, mipmaps: dds.mipmaps.slice(0, 1) }) : null,
    made = job?.mips.length && typeof OffscreenCanvas !== 'undefined' ? await work('smalls', job) : null;
  if (made) return made;
  // (a kind of file the workers cannot read, or none of them)
  const cv = await loadTextureCanvas(name),
    out = {};
  if (!cv?.width) return null;
  for (const [how, n] of SMALL) {
    const to = Object.assign(document.createElement('canvas'), { width: n, height: n }),
      g = to.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = how;
    g.drawImage(cv, 0, 0, n, n);
    out[(how === 'high' ? 'high' : 'plain') + n] = g.getImageData(0, 0, n, n).data;
  }
  return out;
}

// A file's picture as the workers take it, or null for one of a kind that cannot be read here. Its own copies of the
// blocks: a piece of a file would take the whole file with it.
export function forWork(dds) {
  const kind = !dds?.compressed ? 0 : { [THREE.RGBA_S3TC_DXT1_Format]: 1, [THREE.RGBA_S3TC_DXT3_Format]: 3, [THREE.RGBA_S3TC_DXT5_Format]: 5 }[dds.format];
  if (!dds?.mipmaps?.length || kind === undefined) return null;
  return { kind, mips: dds.mipmaps.filter(m => m.data?.length).map(m => ({ width: m.width, height: m.height, data: new Uint8Array(m.data) })) };
}

// ---- what the ground is of

const MADE = /concrete|urban|metal|street|panel|_floor|brick|tile(?!rock)|road|deck|runway/i,
  SNOW = /snow|frost|(^|_)ice/i,
  GRASS = /grass|moss|flowr|flower|wheat|jungle|lawn|meadow|field/i,
  ROCK = /rock|cliff|rck|mnt|mount|crtr|crater|tower|lava|volc|stone|geonosis/i,
  LOOSE = /sand|dirt|mud|gravel|moon|desert|dust|earth|soil|riverbed|ash|salt|beach/i,
  GREEN = /grnd|ground|forest|temp/i;

// Which of DETAILS goes with a ground picture, how much of it is seen, and whether the picture
// may be broken up (a road or a floor may not). `mean`: its mean colour.
export function lookOf(layer, mean = [128, 128, 128]) {
  const name = layer?.texture || '',
    at = k => DETAILS.indexOf(k),
    [r, g, b] = mean,
    green = g > r * 1.02 && g > b * 1.15;
  if (MADE.test(name)) return { detail: at('grain'), much: 0.25, broken: false };
  if (SNOW.test(name)) return { detail: at('snow'), much: 0.42, broken: true };
  if (GRASS.test(name)) return { detail: at('grass'), much: 0.62, broken: true };
  if (ROCK.test(name)) return { detail: at('rock'), much: 0.55, broken: true };
  if (LOOSE.test(name)) return { detail: at('grain'), much: /mud|smth|smooth/i.test(name) ? 0.4 : 0.62, broken: true };
  if (GREEN.test(name) ? green || r < 1.5 * b : green) return { detail: at('grass'), much: 0.6, broken: true };
  return { detail: at(layer?.kind === 5 ? 'rock' : 'grain'), much: 0.55, broken: true };
}

// Which part of its picture the ground has at (x, y), how thick its fine detail lies, and the slow change of light over the
// land: the last three of its `shade`.
export const lieOf = (x, y) => [
  1.7 * noise(x / 760 + 11, y / 760) + 0.5 * noise(x / 230, y / 230 + 5),
  clamp(0.5 + 0.7 * noise(x / 210 + 21, y / 210) + 0.45 * noise(x / 83, y / 83 + 9), 0, 1),
  clamp(1.1 * noise(x / 1900 + 3, y / 1900) + 0.6 * noise(x / 640, y / 640 + 7), -1, 1)
];

// The two ways a layer's picture runs over the ground, as the land game lays it (terrain.js texturePlanes).
function planesOf(L) {
  const k = 1 / (L.tile > 0 ? L.tile : 215),
    s = Math.sin(L.tilt || 0),
    c = Math.cos(L.tilt || 0),
    S = Math.sin(L.turn || 0),
    C = Math.cos(L.turn || 0);
  return [
    [k * C, -k * S, 0],
    [k * c * S, k * c * C, -k * s]
  ];
}

// ---- the material (gpu/programs-sf.js has its twin for WebGPU: change both together)

const VERT = `
  in vec4 layers; in vec2 corner; in vec4 shade;
  out vec2 vCorner; out vec3 vNormal; out vec3 vWorld; out vec4 vShade; flat out vec4 vLayers;
  void main() {
    vCorner = corner; vLayers = layers; vShade = shade;
    vNormal = normal; vWorld = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const FRAG = `
  precision highp sampler2DArray;
  uniform sampler2DArray map, bump;
  uniform sampler2D fineA, fineB, fineC, fineD, clouds, foot; uniform vec4 footAt;
  uniform vec4 planeU[${SLOTS}], planeV[${SLOTS}], matDiffuse[${SLOTS}], matSpecular[${SLOTS}];
  uniform vec3 cloudAt; uniform float detail, wet; uniform vec4 strata;
  uniform vec3 sunDir, sunColor, fillDir, fillColor, fillDir2, fillColor2, ambient, fogTint, hazeSun; uniform vec2 fogRange;
  uniform highp sampler2DShadow shadowMap; uniform mat4 shadowMatrix; uniform float shadowOn, shadowTexel;
  ${ROOF_GLSL}
  float sunlit(vec3 wp) {
    if (shadowOn < 0.5) return 1.0;
    vec3 p = (shadowMatrix * vec4(wp + vec3(0.0, 0.0, 1.5), 1.0)).xyz;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return mix(0.5 * shadowOn, 1.0, inWood(wp, 0.0, sunDir));
    float d = p.z - 0.0015, o = shadowTexel * 1.3, s = texture(shadowMap, vec3(p.xy, d));
    s += texture(shadowMap, vec3(p.xy + vec2(-o, -o), d)) + texture(shadowMap, vec3(p.xy + vec2(o, -o), d)) + texture(shadowMap, vec3(p.xy + vec2(-o, o), d)) + texture(shadowMap, vec3(p.xy + vec2(o, o), d));
    vec2 e = min(p.xy, 1.0 - p.xy);
    return mix(0.5 * shadowOn, 1.0, mix(inWood(wp, 0.0, sunDir), s / 5.0 * mix(inWood(wp, 0.0, sunDir), 1.0, thrown(wp.xy)), smoothstep(0.0, 0.05, min(e.x, e.y))));
  }
  in vec2 vCorner; in vec3 vNormal; in vec3 vWorld; in vec4 vShade; flat in vec4 vLayers;
  out vec4 outColor;
  const mat2 TURN = mat2(0.421, 0.089, -0.089, 0.421);
  const mat2 SMALLER = mat2(4.1, 2.3, -2.3, 4.1), SMALLEST = mat2(-7.6, 20.7, -20.7, -7.6);
  const float WIDE[4] = float[4](${WIDE.map(v => v.toFixed(1)).join(', ')});
  vec3 n, dPx, dPy, tint, gloss, bent; float far, white, day, calm, more, stone;
  ${BEDS_GLSL}
  vec4 fineOf(int kind, vec2 at, vec2 gx, vec2 gy) {
    if (kind == 0) return textureGrad(fineA, at, gx, gy);
    if (kind == 1) return textureGrad(fineB, at, gx, gy);
    if (kind == 2) return textureGrad(fineC, at, gx, gy);
    return textureGrad(fineD, at, gx, gy);
  }
  // Layer i's picture laid along U and V, for a share w of what is seen.
  void lay(int i, vec3 U, vec3 V, float w) {
    vec2 at = vec2(dot(U, vWorld), dot(V, vWorld)), gx = vec2(dot(U, dPx), dot(V, dPx)), gy = vec2(dot(U, dPy), dot(V, dPy));
    float pic = planeU[i].w, bum = planeV[i].w;
    vec4 t; vec3 b;
    // (relief is flat in the mean this far off: not looked up)
    float relief = 1.0 - smoothstep(2500.0, 4000.0, far);
    bool broken = matDiffuse[i].w > 0.5;
    // (far off, in patches, the picture larger and a little turned: whole hillsides showed it in rows)
    float big = broken && detail > 0.5 ? smoothstep(0.0, 0.14, vShade.z - mix(1.1, 0.42, smoothstep(300.0, 1600.0, far))) : 0.0;
    // (another part of the picture from here on)
    float part = vShade.y, k = broken && detail > 0.5 ? smoothstep(0.42, 0.58, fract(part)) : 0.0;
    vec2 o = broken && detail > 0.5 ? floor(part) * vec2(0.387, 0.619) : vec2(0.0);
    if (big >= 1.0) { t = vec4(0.0); b = vec3(0.0); }
    else if (k < 1.0) {
      t = textureGrad(map, vec3(at + o, pic), gx, gy); b = relief > 0.0 ? textureGrad(bump, vec3(at + o, bum), gx, gy).xyz : vec3(0.5, 0.5, 1.0);
      if (k > 0.0) {
        vec4 q = textureGrad(map, vec3(at + o + vec2(0.387, 0.619), pic), gx, gy);
        // (the lighter of the two first, so stones and tufts stay whole)
        k = clamp((k - 0.5) * 1.6 + 0.5 + dot(q.rgb - t.rgb, vec3(1.2)) * 4.0 * k * (1.0 - k) * more, 0.0, 1.0);
        t = mix(t, q, k); if (relief > 0.0) b = mix(b, textureGrad(bump, vec3(at + o + vec2(0.387, 0.619), bum), gx, gy).xyz, k);
      }
    } else { o += vec2(0.387, 0.619); t = textureGrad(map, vec3(at + o, pic), gx, gy); b = relief > 0.0 ? textureGrad(bump, vec3(at + o, bum), gx, gy).xyz : vec3(0.5, 0.5, 1.0); }
    if (big > 0.0) {
      vec2 l = TURN * at + 0.21, lx = TURN * gx, ly = TURN * gy;
      t = mix(t, textureGrad(map, vec3(l, pic), lx, ly), big); b = mix(b, relief > 0.0 ? mix(vec3(0.5, 0.5, 1.0), textureGrad(bump, vec3(l, bum), lx, ly).xyz, 0.75) : vec3(0.5, 0.5, 1.0), big);
    }
    // (near: how far one dot of the picture is too large on the screen, in steps of 4.7)
    float wide = float(textureSize(map, 0).x), near = -0.23 * log2(max(min(dot(gx, gx), dot(gy, gy)) * wide * wide, 1e-6)) - 0.12;
    // (under a low sun more of what is large in the picture than of its single dark and light dots: the mean of 14 of its dots or more, also close by)
    if (broken && more < 1.0) { float s = max(7.0, 14.0 * exp2((near + 0.12) / 0.46)); t.rgb = mix(t.rgb, textureGrad(map, vec3(at + o, pic), gx * s, gy * s).rgb, 0.6 * (1.0 - more) * (1.0 - big)); }
    b = mix(vec3(0.0, 0.0, 1.0), b * 2.0 - 1.0, relief);
    // (close by, where one dot of the picture is many of the screen, it was a smear: the same picture again, 4.7 times as
    // small and, from closer still, 22 times, for what is finer in it)
    if (broken && detail > 0.5 && near > 0.0) {
      vec3 mean = textureLod(map, vec3(at, pic), 12.0).rgb, h = vec3(0.0); vec2 hb = vec2(0.0); float second = smoothstep(1.0, 2.0, near), first = 1.0 - second;
      if (first > 0.0) { vec2 a = SMALLER * at + 0.37, ax = SMALLER * gx, ay = SMALLER * gy; h += textureGrad(map, vec3(a, pic), ax, ay).rgb * first; hb += (textureGrad(bump, vec3(a, bum), ax, ay).xy * 2.0 - 1.0) * first; }
      if (second > 0.0) { vec2 a = SMALLEST * at + 0.71, ax = SMALLEST * gx, ay = SMALLEST * gy; h += textureGrad(map, vec3(a, pic), ax, ay).rgb * second; hb += (textureGrad(bump, vec3(a, bum), ax, ay).xy * 2.0 - 1.0) * second; }
      float share = smoothstep(0.0, 1.0, near);
      t.rgb = mix(t.rgb, mean, 0.3 * share * more) * mix(vec3(1.0), clamp((h + 0.03) / (mean + 0.03), 0.4, 1.9), share * mix(0.5, 0.62, more));
      b.xy = b.xy * (1.0 - 0.3 * share * more) + hb * 0.7 * share * more;
    }
    // (and a slow change of light and colour over the land)
    if (broken) t.rgb *= 1.0 + vShade.w * vec3(0.15, 0.13, 0.08);
    int kind = int(matSpecular[i].w);
    float r = 1.0 / (length(U) * WIDE[kind]), dots = min(dot(gx, gx), dot(gy, gy)) * r * r * ${(PICTURE.detail ** 2).toFixed(1)};
    if (detail > 0.5 && dots < 32.0) {
      vec4 f = (fineOf(kind, at * r, gx * r, gy * r) * 2.0 - 1.0) * (1.0 - smoothstep(4.0, 32.0, dots));
      // (and finer again for ground right under the craft)
      if (dots < 1.2) f += (fineOf(kind, at.yx * r * 4.3, gx.yx * r * 4.3, gy.yx * r * 4.3).grba * 2.0 - 1.0) * 0.8 * (1.0 - smoothstep(0.1, 1.2, dots));
      f *= fract(matSpecular[i].w) * (0.3 + 0.7 * vShade.z);
      t.rgb *= 1.0 + f.b * mix(0.8, 0.5, more); b.xy += f.rg * 0.6 * more;
    }
    b.xy *= calm * more;
    vec3 T = normalize(U - n * dot(U, n)), B = normalize(V - n * dot(V, n));
    bent += (T * b.x + B * b.y + n * b.z) * w;
    tint += t.rgb * matDiffuse[i].rgb * w; gloss += t.a * matSpecular[i].rgb * w; white += fract(matDiffuse[i].w) * 2.5 * w; if (kind == ${DETAILS.indexOf('rock')} && broken) stone += w;
  }
  void main() {
    n = normalize(vNormal); far = distance(cameraPosition, vWorld); dPx = dFdx(vWorld); dPy = dFdy(vWorld);
    tint = gloss = bent = vec3(0.0); white = stone = 0.0;
    // (under a low sun by day every furrow had a black side and a yellow one, and soil lay in stripes like a zebra's: there the
    // ground is its own picture, with no relief; only close by is anything finer put to it, and that in its colour alone)
    day = smoothstep(0.32, 0.56, dot(fogTint, vec3(0.3, 0.59, 0.11))); calm = mix(1.0, clamp(sunDir.z * 1.5, 0.3, 1.0), day); more = smoothstep(0.78, 0.98, calm);
    vec4 w = vec4((1.0 - vCorner.x) * (1.0 - vCorner.y), vCorner.x * (1.0 - vCorner.y), (1.0 - vCorner.x) * vCorner.y, vCorner.x * vCorner.y);
    if (vLayers.y == vLayers.x) { w.x += w.y; w.y = 0.0; }
    if (vLayers.z == vLayers.x) { w.x += w.z; w.z = 0.0; } else if (vLayers.z == vLayers.y) { w.y += w.z; w.z = 0.0; }
    if (vLayers.w == vLayers.x) { w.x += w.w; w.w = 0.0; } else if (vLayers.w == vLayers.y) { w.y += w.w; w.w = 0.0; } else if (vLayers.w == vLayers.z) { w.z += w.w; w.w = 0.0; }
    w = max(w - 0.08, 0.0); w /= w.x + w.y + w.z + w.w;
    float turned = smoothstep(0.42, 0.58, abs(n.x) / max(abs(n.x) + abs(n.y), 0.0001));
    // (each layer from the way its picture was laid, and on slopes from two sides. One loop for all of it: written out, it
    // took seconds to compile, and the ground was not there when a battle began)
    int last = (w.w > 0.0 ? 12 : w.z > 0.0 ? 9 : w.y > 0.0 ? 6 : 3);
    for (int q = 0; q < last; q++) {
      int c = q / 3, way = q - c * 3; float share = w[c];
      if (share <= 0.0) { q += 2 - way; continue; }
      int i = int(vLayers[c] + 0.5);
      vec3 U = planeU[i].xyz, V = planeV[i].xyz;
      // how near the ground faces the way the picture was laid from: the less, the longer it is drawn out
      float size = length(U), top = smoothstep(0.5, 0.64, abs(dot(n, cross(U, V))) / (size * size));
      if (way == 0) { share *= top; if (top >= 1.0) q += 2; }
      else { share *= (1.0 - top) * (way == 1 ? turned : 1.0 - turned); U = way == 1 ? vec3(0.0, size, 0.0) : vec3(size, 0.0, 0.0); V = vec3(0.0, 0.0, -size);
        // (a picture laid for walls, on level ground: from above, as there is nothing to lay it on from the side, and no light came of that)
        if (abs(n.z) > 0.8) { U = vec3(size, 0.0, 0.0); V = vec3(0.0, -size, 0.0); } }
      if (share > 0.0) lay(i, U, V, share);
    }
    // (its cliffs lie in beds: sfrock.js)
    if (strata.x + strata.w > 0.0 && stone > 0.02 && n.z < 0.93) {
      float steep = stone * (1.0 - smoothstep(0.72, 0.93, n.z)); vec2 aside = vec2(-n.y, n.x) / max(length(n.xy), 0.001);
      vec3 beds = bedsOf(vWorld, aside, max(length(dPx), length(dPy)), strata);
      tint *= mix(1.0, beds.x, steep); bent += (vec3(0.0, 0.0, 1.0) * beds.y + vec3(aside, 0.0) * beds.z) * steep;
    }
    // (some pictures are one loud colour, which filled the screen from this near)
    float loud = max(tint.r, max(tint.g, tint.b)), much = (loud - min(tint.r, min(tint.g, tint.b))) / max(loud, 0.001);
    if (much > 0.4) tint = mix(vec3(dot(tint, vec3(0.3, 0.59, 0.11))), tint, (0.4 + (much - 0.4) * 0.65) / much);
    // (dark and wet along the water, here far up the shore and there hardly: a band of one height was a pool's rim)
    float damp = (1.0 - smoothstep(0.0, 2.0 + 26.0 * vShade.z * vShade.z, vWorld.z - wet)) * (0.25 + 0.75 * vShade.z); tint *= 1.0 - 0.42 * damp; gloss += 0.16 * damp;
    // (under a wood's roof: sflandroof.js)
    // (past the map's own trees nothing low is drawn: from far off that floor is as green and dark as what would grow there)
    if (deep.y > 0.0) tint = mix(tint, vec3(0.085, 0.118, 0.05) * (0.5 + 2.4 * dot(tint, vec3(0.3, 0.59, 0.11))), 0.8 * (1.0 - thrown(vWorld.xy)) * smoothstep(600.0, 1800.0, far));
    vec4 roofed = vec4(1.0, 0.5, 0.5, 0.0); float sky = 1.0, mist = 0.0, soaked = 0.0;
    if (deep.y > 0.0) { roofed = skyAt(vWorld.xy); sky = skyOver(roofed, n, 0.0); mist = mistAt(roofed, 0.0, far); soaked = deep.x * (0.55 + 0.45 * vShade.z); tint = max(mix(vec3(dot(tint, vec3(0.3, 0.59, 0.11))), tint, 1.0 + 0.25 * soaked), 0.0) * (1.0 - 0.4 * soaked); }
    // (light from above and back up from below, as models have it: sflandlight.js. A shadow keeps most of that, and only the sun out. A
    // slope turned from the sun is in shadow whatever the shadow map says of it: that drew round dark patches on them)
    float up = dot(n, fillDir), open = sunlit(vWorld) * 2.0 - 1.0;
    vec3 soft = (ambient + fillColor * max(0.0, 0.25 + 0.5 * up + 0.3125 * (1.5 * up * up - 0.5))) * mix(0.8, 1.0, open * smoothstep(-0.02, 0.22, dot(n, sunDir))) * texture(foot, vWorld.xy * footAt.x + footAt.y).r * sky;
    // (the sky's light shows no small hill or hollow, and where there is hardly a sun, by night, the ground close by was a smear:
    // more of it comes from the sun's side)
    vec3 rise = bent - n; soft *= clamp(1.0 + mix(1.9, 0.3, max(day, smoothstep(0.25, 0.7, dot(sunColor, vec3(0.3, 0.59, 0.11))))) * (dot(rise.xy, sunDir.xy) / max(length(sunDir.xy), 0.2) + 0.4 * rise.z), 0.5, 1.6);
    // (a slope that looks away from the sun has the sunlit ground before it, which throws light back: without it a steep hollow was a black hole in the hill)
    soft += sunColor * (max(sunDir.z, 0.0) * 0.42 * (1.0 - n.z) * (1.0 - smoothstep(-0.05, 0.4, dot(n, sunDir))));
    // (in the shade snow is as blue as the sky, and dark enough beside the lit side to tell a slope by)
    float even = dot(soft, vec3(0.3, 0.59, 0.11)); soft = mix(soft, even * (0.19 + 0.56 * fogTint / max(dot(fogTint, vec3(0.3, 0.59, 0.11)), 0.01)), white);
    float shine = clamp(dot(bent, normalize((cameraPosition - vWorld) / far + sunDir)), 0.0, 1.0); shine *= shine; shine *= shine; shine *= shine; shine *= shine;
    vec3 c = tint * (sunColor * clamp(dot(bent, sunDir), 0.0, 1.0) * open + soft) + gloss * shine * 0.5 * open * sunColor;
    if (soaked > 0.0) c += wetOf(normalize(bent), (vWorld - cameraPosition) / far, (ambient + fillColor) * sky) * soaked * 0.75;
    // (and by night no brighter than the game has it)
    c *= mix(0.87, 1.0, day);
    c *= texture(clouds, (vWorld.xy + cloudAt.xy) / cloudAt.z).rgb;
    float clear = fogRange.y > 0.0 ? clamp((fogRange.y - far) / max(1.0, fogRange.y - fogRange.x), 0.0, 1.0) : 1.0;
    float side = clamp(dot(vWorld.xy - cameraPosition.xy, sunDir.xy) / max(length(vWorld.xy - cameraPosition.xy) * length(sunDir.xy), 0.0001), 0.0, 1.0);
    // (what the sun does not reach has the sky's colour)
    c *= vShade.x * mix(fillColor / max(dot(fillColor, vec3(0.3, 0.59, 0.11)), 0.01), vec3(1.0), 0.35 + 0.65 * vShade.x);
    // (snow in the sun is brighter than a screen can be: it was one white sheet with nothing on it)
    vec3 over = max(c - 0.85, 0.0); c = min(c, 0.85) + 0.15 * over / (over + 0.15);
    // (a grain too fine to see: haze that changes slowly toward the sun showed in steps)
    outColor = vec4(mix(fogTint + hazeSun * side * side * side, c, clear * (1.0 - mist)) + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0, 1.0);
  }`;

// A set of pictures of one size, one over the other, from the workers' blocks; null for one that has none.
function stackOf(made, size, flat, sharp) {
  const levels = Math.log2(size) + 1,
    mips = [];
  for (let k = 0; k < levels; k++) {
    const w = size >> k,
      each = Math.max(1, w >> 2) ** 2 * 16,
      data = new Uint8Array(each * made.length);
    made.forEach((m, i) => {
      if (m) data.set(m.mips[k], i * each);
      else for (let o = i * each; o < (i + 1) * each; o += 16) data.set(flat, o);
    });
    mips.push({ data, width: w, height: w });
  }
  const tex = new THREE.CompressedArrayTexture(mips, size, size, made.length, THREE.RGBA_S3TC_DXT5_Format);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = sharp;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}
// (one block of DXT5 all of one colour)
function blockOf([r, g, b, a]) {
  const c = ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
  return [a, a, 0, 0, 0, 0, 0, 0, c & 255, c >> 8, c & 255, c >> 8, 0, 0, 0, 0];
}

const fine = new Map();
// The detail of one kind, made once.
function fineOf(name) {
  if (!fine.has(name)) fine.set(name, work('detail', { name, n: PICTURE.detail }));
  return fine.get(name);
}

// The size a set of pictures is kept at: as its largest, less by the player's own setting for textures, and none too large
// for so many of them.
export function sizeFor(files, { least, most }) {
  const widest = Math.max(0, ...files.map(f => f?.width || 0)),
    size = 2 ** Math.floor(Math.log2(Math.max(least, Math.min(most, widest || least))));
  return Math.max(256, (files.length > 24 ? Math.min(size, 1024) : size) >> (gfx.texMip | 0));
}

const lumOf = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2],
  ramp = (a, b, v) => {
    const t = clamp((v - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

// Snow in the sun is lighter than a screen can be: all of a ground of that mean colour (0 to 1) is taken down, or its lit
// slopes and its shaded ones were one white. What its colour is to be multiplied by, and how far it is snow, whose shade is
// as blue as the sky (0 to 1).
export function glareOf(mean, name = '') {
  const v = c => c.value.toArray(),
    [S, F, A, Y] = [lighting.sunColor, lighting.fillColor, lighting.ambient, lighting.fogTint].map(v),
    most = Math.max(...mean, 0.01),
    grey = (most - Math.min(...mean)) / most,
    l = lumOf(mean),
    snow = Math.max(ramp(0.7, 0.8, l) * (1 - ramp(0.1, 0.2, grey)), /snow|frost|(^|_)ice/i.test(name) ? 0.8 * ramp(0.5, 0.6, l) * (1 - ramp(0.1, 0.2, grey)) : 0),
    soft = A.map((a, c) => a + 0.9 * F[c]),
    sky = lumOf(soft) / Math.max(0.01, lumOf(Y)),
    // (right in the sun)
    lit = mean.map((m, c) => m * (S[c] + soft[c] + (0.56 * Y[c] * sky + 0.19 * lumOf(soft) - soft[c]) * snow)),
    // (pale rock has far lighter dots than snow, which burnt out: it is taken down more. Sand and grass have colour to show)
    peak = 0.9 + 0.08 * snow + 0.42 * ramp(0.15, 0.4, grey) * (1 - snow),
    down = Math.min(1, peak / Math.max(...lit, 0.01)),
    // (white there, whatever colour the sun has)
    warm = lit[0] > lit[2] ? snow * 0.8 : 0;
  return { by: lit.map(v => down * (1 + (lumOf(lit) / Math.max(0.01, v) - 1) * warm)), snow };
}

// `look`: the land's row of sfgroundlooks.js.
export function landGround(t, look = {}) {
  const used = [...new Set(t.layerIndex)].filter(i => t.layers[i]?.texture).sort((a, b) => a - b).slice(0, SLOTS),
    slot = new Map(used.map((i, k) => [i, k])),
    // (many layers have the same picture, only turned or larger)
    names = [[], []],
    placeOf = (list, name) => {
      const key = name.toUpperCase();
      let i = list.findIndex(n => n.toUpperCase() === key);
      if (i < 0) i = list.push(name) - 1;
      return i;
    };
  const V = (...v) => new THREE.Vector4(...v),
    planeU = [],
    planeV = [],
    matDiffuse = [],
    matSpecular = [];
  for (let k = 0; k < SLOTS; k++) {
    const L = t.layers[used[k]] || {},
      [a, b] = planesOf(L);
    planeU.push(V(...a, L.texture ? placeOf(names[0], L.texture) : 0));
    planeV.push(V(...b, L.texture ? placeOf(names[1], L.bump || '') : 0));
    matDiffuse.push(V(...(L.diffuse || [1, 1, 1]), 0));
    matSpecular.push(V(...(L.specular || [1, 1, 1]), 0));
  }
  const C = t.clouds || {},
    cloudAt = new THREE.Vector3(0, 0, C.tile > 0 ? C.tile : 500),
    tile = cloudAt.z,
    clouds = loadTexture(C.texture || ''),
    { sunDir, sunColor, fillDir, fillColor, fillDir2, fillColor2, ambient, fogTint, fogRange, shadowMap, shadowMatrix, shadowOn, shadowTexel } = lighting;
  const material = new THREE.ShaderMaterial({
    name: 'sfGround',
    glslVersion: THREE.GLSL3,
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      map: { value: null },
      bump: { value: null },
      fineA: { value: null },
      fineB: { value: null },
      fineC: { value: null },
      fineD: { value: null },
      clouds: { value: clouds },
      planeU: { value: planeU },
      planeV: { value: planeV },
      matDiffuse: { value: matDiffuse },
      matSpecular: { value: matSpecular },
      cloudAt: { value: cloudAt },
      detail: { value: 1 },
      foot: { value: loadTexture('') },
      footAt: { value: V(0, 0.5, 0, 0) },
      wet: { value: -1e6 },
      strata: { value: V(...strataOf(look)) },
      hazeSun,
      ...ROOF,
      ...{ sunDir, sunColor, fillDir, fillColor, fillDir2, fillColor2, ambient, fogTint, fogRange, shadowMap, shadowMatrix, shadowOn, shadowTexel }
    }
  });
  // (as the water mirrors it: without the fine detail, which costs as much there and is not seen in ripples)
  const plain = material.clone();
  plain.uniforms = { ...material.uniforms, detail: { value: 0 } };
  lighting.cloudMap.value = clouds;
  lighting.cloudAt.value.copy(cloudAt);
  const mine = [],
    U = material.uniforms,
    // (where the shader has `more` at nothing: under a low sun by day)
    fog = lighting.fogTint.value,
    soft = lighting.sunDir.value.z < 0.55 && 0.3 * fog.r + 0.59 * fog.g + 0.11 * fog.b > 0.5;
  const pictures = async (list, range, flat, field, sharp) => {
    const files = await Promise.all(list.map(n => (n ? loadDDS(n, true) : null))),
      size = sizeFor(files, range),
      made = await Promise.all(
        files.map((f, i) => {
          const job = forWork(f);
          return job?.mips.length ? work('picture', { ...job, size, soft, even: !MADE.test(list[i]) && field === 'map', made: MADE.test(list[i]) && field === 'map' }) : null;
        })
      );
    mine.push((U[field].value = stackOf(made, size, blockOf(flat), sharp)));
    return { files, made };
  };
  const ready = Promise.all([
    pictures(names[0], PICTURE, [128, 128, 128, 0], 'map', 8).then(({ files, made }) => {
      used.forEach((i, k) => {
        const p = planeU[k].w,
          kind = lookOf(t.layers[i], made[p]?.mean);
        matDiffuse[k].w = kind.broken ? 1 : 0;
        // (a picture that is fine enough itself needs less put to it)
        matSpecular[k].w = kind.detail + Math.min(0.99, kind.much * (512 / clamp(files[p]?.width || 0, 512, 2048)) ** 0.5);
        const mips = files[p]?.mipmaps;
        if (made[p] && files[p].compressed && mips[mips.length - 1].width > 512) {
          const s = Math.min(1, BRIGHT / Math.max(...made[p].mean, 1));
          matDiffuse[k].set(matDiffuse[k].x * s, matDiffuse[k].y * s, matDiffuse[k].z * s, matDiffuse[k].w);
        }
        if (made[p]) {
          const D = matDiffuse[k],
            shift = shiftOf(made[p].mean.map((v, c) => (v * D.getComponent(c)) / 255), DETAILS[kind.detail], look);
          D.set(D.x * shift[0], D.y * shift[1], D.z * shift[2], D.w);
          const { by, snow } = glareOf([D.x, D.y, D.z].map((v, c) => (v * made[p].mean[c]) / 255), names[0][p]);
          // (how far it is snow is what `w` has past the point)
          D.set(D.x * by[0], D.y * by[1], D.z * by[2], D.w + 0.4 * snow);
        }
      });
    }),
    pictures(names[1], { least: 512, most: PICTURE.bump }, [128, 128, 255, 255], 'bump', 2),
    ...DETAILS.map(async (name, k) => {
      const made = await fineOf(name);
      if (!made) return;
      const tex = new THREE.DataTexture(made.data, PICTURE.detail, PICTURE.detail, THREE.RGBAFormat);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = true;
      tex.anisotropy = 2;
      tex.needsUpdate = true;
      mine.push((U['fine' + 'ABCD'[k]].value = tex));
    })
  ]);
  const drift = C.drift || [0, 0, 0];
  return {
    material,
    plain,
    slot,
    // (there is water at this height, and the ground along it is wet)
    soak(level) {
      material.uniforms.wet.value = level;
    },
    // (what stands on it: sflandlight.js footShade)
    stand({ map, at }) {
      mine.push((U.foot.value = map));
      U.footAt.value.copy(at);
    },
    ready,
    // (the shadow of the clouds that stand over it, in place of the map's own picture of one: sfclouds.js)
    shaded(by) {
      const map = by?.map || clouds;
      if (U.clouds.value !== map) lighting.cloudMap.value = U.clouds.value = map;
      if (by) lighting.cloudAt.value.copy(cloudAt.copy(by.at));
      else cloudAt.z = tile;
    },
    tick(dt) {
      cloudAt.x += drift[0] * dt;
      cloudAt.y += drift[1] * dt;
      lighting.cloudAt.value.copy(cloudAt);
      // (the plainest ground for the lowest shader setting: neither detail nor broken up)
      U.detail.value = (gfx.shader | 0) > 0 ? 1 : 0;
    },
    free() {
      for (const x of mine) x.dispose();
      material.dispose();
      plain.dispose();
    }
  };
}
