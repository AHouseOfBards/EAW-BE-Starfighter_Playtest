// Whether a pilot sees what they lock on to over a land map: a torpedo's lock needs a clear line to its target. The ground
// and what is built on it cut that line, for players and AI pilots alike and both ways; trees and bushes do not. In space
// nothing here applies.
import { sweepBox } from './projflight.js';

// How long the line may be cut before a lock goes (seconds): what is passed in a moment, a mast or a chimney, does not end it.
export const LOCK_GRACE = 0.5;
// How often a pilot's own line is looked at (seconds), and how far short of its target it ends (units).
const EVERY = 0.1,
  SHORT = 15;

// Whether anything stands between craft `a` and `t`: the ground, what is built on it, or another of the base's buildings.
export function coverBetween(world, a, t) {
  const land = world.sfLand;
  if (!land || !t) return false;
  const az = a.z || 0,
    tz = t.z || 0,
    far = Math.hypot(t.x - a.x, t.y - a.y, tz - az),
    // (up to its own walls)
    k = 1 - Math.min(0.9, (SHORT + (t.isFighter ? 0 : t.hitRadius || 0)) / Math.max(1, far)),
    cut = z => {
      const x1 = a.x + (t.x - a.x) * k,
        y1 = a.y + (t.y - a.y) * k,
        z1 = az + (z - az) * k;
      if (land.hitGround(a.x, a.y, az, x1, y1, z1) >= 0 || land.things?.hit(a.x, a.y, az, x1, y1, z1, null, true) >= 0) return true;
      return (land.raid || []).some(o => {
        if (o === t || o === a || o.dead || !o.hitA) return false;
        const c = Math.cos(o.heading || 0),
          s = Math.sin(o.heading || 0),
          f = o.hitF || 0,
          l = o.hitL || 0;
        return (
          sweepBox(
            a.x,
            a.y,
            az,
            x1,
            y1,
            z1,
            o.x + c * f - s * l,
            o.y + s * f + c * l,
            o.z + (o.hitZ || 0),
            o.heading || 0,
            o.hitA,
            o.hitB,
            o.hitC || o.hitB
          ) >= 0
        );
      });
    };
  // (a building is seen by its middle or, over a rise, by its top)
  return t.isFighter ? cut(tz) : cut(tz + (t.hitZ || 0)) && cut(tz + (t.hitZ || 0) + 0.8 * (t.hitC || 0));
}

// A player's line to the target they have.
export class LockLine {
  constructor() {
    this.to = null;
    this.next = 0;
    this.seenAt = 0;
    this.cut = false;
  }
  // Looks at it from craft `a` to `t` now: null while it is clear, 'cut' as long as it is only just cut, 'lost' after that.
  look(world, a, t) {
    const now = world.time;
    if (t !== this.to || now < this.next - 1) {
      this.to = t;
      this.next = 0;
      // (a target just taken that is hidden cannot be locked on at all)
      this.seenAt = -Infinity;
    }
    if (now >= this.next) {
      this.next = now + EVERY;
      this.cut = !!t && coverBetween(world, a, t);
    }
    if (!this.cut) this.seenAt = now;
    return !this.cut ? null : now - this.seenAt <= LOCK_GRACE ? 'cut' : 'lost';
  }
}
