// Land maps of our own that stand in for the game's old ones, in every game and mod: each has its folder in SFMAPS, with a
// map file as the game's own (MAP.TED), its models and pictures, and MAP.JSON: what its things are (`types`), where the
// raid's buildings stand (`sites`), the ways to fly under its trees (`ways`, each with the `gaps` in the roof over it), and which height is the battle's 0 (`base`).
// The folder is beside the game's files, so these are asked for as the game's are, by a path that leads out of those.
// (A folder's and a file's name in capitals: that is how models are asked for, and some systems tell the two apart.)
import { fetchText } from '../vfs.js';
import { fileError } from './sfalive.js';
import { db } from '../gamedata.js';
import * as THREE from '../../vendor/three/build/three.module.js';
import { AnimState, loadALA } from '../ala.js';
import { betaMap } from './sfbetamaps.js';
import { madeTypes } from './sflandmade.js';

// Ground that no height map can hold (a cave with the mountain over it, a crevasse's walls) is a thing of its own, a type
// with `ground`, at the map's own heights; under it the map's ground is let down to the bottom of the hollow. A way has a
// `roof` where nobody can climb out of it. `exact`: the ground is as it is meant to be, however steep.
const AT = '../../../../SFMAPS/';
// (not finished yet: only a flight from the beta maps' own section is on it, everything else is on the game's map)
const REMAKES = { '_MP_LAND_ENDOR.TED': 'ENDOR' };

// Stops the load where a model of the map's own did not come, `modelOf` giving a model file's data: a wood with holes in it
// is no map. (One of the game's own that a mod lacks is only left out.)
export function allThere(made, modelOf) {
  const files = [...new Set(made.types.map(t => t.model).filter(f => f.includes('/')))],
    lost = files.filter(f => !modelOf(f)).map(f => f.split('/').pop());
  if (lost.length) throw new Error(`${lost.length} of the map's ${files.length} models did not load: ${lost.slice(0, 5).join(', ')}`);
}

// The things of a map of our own that stand as one of the game's animations leaves them (a type's `pose`: a shuttle that has
// landed), or whose colours are changed (`tint`: what they are multiplied by): made.posed, each such type's model that way. `modelOf` gives a model file's data, loaded before.
export async function poseThings(made, modelOf) {
  made.posed = new Map();
  for (const t of made.types) {
    const model = tinted((t.pose || t.tint) && modelOf(t.model), t.tint),
      anim = model && t.pose && (await loadALA(t.pose));
    if (model && !t.pose) made.posed.set(t.name, model);
    if (!anim) continue;
    const m = new THREE.Matrix4(),
      bones = model.bones.map(b => {
        const o = {
          name: b.name,
          visible: b.visible,
          userData: {},
          position: new THREE.Vector3(),
          quaternion: new THREE.Quaternion(),
          scale: new THREE.Vector3()
        };
        m.set(...b.matrix, 0, 0, 0, 1).decompose(o.position, o.quaternion, o.scale);
        return o;
      });
    new AnimState({ bones, boneByName: new Map(bones.map(b => [b.name.toUpperCase(), b])), syncFromBones() {} }, anim, {
      whole: true
    }).seek(1);
    made.posed.set(t.name, {
      ...model,
      bones: model.bones.map((b, i) => {
        const e = m.compose(bones[i].position, bones[i].quaternion, bones[i].scale).elements;
        return { ...b, visible: bones[i].visible, matrix: [0, 1, 2].flatMap(r => [e[r], e[r + 4], e[r + 8], e[r + 12]]) };
      })
    });
  }
}

function tinted(model, tint) {
  if (!model || !tint) return model;
  const paint = m => ({ ...m, params: { ...m.params, Diffuse: (m.params?.Diffuse || [1, 1, 1, 1]).map((v, c) => v * (tint[c] ?? 1)) } });
  return {
    ...model,
    meshes: model.meshes.map(m => ({ ...m, subs: m.subs?.map(q => (q.material ? { ...q, material: paint(q.material) } : q)) }))
  };
}

// Turns `map` half round about its middle, sun, sky and all.
function turned(map) {
  const t = map.terrain,
    side = (t.size - 1) * 20,
    back = p => [side - p[0], side - p[1], ...p.slice(2)],
    away = p => p && [-p[0], -p[1], p[2]];
  for (const k of ['heights', 'layerIndex', 'shade', 'passability']) t[k]?.reverse();
  [map.playMin, map.playMax] = [back(map.playMax), back(map.playMin)];
  for (const o of map.objects) (o.pos = back(o.pos)), (o.rot = [o.rot[0], o.rot[1], o.rot[2] + 180]);
  for (const e of new Set([map.environment, ...(map.environments || [])])) {
    if (!e) continue;
    e.lights = e.lights.map(l => ({ ...l, dir: away(l.dir), nativeDir: away(l.nativeDir) }));
    e.skyAngles = Object.fromEntries(Object.entries(e.skyAngles || {}).map(([k, [x, z]]) => [k, [x, z + 180]]));
  }
  map.made.turned = true;
  const m = map.made,
    flip = p => [-p[0], -p[1]];
  for (const k in m.sites) m.sites[k] = m.sites[k].map(flip);
  for (const w of m.ways) {
    w.line = w.line.map(flip);
    w.gaps = w.gaps?.map(g => ({ ...g, x: -g.x, y: -g.y }));
  }
}

// The remake of land map `file`, read by `load` (ted.js loadMap), or null where there is none. `made`: its MAP.JSON. Its
// attackers come from the left; `other`: from the right in this battle, so it is turned round.
export async function remakeOf(file, load, other = false) {
  // (one that is no game's map has its things made known here, before it is read; one read earlier than that is read again)
  if (madeTypes(file)) return load(file);
  const own = betaMap(file) && REMAKES[file.toUpperCase()];
  if (!own) return null;
  // (whoever chose it is told what is missing: the ordinary map in its place would only look like a fault)
  const text = await fetchText('Data/Art/Maps/' + AT + own + '/MAP.JSON');
  if (!text) throw fileError(AT + own + '/MAP.JSON is not there');
  const made = JSON.parse(text);
  // (known before the map is read, which names them by a number. They have nothing from the game's own props: made after the
  // first of them, a mod's prop that lets birds go gave five to every tree of a wood, until the page's memory was full)
  for (const t of made.types)
    db.derive(
      t.name,
      { tag: 'Props_Made' },
      {
        Land_Model_Name: t.model,
        Land_Terrain_Model_Mapping: 'None, None',
        Scale_Factor: t.scale || 1,
        ...(t.still ? { SF_Still: 'Yes' } : {}),
        Behavior: 'DUMMY',
        LandBehavior: 'DUMMY',
        Is_Marker: 'No'
      }
    ).parent = null;
  const map = await load(AT + own + '/MAP.TED').catch(e => {
    throw new Error(`the map could not be read (SFMAPS/${own}/MAP.TED): ${e?.message || e}`);
  });
  // (one cut short has no ground in it, and the game's own map must not stand in for it)
  if (!map.terrain) throw fileError(`${AT}${own}/MAP.TED has no ground in it: the file is damaged`);
  map.file = file;
  map.made = made;
  if (other) turned(map);
  return map;
}
