// Trees and bushes with crowns made anew (plantcrown.js, plantsprig.js): what is drawn of one, and how. A model's trunk stays
// its own (sflandplant.js draws it); its cards of leaves are put away. From further off fewer sprigs are drawn, each larger.
import * as THREE from 'three';
import { loadDDS } from '../dds.js';
import { lighting } from '../model.js';
import { crownsOf } from './plantcrown.js';
import { noise } from './sfland.js';
import { COMES, FADES, SWAPS, SWAY, SWAY_GLSL, TUFTS, piecesOf } from './sflandplant.js';
import { forWork, hazeSun, work } from './sflandtex.js';

const CUT = 0.4;
// From how far off its sprigs begin to be fewer (units).
export const WHOLE = 480;
// How much of a crown is drawn `far` off (0 to 1), and how much of it throws its shadow.
export const keepAt = far => Math.max(0.1, Math.min(1, (WHOLE / Math.max(far, 1)) ** 0.9));
const SHADE = { share: 0.6, size: 0.66 };

const TREE = /maple|_dec_|canopy|broadleaf|(^|_)oak|elm|birch|beech/i,
  NOT = /pine|(^|_)fir|palm|bamboo|dead|stump|snag|mushroom|fung/i;
// The kind of crown (plantcrown.js CROWN) of the model `name`, or null for one that keeps its own.
export const crownKind = name => (!NOT.test(name) && TREE.test(name) ? 'tree' : null);

// What is drawn of a plant whose parts are `meshes`: like sflandplant.js plantOf, its wood first and then its leaves
// (`crown`: how many sprigs), and `shade`, the shape that throws its shadow. Null where no crown can be made of it.
export async function crownPlant(meshes, kind, seed = 1) {
  const parts = await piecesOf(meshes, true),
    points = parts.flatMap(p => p.points),
    wood = [];
  for (const p of parts)
    for (const l of p.lots)
      if (!l.leaf)
        for (let i = 0; i < l.lot.length; i += 3)
          for (const [a, b] of [
            [0, 1],
            [1, 2],
            [2, 0]
          ])
            wood.push(...[l.lot[i + a], l.lot[i + b]].flatMap(c => [p.P[c * 3], p.P[c * 3 + 1], p.P[c * 3 + 2]]));
  const c = points.length ? crownsOf(points, wood, kind, { seed }) : null;
  if (!c) return null;
  const out = [],
    from = parts.find(p => p.lots.some(l => l.leaf));
  parts.forEach(p => {
    const trunk = woodOf(p, p === (parts.find(q => q.lots.some(l => !l.leaf)) || null) ? c.limbs : []);
    if (trunk) out.push({ geo: trunk, material: p.material, cut: p.cut, gain: 1, light: 0, own: trunk.index.count });
  });
  const geo = new THREE.BufferGeometry(),
    n = c.count,
    middle = new Float32Array(n * 16);
  for (let i = 0; i < n * 4; i++) middle.set([c.middle[i * 3], c.middle[i * 3 + 1], c.middle[i * 3 + 2], Math.floor(c.more[i * 2 + 1] * 1023) + 0.998 * c.more[i * 2]], i * 4);
  for (const [name, a, size] of [
    ['position', c.position, 3],
    ['normal', c.normal, 3],
    ['uv', c.uv, 2],
    ['middle', middle, 4],
    ['light', c.light, 4]
  ])
    geo.setAttribute(name, new THREE.BufferAttribute(a, size));
  geo.setIndex(new THREE.BufferAttribute(n * 4 > 65535 ? c.index : new Uint16Array(c.index), 1));
  geo.computeBoundingBox();
  out.push({ geo, material: from.material, cut: CUT, gain: 1, light: 0, own: geo.index.count, crown: n, half: c.half, kind });
  out.shade = shadeShape(c, out.filter(p => !p.crown));
  return out;
}

// The trunk of part `p` as sflandplant.js draws one, with `limbs` to its masses of leaves.
function woodOf(p, limbs) {
  const lots = p.lots.filter(l => !l.leaf).map(l => l.lot);
  if (!lots.length) return null;
  const pos = [],
    nrm = [],
    uv = [],
    idx = [],
    now = new Map(),
    box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const i of lots.flat()) {
    if (!now.has(i)) {
      now.set(i, pos.length / 3);
      pos.push(p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]);
      nrm.push(p.N[i * 3], p.N[i * 3 + 1], p.N[i * 3 + 2]);
      uv.push(p.U[i * 2], p.U[i * 2 + 1]);
      for (const a of [0, 1]) {
        box[a] = Math.min(box[a], p.U[i * 2 + a]);
        box[a + 2] = Math.max(box[a + 2], p.U[i * 2 + a]);
      }
    }
    idx.push(now.get(i));
  }
  const d = new THREE.Vector3(),
    a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    // (well inside the bark of its picture)
    u0 = box[0] + (box[2] - box[0]) * 0.1,
    v0 = box[1] + (box[3] - box[1]) * 0.1,
    du = (box[2] - box[0]) * 0.8,
    dv = (box[3] - box[1]) * 0.8;
  for (const l of limbs) {
    d.set(l.to[0] - l.from[0], l.to[1] - l.from[1], l.to[2] - l.from[2]).normalize();
    a.set(0.3, 0.2, 1).cross(d).normalize();
    b.crossVectors(d, a);
    const o = pos.length / 3;
    for (const [at, wide, t] of [
      [l.from, l.wide, 0],
      [l.to, l.wide * 0.3, 1]
    ])
      for (let k = 0; k < 4; k++) {
        const e = [0, 1, 2].map(q => a.getComponent(q) * Math.cos(k * 2.0944) + b.getComponent(q) * Math.sin(k * 2.0944));
        pos.push(...at.map((v, q) => v + e[q] * wide));
        nrm.push(...e);
        uv.push(u0 + (du * k) / 3, v0 + dv * t);
      }
    for (let k = 0; k < 3; k++) idx.push(o + k, o + k + 1, o + k + 5, o + k, o + k + 5, o + k + 4);
  }
  const g = new THREE.BufferGeometry(),
    n = pos.length / 3,
    leaf = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) leaf[i * 4 + 1] = 1;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nrm), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('leaf', new THREE.BufferAttribute(leaf, 4));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
  g.computeBoundingBox();
  return g;
}

// What throws its shadow: its wood, and a part of its sprigs as small solid squares, about as much of them as is leaf. No
// picture is read for it, which is most of what a shadow map costs with leaves.
function shadeShape(c, wood) {
  const many = Math.ceil(c.count * SHADE.share),
    pos = [],
    idx = [];
  for (const { geo } of wood) {
    const o = pos.length / 3;
    for (const v of geo.attributes.position.array) pos.push(v);
    for (const i of geo.index.array) idx.push(o + i);
  }
  for (let i = 0; i < many; i++) {
    const o = pos.length / 3;
    for (let k = i * 4; k < i * 4 + 4; k++) for (let a = 0; a < 3; a++) pos.push(c.middle[k * 3 + a] + (c.position[k * 3 + a] - c.middle[k * 3 + a]) * SHADE.size);
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(new THREE.BufferAttribute(pos.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

// How large the tree at (x, y) is beside the size its map gives it: [wide, high]. A row of one kind was a row of the same ball.
export function crownSize(x, y) {
  const one = noise(x * 0.173 + 5, y * 0.173),
    other = noise(y * 0.211 + 17, x * 0.211),
    size = 1 + 0.34 * Math.max(-0.8, Math.min(1, one * 1.5));
  return [size * (1 - 0.12 * other), size * (1 + 0.2 * other)];
}

// What sets the tree at (x, y, z) apart from others: [0 to 1, its color as a share of its picture's]. Broad patches of the land
// are lighter or deeper, warmer or cooler, as they are drier or wetter; one tree is only a little unlike the next.
export function crownTint(x, y, z, tint = [1, 1, 1]) {
  const one = 0.5 + 0.5 * noise(x * 0.31, y * 0.31),
    broad = noise(x / 900 + 4, y / 900) + 0.5 * noise(x / 310, y / 310 + 8),
    warm = Math.max(-1, Math.min(1, broad + z / 900)),
    by = 0.94 + 0.12 * (0.5 + 0.5 * noise(y * 0.27 + 9, x * 0.27));
  return [one, tint[0] * by * (1 + 0.16 * warm), tint[1] * by * (1 + 0.05 * warm), tint[2] * by * (1 - 0.1 * warm)];
}

// The picture of the leaves of a crown in the colors of the picture `map` its model has, as a material's uniform; `made` gets
// what is to be freed; `to`: plantsprig.js nearer.
export async function sprigPicture(map, u, made, sharp = 1024, to = null) {
  await map.userData?.ready;
  const job = map.name && !map.userData?.missing ? forWork(await loadDDS(map.name, true)) : null,
    got = await work('sprigs', { mips: job?.mips.slice(0, 1), kind: job?.kind, n: sharp, cut: CUT, to });
  if (!got) return;
  const tex = new THREE.CompressedTexture(got.mips, sharp, sharp, THREE.RGBA_S3TC_DXT5_Format);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 2;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  made.push(tex);
  u.value = tex;
}

// (gpu/programs-crown.js is its twin for WebGPU: change both together)
const VERT = `
  attribute vec4 middle; attribute vec4 light; attribute vec4 own; attribute float seen;
  uniform vec4 look; uniform vec3 sunDir;
  varying vec2 vUv; varying vec3 vNormal; varying vec3 vWorld; varying vec3 vOwn; varying vec4 vLit;
  ${SWAY_GLSL}
  // (no two trees of a kind are alike: its masses lie elsewhere in each, by up to a quarter of its width, and some are not there)
  vec4 unlike(vec3 p, float one, float half_) {
    vec3 q = p / half_ * 2.6 + one * vec3(41.0, 67.0, 53.0), s = sin(q.yzx + 0.7 * sin(q.zxy * 1.3));
    return vec4(s * vec3(0.24, 0.24, 0.16) * half_, smoothstep(-0.82, -0.62, sin(q.x * 1.1 + 1.7) * sin(q.y * 1.2) + 0.5 * sin(q.z * 1.4 + 0.6)));
  }
  void main() {
    vec3 foot = instanceMatrix[3].xyz; float size = length(instanceMatrix[0].xyz);
    // (one that a picture takes the place of goes tuft by tuft: sffarwoods.js. Else it sinks)
    float ends = step(${SWAPS}.0, seen), until = seen - 4.0 * ends * ${SWAPS}.0, gone = until > 0.0 ? smoothstep(${FADES} * until, until, distance(cameraPosition, foot.xyz)) : 0.0;
    float k = ends > 0.5 ? step(gone, 0.999) : 1.0 - gone;
    // (fewer sprigs from further off, and each larger, so it hides as much; one that goes shrinks away)
    float keep = clamp(pow(look.y / max(distance(cameraPosition, foot), 1.0), 0.9), 0.1, 1.0), rank = floor(middle.w) / 1024.0, phase = fract(middle.w);
    float wide = min(2.4, inversesqrt(keep)) * (1.0 - smoothstep(0.8 * keep, keep, rank * 0.999));
    vec4 other = unlike(middle.xyz, own.x, look.w);
    vec3 at = mix(foot, (instanceMatrix * vec4(middle.xyz + other.xyz + (position - middle.xyz) * wide * other.w, 1.0)).xyz, k);
    float h = max(0.0, at.z - foot.z), out_ = min(1.0, length(middle.xy) / look.w);
    at += swayed(mix(foot.xy, at.xy, look.z), h, own.x, 1.0, look.z * (0.2 + 0.8 * out_));
    at.z += out_ * (0.25 + 0.75 * wind.z) * min(size, 2.0) * 0.5 * sin(wind.w * (2.3 + phase) + (phase + own.x) * 6.283);
    // how much of the sun and of the sky the rest of its crown lets through to here
    vec3 sun = vec3(dot(instanceMatrix[0].xyz, sunDir), dot(instanceMatrix[1].xyz, sunDir), dot(instanceMatrix[2].xyz, sunDir)) / size;
    vLit = vec4(clamp(1.3 * (light.w + dot(light.xyz, sun)), 0.0, 1.0), clamp(light.w + 0.5 * light.z, 0.0, 1.0), size * look.w, ends * smoothstep(${COMES} * until, until, distance(cameraPosition, foot.xyz)));
    vUv = uv; vWorld = at; vOwn = own.yzw * (0.8 + 0.4 * phase); vNormal = mat3(instanceMatrix) * normal / size;
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`;
const FRAG = `
  uniform sampler2D map; uniform vec4 look, watch; uniform vec3 hazeSun;
  uniform vec3 sunDir, sunColor, fillColor, ambient, fogTint; uniform vec2 fogRange;
  uniform highp sampler2DShadow shadowMap; uniform mat4 shadowMatrix; uniform float shadowOn;
  varying vec2 vUv; varying vec3 vNormal; varying vec3 vWorld; varying vec3 vOwn; varying vec4 vLit;
  float sunlit(vec3 wp) {
    if (shadowOn < 0.5) return 1.0;
    vec3 p = (shadowMatrix * vec4(wp, 1.0)).xyz;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
    vec2 e = min(p.xy, 1.0 - p.xy);
    return mix(1.0, mix(max(shadowOn - 1.0, 0.0), 1.0, texture(shadowMap, vec3(p.xy, p.z - 0.0022))), smoothstep(0.0, 0.05, min(e.x, e.y)));
  }
  ${TUFTS}
  void main() {
    if (vLit.w > 0.0 && tufts(vWorld) < vLit.w) discard;
    vec4 t = texture2D(map, vUv);
    vec3 to = vWorld - cameraPosition; float far = length(to); vec3 v = to / far;
    // (one seen from its edge goes leaf by leaf: it was a plank)
    float turned = abs(dot(normalize(cross(dFdx(vWorld), dFdy(vWorld))), v)), off = smoothstep(350.0, 900.0, far);
    float board = 1.0 - smoothstep(mix(0.1, 0.02, off), mix(0.2, 0.06, off), turned);
    // (none hangs between the eye and the craft it follows)
    vec3 to0 = watch.xyz - cameraPosition; float along = clamp(dot(to, to0) / max(dot(to0, to0), 1.0), 0.0, 1.0), wide = mix(16.0, watch.w, along);
    float hides = watch.w > 0.0 ? 1.0 - smoothstep(0.7 * wide, 1.3 * wide, distance(vWorld, cameraPosition + to0 * along)) : 0.0;
    if (t.a <= mix(look.x * (1.0 - 0.3 * off), 1.01, max(hides, board))) discard;
    vec3 n = normalize(vNormal); float s = dot(n, sunDir), up = n.z;
    // (the shadow of all else, asked for past its own crown, which knows its own shade far finer)
    float lit = vLit.x * sunlit(vWorld + n * 2.0 + sunDir * vLit.z);
    vec3 soft = (ambient + fillColor * max(0.0, 0.25 + 0.5 * up + 0.3125 * (1.5 * up * up - 0.5))) * (0.22 + 1.05 * vLit.y);
    float through = pow(max(dot(v, sunDir), 0.0), 4.0) * 0.8;
    vec3 c = t.rgb * vOwn * (soft + sunColor * lit * (max(0.0, (s + 0.25) / 1.25) + through * vec3(1.0, 1.1, 0.5)));
    float clear = fogRange.y > 0.0 ? clamp((fogRange.y - far) / max(1.0, fogRange.y - fogRange.x), 0.0, 1.0) : 1.0;
    float side = clamp(dot(to.xy, sunDir.xy) / max(length(to.xy) * length(sunDir.xy), 0.0001), 0.0, 1.0);
    gl_FragColor = vec4(mix(fogTint + hazeSun * side * side * side, c, clear), 1.0);
  }`;

// What the leaves of a crown `half` wide to each side are drawn with; `picture`: the uniform that has their picture.
export function crownLook(picture, half) {
  const { sunDir, sunColor, fillColor, ambient, fogTint, fogRange, shadowMap, shadowMatrix, shadowOn } = lighting;
  return new THREE.ShaderMaterial({
    name: 'sfCrown',
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      map: picture,
      // (the alpha it is cut out at, how far off all of it is drawn, how much it gives way to a push, how wide it is)
      look: { value: new THREE.Vector4(CUT, WHOLE, 0.4, half) },
      hazeSun,
      ...SWAY,
      ...{ sunDir, sunColor, fillColor, ambient, fogTint, fogRange, shadowMap, shadowMatrix, shadowOn }
    }
  });
}
