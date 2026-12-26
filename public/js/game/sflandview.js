// What a Starfighter battle over a land map looks like (sfland.js has the ground itself): the ground's mesh, its water,
// sky, light and haze, and the map's trees, rocks and other props. The ground is drawn with the land game's own
// material, whose textures go by place in the world, so they repeat at their own size however far the ground is spread.
import * as THREE from 'three';
import { lighting, loadModel, setPlanetEnvironment } from '../model.js';
import { gfx } from '../gfx.js';
import { loadALO } from '../alo.js';
import { buildTerrain, buildWater, drawSky, skyMaterial } from './terrain.js';
import { landModelOf, noise } from './sfland.js';
import { deepSeen } from './sflandmade.js';
import { arrivalSight, drawnTo } from './sflandraid.js';
import { handOf, lengthOf } from './sflandhand.js';
import { LandKick, kickHits } from './sflandkick.js';
import { LandShadows, SunShadows } from './sflandshadow.js';
import { LandDress } from './sflanddress.js';
import { layFloors, lit, shadeThings } from './sflandfloor.js';
import { isMade } from './sflandthings.js';
import { isTower } from './sflandcity.js';
import { CityCrowd } from './sflandcrowd.js';
import { calmWalls } from './sflandpave.js';
import { LandFight } from './sflandfight.js';
import { dressStreets } from './sflandstreets.js';
import { landWater } from './sflandwater.js';
import { landGlow, lightOf } from './sflandglow.js';
import { bloomsOf, cardsOf, grassOf, groundUnder, snowOf, tuftsOf } from './sflandtufts.js';
import { fillGround } from './sflandtex.js';
import { LandAir } from './sfair.js';
import { ClearView } from './sflandcam.js';

const DEG = Math.PI / 180;
const CHUNK = 32; // (grid cells to a side of one piece of the ground)
// How far off the ground starts to fade into the haze, and is all haze (units).
const HAZE = [2500, 19000];
// Props are drawn out to a distance by how tall they are.
const SEEN = [
  [12, 2200],
  [40, 5200],
  [1e9, 12000]
];

// The least a map's light from all round is.
const DIM = 0.56;
// How much wider the shadows of clouds lie than in the land game, where they are seen from close by: they would repeat.
const CLOUDS = 7;
// How far off a city's towers are drawn whole.
const PLAIN = 3400;
// The low walls along its canal.
const QUAY = /HalfWall/i;

// The ground's own material and which slot of it each texture layer has, from the land game's builder: given a patch of
// two cells that names every layer the map uses.
async function groundMaterial(t) {
  const patch = { size: 3, heights: new Float32Array(9), layerIndex: new Uint8Array(9).fill(t.layerIndex[0]), shade: new Uint8Array(9).fill(254), layers: t.layers, clouds: { ...t.clouds, tile: (t.clouds?.tile > 0 ? t.clouds.tile : 500) * CLOUDS }, extraLayers: [...new Set(t.layerIndex)] };
  const mesh = await buildTerrain(patch);
  let material = mesh.material;
  if (!material) mesh.traverse(o => o.name === 'GroundApron' && (material = o.material));
  await fillGround(material, t.layers, patch.paint.slot);
  return { material, slot: patch.paint.slot, tick: mesh.userData.tick };
}

function groundMesh(land, material, slot) {
  const t = land.source.terrain,
    { axisX, axisY, nx, ny, h, cellAt } = land.grid,
    group = new THREE.Group();
  const cell = new Int32Array(nx * ny),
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
      cell[k] = land.city ? cellAt(x, y) : cellAt(x + 26 * noise(x / 90, y / 90), y + 26 * noise(x / 90 + 40, y / 90));
    }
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
        shd = new Float32Array(quads * 4),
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
            shd[o] = Math.min(1, t.shade[cell[k]] / 254);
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
      g.setAttribute('shade', new THREE.BufferAttribute(shd, 1));
      g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, material);
      m.matrixAutoUpdate = false;
      group.add(m);
    }
  return group;
}

// The water, lava or ice, made by the land game's builder over a coarser copy of the ground (it knows only a map's own
// 20-unit cells).
async function waterOf(land) {
  const src = land.source.terrain;
  if (land.water === null) return null;
  const n = 257,
    reach = Math.max(land.halfX, land.halfY) + 9000,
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

// The map's light as the land game has it (landgame.js applyEnvironment), and its fog's colour as haze.
function light(env) {
  if (!env) return;
  setPlanetEnvironment(env);
  const [sun, f1, f2] = env.lights,
    n = v => new THREE.Vector3(...v).normalize();
  // (what is turned from the sun is still seen: a pilot flies right by it)
  const dim = Math.max(...env.ambient, 0.01),
    sky = env.fog?.color || [1, 1, 1],
    pale = Math.max(...sky, 0.01),
    // (and has some of the sky's own colour)
    ambient = env.ambient.map((c, i) => Math.max(c, DIM * (0.4 + (0.2 * c) / dim + (0.4 * sky[i]) / pale)));
  lighting.sunDir.value.copy(n(sun.dir));
  lighting.sunColor.value.setRGB(...sun.color.map(c => c * 1.3));
  lighting.sunSpecular.value.setRGB(...(sun.specular || [1, 1, 1]).map(c => c * 2 * (sun.intensity ?? 0.5)));
  lighting.fillDir.value.copy(n(f1.dir).add(n(f2.dir)).normalize());
  lighting.fillColor.value.setRGB(...f1.color.map((c, i) => (c + f2.color[i]) * 0.8));
  lighting.fillColor2.value.setRGB(0, 0, 0);
  lighting.fillWrap.value = 0;
  lighting.ambient.value.setRGB(...ambient);
  lighting.mapLights.value = { lights: env.lights.map(l => ({ direction: n(l.dir).toArray(), color: [...l.color], specular: [...(l.specular || [1, 1, 1])] })), ambient: [...ambient] };
  // (a space map leaves its own shadows' colour behind)
  lighting.shadowTint.value.setRGB(-1, -1, -1);
  lighting.fogTint.value.setRGB(...(env.fog?.color || [0.75, 0.8, 0.85]));
  lighting.fogRange.value.set(...HAZE);
  lighting.lowFog.value.set(0, 1);
}

async function skyOf(renderer, map, ticks) {
  const env = map.environment;
  for (const type of env?.landSkies || []) {
    const file = landModelOf(type, map),
      inst = await loadModel(file).catch(() => null);
    if (!inst) continue;
    inst.root.scale.setScalar(type.num('Scale_Factor', 1));
    const [ax, az] = env.skyAngles?.[type.name.toUpperCase()] || [0, 0];
    inst.root.quaternion.setFromEuler(new THREE.Euler(ax * DEG, 0, az * DEG, 'ZYX')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
    const data = await loadALO(file).catch(() => null),
      // (some mods' are drawn as a starfield, which the land's haze would hide)
      domes = new Map((data?.meshes || []).filter(m => /skydome|starfield/i.test(m.subs[0]?.material.shader || '')).map(m => [m.name.toUpperCase(), m.subs[0].material.params]));
    for (const [name, node] of inst.meshByName)
      node.traverse(o => {
        if (!o.isMesh) return;
        const params = domes.get(name);
        if (params) {
          o.material = skyMaterial(params);
          ticks.push(o.material.userData.tick);
        } else {
          const src = o.material;
          o.material = src.clone();
          if (src.uniforms?.map) o.material.uniforms.map.value = src.uniforms.map.value;
          o.material.depthTest = o.material.depthWrite = false;
        }
        o.frustumCulled = false;
        o.updateWorldMatrix(true, false);
        if (o.geometry) {
          o.geometry.computeBoundingSphere();
          const b = o.geometry.boundingSphere;
          renderer.skyFar = Math.max(renderer.skyFar || 0, (b.center.clone().applyMatrix4(o.matrixWorld).length() + b.radius * o.matrixWorld.getMaxScaleOnAxis()) * 1.05);
        }
      });
    renderer.bgScene.add(inst.root);
    renderer.skydomes.push(inst);
    return;
  }
}

// A tree's leaves are cut out of their picture where it is half clear. From this far off (units) what is left of that is a
// mean of leaf and gaps, and few of its dots would pass: trees came apart into flickering dashes. There less is cut.
const THIN = [2500, 0.08];
const thinned = new WeakMap();
function farLeaves(material) {
  const cut = material.uniforms?.alphaRef;
  if (!(cut?.value > THIN[1])) return null;
  if (!thinned.has(material)) {
    const far = material.clone();
    // (lit as the near ones are, always)
    far.uniforms = { ...material.uniforms, alphaRef: { value: THIN[1] } };
    far.userData = material.userData;
    thinned.set(material, far);
  }
  return thinned.get(material);
}

// A plant whose leaves only fade out hides nothing behind it: a city's shade on the ground, and the bed beyond, showed
// through its trees. Here what is less than this much there is left out, and the rest is solid, in the sun and the shade.
const HALF = 0.35,
  PLANT = /bush|tree|leaf|fern|plant|grass|flower/i;
function solidLeaves(material) {
  const map = material.uniforms?.map?.value;
  if (material.depthWrite || !map) return material;
  const m = lit(map, null);
  m.defines = { ALPHA: 1 };
  m.uniforms.alphaRef.value = HALF;
  m.uniforms.specular.value.setScalar(0);
  Object.assign(m, { side: THREE.DoubleSide, transparent: true, blending: THREE.NoBlending });
  // (its depth alone would be its whole cards')
  m.userData.depthOk = false;
  return m;
}

// What the grass in a city's beds stands on (sflandpave.js 'turf'): not the paving that the map has there.
// (its blades a little lighter than the turf, or they are not seen)
const TURF = [0.2, 0.28, 0.11, 1];

// The triangles of geometry `g` that are left when all its corners in one of `n` steps along each side of its box are one
// corner: a building's shape, with a fraction of its triangles, for far off. A round or spired one keeps little of its
// shape in so few steps (its dome is dented, its spire stands on its tip): it has smaller ones.
const FINE = [12, 12, 30],
  SHAPE = 0.22;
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
  if (n !== FINE && out.length < SHAPE * (g.index?.count ?? p.count)) return simpler(g, FINE);
  return new THREE.BufferAttribute(new Uint16Array(out), 1);
}

// All that stands on the ground (sflandthings.js), or `things` of it. Each kind's pieces in one tile of the map, `TILE`
// wide, are drawn as one, as far as `reach` or else by how tall they are.
async function propsOf(land, things = land.things.list, TILE = 1600, reach = 0) {
  const plain = reach > 0;
  const group = new THREE.Group(),
    tiles = new Map(),
    m = new THREE.Matrix4(),
    models = new Map(),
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
  for (const o of things) {
    // (one that moves is drawn by itself: sflanddress.js)
    if (o.moves) continue;
    if (!models.has(o.file)) models.set(o.file, await loadModel(o.file, o.colour ? { teamColor: o.colour } : undefined).catch(() => null));
    const inst = models.get(o.file);
    if (!inst) continue;
    if (land.city && (isTower(o.type) || QUAY.test(o.file))) calmWalls(inst, QUAY.test(o.file));
    // (nothing flowers in the snow; none of these is solid)
    if (snow(o.x, o.y) && (await flowers(inst))) continue;
    const key = `${o.file}|${Math.floor(o.x / TILE)}|${Math.floor(o.y / TILE)}`;
    let t = tiles.get(key);
    if (!t) tiles.set(key, (t = { file: o.file, inst, type: o.type, tower: isTower(o.type), tree: /(?<!s)tree|palm|maple|(?<!s)pine|canopy/i.test(o.type.name + o.file), wide: TILE, at: [], tint: [], x: (Math.floor(o.x / TILE) + 0.5) * TILE, y: (Math.floor(o.y / TILE) + 0.5) * TILE, tall: 0, scale: 0 }));
    t.scale = Math.max(t.scale, o.size ? o.size[2] : o.scale);
    t.at.push(new THREE.Matrix4().fromArray(o.m));
    t.tint.push(...(o.tint ? [...o.tint, -1] : [0, 0, 0, 0]));
  }
  // the grass and bushes in them, as they are for eyes that go past (sflandtufts.js)
  const under = plain ? null : await groundUnder(land);
  if (!plain)
    for (const [file, inst] of models) {
      const meshes = [];
      inst?.root.traverse(o => o.isMesh && !Array.isArray(o.material) && o.material.transparent && !o.material.userData.additive && meshes.push(o));
      for (const o of meshes) {
        if (tuftOf(o)) continue;
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        const picture = o.material.uniforms?.map?.value,
          name = inst.model.meshes.flatMap(m => m.subs).map(s => s.material?.params?.BaseTexture).find(Boolean),
          geo = picture && name && cardsOf(o.geometry);
        if (!tufts.has(o.geometry)) tufts.set(o.geometry, new Map());
        tufts.get(o.geometry).set(pictureIn(o), geo ? { geo, material: await grassOf(name, picture) } : { geo: tuftsOf(o.geometry), material: land.city && PLANT.test(file) ? solidLeaves(o.material) : o.material });
      }
    }
  let count = 0,
    tris = 0;
  const list = [];
  for (const t of tiles.values()) {
    t.inst.root.updateMatrixWorld(true);
    t.meshes = [];
    t.inst.root.traverse(o => {
      if (!o.isMesh || Array.isArray(o.material) || o.visible === false || /COLLISION|SHADOW|STEALTH/i.test(o.name || o.parent?.name || '')) return;
      // (nor the flash at the guns of what is parked in a city)
      if (/^Street/.test(t.type.name) && /BLAST|MUZZLE/i.test(`${o.name} ${o.parent?.name}`)) return;
      // (from far off, not its lamps and signs)
      const whole = !plain || /^Great/.test(t.type.name);
      if (!whole && (o.geometry.index?.count || 0) < 240 && t.inst.meshByName?.size > 1) return;
      // (`unlit`: lamps whose beam of light looks solid by day)
      if (o.material.userData.additive && land.opts.unlit?.test(t.file)) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      const tuft = tuftOf(o)?.geo,
        from = tuft || o.geometry,
        g = new THREE.BufferGeometry();
      // (the model materials read a tint for each piece: none, but for a city's)
      for (const k in from.attributes) g.setAttribute(k, from.attributes[k]);
      g.setIndex(whole ? from.index : simpler(from));
      if (!g.index?.count && !whole) return;
      if (whole && !tuft) for (const p of o.geometry.groups) g.addGroup(p.start, p.count, p.materialIndex);
      g.boundingBox = from.boundingBox;
      const tint = new Float32Array(t.tint);
      // (a glowing plant's lights are not all as bright as the next one's)
      if (land.opts.glow && o.material.userData.additive) t.at.forEach((w, i) => tint.set([...Array(3).fill(0.3 + 0.55 * (0.5 + 0.5 * noise(w.elements[12] / 37, w.elements[13] / 37))), -1], i * 4));
      g.setAttribute('instanceTint', new THREE.InstancedBufferAttribute(tint, 4));
      if (tuft?.attributes.leaf) g.setAttribute('ground', new THREE.InstancedBufferAttribute(new Float32Array(t.at.flatMap(w => (/^Street/.test(t.type.name) ? TURF : under(w.elements[12], w.elements[13])))), 4));
      const im = new THREE.InstancedMesh(g, tuftOf(o)?.material || o.material, t.at.length);
      t.tall = Math.max(t.tall, (o.geometry.boundingBox.max.z - o.geometry.boundingBox.min.z) * t.scale);
      t.at.forEach((w, i) => im.setMatrixAt(i, m.multiplyMatrices(w, o.matrixWorld)));
      im.computeBoundingSphere();
      im.matrixAutoUpdate = false;
      im.visible = false;
      im.userData.tuft = !!tuft;
      const far = tuft || !t.tree ? null : farLeaves(o.material);
      if (far) im.userData.leaves = [o.material, far];
      group.add(im);
      t.meshes.push(im);
      count++;
      tris += ((g.index?.count || o.geometry.attributes.position.count) / 3) * t.at.length;
    });
    t.far = reach || SEEN.find(([tall]) => t.tall < tall)[1];
    list.push(t);
  }
  group.userData.tiles = list;
  if (land.opts.glow)
    group.userData.lights = list.flatMap(t => {
      const color = lightOf(t.inst.model);
      return color ? t.at.map(w => ({ x: w.elements[12], y: w.elements[13], color, strength: 1 })) : [];
    });
  group.userData.counts = { draws: count, tris: Math.round(tris) };
  return group;
}

// The speeders of `traffic` (sflandtraffic.js), those within REACH of the eye.
async function trafficView(traffic) {
  const REACH = 3600,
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
    at = {};
  let shown = null;
  return {
    root,
    frame(time, dt, eye) {
      // (the battle's clock goes by its steps, thirty a second: drawn, they glide)
      shown = shown === null || Math.abs(time - shown) > 0.3 ? time : shown + dt + (time - shown) * Math.min(1, dt * 3);
      const n = [0, 0, 0];
      for (const l of traffic.lanes) {
        l.cars.forEach((c, k) => {
          traffic.place(l, k, shown, at);
          if (Math.abs(at.x - eye.x) > REACH || Math.abs(at.y - eye.y) > REACH) return;
          m.makeRotationZ(Math.atan2(at.s, at.c)).setPosition(at.x, at.y, at.z);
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

// The battle's ground from above for the radar: its hills lit from one side and lighter the higher they are, its water.
function pictureOf(land) {
  const S = 256,
    cv = document.createElement('canvas');
  cv.width = S;
  cv.height = S;
  const g = cv.getContext('2d'),
    img = g.createImageData(S, S),
    n = { x: 0, y: 0, z: 1 };
  for (let j = 0, o = 0; j < S; j++)
    for (let i = 0; i < S; i++, o += 4) {
      const x = ((i + 0.5) / S - 0.5) * 2 * land.halfX,
        y = (0.5 - (j + 0.5) / S) * 2 * land.halfY,
        h = land.heightAt(x, y),
        wet = land.water !== null && h < land.water;
      land.normalAt(x, y, n);
      const lit = Math.max(0, Math.min(1, 0.55 + (-n.x + n.y) * 0.9)),
        up = Math.max(0, Math.min(1, (h - land.lo) / (land.hi - land.lo))),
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
    // The last of it round each of the pilot's `mates`, who come out one after another: `sight(lag)` is how much cloud there
    // is `lag` seconds before now.
    round(mates, sight, cam) {
      mates.forEach((u, i) => {
        if (tufts.length <= i) {
          const m = new THREE.Mesh(flat, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }));
          m.frustumCulled = false;
          m.renderOrder = 8.9;
          scene.add(m);
          tufts.push(m);
        }
      });
      tufts.forEach((m, i) => {
        const u = mates[i],
          hand = u?.obj && !u.dead && u.hyper?.fly && !u.hyper.out ? handOf(u) : null,
          k = hand ? sight(hand.lag) : 0;
        m.visible = k > 0;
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
      if (!(k > 0)) return;
      gone += dt * 1.1;
      whole.material.color.setRGB(...[air.r, air.g, air.b].map(v => Math.min(0.84, 0.46 + 0.54 * v)));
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

export async function layLandView(renderer, world) {
  const land = world.sfLand,
    env = land.source.environment,
    ticks = [];
  light(env);
  const own = land.opts.made ? land.opts : null,
    haze = own?.haze || HAZE;
  if (own) {
    const [thick, high, tint] = own.low;
    lighting.lowFog.value.set(thick * Math.exp((own.foot ?? own.floor) / high), high);
    lighting.lowTint.value.setRGB(...tint);
  }
  const { material, slot, tick } = await groundMaterial(land.source.terrain);
  if (tick) ticks.push(tick);
  const root = new THREE.Group();
  root.name = 'SfLand';
  root.userData.still = false;
  const ground = groundMesh(land, material, slot);
  root.add(ground);
  if (own) ground.visible = false; // (its own pieces hide it everywhere)
  const water = landWater(await waterOf(land), land, () => world.units);
  if (water) root.add(water);
  const dress = new LandDress(renderer, world, land, root);
  await dress.ready();
  root.add(await layFloors(land, { material, slot }), shadeThings(land, land.city || land.opts.made ? [] : land.things.list, o => isMade(o) && !(land.base || []).some(b => b.x === o.x && b.y === o.y)));
  // (`tile`: a map with many kinds of things, a few of each about, draws them in larger pieces)
  const props = await propsOf(land, land.things.list, own ? 800 : land.opts.tile || 1600);
  root.add(props);
  const glow = props.userData.lights?.length ? landGlow(land, props.userData.lights, land.opts.glow) : null;
  if (glow) root.add(glow);
  // (the same pieces, plainer and plainer the further off they are)
  const plainer = [];
  if (own && !own.near) for (const t of props.userData.tiles) t.far = 14000;
  // (the levels under a city's streets: not where nothing shows of them)
  if (own?.decks)
    for (const t of props.userData.tiles) {
      const o = /^SF_CO_DEEP/.test(t.type.name) && land.things.list.find(o => o.type === t.type);
      if (o) t.deep = { x: o.x, y: o.y, wide: 800, lower: o.top < -700 };
    }
  if (own?.near)
    for (const [k, end] of ['_F', '_G'].entries()) {
      const g = await propsOf(land, land.things.list.filter(o => /^SF_CO_(?!SPEEDER)/.test(o.file)).map(o => ({ ...o, file: o.file.replace('.ALO', end + '.ALO') })), k ? 2400 : 800);
      for (const t of g.userData.tiles) [t.near, t.far] = [own.near[k], 14000];
      root.add(g);
      plainer.push(g);
    }
  if (own?.near) {
    // (the plainest are in larger tiles: where one of those is drawn, none of the others in it is)
    const key = t => `${Math.floor(t.x / 2400)}|${Math.floor(t.y / 2400)}`,
      great = new Map(plainer[1].userData.tiles.map(t => [key(t), t]));
    for (const t of [...props.userData.tiles, ...plainer[0].userData.tiles]) if (/^SF_CO_(?!SPEEDER)/.test(t.type.name)) {
      t.over = great.get(key(t));
      t.far = t.near ? 14000 : own.near[0];
    }
  }
  // (a city's towers, thousands of them, are plainer from a way off)
  const plain = land.city ? await propsOf(land, land.things.list.filter(o => isTower(o.type)), 1600, 12000) : null;
  if (plain) {
    root.add(plain);
    for (const t of plain.userData.tiles) t.near = PLAIN;
    for (const t of props.userData.tiles) if (t.tower) t.far = PLAIN;
  }
  // (a city, and forests, go on past where anyone can fly)
  const far = land.things.skyline,
    skyline = !far.length ? null : land.city ? await propsOf(land, far, 5000, 17000) : await propsOf(land, far, 2400);
  if (skyline) root.add(skyline);
  await skyOf(renderer, land.source, ticks);
  land.picture = pictureOf(land);
  const shadows = new LandShadows(land, lighting.sunDir.value);
  root.add(shadows.root);
  // (the battle's own shadow map is for ships in space, far too coarse for a craft over the ground: this one is instead)
  const sunlight = new SunShadows(land, ground, props.userData.tiles, [...dress.wrecks, ...dress.moving.map(o => ({ ...o, obj: o.holder, z: 0, visualRadius: 60 }))]),
    usual = renderer.updateShadows;
  renderer.updateShadows = function (w, r = this.renderer) {
    if (w === world) sunlight.draw(this, w, r);
    else {
      this.updateShadows = usual;
      this.updateShadows(w, r);
    }
  };
  // (its dust: the haze's colour, a little darker)
  land.dust = lighting.fogTint.value.toArray().map(c => c * 0.8);
  // (what is thrown up off it, as bright as the land is lit)
  const sun = lighting.sunColor.value,
    all = lighting.ambient.value,
    kick = new LandKick(land, ['r', 'g', 'b'].map(k => Math.min(1.15, all[k] + sun[k] * 0.55)));
  await kick.ready();
  kick.burn = (x, y, size) => dress.burn(x, y, size);
  kick.shield = (x, y, z, room, size) => {
    if (!dress.shield?.on(x, y, z, room)) return false;
    dress.shield.splash(x, y, z, size);
    return true;
  };
  kickHits(renderer);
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
    air.draw(fx, eye);
  };
  // (a city's streets, clear of that)
  const holds = land.standing?.[0]?.faction,
    streets = land.city ? await dressStreets(land, (fight?.scenes || []).map(s => ({ ...s, r: s.kind === 'fight' ? 190 : 110 })), fight?.sides?.find(s => s.faction === holds)?.low) : null,
    street = streets && (await propsOf(land, streets.list));
  if (street) {
    root.add(street);
    for (const t of street.userData.tiles) t.far = t.type.far;
    for (const t of [...streets.under, ...streets.paved]) root.add(...t.meshes);
    sunlight.stand(street.userData.tiles, 3);
    if (fight) {
      fight.fires.push(...streets.fires);
      fight.burns = [...(fight.burns || []), ...streets.fires.map(f => [f.x, f.y, 40])];
    }
  }
  const crowd = land.city ? new CityCrowd(land, [props, plain, street, skyline].filter(Boolean)) : null;
  if (crowd) root.add(crowd.root);
  const cloud = diveCloud(renderer.scene),
    black = document.createElement('div');
  black.style.cssText = 'position:fixed;inset:0;background:#000;pointer-events:none;z-index:51;opacity:0;display:none';
  document.body.append(black);
  renderer.scene.add(root);
  const { dispose } = renderer;
  renderer.dispose = function (...a) {
    dress.dispose();
    black.remove();
    cloud.dispose();
    sunlight.dispose();
    water?.userData.dispose?.();
    glow?.userData.dispose();
    return dispose.apply(this, a);
  };
  const traffic = land.traffic ? await trafficView(land.traffic) : null;
  if (traffic) root.add(traffic.root);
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
    water,
    shadows,
    sunlight,
    kick,
    fight,
    dress,
    street,
    crowd,
    air,
    counts: props.userData.counts,
    // (from its cockpit or its hull the pilot sees what the craft does)
    clearView(dt) {
      const { chase, camera, cameraOverride } = renderer,
        own = cameraOverride ? null : chase?.on ? chase.flightPose : null;
      if (!own || (chase.mode !== 'cockpit' && chase.mode !== 'hull')) clear.step(camera, dt, own && { x: own.x, y: own.y, z: own.z, apart: chase.mode.startsWith('cine') });
      cloud.follow(camera, renderer.chase?.inCockpit);
      const lead = way && renderer.chase?.on ? world.units.find(u => u.id === world.possessedEntityId) : null;
      cloud.round(lead?.squad?.fighters.slice(1) || [], lag => arrivalSight(lead, world.time, way.f - lag * 30)?.cloud || 0, camera);
    },
    frame(dt, r) {
      for (const f of ticks) f(dt);
      water?.userData.tick?.(dt);
      glow?.userData.frame(renderer.camera.position);
      shadows.root.visible = !gfx.shadows;
      if (shadows.root.visible) shadows.frame(world, renderer.camera.position);
      const lead = world.possessedEntityId != null ? world.units.find(u => u.id === world.possessedEntityId) : null,
        h = lead?.hyper?.fly ? lead.hyper : null;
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
      air.step(dt, lead, renderer.camera.position);
      fight?.frame(dt);
      lighting.fogRange.value.set(haze[0] * (1 - dress.weather.fog), haze[1]);
      material.uniforms.detail.value = 1;
      if (renderer.chase) renderer.chase.overLand = true;
      const eye = renderer.camera.position;
      for (const t of [...plainer.toReversed().flatMap(g => g.userData.tiles), ...props.userData.tiles, ...(plain?.userData.tiles || []), ...(street?.userData.tiles || []), ...(streets?.under || []), ...(streets?.paved || []), ...(skyline?.userData.tiles || [])]) {
        const d = Math.hypot(t.x - eye.x, t.y - eye.y) - t.wide * 0.7,
          on = (t.on = d < t.far && d >= (t.near ?? -Infinity) && !t.over?.on && (!t.deep || deepSeen(land, t.deep, eye)));
        for (const o of t.meshes) {
          o.visible = on;
          if (o.userData.leaves) o.material = o.userData.leaves[d > THIN[0] ? 1 : 0];
        }
      }
      crowd?.frame(renderer.camera);
      traffic?.frame(world.time, dt, eye);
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
        renderer.scene.children = [root, ...craft.map(u => u.obj).filter(o => o.parent === renderer.scene)];
        try {
          r.render(renderer.scene, eyeOf);
        } finally {
          renderer.scene.children = all;
        }
      });
    }
  });
  return view;
}
