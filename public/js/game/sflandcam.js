// No view of a ground raid (sfland.js) is from under its ground or water. One that shows something (a cutscene's shot, the
// view of a craft that was lost) is not from inside a building or a tree or from behind a hill either: it is raised as far as
// that takes, and turned to what it showed. A shot of a craft is not raised over trees, or the craft would be lost under
// them: it comes in closer to it. Asked once a frame, when whatever holds the camera has placed it (render.js).
// A view of the pilot's own craft stays under the trees with it: it comes in closer instead (ownView). Any other camera is
// left where it was put. None of them goes up and down again from one frame to the next.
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
  // how far round a tree's middle its leaves reach, and how steeply a view of a building may look down over trees (1: 45 degrees)
  crown: 60,
  steep: 0.8,
  // a view that moved further than this in a frame is another one
  cut: 220,
  // how quickly a shot is raised and let down again (a second), and how far ahead of it is looked for what it must rise over
  // (seconds, at the speed it goes)
  up: 3.5,
  down: 0.8,
  ahead: [0, 0.3, 0.6, 0.9],
  // a view of the pilot's own craft: how quickly it comes in from behind a tree, the chase view and a cinematic one, how
  // quickly that goes back out, and how quickly it rises over the top of what it flies over
  into: 18,
  near: 9,
  // (looked for that long ahead (s), at the speed a shot goes: a trunk is by in a moment)
  soon: [0.12, 0.24],
  // how far from the middle of the picture a shot leaves its craft (radians)
  aside: 0.12,
  out: 3.2,
  over: 7,
  // what stands no higher than this on the ground, a gun, a cinematic view rises over from before it, as up a slope
  low: 60
};

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _c = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _q = new THREE.Quaternion();

// Turns `cam` to (x, y, z), upright, and notes that, and what it shows if that is not there (`of`: x, y and z). `size`: that
// is a craft, so large; `by`: the place no tree may stand before, if that is not the craft itself.
export function showPoint(cam, x, y, z, of = null, size = 0, by = of) {
  cam.up.set(0, 0, 1);
  cam.lookAt(x, y, z);
  const seen = (cam.userData ||= {});
  (seen.shows ||= new THREE.Vector3()).set(x, y, z);
  (seen.of ||= new THREE.Vector3()).set(of ? of.x : x, of ? of.y : y, of ? of.z : z);
  seen.size = size;
  if (by) (seen.by ||= new THREE.Vector3()).set(by.x, by.y, by.z);
  seen.showing = true;
}

// Whether a craft that is so large, at `p` and heading that way, is among trees, or will be within `far`: a camera that waits
// for it there would see only them.
export function amongTrees(land, p, heading, far) {
  if (!land?.things) return false;
  const c = Math.cos(heading),
    s = Math.sin(heading);
  for (let k = 0; k <= 12; k++)
    for (const o of [-24, -8, 8, 24]) {
      const x = p.x + (c * far * k) / 12 - s * o,
        y = p.y + (s * far * k) / 12 + c * o,
        z = Math.max(p.z, land.surfaceAt(x, y) + VIEW.clear);
      if (land.things.hit(x, y, z + 300, x + 0.01, y, z) >= 0 && land.things.met.plant) return true;
    }
  return false;
}

// What `step` is told of the pilot's own craft by the view that follows it (ChaseView), or null when no craft is followed:
// where it is and heads, which view, its size, and how much of its way out the chase view was let go.
export function ownCraft(chase) {
  const { on, flightPose: f, pivot: p, mode, size, camClipFrac: clip } = chase || {};
  return on && f ? { x: p.x, y: p.y, z: p.z, heading: f.heading, apart: mode.startsWith('cine'), mode, clip, size } : null;
}

// How high the first thing under (x, y, from) is, or -Infinity: `g` is the ground there.
function thingUnder(land, x, y, from, g) {
  const t = land.things && from > g ? land.things.hit(x, y, from, x + 0.01, y, g) : -1;
  return t >= 0 ? from + (g - from) * t : -Infinity;
}

// How high the top of whatever stands on `land` over (x, y) is, or the ground there; `z`: from how high it is looked for.
// `bare`: the ground and the raid's own buildings alone.
function topAt(land, x, y, z, bare = false) {
  const g = land.surfaceAt(x, y);
  let top = bare ? g : Math.max(g, thingUnder(land, x, y, Math.max(z, g) + 260, g));
  for (const f of land.footings || []) {
    const dx = x - f.x,
      dy = y - f.y;
    if (Math.abs(dx * f.c + dy * f.s) < f.hu + 8 && Math.abs(dy * f.c - dx * f.s) < f.hv + 8) top = Math.max(top, g + f.shape.box[5] * f.m[10]);
  }
  return top;
}

// How high a slope up to the top of what is low there (a gun of the raid) is over (x, y), or -Infinity: at 45 degrees from
// where topAt has its edge.
function slopeAt(land, x, y) {
  let top = -Infinity;
  for (const f of land.footings || []) {
    const dx = x - f.x,
      dy = y - f.y,
      tall = f.shape.box[5] * f.m[10];
    if (tall > VIEW.low) continue;
    const off = Math.hypot(Math.max(0, Math.abs(dx * f.c + dy * f.s) - f.hu - 8), Math.max(0, Math.abs(dy * f.c - dx * f.s) - f.hv - 8));
    if (off < tall) top = Math.max(top, tall - off);
  }
  return land.surfaceAt(x, y) + top;
}

// The least height a view may have over (x, y).
export function leastAt(land, x, y, z, clear = VIEW.clear, bare = false) {
  let top = topAt(land, x, y, z, bare);
  if (clear > VIEW.chase) for (let k = 0; k < 6; k++) top = Math.max(top, land.surfaceAt(x + Math.cos(k * 1.047) * VIEW.about, y + Math.sin(k * 1.047) * VIEW.about));
  return top + clear;
}

// Whether a hill is between a view at (x, y, z) and what it shows, `at`.
const hidden = (land, x, y, z, at) => land.hitGround(x, y, z, x + (at.x - x) * 0.94, y + (at.y - y) * 0.94, z + (at.z - z) * 0.94 + 4) >= 0;

// How high a view over (x, y) must be to look over the trees before it at `at`, a building: over the crown of each whose
// middle is within VIEW.crown of the line there (only the trunk may be solid), but never more steeply down than VIEW.steep.
export function overTrees(land, x, y, at) {
  const dx = at.x - x,
    dy = at.y - y,
    l2 = dx * dx + dy * dy || 1;
  let high = -Infinity;
  for (const t of land.things?.solid || []) {
    if (!t.plant || t.tall < 30) continue;
    const k = Math.max(0, ((t.x - x) * dx + (t.y - y) * dy) / l2);
    // (those that stand about the building itself are left)
    if (k > 0.6 || Math.hypot(x + dx * k - t.x, y + dy * k - t.y) > VIEW.crown) continue;
    high = Math.max(high, (t.top + VIEW.clear - at.z * k) / (1 - k));
  }
  return Math.min(high, at.z + Math.sqrt(l2) * VIEW.steep);
}

export class ClearView {
  constructor(land) {
    this.land = land;
    this.lift = 0;
    this.was = new THREE.Vector3();
    this.went = 0; // how far it moved in the last frame
    this.rise = 0; // how fast a shot is being raised
    this.goes = new THREE.Vector3(); // how fast a shot of a craft goes
    // a view of the pilot's own craft: which one, how much of its way out from the craft it is let go (and how fast that
    // changes), how far it is raised over what is under it, and where a camera that stands still was moved to
    this.mode = null;
    this.arm = 1;
    this.clip = 1;
    this.pace = 0;
    this.over = 0;
    this.spot = new THREE.Vector3();
  }
  // Raises `cam` as far as it must be. `chase`: a view of the pilot's own craft, and where that is.
  step(cam, dt, chase = null) {
    const p = cam.position,
      { land, was } = this,
      showing = !chase && cam.userData.showing,
      at = showing ? cam.userData.shows : null,
      // (a shot of a craft: trees are no matter of height to it)
      craft = !!at && cam.userData.size > 0;
    cam.userData.showing = false;
    cam.userData.land = land; // (for the shots to come: frameShot)
    const went = was.distanceTo(p),
      // (one shot may follow another from close by)
      cut = went > (at ? Math.min(VIEW.cut, 40 + 3 * this.went) : VIEW.cut) || !!at !== !!this.shown,
      still = went < 0.01,
      s = Math.min(0.1, dt || 0);
    if (at) _a.copy(p).sub(was).divideScalar(s || 1); // how fast it goes
    if (craft) this.goes.copy(_a);
    was.copy(p);
    this.went = cut ? 0 : went;
    this.shown = !!at;
    if (chase) this.lift = this.ownView(cam, dt, chase, cut || (chase.mode || 'chase') !== this.mode, still);
    else this.mode = null;
    if (at) {
      let need = 0;
      for (const t of cut ? [0] : VIEW.ahead) need = Math.max(need, leastAt(land, p.x + _a.x * t, p.y + _a.y * t, p.z, VIEW.clear, craft) - p.z - Math.max(0, _a.z * t));
      for (let k = 0; k < VIEW.most && hidden(land, p.x, p.y, p.z + need, cam.userData.of); k++) need += VIEW.step;
      if (!craft) need = Math.max(need, overTrees(land, p.x, p.y, cam.userData.of) - p.z);
      if (cut) (this.lift = need), (this.rise = 0);
      else {
        // (as by a spring that does not swing past, up in time and slowly down: over a wood it stays up between the trees;
        // one that still rises when nothing more is ahead first comes to rest)
        const rises = this.rise > 1 && need < this.lift,
          w = rises || need > this.lift ? VIEW.up : VIEW.down;
        if (rises) need = this.lift;
        const k = Math.exp(-w * s),
          d = this.lift - need,
          v = this.rise + w * d;
        this.lift = need + (d + v * s) * k;
        this.rise = (this.rise - w * v * s) * k;
      }
      // (never lower than the ground under it, however fast that comes)
      let g = land.surfaceAt(p.x, p.y);
      for (let k = 0; k < 6; k++) g = Math.max(g, land.surfaceAt(p.x + Math.cos(k * 1.047) * VIEW.about, p.y + Math.sin(k * 1.047) * VIEW.about));
      this.lift = Math.max(this.lift, g + VIEW.clear - p.z, 0);
    } else if (!chase) this.lift = Math.max(0, land.surfaceAt(p.x, p.y) + VIEW.chase - p.z);
    if (craft) {
      p.z += Math.max(0, this.lift);
      this.closer(cam.userData.by, p, cam.userData.size, s, cut);
      // (from closer by, the craft would be at the picture's edge, or out of it)
      _a.copy(at).sub(p).normalize();
      _b.copy(cam.userData.of).sub(p).normalize();
      const off = _a.angleTo(_b);
      if (off > VIEW.aside) _a.lerp(_b, 1 - VIEW.aside / off);
      cam.lookAt(_a.add(p));
      return;
    }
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

  // Brings `p` in along its line to `at` until no tree stands between, quickly but not at once: `size` is the craft's there.
  closer(at, p, size, s, cut) {
    _a.copy(p).sub(at);
    const far = _a.length() || 1;
    let want = 1;
    const meets = t => this.tree && (want = Math.min(want, Math.max(Math.min(0.95, (size * 2.2) / far), t - Math.min(0.45, 5.5 / far))));
    for (const o of [0, -7, 7]) meets(this.between(at, p, o));
    if (!cut) for (const t of VIEW.soon) meets(this.between(_c.copy(at).addScaledVector(this.goes, t), _d.copy(p).addScaledVector(this.goes, t)));
    if (cut) (this.arm = want), (this.pace = 0);
    else {
      if (want > this.arm) want = this.arm + (want - this.arm) * (1 - Math.exp(-VIEW.out * s));
      this.draw(want, VIEW.near, s);
    }
    p.copy(at).addScaledVector(_a, this.arm);
  }
  // The arm goes to `want` as by a spring that does not swing past.
  draw(want, w, s) {
    const k = Math.exp(-w * s),
      d = this.arm - want,
      v = this.pace + w * d;
    this.arm = want + (d + v * s) * k;
    this.pace = (this.pace - w * v * s) * k;
  }

  // The first thing between `at` and `p`, as a share of the way (1: none), and whether that is a tree (this.tree).
  between(at, p, side = 0) {
    const dx = p.x - at.x,
      dy = p.y - at.y,
      l = side / (Math.hypot(dx, dy) || 1),
      t = this.land.things ? this.land.things.hit(at.x, at.y, at.z, p.x - dy * l, p.y + dx * l, p.z) : -1;
    this.tree = t >= 0 && this.land.things.met.plant;
    return t >= 0 ? t : 1;
  }

  // A view of the pilot's own craft (`chase`, ownCraft; `clip`: the share of its way out the chase view was let go by what
  // is behind the craft, chaseview.js). Under trees it is not raised over them: it comes in along
  // its line to the craft until none is between, quickly but not at once. Says how far it must still be raised: over the
  // ground and what it has under it, and over a building that stands between, as ever.
  ownView(cam, dt, chase, cut, still) {
    const { land } = this,
      p = cam.position,
      s = Math.min(0.1, dt || 0),
      flyby = chase.mode === 'cine0';
    this.mode = chase.mode || 'chase';
    if (flyby) {
      // (it stands still and the craft comes by: it is only kept out of a tree beside the craft's line, once for each place)
      if (cut || !still) {
        const f = Math.max(0, (p.x - chase.x) * Math.cos(chase.heading) + (p.y - chase.y) * Math.sin(chase.heading));
        _a.set(chase.x + Math.cos(chase.heading) * f, chase.y + Math.sin(chase.heading) * f, p.z);
        const t = this.between(_a, p);
        this.spot.set(0, 0, 0);
        if (this.tree) this.spot.copy(_a).sub(p).multiplyScalar(1 - Math.max(0.3, t - 0.3));
      }
      // (turned to the craft from there)
      _a.set(chase.x, chase.y, chase.z).sub(p).normalize();
      p.add(this.spot);
      _b.set(chase.x, chase.y, chase.z).sub(p).normalize();
      cam.quaternion.premultiply(_q.setFromUnitVectors(_a, _b));
    } else {
      const clip = chase.apart ? 1 : Math.max(0.05, chase.clip ?? 1);
      _a.set(p.x - chase.x, p.y - chase.y, p.z - chase.z).divideScalar(clip);
      const far = _a.length() || 1;
      _b.set(chase.x, chase.y, chase.z).add(_a);
      let want = clip,
        tree = false;
      for (const o of [0, -7, 7]) {
        const t = this.between(chase, _b, o);
        if (!this.tree) continue;
        tree = true;
        if (chase.apart) want = Math.min(want, Math.max(Math.min(0.95, (chase.size * 1.15) / far), t - Math.min(0.45, 5.5 / far)));
      }
      const met = !tree && clip < this.clip - 0.001;
      this.clip = clip;
      // (the chase view's own way back out is eased already; once the tree is by, it comes in no further)
      if (chase.apart && want > this.arm) want = this.arm + (want - this.arm) * (1 - Math.exp(-VIEW.out * s));
      else if (!tree && !met && want < this.arm) want = this.arm;
      // (out of a building or a hill at once, as ever)
      if (cut || (met && want < this.arm)) (this.arm = want), (this.pace = 0);
      else this.draw(want, chase.apart ? VIEW.near : VIEW.into, s);
      p.set(chase.x, chase.y, chase.z).addScaledVector(_a, this.arm);
    }
    const clear = chase.apart ? VIEW.clear : VIEW.chase,
      g = land.surfaceAt(p.x, p.y),
      least = Math.max(leastAt(land, p.x, p.y, p.z, clear, true), chase.apart ? slopeAt(land, p.x, p.y) + clear : -Infinity) - p.z,
      top = thingUnder(land, p.x, p.y, Math.max(p.z, g) + 260, g);
    let over = 0;
    if (top > p.z) {
      const t = this.between(chase, p);
      if (t < 1 && !this.tree && !flyby) return (this.over = Math.max(least, top + clear - p.z));
      over = thingUnder(land, p.x, p.y, p.z, g) + (VIEW.chase - p.z);
    } else over = top + clear - p.z;
    over = Math.max(0, over);
    this.over = cut ? over : this.over + (over - this.over) * (1 - Math.exp(-VIEW.over * s));
    return Math.max(0, least, this.over);
  }
}
