// What a Starfighter battle over a land map looks like (sfland.js has the ground itself): the ground's mesh, its water,
// sky, light and haze, and the map's trees, rocks and other props. The ground is drawn with a
// material of its own (sflandtex.js), whose textures go by place in the world, as the land game's do.
import { stays } from './sfstays.js';
import * as THREE from 'three';
import { folkView } from './sflandfolk.js';
import { ventView } from './sflandvents.js';
import { berthView } from './sflandberths.js';
import { buildModel, dropModels, lightenModels, lighting, loadModel } from '../model.js';
import { lampsInside, markInside, onlyInside } from './sflandinside.js';
import { gfx } from '../gfx.js';
import { dropOurs } from '../vfs.js';
import { buildWater, drawSky } from './terrain.js';
import { deepSeen } from './sflandmade.js';
import { smallMapOf } from './sfsmallmap.js';
import { lightLamps } from './citylamps.js';
import { setDepths, setMist } from './grounddepths.js';
import { isBrook, noise } from './sfland.js';
import { Arrivals, RAID, arrivalSight, drawnTo } from './sflandraid.js';
import { handOf, lengthOf } from './sflandhand.js';
import { LandKick, kickHits } from './sflandkick.js';
import { WaterWake } from './sfwaterwake.js';
import { LandShadows, SunShadows } from './sflandshadow.js';
import { LandDress } from './sflanddress.js';
import { layFloors, shadeThings } from './sflandfloor.js';
import { isBit, isKit, isMade, plainerFiles } from './sflandthings.js';
import { isTower } from './sflandcity.js';
import { CityCrowd } from './sflandcrowd.js';
import { LandFight } from './sflandfight.js';
import { drawOnce } from './sfwarm.js';
import { landWater } from './sflandwater.js';
import { brookKind, brookTick, shaftLight } from './sflandbrook.js';
import { bloomsOf, cardsOf, grassOf, groundUnder, hangOf, meanOf, snowOf, tuftsOf } from './sflandtufts.js';
import { farWoods } from './sffarwoods.js';
import { PLANT, isDrawn } from './sflandthings.js';
import { landGlow, lightOf, lightTop } from './sflandglow.js';
import { undergrowth } from './sflandunder.js';
import { forgetSmalls, hazeSun, landGround, lieOf } from './sflandtex.js';
import { crownKind, crownPlant, crownSize, crownTint, keepAt } from './sfcrown.js';
import { HEAVY, SWAP, SWAPS, SWAY, Sway, SMALL, THIN, plantOf, reaches, swapAt } from './sflandplant.js';
import { landSky } from './sflandsky.js';
import { footShade, hollows, skyLight } from './sflandlight.js';
import { layRoof, noRoof } from './sflandroof.js';
import { Leaves } from './sflandleaf.js';
import { LandShine } from './sflandshine.js';
import { LandAir } from './sfair.js';
import { overcast, weatherEnv } from './sfweatherview.js';
import { airNow, layAir } from './sfatmosphere.js';
import { LandHaze } from './sfhaze.js';
import { LAND, stepWeather } from './sflandstate.js';
import { landCarpet } from './sfcarpet.js';
import { groundLookOf } from './sfgroundlooks.js';
import { LandClouds, cloudiness } from './sfclouds.js';
import { ClearView, ownCraft } from './sflandcam.js';
import { ownBase } from './sflandbase.js';
import { landModelOf } from './sfland.js';
import { sideColor, wornPiece } from './sflandworn.js';
import { uncolorized } from './teamcolor.js';

// How far off the pieces of a map of our own are drawn: from outside it one sees right over it to its other side (at 14,000
// its far corner went, and the empty place stood in the haze as a black slab).
const ALL_FAR = 40000;
const DEG = Math.PI / 180;
const CHUNK = 32; // (grid cells to a side of one piece of the ground)
// Props are drawn out to a distance by how tall they are.
const SEEN = [
  [12, 2200],
  [40, 5200],
  [1e9, 12000]
];
// The same for what sflandunder.js added, which thins out evenly on the way there.
const MORE_SEEN = [
  [12, 1700],
  [1e9, 2600]
];
// How much wider the shadows of clouds lie than in the land game, where they are seen from close by: they would repeat.
const CLOUDS = 7;
// How far off a city's towers are drawn whole.
const PLAIN = 3400;
// On a remake: how wide the pieces are that its woods are drawn in, and from how far off with their plainer trees.
const NEAR_TILE = 800;
// (units the eye goes between two looks at a tile in sight)
const REST = 30;
// The near plane of a camera over the land that is no craft's (units): right over the ground, where a craft's chase view has
// about the same, and from up high, where the far ground would flicker with one so near.
const CLOSE = [1.55, 20];
// How far off things are still seen in water.
const MIRRORED = 3400;

function groundMesh(land, material, slot, under) {
  const t = land.source.terrain,
    { axisX, axisY, nx, ny, h, cellAt } = land.grid,
    group = new THREE.Group();
  const cell = new Int32Array(nx * ny),
    // (which part of its picture each place has, how thick its fine detail lies, and the
    // slow change of light over the land: sflandtex.js)
    part = new Float32Array(nx * ny),
    thick = new Float32Array(nx * ny),
    slow = new Float32Array(nx * ny),
    nor = new Float32Array(nx * ny * 3);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i,
        i0 = Math.max(0, i - 1),
        i1 = Math.min(nx - 1, i + 1),
        j0 = Math.max(0, j - 1),
        j1 = Math.min(ny - 1, j + 1),
        gx = -(h[j * nx + i1] - h[j * nx + i0]) / (axisX[i1] - axisX[i0]),
        gy = -(h[j1 * nx + i] - h[j0 * nx + i]) / (axisY[j1] - axisY[j0]),
        l = Math.hypot(gx, gy, 1);
      nor[k * 3] = gx / l;
      nor[k * 3 + 1] = gy / l;
      nor[k * 3 + 2] = 1 / l;
      // (the borders between textures wander a little, or they would run along the grid)
      const x = axisX[i],
        y = axisY[j];
      [part[k], thick[k], slow[k]] = lieOf(x, y);
      cell[k] = cellAt(x + 26 * noise(x / 90, y / 90), y + 26 * noise(x / 90 + 40, y / 90));
    }
  const open = hollows(h, nx, ny, axisX[(nx >> 1) + 1] - axisX[nx >> 1], (i, j) => under.lightOf(cell[j * nx + i]));
  const has = c => slot.has(t.layerIndex[c]);
  for (let cj = 0; cj < ny - 1; cj += CHUNK)
    for (let ci = 0; ci < nx - 1; ci += CHUNK) {
      const w = Math.min(CHUNK, nx - 1 - ci),
        d = Math.min(CHUNK, ny - 1 - cj),
        quads = w * d,
        pos = new Float32Array(quads * 12),
        nrm = new Float32Array(quads * 12),
        lay = new Float32Array(quads * 16),
        cor = new Float32Array(quads * 8),
        shd = new Float32Array(quads * 16),
        idx = new Uint16Array(quads * 6);
      let v = 0,
        q = 0;
      for (let j = cj; j < cj + d; j++)
        for (let i = ci; i < ci + w; i++) {
          const a = j * nx + i,
            ks = [a, a + 1, a + nx, a + nx + 1],
            any = ks.map(k => cell[k]).find(has),
            L = ks.map(k => slot.get(t.layerIndex[has(cell[k]) ? cell[k] : any]) ?? 0);
          for (let c = 0; c < 4; c++) {
            const k = ks[c],
              o = v + c;
            pos[o * 3] = axisX[i + (c & 1)];
            pos[o * 3 + 1] = axisY[j + (c >> 1)];
            pos[o * 3 + 2] = h[k];
            nrm[o * 3] = nor[k * 3];
            nrm[o * 3 + 1] = nor[k * 3 + 1];
            nrm[o * 3 + 2] = nor[k * 3 + 2];
            lay.set(L, o * 4);
            cor[o * 2] = c & 1;
            cor[o * 2 + 1] = c >> 1;
            shd[o * 4] = Math.min(1, t.shade[cell[k]] / 254) * open[k];
            shd[o * 4 + 1] = part[k];
            shd[o * 4 + 2] = thick[k];
            shd[o * 4 + 3] = slow[k];
          }
          // (the two triangles sfland.js heightAt reads)
          idx.set([v, v + 1, v + 3, v, v + 3, v + 2], q);
          v += 4;
          q += 6;
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
      g.setAttribute('layers', new THREE.BufferAttribute(lay, 4));
      g.setAttribute('corner', new THREE.BufferAttribute(cor, 2));
      g.setAttribute('shade', new THREE.BufferAttribute(shd, 4));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, material);
      m.matrixAutoUpdate = false;
      group.add(m);
    }
  return { group, open };
}

// The water, lava or ice, made by the land game's builder over a coarser copy of the ground (it knows only a map's own
// 20-unit cells).
async function waterOf(land) {
  const src = land.source.terrain;
  if (land.water === null) return null;
  const n = 257,
    reach = Math.max(land.outX, land.outY) + 9000,
    step = (2 * reach) / (n - 1),
    heights = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = land.heightAt(-reach + i * step, -reach + j * step);
  const t = { size: n, heights, water: { ...src.water, level: land.water, fade: (src.water.fade || 10) * 2 } };
  const water = await buildWater(t);
  if (!water) return null;
  // (then over the ground's own triangles, so it meets the shore just where they do)
  const { axisX, axisY, nx, ny, h } = land.grid,
    quads = [];
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i;
      if (Math.min(h[a], h[a + 1], h[a + nx], h[a + nx + 1]) < land.water) quads.push(a);
    }
  const pos = new Float32Array(quads.length * 18),
    depth = new Float32Array(quads.length * 6);
  quads.forEach((a, q) =>
    [a, a + 1, a + nx + 1, a, a + nx + 1, a + nx].forEach((k, c) => {
      const v = q * 6 + c;
      pos[v * 3] = axisX[k % nx];
      pos[v * 3 + 1] = axisY[(k / nx) | 0];
      pos[v * 3 + 2] = land.water;
      depth[v] = land.water - h[k];
    })
  );
  const seen = new Set();
  water.traverse(o => {
    if (!o.geometry || seen.has(o.geometry)) return;
    seen.add(o.geometry);
    o.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    o.geometry.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
    o.geometry.computeBoundingBox();
    o.geometry.computeBoundingSphere();
  });
  return water;
}

// The triangles of geometry `g` that are left when all its corners in one of `n` steps along each side of its box are one
// corner: a building's shape, with a fraction of its triangles, for far off.
function simpler(g, n = [4, 4, 9]) {
  const p = g.attributes.position,
    b = g.boundingBox,
    lo = b.min.toArray(),
    size = b.max.clone().sub(b.min).toArray().map(v => v || 1),
    first = new Map(),
    seen = new Set(),
    out = [];
  const at = i => {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].reduce((s, v, a) => s * 32 + Math.round(((v - lo[a]) / size[a]) * n[a]), 0);
    if (!first.has(k)) first.set(k, i);
    return first.get(k);
  };
  for (let i = 0, m = g.index?.count ?? p.count; i < m; i += 3) {
    const t = [0, 1, 2].map(k => at(g.index ? g.index.getX(i + k) : i + k)),
      key = [...t].sort((x, y) => x - y).join();
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2] || seen.has(key)) continue;
    seen.add(key);
    out.push(...t);
  }
  return new THREE.BufferAttribute(new Uint16Array(out), 1);
}

// The index of `g` with every other of its pieces (what hangs together by its corners) left out.
function halved(g) {
  const n = g.index.count,
    up = new Uint32Array(g.attributes.position.count).map((_, i) => i),
    of = i => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    },
    kept = new Map(),
    out = [];
  for (let i = 0; i < n; i += 3) for (const k of [1, 2]) up[of(g.index.getX(i + k))] = of(g.index.getX(i));
  for (let i = 0; i < n; i += 3) {
    const q = of(g.index.getX(i));
    if (!kept.has(q)) kept.set(q, kept.size % 2 === 0);
    if (kept.get(q)) out.push(g.index.getX(i), g.index.getX(i + 1), g.index.getX(i + 2));
  }
  return new THREE.BufferAttribute(new Uint32Array(out), 1);
}

// The parts of model `inst` that are drawn (not those its file hides, such as the box round each of Remake 5.0's trees, nor
// the scaffold a building goes up in, which some mods leave in the ground).
function partsOf(inst) {
  const out = [];
  const walk = o => {
    if (o.userData.hiddenByDefault) return;
    if (o.isMesh && !Array.isArray(o.material) && o.visible !== false && !/COLLISION|SHADOW|STEALTH|GIRDER|MUZZLE.*FLASH/i.test(o.name || o.parent?.name || '')) out.push(o);
    o.children.forEach(walk);
  };
  walk(inst.root);
  return out;
}

// Whether a low plant drawn as `parts` is no more than a few large leaves: more of them on top of each other were one flat
// dark shape, so it stays as the game has it.
const fewOf = parts => parts.reduce((n, q) => n + (q.geometry.index?.count ?? q.geometry.attributes.position.count) / 3, 0) <= 16;

// The model files of `things` that are of a plant in flower.
async function inFlower(things) {
  const out = new Set(),
    files = new Set(things.filter(o => PLANT.test(o.type.name + o.file)).map(o => o.file));
  await Promise.all(
    [...files].map(async file => {
      const inst = await loadModel(file).catch(() => null),
        drawn = inst?.model.meshes.flatMap(m => m.subs).map(s => s.material?.params?.BaseTexture) || [];
      if ((await Promise.all(drawn.filter(Boolean).map(n => bloomsOf(n, true)))).some(Boolean)) out.add(file);
    })
  );
  return out;
}

// What throws a shadow and is never seen itself.
const SOLID = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
// A clump of grass cards wider than this lies over ground that no one bend follows (units).
const WIDE = 400;
const LOW = /fern|bush|weed|cattail/i,
  _grown = new THREE.Vector3();
// All that stands on the ground (sflandthings.js), or `things` of it. Each kind's pieces in one tile of the map, `TILE`
// wide, are drawn as one, as far as `reach` or else by how tall they are. `more`: they are what sflandunder.js added, stones
// too, and throw no shadow. `ours`: the models are our own (sfremake.js), whose trees are drawn as they are.
export async function propsOf(land, leaves, under, things = land.things.list, TILE = 1600, reach = 0, more = false, ours = false) {
  const plain = reach > 0;
  const group = new THREE.Group(),
    tiles = new Map(),
    m = new THREE.Matrix4(),
    models = new Map(),
    kinds = new Map(),
    heavy = new Map(),
    leafy = new Map(), // (the mean colour of a low plant's picture)
    halves = new Map(), // (of those, for their shadows)
    grassy = new Set(),
    few = new Set(),
    hangs = new Map(), // (how far its foot is off the ground: hangOf)
    // (by shape and picture: the game's flowers and its grass are often the same cards)
    tufts = new Map(),
    pictureIn = o => o.material.uniforms?.map?.value || null,
    tuftOf = o => tufts.get(o.geometry)?.get(pictureIn(o)),
    snow = snowOf(land),
    // (whether a model is nothing but grass cards, with a flower's picture)
    flowers = async inst => {
      const drawn = inst.model.meshes.flatMap(m => m.subs).map(s => s.material);
      if (!drawn.length || drawn.some(d => !/grass/i.test(d?.shader || ''))) return false;
      return (await Promise.all(drawn.map(d => bloomsOf(d.params?.BaseTexture)))).some(Boolean);
    };
  // (what stands about the raid's base is as worn as its buildings: sflandworn.js)
  const side = land.standing?.[0]?.faction,
    about = new Map(
      side && !ownBase(side)?.grown
        ? [...(land.base || []), ...(land.stores || [])].map(b => [landModelOf(b.type, land.source), b.type])
        : []
    ),
    worn = {
      soil: (land.soil ||= { value: new THREE.Color(0.3, 0.27, 0.22) }),
      wet: land.weather?.kind === 'rain' ? 1 : 0,
      mark: sideColor(side)
    };
  const ribs = land.opts.made ? onlyInside(land, things) : new Map();
  for (const o of things) {
    if (!models.has(o.file)) {
      const whole = await loadModel(o.file).catch(() => null),
        posed = land.made?.posed?.get(o.type.name);
      models.set(o.file, posed ? buildModel(posed) : whole);
      // (its tunnels are part of the ground's own pieces, which stand once each)
      if (whole && land.opts.made && /^SF_CO_CUT/i.test(o.file)) markInside(land, whole, o.m);
      if (whole && ribs.has(o.file)) markInside(land, whole, ribs.get(o.file), true);
    }
    const inst = models.get(o.file);
    if (!inst) continue;
    // (a whole clump of trees in one model, hundreds of which stand in a wood: in smaller tiles, or far more were drawn than
    // are in sight)
    if (!kinds.has(o.file)) heavy.set(o.file, partsOf(inst).reduce((n, q) => n + (q.geometry.index?.count || 0) / 3, 0) > HEAVY);
    if (!kinds.has(o.file)) kinds.set(o.file, { plant: more || (!o.type.str('SF_Still') && PLANT.test(o.type.name + o.file)), stone: more && !PLANT.test(o.type.name + o.file), tree: /(?<!s)tree|palm|maple|(?<!s)pine|canopy|bamboo/i.test(o.type.name + o.file) });
    if (!(await isDrawn(o, () => flowers(inst), snow))) continue;
    const wide = heavy.get(o.file) && !reach && !ours && !isKit(o) && !isBit(o) ? TILE / 2 : TILE,
      ix = Math.floor(o.x / wide),
      iy = Math.floor(o.y / wide),
      key = `${o.file}|${ix}|${iy}`;
    let t = tiles.get(key);
    if (!t) tiles.set(key, (t = { inst, file: o.file, type: o.type, kindName: o.type.name, tower: isTower(o.type), ...kinds.get(o.file), wide, at: [], x: (ix + 0.5) * wide, y: (iy + 0.5) * wide, tall: 0, scale: 0 }));
    t.scale = Math.max(t.scale, o.scale);
    const at = new THREE.Matrix4().fromArray(o.m);
    const kind = kinds.get(o.file),
      low = LOW.test(o.type.name + o.file) && !o.solid;
    if (!more && kind.plant && !kind.tree && !hangs.has(o.file)) {
      inst.root.updateMatrixWorld(true);
      const name = inst.model.meshes.flatMap(m => m.subs).map(s => s.material?.params?.BaseTexture).find(Boolean),
        parts = partsOf(inst);
      // (one that stands on roots of its own is let in as far as they are thin: it stood on their tips)
      const own = parts.filter(q => !q.material.transparent).map(q => new THREE.Box3().setFromObject(q));
      // (grass stands as the game has it)
      if (low && parts.length && fewOf(parts)) few.add(o.file), grassy.add(o.file);
      if (parts.length && parts.every(q => q.geometry.boundingBox || (q.geometry.computeBoundingBox(), 1)) && parts.every(q => cardsOf(q.geometry))) grassy.add(o.file);
      hangs.set(o.file, grassy.has(o.file) ? 0 : low ? (name ? await hangOf(parts, name) : 0) : own.length ? Math.min(6, 0.045 * (Math.max(...own.map(b => b.max.z)) - Math.min(...own.map(b => b.min.z)))) : 0);
    }
    // (low plants, which are not solid, of all sizes)
    // (and a little in the ground: bushes stood on the tips of their lowest leaves)
    const grown = !more && low && !grassy.has(o.file) ? (land.made?.wood ? 1 + 0.75 * noise(o.x * 0.37 + 5, o.y * 0.37) : 1 + 0.3 * noise(o.x * 0.37 + 5, o.y * 0.37)) : 1;
    if (grown > 1 || land.made?.wood) at.scale(_grown.setScalar(grown));
    if (!more) at.elements[14] -= (low && (few.has(o.file) || !grassy.has(o.file)) ? 0.9 : 0) + (hangs.get(o.file) || 0) * o.scale * grown;
    t.at.push(at);
  }
  if (land.opts.made) lampsInside(land);
  // the grass and bushes in them, as they are for eyes that go past (sflandtufts.js)
  const plants = new Map();
  if (!plain)
    for (const [file, inst] of models) {
      const meshes = [];
      inst?.root.traverse(o => o.isMesh && !Array.isArray(o.material) && o.material.transparent && !o.material.userData.additive && meshes.push(o));
      for (const o of meshes) {
        if (tuftOf(o)) continue;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const picture = pictureIn(o),
          name = inst.model.meshes.flatMap(m => m.subs).map(s => s.material?.params?.BaseTexture).find(Boolean),
          geo = picture && name && cardsOf(o.geometry);
        if (!tufts.has(o.geometry)) tufts.set(o.geometry, new Map());
        tufts.get(o.geometry).set(picture, geo ? { geo, material: await grassOf(name, picture) } : { geo: tuftsOf(o.geometry), material: leaves.of(o.material) });
      }
      const kind = kinds.get(file);
      if (!inst || !kind.plant || few.has(file) || meshes.some(o => tuftOf(o)?.geo?.attributes.leaf)) continue;
      inst.root.updateMatrixWorld(true);
      const parts = partsOf(inst).filter(o => o.material.uniforms?.map?.value?.isTexture && !o.material.userData.additive);
      const whole = parts.length && parts.length === partsOf(inst).length,
        crown = whole && !ours && crownKind(inst.model.meshes.map(m => m.name).join() + file);
      if (whole) plants.set(file, (crown && (await crownPlant(parts, crown))) || (await plantOf(parts, kind.tree, ours && kind.tree)));
      // (ours are made for the ground they stand on)
      const picture = !ours && !kind.tree && plants.has(file) && inst.model.meshes.flatMap(m => m.subs).map(s => s.material?.params?.BaseTexture).find(Boolean);
      if (picture) leafy.set(file, await meanOf(picture));
    }
  let count = 0,
    tris = 0;
  const list = [];
  for (const t of tiles.values()) {
    t.inst.root.updateMatrixWorld(true);
    t.meshes = [];
    // (a plant as it is seen, and its model's own for its shadow)
    const plant = (t.plantOf = plants.get(t.file));
    // (each is gone, sunk into the ground, before its tile is: some sooner than others)
    const seen = new THREE.InstancedBufferAttribute(new Float32Array(t.at.length), 1);
    if (plant) {
      t.shade = [];
      if (plant.shade)
        for (const w of t.at) {
          const [wide, high] = crownSize(w.elements[12], w.elements[13]);
          w.scale(new THREE.Vector3(wide, wide, high));
        }
      const own = new THREE.InstancedBufferAttribute(new Float32Array(t.at.flatMap(w => plant.shade ? crownTint(w.elements[12], w.elements[13], w.elements[14]) : shadeOf(w.elements[12], w.elements[13], !t.tree && !t.stone && leafy.get(t.file), under, t.tree ? Math.max(...plant.map(p => p.light)) : 0, Math.max(...plant.map(p => p.gain)), land.made?.wood && !t.stone))), 4);
      for (const { geo, material, cut, gain, own: first, crown, half, far } of plant) {
        const g = new THREE.BufferGeometry();
        for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
        g.setIndex(geo.index);
        g.setAttribute('own', own);
        g.setAttribute('seen', seen);
        // (as far as the wind may move it)
        g.boundingBox = geo.boundingBox.clone().expandByScalar(4);
        const im = new THREE.InstancedMesh(g, crown ? leaves.crown(material, half) : leaves.look(material, cut, gain, t.stone ? null : t.tree), t.at.length);
        reaches(im.material, geo);
        t.at.forEach((w, i) => im.setMatrixAt(i, w));
        // (all its parts stand in the same places: one list of them, put in order by nearestFirst)
        if (t.lists) im.instanceMatrix = t.lists[0];
        else t.lists = [im.instanceMatrix, own, seen];
        stays(im).computeBoundingSphere();
        im.matrixAutoUpdate = false;
        im.visible = false;
        im.userData.plant = true;
        im.userData.first = first;
        if (far) (im.userData.far = far), g.setDrawRange(0, far.from);
        if (crown) im.userData.crown = crown;
        t.tall = Math.max(t.tall, (geo.boundingBox.max.z - geo.boundingBox.min.z) * t.scale);
        group.add(im);
        t.meshes.push(im);
        count++;
        tris += ((far?.from ?? g.index.count) / 3) * t.at.length;
      }
    }
    if (plant?.shade) {
      const im = new THREE.InstancedMesh(plant.shade, SOLID, t.at.length);
      im.instanceMatrix = t.lists[0];
      stays(im).computeBoundingSphere();
      t.shade.push(im);
    }
    for (const o of plant && (more || plant.shade) ? [] : partsOf(t.inst)) {
      // (`unlit`: lamps whose beam of light looks solid by day)
      if (o.material.userData.additive && land.opts.unlit?.test(t.file)) continue;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const cards = tuftOf(o)?.geo,
        // (a clump as wide as a hill, plant by plant on the ground: all of the tile's as one)
        laid = cards?.attributes.leaf && (cards.boundingBox.max.x - cards.boundingBox.min.x) * t.scale > WIDE ? laidOut(land, cards, t.at.map(w => new THREE.Matrix4().multiplyMatrices(w, o.matrixWorld))) : null,
        tuft = laid || cards,
        from = tuft || o.geometry,
        g = new THREE.BufferGeometry(),
        stands = laid ? [new THREE.Matrix4()] : t.at;
      // (the model materials read a tint for each piece: none)
      for (const k in from.attributes) g.setAttribute(k, from.attributes[k]);
      if (plant && !ours && heavy.get(t.file) && !halves.has(from)) halves.set(from, halved(from));
      g.setIndex(plain ? simpler(from) : halves.get(from) || from.index);
      if (!g.index?.count && plain) continue;
      if (!plain && !tuft && !halves.has(from)) for (const p of o.geometry.groups) g.addGroup(p.start, p.count, p.materialIndex);
      g.boundingBox = from.boundingBox;
      const tint = new Float32Array(stands.length * 4);
      // (a glowing plant's lights are not all as bright as the next one's)
      if (land.opts.glow && o.material.userData.additive) stands.forEach((w, i) => tint.set([...Array(3).fill(0.3 + 0.55 * (0.5 + 0.5 * noise(w.elements[12] / 37, w.elements[13] / 37))), -1], i * 4));
      g.setAttribute('instanceTint', new THREE.InstancedBufferAttribute(tint, 4));
      if (tuft?.attributes.leaf) g.setAttribute('seen', seen);
      if (tuft?.attributes.leaf) g.setAttribute('slope', new THREE.InstancedBufferAttribute(new Float32Array(stands.flatMap(w => laid ? [0, 0] : slopeUnder(land, w.elements, from.boundingBox))), 2));
      if (tuft?.attributes.leaf) g.setAttribute('bend', new THREE.InstancedBufferAttribute(new Float32Array(stands.flatMap(w => laid ? [0, 0, 0, 0] : bendUnder(land, w.elements, from.boundingBox))), 4));
      if (tuft?.attributes.leaf) g.setAttribute('ground', new THREE.InstancedBufferAttribute(new Float32Array((laid ? t.at.slice(0, 1) : t.at).flatMap(w => under.plain(w.elements[12], w.elements[13]))), 4));
      const own = t.plant ? leaves.of(o.material) : land.made?.brook && isBrook(t.file) ? leaves.brook(o.material, brookKind(t.file)) : about.has(t.file) ? wornPiece(o.material, about.get(t.file), { ...worn, scheme: uncolorized(about.get(t.file), side), tall: o.geometry.boundingBox.max.z * t.scale }) : o.material,
        im = new THREE.InstancedMesh(g, tuft ? tuftOf(o).material : own, stands.length);
      // (a stream's mouth lies on the lake, which is drawn at 1 and 1.1)
      if (land.made?.brook && /_WATER_MOUTH/i.test(t.file)) im.renderOrder = 1.2;
      t.tall = Math.max(t.tall, (o.geometry.boundingBox.max.z - o.geometry.boundingBox.min.z) * t.scale);
      stands.forEach((w, i) => im.setMatrixAt(i, laid ? w : m.multiplyMatrices(w, o.matrixWorld)));
      stays(im).computeBoundingSphere();
      im.matrixAutoUpdate = false;
      im.visible = false;
      im.userData.tuft = !!tuft;
      if (plant) {
        t.shade.push(im);
        continue;
      }
      group.add(im);
      t.meshes.push(im);
      count++;
      tris += ((g.index?.count || o.geometry.attributes.position.count) / 3) * t.at.length;
    }
    t.far = reach || (more ? MORE_SEEN : SEEN).find(([tall]) => t.tall < tall)[1];
    const least = more ? 0.3 : 0.7;
    t.at.forEach((w, i) => (seen.array[i] = t.far * (least + (1 - least) * Math.abs((w.elements[12] * 0.7549 + w.elements[13] * 0.5698) % 1))));
    list.push(t);
  }
  group.userData.tiles = list;
  // (all of it stands where its own lists say: nothing to work out again every frame for thousands of pieces)
  group.updateMatrixWorld = () => {};
  if (land.opts.glow)
    group.userData.lights = list.flatMap(t => {
      const color = lightOf(t.inst.model);
      return color ? t.at.map(w => ({ x: w.elements[12], y: w.elements[13], z: w.elements[14] + lightTop(t.inst.model) * w.elements[10], color, strength: 1 })) : [];
    });
  group.userData.counts = { draws: count, tris: Math.round(tris) };
  return group;
}

// What is solid of each tile of `group` (propsOf) and has no order of its own among itself, in a group of its own: the WebGPU
// renderer draws that as one, not thing by thing (renderer.js blockReady). (Not plants, whose places are put in order.)
function asBlocks(group) {
  for (const t of group.userData.tiles) {
    const some = t.lists ? [] : t.meshes.filter(o => o.instanceMatrix.gpuStays && !o.material.transparent && !o.userData.tuft && o.parent === group);
    if (some.length < 2) continue;
    const ball = new THREE.Sphere().makeEmpty();
    for (const o of some) ball.union(o.boundingSphere);
    t.block = new THREE.Group();
    t.block.gpuBlock = { version: 0, ball };
    t.block.visible = false;
    t.block.children = some;
    for (const o of some) o.parent = t.block;
  }
  const inside = new Set(group.userData.tiles.flatMap(t => t.block?.children || []));
  group.children = group.children.filter(o => !inside.has(o));
  group.add(...group.userData.tiles.map(t => t.block).filter(Boolean));
}

// The pieces of a map of our own that stand all over it, at any angle (isKit: a house, a stretch of a wall) go by blocks
// this wide.
const KIT_TILE = 400,
  // (its floor lies under this: on a level below the streets)
  BELOW = -600;

// The speeders of `traffic` (sflandtraffic.js), those within REACH of the eye (or as far off as their lane says, `far`).
// From DOT on they are drawn larger the farther they are, so they stay the same small dot.
const _seen = new THREE.Frustum(),
  _through = new THREE.Matrix4(),
  _round = new THREE.Sphere(),
  inSight = (x, y, z, r) => (_round.center.set(x, y, z), (_round.radius = r), _seen.intersectsSphere(_round));
async function trafficView(traffic) {
  const REACH = 3600,
    DOT = 3000,
    root = new THREE.Group(),
    kinds = [];
  for (let k = 0; k < 3; k++) {
    const inst = await loadModel(`SF_CO_SPEEDER${k}.ALO`),
      meshes = [];
    inst?.root.updateMatrixWorld(true);
    inst?.root.traverse(o => {
      if (!o.isMesh) return;
      const g = o.geometry.clone(),
        n = traffic.lanes.reduce((s, l) => s + l.cars.length, 0);
      g.setAttribute('instanceTint', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
      const im = new THREE.InstancedMesh(g, o.material, n);
      im.frustumCulled = false;
      root.add(im);
      meshes.push([im, o.matrixWorld.clone()]);
    });
    kinds.push(meshes);
  }
  const m = new THREE.Matrix4(),
    w = new THREE.Matrix4(),
    big = new THREE.Vector3(),
    at = {};
  let shown = null;
  return {
    root,
    frame(time, dt, eye, sees) {
      // (the battle's clock goes by its steps, thirty a second: drawn, they glide)
      shown = shown === null || Math.abs(time - shown) > 0.3 ? time : shown + dt + (time - shown) * Math.min(1, dt * 3);
      const n = [0, 0, 0];
      for (const l of traffic.lanes) {
        const reach = l.far || REACH;
        l.cars.forEach((c, k) => {
          traffic.place(l, k, shown, at);
          if (Math.abs(at.x - eye.x) > reach || Math.abs(at.y - eye.y) > reach) return;
          const grown = l.far ? Math.max(1, Math.hypot(at.x - eye.x, at.y - eye.y) / DOT) : 1;
          if (!sees(at.x, at.y, at.z, 60 * grown)) return;
          m.makeRotationZ(Math.atan2(at.s, at.c));
          if (l.far) m.scale(big.setScalar(grown));
          m.setPosition(at.x, at.y, at.z);
          for (const [im, own] of kinds[c.kind]) im.setMatrixAt(n[c.kind], w.multiplyMatrices(m, own));
          n[c.kind]++;
        });
      }
      kinds.forEach((meshes, k) => {
        for (const [im] of meshes) {
          im.count = n[k];
          im.instanceMatrix.needsUpdate = true;
        }
      });
    }
  };
}

// The cards `cards` (sflandtufts.js cardsOf) of the clumps that stand at the matrices `at`, each on the ground by itself.
function laidOut(land, cards, at) {
  const { position: P, leaf: L, uv: U } = cards.attributes,
    n = P.count,
    pos = new Float32Array(n * 3 * at.length),
    leaf = new Float32Array(n * 3 * at.length),
    uv = new Float32Array(n * 2 * at.length),
    idx = new Uint32Array(cards.index.count * at.length),
    p = new THREE.Vector3(),
    g = new THREE.BufferGeometry();
  at.forEach((w, k) => {
    const size = Math.hypot(w.elements[0], w.elements[1], w.elements[2]);
    for (let i = 0, v = k * n; i < n; i++, v++) {
      p.fromBufferAttribute(P, i).applyMatrix4(w);
      pos.set([p.x, p.y, land.heightAt(p.x, p.y) + 0.3 * size], v * 3);
      leaf.set([L.getX(i) * size, L.getY(i) * size, L.getZ(i)], v * 3);
      uv.set([U.getX(i), U.getY(i)], v * 2);
    }
    for (let i = 0; i < cards.index.count; i++) idx[k * cards.index.count + i] = k * n + cards.index.getX(i);
  });
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('leaf', new THREE.BufferAttribute(leaf, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingBox();
  g.boundingBox.expandByScalar(40);
  return g;
}

// How much steeper the ground under a clump of size `box` at the matrix `m` is than it stands itself: along x and y.
function slopeUnder(land, m, box) {
  const r = Math.max(15, 0.35 * Math.min(box.max.x - box.min.x, box.max.y - box.min.y) * Math.hypot(m[0], m[1], m[2])),
    [x, y] = [m[12], m[13]],
    up = Math.max(0.2, m[10]),
    // (no steeper than a hill is: a wall beside it is none of its own ground)
    held = v => Math.max(-1.2, Math.min(1.2, v));
  return [held((land.heightAt(x + r, y) - land.heightAt(x - r, y)) / (2 * r)) + m[8] / up, held((land.heightAt(x, y + r) - land.heightAt(x, y - r)) / (2 * r)) + m[9] / up];
}

// How the ground under it is bent, from the same: along x, along y and across both (none at a wall or a step); and how far
// it was let down so that no side of it hung in the air, which its cards, each on the ground by itself, have no need of.
function bendUnder(land, m, box) {
  const r = Math.max(15, 0.35 * Math.min(box.max.x - box.min.x, box.max.y - box.min.y) * Math.hypot(m[0], m[1], m[2])),
    h = (i, j) => land.heightAt(m[12] + i * r, m[13] + j * r),
    mid = 2 * h(0, 0),
    b = [(h(1, 0) + h(-1, 0) - mid) / (2 * r * r), (h(0, 1) + h(0, -1) - mid) / (2 * r * r), (h(1, 1) + h(-1, -1) - h(1, -1) - h(-1, 1)) / (4 * r * r)];
  return Math.max(...b.map(Math.abs)) * r > 0.1 ? [0, 0, 0, 0] : [...b, Math.max(0, Math.min(4, mid / 2 - m[14] - 0.2))];
}

// The greens of a wood of ours: here a stand of dark blue-green ones, there a fresh yellow one among them, and few alike.
function greens(x, y) {
  const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453,
    one = h - Math.floor(h),
    k = Math.max(0, Math.min(1, 0.5 + 0.55 * noise(x / 230 + 3, y / 230) + 0.75 * (one - 0.5))),
    light = 0.82 + 0.3 * ((one * 7.13) % 1);
  return [0.92 + 0.16 * k, 0.98 + 0.04 * k, 0.94 - 0.1 * k].map(v => v * light);
}

// What sets one plant at (x, y) apart from the next: [0 to 1, its colour (r, g, b, a share of its picture's)]. `mean`: a low
// plant's own mean colour, which is brought near to that of the ground it grows on: ferns in a bright green lay like
// plastic on dirt. `leaf`: how light a tree's leaves are: over far darker ground they are less so, or a wood looked lit from
// within (Far Isle's palms on its black-green grass). `gain`: how much lighter its leaves are drawn already.
function shadeOf(x, y, mean, under, leaf = 0, gain = 1, wood = false) {
  const a = 0.5 + 0.5 * noise(x * 0.31, y * 0.31),
    b = 0.5 + 0.5 * noise(y * 0.27 + 9, x * 0.27),
    own = wood ? greens(x, y) : [0.96 + 0.08 * a, 1, 0.95 + 0.06 * a].map(v => v * (0.92 + 0.16 * b));
  if (!mean && leaf) {
    // (by the darkest ground about it: at the edge of a wood one tree in two was lit)
    const dim = Math.min(1, (1.15 * under.darkest(x, y, 170)) / leaf) ** 0.9;
    // (dark leaves are left as they are)
    return [a, ...own.map(v => v * Math.max(Math.min(1, 0.2 / leaf), dim))];
  }
  if (!mean) return [a, ...own];
  const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2],
    g = under(x, y),
    ground = g.slice(0, 3).map(v => v * g[3]),
    l = Math.max(0.02, lum(mean)),
    // (no stronger in colour than this, and about as light as the ground)
    // (how far it is from grey: what has no colour gets none)
    spread = (Math.max(...mean) - Math.min(...mean)) / Math.max(...mean, 0.01),
    pale = Math.min(1, 0.46 / Math.max(0.01, spread)),
    // (light comes through its leaves, more than the ground has of it: a fern in the sun was nearly white)
    light = (0.82 * Math.min(1.1, Math.max(0.7 * lum(ground), Math.min(lum(ground), l)) / l)) / gain,
    k = 0.7 + 0.35 * b;
  return [a, ...mean.map((v, i) => Math.max(0.1, Math.min(2.5, (((l + (v - l) * pale) * light * 0.7 + (ground[i] * 0.25) / gain) * k * (i ? 1 : 1 + (0.3 * a - 0.1) * Math.min(1, 6 * spread))) / Math.max(0.03, v))))];
}

// Puts the plants of tile `t` in order, the nearest to (x, y) first: in a dense wood each dot was worked out many times over.
// How far the eye can go, any way it likes, before tile `t` of propsOf, `d` off now, has to be looked at again: until it comes
// into sight or leaves it; and one in sight by its steps (its place in the order, its leaves), which need not be to the unit.
function restOf(t, d, up, on, own, hidden) {
  const to = own ? t.far : Math.min(t.far, hidden),
    off = own ? d : Math.hypot(Math.max(0, d), up),
    near = t.near ?? -Infinity;
  if (on) return Math.min(REST, to - off, d - near);
  return Math.max(off - to, near - d);
}

function nearestFirst(t, x, y) {
  const at = t.lists[0].array,
    n = at.length / 16,
    far = new Float32Array(n).map((_, i) => (at[i * 16 + 12] - x) ** 2 + (at[i * 16 + 13] - y) ** 2),
    order = new Uint32Array(n).map((_, i) => i).sort((a, b) => far[a] - far[b]);
  for (const list of t.lists) {
    const k = list.itemSize,
      was = list.array.slice();
    for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) list.array[i * k + c] = was[order[i] * k + c];
    list.needsUpdate = true;
  }
  t.from = { x, y };
  t.away = Float32Array.from(order, i => Math.sqrt(far[i]));
}
// How many of the plants of tile `t`, which stand nearest first, may be there at all for an eye at (x, y): those past `t.far` are gone
// or are another's. (A tile was drawn whole for the one tree of it that was near: hundreds of trees, corner by corner, for nothing.)
function thereOf(t, x, y) {
  const n = t.at.length;
  if (!t.away || !(t.far < Infinity)) return n;
  const most = t.far + Math.hypot(x - t.from.x, y - t.from.y) + 2 * REST;
  let lo = 0,
    hi = n;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (t.away[mid] > most) hi = mid;
    else lo = mid + 1;
  }
  return Math.max(1, lo);
}

// The battle's ground from above for the radar: its hills lit from one side and lighter the higher they are, its water.
function pictureOf(land) {
  const S = 256,
    cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const g = cv.getContext('2d'),
    img = g.createImageData(S, S),
    n = { x: 0, y: 0, z: 1 },
    share = h => Math.max(0, Math.min(1, (h - land.lo) / (land.hi - land.lo)));
  // (on a map that is nearly all low ground under a few high peaks, the low ground is spread over more of the range, or
  // it would be all but black)
  const lows = [];
  for (let j = 0; j < 64; j++)
    for (let i = 0; i < 64; i++)
      lows.push(share(land.heightAt(((i + 0.5) / 64 - 0.5) * 2 * land.outX, ((j + 0.5) / 64 - 0.5) * 2 * land.outY)));
  const mid = lows.sort((a, b) => a - b)[lows.length >> 1],
    lift = mid < 0.12 ? Math.log(0.3) / Math.log(Math.max(0.01, mid)) : 1;
  for (let j = 0, o = 0; j < S; j++)
    for (let i = 0; i < S; i++, o += 4) {
      const x = ((i + 0.5) / S - 0.5) * 2 * land.outX,
        y = (0.5 - (j + 0.5) / S) * 2 * land.outY,
        h = land.heightAt(x, y),
        wet = land.water !== null && h < land.water;
      land.normalAt(x, y, n);
      const lit = Math.max(0, Math.min(1, 0.55 + (-n.x + n.y) * 0.9)),
        up = share(h) ** lift,
        v = wet ? 0.12 : (0.25 + 0.75 * up) * (0.35 + 0.9 * lit);
      img.data[o] = 150 * v;
      img.data[o + 1] = wet ? 60 : 185 * v;
      img.data[o + 2] = wet ? 130 : 215 * v;
      img.data[o + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  return cv;
}

// Puts `world`'s ground into the renderer's scene. Called as the battle loads (sfrender.js readySfBackdrop).
// The cloud a pilot dives through as they come in (sflandraid.js arrivalSight): it is all round, then torn, its puffs
// coming out of the middle of the view and past it. It hangs in front of the camera, further off than a cockpit reaches.
function diveCloud(scene) {
  const N = 192,
    c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d'),
    im = g.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      // (turned and bent, so no edge of it runs straight)
      const bend = noise(x / 40 + 9, y / 40) * 14,
        p = x * 0.8 + y * 0.6 + bend,
        q = y * 0.8 - x * 0.6 - bend,
        v = 0.5 + noise(p / 34, q / 34) * 0.4 + noise(p / 15 + 40, q / 15) * 0.25 + noise(p / 6, q / 6 + 40) * 0.12,
        edge = Math.max(0, 1 - Math.hypot(x / N - 0.5, y / N - 0.5) * 2),
        i = (y * N + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = 215 + 40 * v;
      im.data[i + 3] = 255 * Math.max(0, Math.min(1, (v - 0.08) * 1.15)) * Math.min(1, edge * 3);
    }
  g.putImageData(im, 0, 0);
  const map = new THREE.CanvasTexture(c),
    flat = new THREE.PlaneGeometry(1, 1),
    root = new THREE.Group(),
    [whole, ...puffs] = [null, map, map].map((map, i) => {
      const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
      m.frustumCulled = false;
      m.renderOrder = 9 + i * 0.1; // (under the cockpit, 10)
      root.add(m);
      return m;
    });
  root.visible = false;
  scene.add(root);
  let gone = 0;
  const tufts = [],
    _to = new THREE.Vector3();
  return {
    root,
    // The last of it round craft that come in, each with how much there is of it: [[craft, 0 to 1]].
    round(crafts, cam) {
      crafts.forEach((_, i) => {
        if (tufts.length <= i) {
          const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
          m.frustumCulled = false;
          m.renderOrder = 8.9;
          scene.add(m);
          tufts.push(m);
        }
      });
      tufts.forEach((m, i) => {
        const [u, k] = crafts[i] || [];
        m.visible = !!u?.obj && k > 0;
        if (!m.visible) return;
        const L = lengthOf(u);
        _to.copy(cam.position).sub(u.obj.position).normalize();
        m.position.copy(u.obj.position).addScaledVector(_to, L);
        m.quaternion.copy(cam.quaternion);
        m.rotateZ(i * 2.1 + gone * 0.2);
        m.scale.setScalar(L * (3.4 + 1.6 * (1 - k)));
        m.material.color.copy(whole.material.color);
        m.material.opacity = Math.min(1, k * 1.6);
      });
    },
    // `k`: how thick it is, 0 to 1; `air`: the haze's colour, which it is a little whiter than, and never so
    // bright that it glows
    set(k, dt, air) {
      root.visible = k > 0;
      whole.material.color.setRGB(...[air.r, air.g, air.b].map(v => Math.min(0.84, 0.46 + 0.54 * v)));
      if (!(k > 0)) return;
      gone += dt * 1.1;
      const all = Math.max(0, Math.min(1, (k - 0.4) * 2.8));
      whole.material.opacity = all * all * (3 - 2 * all);
      puffs.forEach((p, i) => {
        const s = (gone + i * 0.5) % 1;
        p.userData.wide = 1 + s * s * 5;
        p.material.color.copy(whole.material.color).multiplyScalar(0.92);
        p.material.opacity = Math.min(1, k * 1.35) * Math.sin(s * Math.PI);
      });
    },
    // (in front of camera `cam`, where it is now: nearer than the own craft's tail, or past the cockpit it is
    // `inside`; while it is off too, as `set` shows it after this)
    follow(cam, inside) {
      const CLOUD = inside ? 40 : 6;
      root.quaternion.copy(cam.quaternion);
      root.position.set(0, 0, -CLOUD).applyQuaternion(cam.quaternion).add(cam.position);
      const high = 2 * CLOUD * Math.tan((cam.fov * DEG) / 2),
        wide = high * Math.max(1, cam.aspect);
      whole.scale.set(wide * 1.3, high * 1.5, 1);
      puffs.forEach((p, i) => {
        p.scale.setScalar(wide * 1.5 * (p.userData.wide || 1));
        p.rotation.z = i * 2.2;
      });
    },
    dispose() {
      root.removeFromParent();
      for (const m of tufts) {
        m.removeFromParent();
        m.material.dispose();
      }
      map.dispose();
      flat.dispose();
      for (const m of [whole, ...puffs]) m.material.dispose();
    }
  };
}

// The dark at the foot of the base's buildings, as far as the haze before it lets one see it.
function fadeShade(root, camera) {
  const list = [];
  root.traverse(o => o.material?.userData?.shade && list.push(o));
  return () => {
    const { x: near, y: far } = lighting.fogRange.value;
    for (const o of list) o.material.color.setScalar(far > 0 ? Math.min(1, Math.max(0, (far - camera.position.distanceTo(o.geometry.boundingSphere.center)) / Math.max(1, far - near))) ** 2 : 1);
  };
}

export async function layLandView(renderer, world) {
  const land = world.sfLand,
    env = weatherEnv(land.source.environment, land.weather),
    ticks = [];
  // (a map of our own may have its own haze; one made whole is lit as it stands)
  const own = land.opts.made ? land.opts : null,
    looks = own?.times?.[env?.name?.toUpperCase()] || own,
    airs = layAir(env, { file: land.map, kind: land.source.terrainType, weather: land.weather || own, haze: own?.haze || land.made?.haze, whole: own ? (looks.craft ?? 1) : 0 });
  lighting.lowFog.value.set(0, 1);
  setDepths(lighting, null);
  setMist(lighting, null);
  if (own) {
    const [thick, high, tint] = looks.low;
    lighting.lowFog.value.set(thick * Math.exp((own.foot ?? own.floor) / high), high);
    lighting.lowTint.value.setRGB(...tint);
    setDepths(lighting, looks.depths);
    setMist(lighting, looks.mist);
  }
  // (their pictures are made off this thread while the rest is laid)
  let laid = null;
  const floors = Promise.all([layFloors(land, new Promise(r => (laid = r))), shadeThings(land, land.city || land.opts.made ? [] : land.things.list, o => isMade(o) && !(land.base || []).some(b => b.x === o.x && b.y === o.y))]);
  const showyOnes = inFlower(land.things.list);
  // (first: all that is lit or fades out goes by its colours)
  const sky = await landSky(renderer, land.source, ticks, looks?.sky, land.weather ? 0.5 : cloudiness(land.seed || 0)),
    grown = groundLookOf(land.map, land.source.terrainType),
    under = await groundUnder(land, grown);
  // (bad weather has its own cloud and haze, whatever sky the map has over it)
  if (land.weather) {
    lighting.fogTint.value.setRGB(...env.fog.color);
    hazeSun.value.setRGB(0, 0, 0);
    sky.above = overcast(land.weather, env);
  }
  skyLight(sky.above, under.mean, !!land.made?.wood);
  if (!own) airs.shade();
  const t = land.source.terrain,
    look = landGround({ ...t, clouds: { ...t.clouds, tile: (t.clouds?.tile > 0 ? t.clouds.tile : 500) * CLOUDS } }, grown),
    { material, slot } = look,
    leaves = new Leaves(land.made ? 1.5 : 0, grown.Leaves);
  ticks.push(look.tick);
  if (land.made?.brook) {
    ticks.push(brookTick);
    shaftLight(land.source.environment, env);
  }
  look.stand(footShade(land));
  // (the deep shade of our own woods, their mist, and what rain makes of them)
  const roofOff = land.made?.wood ? layRoof(land, { wet: land.weather?.kind === 'rain' ? 1 : 0, shade: land.weather ? 1 : 0.5, mist: land.weather ? 0.62 : 0.35 }) : noRoof;
  if (!land.made?.wood) noRoof();
  const root = new THREE.Group();
  root.name = 'SfLand';
  root.userData.still = false;
  const { group: ground, open } = groundMesh(land, material, slot, under);
  laid({ material, slot, open });
  // (its shaders are compiled while the rest is laid: they take the graphics longest)
  const soon = o => {
    root.add(o);
    if (renderer.gpu) drawOnce(renderer, renderer.gpu, o);
  };
  soon(ground);
  if (own) ground.visible = false; // (its own pieces hide it everywhere)
  const water = landWater(await waterOf(land), land, eye => world.units.filter(u => !kick.wake?.hides(u, eye)));
  if (water) root.add(water);
  if (water?.userData.mirror) look.soak(land.water);
  const dress = new LandDress(renderer, world, land, root);
  await dress.ready();
  const showy = await showyOnes,
    // (the kinds a remake has a plainer model of, for far off)
    plainer = new Map((land.made?.types || []).filter(t => t.far).map(t => [t.name, t.far])),
    // (`tile`: a map with many kinds of things, a few of each about, draws them in larger pieces)
    props = land.made
        ? await propsOf(land, leaves, under, land.things.list, NEAR_TILE, 0, false, true)
        : await propsOf(land, leaves, under, own ? land.things.list.filter(o => !isKit(o) && !isBit(o)) : land.things.list, land.opts.tile || 1600);
  soon(props);
  if (plainer.size) {
    const lite = await propsOf(land, leaves, under, land.things.list.filter(o => plainer.has(o.type.name)).map(o => ({ ...o, file: plainer.get(o.type.name) })), NEAR_TILE, 0, false, true);
    soon(lite);
    const giants = new Set(props.userData.tiles.filter(t => swapAt(t.tall)[0] > SWAP[0]).map(t => t.kindName)),
      late = t => (giants.has(t.kindName) ? 10 * SWAPS : 0);
    // (each tree goes from the one to the other by itself, dot by dot: a whole tile at once was seen to change)
    for (const t of props.userData.tiles)
      if (t.at.length && plainer.has(t.kindName)) {
        t.full = true;
        t.far = swapAt(t.tall)[1];
        t.lists?.[2].array.fill(SWAPS + late(t));
      }
    for (const t of lite.userData.tiles) if (t.lists) t.lists[2].array.forEach((v, i, a) => (a[i] = v + 2 * SWAPS + late(t)));
    props.userData.tiles.push(...lite.userData.tiles);
  }
  // (and the lamps a map of our own has, as bright on the ground as the hour lets them be)
  const { lamps = [], glow: byHour } = land.made || {},
    lights = [...(props.userData.lights || []), ...lamps],
    glow = lights.length ? landGlow(land, lights, land.opts.glow ?? byHour?.[land.source.environment?.name] ?? 0.3) : null;
  if (glow) {
    root.add(glow);
    ticks.push(glow.userData.tick);
  }
  // (the same pieces, plainer and plainer the further off they are)
  const rungs = [];
  if (own) for (const t of props.userData.tiles) t.far = ALL_FAR;
  // (the levels under a city's streets: not where nothing shows of them)
  if (own?.decks)
    for (const t of props.userData.tiles) {
      const o = /^SF_CO_DEEP/.test(t.type.name) && land.things.list.find(o => o.type === t.type);
      if (o) t.deep = { x: o.x, y: o.y, wide: 800, lower: o.top < -700 };
    }
  if (own?.threes) {
    const { at: steps, of } = own.threes,
      come = land.things.list.filter(o => of.includes(Number(/^SF_CO_CUT(\d+)\./i.exec(o.file)?.[1]))),
      // (each by its own place, not that of a tile of the map: one of the three is drawn, never two or none)
      from = (tiles, end, near, far) => {
        for (const t of tiles) {
          const o = come.find(o => o.file.replace('.ALO', end + '.ALO') === t.file);
          if (o) Object.assign(t, { x: o.x, y: o.y, wide: 400, near, far });
        }
      };
    from(props.userData.tiles, '', -Infinity, steps[0]);
    for (const [k, end] of ['_F', '_G'].entries()) {
      const g = await propsOf(land, leaves, under, come.map(o => ({ ...o, file: o.file.replace('.ALO', end + '.ALO') })), 400);
      from(g.userData.tiles, end, steps[k], steps[k + 1] ?? ALL_FAR);
      soon(g);
      rungs.push(g);
    }
  }
  // (what stands there many times over: each kind one draw, the same three ways, and its middle one throws the shadows; and
  // the small things about: two ways, then nothing)
  // (`kit`: those the sky is over; `cellars`: those of the levels below, only where one can look into them)
  const kit = [],
    cellars = [];
  if (own?.threes) {
    const { at, bits } = own.threes,
      isLow = o => o.bottom < BELOW;
    for (const [is, steps, ends] of [
      [isKit, [...at, ALL_FAR], ['', '_F', '_G']],
      [isBit, bits, ['', '_F']]
    ]) {
      const many = land.things.list.filter(is);
      for (const [into, low] of [
        [kit, false],
        [cellars, true]
      ])
        for (const [k, end] of many.length ? ends.entries() : []) {
          const come = many.filter(o => isLow(o) === low).map(o => ({ ...o, file: o.file.replace(/\.ALO$/i, end + '.ALO') })),
            // (in one piece: they are parted by blocks of the map in the crowd, not here)
            g = await propsOf(land, leaves, under, come, 1e6);
          for (const t of g.userData.tiles) {
            t.wide = KIT_TILE;
            t.near = k ? steps[k - 1] : -KIT_TILE;
            t.far = steps[k];
          }
          root.add(g); // (drawn once further on, a kind at a time: these are many thousands)
          into.push(g);
        }
    }
  }
  const small = await propsOf(
    land,
    leaves,
    under,
    land.city || land.made || own ? [] : undergrowth(land, [0.3, 0.6][gfx.shader | 0] ?? 1, { flowers: showy, snow: snowOf(land) }),
    1600,
    0,
    true
  );
  soon(small);
  const carpet = land.made || own ? null : landCarpet(land, grown, under);
  if (carpet) soon(carpet);
  const sway = new Sway(land);
  // (a city's towers, thousands of them, are plainer from a way off)
  const plain = land.city ? await propsOf(land, leaves, under, land.things.list.filter(o => isTower(o.type)), 1600, 12000) : null;
  if (plain) {
    soon(plain);
    for (const t of plain.userData.tiles) t.near = PLAIN;
    for (const t of props.userData.tiles) if (t.tower) t.far = PLAIN;
  }
  // (a city, and forests, go on past where anyone can fly)
  const far = land.things.skyline,
    skyline = !far.length ? null : land.city ? await propsOf(land, leaves, under, far, 5000, 17000) : await propsOf(land, leaves, under, far, 2400);
  if (skyline) soon(skyline);
  // (and trees some way off are pictures of themselves)
  const woods = land.city || own || gfx.farWoods === false ? null : await farWoods(land, [...props.userData.tiles, ...(skyline?.userData.tiles || [])].filter(t => !t.full), LAND.haze.to, grown.Leaves);
  if (woods) soon(woods);
  for (const o of await floors) soon(o);
  if (own) ticks.push(fadeShade(root, renderer.camera));
  if (looks?.lamps) lightLamps(root, looks.lamps);
  land.small = smallMapOf(land);
  if (!land.small) land.picture = pictureOf(land);
  const shadows = new LandShadows(land, lighting.sunDir.value);
  root.add(shadows.root);
  // (the battle's own shadow map is for ships in space, far too coarse for a craft over the ground: this one is instead)
  const sunlight = new SunShadows(land, ground, props.userData.tiles.filter(t => !t.full), [...dress.wrecks, ...dress.moving.map(o => ({ ...o, obj: o.holder, z: 0, visualRadius: 60 }))]),
    clouds = new LandClouds(renderer, world, land, sky),
    usual = renderer.updateShadows;
  renderer.updateShadows = function (w, r = this.renderer) {
    if (w === world) {
      sunlight.draw(this, w, r);
      clouds.draw(r);
    }
    else {
      this.updateShadows = usual;
      this.updateShadows(w, r);
    }
  };
  if (kit.length) sunlight.stand(kit[1].userData.tiles, undefined, true);
  // (its dust: the haze's colour, a little darker)
  land.dust = lighting.fogTint.value.toArray().map(c => c * 0.8);
  // (what is thrown up off it, as bright as the land is lit)
  const sun = lighting.sunColor.value,
    all = lighting.ambient.value,
    kick = new LandKick(land, ['r', 'g', 'b'].map(k => Math.min(1.15, all[k] + lighting.fillColor.value[k] + sun[k] * 0.55)), Math.min(1, Math.max(sun.r, sun.g, sun.b) / 0.8));
  await kick.ready();
  kick.wake = new WaterWake(root);
  kick.wake.camera = renderer.camera;
  kick.sun = [...lighting.sunDir.value, 0.3 * Math.min(1, Math.max(...['r', 'g', 'b'].map(k => sun[k])))];
  kick.burn = (x, y, size) => dress.burn(x, y, size);
  kick.shield = (x, y, z, room, size) => {
    if (!dress.shield?.on(x, y, z, room)) return false;
    dress.shield.splash(x, y, z, size);
    return true;
  };
  kickHits(renderer);
  // (a blast or a shot bends what grows about it)
  const { burst } = kick;
  kick.burst = function (x, y, size, strength = 1) {
    sway.at(x, y, Math.min(1, 0.25 + size / 45) * Math.min(1, strength), 20 + size * 1.8);
    return burst.call(this, x, y, size, strength);
  };
  // the air over it: haze and cloud that stream past, vapour, the fall of wrecks, the wind (sfair.js)
  const air = new LandAir(renderer, world, land, lighting.fogTint.value.toArray());
  // the ground battle about the base, only to be seen (`?nofight` leaves it out)
  const fight = globalThis.location && new URLSearchParams(location.search).has('nofight') ? null : new LandFight(renderer, world, land, root, kick);
  if (fight) {
    await fight.ready(land.seed || 0).catch(e => console.warn('land fight:', e));
    // (they throw shadows as the rest does)
    sunlight.more.push(...fight.crews, ...(fight.still || []));
    const { draw } = kick;
    kick.draw = function (w, fx, dt, eye) {
      draw.call(this, w, fx, dt, eye);
      fight.draw(fx, dt, eye);
    };
  }
  const drawn = kick.draw;
  kick.draw = function (w, fx, dt, eye) {
    drawn.call(this, w, fx, dt, eye);
    dress.burning(fx, eye);
    vents?.draw(fx, w.time, eye);
    air.draw(fx, eye);
  };
  const tiled = { all: [], on: [], rest: new Float64Array(0), up: new Uint8Array(0), groups: [], others: new Map(), eye: new THREE.Vector3(), gone: 0, whole: false, hidden: 0 };
  const crowd = kit.length ? new CityCrowd(land, kit, KIT_TILE, true) : null;
  const below = cellars.length
    ? new CityCrowd(land, cellars, KIT_TILE, true, (b, eye) => deepSeen(land, { x: b.x, y: b.y, wide: KIT_TILE, lower: b.z < -700 }, eye))
    : null;
  for (const c of [crowd, below]) if (c) soon(c.root);
  if (own) asBlocks(props);
  const haze = airs.haze ? new LandHaze(renderer, land.lo, airs.haze) : null;
  const arrivals = new Arrivals(),
    hidden = new Set(),
    cloud = diveCloud(renderer.scene),
    black = document.createElement('div');
  black.style.cssText = 'position:fixed;inset:0;background:#000;pointer-events:none;z-index:51;opacity:0;display:none';
  document.body.append(black);
  // (what the raid's buildings change to as they are hit comes to it from there)
  const shine = (dress.shine = new LandShine());
  await Promise.all([look.ready, leaves.ready(), sky.ready, clouds.ready, shine.hold(root)]);
  forgetSmalls();
  renderer.scene.add(root);
  // (hundreds of MB of models nobody else has: they go with the battle)
  const files = own ? [...new Set([...land.things.list.map(o => o.file), ...plainerFiles(land)])] : [],
    { dispose } = renderer;
  renderer.dispose = function (...a) {
    // (its shapes leave the graphics card now: nothing else would tell it that they are gone)
    root.traverse(o => o.geometry?.dispose());
    if (own) {
      dropModels(files);
      dropOurs();
    }
    dress.dispose();
    kick.wake.dispose();
    black.remove();
    cloud.dispose();
    haze?.dispose();
    sunlight.dispose();
    clouds.dispose();
    look.free();
    roofOff();
    sky.free();
    leaves.free();
    shine.free();
    water?.userData.dispose?.();
    glow?.userData.dispose();
    woods?.userData.dispose();
    return dispose.apply(this, a);
  };
  const traffic = land.traffic ? await trafficView(land.traffic) : null;
  if (traffic) root.add(traffic.root);
  const folk = land.opts.folk ? await folkView() : null;
  if (folk) root.add(folk.root);
  // (steam, sparks and falling water of the works, as bright as the land is lit)
  const vents = land.opts.vents ? await ventView(['r', 'g', 'b'].map(k => Math.min(1, all[k] + lighting.fillColor.value[k] + sun[k] * 0.5))) : null;
  const berths = land.opts.berths ? await berthView() : null;
  if (berths) root.add(berths.root);
  let ridden = 0,
    late = 0,
    way = null,
    warm = false;
  const clear = new ClearView(world.sfLand);
  const view = (renderer.sfLandView = {
    traffic,
    world,
    root,
    props,
    skyline,
    woods,
    water,
    shadows,
    sunlight,
    kick,
    fight,
    dress,
    crowd,
    clouds,
    air,
    counts: props.userData.counts,
    lit: 1, // (how much of the sun's light there is now)
    sunny: 1,
    small,
    // All of it drawn, behind the loading screen, wherever it is: its shaders are compiled, and its shapes and pictures are
    // on the graphics card, when the battle is first seen. (Buildings and trees came a moment after the ground they stand on.)
    async warm() {
      const { gpu } = renderer;
      if (!gpu?.settle) return;
      const cut = [];
      drawOnce(renderer, gpu, root);
      await gpu.settle();
      root.traverse(o => o.isMesh && o.frustumCulled && cut.push(o));
      for (const o of cut) o.frustumCulled = false;
      this.whole = sunlight.whole = true;
      try {
        for (let i = 0; i < 2; i++) {
          renderer.render(world, 0, null);
          await gpu.settle();
        }
      } finally {
        this.whole = sunlight.whole = false;
        for (const o of cut) o.frustumCulled = true;
      }
      if (own) lightenModels(files);
    },
    // (another pilot's craft in the cloud it comes out of: clearView)
    unseen: u => hidden.has(u),
    // (from its cockpit or its hull the pilot sees what the craft does)
    clearView(dt) {
      const { chase, camera, cameraOverride } = renderer,
        own = cameraOverride ? null : ownCraft(chase);
      const outside = !own || (chase.mode !== 'cockpit' && chase.mode !== 'hull'),
        shot = !own && camera.userData.showing ? camera.userData : null;
      if (outside) clear.step(camera, dt, own);
      else clear.mode = null;
      // (no leaf hides the craft that is watched)
      if (own && outside) SWAY.watch.value.set(own.x, own.y, own.z, own.size * 1.4);
      else if (shot) SWAY.watch.value.set(shot.of.x, shot.of.y, shot.of.z, shot.size ? shot.size * 1.4 : 30);
      else SWAY.watch.value.w = 0;
      cloud.follow(camera, renderer.chase?.inCockpit);
      const flown = renderer.chase?.on ? world.units.find(u => u.id === world.possessedEntityId) : null,
        lead = way ? flown : null,
        round = [];
      // (the pilot's own come out one after another)
      for (const u of lead?.squad?.fighters.slice(1) || []) {
        const hand = !u.dead && u.hyper?.fly && !u.hyper.out ? handOf(u) : null;
        if (hand) round.push([u, arrivalSight(lead, world.time, way.f - Math.min(hand.lag, RAID.own.clear) * 30)?.cloud || 0]);
      }
      hidden.clear();
      for (const u of world.units) {
        const come = u.hyper?.fly ? arrivals.look(u, world.time, flown) : null;
        if (!come) continue;
        round.push([u, come.cloud]);
        if (come.unseen) hidden.add(u);
      }
      cloud.round(round, camera);
    },
    frame(dt, r) {
      stepWeather(world);
      for (const f of ticks) f(dt);
      water?.userData.tick?.(dt);
      glow?.userData.frame(renderer.camera.position);
      carpet?.userData.frame(renderer.camera.position);
      shadows.root.visible = !gfx.shadows;
      if (shadows.root.visible) shadows.frame(world, renderer.camera.position);
      const lead = world.possessedEntityId != null ? world.units.find(u => u.id === world.possessedEntityId) : null,
        h = lead?.hyper?.fly ? lead.hyper : null;
      sway.frame(world, dt, renderer.camera.position);
      way = h && { h, f: drawnTo(way?.h === h ? way.f : null, h.f, dt) };
      const sight = world.winner || view.away ? null : arrivalSight(lead, world.time, way?.f),
        k = sight?.cloud || 0;
      // (they come in from black, which waits a moment for a cockpit still being made)
      const C = renderer.chase;
      if (!sight || sight.held) ridden = late = 0;
      else if (ridden > 0 || late > 1 || !(C?.mode === 'cockpit' && !C.inCockpit)) ridden += dt;
      else late += dt;
      const dark = sight ? Math.max(0, 1 - ridden / 0.55) : 0;
      // (its shaders are made well before the first ride)
      if (!warm) {
        warm = true;
        cloud.root.visible = true;
        Promise.resolve((renderer.gpu || renderer.renderer)?.compileAsync?.(cloud.root, renderer.camera)).catch(() => {});
        cloud.root.visible = false;
      }
      black.style.display = dark > 0 ? '' : 'none';
      black.style.opacity = dark;
      cloud.set(k, dt, lighting.fogTint.value);
      view.cloudy = k;
      air.cloud = sight ? Math.max(0, Math.min(1, -(lead.pitch || 0) * 2)) : 0;
      dress.frame(dt, r);
      clouds.frame(dt, dress.flash.light?.strength || 0);
      look.shaded(clouds.shadow);
      // (deep in cloud the sun is gone from the hull and the cabin. The land loses it too, so only while cloud hides it: sunIn)
      const sunny = clouds.sunFor(lead, dt),
        lit = 0.12 + 0.88 * sunny;
      for (const c of [lighting.sunColor, lighting.sunSpecular]) c.value.multiplyScalar(lit / this.lit);
      this.lit = lit;
      this.sunny = sunny;
      air.step(dt, lead, renderer.camera.position);
      fight?.frame(dt);
      // (in bad weather it is thicker, and nothing is drawn that it hides whole: sfweatherview.js)
      airNow(dress.weather?.haze);
      const hidden = LAND.haze.to;
      haze?.frame(renderer.camera);
      if (renderer.chase) renderer.chase.overLand = true;
      const { camera } = renderer,
        eye = camera.position;
      // (with it 20 off everywhere what is right under a low camera was cut away, and one saw the sky)
      if (camera.near >= CLOSE[0]) {
        const near = Math.max(CLOSE[0], Math.min(CLOSE[1], (eye.z - land.heightAt(eye.x, eye.y)) * 0.25));
        if (Math.abs(near - camera.near) > 0.05 * near) {
          camera.near = near;
          camera.updateProjectionMatrix();
        }
        if (renderer.chase) renderer.chase.baseNear = near;
      }
      woods?.userData.frame(eye);
      let sorts = 2,
        cuts = 6;
      // (many thousands of them, and few change from one frame to the next: each says how far the eye can go before it could)
      const groups = [...rungs.toReversed(), props, small, plain, skyline].filter(Boolean),
        many = groups.reduce((n, g) => n + g.userData.tiles.length, 0);
      let other = many !== tiled.all.length || groups.length !== tiled.groups.length;
      if (other) {
        tiled.all = groups.flatMap(g => g.userData.tiles.map(t => ((t.mirrored = g === props || g === skyline), t)));
        tiled.rest = new Float64Array(many).fill(-1);
        tiled.up = new Uint8Array(many).fill(2);
        tiled.groups = groups;
        // (what stands in a group and is of no tile)
        const own = new Set(tiled.all.flatMap(t => [t.block, ...t.meshes]));
        for (const t of tiled.all) t.stand = [...new Set([t.block, ...t.meshes.filter(o => o.parent !== t.block)])].filter(o => o?.parent);
        tiled.others = new Map([...new Set(tiled.all.flatMap(t => t.stand.map(o => o.parent)))].map(g => [g, g.children.filter(o => !own.has(o))]));
      }
      if (tiled.whole !== this.whole || tiled.hidden !== hidden) tiled.rest.fill(-1);
      tiled.whole = this.whole;
      tiled.hidden = hidden;
      tiled.gone += tiled.eye.distanceTo(eye);
      tiled.eye.copy(eye);
      const { rest, up: shown, gone } = tiled;
      for (let i = 0; i < many; i++) {
        if (rest[i] > gone) continue;
        const t = tiled.all[i];
        const d = Math.hypot(t.x - eye.x, t.y - eye.y) - t.wide * 0.7,
          up = t.pictured ? Math.max(0, Math.abs(eye.z - (t.foot ??= land.heightAt(t.x, t.y))) - 200) : 0,
          on = (t.on = this.whole || ((own ? d < t.far : Math.hypot(Math.max(0, d), up) < Math.min(t.far, hidden)) && d >= (t.near ?? -Infinity) && (!t.deep || deepSeen(land, t.deep, eye))));
        // (a few tiles a frame, and only those the eye has gone some way past. One with trees on both sides of where they end or turn
        // into another's is put in order sooner, however few it has: only the near ones of it are drawn, thereOf)
        let waits = false;
        if (on && t.lists && t.at.length > 1) {
          const past = t.from ? Math.hypot(eye.x - t.from.x, eye.y - t.from.y) : Infinity,
            parts = t.tree && t.far < Infinity && d + t.wide * 1.4 > t.far;
          if (parts && past > 150) {
            if (cuts) nearestFirst(t, eye.x, eye.y), cuts--;
            else waits = true;
          } else if (sorts && t.at.length > 7 && d < 2400 && past > 60 + Math.max(0, d) * 0.3) {
            nearestFirst(t, eye.x, eye.y);
            sorts--;
          }
        }
        if (shown[i] !== +on) {
          shown[i] = +on;
          other = true;
        }
        rest[i] = gone + (t.deep || waits ? 0 : restOf(t, d, up, on, own, hidden));
        if (t.block) t.block.visible = on;
        const there = on && t.lists ? (this.whole ? t.at.length : thereOf(t, eye.x, eye.y)) : null;
        for (const o of t.meshes) {
          o.visible = on;
          if (there !== null && o.userData.plant) o.count = there;
          // (the nearest first, and all of them before the ground they hide: each dot is worked out once, not many times. By steps:
          // with an order of its own at every distance none of what was drawn last could be kept: renderer.js drawRun)
          o.renderOrder = -1 + Math.round(d / 60) * 6e-4;
          // (what was added to a plant is not seen from there on: sflandplant.js)
          if (on && o.userData.crown) o.geometry.setDrawRange(0, Math.ceil((o.userData.crown * Math.ceil(keepAt(Math.max(0, d)) * 32)) / 32) * 6);
          else if (on && o.userData.far && d > SMALL) o.geometry.setDrawRange(o.userData.far.from, d > THIN[1] ? o.userData.far.own : o.userData.far.all);
          else if (on && o.userData.first) o.geometry.setDrawRange(0, d > THIN[1] ? o.userData.first : (o.userData.far?.from ?? Infinity));
        }
      }
      // (and those that are not in sight are not even asked: renderer.js project)
      if (other) {
        tiled.on.length = 0;
        for (const [g, l] of tiled.others) g.gpuShown = l.slice();
        for (let i = 0; i < many; i++)
          if (shown[i]) {
            const t = tiled.all[i];
            tiled.on.push(t);
            for (const o of t.stand) o.parent.gpuShown.push(o);
          }
      }
      crowd?.frame(renderer.camera);
      below?.frame(renderer.camera);
      if (traffic || folk) {
        camera.updateMatrixWorld();
        _seen.setFromProjectionMatrix(_through.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
        traffic?.frame(world.time, dt, eye, inSight);
        folk?.frame(world.time, dt, eye, inSight);
      }
      berths?.frame(dt, eye);
      // (what the water mirrors: the sky, the ground and its props, and craft low over it)
      water?.userData.mirror?.(r, renderer.camera, renderer.skyFar || 0, (eyeOf, craft = []) => {
        const all = renderer.scene.children;
        // (the sky goes with the camera: seen from under the water, its far side would show)
        const z = eyeOf.position.z;
        eyeOf.position.z = renderer.camera.position.z;
        eyeOf.updateMatrixWorld();
        drawSky(r, renderer.bgScene, eyeOf);
        eyeOf.position.z = z;
        eyeOf.updateMatrixWorld();
        r.clearDepth();
        for (const m of ground.children) m.material = look.plain;
        // (nor what was added to its plants: hardly seen in ripples, and half the picture's cost)
        const mirrored = tiled.on.filter(t => t.mirrored),
          plants = mirrored.flatMap(t => t.meshes.filter(o => o.visible && o.userData.first)),
          full = plants.map(o => ({ ...o.geometry.drawRange }));
        for (const o of plants) o.geometry.setDrawRange(o.userData.far?.from ?? 0, o.userData.crown ? Math.ceil(o.userData.crown * 0.25) * 6 : (o.userData.far?.own ?? o.userData.first));
        small.visible = false;
        const near = carpet?.visible;
        if (carpet) carpet.visible = false;
        // (nor what is far off: a few dots of a ripple)
        const far = mirrored.filter(t => Math.hypot(t.x - eyeOf.position.x, t.y - eyeOf.position.y) > MIRRORED + t.wide).flatMap(t => t.meshes.filter(o => o.visible));
        for (const o of far) o.visible = false;
        renderer.scene.children = [root, ...craft.map(u => u.obj).filter(o => o.parent === renderer.scene)];
        try {
          r.render(renderer.scene, eyeOf);
        } finally {
          renderer.scene.children = all;
          for (const m of ground.children) m.material = material;
          plants.forEach((o, i) => o.geometry.setDrawRange(full[i].start, full[i].count));
          small.visible = true;
          if (carpet) carpet.visible = near;
          for (const o of far) o.visible = true;
        }
      });
    }
  });
  return view;
}
