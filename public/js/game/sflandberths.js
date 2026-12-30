// Craft that wait on the landing places of a remade land map. They are the shuttles that the running game or mod brings
// its own troops down with, so they belong to it and need no files of ours. They are only looked at: no shot and no craft
// meets them, and the battle never asks for them. Where they can stand comes with the map (SF_CO_BERTHS.JSON).
import { db } from '../gamedata.js';
import { loadModel } from '../model.js';
import { AnimState, animName, loadALA } from '../ala.js';
import { fetchText } from '../vfs.js';
import * as THREE from 'three';
import { rand } from './sflandmade.js';

export const REACH = 2200; // (from here on none is drawn: it is some ten dots long there)
const TAKEN = 0.72, // (how many of the places have a craft on them)
  KINDS = 5, // (the most kinds: each is a model of its own in memory)
  LONGEST = 260, // (a craft that is longer than this in the land battles is a great ship, no shuttle: it would stand here as a toy)
  LOOK = 0.4, // (seconds between two looks at which are near)
  NEW = 3, // (the most models made at one look)
  SLACK = 200; // (one that stands is kept this much further out, so none comes and goes at the edge)

// The names of the craft that most companies of `types` land with, the usual ones first. A craft of one or two companies
// only is a hero's own, which doesn't wait here for anybody.
export function craftOf(types) {
  const used = new Map();
  for (const t of types)
    for (const name of t.str('Company_Transport_Unit').split(/[,\s]+/)) if (name) used.set(name, (used.get(name) || 0) + 1);
  return [...used]
    .filter(([, n]) => n > 4)
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .map(([name]) => name);
}

// Which of the models `files` (the usual ones first) wait here, each once. lengthOf(file) loads one and says how long it is in
// the land battles, 0 without anything to show; no more are loaded than it takes. None at all where the most usual one has
// nothing to show: such a game brings its troops down in a way of its own, and what is left is not its own.
export async function kindsOf(files, lengthOf) {
  const kinds = [],
    seen = new Set();
  for (const file of files) {
    if (kinds.length === KINDS) break;
    if (seen.has(file.toUpperCase())) continue;
    seen.add(file.toUpperCase());
    const length = await lengthOf(file);
    if (seen.size === 1 && !(length > 0)) break;
    if (length > 0 && length <= LONGEST) kinds.push(file);
  }
  return kinds;
}

// Which of `n` kinds stands where: { x, y, z, a (radians), long, kind } for every place of `places` ([x, y, z, degrees the
// longer side lies along, how long it may be] each) that has one. The same on every page.
export function berthsOf(places, n) {
  const r = rand(2207),
    out = [];
  for (const [x, y, z, a, long] of places) {
    const here = r() < TAKEN,
      kind = Math.floor(r() ** 1.4 * n),
      turned = r() < 0.5 ? Math.PI : 0;
    if (here && n) out.push({ x, y, z, a: (a * Math.PI) / 180 + turned, long, kind });
  }
  return out;
}

// How a model with the bounds `box` stands on a place: its size, how far it is turned and what is under its middle.
export function standOf(box, long) {
  const w = box.max.x - box.min.x,
    d = box.max.y - box.min.y;
  return {
    size: long / Math.max(w, d, 0.001),
    turn: d > w ? -Math.PI / 2 : 0,
    x: (box.min.x + box.max.x) / 2,
    y: (box.min.y + box.max.y) / 2,
    z: box.min.z
  };
}

// The model a craft lands with in the land battles, and its scale there. Null without one.
function landerOf(name) {
  const craft = db.type(name),
    lander = craft && (db.type(craft.str('Landing_Transport_Variant')) || craft),
    file = craft && (craft.str('Land_Model_Name') || lander.str('Land_Model_Name'));
  return file ? { file, scale: lander.num('Scale_Factor', craft.num('Scale_Factor', 1)) } : null;
}

// The bounds of a model as it is posed now, of what one sees of it: its hidden parts and its glows are left out, and the
// parts that hang on several bones (its folded wings) are where those bones have them.
export function posedBox({ root, skins }) {
  const box = new THREE.Box3(),
    at = new THREE.Vector3(),
    part = new THREE.Vector3(),
    bone = new THREE.Matrix4(),
    matsOf = new Map(skins.map(s => [s.mesh, s.mats]));
  root.traverseVisible(o => {
    if (!o.isMesh || o.material.transparent) return;
    const { position, skinIndex, skinWeight } = o.geometry.attributes,
      mats = matsOf.get(o);
    for (let i = 0; i < position.count; i++) {
      at.fromBufferAttribute(position, i);
      if (mats) {
        const x = at.clone();
        at.set(0, 0, 0);
        for (let k = 0; k < 4; k++) {
          const weight = skinWeight.getComponent(i, k);
          if (weight) at.addScaledVector(part.copy(x).applyMatrix4(bone.fromArray(mats, skinIndex.getComponent(i, k) * 16)), weight);
        }
      }
      box.expandByPoint(at.applyMatrix4(o.matrixWorld));
    }
  });
  return box;
}

const boxes = new Map(); // (file -> its bounds once it is down, the same for each copy)

// Such a model as it stands once it is down, its wings folded and its feet out, and its bounds. Null without the clip.
async function landed(file) {
  const [inst, clip] = await Promise.all([
    loadModel(file).catch(() => null),
    Promise.resolve(loadALA(animName(file, 'LAND'))).catch(() => null)
  ]);
  if (!inst || !clip) return null;
  new AnimState(inst, clip).step(1e4);
  inst.root.updateMatrixWorld(true);
  if (!boxes.has(file)) boxes.set(file, posedBox(inst));
  return { root: inst.root, box: boxes.get(file) };
}

// Which craft stands on which of `berths` as the eye moves. `make(kind)` gives a new model, or a promise of one. Only the
// places near the eye have one, and one that is left behind goes on to the next place that wants its kind.
export class Berths {
  constructor(berths, make) {
    this.berths = berths;
    this.make = make;
    this.spare = new Map(); // (kind -> the models nobody has)
    this.made = 0;
  }

  // Puts models where the eye comes near, the nearest first and at most `most` new ones; `put(model, berth)` places one,
  // `drop(model)` hides it.
  look(eye, put, drop, most = NEW) {
    const near = [];
    for (const b of this.berths) {
      const d = Math.hypot(b.x - eye.x, b.y - eye.y, b.z - eye.z);
      if (d < REACH) near.push([d, b]);
      else if (b.model && d > REACH + SLACK) {
        drop(b.model);
        this.spareOf(b.kind).push(b.model);
        b.model = null;
      }
    }
    near.sort((a, b) => a[0] - b[0]);
    for (const [, b] of near) {
      if (b.model || b.asked) continue;
      const model = this.spareOf(b.kind).pop();
      if (model) put((b.model = model), b);
      else if (most-- > 0) {
        b.asked = true;
        this.made++;
        Promise.resolve(this.make(b.kind)).then(m => {
          if (!m) return; // (its place stays asked for, and empty)
          b.asked = false;
          put((b.model = m), b);
        });
      }
    }
  }

  spareOf(kind) {
    if (!this.spare.has(kind)) this.spare.set(kind, []);
    return this.spare.get(kind);
  }
}

// Draws those near the eye. Null where the map has no such places, or the game no such craft.
export async function berthView() {
  const text = await fetchText('SF_CO_BERTHS.JSON').catch(() => null);
  if (!text) return null;
  const landers = craftOf(db.types.values()).map(landerOf).filter(Boolean),
    scales = new Map(landers.map(l => [l.file, l.scale])),
    kinds = await kindsOf([...scales.keys()], async file => {
      const model = await landed(file),
        size = model && !model.box.isEmpty() ? model.box.getSize(new THREE.Vector3()) : null;
      return size ? Math.max(size.x, size.y) * scales.get(file) : 0;
    });
  if (!kinds.length) return null;
  const root = new THREE.Group(),
    make = async kind => {
      const model = await landed(kinds[kind]);
      if (!model) return null;
      const place = new THREE.Group(),
        craft = new THREE.Group(); // (a model may have a size of its own)
      place.userData.box = model.box;
      place.userData.craft = craft;
      craft.add(model.root);
      place.add(craft);
      root.add(place);
      return place;
    },
    put = (place, b) => {
      const s = standOf(place.userData.box, b.long),
        craft = place.userData.craft;
      craft.position.set(-s.x * s.size, -s.y * s.size, -s.z * s.size);
      craft.scale.setScalar(s.size);
      place.position.set(b.x, b.y, b.z);
      place.rotation.z = b.a + s.turn;
      place.visible = true;
    },
    drop = place => {
      place.visible = false;
    },
    berths = new Berths(berthsOf(JSON.parse(text), kinds.length), make);
  let wait = 0;
  return {
    root,
    frame(dt, eye) {
      if ((wait -= dt) > 0) return;
      wait = LOOK;
      berths.look(eye, put, drop);
    }
  };
}
