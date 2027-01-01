// The grass and low bushes of a land map, for eyes that go past them. The game's own stand all one way and are drawn from
// one side only, for a camera that always looks down from the south: flown past, they were dark slivers seen edge-on, and
// gone from behind. Here each card of grass turns to the eye where it stands (`cardsOf`, `grassOf`), lit as the ground
// under it is and of its brightness, and grows out of it with no line at its foot. Bushes, whose leaves are bent sheets,
// have each of those turned a way of its own and drawn from both sides (`tuftsOf`).
import * as THREE from 'three';
import { loadDDS } from '../dds.js';
import { decodeDXT } from '../ddsdecode.js';
import { lighting } from '../model.js';
import { SHADE_GLSL } from './sfclouds.js';
import { shiftOf } from './sfgroundlooks.js';
import { forWork, glareOf, lookOf, smallsOf } from './sflandtex.js';
import { DETAILS } from './sflandtexwork.js';

// How much one way a plant's cards may face before they are turned (a share: 1 is all the same way).
const ONE_WAY = 0.5,
  TURN = 2.399963; // (the golden angle: no two near each other look the same way)

// How much one way the leaves of `geo` face.
function oneWay(geo) {
  const P = geo.attributes.position.array,
    I = geo.index?.array;
  if (!I) return 0;
  let x = 0,
    y = 0,
    all = 0;
  for (let i = 0; i + 2 < I.length; i += 3) {
    const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3],
      ux = P[b] - P[a],
      uy = P[b + 1] - P[a + 1],
      uz = P[b + 2] - P[a + 2],
      vx = P[c] - P[a],
      vy = P[c + 1] - P[a + 1],
      vz = P[c + 2] - P[a + 2],
      nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz;
    x += nx;
    y += ny;
    all += Math.hypot(nx, ny);
  }
  return all ? Math.hypot(x, y) / all : 0;
}

// Its leaves: the corners of each lot of triangles that share some.
function leavesOf(geo) {
  const I = geo.index.array,
    n = geo.attributes.position.count,
    up = Int32Array.from({ length: n }, (_, i) => i),
    top = i => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
  for (let i = 0; i + 2 < I.length; i += 3) up[top(I[i + 1])] = up[top(I[i + 2])] = top(I[i]);
  const cards = new Map();
  for (let i = 0; i < n; i++) {
    const k = top(i);
    if (!cards.has(k)) cards.set(k, []);
    cards.get(k).push(i);
  }
  return [...cards.values()];
}

// `geo` with its leaves turned, or null where they face all ways already.
export function tuftsOf(geo) {
  if (oneWay(geo) < ONE_WAY) return null;
  const P = geo.attributes.position.array,
    I = geo.index.array;
  const pos = new Float32Array(P),
    nrm = new Float32Array(P.length);
  let k = 0;
  for (const card of leavesOf(geo)) {
    // (about the middle of its foot, so it stands where it stood)
    const low = Math.min(...card.map(i => P[i * 3 + 2])),
      high = Math.max(...card.map(i => P[i * 3 + 2])),
      foot = card.filter(i => P[i * 3 + 2] <= low + (high - low) * 0.3),
      cx = foot.reduce((s, i) => s + P[i * 3], 0) / foot.length,
      cy = foot.reduce((s, i) => s + P[i * 3 + 1], 0) / foot.length,
      cos = Math.cos(k * TURN),
      sin = Math.sin(k++ * TURN);
    for (const i of card) {
      const dx = P[i * 3] - cx,
        dy = P[i * 3 + 1] - cy;
      pos[i * 3] = cx + dx * cos - dy * sin;
      pos[i * 3 + 1] = cy + dx * sin + dy * cos;
      nrm[i * 3 + 2] = 1;
    }
  }
  // (its other side is drawn as triangles of its own: one drawn from both sides is lit from below behind)
  const idx = new I.constructor(I.length * 2);
  idx.set(I);
  for (let i = 0; i + 2 < I.length; i += 3) {
    idx[I.length + i] = I[i];
    idx[I.length + i + 1] = I[i + 2];
    idx[I.length + i + 2] = I[i + 1];
  }
  const g = new THREE.BufferGeometry();
  for (const name in geo.attributes) g.setAttribute(name, geo.attributes[name]);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingBox();
  return g;
}

// The grass of `geo` as cards for the shader below, or null where it is not made of plain upright cards all facing one way:
// `position` the middle of a card's foot, `leaf` how far along it and how high over its foot a corner is, and how it is
// turned from the eye.
export function cardsOf(geo) {
  if (oneWay(geo) < 0.9) return null;
  const P = geo.attributes.position.array,
    U = geo.attributes.uv?.array,
    leaves = leavesOf(geo);
  if (!U || leaves.some(l => l.length !== 4)) return null;
  const at = [],
    leaf = [],
    uv = [],
    idx = [];
  leaves.forEach((card, k) => {
    const [a, b, c, d] = card.slice().sort((p, q) => P[p * 3 + 2] - P[q * 3 + 2]),
      mid = [0, 1, 2].map(i => (P[a * 3 + i] + P[b * 3 + i]) / 2),
      // (along its foot, from the left of its picture to the right)
      way = U[a * 2] < U[b * 2] ? 1 : -1,
      x = (P[b * 3] - P[a * 3]) * way,
      y = (P[b * 3 + 1] - P[a * 3 + 1]) * way,
      long = Math.hypot(x, y) || 1,
      twist = Math.sin((k + 1) * TURN) * 0.7;
    for (const i of [a, b, c, d]) {
      const dx = P[i * 3] - mid[0],
        dy = P[i * 3 + 1] - mid[1],
        dz = P[i * 3 + 2] - mid[2],
        along = (dx * x + dy * y) / long;
      at.push(...mid);
      leaf.push(along, i === a || i === b ? 0 : Math.hypot(dz, dx - (along * x) / long, dy - (along * y) / long), twist);
      uv.push(U[i * 2], U[i * 2 + 1]);
    }
    // (its corners in turn: foot, foot, and over each the head on its side)
    const o = k * 4,
      side = q => leaf[(o + q) * 3],
      over = Math.abs(side(2) - side(1)) < Math.abs(side(3) - side(1)) ? [2, 3] : [3, 2];
    idx.push(o, o + 1, o + over[0], o, o + over[0], o + over[1]);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('leaf', new THREE.BufferAttribute(new Float32Array(leaf), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  // (as far as it reaches whichever way it is turned)
  g.boundingBox = geo.boundingBox.clone().expandByScalar(20);
  return g;
}

// (gpu/programs-sf.js has its twin for WebGPU: change both together)
const VERT = `
  attribute vec3 leaf; attribute vec4 ground; attribute float seen; attribute vec2 slope; attribute vec4 bend;
  varying vec2 vUv; varying vec3 vWorld; varying float vUp; varying vec4 vGround;
  void main() {
    // (each card on the ground where it stands: on a slope one side of a clump hung in the air, the other was buried; and on
    // the round of a rise all its sides were, cut off along a hard line)
    vec3 at = (instanceMatrix * vec4(position, 1.0)).xyz;
    vec2 off = at.xy - instanceMatrix[3].xy;
    at.z += dot(slope, off) + dot(bend, vec4(off * off, off.x * off.y, 1.0));
    vec3 to = cameraPosition - at;
    // (far off it is let down into the ground, and gone before its tile is)
    float k = seen > 0.0 ? 1.0 - smoothstep(0.82 * seen, seen, distance(cameraPosition.xy, at.xy)) : 1.0;
    float size = length(instanceMatrix[0].xyz) * k, steep = clamp(to.z / max(length(to), 0.01), 0.0, 1.0);
    vec2 d = to.xy / max(length(to.xy), 0.01);
    float c = cos(leaf.z), s = sin(leaf.z);
    d = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
    // (seen from above it leans away, so there is still a tuft to see)
    vec3 up = normalize(vec3(-d * steep * 1.2, 1.0 - 0.4 * steep));
    vec3 rise = up * leaf.y * size;
    // (right before the eye it is pressed down, as a craft that low does: its tips filled a cockpit's view as large green flakes)
    rise.z = mix(min(rise.z, max(0.5 * to.z, 0.0)), rise.z, smoothstep(40.0, 120.0, length(to)));
    vWorld = at + vec3(-d.y, d.x, 0.0) * leaf.x * size + rise;
    vUp = clamp(leaf.y / 10.0, 0.0, 1.0); vUv = uv; vGround = ground;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
  }`;
const FRAG = `
  uniform sampler2D map; uniform float bright;
  uniform vec3 sunDir, sunColor, fillDir, fillColor, fillDir2, fillColor2, ambient, fogTint; uniform vec2 fogRange;
  uniform highp sampler2DShadow shadowMap; uniform mat4 shadowMatrix; uniform float shadowOn, shadowTexel;
  varying vec2 vUv; varying vec3 vWorld; varying float vUp; varying vec4 vGround;
  ${SHADE_GLSL}
  float sunlit(vec3 wp) {
    if (shadowOn < 0.5) return 1.0;
    vec3 p = (shadowMatrix * vec4(wp + vec3(0.0, 0.0, 3.0), 1.0)).xyz;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
    vec2 e = min(p.xy, 1.0 - p.xy);
    return mix(1.0, mix(0.5 * shadowOn, 1.0, texture(shadowMap, vec3(p.xy, p.z - 0.0015))), smoothstep(0.0, 0.05, min(e.x, e.y)));
  }
  void main() {
    vec4 t = texture2D(map, vUv);
    float a = t.a * smoothstep(0.0, 0.25, vUp);
    if (a < 0.2) discard;
    float far = distance(cameraPosition, vWorld);
    // (no brighter on snow, 0.9 and up: flowers there glowed)
    vec3 own = t.rgb * bright * min(dot(vGround.rgb, vec3(0.299, 0.587, 0.114)), 0.62);
    // (petals of one loud colour, yellow or orange above all, were dots of paint: nearer their own grey, and no brighter than
    // the grass about them by much)
    float top = max(own.r, max(own.g, own.b)), loud = smoothstep(0.5, 0.8, (top - min(own.r, min(own.g, own.b))) / max(top, 0.001)) * smoothstep(0.12, 0.3, top);
    own = mix(own, vec3(dot(own, vec3(0.299, 0.587, 0.114))), 0.4 * loud) * (1.0 - 0.25 * loud);
    vec3 c = mix(vGround.rgb, own, (0.3 + 0.55 * vUp) * (1.0 - 0.6 * smoothstep(700.0, 3200.0, far))) * (0.78 + 0.34 * vUp);
    vec3 light = ambient + fillColor * max(fillDir.z, 0.0) + fillColor2 * max(fillDir2.z, 0.0) + sunColor * max(sunDir.z, 0.0);
    // (the sky gives more light by night than the game's has: grass is no brighter for it)
    c *= overcast(vWorld.xy) * light * sunlit(vWorld) * vGround.a * mix(0.86, 1.0, smoothstep(0.32, 0.56, dot(fogTint, vec3(0.3, 0.59, 0.11))));
    float haze = fogRange.y > 0.0 ? clamp((fogRange.y - far) / max(1.0, fogRange.y - fogRange.x), 0.0, 1.0) : 1.0;
    gl_FragColor = vec4(mix(fogTint, c, haze), a);
  }`;

// The mean colour of a ground picture (0 to 1 each), or null. (all of it counts: its alpha is how it shines, and where that
// is next to nothing a canvas gives black, and all the grass there was black)
const grounds = new Map();
function groundOf(name) {
  if (!grounds.has(name))
    grounds.set(
      name,
      loadDDS(name, true)
        .then(dds => {
          const job = forWork(dds),
            m = job?.mips.reduce((a, b) => (Math.min(b.width, b.height) >= 8 ? b : a));
          if (!m) return null;
          const d = job.kind ? decodeDXT(m.data, m.width, m.height, job.kind) : m.data,
            sum = [0, 0, 0];
          for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k];
          return sum.map(v => v / (d.length / 4) / 255);
        })
        .catch(() => null)
    );
  return grounds.get(name);
}

// The mean colour of a picture (0 to 1 each) where it can be seen, or null.
const means = new Map();
export function meanOf(name) {
  if (!means.has(name))
    means.set(
      name,
      smallsOf(name)
        .then(({ high16: d }) => {
          const sum = [0, 0, 0, 0];
          for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 4; k++) sum[k] += (k < 3 ? d[i + k] / 255 : 1) * d[i + 3];
          return sum[3] ? sum.slice(0, 3).map(v => v / sum[3]) : null;
        })
        .catch(() => null)
    );
  return means.get(name);
}

// How far above a low plant's own foot what is drawn of it begins, in its middle and all round (its model's units): cards that
// cross, cut out on a slant, left a gap under a bush one could look through. `parts`: its meshes, `name` their picture.
export async function hangOf(parts, name) {
  const d = (await smallsOf(name))?.plain128;
  if (!d || !parts.length) return 0;
  const N = 128,
    dots = [],
    p = [0, 1, 2].map(() => new THREE.Vector3()),
    q = new THREE.Vector3(),
    box = new THREE.Box3(),
    turn = v => ((Math.floor(v * N) % N) + N) % N;
  for (const o of parts) {
    const { position: at, uv } = o.geometry.attributes,
      ix = o.geometry.index;
    if (!uv) continue;
    for (let i = 0, n = ix ? ix.count : at.count; i + 2 < n; i += 3) {
      const k = [0, 1, 2].map(c => (ix ? ix.getX(i + c) : i + c));
      k.forEach((v, c) => p[c].fromBufferAttribute(at, v).applyMatrix4(o.matrixWorld));
      for (let a = 0; a <= 16; a++)
        for (let b = 0; b <= 16 - a; b++) {
          const u = a / 16,
            v = b / 16,
            w = 1 - u - v,
            x = turn(uv.getX(k[0]) * w + uv.getX(k[1]) * u + uv.getX(k[2]) * v),
            y = turn(uv.getY(k[0]) * w + uv.getY(k[1]) * u + uv.getY(k[2]) * v);
          if (d[(y * N + x) * 4 + 3] < 90) continue;
          q.set(0, 0, 0).addScaledVector(p[0], w).addScaledVector(p[1], u).addScaledVector(p[2], v);
          dots.push(q.x, q.y, q.z);
          box.expandByPoint(q);
        }
    }
  }
  if (!dots.length) return 0;
  const cx = (box.min.x + box.max.x) / 2,
    cy = (box.min.y + box.max.y) / 2,
    wide = Math.max(box.max.x - box.min.x, box.max.y - box.min.y) / 2 || 1,
    tall = box.max.z - box.min.z,
    // (its middle, then eight parts about it)
    low = new Array(9).fill(Infinity);
  for (let i = 0; i < dots.length; i += 3) {
    const x = dots[i] - cx,
      y = dots[i + 1] - cy,
      r = Math.hypot(x, y) / wide;
    if (r < 0.14) low[0] = Math.min(low[0], dots[i + 2]);
    else if (r < 0.7) {
      const k = 1 + (Math.floor((Math.atan2(y, x) / (2 * Math.PI) + 1) * 8) % 8);
      low[k] = Math.min(low[k], dots[i + 2]);
    }
  }
  const round = low.slice(1).filter(Number.isFinite).sort((a, b) => a - b),
    foot = Math.max(Number.isFinite(low[0]) ? low[0] : 0, round[Math.floor(round.length * 0.75)] || 0);
  return Math.max(0, Math.min(0.3 * tall, foot));
}

// Whether a picture is of a plant in flower: heads of another colour over green, or bright red ones all over. Twigs, dry
// grass and reeds are of their colour from the foot up, or have little green.
// `showy`: or with heads of any other colour than its own leaves have.
const blooms = new Map();
export function bloomsOf(name, showy = false) {
  const key = name + (showy ? '|' : '');
  if (!blooms.has(key))
    blooms.set(
      key,
      smallsOf(name)
        .then(({ high64: d }) => (showy ? showyIn : inFlower)(d, 64))
        .catch(() => false)
    );
  return blooms.get(key);
}
// (a field of a plant is seen as its brightest part: whether it has petals, more of them in its upper half than below, or
// strong red or blue ones anywhere)
export function showyIn(d, N) {
  const seen = [];
  for (let i = 0; i < N * N; i++) if (d[i * 4 + 3] > 90) seen.push(i);
  if (!seen.length) return false;
  let high = 0,
    low = 0,
    strong = 0;
  seen.forEach((i, k) => {
    const [r, g, b] = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]],
      most = Math.max(r, g, b);
    if (most < 90 || most - Math.min(r, g, b) < (b > g ? 0.14 : 0.25) * most) return;
    if ((r > 1.9 * g && r > 105) || (b > 1.13 * g && b > 105)) strong++;
    if (b > 1.05 * g || r > 1.4 * g || (r > 1.05 * g && r > 150 && b < 0.5 * r)) k * 2 < seen.length ? high++ : low++;
  });
  const half = seen.length / 2;
  return strong > 0.07 * seen.length || (high > 0.1 * half && high > 2.5 * low);
}
function inFlower(d, N) {
  const seen = [];
  for (let i = 0; i < N * N; i++) if (d[i * 4 + 3] > 90) seen.push(i);
  if (!seen.length) return false;
  const y0 = Math.floor(seen[0] / N),
    tall = Math.floor(seen[seen.length - 1] / N) + 1 - y0,
    head = { all: 0, petal: 0 },
    foot = { all: 0, petal: 0, green: 0 };
  let red = 0;
  for (const i of seen) {
    const [r, g, b] = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]],
      most = Math.max(r, g, b),
      vivid = most > 90 && most - Math.min(r, g, b) > 0.3 * most,
      petal = vivid && (r > 1.25 * g || b > 1.12 * g || (r > 1.05 * g && r > 130 && b < 0.45 * r)),
      y = Math.floor(i / N) - y0,
      part = y < 0.4 * tall ? head : y >= 0.6 * tall ? foot : null;
    if (vivid && r > 2 * g) red++;
    if (!part) continue;
    part.all++;
    if (petal) part.petal++;
    if (part === foot && g >= r && g > b) foot.green++;
  }
  return red > 0.2 * seen.length || (head.petal > 0.15 * head.all && foot.petal < 0.1 * foot.all && foot.green > 0.6 * foot.all);
}

// `at(x, y)`: whether a map's ground lies in snow or ice there, or is a bare patch with that all round it.
export function snowOf(land) {
  const t = land.source.terrain,
    white = t.layers.map(L => /snow|frost|(^|_)ice/i.test(L?.texture || '')),
    on = (x, y) => white[t.layerIndex[land.grid.cellAt(x, y)]];
  if (!white.some(Boolean)) return () => false;
  return (x, y) => {
    if (on(x, y)) return true;
    let n = 0;
    for (let k = 0; k < 8; k++) if (on(x + Math.cos((k * Math.PI) / 4) * 120, y + Math.sin((k * Math.PI) / 4) * 120)) n++;
    return n > 4;
  };
}

// What the ground looks like under each of a map's plants: `at(x, y)` its mean colour and how light it lies there.
// look: its row of sfgroundlooks.js.
export async function groundUnder(land, look = {}) {
  const t = land.source.terrain,
    colour = await Promise.all(
      t.layers.map(async (L, i) => {
        const c = L?.texture && t.layerIndex.includes(i) ? (await groundOf(L.texture)) || (await meanOf(L.texture)) : null;
        return (c || [0.4, 0.38, 0.32]).map((v, k) => v * (L?.diffuse?.[k] ?? 1));
      })
    ),
    // How light the ground's own colour is, and then as it is drawn.
    light = colour.map(c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]);
  const plain = colour.map(c => c.slice());
  colour.forEach((c, k) => {
    const shift = shiftOf(c, DETAILS[lookOf(t.layers[k], c.map(v => v * 255)).detail], look);
    for (let i = 0; i < 3; i++) c[i] *= shift[i];
    const { by } = glareOf(c, t.layers[k]?.texture);
    for (let i = 0; i < 3; i++) c[i] *= by[i];
  });
  // (of the kinds of ground round about, as those run into each other: grass of one square's colour lay in grey patches on
  // green)
  const at = (x, y) => {
    const out = [0, 0, 0, Math.min(1, t.shade[land.grid.cellAt(x, y)] / 254)];
    for (let a = 0; a < 9; a++) {
      const r = a ? 75 : 0,
        c = colour[t.layerIndex[land.grid.cellAt(x + r * Math.cos(a * 0.785), y + r * Math.sin(a * 0.785))]];
      for (let k = 0; k < 3; k++) out[k] += c[k] / 9;
    }
    return out;
  };
  // (as the game has it, for its grass)
  at.plain = (x, y) => {
    const c = land.grid.cellAt(x, y);
    return [...plain[t.layerIndex[c]], Math.min(1, t.shade[c] / 254)];
  };
  // (how light the darkest kind of ground within `room` is)
  const tones = colour.map(c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]);
  at.darkest = (x, y, room) => {
    let least = 1;
    for (let a = 0; a < 9; a++) {
      const r = a ? room : 0;
      least = Math.min(least, tones[t.layerIndex[land.grid.cellAt(x + r * Math.cos(a * 0.785), y + r * Math.sin(a * 0.785))]] ?? 1);
    }
    return least;
  };
  // (of the map's cell `c`)
  at.lightOf = c => light[t.layerIndex[c]] ?? 0.4;
  // (of each of the map's kinds of ground, as the game has it)
  at.colors = plain;
  // (all of it in one colour)
  at.mean = [0, 1, 2].map(k => t.layerIndex.reduce((s, i) => s + (colour[i]?.[k] ?? 0.4), 0) / Math.max(1, t.layerIndex.length));
  return at;
}

// What `cardsOf` cards are drawn with, their picture being `name` (`map` once loaded).
export async function grassOf(name, map) {
  const c = (await meanOf(name)) || [0.4, 0.4, 0.3],
    { sunDir, sunColor, fillDir, fillColor, fillDir2, fillColor2, ambient, fogTint, fogRange, shadowMap, shadowMatrix, shadowOn, shadowTexel, cloudMap, cloudAt } = lighting;
  return new THREE.ShaderMaterial({
    name: 'sfTuft',
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms: {
      map: { value: map },
      bright: { value: 1 / Math.max(0.05, c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114) },
      ...{ sunDir, sunColor, fillDir, fillColor, fillDir2, fillColor2, ambient, fogTint, fogRange, shadowMap, shadowMatrix, shadowOn, shadowTexel, cloudMap, cloudAt }
    },
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: true
  });
}
