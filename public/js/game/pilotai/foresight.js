// Looking where it is going, over a map whose ground and buildings stand in the way (the host's `clearFor`; one that has none
// steers by avoidScenery instead). A pilot flies the next moments in their head, as their craft really turns and climbs:
// if the way they want is clear, they fly it. If not, they take the way nearest to it that is: round, between, under or
// over, whichever is the least of a detour. How far ahead they look, how often, and how many ways they think of is their
// difficulty's (foresight, lookEvery, looksAt).
import { clamp, wrapAngle } from './geometry.js';
import { STATE } from './situation.js';

const ROUND = [0, 0.22, -0.22, 0.45, -0.45, 0.75, -0.75, 1.1, -1.1, 1.6, -1.6, 2.3, -2.3],
  UP = [0, 0.3, -0.3, 0.65, 1],
  STEEPEST = 1.1,
  FAR = 700, // the course it takes is a point this far off that way
  CLIMB = 0.3, // what going over costs beside going round: a pilot who climbs over everything never flies through anything
  ROOM = 0.75, // of the room it likes to have low down (lowClear)
  ON_WAY = 1.1, // seconds it looks ahead along a low way, whose line was found clear; as far as anywhere where it climbs
  RISES = 60,
  NEARER = 0.15, // it changes from the way it has begun for one this much nearer to the way it wants (radians)...
  LONGER = 0.3, // ...or, where none is clear, for one that is so this much longer (seconds)
  OUT = [0, 0.8, -0.8, 1.6, -1.6], // the last it thinks of, when something is close: straight on or hard to a side, level or up
  OUT_UP = [0.2, 1],
  CAUGHT = 0.3, // seconds: it is in among something when no way is clear for longer
  CALM = 3, // where all is clear it looks again after so many times as long...
  HOLDS = 0.12, // ...or later, while the way it wants is within this of the one it found clear (radians)...
  TRUSTS = 0.5, // ...for this share of the seconds it saw ahead
  SLOW = 0.6; // of its top speed, where no way is clear: slower, it turns in less room

// The ways it may think of, and what each costs it this time.
const ways = [];
for (const r of ROUND) for (const p of UP) if (r || p) ways.push({ r, p, h: 0, up: 0, cost: 0 });
const byCost = (a, b) => a.cost - b.cost || a.r - b.r || a.p - b.p;

// Turns craft u's order `o` for this step where something stands in its way. `way`: it is on a low way.
export function foresee(B, u, fg, o, T, way = false) {
  if (B.time >= fg.lookAt || !(fg.lookAt - B.time < 1)) {
    const to = Math.atan2(o.gy - u.y, o.gx - u.x),
      up = Math.atan2(o.gz - u.z, Math.hypot(o.gx - u.x, o.gy - u.y));
    if (fg.veers || !(B.time < fg.clearTill) || Math.abs(wrapAngle(to - fg.clearTo)) > HOLDS || Math.abs(up - fg.clearUp) > HOLDS) {
      fg.veers = look(B, u, fg, o, T, way);
      fg.clearTill = fg.veers ? 0 : B.time + TRUSTS * secondsAhead(u, fg, o, way);
      fg.clearTo = to;
      fg.clearUp = up;
    }
    fg.lookAt = B.time + u.skill.lookEvery * (fg.veers || way ? 1 : CALM);
  }
  if (!fg.veers) return;
  const flat = Math.cos(fg.veerUp) * FAR;
  o.gx = u.x + Math.cos(fg.veerTo) * flat;
  o.gy = u.y + Math.sin(fg.veerTo) * flat;
  o.gz = clamp(u.z + Math.sin(fg.veerUp) * FAR, B.zMin, B.zMax);
  if (fg.veerSlow) o.want = Math.min(o.want, T.top * SLOW);
  o.cruise = false;
  o.follow = false;
  o.loopAllowed = false;
  o.turnFactor = 9; // (all its skill gives)
}

// How far ahead it looks: as far as its craft needs to turn away, and its own foresight on top.
const secondsAhead = (u, fg, o, way) =>
  way && !(o.gz > u.z + RISES) ? ON_WAY : u.skill.foresight + clamp(1 / (u.yaw * (u.skill.turnSkill ?? 1) * (fg.turnScale ?? 1)), 0.5, 1.6);

// Whether it has to leave the way it wants: then fg.veerTo and veerUp are the heading and climb to take.
function look(B, u, fg, o, T, way) {
  const { host } = B,
    { skill } = u,
    secs = secondsAhead(u, fg, o, way),
    room = way ? 0 : skill.lowClear * ROOM,
    at = fg.state === STATE.ATTACK_RUN || fg.state === STATE.DASH ? T.dashTo || T.tgt : null,
    was = fg.veers;
  if (!Number.isFinite(o.gx) || !Number.isFinite(o.gy) || !Number.isFinite(o.gz)) return false;
  host.startPath(u, at);
  let best = host.clearFor(u, o.gx, o.gy, o.gz, o.want, o.turnFactor, o.loopAllowed, secs, room, way && fg.low ? fg.low.at : null);
  if (best >= secs) return false;
  const dx = o.gx - u.x,
    dy = o.gy - u.y,
    to = Math.hypot(dx, dy) > 1 ? Math.atan2(dy, dx) : u.heading,
    up = clamp(Math.atan2(o.gz - u.z, Math.hypot(dx, dy)), -STEEPEST, STEEPEST);
  for (const w of ways) {
    w.h = wrapAngle(to + w.r);
    w.up = clamp(up + w.p, -STEEPEST, STEEPEST);
    // the detour, a little for the turn it takes from where the craft points now
    w.cost = Math.hypot(w.r * Math.cos(up), w.up - up) + (w.p > 0 ? CLIMB : 0) + 0.25 * Math.abs(wrapAngle(w.h - u.heading));
  }
  ways.sort(byCost);
  // The ways, from the least of a detour on; `space`: with how much room.
  const fly = (h, p, space) => {
    const c = Math.cos(p) * FAR;
    return host.clearFor(u, u.x + Math.cos(h) * c, u.y + Math.sin(h) * c, clamp(u.z + Math.sin(p) * FAR, B.zMin, B.zMax), o.want, 9, false, secs, space);
  };
  best = -1;
  // (the way it has begun: on with it while that is clear, or a little nearer to the way it wants, and where none is
  // clear, only something that is so for longer turns it round)
  let keeps = false;
  if (was) {
    best = fly(fg.veerTo, fg.veerUp, room);
    keeps = best >= secs;
  }
  const held = keeps ? Math.hypot(wrapAngle(fg.veerTo - to) * Math.cos(up), fg.veerUp - up) : 0;
  // (where nothing is clear by as much as it likes, by as much as it needs; and in among branches already, whatever way leads
  // out between them: -1)
  for (const space of room ? [room, 0, -1] : [0, -1]) {
    if (space < 0 && best >= CAUGHT) break;
    for (let i = 0; i < skill.looksAt; i++) {
      const w = ways[i];
      if (keeps && Math.hypot(w.r * Math.cos(up), w.up - up) > held - NEARER) continue;
      const t = fly(w.h, w.up, space);
      if (t < secs && (keeps || t < best + (was ? LONGER : 1e-6))) continue;
      best = t;
      fg.veerTo = w.h;
      fg.veerUp = w.up;
      if (t >= secs) break;
    }
    if (best >= secs) break;
  }
  // (all those are measured from the way it wants, and it thinks of only so many: none may lead away from a wall there,
  // or out of a steep dive)
  if (best < 2 * CAUGHT)
    for (const p of OUT_UP)
      for (const r of OUT) {
        const h = wrapAngle(u.heading + r),
          t = fly(h, p, 0);
        if (t < best + CAUGHT / 2) continue;
        best = t;
        fg.veerTo = h;
        fg.veerUp = p;
      }
  fg.veerSlow = best < secs;
  return true;
}
