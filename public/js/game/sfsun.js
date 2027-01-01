// The sun as the pilots of the Starfighter modes see it: how much of its disc is clear of what stands in front of it, the
// ground, buildings and trees of a land map, or rocks, stations and ships in space. The lens flare fades by it (render.js
// sunBlocked), and so does the sunlight in the cabin (sfcockpitlook.js lightCabin).
import * as THREE from 'three';
import { lighting } from '../model.js';
import { coverIn } from './sfordnance.js';

// Of the frame on show: which way the sun is from the eye, how much of its disc is seen (0 to 1), and whether storm
// clouds hide it (they are in the sun's colour already); `day`: 0 to 1, over a land map by day, where the haze is pale
// and the sun far stronger than the sky (a moon is not); `sky`: how much
// of the sky overhead is open, 0 under a roof.
export const sunNow = { dir: new THREE.Vector3(0, 0, 1), seen: 1, storm: false, day: 0, sky: 1 };

// Straight up, and four ways well up: a bridge or a wall takes some of the sky, a roof all of it.
export const UP = [[0, 0, 1], [0.6, 0, 0.8], [0, 0.6, 0.8], [-0.6, 0, 0.8], [0, -0.6, 0.8]].map(d => new THREE.Vector3(...d));

// The disc is asked at five points, one a frame: it goes behind an edge bit by bit.
const DISC = [[0, 0], [0.009, 0.004], [-0.004, 0.009], [-0.009, -0.004], [0.004, -0.009]],
  FAR = 14000, // how far off a hill still hides the sun (units)
  JUMP = 400; // the eye moved so far in one frame: another view, asked at all five at once
const open = [1, 1, 1, 1, 1],
  above = [1, 1, 1, 1, 1],
  _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _d = new THREE.Vector3(),
  _eye = new THREE.Vector3(),
  _was = new THREE.Vector3(Infinity, 0, 0);
let turn = 0,
  of = null;

// Whether the thing `u`, a ball `r` wide about where it is, stands on the line from `o` along `d`, and its hull does too.
function meets(world, u, r, o, d) {
  const x = u.x - o.x,
    y = u.y - o.y,
    z = (u.z || 0) - o.z,
    t = x * d.x + y * d.y + z * d.z;
  if (t < -r || x * x + y * y + z * z - t * t > r * r) return false;
  // (a thing with no shape to ask is taken as a ball, a little smaller than it reaches)
  if (typeof world.meshStepNormal !== 'function' || !(u.rawModel || u.coll || u.hpShapeColl || u.hpColl)) return t > 0 && x * x + y * y + z * z - t * t < r * r * 0.49;
  const e = Math.max(t, 0) + r * 1.1;
  return world.meshStepNormal(u, o.x, o.y, o.z, o.x + d.x * e, o.y + d.y * e, o.z + d.z * e, null) >= 0;
}

// Whether anything stands between `o` and the open sky that way, `d`.
export function shut(world, o, d) {
  const land = world.sfLand;
  if (land) {
    // (up to where nothing stands any higher)
    if (d.z <= 0) return true;
    const l = Math.min(FAR, Math.max(0, land.ceiling - o.z) / d.z);
    return l > 0 && land.hit(o.x, o.y, o.z, o.x + d.x * l, o.y + d.y * l, o.z + d.z * l) >= 0;
  }
  for (const u of world.units) {
    if (u.dead || u.isFighter || u.isPad || u.player?.id < 0 || u.obj?.visible === false || u.id === world.possessedEntityId) continue;
    if (meets(world, u, u.visualRadius || 0, o, d)) return true;
  }
  for (const u of coverIn(world)) if (meets(world, u, Math.max(u.visualRadius || 0, u.isScenery ? u.hitRadius || 0 : 0), o, d)) return true;
  return false;
}

// Each frame: how strong the lens flare is, for the view from `eye`; `sun` is where the sun is drawn.
export function watchSun(world, eye, sun) {
  _eye.copy(eye);
  sunNow.dir.copy(sun).sub(_eye).normalize();
  sunNow.storm = !!world.sfLand?.weather;
  const haze = lighting.fogTint.value;
  sunNow.day = world.sfLand && !sunNow.storm ? Math.min(1, Math.max(0, (Math.max(haze.r, haze.g, haze.b) - 0.25) / 0.3)) : 0;
  const all = of !== world || _eye.distanceToSquared(_was) > JUMP * JUMP;
  of = world;
  _was.copy(_eye);
  // (one of these a frame too, in storms as well)
  if (world.sfLand) for (let i = 0; i < (all ? UP.length : 1); i++) {
    const k = all ? i : (turn + 1) % UP.length;
    above[k] = shut(world, _eye, UP[k]) ? 0 : 1;
  }
  sunNow.sky = world.sfLand ? above.reduce((n, o) => n + o, 0) / UP.length : 1;
  if (sunNow.storm) {
    turn++;
    // (its light comes through the cloud from all over the sky, its disc does not)
    sunNow.seen = sunNow.sky;
    return 0;
  }
  _a.set(-sunNow.dir.y, sunNow.dir.x, 0);
  if (_a.lengthSq() < 1e-6) _a.set(1, 0, 0);
  _a.normalize();
  _b.crossVectors(sunNow.dir, _a);
  for (let i = 0; i < (all ? DISC.length : 1); i++) {
    turn = (turn + 1) % DISC.length;
    _d.copy(sunNow.dir).addScaledVector(_a, DISC[turn][0]).addScaledVector(_b, DISC[turn][1]).normalize();
    open[turn] = shut(world, _eye, _d) ? 0 : 1;
  }
  sunNow.seen = open.reduce((n, o) => n + o, 0) / DISC.length;
  // (a pale sky is near white already)
  return sunNow.seen * (1 - 0.2 * sunNow.day);
}
