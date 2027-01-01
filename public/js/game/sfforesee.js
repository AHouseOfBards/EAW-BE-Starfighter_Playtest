// Where an AI craft over a land map would be in the next moments if it flew at a point, and when it would meet something:
// its own flight model (fighterflight.js flyRow) run ahead of time, against the ground, all that stands on it, a base's
// shield and its buildings. The pilot AI asks it (pilotai/foresight.js).
import { F, MoveScene, flyRow } from './fighterflight.js';
import { hullPoints } from './sflandhit.js';

const STEP = 0.1, // seconds of flight worked out at a time...
  LEG = 2, // ...and as many of them tried against what stands there in one go
  CLOSE = 0.3, // for so long it wants no more room than its hull takes, and all it wants as long again after that
  LINES = [0, 1, -1],
  BESIDE = [0, 0.5, -0.5, 1, -1],
  _n = { x: 0, y: 0, z: 1 };

export class Foresight {
  constructor(world) {
    this.world = world;
    this.start = new Float64Array(F.STRIDE);
    this.row = new Float64Array(F.STRIDE);
    this.scene = new MoveScene(this.row, null, null, null, null, null);
    this.near = [];
    this.at = null;
    this.hull = 0;
  }

  // From here on it is craft `u` that flies, as it is now. `at`: the building it is on a run at, if any.
  from(u, at) {
    const w = this.world,
      s = this.scene;
    w.fighterMoves.packAsked(u, this.start);
    s.minX = w.min.x;
    s.minY = w.min.y;
    s.maxX = w.max.x;
    s.maxY = w.max.y;
    s.dt = STEP;
    this.hull = hullPoints(u).reach * (u.scale || 1);
    this.at = at;
    this.near.length = 0;
    const reach = Math.max(u.speed || 0, 100) * 3.2;
    for (const b of w.sfLand.raid || []) if (!b.dead && Math.hypot(b.x - u.x, b.y - u.y) < reach + sizeOf(b)) this.near.push(b);
  }

  // For how many seconds, of `secs`, it flies at (x, y, z) without coming within `room` of anything (0: its hull's own; -1:
  // that, but going by what is solid alone, not by the squares it lies in). `then`: where it turns to from that point
  // (tx, ty, tz), else straight on.
  clearFor(x, y, z, want, turn, loops, secs, room, then = null) {
    const { row, scene } = this,
      hull = this.hull * 1.15 + 3;
    row.set(this.start);
    row[F.TURN_FACTOR] = turn;
    row[F.LOOP_ALLOWED] = loops ? 1 : 0;
    let ax = row[F.X],
      ay = row[F.Y],
      az = row[F.Z];
    for (let t = 0; t < secs - 1e-6; ) {
      for (let k = 0; k < LEG; k++) {
        if (Math.hypot(x - row[F.X], y - row[F.Y]) < row[F.SPEED] * (then ? 0.3 : 0.2)) {
          if (then) {
            x = then.tx;
            y = then.ty;
            z = then.tz;
            then = null;
          }
        }
        // (past the point it flies straight on)
        if (Math.hypot(x - row[F.X], y - row[F.Y]) < row[F.SPEED] * 0.2) {
          x = row[F.X] + Math.cos(row[F.HEADING]) * 4000;
          y = row[F.Y] + Math.sin(row[F.HEADING]) * 4000;
        }
        flyRow(scene, 0, x, y, z, want);
      }
      const bx = row[F.X],
        by = row[F.Y],
        bz = row[F.Z],
        far = Math.max(hull, Math.min(room, hull + (room - hull) * Math.max(0, (t - CLOSE) / CLOSE)));
      if (this.meets(ax, ay, az, bx, by, bz, far, t, room < 0)) return t;
      t += LEG * STEP;
      ax = bx;
      ay = by;
      az = bz;
    }
    return secs;
  }

  // Whether anything stands within `room` of the way from a to b, flown `t` seconds from now.
  meets(ax, ay, az, bx, by, bz, room, t, only) {
    const land = this.world.sfLand,
      dx = bx - ax,
      dy = by - ay,
      long = Math.hypot(dx, dy, bz - az),
      flat = Math.hypot(dx, dy) || 1,
      sx = (-dy / flat) * room,
      sy = (dx / flat) * room,
      mx = (ax + bx) / 2,
      my = (ay + by) / 2,
      mz = (az + bz) / 2;
    if (land.near(mx, my, mz, long / 2 + room)) {
      const down = room * 0.7;
      if (!only && land.things?.crowds(ax, ay, az, bx, by, bz, room, down)) return true;
      const hit = only ? land.hit : land.hitGround;
      for (const k of only ? BESIDE : LINES) if (hit(ax + sx * k, ay + sy * k, az, bx + sx * k, by + sy * k, bz) >= 0) return true;
      if (hit(ax, ay, az - down, bx, by, bz - down) >= 0) return true;
      // (a city of our own has lanes of traffic)
      if (land.traffic?.lane(ax, ay, az, bx, by, bz) >= 0) return true;
      if (land.domeHit(ax, ay, az, bx, by, bz) >= 0) return true;
    }
    for (const b of this.near) {
      // (it breaks off its run by itself: only what comes at once counts)
      if ((b === this.at && t > 0.7) || Math.hypot(b.x - mx, b.y - my) > sizeOf(b) + long + room) continue;
      for (const k of BESIDE) if (this.world.meshStepNormal(b, ax + sx * k, ay + sy * k, az, bx + sx * k, by + sy * k, bz, _n) >= 0) return true;
      if (this.world.meshStepNormal(b, ax, ay, az - room * 0.7, bx, by, bz - room * 0.7, _n) >= 0) return true;
    }
    return false;
  }
}

const sizeOf = b => Math.max(b.hitRadius || 0, b.visualRadius || 0, b.hitA || 0, b.hitB || 0);
