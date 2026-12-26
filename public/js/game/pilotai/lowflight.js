// Low flying by choice, over a map whose ground gives cover (the host's `lowWay` and `flyWay`; one that has neither has no
// such ground). A craft with somewhere to go may take a way there below the ground and roofs round it: toward a target or a
// ship still far off, between fights, or away from a pursuer. It comes up at the end of it, short of where it goes, and
// fights in the open for a while before it thinks of it again. How much a pilot likes it is their own and their kind of
// craft's; how often, how narrow and how fast is their difficulty's (lowOften, wayRoom, wayPace). None goes by anything but
// where it was going anyway, so a pilot who flies low is met there by chance, or because they are followed.
import { SHIP_ROLE } from './roles.js';
import { between, detUnitRand, inCone } from './geometry.js';
import { STATE } from './situation.js';

const FAR = 1300, // it is worth it to a place further off than this
  SHORT = 420, // it comes out this far before a craft it goes for, at least...
  SHORT_SHIP = 1000, // ...and before a ship or a building
  REST = [9, 17], // seconds in the open after one
  AGAIN = [4, 5], // and until it thinks of it again, after it did not want to or found none
  FLEE = 1100, // from a pursuer no further off than this
  FLEE_TO = 2300, // and to somewhere about this far ahead
  MEET = 650, // a craft it goes for this near, and in front of it: it leaves the way and fights
  LIKES = { [SHIP_ROLE.INTERCEPTOR]: 1.1, [SHIP_ROLE.FIGHTER]: 0.95, [SHIP_ROLE.BOMBER]: 1 },
  STILL = 2.5; // seconds with no headway: something is wrong, and it climbs out

const some = (u, at, k, [a, b]) => a + b * detUnitRand(u, at, k);

// Craft u's order `o` for this step, turned along its low way if it is on one or takes one now. The fastest it may go there,
// or 0 when it flies as it would anyway.
export function flyLow(B, u, fg, o, T) {
  let R = fg.low;
  if (!R) {
    if (B.time < (fg.lowAt ?? 0)) return 0;
    R = takeWay(B, u, fg, T);
    if (!R) return 0;
    fg.low = R;
  }
  const by = pursuer(fg),
    met = meets(B, u, fg);
  // (its target is low as well: it goes after that among what stands there: decide.js hugGround)
  if (met && B.host.isLow(fg.foe)) return leave(B, u, fg);
  // it is over: a missile or a trap needs all its room, or its target is there to be fought
  if (
    !R.up &&
    ((fg.evadeTimer > 0 && (fg.evadeMode === 'missile' || fg.evadeMode === 'brake_trap')) ||
      fg.retreatTimer > 0 ||
      met ||
      (R.flees && !by && B.time > R.since + 5) ||
      B.time > R.until)
  )
    R.up = true;
  const i = R.at.i,
    most = B.host.flyWay(u, R, o, R.up);
  if (R.at.i !== i) R.movedAt = B.time;
  else if (!R.at.out && B.time - R.movedAt > STILL) R.up = true;
  if (!most || ((R.up || R.at.out) && !B.host.isLow(u))) return leave(B, u, fg);
  fg.smoothGx = null;
  if (!R.up) o.want = Math.max(o.want, T.top * 0.9);
  // (behind another of its pair on the same way, not into it)
  const lead = fg.pair && fg.pair[0] !== u ? fg.pair[0] : null;
  if (lead && !lead.dead && lead.fg?.low && inCone(u, lead.x, lead.y, lead.z, 0.9, 0.9, 260 * 260))
    return Math.min(most, Math.max(60, lead.speed + (between(u, lead) - 130) * 0.5));
  return most;
}

function leave(B, u, fg) {
  fg.low = null;
  fg.lowAt = B.time + some(u, B.time, 97, REST);
  return 0;
}

const pursuer = fg => {
  const by = fg.evadeTimer > 0 && fg.evadeThreat ? fg.evadeThreat : fg.chaser || fg.sixThreat;
  return by && !by.dead ? by : null;
};

// Whether the craft it goes for is there to be fought: near and in front, with nothing between them.
function meets(B, u, fg) {
  const e = fg.foe;
  return !!e && !e.dead && fg.state === STATE.INTERCEPT && inCone(u, e.x, e.y, e.z, 0.8, 0.8, MEET * MEET) && B.host.clearTo(u, e);
}

const _to = { x: 0, y: 0 };
// A way for u now, if it wants one and there is one: what flyWay takes, or null.
function takeWay(B, u, fg, T) {
  const now = B.time,
    { skill } = T,
    by = pursuer(fg),
    like = LIKES[u.role.role] * (0.55 + 0.9 * detUnitRand(u, 0, 96)),
    lead = fg.pair && fg.pair[0] !== u && !fg.pair[0].dead ? fg.pair[0] : null;
  let near = SHORT,
    far = 1300,
    most = 1.4,
    chance = skill.lowOften * like,
    flees = false,
    beside = null;
  if (by) {
    // away: only from one some way behind, who does not see round the first corner
    if (fg.evadeTimer > 0 && fg.evadeMode !== 'run' && fg.evadeMode !== 'slow_turns' && fg.evadeMode !== 'jink') return null;
    const d = between(u, by);
    if (d > FLEE || d < 130) return null;
    _to.x = u.x + Math.cos(u.heading) * FLEE_TO;
    _to.y = u.y + Math.sin(u.heading) * FLEE_TO;
    chance = skill.cover * like;
    flees = true;
    near = 0;
    far = 1500;
    most = 2;
  } else if (fg.evadeTimer > 0 || fg.extendTimer > 0 || fg.retreatTimer > 0) return null;
  else {
    const at =
      fg.state === STATE.INTERCEPT
        ? fg.foe
        : fg.state === STATE.ATTACK_RUN || fg.state === STATE.DASH
          ? T.dashTo || shipOf(u, fg, T)
          : null;
    if (at) {
      if (at.dead || at.isSquad) return null;
      _to.x = at.x;
      _to.y = at.y;
      if (at.isFighter === false || !at.isFighter) (near = SHORT_SHIP), (far = 1900);
    } else if (fg.state === STATE.FORMATION && Number.isFinite(fg.goX)) {
      _to.x = fg.goX;
      _to.y = fg.goY;
    } else return null;
    if (Math.hypot(_to.x - u.x, _to.y - u.y) < FAR + (near === SHORT ? 0 : 500)) return null;
    // (a strike has its time)
    if (T.bomber) most = 1.22;
    // Its leader is on one: along behind, by another beside it, or over it to wait for whoever comes out.
    if (lead?.fg?.low && !lead.fg.low.up) {
      const r = detUnitRand(u, lead.fg.low.since, 98);
      if (r > 0.8) {
        fg.lowAt = now + 6;
        return null;
      }
      beside = lead.fg.low.line;
      beside.with = r < 0.5 ? 1 : -1;
      chance = 1;
    }
  }
  if (detUnitRand(u, now, 95) >= chance) {
    fg.lowAt = now + some(u, now, 99, AGAIN);
    return null;
  }
  const way = B.host.lowWay(u, _to.x, _to.y, {
    room: skill.wayRoom,
    near,
    far,
    most,
    least: flees ? 420 : 560,
    by: beside,
    hide: T.bomber || T.squad?.order === 'guard'
  });
  if (!way) {
    fg.lowAt = now + (beside ? 1.5 : some(u, now, 99, AGAIN) * (flees ? 0.4 : 0.8));
    return null;
  }
  return {
    line: way,
    at: { i: 0, off: 0 },
    since: now,
    until: now + 6 + way.length / Math.max(60, T.top * 0.5),
    movedAt: now,
    flees,
    up: false
  };
}

// The ship or building an attack run is flown at, while it is on its way in.
const shipOf = (u, fg, T) => (fg.runPhase === 'approach' && T.tgt && !T.tgt.isFighter ? T.tgt : null);
