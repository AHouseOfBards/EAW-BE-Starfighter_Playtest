// The key systems of a Deep Strike target whose mod lets none of its hardpoints be shot away (all of Humanity's
// Retaliation's, and living ships): some of its own are opened for the raid, so that its second phase has something to
// destroy. A target with two or more systems that can be destroyed keeps those (sfdeepstrike.js markSystems).
import { meshHitNormal, solidOf } from './collmesh.js';
import { MATCH } from './sfshipguns.js';

// The kinds of hardpoint a raid's words mean by a key system, one of each first. A living ship's dovin basal, which is
// its engine and its shield, is a WEAPON_SPECIAL.
const KINDS = [/ENGINE/i, /SHIELD_GENERATOR/i, /FIGHTER_BAY|HANGAR/i, /WEAPON_SPECIAL/i];
// At most this many, and its largest guns make up the number where there are fewer than the second.
const MOST = 4,
  LEAST = 3;
// No two nearer each other than this share of the hull's length, and none further out than this: a raid flies from one to
// the next, and a station's arms can be kilometres long.
const APART = 0.15,
  CLOSE = 0.1,
  REACH = 1500;
// How tough one is: a Flagship's are made tougher still, as any Flagship's systems are. A Starbase's are as the base game's.
const HEALTH = { capital: MATCH.hardpoint.flagship, station: 1450 };
// A place in the model that is deeper in the hull than this is marked on the plating over it.
const DEEP = 20,
  LIFT = 6;
// Guns this near one that is destroyed are of the same battery (the four hardpoints of a twin MAC, say) and go with it.
const BATTERY = 140;
const batteries = new WeakMap();

// How large one goes up.
const BLAST = 170;

const unit = v => Math.max(0, Math.min(1, v));
const kindOf = h => String(h.kind || h.def?.name || '');
const between = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z),
  gap = (a, b) => between(a.local, b.local);

// What a pilot is told a system is (its mark, and the part of a ship a target lock is on). First by its kind, which every
// mod gives in the engine's own words, then for a gun by its name and by what it fires: a mod's own guns have names of
// their own, and no name is given that the mod does not use itself. (starfighter-names.md lists them.)
const PART_NAMES = [
    [/ENGINE/i, 'ENGINES'],
    [/SHIELD_GENERATOR/i, 'SHIELDS'],
    [/FIGHTER_BAY|HANGAR/i, 'HANGAR'],
    [/GRAVITY_WELL/i, 'GRAVITY WELL'],
    [/TRACTOR_BEAM/i, 'TRACTOR BEAM']
  ],
  GUN_NAMES = [
    [/DOVIN|BASAL/i, 'DOVIN BASAL'],
    [/SHIELD_LEECH/i, 'SHIELD LEECH'],
    [/COMM_ARRAY|COMMS|COMMUNICATION/i, 'COMMS ARRAY'],
    [/(^|_)MAC(?=_|$|\d)/i, 'MAC'],
    [/PLASMA_LANCE|PROJECTOR|_BFG/i, 'ENERGY PROJECTOR'],
    [/SUPER_?LASER|(^|_)AXIAL/i, 'SUPERLASER'],
    [/TORP/i, 'TORPEDOES'],
    [/MISSILE|ROCKET|ARCHER|SHIVA|CONC/i, 'MISSILES'],
    [/PLASMA/i, 'PLASMA CANNON'],
    [/MEGAMASER/i, 'MEGAMASER'],
    [/(^|_)ION(?=_|CANNON|$)/i, 'ION CANNON'],
    [/MASS_?DRIVER|RAILGUN/i, 'MASS DRIVER'],
    [/TURBO|(^|_)TL(?=_|$)/i, 'TURBOLASER'],
    [/LASER|(^|_)LC(?=_|$)/i, 'LASER CANNON'],
    [/MAIN_CANNON/i, 'MAIN CANNON']
  ];
export function systemName(h) {
  const kind = kindOf(h);
  const part = PART_NAMES.find(([re]) => re.test(kind));
  if (part) return part[1];
  // (a gun's own name first: a mod's shots can be named after another's. Its kind last: it is only the engine's nearest)
  for (const said of [h.def?.name, h.proj?.name, kind]) {
    const gun = GUN_NAMES.find(([re]) => re.test(said || ''));
    if (gun) return gun[1];
  }
  // (what is no gun and no system is plating: a mod's own piece of the hull)
  return /WEAPON/i.test(kind) ? 'GUN' : /(^|_)BRIDGE(?=_|$|\d)/i.test(h.def?.name || '') ? 'BRIDGE' : 'HULL';
}

// The hardpoints of `u` that stand in for the systems its mod does not let be destroyed.
export function pickSystems(u) {
  const all = (u.hardpoints || []).filter(h => h.maxHealth > 0 && Math.hypot(h.local.x, h.local.y, h.local.z) <= REACH),
    long = Math.min(2 * Math.max(u.hitA || 0, u.hitB || 0), 2.4 * REACH),
    places = new Map(),
    list = [];
  // (as far apart as they will be marked, on the plating)
  const place = h => places.get(h) || places.set(h, onPlating(u, h)).get(h);
  const room = h => list.reduce((n, o) => Math.min(n, between(place(h), place(o))), Infinity);
  const add = h => {
    if (h && list.every(o => between(place(h), place(o)) >= long * (kindOf(o) === kindOf(h) ? APART : CLOSE))) list.push(h);
  };
  const tough = (a, b) => b.maxHealth - a.maxHealth || Math.abs(a.local.y) - Math.abs(b.local.y);
  for (const kind of KINDS) add(all.filter(h => kind.test(kindOf(h))).sort(tough)[0]);
  // then the systems furthest from those
  const rest = all.filter(h => KINDS.some(k => k.test(kindOf(h))) && !list.includes(h));
  while (list.length < MOST && rest.length) {
    rest.sort((a, b) => room(b) - room(a));
    add(rest.shift());
  }
  for (const h of all.filter(h => h.isWeapon && !list.includes(h)).sort(tough)) if (list.length < LEAST) add(h);
  return list;
}

// Lets `list`, hardpoints of `u`, be aimed at and destroyed. On a joined page too, when the host's list of them comes in.
export function openSystems(u, list) {
  for (const h of list) {
    if (!h || h.destroyable) continue;
    h.destroyable = h.targetable = true;
    h.route = h; // (two of a mod's hangars can share one name, and hits on both would go to the first)
    h.maxHealth = h.health = HEALTH[u.isStation || u.sfRole === 'station' ? 'station' : 'capital'];
    if (h.isWeapon) batteries.set(h, u.hardpoints.filter(o => o !== h && o.isWeapon && gap(o, h) < BATTERY));
    h.local = onPlating(u, h);
    u.hpDriven = u.sfOpened = true;
  }
}

// The place of an opened hardpoint, moved onto the hull as it is seen (the collision shape can stand off it, or bridge its
// gaps). One inside goes out to the plating: an engine's aft, a shield generator's above it, any other's to the nearest
// side. One in the open, in a hangar's mouth say, goes to the nearest surface.
const AFT = [[-1, 0, 0]],
  ABOVE = [[0, 0, 1]],
  SIDES = [[0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
function onPlating(u, h) {
  const mesh = u.rawModel && solidOf(u.rawModel),
    p = h.local,
    k = u.scale || 1,
    far = 4 * Math.max(u.hitA || 0, u.hitB || 0, u.hitC || 0),
    kind = kindOf(h);
  if (!mesh || !(far > 0)) return p;
  // (the model's own space, whose y is the ship's aft and x its left)
  const at = [p.y / k, -p.x / k, p.z / k],
    turned = d => [d[1] / k, -d[0] / k, d[2] / k];
  let best = null;
  for (const way of /ENGINE/i.test(kind) ? AFT : /SHIELD_GENERATOR/i.test(kind) ? ABOVE : SIDES) {
    const d = turned(way),
      t = meshHitNormal(mesh, at[0] + d[0] * far, at[1] + d[1] * far, at[2] + d[2] * far, -d[0] * far, -d[1] * far, -d[2] * far),
      deep = t < 0 ? 0 : (1 - t) * far;
    if (!best || deep < best.deep) best = { deep, d };
  }
  if (best.deep > DEEP) for (let i = 0; i < 3; i++) at[i] += best.d[i] * best.deep;
  const on = nearestOn(mesh.T, at),
    off = Math.hypot(at[0] - on[0], at[1] - on[1], at[2] - on[2]) * k;
  // (just off the surface, on the side it came from)
  if (off > LIFT) for (let i = 0; i < 3; i++) at[i] = on[i] + ((at[i] - on[i]) * LIFT) / off;
  else if (best.deep > DEEP) for (let i = 0; i < 3; i++) at[i] += best.d[i] * LIFT;
  return { ...p, x: -at[1] * k, y: at[0] * k, z: at[2] * k };
}

// The place on the triangles `T` (nine numbers each) nearest to `p`.
function nearestOn(T, p) {
  let least = Infinity,
    out = p;
  for (let i = 0; i < T.length; i += 9) {
    const ax = T[i], ay = T[i + 1], az = T[i + 2],
      ex = T[i + 3] - ax, ey = T[i + 4] - ay, ez = T[i + 5] - az,
      fx = T[i + 6] - ax, fy = T[i + 7] - ay, fz = T[i + 8] - az,
      dx = p[0] - ax, dy = p[1] - ay, dz = p[2] - az,
      ee = ex * ex + ey * ey + ez * ez,
      ef = ex * fx + ey * fy + ez * fz,
      ff = fx * fx + fy * fy + fz * fz,
      de = dx * ex + dy * ey + dz * ez,
      df = dx * fx + dy * fy + dz * fz,
      det = ee * ff - ef * ef;
    const test = (a, b) => {
      const x = ax + a * ex + b * fx,
        y = ay + a * ey + b * fy,
        z = az + a * ez + b * fz,
        d = Math.hypot(p[0] - x, p[1] - y, p[2] - z);
      if (d < least) {
        least = d;
        out = [x, y, z];
      }
    };
    const a = (ff * de - ef * df) / det,
      b = (ee * df - ef * de) / det;
    if (det > 1e-9 && a >= 0 && b >= 0 && a + b <= 1) test(a, b);
    else {
      // (else on one of its sides)
      const s = unit((df - de - ef + ee) / (ee - 2 * ef + ff || 1));
      test(unit(de / (ee || 1)), 0);
      test(0, unit(df / (ff || 1)));
      test(1 - s, s);
    }
  }
  return out;
}

// An opened system has been destroyed: what it did stops. The hardpoints of its kind that cannot be shot go out with the
// last of those that could (a hull's three engines are one system), and a destroyed gun's battery with it.
export function systemLost(hp) {
  const u = hp.unit;
  if (!u?.sfOpened) return;
  // (its mod has no wreck of it to show, and the common explosion is lost on a hull this long)
  const at = hp.worldPos({ x: 0, y: 0, z: 0 });
  if (u.world.viewerSees(u)) u.world.fx.explosion(at.x, at.y, at.z, BLAST, true);
  // (the hull burns there from then on, sfdamage.js: a joined page is sent it)
  u.sfWear ??= [0, 0, 1];
  u.world.starfighterMode?.pushScar(u, at);
  const whole = /ENGINE|SHIELD_GENERATOR/i.test(hp.kind) && !u.hardpoints.some(h => h.kind === hp.kind && h.destroyable && h.alive);
  for (const h of u.hardpoints) if (!h.destroyable && h.alive && (whole ? h.kind === hp.kind : batteries.get(hp)?.includes(h))) h.alive = false;
}

// The lights of an opened target where it has lost a key system (render.js, each frame): its engines' go out with them, all
// at once, and any other's only near the place itself, as a model's lights are often one mesh for the whole hull. The
// places are those that burn (sfScar), so a page that joins the battle late darkens them too.
const ENGINE_LIGHTS = /ENGINE|THRUST|EXHAUST/i,
  DARK = 170; // how far round the place
export function lightsOut(u) {
  if (!u.sfEnginesOut && !u.engineAlive()) {
    u.sfEnginesOut = true;
    for (const [name, mesh] of u.model?.meshByName || [])
      if (ENGINE_LIGHTS.test(name))
        mesh.traverse(o => {
          if (o.material?.userData?.additive) o.visible = false;
        });
  }
  const S = u.sfScar;
  if (!S || !u.model || !u.obj || (u.sfDarkened || 0) >= S.length) return;
  const reach = DARK / (u.scale || 1),
    hull = u.obj.matrixWorld.clone().invert();
  for (let s = u.sfDarkened || 0; s + 2 < S.length; s += 5)
    for (const [name, mesh] of u.model.meshByName)
      mesh.traverse(o => {
        if (o.isMesh && o.visible && o.geometry?.index && (o.material?.userData?.additive || /HANGAR/i.test(name))) darkenNear(o, hull, S[s], S[s + 1], S[s + 2], reach);
      });
  u.sfDarkened = S.length;
}

// Leaves the triangles within `reach` of a place in the ship's own space out of this one mesh (its shape is shared with
// every other ship of its kind, so it gets one of its own, with the same corners).
function darkenNear(o, hull, x, y, z, reach) {
  const M = hull.clone().multiply(o.matrixWorld).elements,
    { position } = o.geometry.attributes,
    index = o.geometry.index.array,
    kept = [];
  const at = [0, 0, 0];
  for (let i = 0; i + 2 < index.length; i += 3) {
    at[0] = at[1] = at[2] = 0;
    for (let k = 0; k < 3; k++) {
      const v = index[i + k],
        a = position.getX(v),
        b = position.getY(v),
        c = position.getZ(v);
      for (let r = 0; r < 3; r++) at[r] += (M[r] * a + M[r + 4] * b + M[r + 8] * c + M[r + 12]) / 3;
    }
    if (Math.hypot(at[0] - x, at[1] - y, at[2] - z) > reach) kept.push(index[i], index[i + 1], index[i + 2]);
  }
  if (kept.length === index.length) return;
  if (!kept.length) return void (o.visible = false);
  const old = o.geometry,
    shape = new old.constructor();
  for (const name in old.attributes) shape.setAttribute(name, old.attributes[name]);
  shape.setIndex(new old.index.constructor(new index.constructor(kept), 1));
  shape.boundingSphere = old.boundingSphere;
  shape.boundingBox = old.boundingBox;
  o.geometry = shape;
}
