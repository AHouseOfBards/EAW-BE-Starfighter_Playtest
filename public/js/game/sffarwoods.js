// The far woods of a land battle. A tree near the eye is its model, with all its leaves (sflandplant.js, sfcrown.js). Further
// off it is one picture of that same tree, taken from all round when the battle loads (farbake.js), which always faces the
// eye and is lit as the tree is: tens of thousands cost less than some hundred models. Past where anyone can fly whole stands
// of trees are one picture each, and go on to where the haze hides all, wherever the country is wooded (sflandfarsow.js).
// The same for every map: what differs is in the row FAR_WOODS, and which trees a map has.
import { stays } from './sfstays.js';
import * as THREE from 'three';
import { gfx } from '../gfx.js';
import { loadDDS } from '../dds.js';
import { lighting } from '../model.js';
import { DOTS, VIEWS } from './farbake.js';
import { SHADE_GLSL } from './sfclouds.js';
import { sowFar, standOf } from './sflandfarsow.js';
import { COMES, FADES, PLANT_LIGHT, SUNLIT, SWAPS, TUFTS } from './sflandplant.js';
import { WoodAlong, untilOf } from './sfwoodalong.js';
import { ROOF, ROOF_GLSL } from './sflandroof.js';
import { forWork, hazeSun, work } from './sflandtex.js';

export const FAR_WOODS = {
  // a tree turns into its picture this many times its height away, for each step of the picture's settings, and never nearer
  // or further than this (units)
  turns: [3.4, 4.2, 4.8],
  nearest: 420,
  // (nor nearer than this where a tree has a plainer model first, which takes its turn before: SWAP)
  plainer: 1450,
  furthest: 2600,
  // of the trees past the battle's edge there are models round the eye as near as this, and stands of them are drawn tree by
  // tree as near as that (sfwoodalong.js)
  beside: 900,
  stand: 2600,
  // no more kinds of tree than this have a picture: a map's rarest keep their models
  kinds: 28,
  // how wide the pieces are that they are drawn in
  tile: 3600
};
const floorOf = t => (Math.floor(t.lists[2].array[0] / SWAPS) % 10 === 2 ? FAR_WOODS.plainer : FAR_WOODS.nearest),
  EDGE = 0.004; // of a view, which is let in at its border
const _at = new THREE.Vector3();

// The parts of `plant` (sflandplant.js plantOf, or sfcrown.js crownPlant) as farbake.js takes them.
async function partsOf(plant) {
  return Promise.all(
    plant.map(async ({ geo, material, cut, gain, own, crown }) => {
      const { position, normal, uv, leaf, light } = geo.attributes,
        many = position.count,
        shade = new Float32Array(many).fill(1),
        color = material.uniforms.diffuse?.value,
        isLit = color?.isColor && !material.defines?.UNLIT;
      for (let i = 0; i < many; i++) shade[i] = crown ? Math.min(1, Math.max(0, light.getW(i) + 0.5 * light.getZ(i))) : (leaf?.getY(i) ?? 1);
      const isLeaf = crown || (leaf && leaf.getW(geo.index.array[0]) > 0.5),
        map = material.uniforms.map?.value,
        file = map?.name ? forWork(await loadDDS(map.name, true).catch(() => null)) : null;
      return {
        place: position.array.slice(),
        normal: normal.array.slice(),
        uv: uv.array.slice(),
        shade,
        // (what is added to a plant for eyes close by is not there from far off)
        index: Uint32Array.from(geo.index.array.subarray(0, own || Infinity)),
        leaf: !!isLeaf,
        cut,
        color: [0, 1, 2].map(k => (isLeaf ? gain : 1) * (isLit ? [color.r, color.g, color.b][k] : 1)),
        picture: file && { kind: file.kind, mips: [file.mips.find(m => m.width <= 256) || file.mips.at(-1)] },
        ...(crown ? { sprigs: true } : light?.array.some((q, i) => i % 4 < 3 && q) ? { baked: true } : {})
      };
    })
  );
}

// Both kinds of sheet of all trees, a layer for each.
function layersOf(baked, from, many, format) {
  const mips = Array.from({ length: many }, (_, k) => {
      const first = baked[0].mips[from + k],
        data = new Uint8Array(first.data.length * baked.length);
      baked.forEach((b, layer) => data.set(b.mips[from + k].data, layer * first.data.length));
      return { data, width: first.width, height: first.height };
    }),
    tex = new THREE.CompressedArrayTexture(mips, mips[0].width, mips[0].height, baked.length, format);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// The far woods of `land`, whose trees sflandview.js has laid out in `tiles` (propsOf): from some way off their models give
// way to pictures. Null where there are none, or no pictures can be made. `air`: how far one sees (units);
// `green`: what the leaves of crowns come nearer to (plantsprig.js nearer).
export async function farWoods(land, tiles, air, green = null) {
  const step = Math.min(2, gfx.shader ?? 2),
    kinds = new Map();
  for (const t of tiles) {
    if (!t.tree || !t.plantOf || !t.lists) continue;
    if (!kinds.has(t.file)) kinds.set(t.file, { file: t.file, plant: t.plantOf, tiles: [], many: 0 });
    const kind = kinds.get(t.file);
    kind.tiles.push(t);
    kind.many += t.at.length;
  }
  const list = [...kinds.values()].sort((a, b) => b.many - a.many || (a.file < b.file ? -1 : 1)).slice(0, FAR_WOODS.kinds);
  if (!list.length) return null;
  await Promise.all(list.map(async kind => (kind.parts = await partsOf(kind.plant))));
  const stands = standOf(list, land),
    baked = await Promise.all([...list.map(kind => kind.parts), ...stands].map(parts => work('tree', { parts, to: green })));
  if (baked.some(b => !b)) return null;
  const { copies } = DOTS,
    colors = layersOf(baked, 0, copies, THREE.RGBA_S3TC_DXT5_Format),
    ways = layersOf(baked, copies, copies - 1, THREE.RGBA_S3TC_DXT5_Format),
    material = farLook(colors, ways),
    spots = [];
  list.forEach((kind, layer) => {
    const { box } = baked[layer],
      isCrown = kind.parts.some(p => p.sprigs),
      isBaked = kind.parts.some(p => p.baked);
    kind.tall = box.high;
    for (const t of kind.tiles) {
      const from = Math.max(floorOf(t), Math.min(FAR_WOODS.furthest, FAR_WOODS.turns[step] * box.high * t.scale)),
        own = t.lists[1].array,
        seen = t.lists[2].array;
      t.at.forEach((w, i) => {
        const e = w.elements,
          wide = Math.hypot(e[0], e[1], e[2]),
          tall = Math.hypot(e[8], e[9], e[10]);
        // (each at its own distance: together they went in a ring)
        const until = from * (1 + 0.2 * Math.abs((e[12] * 0.7549 + e[13] * 0.5698) % 1));
        spots.push({ x: e[12], y: e[13], z: e[14], turn: Math.atan2(e[1], e[0]), wide: box.wide * wide, low: box.low * tall, high: box.high * tall, from: until, own: [...own.subarray(i * 4, i * 4 + 4)], layer, isCrown, baked: isBaked });
        seen[i] = until + (Math.floor(seen[i] / SWAPS) + 4) * SWAPS;
      });
      t.lists[2].needsUpdate = true;
      t.far = 1.2 * from;
      t.pictured = true;
    }
  });
  const sown = sowFar(land, list, stands.length, air),
    spotOf = o => {
      const { box } = baked[o.layer],
        { parts } = list[o.layer] || list[0];
      return { ...o, wide: box.wide * o.size, low: box.low * o.size, high: box.high * o.size, from: list[o.layer] ? untilOf(o, FAR_WOODS.beside, box.high) : FAR_WOODS.stand, isCrown: parts.some(p => p.sprigs), baked: parts.some(p => p.baked) };
    };
  for (const o of sown) spots.push(spotOf(o));
  const group = new THREE.Group();
  group.name = 'SfFarWoods';
  const pieces = new Map();
  for (const s of spots) {
    const key = Math.floor(s.x / FAR_WOODS.tile) + '|' + Math.floor(s.y / FAR_WOODS.tile);
    if (!pieces.has(key)) pieces.set(key, []);
    pieces.get(key).push(s);
  }
  const card = new THREE.PlaneGeometry(1, 1),
    meshes = [...pieces.values()].map(some => pieceOf(some, card, material));
  group.add(...meshes);
  const along = sown.length ? new WoodAlong(land, list, sown, { picture: o => numbersOf(spotOf(o)), card, material, beside: FAR_WOODS.beside, far: FAR_WOODS.stand }) : null;
  if (along) group.add(along.root);
  group.userData = {
    counts: { trees: spots.length, draws: meshes.length, layers: baked.length },
    // The nearest pieces first: what they hide is not worked out. Those with no tree far enough off are not drawn.
    frame(eye) {
      along?.frame(eye);
      for (const o of meshes) {
        const { center, radius } = o.boundingSphere,
          off = Math.hypot(center.x - eye.x, center.y - eye.y);
        o.visible = off + radius > o.userData.from * FADES && off - radius < air;
        o.renderOrder = -0.9 + off * 1e-6;
        if (o.visible) nearestFirst(o, eye);
      }
    },
    dispose() {
      for (const t of [colors, ways, material, card]) t.dispose();
      for (const o of meshes) o.dispose();
      along?.dispose();
    }
  };
  return group;
}

// (all that sets one apart from the next is in what a mesh has a matrix for: its place and turn; how far it reaches to each
// side, down and up, and from where on it is seen; its own color; and its layer)
const numbersOf = s => [s.x, s.y, s.z, s.turn, s.wide, s.low, s.high, s.from, ...s.own, s.layer, s.isCrown ? 1 : s.baked ? 2 : 0, ...(s.stand || [0, 0])];
function pieceOf(some, card, material) {
  const mesh = new THREE.InstancedMesh(card, material, some.length),
    box = new THREE.Box3();
  some.forEach((s, i) => {
    mesh.instanceMatrix.array.set(numbersOf(s), i * 16);
    box.expandByPoint(_at.set(s.x - s.wide, s.y - s.wide, s.z + s.low)).expandByPoint(_at.set(s.x + s.wide, s.y + s.wide, s.z + s.high));
  });
  mesh.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  stays(mesh).matrixAutoUpdate = false;
  mesh.userData.from = Math.min(...some.map(s => s.from));
  return mesh;
}

// Puts the trees of a piece in order, the nearest first, as often as the eye has gone some way past them.
function nearestFirst(mesh, eye) {
  const { center, radius } = mesh.boundingSphere,
    was = mesh.userData.seenFrom,
    off = Math.hypot(center.x - eye.x, center.y - eye.y);
  if (was && Math.hypot(was.x - eye.x, was.y - eye.y) < 150 + 0.35 * Math.max(0, off - radius)) return;
  mesh.userData.seenFrom = { x: eye.x, y: eye.y };
  const now = mesh.instanceMatrix.array,
    many = now.length / 16,
    away = new Float32Array(many).map((_, i) => (now[i * 16] - eye.x) ** 2 + (now[i * 16 + 1] - eye.y) ** 2),
    order = Array.from(away.keys()).sort((a, b) => away[a] - away[b]),
    old = now.slice();
  order.forEach((from, to) => now.set(old.subarray(from * 16, from * 16 + 16), to * 16));
  mesh.instanceMatrix.needsUpdate = true;
}

// ---- how one is drawn (gpu/programs-farwoods.js is its twin for WebGPU: change both together)

const VERT = `
  varying vec2 vOn; varying vec3 vWorld; varying vec4 vOwn; varying vec2 vTurn;
  flat varying vec4 vReach; flat varying vec4 vView;
  void main() {
    vec4 a = instanceMatrix[0], reach = instanceMatrix[1];
    vec3 foot = a.xyz; float off = distance(cameraPosition, foot.xyz);
    // (a tree of a stand is there while the stand's own picture is not. The stand grows up among them, then they sink away in it:
    // going tuft by tuft their tops were lattices before the sky. instanceMatrix[3] has where that stands)
    vec2 stand = instanceMatrix[3].zw; float gone = stand == vec2(0.0) ? 0.0 : smoothstep(${(COMES * FAR_WOODS.stand).toFixed(1)}, ${FAR_WOODS.stand.toFixed(1)}, distance(cameraPosition, vec3(foot.xy + stand, foot.z)));
    float come = reach.w > 0.0 ? smoothstep(${FADES} * reach.w, ${COMES} * reach.w, off) : 1.0;
    float there = come;
    if (reach.x > 150.0) { reach.xyz *= max(come, 0.01); come = 1.0; }
    reach.xyz *= max(1.0 - gone, 0.01);
    vec3 to = cameraPosition - foot - vec3(0.0, 0.0, 0.5 * (reach.y + reach.z)); float far = length(to); vec3 d = to / far;
    // from how high and from which side it is seen, in steps of its views
    float up = asin(clamp(d.z, -1.0, 1.0)), tilt = clamp((degrees(up) - ${VIEWS.low}.0) / ${VIEWS.step}.0, 0.0, ${VIEWS.tilts - 1}.0), turn = (atan(d.y, d.x) - a.w) / 6.2831853 * ${VIEWS.turns}.0;
    vView = vec4(tilt, mod(turn, ${VIEWS.turns}.0), instanceMatrix[3].x, instanceMatrix[3].y);
    vReach = vec4(reach.xyz, 0.0); vTurn = vec2(cos(a.w), sin(a.w)); vOwn = instanceMatrix[2];
    // it stands across the look at it, as far up and down as any of its views goes
    vec3 side = normalize(vec3(-d.y, d.x, 0.0001)), rise = cross(d, side);
    float level = cos(max(up, 0.0)), steep = sin(max(up, 0.0)) + 0.2;
    vOn = vec2(position.x * 2.0 * reach.x, mix(min(0.0, reach.y) - reach.x * steep, reach.z * min(1.0, level + 0.1) + reach.x * steep, position.y + 0.5));
    vWorld = foot + side * vOn.x + rise * vOn.y;
    // (its foremost leaves are before its trunk: it is drawn that much nearer to the eye, and as much smaller. It comes from as far
    // behind its model, through it: tuft by tuft each hole in it was a dark fleck on the leaves)
    vec3 at = vWorld + (cameraPosition - vWorld) * min(0.4, 0.8 * reach.x / far) * (2.0 * come - 1.0);
    gl_Position = there > 0.0 && gone < 1.0 ? projectionMatrix * viewMatrix * vec4(at, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  }`;
const FRAG = `
  precision highp sampler2DArray;
  uniform sampler2DArray colors, ways; uniform vec4 look; uniform vec3 diffuse, emissive, hazeSun;
  uniform vec3 sunDir, sunColor, fillColor, ambient, fogTint; uniform vec2 fogRange;
  uniform highp sampler2DShadow shadowMap; uniform mat4 shadowMatrix; uniform float shadowOn;
  varying vec2 vOn; varying vec3 vWorld; varying vec4 vOwn; varying vec2 vTurn;
  flat varying vec4 vReach; flat varying vec4 vView;
  ${ROOF_GLSL}
  ${SHADE_GLSL}
  ${SUNLIT}
  ${TUFTS}
  // What the view numbered one (how high, from which side) shows here, so much of it, on top of what the others do.
  void viewed(vec2 one, float much, vec2 dx, vec2 dy, inout vec4 t, inout vec4 way) {
    if (much <= 0.0) return;
    float up = radians(${VIEWS.low}.0 + ${VIEWS.step}.0 * one.x), low = vReach.y * cos(up) - vReach.x * sin(up), high = vReach.z * cos(up) + vReach.x * sin(up);
    vec2 on = vec2(vOn.x / vReach.x * 0.5 + 0.5, (vOn.y - low) / (high - low)), views = vec2(${VIEWS.turns}.0, ${VIEWS.tilts}.0), size = vec2(0.5 / vReach.x, -1.0 / (high - low)) / views;
    if (min(on.x, on.y) < ${EDGE} || max(on.x, on.y) > ${1 - EDGE}) return;
    // (its picture is drawn nearer to the eye than it stands: what of its trunk is in the ground would hang before it as a dark peg)
    if (vOn.y < -vReach.z * (0.02 + 0.06 * sin(up))) return;
    vec3 at = vec3((vec2(mod(one.y, views.x), views.y - 1.0 - one.x) + vec2(on.x, 1.0 - on.y)) / views, vView.z);
    vec4 c = textureGrad(colors, at, dx * size, dy * size);
    much *= c.a;
    if (much <= 0.0) return;
    t += vec4(c.rgb, 1.0) * much; way += textureGrad(ways, at, dx * size, dy * size) * much;
  }
  void main() {
    // (from one view to the next they are mixed, and only what one of the two alone has goes tuft by tuft: with all of it by tufts
    // a tree near by was light and dark in spots, as if one saw through it)
    vec2 m = smoothstep(0.38, 0.62, fract(vView.xy)), one = floor(vView.xy), dx = dFdx(vOn), dy = dFdy(vOn);
    vec4 t = vec4(0.0), way = vec4(0.0);
    viewed(one, (1.0 - m.x) * (1.0 - m.y), dx, dy, t, way); viewed(one + vec2(1.0, 0.0), m.x * (1.0 - m.y), dx, dy, t, way);
    viewed(one + vec2(0.0, 1.0), (1.0 - m.x) * m.y, dx, dy, t, way); viewed(one + 1.0, m.x * m.y, dx, dy, t, way);
    vec2 two = 4.0 * m * (1.0 - m); float both = min(1.0, 3.0 * max(two.x, two.y));
    if (t.a < (both > 0.0 ? mix(0.5, 0.06 + 0.88 * tufts(vec3(vOn.x, 17.0, vOn.y)), both) : 0.5)) discard;
    way /= t.a; t.rgb /= t.a;
    vec3 n = way.xyz * 2.0 - 1.0; n = normalize(vec3(n.x * vTurn.x - n.y * vTurn.y, n.x * vTurn.y + n.y * vTurn.x, n.z));
    float far = distance(cameraPosition, vWorld), leaf = smoothstep(0.42, 0.58, way.a); vec3 v = (vWorld - cameraPosition) / far;
    vec4 vLeaf = vec4(1.0, mix(1.0, clamp((way.a - 0.6) / 0.4, 0.0, 1.0), leaf), 0.0, leaf), own = vOwn;
    float over0 = max(0.0, vOn.y);
    {
      vec4 vOwn = vec4(own.yzw, over0);
      // (a crown has a light of its own: sfcrown.js)
      if (vView.w > 0.5 && vView.w < 1.5 && leaf > 0.5) {
        float s = dot(n, sunDir), up1 = n.z, lit = clamp(1.3 * (0.72 * vLeaf.y + 0.42 * s), 0.0, 1.0) * sunlit(vWorld + n * 2.0 + sunDir * vReach.x, vOwn.w);
        vec3 soft = (ambient + fillColor * max(0.0, 0.25 + 0.5 * up1 + 0.3125 * (1.5 * up1 * up1 - 0.5))) * (0.22 + 1.05 * vLeaf.y);
        float through = pow(max(dot(v, sunDir), 0.0), 4.0) * 0.8;
        vec3 c = t.rgb * vOwn.rgb * (soft + sunColor * lit * (max(0.0, (s + 0.25) / 1.25) + through * vec3(1.0, 1.1, 0.5)));
        float clear = fogRange.y > 0.0 ? clamp((fogRange.y - far) / max(1.0, fogRange.y - fogRange.x), 0.0, 1.0) : 1.0;
        vec2 to = vWorld.xy - cameraPosition.xy; float side = clamp(dot(to, sunDir.xy) / max(length(to) * length(sunDir.xy), 0.0001), 0.0, 1.0);
        gl_FragColor = vec4(mix(fogTint + hazeSun * side * side * side, c, clear), 1.0);
        return;
      }
      // (one of ours: what lies light in its crown and faces the sun has it, as its model has; less is seen of that toward the sun)
      float vLit = vView.w > 1.5 ? clamp((1.24 - 0.24 * dot(v, sunDir)) * (0.6 * vLeaf.y + 0.42 * dot(n, sunDir)), 0.0, 1.0) : 1.0;
      vec3 lamp = vec3(0.0);
      ${PLANT_LIGHT}
    }
  }`;

function farLook(colors, ways) {
  const { sunDir, sunColor, fillColor, ambient, fogTint, fogRange, shadowMap, shadowMatrix, shadowOn, cloudMap, cloudAt } = lighting;
  return new THREE.ShaderMaterial({
    name: 'sfFarWoods',
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      colors: { value: colors },
      ways: { value: ways },
      // (as sflandplant.js plantLook has them: a tree, whose colors are light enough already)
      look: { value: new THREE.Vector4(0.5, 1, 0.4, 1) },
      diffuse: { value: new THREE.Color(1, 1, 1) },
      emissive: { value: new THREE.Color(0, 0, 0) },
      hazeSun,
      ...ROOF,
      ...{ sunDir, sunColor, fillColor, ambient, fogTint, fogRange, shadowMap, shadowMatrix, shadowOn, cloudMap, cloudAt }
    }
  });
}


