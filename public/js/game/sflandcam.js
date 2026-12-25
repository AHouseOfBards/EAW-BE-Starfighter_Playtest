// No view of a ground raid (sfland.js) is from under its ground or water, or from inside a hill, a building or a tree; and one
// that shows something (a cutscene's shot, the view of a craft that was lost) is not from behind a hill either. Asked once
// a frame, when whatever holds the camera has placed it (render.js): it is raised as far as that takes, and turned to what it showed.
import * as THREE from 'three';

export const VIEW = {
  // how high over what is under it, and how far round that is looked at
  clear: 14,
  about: 26,
  // a chase view goes lower: it follows a craft that skims the ground
  chase: 5,
  // the steps it is raised by to see over a hill, and the most of them
  step: 24,
  most: 40,
  // a view that moved further than this in a frame is another one
  cut: 220,
  // how quickly it is raised and let down again (a second)
  ease: 2.2
};

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _q = new THREE.Quaternion();

// Turns `cam` to (x, y, z), upright, and notes that, and what it shows if that is not there (`of`: x, y and z).
export function showPoint(cam, x, y, z, of = null) {
  cam.up.set(0, 0, 1);
  cam.lookAt(x, y, z);
  const seen = (cam.userData ||= {});
  (seen.shows ||= new THREE.Vector3()).set(x, y, z);
  (seen.of ||= new THREE.Vector3()).set(of ? of.x : x, of ? of.y : y, of ? of.z : z);
  seen.showing = true;
}

// How high the top of whatever stands on `land` over (x, y) is, or the ground there; `z`: from how high it is looked for.
function topAt(land, x, y, z) {
  const g = land.surfaceAt(x, y),
    from = Math.max(z, g) + 260,
    t = land.things ? land.things.hit(x, y, from, x + 0.01, y, g) : -1;
  let top = t >= 0 ? from + (g - from) * t : g;
  for (const f of land.footings || []) {
    const dx = x - f.x,
      dy = y - f.y;
    if (Math.abs(dx * f.c + dy * f.s) < f.hu + 8 && Math.abs(dy * f.c - dx * f.s) < f.hv + 8) top = Math.max(top, g + f.shape.box[5] * f.m[10]);
  }
  return top;
}

// The least height a view may have over (x, y).
export function leastAt(land, x, y, z, clear = VIEW.clear) {
  let top = topAt(land, x, y, z);
  if (clear > VIEW.chase) for (let k = 0; k < 6; k++) top = Math.max(top, land.surfaceAt(x + Math.cos(k * 1.047) * VIEW.about, y + Math.sin(k * 1.047) * VIEW.about));
  return top + clear;
}

// Whether a hill is between a view at (x, y, z) and what it shows, `at`.
const hidden = (land, x, y, z, at) => land.hitGround(x, y, z, x + (at.x - x) * 0.94, y + (at.y - y) * 0.94, z + (at.z - z) * 0.94 + 4) >= 0;

export class ClearView {
  constructor(land) {
    this.land = land;
    this.lift = 0;
    this.was = new THREE.Vector3();
  }
  // Raises `cam` as far as it must be. `chase`: a view of the pilot's own craft, and where that is.
  step(cam, dt, chase = null) {
    const p = cam.position,
      { land, was } = this,
      showing = !chase && cam.userData.showing,
      at = showing ? cam.userData.shows : null;
    cam.userData.showing = false;
    const cut = was.distanceTo(p) > VIEW.cut || !!at !== !!this.shown;
    was.copy(p);
    this.shown = !!at;
    let need = 0;
    if (at) {
      const least = leastAt(land, p.x, p.y, p.z) - p.z;
      need = Math.max(0, least);
      for (let k = 0; k < VIEW.most && hidden(land, p.x, p.y, p.z + need, cam.userData.of); k++) need += VIEW.step;
      this.lift = cut ? need : this.lift + (need - this.lift) * (1 - Math.exp(-VIEW.ease * Math.min(0.1, dt || 0)));
      // (never lower than what is under it, however fast that comes)
      this.lift = Math.max(this.lift, least, 0);
    } else this.lift = Math.max(0, leastAt(land, p.x, p.y, p.z, chase && !chase.apart ? VIEW.chase : VIEW.clear) - p.z);
    if (!(this.lift > 0.01)) return;
    if (at) {
      p.z += this.lift;
      cam.lookAt(at);
      return;
    }
    if (chase?.apart) {
      // (it turns as far as keeps the craft where it was in the picture)
      const far = Math.max(1, p.distanceTo(_b.set(chase.x, chase.y, chase.z)));
      cam.getWorldDirection(_a);
      _b.copy(_a).multiplyScalar(far);
      _b.z -= this.lift;
      cam.quaternion.premultiply(_q.setFromUnitVectors(_a, _b.normalize()));
    }
    p.z += this.lift;
  }
}
