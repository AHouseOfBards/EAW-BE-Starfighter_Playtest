// The short grass of a land map right about the eye: thousands of single blades on all ground that is grass, in that
// ground's own colour, so a meadow flown over low has height and moves in the wind. It goes over into the picture of the ground
// some way off with no edge. Laid in squares as the eye comes to them, by the place alone: the same whenever one comes back.
// How thick and tall it is: sfgroundlooks.js. Only to be seen.
import * as THREE from 'three';
import { gfx } from '../gfx.js';
import { lighting } from '../model.js';
import { GUST_GLSL, LAND_WIND } from './sflandstate.js';
import { lieOf, lookOf } from './sflandtex.js';
import { DETAILS } from './sflandtexwork.js';

export const REACH = 430; // how far off the last blades stand
const SQUARE = 96, // how wide a square is
  APART = 4.3, // how far apart two tufts are at the thickest
  BLADES = 9, // in a tuft
  STEEP = 0.8, // no grass where the ground faces up less than this
  ROOM = Math.ceil((Math.PI * (REACH + SQUARE) ** 2) / SQUARE ** 2);

// 0 to 1 from two whole numbers and which one it is.
const dice = (a, b, k) => {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(k + 5, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

// One tuft: `blade` is where a blade's foot is in it, how far to the side a corner is and how high (0 at the foot, 1 at the
// tip); `bow` which way the blade leans.
export function tuftShape() {
  const blade = [],
    bow = [];
  for (let k = 0; k < BLADES; k++) {
    const a = k * 2.399963,
      r = 2.7 * Math.sqrt((k + 0.4) / BLADES),
      long = 0.62 + 0.38 * dice(k, 3, 1),
      lean = 0.2 + 0.5 * dice(k, 7, 2),
      way = a + dice(k, 5, 3) * 1.5;
    for (const [side, up] of [[-1, 0], [1, 0], [0, long]]) {
      blade.push(r * Math.cos(a), r * Math.sin(a), side, up);
      bow.push(Math.cos(way) * lean, Math.sin(way) * lean);
    }
  }
  return { blade: new Float32Array(blade), bow: new Float32Array(bow) };
}

// Fills square (i, j) from number `from` on: `at` (place, and size with its rank as whole part), `color` (and how light it
// lies there), `up` (which way the ground faces). Gives how many tufts it has; the rest of its room is left empty.
export function sowSquare({ at, color, up }, from, many, i, j, { isGrass, heightAt, normalAt, colorAt, thick, tint }) {
  const n = { x: 0, y: 0, z: 1 },
    side = Math.round(Math.sqrt(many)),
    step = SQUARE / side;
  let k = from;
  for (let b = 0; b < side; b++)
    for (let a = 0; a < side; a++) {
      const p = i * 4096 + a,
        q = j * 4096 + b,
        x = i * SQUARE + (a + dice(p, q, 1)) * step,
        y = j * SQUARE + (b + dice(p, q, 2)) * step;
      // (asked a little beside it: one kind of ground thins out into the next)
      if (dice(p, q, 3) > thick || !isGrass(x + (dice(p, q, 4) - 0.5) * 70, y + (dice(p, q, 5) - 0.5) * 70, x, y)) continue;
      normalAt(x, y, n);
      if (n.z < STEEP) continue;
      const c = colorAt(x, y),
        slow = lieOf(x, y)[2],
        own = 0.88 + 0.24 * dice(p, q, 6),
        // (higher in patches)
        size = (0.6 + 0.4 * dice(p, q, 7)) * (0.82 + 0.3 * slow);
      at.set([x, y, heightAt(x, y), Math.floor(dice(p, q, 8) * 1000) + Math.min(0.99, Math.max(0.05, size * 0.7))], k * 4);
      color.set([c[0] * tint[0] * own * (1 + 0.15 * slow), c[1] * tint[1] * own * (1 + 0.13 * slow), c[2] * tint[2] * own * (1 + 0.08 * slow), c[3]], k * 4);
      up.set([n.x, n.y], k * 2);
      k++;
    }
  for (let e = k; e < from + many; e++) at.fill(0, e * 4, e * 4 + 4);
  return k - from;
}

// (gpu/programs-carpet.js has its twin for WebGPU: change both together)
const VERT = `
  attribute vec4 blade; attribute vec2 bow; attribute vec4 at; attribute vec4 color; attribute vec2 up;
  uniform vec4 wind; uniform float high;
  varying vec3 vWorld; varying vec3 vColor; varying vec3 vNormal; varying float vUp;
  ${GUST_GLSL}
  void main() {
    float size = fract(at.w) / 0.7, rank = floor(at.w) / 1000.0, far = distance(cameraPosition, at.xyz);
    float keep = 1.0 - smoothstep(${(REACH * 0.3).toFixed(1)}, ${REACH.toFixed(1)}, far), here = size > 0.0 ? smoothstep(0.0, 0.12, keep - rank) : 0.0;
    vec3 foot = at.xyz + vec3(blade.xy, -dot(blade.xy, up) / sqrt(1.0 - dot(up, up)));
    vec3 to = cameraPosition - foot; vec2 side = vec2(-to.y, to.x) / max(length(to.xy), 0.01);
    float h = blade.w * high * size * here * (0.55 + 0.45 * keep), gust = gustAt(foot.xy, wind);
    // (what is thinner than a dot of the screen flickers: the few that are left far off are wider)
    float wide = (0.24 + 0.0011 * far) * size * here;
    vec2 lean = bow * h + wind.xy * h * wind.w * (0.25 + 0.9 * gust) + side * h * 0.12 * wind.w * sin(wind.z * 0.09 + at.x + at.y * 1.7);
    float bent = min(length(lean) / max(h, 0.001), 0.9);
    // (right before the eye it is pressed down, or its tips fill a cockpit's view)
    float tall = h * sqrt(1.0 - bent * bent * 0.8); tall = mix(min(tall, max(0.5 * to.z, 0.0)), tall, smoothstep(20.0, 80.0, far));
    vWorld = foot + vec3(side * blade.z * wide + lean, tall);
    vUp = blade.w; vNormal = vec3(up, sqrt(1.0 - dot(up, up)));
    vColor = color.rgb * color.a * (1.0 + 0.35 * gust * min(wind.w, 1.0) * blade.w);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }`;
const FRAG = `
  uniform vec3 sunDir, sunColor, fillDir, fillColor, ambient, fogTint; uniform vec2 fogRange;
  uniform highp sampler2DShadow shadowMap; uniform mat4 shadowMatrix; uniform float shadowOn;
  varying vec3 vWorld; varying vec3 vColor; varying vec3 vNormal; varying float vUp;
  float sunlit(vec3 wp) {
    if (shadowOn < 0.5) return 1.0;
    vec3 p = (shadowMatrix * vec4(wp + vec3(0.0, 0.0, 2.0), 1.0)).xyz;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
    vec2 e = min(p.xy, 1.0 - p.xy);
    return mix(1.0, mix(max(shadowOn - 1.0, 0.0), 1.0, texture(shadowMap, vec3(p.xy, p.z - 0.0015))), smoothstep(0.0, 0.05, min(e.x, e.y)));
  }
  void main() {
    vec3 n = normalize(vNormal), v = vWorld - cameraPosition; float far = length(v), up = dot(n, fillDir), open = sunlit(vWorld);
    vec3 soft = (ambient + fillColor * max(0.0, 0.25 + 0.5 * up + 0.3125 * (1.5 * up * up - 0.5))) * mix(0.62, 1.12, vUp);
    // (its tips let the sun through)
    float through = pow(max(dot(v / far, sunDir), 0.0), 3.0) * 0.5 * vUp;
    vec3 c = vColor * mix(vec3(0.66, 0.7, 0.62), vec3(1.2, 1.18, 1.04), vUp) * (soft + sunColor * open * (max(dot(n, sunDir), 0.0) + through));
    float clear = fogRange.y > 0.0 ? clamp((fogRange.y - far) / max(1.0, fogRange.y - fogRange.x), 0.0, 1.0) : 1.0;
    gl_FragColor = vec4(mix(fogTint, c, clear), 1.0);
  }`;

export function carpetLook(high) {
  const { sunDir, sunColor, fillDir, fillColor, ambient, fogTint, fogRange, shadowMap, shadowMatrix, shadowOn } = lighting;
  return new THREE.ShaderMaterial({
    name: 'sfCarpet',
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: { wind: LAND_WIND, high: { value: high }, sunDir, sunColor, fillDir, fillColor, ambient, fogTint, fogRange, shadowMap, shadowMatrix, shadowOn },
    side: THREE.DoubleSide
  });
}

// The carpet of a land, or null where it has none. `look`: its row of sfgroundlooks.js; `under`: sflandtufts.js groundUnder.
export function landCarpet(land, look, under) {
  if (!(look.Grass > 0) || land.city || land.opts.bare) return null;
  const t = land.source.terrain,
    grass = DETAILS.indexOf('grass'),
    kinds = t.layers.map((L, i) => !!L?.texture && lookOf(L, under.colors[i].map(v => v * 255)).detail === grass);
  if (!t.layerIndex.some(i => kinds[i])) return null;
  const water = land.water ?? -Infinity,
    many = Math.round(SQUARE / APART / (gfx.shader ? 1 : 1.5)) ** 2,
    size = ROOM * many,
    data = { at: new Float32Array(size * 4), color: new Float32Array(size * 4), up: new Float32Array(size * 2) },
    how = {
      thick: look.Grass,
      tint: look.Grass_Color || [1, 1, 1],
      heightAt: land.heightAt,
      normalAt: land.normalAt,
      colorAt: under,
      isGrass: (x, y, ownX, ownY) => kinds[t.layerIndex[land.grid.cellAt(x, y)]] && !land.deckAt(ownX, ownY) && land.heightAt(ownX, ownY) > water + 1.5
    },
    { blade, bow } = tuftShape(),
    geo = new THREE.InstancedBufferGeometry(),
    parts = Object.entries({ at: 4, color: 4, up: 2 }).map(([name, n]) => {
      const a = new THREE.InstancedBufferAttribute(data[name], n);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    });
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(blade.length / 4 * 3), 3));
  geo.setAttribute('blade', new THREE.BufferAttribute(blade, 4));
  geo.setAttribute('bow', new THREE.BufferAttribute(bow, 2));
  geo.instanceCount = size;
  const mesh = new THREE.Mesh(geo, carpetLook(look.Grass_High || 5));
  mesh.frustumCulled = false;
  const squares = new Map(), // what is laid: its key, and the number of its room
    free = Array.from({ length: ROOM }, (_, k) => k);
  let first = true;
  const near = (i, j, eye) => Math.hypot((i + 0.5) * SQUARE - eye.x, (j + 0.5) * SQUARE - eye.y);
  // One square a frame, the nearest there is to lay: more are hardly ever needed, however fast one flies.
  mesh.userData.frame = eye => {
    mesh.visible = eye.z - land.heightAt(eye.x, eye.y) < REACH;
    if (!mesh.visible) return;
    const reach = REACH + SQUARE * 0.4,
      wanted = [];
    for (const [key, [k, i, j]] of squares)
      if (near(i, j, eye) > REACH + SQUARE) {
        squares.delete(key);
        free.push(k);
      }
    for (let i = Math.floor((eye.x - reach) / SQUARE); i <= (eye.x + reach) / SQUARE; i++)
      for (let j = Math.floor((eye.y - reach) / SQUARE); j <= (eye.y + reach) / SQUARE; j++) {
        const d = near(i, j, eye);
        if (d < reach && !squares.has(i + '|' + j)) wanted.push([d, i, j]);
      }
    if (!wanted.length) return;
    wanted.sort((a, b) => a[0] - b[0]);
    // (all of it at first, or after a jump)
    const all = first || wanted.length > ROOM / 3;
    first = false;
    for (const a of parts) a.clearUpdateRanges();
    for (const [, i, j] of all ? wanted : wanted.slice(0, 1)) {
      const k = free.pop();
      if (k === undefined) break;
      sowSquare(data, k * many, many, i, j, how);
      squares.set(i + '|' + j, [k, i, j]);
      if (!all) for (const a of parts) a.addUpdateRange(k * many * a.itemSize, many * a.itemSize);
    }
    for (const a of parts) a.needsUpdate = true;
  };
  return mesh;
}
