// A pilot's own squadron coming out of hyperspace. They ride the tunnel ahead of the pilot and beside them, in their view,
// each with its own hand (sflandhand.js); then they leave it one after another. Some are out a moment before the pilot, who
// finds them there; the others drop back past the pilot as the tunnel ends, and come in beside them just after. They keep about their places for a little, and are let
// go one by one (sflandraid.js peelOff). Over land nothing jumps, and they fly in instead (flyInstead).
//
// The battle and every page that is told of it do the same here, from the craft's numbers alone.
import { exitOf, holdBeside } from './sflandhand.js';
import { slipLeft, slipOf, slipRate } from './sfslip.js';

const FPS = 30,
  FRAMES = 150, // a jump's (sim.js HYPER)
  SHOW = 35;
// How long they keep their places once the pilot is out, how long after one the next is let go, and when the last of a big
// squadron is at the latest (seconds).
const KEEP = 1.4,
  NEXT = 0.5,
  LAST = 3;
// When craft number `k` of a squadron of `n` is let go.
export const waitOf = (k, n) => KEEP + (k - 1) * Math.min(NEXT, (LAST - KEEP) / Math.max(1, n - 2));

// The place of a squadron's craft number `k` beside its pilot, in their view: `x` ahead, `y` to the left, `z` up.
export function placeOf(k) {
  const pair = Math.ceil(k / 2);
  return { x: 40 + pair * 32, y: (k % 2 ? 1 : -1) * (10 + Math.min(pair, 3) * 26), z: 2 + pair * 3 };
}

// Whether craft `u`, in its jump, comes in beside a pilot, and that pilot's craft.
function pilotOf(u) {
  const lead = u.squad?.fighters[0];
  return lead && lead !== u && !lead.dead && u.isFighter && lead.player?.human && !u.world?.sfLand ? lead : null;
}

// How long after its pilot (seconds; below 0, before) craft `u` is out.
const outAfter = u => (slipOf(u) ? 0 : exitOf(u, u.hyper));

// Squadron `sq` of a pilot, just given its jump (sffleet.js jumpIn): its craft get their places and their moments.
export function rideTogether(sq, now) {
  const crew = sq.isSquad ? sq.fighters : [],
    lead = crew[0];
  let last = 0;
  crew.forEach((u, k) => {
    const h = u.hyper;
    if (!k || !h || !lead.hyper || !pilotOf(u)) return;
    const p = placeOf(k),
      c = Math.cos(lead.hyper.h),
      s = Math.sin(lead.hyper.h),
      after = outAfter(u);
    h.h = lead.hyper.h;
    h.tx = lead.hyper.tx + c * p.x - s * p.y;
    h.ty = lead.hyper.ty + s * p.x + c * p.y;
    h.slot = { ...p, wait: waitOf(k, crew.length) };
    if (after < 0) h.f -= after * FPS;
    else if (after > 0) h.holdUntil = Math.max(now, h.holdUntil || 0) + after;
    last = Math.max(last, after);
    if (u.spawnProtectUntil) u.spawnProtectUntil += Math.max(0, after);
    placeRider(u, lead);
  });
  if (sq.isSquad) sq.hyper += last;
}

// On a page that is told of craft `u`'s jump `h` (sfnetclient.js): the same place beside its pilot. Craft number `k`.
export function rideAsTold(u, h) {
  if (h.slot || h.out || !pilotOf(u)) return;
  const k = u.squad.fighters.indexOf(u);
  if (!(k > 0)) return;
  h.slot = { ...placeOf(k), wait: waitOf(k, u.squad.fighters.length) };
  exitOf(u, h); // (its hand for this jump)
}

const _lead = {};
// Puts craft `u` beside its pilot's craft `lead`: in its jump, or in the step it comes out of that.
export function placeRider(u, lead) {
  const h = u.hyper,
    L = lead.hyper,
    p = h ? !h.fly && h.slot : u.world.time - (u.hyperEnd ?? -9) < 0.05 && !u.world.sfLand ? u.fstate?.peel : null;
  if (!p || u.dead || u === lead) return;
  if (L) {
    // (its pilot's craft is level in the tunnel, and points the way it goes)
    _lead.x = lead.x;
    _lead.y = lead.y;
    _lead.z = lead.z || 0;
    _lead.heading = L.h;
    _lead.pitch = _lead.roll = 0;
    _lead.speed = lead.speed;
  }
  holdBeside(p, u, L ? _lead : lead, 1);
  u.syncObj?.();
}

// One step of craft `u` in its jump beside its pilot (sim.js updateHyper).
export function rideStep(world, u, dt) {
  const h = u.hyper,
    lead = pilotOf(u);
  if (h.holdUntil && world.time < h.holdUntil) {
    if (lead && !(lead.hyper?.holdUntil > world.time)) placeRider(u, lead);
    return;
  }
  h.f += dt * FPS * slipRate(u);
  if (!h.shown && h.f >= SHOW) {
    h.shown = true;
    u.obj.scale.setScalar(u.scale);
    u.obj.updateMatrix();
    world.hyperSound(u);
  }
  h.dark = h.shown ? Math.max(0, 1 - (h.f - SHOW) / (FRAMES - SHOW)) : 1;
  if (lead) placeRider(u, lead);
  else {
    // (its pilot is gone: on to where it was going)
    const left = slipLeft(u, h.f, Math.max(0, FRAMES - h.f) * 8);
    u.x = h.tx - Math.cos(h.h) * left;
    u.y = h.ty - Math.sin(h.h) * left;
    u.syncObj();
  }
  if (h.f < FRAMES) return;
  const out = world.time - (h.f - FRAMES) / FPS;
  if (lead && u.fstate) {
    u.fstate.formOff = { x: h.slot.x, y: h.slot.y, z: h.slot.z };
    u.fstate.peel = { ...h.slot, at: out - outAfter(u) + h.slot.wait, way: h.h };
  }
  u.obj.scale.setScalar(u.scale);
  u.syncObj();
  u.hyper = null;
  u.hyperOff = 0;
  u.hyperEnd = out;
}

// How a craft beside the pilot of this page comes out after them: 0 while it is still to come, then up to 1 as it is there,
// or null for any other craft. `pilot` is this page's.
export const DROP = 0.34;
export function dropIn(u, pilot) {
  const h = u.hyper;
  if (!h?.slot || h.fly || h.out || !pilot || pilot.hyper || u.squad?.fighters[0] !== pilot || slipOf(u)) return null;
  const left = (h.holdUntil > u.world.time ? h.holdUntil - u.world.time : 0) + (FRAMES - h.f) / FPS;
  return left > DROP ? 0 : 1 - left / DROP;
}

// How far craft `u` has dropped back from its place in the tunnel (units), or null for one that keeps it. One that is out
// after its pilot lets them pass as the tunnel ends, each in its own time, and is well behind their view by the moment they
// are out: so nothing in view is gone from one frame to the next, and it comes in from where it went.
const BEHIND = 170; // (behind the pilot; a craft is seen from no further back than this)
export function fallBack(u, pilot) {
  const h = u.hyper,
    L = pilot?.hyper;
  if (!h?.slot || h.fly || h.out || !L || L.out || u.squad?.fighters[0] !== pilot || slipOf(u)) return null;
  const late = outAfter(u);
  if (late <= 0) return null;
  const left = (L.holdUntil > u.world.time ? L.holdUntil - u.world.time : 0) + (FRAMES - L.f) / FPS,
    ends = 0.06 + 0.2 * late,
    takes = 0.85 + 0.35 * late,
    s = Math.min(1, 1 - (left - ends) / takes);
  return s > 0 ? (h.slot.x + BEHIND) * s ** 2.4 : null;
}
