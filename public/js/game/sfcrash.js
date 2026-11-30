// Crashing in the Starfighter modes: a pilot who flies into a rock, a ship or a station is hurt by how fast they hit
// it. A brush does nothing, and no crash takes more than CRASH.cap of a craft's full hull and shields, so a healthy
// craft always survives one. After it the pilot cannot be hurt by another for a moment, long enough to break away
// (shots still hurt). The pilot who had just hit them, chased them into it or led them into it gets the kill.
import { db } from '../gamedata.js';

// Speed is the speed into the surface, not along it: `from` is the least that hurts, taking `least` of the craft's
// full hull and shields, and at `full` a crash takes all of `cap`. `safe` is how long the pilot then has.
export const CRASH = { from: 45, full: 260, least: 0.06, cap: 0.4, safe: 1.75 };
// Who gets the kill: the enemy starfighter that hit the craft last, this lately (seconds), else the nearest this close
// that was chasing it, or that it was chasing (so leading an enemy through rocks can be a kill).
const HIT_WITHIN = 8,
  CHASE_WITHIN = 1200;
// How nearly a craft's nose must point at another to be chasing it (cosines): a chaser's, and the crashed craft's own,
// looser as it may have just swerved.
const CHASING = 0.85,
  CHASED = 0.7;

// How nearly starfighter `a`'s nose points at `b`, `d` away (the cosine).
function noseOn(a, b, d) {
  const c = Math.cos(a.pitch || 0);
  return ((b.x - a.x) * Math.cos(a.heading) * c + (b.y - a.y) * Math.sin(a.heading) * c + ((b.z || 0) - (a.z || 0)) * Math.sin(a.pitch || 0)) / d;
}

// The share of a craft's full hull and shields a crash at this speed takes.
export function crashShare(speed) {
  if (!(speed >= CRASH.from)) return 0;
  return CRASH.least + (CRASH.cap - CRASH.least) * Math.min(1, (speed - CRASH.from) / (CRASH.full - CRASH.from));
}

// Who forced `u` to crash, if anyone.
export function crashedBy(world, u) {
  let best = null,
    at = world.time - HIT_WITHIN;
  for (const [from, hit] of u.hurtBy || [])
    if (from && !from.dead && from.isFighter && from.player && from.player.team !== u.player.team && hit.at >= at) {
      best = from;
      at = hit.at;
    }
  if (best) return best;
  let near = CHASE_WITHIN;
  for (const o of world.units) {
    if (o.dead || !o.isFighter || o.hyper || !o.player || o.player.id < 0 || o.player.team === u.player.team) continue;
    const d = Math.hypot(u.x - o.x, u.y - o.y, (u.z || 0) - (o.z || 0));
    if (d >= near || d < 1) continue;
    // (two craft head-on are not chasing each other)
    const its = noseOn(o, u, d),
      own = noseOn(u, o, d);
    if (!(its > CHASING && own < 0) && !(own > CHASED && its < 0)) continue;
    near = d;
    best = o;
  }
  return best;
}

// Pilot's craft `u` has flown into something at `speed`. Their own page says so (sfnet.js), and the host decides what
// it does: `slack` is how much sooner than `safe` it takes another, as news of crashes does not come evenly.
// Returns whether it hurt.
export function crash(world, u, speed, slack = 0) {
  const share = crashShare(speed),
    st = u.fstate;
  if (!share || !st || u.dead || u.hyper || u.invulnerable || u.limbo || world.time < (st.crashSafeUntil || 0) - slack) return false;
  if ((u.spawnProtectUntil || 0) > world.time) return false;
  st.crashSafeUntil = world.time + CRASH.safe;
  if (world.netCopy) {
    world.onCrash?.(u, speed);
    return true;
  }
  const by = crashedBy(world, u),
    full = u.maxHealth + (u.maxShield || 0),
    dmg = full * share,
    onShield = Math.min(u.shield || 0, dmg);
  if (onShield > 0) {
    u.shield -= onShield;
    if (u.shield <= 0) u.shieldDownTimer = db.constants.num('Depleted_Shield_Disable_Time', 5);
  }
  u.health -= dmg - onShield;
  u.lastHitTime = world.time;
  // (dead ahead, where what they hit is)
  world.pilotNote(u, 'sbfDamaged', {
    x: u.x + Math.cos(u.heading) * 50,
    y: u.y + Math.sin(u.heading) * 50,
    z: u.z || 0,
    shield: onShield > 0,
    dmg: Math.max(1, Math.round(dmg))
  });
  if (u.health <= 0) {
    u.health = 0;
    u.hitFrom = by;
    world.kill(u, by ? by.player : null);
  }
  return true;
}
