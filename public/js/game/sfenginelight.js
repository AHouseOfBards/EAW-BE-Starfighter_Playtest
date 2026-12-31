// The light of every craft's and ship's engines in the Starfighter modes, drawn one way for the base game and all mods. Each
// nozzle (sfengines.js, sfnozzles.js) has three parts, all of its own size and shape: a disc in its mouth, a soft halo about
// it, and a flame that starts in it. How bright, how hot and how long they are goes by the engine's thrust, so that what a
// craft does can be read from behind it: at rest it only glows, at full speed it burns, and its afterburner stands out.
// The color is the game's own, from its engine effects or its glowing meshes, where it has one.
//
// Drawn in one batch, one entry a nozzle. The mod's own engine sprites are not drawn on what this lights (render.js).
import * as THREE from 'three';
import { craftEngines, glowPaint, glowsIn, paintedBar, nozzlesFor, onHull, shipNozzles } from './sfengines.js';
import { engineNozzlesForUnit } from './sfdefs.js';
import { craftLook } from './sfcraftlook.js';
import { loadParticles } from '../particles.js';
import { getModelData } from '../model.js';
import { smallsOf } from './sflandtex.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const WAY = String.raw`(^|[_\W])`;
const named = s => new RegExp(WAY + '(' + s + ')', 'i');

// How each kind of engine burns, by the first of these its craft's name or model fits. `full` and `boost`: how far the flame
// stands out at full speed and with the afterburner, in widths of the nozzle. `halo`: how wide that is, in the same, and `kick` how
// much wider yet with the afterburner. `color` is only
// for a game that gives its engines none.
const FAMILIES = [
  [named('SEV_TRIDROID|TRI_?FIGHTER|TRI_?DROID'), { full: 1.6, boost: 2.6, halo: 1.5, color: [1, 0.5, 0.14] }],
  [/SEKOT/i, { full: 0, boost: 0.6, halo: 1.3, color: [0.3, 0.85, 0.75], dim: 0.6 }],
  [/UMBARAN/i, { full: 0.2, boost: 1.4, halo: 1.5, color: [0.35, 0.95, 0.8] }],
  [/SABRE/i, { full: 2.5, boost: 5, halo: 1.5, color: [1, 0.72, 0.3] }],
  [/^UNSC|BROADSWORD|LONGSWORD|SHORTSWORD|BASELARD/i, { full: 2.5, boost: 5, halo: 1.5, color: [0.45, 0.85, 1] }],
  // (the bar of the Falcon and her like is white-blue, whatever an effect of its game's says)
  [/FALCON|(^|_)YT_?-?\d|OUTRIDER/i, { full: 0.3, boost: 1.2, halo: 1.5, color: [0.62, 0.84, 1], own: true }],
  [/SERAPH/i, { full: 3, boost: 5, halo: 1.5, color: [0.42, 0.4, 1] }],
  [/BANSHEE|^COVN/i, { full: 0.2, boost: 1.6, halo: 1.4, color: [0.66, 0.38, 1] }],
  [/ARC_?170/i, { full: 0.2, boost: 1.5, halo: 1.6, color: [1, 0.34, 0.4] }],
  [/VULTURE|HYENA|DROID|BELBULLAB|GRIEVOUS/i, { full: 0, boost: 1, halo: 1.3, color: [1, 0.42, 0.16] }],
  [named('JEDI|DELTA_?7|ETA_?2|N_?1|NABOO|V_?WING|V_?19|TORRENT|Y_?TNB'), { full: 1, boost: 2.5, halo: 1.6, color: [0.55, 0.8, 1] }],
  [/(TIE|EV).*(AVENGER|DEFENDER|ADVANCED|HUNTER|PHANTOM)/i, { full: 0.1, boost: 2.4, halo: 1.3, kick: 0.5, color: [0.85, 0.8, 1] }],
  [/(^|[^A-Z])TIE/i, { full: 0, boost: 2.8, halo: 1.15, kick: 0.9, color: [1, 0.2, 0.13] }],
  [/A_?-?WING(?!.*[BVXY]_?WING)/i, { full: 0.4, boost: 2.5, halo: 1.6, color: [1, 0.42, 0.42] }]
];
const REBEL = { full: 0.3, boost: 1.8, halo: 1.6, color: [1, 0.4, 0.46] },
  SLOT = { full: 0.3, boost: 1.2 },
  SHIP = { full: 0.22, boost: 0.3, halo: 1.5, color: [0.5, 0.76, 1] },
  UNSC_SHIP = { full: 1, boost: 1, halo: 1.5, color: [0.78, 0.74, 1] };

// How much of its light is left at rest; how fast (s) the light follows the engine, on a craft and on a ship.
const REST = 0.36,
  FOLLOW = 0.12,
  // (its afterburner is there about a fifth of a second after it is asked for, and gone in a third)
  LIT = 0.06,
  OUT = 0.11,
  OWN_BOOST = 0.48, // (how much of it shows on the viewer's own craft, seen from right behind)
  // (a craft in flight is never slower than about SLOW of its top speed, its throttle shut: its engines idle there)
  SLOW = 0.24,
  IDLE = 0.1,
  SHIP_FOLLOW = 0.75;
// A nozzle fewer pixels across than FAR is one light for the whole craft, all of them on their own by NEAR.
const FAR = 2,
  NEAR = 3.5;
const FAST = 180; // the top speed (units/s) of a craft whose flame has the lengths above
const NO_BLEND = 0.7;

// ---- the shader (its WebGPU twin is sfEngine in gpu/programs-sf.js: change both together). `position` is a corner of a quad, -1 to 1,
// and which part it is. engAt: the nozzle and half its width; engBack: the way its light goes and how far; engSide: across
// it and half its height; engTint: its color and how bright; engLook: heat, a seed (below 0: no disc,
// what glows there is drawn by itself), the halo, and 0 a craft, 1 the viewer's own, 2 a ship.
export const ENGINE_VERT = `uniform float time; uniform float pix;
  attribute vec4 engAt; attribute vec4 engBack; attribute vec4 engSide; attribute vec4 engTint; attribute vec4 engLook;
  varying vec4 vP; varying vec4 vTint; varying vec4 vLook;
  // (not abs: with it Direct3D's compiler puts out a program it then finds fault with)
  float size_(float v) { return sqrt(v * v + 1e-12); }
  void main() {
    vec3 A = (viewMatrix * vec4(engAt.xyz, 1.0)).xyz, B = (viewMatrix * vec4(engBack.xyz, 0.0)).xyz, S = (viewMatrix * vec4(engSide.xyz, 0.0)).xyz, U = cross(S, B), p;
    float far = max(length(A), 1e-3), w = engAt.w, h = engSide.w, m = min(w, h), L = engBack.w, part = position.z, a;
    vec3 E = -A / far; vec2 q = position.xy;
    float face = dot(E, B), own = step(0.5, engLook.w) * step(engLook.w, 1.5), slot = step(1.8, max(w / h, h / w)), broad = 0.0;
    if (part < 0.5) {
      p = A + S * q.x * w + U * q.y * h + B * m * 0.08;
      a = smoothstep(0.02, 0.3, face) * step(0.0, engLook.y);
    } else if (part < 1.5) {
      vec3 X = S - E * dot(S, E); float l = length(X);
      if (l > 0.05) X /= l; else X = normalize(U - E * dot(U, E));
      vec3 Y = cross(E, X);
      float ex = max(m, max(size_(dot(S, X)) * w, size_(dot(U, X)) * h)), ey = max(m, max(size_(dot(S, Y)) * w, size_(dot(U, Y)) * h)), k = max(0.3, 1.0 - m * 1.2 / far);
      p = (A + B * m * 0.5 + (X * q.x * ex + Y * q.y * ey) * engLook.z) * k;
      a = smoothstep(-0.35, 0.7, face);
    } else {
      vec3 side = cross(B, E); float l = length(side), y = q.y * 0.5 + 0.5;
      side /= max(l, 1e-4);
      float half_ = length(vec2(dot(S, side) * w, dot(U, side) * h));
      p = A + B * (y * (L + 0.3 * m) - 0.3 * m) + side * q.x * half_;
      a = smoothstep(mix(0.04, 0.05, own), mix(0.32, 0.24, own), l) * smoothstep(0.05, 0.6, L / m);
      // (a slot's is a flat sheet: seen along its engine or aslant, a card of it would stand at any angle)
      float flat_ = size_(dot(S, side)), up = size_(dot(U, side));
      broad = slot * step(w > h ? up : flat_, w > h ? flat_ : up);
      a *= mix(1.0, smoothstep(0.35, 0.7, l) * smoothstep(0.8, 0.96, max(flat_, up)), slot);
    }
    float shake = engLook.w > 1.5 ? 0.0 : 0.08;
    a *= 1.0 + shake * (0.6 * sin(time * 47.0 + engLook.y) + 0.4 * sin(time * 69.0 + engLook.y * 2.3));
    vP = vec4(q, part, part > 1.5 ? broad : 2.0 * m / (far * pix));
    vTint = vec4(engTint.rgb, engTint.a * a); vLook = vec4(engLook.x, w / h, engLook.z, engLook.y);
    gl_Position = projectionMatrix * vec4(p, 1.0); }`;
export const ENGINE_FRAG = `uniform float time;
  varying vec4 vP; varying vec4 vTint; varying vec4 vLook;
  void main() {
    vec3 t = vTint.rgb, c; float x = vP.x, y = vP.y, r = vLook.y;
    float bar = step(1.8, max(r, 1.0 / r));
    vec3 hot = mix(t, vec3(1.0), mix(0.25 + 0.7 * vLook.x, 0.1 + 0.4 * vLook.x, bar));
    if (vP.z < 0.5) {
      float d = mix(length(vP.xy), pow(x * x * x * x + y * y * y * y, 0.25), bar);
      float across = bar > 0.5 ? (r > 1.0 ? y : x) : d, core = exp(-across * across * mix(9.0, 3.4, vLook.x));
      float big = smoothstep(36.0, 130.0, vP.w);
      float rings = 0.5 + 0.5 * cos(d * 21.0 - time * 0.7 + vLook.w), petals = 0.5 + 0.5 * cos(atan(y, x) * 12.0 + vLook.w), ribs = 0.5 + 0.5 * cos((r > 1.0 ? x * r : y / r) * 7.0);
      float made = mix(mix(0.55 + 0.45 * rings, 1.0, 0.45 * petals), 0.72 + 0.28 * ribs, bar);
      c = (t * mix(0.5 + 0.35 * core, 0.45, bar) + hot * core * mix(0.95, 0.5, bar)) * (1.0 - smoothstep(0.8, 1.0, d)) * mix(1.0, made, big * (1.0 - 0.75 * core));
    } else if (vP.z < 1.5) {
      float d = length(vP.xy), g = min(max(0.0, 1.0 - d), mix(0.3, 1.0, step(0.0, vLook.w)));
      c = (t * g * g * 0.62 + hot * exp(-d * d * 16.0) * 0.3 * step(0.0, vLook.w)) * mix(1.0, 0.5, bar);
    } else {
      float k = clamp(y * 0.5 + 0.5, 0.0, 1.0), n = x / mix(1.0, 0.28, pow(k, 0.8)), edge = 1.0 - smoothstep(0.64, 1.0, x * x), g = mix(exp(-n * n * 4.0), 0.7, vP.w) * edge;
      float s = 1.0 - k;
      c = (t * g * 0.8 + hot * mix(exp(-n * n * 15.0), 0.3 * edge, vP.w) * s * s * 0.85) * pow(s, 1.35) * smoothstep(0.0, 0.1, k);
    }
    c *= vTint.a;
    float m = min(1.0, max(c.r, max(c.g, c.b)));
    gl_FragColor = vec4(c, 0.65 * m * m); }`;

const NAMES = ['engAt', 'engBack', 'engSide', 'engTint', 'engLook'];
const MOST = 3000;

const lengthOf = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
const mean = (list, key) => list.reduce((t, p) => t + p[key], 0) / list.length;

// ---- what a craft's engines are: worked out once for each kind.

// The color (greatest part 1) of `parts`, [[r, g, b], weight] each, with what is all but white left out where there is other.
function colorOf(parts) {
  const some = parts.filter(([c, w]) => w > 0 && Math.max(...c) > 0.02),
    tinted = some.filter(([c]) => Math.min(...c) < Math.max(...c) * 0.8),
    list = tinted.length ? tinted : some;
  if (!list.length) return null;
  const c = [0, 1, 2].map(i => list.reduce((t, [q, w]) => t + q[i] * w, 0)),
    top = Math.max(...c);
  return c.map(v => v / top);
}

// The color of picture `name` at places `uv` (all of it without them).
async function paintColor(name, uv) {
  const d = (await smallsOf(name))?.high64;
  if (!d) return null;
  const parts = [],
    add = i => {
      const c = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255];
      parts.push([c, Math.max(...c) ** 2]);
    };
  if (uv) for (let i = 0; i < uv.length; i += 2) add(4 * (Math.floor((uv[i + 1] - Math.floor(uv[i + 1])) * 63.99) * 64 + Math.floor((uv[i] - Math.floor(uv[i])) * 63.99)));
  else for (let i = 0; i < d.length; i += 4 * 7) add(i);
  return colorOf(parts);
}

// The color of engine effect `name`. A sheet of many small pictures says nothing of the one it uses.
async function effectColor(name) {
  const def = await Promise.resolve(loadParticles(name)).catch(() => null);
  if (!def) return null;
  const parts = [];
  for (const e of def.emitters || def) {
    if (!e?.tracks || e.blend !== 1) continue;
    const at = k => [0, 1, 2, 3].map(i => Math.max(0, e.tracks[i]?.[Math.floor((e.tracks[i].length - 1) * k)] ?? 0)),
      c = at(0.3).slice(0, 3).map((v, i) => Math.max(v, at(0.6)[i])),
      top = Math.max(...c) > 2 ? 255 : 1,
      own = /MASTER|PARTICLE|LENS/i.test(e.texture) ? null : await paintColor(e.texture),
      q = c.map((v, i) => (v / top) * (own ? own[i] : 1)),
      seen = e.tracks[3]?.length ? Math.max(at(0.3)[3] ?? 0, at(0.6)[3] ?? 0) / top : 1; // (its alpha: a part of 0 is never seen)
    parts.push([q, Math.max(...q) * seen]);
  }
  return colorOf(parts) || colorOf(parts.map(([q]) => [q, Math.max(...q)]));
}

const kits = new WeakMap(); // (by kind of craft)
function kitOf(u) {
  let k = kits.get(u.type);
  if (!k) {
    kits.set(u.type, (k = { ready: false }));
    makeKit(u, k).catch(e => console.warn('engines of', u.type?.name, e.message));
  }
  return k;
}
async function makeKit(u, k) {
  const type = u.type,
    model = type.str('Space_Model_Name') || '',
    data = u.rawModel || getModelData(model),
    e = craftEngines(data),
    craft = !!u.isFighter,
    scale = u.scale || 1;
  // (its model may still be on its way: asked again the next frame)
  if (!data) kits.delete(type);
  if (!e || type._sfNoFlames) return;
  const names = [...new Set((e.sets || []).flatMap(s => s.open.map(p => p.effect)).filter(Boolean))],
    colors = new Map(),
    name = type.name + ' ' + model,
    family = craft ? FAMILIES.find(([re]) => re.test(type.name) || re.test(model))?.[1] || REBEL : /UNSC/i.test(name) ? UNSC_SHIP : SHIP,
    own = craftLook(type)?.engine || (family.own && family.color);
  // (lit in its family's color at once; what its files say of it comes when they are read)
  lay(u, k, { data, e, craft, scale, family, model, has: () => true, color: own || family.color });
  for (const n of names) {
    const def = await Promise.resolve(loadParticles(n)).catch(() => null);
    colors.set(n, def ? await effectColor(n) : undefined);
  }
  let color = own || colorOf([...colors.values()].filter(Boolean).map(c => [c, 1]));
  // (plain white says nothing: such an effect is the color of its picture, or of the glow in the model)
  const none = c => !c || Math.min(...c) > 0.88,
    has = n => colors.get(n) !== undefined || !colors.has(n),
    N = none(color) && lay(u, {}, { data, e, craft, scale, family, model, has, color: family.color });
  if (N) {
    const paint = glowPaint(data, N[0]);
    if (paint) color = await paintColor(paint.tex, paint.uv);
  }
  lay(u, k, { data, e, craft, scale, family, model, has, color: none(color) ? family.color : color });
}
// Sets kit `k` up for the craft or ship: its nozzles, given what engine effects it `has`. The nozzles, or null for none.
function lay(u, k, { data, e, craft, scale, family, model, has, color }) {
  const type = u.type,
    rest = craft ? engineNozzlesForUnit({ type, rawModel: data, scale, craftSize: u.craftSize }, 1, has).map(p => ({ x: p.x / scale, y: p.y / scale, z: p.z / scale })) : null,
    N = onHull(data, craft ? nozzlesFor(data, rest, null, false, model) : shipNozzles(data, null, model), craft);
  if (!N.length) {
    k.ready = false;
    return null;
  }
  const moving = craft && (e.sets[0]?.closed || (e.sets.length && e.sets.every(s => s.source === 'glow') && data.bones?.length > 1));
  Object.assign(k, {
    ready: true,
    has,
    family,
    color,
    craft,
    moving,
    rest,
    glows: glowsIn(data, N),
    // (one long strip of glow round the hull, as the Falcon's: the model's own is lit, see `strip`)
    strip: craft && N.every(n => n.piece && n.from === 'glow'),
    // (and one that is only painted on the hull: lit by a bar of our own over it)
    bar: craft && family.own && N.every(n => n.slot) && !N.some(n => n.from === 'glow') ? paintedBar(data, N) : null,
    n: N.map((n, i) => {
      const p = moving && n.points.length ? n.points.map(j => rest[j]) : null,
        bar = n.slot && craft,
        short = Math.min(n.wide, n.tall);
      return { x: n.x, y: n.y, z: n.z, lean: n.lean || 0, w: n.wide / 2, h: n.tall / 2, full: short * (bar ? Math.min(SLOT.full, family.full || 0) : family.full), boost: short * (bar ? SLOT.boost : family.boost), seed: ((i * 2.399) % 6.283) + 1, points: p && n.points, mx: p ? mean(p, 'x') : 0, my: p ? mean(p, 'y') : 0, mz: p ? mean(p, 'z') : 0 };
    }),
    // (the whole of it as one light, for far away)
    one: { x: mean(N, 'x'), y: mean(N, 'y'), z: mean(N, 'z'), r: Math.min((Math.sqrt(N.reduce((t, n) => t + n.wide * n.tall, 0)) / 2) * 1.2, (e.hull?.size || 1) * 0.1) }
  });
  return N;
}

// A strip's own light, laid over it: a bright core along its middle, and a glow that runs out over the hull's edges.
const CORE = 2.6; // (how many times as tall as the strip it is)
let coreMade = null;
function coreMap() {
  if (coreMade) return coreMade;
  const W = 32,
    H = 64,
    d = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++)
    for (let i = 0; i < W; i++) {
      const v = Math.abs(((j + 0.5) / H) * 2 - 1) * CORE,
        u = Math.min(1, (1 - Math.abs(((i + 0.5) / W) * 2 - 1)) * 6),
        a = (0.72 * Math.exp(-((v / 0.42) ** 2)) + 0.3 * Math.exp(-((v / 1.15) ** 2))) * clamp((CORE - v) * 1.5) * u * (2 - u);
      d.fill(255 * Math.min(1, a), (j * W + i) * 4, (j * W + i) * 4 + 3);
      d[(j * W + i) * 4 + 3] = 255;
    }
  coreMade = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  coreMade.minFilter = coreMade.magFilter = THREE.LinearFilter;
  coreMade.needsUpdate = true;
  return coreMade;
}
// Its shape: the faces of `meshes` in the frame of `obj`, drawn taller and set a little behind the hull. Null for one that is no
// level band.
function coreOf(obj, meshes) {
  obj.updateWorldMatrix(true, true);
  const back = obj.matrixWorld.clone().invert(),
    p = new THREE.Vector3(),
    pos = [];
  for (const o of meshes) {
    const P = o.geometry.attributes.position,
      I = o.geometry.index,
      M = back.clone().multiply(o.matrixWorld);
    for (let i = 0, n = I ? I.count : P.count; i < n; i++) pos.push(...p.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(M));
  }
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    x0 = Math.min(x0, pos[i]);
    x1 = Math.max(x1, pos[i]);
    z0 = Math.min(z0, pos[i + 2]);
    z1 = Math.max(z1, pos[i + 2]);
  }
  const wide = x1 - x0,
    tall = z1 - z0;
  if (!(tall > 0) || wide < tall * 3) return null;
  const uv = [];
  for (let i = 0; i < pos.length; i += 3) {
    uv.push((pos[i] - x0) / wide, (pos[i + 2] - z0) / tall);
    pos[i + 1] += tall * 0.12;
    pos[i + 2] = (z0 + z1) / 2 + (pos[i + 2] - (z0 + z1) / 2) * CORE;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  return geo;
}

const FOILS = a => a.active && a.def.kind === 'SPOILER_LOCK';

export class EngineLight {
  constructor(scene) {
    const geo = new THREE.InstancedBufferGeometry(),
      at = [],
      index = [];
    for (let part = 0; part < 3; part++) {
      at.push(-1, -1, part, 1, -1, part, 1, 1, part, -1, 1, part);
      index.push(...[0, 1, 2, 0, 2, 3].map(i => i + part * 4));
    }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3));
    geo.setIndex(index);
    this.arrays = NAMES.map(() => new Float32Array(MOST * 4));
    this.attrs = NAMES.map((n, i) => {
      const a = new THREE.InstancedBufferAttribute(this.arrays[i], 4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(n, a);
      return a;
    });
    geo.instanceCount = 0;
    this.time = { value: 0 };
    this.pix = { value: 0.001 };
    this.mesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        name: 'sfEngine',
        uniforms: { time: this.time, pix: this.pix },
        vertexShader: ENGINE_VERT,
        fragmentShader: ENGINE_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        // (light, but it covers some of what is behind it: only added, it would be lost on a sunlit white hull)
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    this.mesh.visible = false;
    this.count = 0;
    this.state = new WeakMap();
    this.strips = new Map(); // (by craft: what draws its strip, and the last frame it was lit)
    this.frame = 0;
    scene.add(this.mesh);
  }
  // Whether this draws the engines of `u`, so nothing else is to. (A craft of the Vong's has none.)
  static lights(u) {
    return !!u.isMobile && !!u.world?.starfighterMode && !u.type?._sfNoFlames;
  }
  // The parts of the model of `u` that its nozzles' light is drawn in place of, by where they are; render.js knows others by name.
  static glowsOf(u) {
    return kitOf(u).glows || [];
  }
  begin(time, dt, cam, height) {
    this.count = 0;
    this.frame++;
    this.dt = dt;
    this.eye = cam.position;
    this.time.value = time % 1000;
    this.pix.value = 2 / Math.max(1e-6, cam.projectionMatrix.elements[5] * Math.max(1, height));
  }
  put(x, y, z, w, bx, by, bz, L, sx, sy, sz, h, c, o, heat, seed, halo, kind) {
    if (this.count >= MOST) return;
    const i = this.count++ * 4,
      [A, B, S, T, K] = this.arrays;
    A[i] = x;
    A[i + 1] = y;
    A[i + 2] = z;
    A[i + 3] = w;
    B[i] = bx;
    B[i + 1] = by;
    B[i + 2] = bz;
    B[i + 3] = L;
    S[i] = sx;
    S[i + 1] = sy;
    S[i + 2] = sz;
    S[i + 3] = h;
    T[i] = c[0];
    T[i + 1] = c[1];
    T[i + 2] = c[2];
    T[i + 3] = o;
    K[i] = heat;
    K[i + 1] = seed;
    K[i + 2] = halo;
    K[i + 3] = kind;
  }
  // The thrust of `u` this frame, 0 to 1, and its afterburner's: what is asked of its engines, not how fast it has got by then.
  // `asked`: the viewer's own throttle (0 to 1) and afterburner.
  thrust(u, own, asked) {
    let s = this.state.get(u);
    const top = Math.max(1, u.maxSpeed || 1),
      now = Math.max(0, u.speed || 0) / top,
      dt = Math.min(this.dt, 0.1),
      craft = !!u.isFighter;
    if (!s) this.state.set(u, (s = { was: now, gain: 0, thrust: clamp(now), boost: 0, foil: 1, at: null, posed: -1, late: 0, lost: 0, out: null, blend: 0, lit: 0 }));
    if (!(dt > 0)) return s;
    // (it opens up before the craft is fast, and shuts down before it is slow)
    s.gain += (clamp((now - s.was) / dt, -2, 2) - s.gain) * Math.min(1, dt * 10);
    s.was = now;
    // (a cruise is flown on the afterburner. A craft that only sheds the speed of one, or of a boost, is not: where its
    // cruise isn't known, as on a joined page, it is the falling speed that tells)
    const cruise = u.fstate?.cruise,
      over = craft && now > 1 && (cruise ? cruise.speed > 0 : s.gain > -0.12),
      pace = !craft ? now : now < SLOW ? (IDLE * now) / SLOW : IDLE + ((1 - IDLE) * (now - SLOW)) / (1 - SLOW),
      want = asked ? Math.max(IDLE + (1 - IDLE) * asked.throttle, over ? clamp(now - 1) : 0) : clamp(pace + clamp(s.gain * (craft ? 0.8 : 2), craft ? -0.6 : -0.35, craft ? 0.5 : 0.35), now > 0.02 ? 0.05 : 0),
      blend = u.sfBoosting ?? (u.fstate?.boostBlend || 0);
    // (the battle runs an afterburner up and down slowly: on from where that begins to rise, off from where it begins to fall)
    if (blend > s.blend + 1e-4) s.lit = 1;
    else if (blend < s.blend - 1e-4 || blend < 0.02) s.lit = 0;
    s.blend = blend;
    const b = Math.max(asked ? +!!asked.boost : s.lit, over ? clamp((now - 1.1) / 0.4) : 0) * (own ? OWN_BOOST : 1);
    s.thrust += (want - s.thrust) * (1 - Math.exp(-dt / (craft ? FOLLOW : SHIP_FOLLOW)));
    s.boost += (clamp(b) - s.boost) * (1 - Math.exp(-dt / (b > s.boost ? LIT : OUT)));
    return s;
  }
  // `burn` 0 to 1: how much of it is lit (a craft coming out of a jump); `flare`: what a ship's engines burn beyond full.
  // `asked`, for the viewer's own: { throttle, boost }.
  add(u, { own = false, asked = null, burn = 1, flare = 0 }) {
    const kit = kitOf(u),
      s = this.thrust(u, own, own && asked);
    if (!kit.ready || !(burn > 0)) return;
    const M = u.obj.matrix.elements,
      k = lengthOf(M[0], M[1], M[2]) || 1,
      eye = this.eye,
      ox = M[12],
      oy = M[13],
      oz = M[14],
      dist = Math.max(1, lengthOf(ox - eye.x, oy - eye.y, oz - eye.z)),
      perPixel = dist * this.pix.value,
      F = kit.family,
      // (across it, and back)
      sx = M[0] / k,
      sy = M[1] / k,
      sz = M[2] / k,
      bx = M[4] / k,
      by = M[5] / k,
      bz = M[6] / k,
      kind = own ? 1 : kit.craft ? 0 : 2,
      thr = Math.max(s.thrust, Math.min(1, flare)),
      b = s.boost;
    let o = (REST + (1 - REST) * thr ** 1.25 + (own ? 1.7 : 0.7) * b + 0.5 * flare) * burn * (F.dim || 1) * (own ? 0.76 : 1);
    const whole = o;
    if (u.cloaked) o *= 0.3;
    if (kit.craft) {
      // (a hurt craft's engines cough, and ion shuts them off and on)
      const hull = (u.health ?? 1) / (u.maxHealth || 1),
        beat = Math.sin(this.time.value * 23 + (u.id % 97)) * Math.sin(this.time.value * 9.1 + (u.id % 31));
      if (hull < 0.35 && beat > 0.45) o *= 0.45;
      if (u.ionUntil > u.world.time) o *= beat > 0.1 ? 0.5 : 0.08;
    }
    // (the pilot's own is seen from right behind, where a flame is hardly longer: its halo and its heart tell the afterburner)
    const heat = clamp((own ? 0.5 * thr ** 1.8 : 0.12 + 0.43 * thr) + (own ? 0.5 : 0.45) * b + 0.2 * flare),
      wide = (own ? 0.68 + 0.32 * thr ** 1.5 : 0.8 + 0.2 * thr) + (own ? 0.16 : 0.06) * b,
      strip = (kit.strip || kit.bar) && this.strip(u, kit, (0.7 + 0.3 * thr ** 1.2 + 0.5 * b) * burn * (o / whole), heat, burn),
      power = kit.craft ? clamp(((u.maxSpeed || FAST) / FAST) ** 1.3, 0.7, 1.3) : 1,
      halo = F.halo * (own ? 0.75 + 0.4 * thr ** 2 + 2.65 * b : 1 + (0.4 + (F.kick || 0)) * b),
      len = thr ** 1.15 * (1 - b),
      px = (2 * kit.one.r * k) / Math.sqrt(kit.n.length) / perPixel,
      near = kit.n.length > 1 || kit.craft ? clamp((px - FAR) / (NEAR - FAR)) : 1;
    if (near < 1) {
      const n = kit.one,
        r = Math.max(n.r * k, perPixel * 1.1);
      this.put(ox + sx * k * n.y - bx * k * n.x + M[8] * n.z, oy + sy * k * n.y - by * k * n.x + M[9] * n.z, oz + sz * k * n.y - bz * k * n.x + M[10] * n.z, r, bx, by, bz, 0, sx, sy, sz, r, kit.color, o * (1 - near), heat, 1, halo, kind);
    }
    if (near <= 0) return;
    if (kit.moving) this.pose(u, kit, s);
    if (u.sfNozzleOut && s.lost !== u.sfEnginesOut) {
      s.lost = u.sfEnginesOut;
      s.out = kit.n.map(n => u.sfNozzleOut({ x: n.x * k, y: n.y * k, z: n.z * k }));
    }
    for (let i = 0; i < kit.n.length; i++) {
      if (s.out?.[i]) continue;
      const n = kit.n[i],
        A = kit.moving ? s.at : null,
        x = A ? n.x + A[i * 3] : n.x,
        y = A ? n.y + A[i * 3 + 1] : n.y,
        z = A ? n.z + A[i * 3 + 2] : n.z,
        L = (n.full * len + n.boost * b * (own ? 3.2 : 1)) * power * k,
        lean = n.lean,
        d = lean ? 1 / Math.sqrt(1 + lean * lean) : 1,
        tx = (sx + bx * lean) * d,
        ty = (sy + by * lean) * d,
        tz = (sz + bz * lean) * d;
      this.put(ox + M[0] * y - M[4] * x + M[8] * z, oy + M[1] * y - M[5] * x + M[9] * z, oz + M[2] * y - M[6] * x + M[10] * z, n.w * k * wide, bx, by, bz, L, tx, ty, tz, n.h * k * wide, kit.color, o * near, heat, strip ? -n.seed : n.seed + (u.id % 50), halo, kind);
    }
  }
  // Lights the model's own strip of glow (render.js hideGlow has found it) as bright as `lit`: one even bar over all of it, that
  // is dull at rest. False where the model draws it in a way this cannot.
  strip(u, kit, lit, heat, seen) {
    let s = this.strips.get(u);
    if (!s) {
      if (!u.sfGlowOff) return false;
      const paint = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
      paint.userData.additive = true; // (a light: a wreck or a dead engine puts it out)
      this.strips.set(u, (s = { paint, at: 0, groups: [], added: [] }));
      const meshes = [];
      for (const g of u.sfGlowOff) {
        const own = [];
        g.traverse(o => o.isMesh && o.material?.userData?.additive && own.push(o));
        if (!own.length || own.some(o => o.isSkinnedMesh || o.material.defines?.SKINNED)) continue;
        for (const o of own) (o.material = paint), meshes.push(o);
        g.visible = true;
        s.groups.push(g);
      }
      const hull = kit.bar && u.model?.meshByName?.get(kit.bar.mesh);
      if (hull) {
        if (!kit.bar.geo) (kit.bar.geo = new THREE.BufferGeometry()).setAttribute('position', new THREE.BufferAttribute(new Float32Array(kit.bar.pos), 3));
        const bar = new THREE.Mesh(kit.bar.geo, paint);
        bar.renderOrder = 3;
        hull.add(bar);
        s.groups.push(bar);
        s.added.push(bar);
        meshes.push(bar);
      }
      const geo = meshes.length ? (kit.core === undefined ? (kit.core = coreOf(u.obj, meshes)) : kit.core) : null;
      if (geo) {
        s.core = new THREE.MeshBasicMaterial({ map: coreMap(), transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
        s.core.userData.additive = true;
        const core = new THREE.Mesh(geo, s.core);
        core.renderOrder = 4;
        u.obj.add(core);
        s.added.push(core);
      }
      u.instPlan = u.instKeep = null;
    }
    if (!s.groups.length) return false;
    s.at = this.frame;
    // (deep in its color at rest, paler as it works, all but white on the afterburner)
    const white = 0.95 * heat ** 2,
      deep = 2.4 - heat;
    s.paint.color.setRGB(...kit.color.map(c => Math.min(1, (c ** deep * (1 - white) + white) * lit)));
    s.paint.opacity = 0.96 * Math.min(1, seen) * (u.cloaked ? 0.3 : 1);
    if (s.core) {
      // (plain to see at rest already, and brighter with speed)
      const k = clamp(lit - 0.45, 0, 1) * 1.5 + 0.1;
      s.core.color.setRGB(...kit.color.map(c => (c * 0.45 + 0.55) * k));
      s.core.opacity = s.paint.opacity;
    }
    return true;
  }
  // How far each nozzle is from its place at rest as the S-foils stand now.
  pose(u, kit, s) {
    const to = u.abilities?.some(FOILS) || u.fstate?.prevSFoils === false ? 0 : 1;
    if (to !== s.foil) s.foil += clamp(to - s.foil, -this.dt * NO_BLEND, this.dt * NO_BLEND);
    // (the model's own pose may lag behind it a little)
    if (s.at && s.posed === s.foil && !(s.late > 0)) return;
    s.late = s.posed === s.foil ? s.late - this.dt : 1;
    s.posed = s.foil;
    s.at ||= new Float32Array(kit.n.length * 3);
    const now = engineNozzlesForUnit(u, s.foil, kit.has),
      k = 1 / (u.scale || 1);
    if (now.length !== kit.rest.length) return;
    kit.n.forEach((n, i) => {
      if (!n.points) return;
      let x = 0,
        y = 0,
        z = 0;
      for (const j of n.points) {
        x += now[j].x;
        y += now[j].y;
        z += now[j].z;
      }
      const c = k / n.points.length;
      s.at[i * 3] = x * c - n.mx;
      s.at[i * 3 + 1] = y * c - n.my;
      s.at[i * 3 + 2] = z * c - n.mz;
    });
  }
  end() {
    for (const [u, s] of this.strips) {
      if (s.at !== this.frame) (s.paint.opacity = 0), s.core && (s.core.opacity = 0);
      if (!u.dead && this.frame - s.at <= 900) continue;
      // (it may be seen again, and gets new ones then)
      if (!u.dead) for (const o of s.added) o.removeFromParent();
      if (!u.dead && s.added.length) u.instPlan = u.instKeep = null;
      this.strips.delete(u);
    }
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
