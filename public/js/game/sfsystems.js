// The key systems of a Deep Strike target whose mod lets none of its hardpoints be shot away (all of Humanity's
// Retaliation's, and living ships): some of its own are opened for the raid, so that its second phase has something to
// destroy. A target with two or more systems that can be destroyed keeps those (sfdeepstrike.js markSystems).
import { MATCH } from './sfshipguns.js';

// The kinds of hardpoint a raid's words mean by a key system, one of each first. A living ship's dovin basal, which is
// its engine and its shield, is a WEAPON_SPECIAL.
const KINDS = [/ENGINE/i, /SHIELD_GENERATOR/i, /FIGHTER_BAY|HANGAR/i, /WEAPON_SPECIAL/i];
// At most this many, and its largest guns make up the number where there are fewer than the second.
const MOST = 4,
  LEAST = 3;
// No two nearer each other than this share of the hull's length, and none further out than this: a raid flies from one to
// the next, and a station's arms can be kilometres long.
const APART = 0.1,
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

const kindOf = h => String(h.kind || h.def?.name || '');
const gap = (a, b) => Math.hypot(a.local.x - b.local.x, a.local.y - b.local.y, a.local.z - b.local.z);

// The hardpoints of `u` that stand in for the systems its mod does not let be destroyed.
export function pickSystems(u) {
  const all = (u.hardpoints || []).filter(h => h.maxHealth > 0 && Math.hypot(h.local.x, h.local.y, h.local.z) <= REACH),
    apart = 2 * Math.max(u.hitA || 0, u.hitB || 0) * APART,
    list = [];
  const room = h => list.reduce((n, o) => Math.min(n, gap(h, o)), Infinity);
  const add = h => {
    if (h && room(h) >= apart) list.push(h);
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
    toPlating(u, h);
    u.hpDriven = u.sfOpened = true;
  }
}

// Moves the place of a hardpoint that is inside the hull out to the plating: an engine's aft, a shield generator's above
// it, any other's to the nearest side. One that is open to space on such a side stays where it is.
const _from = { x: 0, y: 0, z: 0 },
  _to = { x: 0, y: 0, z: 0 };
const AFT = [[-1, 0, 0]],
  ABOVE = [[0, 0, 1]],
  SIDES = [[0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
function toPlating(u, h) {
  const p = h.local,
    far = 4 * Math.max(u.hitA || 0, u.hitB || 0, u.hitC || 0),
    kind = kindOf(h);
  if (!(far > 0) || !u.world?.meshStep) return;
  let best = null;
  for (const d of /ENGINE/i.test(kind) ? AFT : /SHIELD_GENERATOR/i.test(kind) ? ABOVE : SIDES) {
    h.local = { x: p.x + d[0] * far, y: p.y + d[1] * far, z: p.z + d[2] * far };
    h.worldPos(_from);
    h.local = p;
    h.worldPos(_to);
    const t = u.world.meshStep(u, _from.x, _from.y, _from.z, _to.x, _to.y, _to.z),
      deep = t < 0 ? 0 : (1 - t) * far;
    if (deep <= DEEP) return;
    if (!best || deep < best.deep) best = { deep, d };
  }
  const k = best.deep + LIFT;
  h.local = { ...p, x: p.x + best.d[0] * k, y: p.y + best.d[1] * k, z: p.z + best.d[2] * k };
}

// An opened system has been destroyed: what it did stops. The hardpoints of its kind that cannot be shot go out with the
// last of those that could (a hull's three engines are one system), and a destroyed gun's battery with it.
export function systemLost(hp) {
  const u = hp.unit;
  if (!u?.sfOpened) return;
  // (its mod has no wreck of it to show, and the common explosion is lost on a hull this long)
  const at = hp.worldPos(_to);
  if (u.world.viewerSees(u)) u.world.fx.explosion(at.x, at.y, at.z, BLAST, true);
  // (the hull burns there from then on, sfdamage.js: a joined page is sent it)
  u.sfWear ??= [0, 0, 1];
  u.world.starfighterMode?.pushScar(u, at);
  const whole = /ENGINE|SHIELD_GENERATOR/i.test(hp.kind) && !u.hardpoints.some(h => h.kind === hp.kind && h.destroyable && h.alive);
  for (const h of u.hardpoints) if (!h.destroyable && h.alive && (whole ? h.kind === hp.kind : batteries.get(hp)?.includes(h))) h.alive = false;
}

// The engine light of an opened Flagship goes out with its engines: its model's glowing meshes named for them are hidden,
// once (render.js, which stops the engine effects by itself).
const ENGINE_LIGHTS = /ENGINE|THRUST|EXHAUST/i;
export function enginesOut(u) {
  if (u.sfEnginesOut || u.engineAlive()) return;
  u.sfEnginesOut = true;
  for (const [name, mesh] of u.model?.meshByName || [])
    if (ENGINE_LIGHTS.test(name))
      mesh.traverse(o => {
        if (o.material?.userData?.additive) o.visible = false;
      });
}
