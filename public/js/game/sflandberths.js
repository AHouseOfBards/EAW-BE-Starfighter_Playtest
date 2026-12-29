// Craft that wait on the landing places of a remade land map. They are the shuttles that the running game or mod brings
// its own troops down with, so they belong to it and need no files of ours. They are only looked at: no shot and no craft
// meets them, and the battle never asks for them. Where they can stand comes with the map (SF_CO_BERTHS.JSON).
import { db } from '../gamedata.js';
import { loadModel } from '../model.js';
import { fetchText } from '../vfs.js';
import * as THREE from 'three';
import { rand } from './sflandmade.js';

export const REACH = 2200; // (from here on none is drawn: it is some ten dots long there)
const TAKEN = 0.72, // (how many of the places have a craft on them)
  KINDS = 5, // (the most kinds: each is a model of its own in memory)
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
    .slice(0, KINDS)
    .map(([name]) => name);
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

const modelOf = async name => {
  const t = db.type(name),
    file = t?.str('Land_Model_Name') || t?.str('Space_Model_Name');
  return file ? loadModel(file).catch(() => null) : null;
};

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
  const names = [];
  for (const name of craftOf(db.types.values())) if (await modelOf(name)) names.push(name);
  if (!names.length) return null;
  const root = new THREE.Group(),
    make = async kind => {
      const inst = await modelOf(names[kind]);
      if (!inst) return null;
      inst.root.updateMatrixWorld(true);
      const place = new THREE.Group(),
        craft = new THREE.Group(); // (a model may have a size of its own)
      place.userData.box = new THREE.Box3().setFromObject(inst.root);
      place.userData.craft = craft;
      craft.add(inst.root);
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
    berths = new Berths(berthsOf(JSON.parse(text), names.length), make);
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
