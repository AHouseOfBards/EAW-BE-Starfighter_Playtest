// The corvette push, a Fleet Battle scene (after the end of Rogue One): an enemy corvette jumps in beside a capital
// ship, rams its side and shoves it into another capital ship of its fleet; the two go down together. The corvette stays dug into
// the side of the ship it rammed, and goes up with it when that ship breaks up. Some battles only, at most once. The rammed ship is the loss the battle has due; the other
// is one more than the plan (the push raises that side's losses by one). Contact is real: rays from the hull meshes'
// outermost points, never boxes. Methods of StarfighterMode (mixed in by sfmode.js); `this` is the mode. The host decides
// and flies it; joined pages see the ships where the host puts them.
import { simRandom } from './simrandom.js';
import { solidOf } from './collmesh.js';
import { floorAt } from './sffloor.js';
import { LOGIC_FPS } from './sim.js';

const PUSH_SHARE = 0.5, // the share of battles that have one
  PUSH_FROM = [200, 700], // from when in the battle it may be played (s)
  RUN = 1100, // how far off the rammed ship's side the corvette comes out of hyperspace
  RAM_TIME = 45, // a corvette that has not reached its mark by then gives up
  PUSH_TIME = 90, // nor one that has not shoved it home by then
  GAP = [150, 900], // the room between two capital ships' hulls, along the push, for a pair already there
  WARP_GAP = [350, 650], // and that a ship jumped in for the push leaves
  MASS = 6, // the largest ship a corvette can push, in lengths of the corvette
  SIDE = 0.65, // how square to the rammed ship's side the push must be (cosine of the angle off its beam, at most)
  POINTS = 220, // the outermost points of a hull its contact rays start from
  TOUCH = 4; // units: in contact

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const between = (a, b) => a + simRandom() * (b - a);
const back = d => ({ x: -d.x, y: -d.y, z: -d.z });

// The mesh a ship's contact is checked against: the same one shots hit (sim.js meshStepNormal).
const shapeOf = o => (o._shape !== undefined ? o._shape : (o._shape = o.rawModel ? solidOf(o.rawModel) : null)) || o.coll;
const _n = { x: 0, y: 0, z: 1 };
// A mesh's corners, each once (a corner is in several triangles), worked out once a mesh.
const corners = new WeakMap();
function cornersOf(C) {
  if (!C?.T) return null;
  let V = corners.get(C);
  if (V) return V;
  const T = C.T,
    seen = new Set(),
    out = [];
  for (let i = 0; i < T.length; i += 3) {
    const key = T[i] + ',' + T[i + 1] + ',' + T[i + 2];
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(T[i], T[i + 1], T[i + 2]);
  }
  corners.set(C, (V = Float32Array.from(out)));
  return V;
}

export const pushMethods = {
  // Whether this battle has a push, and from when (setupBf2FleetBattle).
  planPush() {
    this.pushAt = simRandom() < PUSH_SHARE ? between(...PUSH_FROM) : 0;
  },

  // A point of ship o's hull, in model units, where it is in the world now.
  pushWorld(o, m, out) {
    const s = o.scale || 1,
      R = o.roll || 0,
      P = o.pitch || 0,
      g = (o.heading || 0) + Math.PI / 2;
    let x = m[0] * s,
      y = m[1] * s,
      z = m[2] * s;
    const x1 = x * Math.cos(R) + z * Math.sin(R);
    z = -x * Math.sin(R) + z * Math.cos(R);
    x = x1;
    const y2 = y * Math.cos(P) + z * Math.sin(P);
    z = -y * Math.sin(P) + z * Math.cos(P);
    y = y2;
    out.x = o.x + x * Math.cos(g) - y * Math.sin(g);
    out.y = o.y + x * Math.sin(g) + y * Math.cos(g);
    out.z = (o.z || 0) + z;
    return out;
  },

  // The POINTS points of ship o's hull furthest out toward direction d, as they are now: those that would touch first.
  pushPoints(o, d) {
    const V = cornersOf(shapeOf(o));
    if (!V) return [];
    const p = { x: 0, y: 0, z: 0 },
      m = [0, 0, 0],
      n = V.length / 3,
      k = new Float64Array(n),
      at = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      m[0] = V[3 * i];
      m[1] = V[3 * i + 1];
      m[2] = V[3 * i + 2];
      this.pushWorld(o, m, p);
      k[i] = (p.x - o.x) * d.x + (p.y - o.y) * d.y + (p.z - (o.z || 0)) * d.z;
      at[i] = i;
    }
    at.sort((a, b) => k[b] - k[a] || a - b);
    const out = [];
    for (let i = 0; i < Math.min(POINTS, n); i++) out.push([V[3 * at[i]], V[3 * at[i] + 1], V[3 * at[i] + 2]]);
    return out;
  },

  // How far ship a can move along direction d before its hull touches ship b's (Infinity if not within `reach`), from a's
  // points `pa` (pushPoints toward d) and b's `pb` (toward -d).
  pushGap(a, pa, b, pb, d, reach) {
    const w = this.world,
      p = { x: 0, y: 0, z: 0 };
    let best = Infinity;
    for (const m of pa) {
      this.pushWorld(a, m, p);
      const t = w.meshStepNormal(b, p.x, p.y, p.z, p.x + d.x * reach, p.y + d.y * reach, p.z + d.z * reach, _n);
      if (t >= 0) best = Math.min(best, t * reach);
    }
    for (const m of pb) {
      this.pushWorld(b, m, p);
      const t = w.meshStepNormal(a, p.x, p.y, p.z, p.x - d.x * reach, p.y - d.y * reach, p.z - d.z * reach, _n);
      if (t >= 0) best = Math.min(best, t * reach);
    }
    return best;
  },

  // Sets up a push on side `vic`'s ships by side `atk`'s corvette, the rammed ship one of loss kind `want`, or returns
  // null when no pair of ships lies right for one now (sffleetbattle.js bf2Scene).
  bf2PushScene(vic, atk, ships, wanted) {
    const type = this.pickFor(atk, 'corvette'),
      hull = type && this.bf2Hull(type);
    if (!hull) return null;
    const mine = ships(vic),
      cz = hull.z0 || 0,
      pairs = [];
    for (const v of mine) {
      if (!wanted(v) || v.sfSlot.cls === 'dreadnought' || (v.hitA || 0) > MASS * hull.hx) continue;
      const vh = this.hullHeight(v);
      for (const p of mine) {
        if (p === v) continue;
        const ph = this.hullHeight(p),
          dx = p.x - v.x,
          dy = p.y - v.y,
          dz = (p.z || 0) + ph.z0 - (v.z || 0) - vh.z0,
          d = Math.hypot(dx, dy, dz);
        if (d < 1 || d > (v.hitA || 0) + (p.hitA || 0) + GAP[1] + 200) continue;
        // (the push can be on a slant: the fleets fly at every height, and seldom two at one)
        const dir = { x: dx / d, y: dy / d, z: dz / d };
        if (Math.abs(dir.x * Math.cos(v.heading) + dir.y * Math.sin(v.heading)) > SIDE) continue;
        pairs.push({ v, p, dir, vh, d: d - Math.max(v.hitB || 0, vh.h) - Math.max(p.hitB || 0, ph.h) });
      }
    }
    // (the real gaps of the nearest few pairs only: each takes the hulls' corners)
    pairs.sort((a, b) => Math.abs(a.d - 600) - Math.abs(b.d - 600) || a.v.id - b.v.id || a.p.id - b.p.id);
    let best = null;
    for (const { v, p, dir, vh } of pairs.slice(0, 4)) {
      const gap = this.pushGap(v, this.pushPoints(v, dir), p, this.pushPoints(p, back(dir)), dir, GAP[1] + 600);
      if (!(gap >= GAP[0] && gap <= GAP[1])) continue;
      const run = this.pushRun(v, vh, dir, hull);
      if (run) {
        best = { v, p, dir, ...run };
        break;
      }
    }
    // None lies right: a ship of v's fleet jumps in alongside it, level with it and on the same heading, a little way
    // off its beam (the scene's second ship, the one it is shoved into).
    if (!best)
      for (const v of mine) {
        if (!wanted(v) || v.sfSlot.cls === 'dreadnought' || (v.hitA || 0) > MASS * hull.hx) continue;
        const name = v.type.name,
          ph = this.bf2Hull(name),
          mh = this.bf2Hull(name),
          vh = this.hullHeight(v);
        if (!ph) continue;
        const s = simRandom() < 0.5 ? 1 : -1,
          bx = -Math.sin(v.heading) * s,
          by = Math.cos(v.heading) * s,
          off = mh.hy + between(...WARP_GAP) + ph.hy,
          slide = (simRandom() - 0.5) * 0.5 * ph.hx,
          px = v.x + bx * off + Math.cos(v.heading) * slide,
          py = v.y + by * off + Math.sin(v.heading) * slide,
          pz = (v.z || 0) + vh.z0 - (ph.z0 || 0);
        if (!this.bf2SpotClear(px, py, pz, ph, 80, 60, v.heading) || !this.bf2PathClear(px, py, pz, ph, v.heading, 3300, 0, 80, 60, v)) continue;
        const dir = { x: bx, y: by, z: 0 },
          run = this.pushRun(v, vh, dir, hull);
        if (!run) continue;
        const p = this.spawnCapital(vic.owner, name, px, py, v.heading, 1, 'frigate', true, { exact: true });
        if (!p) continue;
        p.z = pz;
        p.pitch = v.pitch || 0;
        p.roll = v.roll || 0;
        p.sfSetPiece = true;
        p.sfHullFloor = 0.15; // (as a lane ship's: weapons fire never takes it lower)
        p.sfNoHp = true;
        p.sfRoamer = true;
        p.sfSince = this.time;
        p.sfWear = v.sfWear;
        p.setOrder({ kind: 'idle' });
        p.syncObj?.();
        best = { v, p, dir, warped: true, ...run };
        break;
      }
    if (!best) return null;
    // The corvette: nothing can shoot it down or lock on to it, and it carries no marker. It is the scene, not a prize.
    const c = this.spawnCapital(atk.owner, type, best.x, best.y, best.angle, 1, 'escort', true, { exact: true });
    if (!c) return null;
    c.z = best.z;
    c.pitch = Math.asin(best.dir.z);
    c.sfRoamer = true;
    c.sfInvincible = true;
    c.sfSetPiece = true;
    c.setOrder({ kind: 'idle' });
    c.syncObj?.();
    const push = { phase: 'ram', ram: c, victim: best.v, other: best.p, warped: !!best.warped, dir: best.dir, along: best.along, vx: 0, vy: 0, vz: 0, until: this.time + RAM_TIME, next: 0 };
    for (const u of [c, best.v, best.p]) {
      u.sfFocusFoe = null;
      u.sfFlight = { ...(u.sfFlight || {}), push, was: u.sfFlight || null };
    }
    this.pushAt = 0;
    this.pushNow = push;
    return { kind: 'push', side: atk, victim: best.v, attackers: [best.p, c], push };
  },

  // The corvette's run at ship v (its hull height vh) along direction dir: off v's other side, square on, aimed at a
  // point of v's hull (not a gap in it), where it comes out and its streak in are clear. Null if there is none.
  pushRun(v, vh, dir, hull) {
    const cz = hull.z0 || 0,
      along = (simRandom() - 0.5) * 0.6 * (v.hitA || 0),
      ox = v.x + Math.cos(v.heading) * along,
      oy = v.y + Math.sin(v.heading) * along,
      run = Math.max(v.hitB || 0, vh.h) + hull.hx + RUN,
      x = ox - dir.x * run,
      y = oy - dir.y * run,
      z = (v.z || 0) + vh.z0 - dir.z * run - cz,
      angle = Math.atan2(dir.y, dir.x);
    if (!this.bf2SpotClear(x, y, z, hull, 200, 120, angle)) return null;
    if (!this.bf2PathClear(x, y, z, hull, angle, 3300, (run - Math.max(v.hitB || 0, vh.h) - hull.hx - 60) * Math.hypot(dir.x, dir.y), 80, 60, v)) return null;
    if (this.world.meshStepNormal(v, x, y, z + cz, x + dir.x * (run + 200), y + dir.y * (run + 200), z + cz + dir.z * (run + 200), _n) < 0) return null;
    if (floorAt(this.world, x, y) > z - hull.hz) return null;
    return { x, y, z, angle, along };
  },

  // The scene's turn (updateStory): the corvette's run, the push, and the crash, or the scene given up.
  updatePush(s) {
    const P = s.push,
      { ram: c, victim: v, other: p } = P;
    const gone = u => !u || u.dead || u.hyper?.out || u.sfDoom; // (a ship jumped in for the scene may still be on its way)
    if (P.phase === 'ram') {
      if (gone(v) || gone(p) || c.dead || this.time > P.until) return this.pushOff(s);
      if (c.hyper || p.hyper) return;
      P.pv ||= this.pushPoints(c, P.dir);
      P.qv ||= this.pushPoints(v, back(P.dir));
      const step = Math.max(10, (c.speed || 0) * 0.3);
      if (this.time >= P.next || P.gap < step * 3) {
        P.gap = this.pushGap(c, P.pv, v, P.qv, P.dir, Math.max(600, step * 10));
        P.next = this.time + 0.5;
      }
      if (P.gap > (c.speed || 0) / LOGIC_FPS + TOUCH) return;
      // Contact: the corvette digs in and the push begins. Nothing stops it now.
      P.phase = 'push';
      P.until = this.time + PUSH_TIME;
      P.vx = P.dir.x * (c.speed || 0) * 0.3;
      P.vy = P.dir.y * (c.speed || 0) * 0.3;
      P.vz = P.dir.z * (c.speed || 0) * 0.3;
      P.top = clamp((c.maxSpeed || 40) * 0.5, 22, 45);
      // (where the corvette sits on the rammed ship, in that ship's frame)
      const ch = Math.cos(v.heading),
        sh = Math.sin(v.heading),
        rx = c.x - v.x,
        ry = c.y - v.y;
      P.at = { a: rx * ch + ry * sh, b: -rx * sh + ry * ch, z: (c.z || 0) - (v.z || 0), h: wrap(c.heading - v.heading) };
      P.spin = clamp(-P.at.a / Math.max(1, v.hitA || 1), -1, 1) * Math.sign(-P.dir.x * sh + P.dir.y * ch) * 0.006;
      c.sfInvincible = true;
      this.pushSparks(c, 3, true);
      P.pv = this.pushPoints(v, P.dir);
      P.qv = this.pushPoints(p, back(P.dir));
      P.gap = Infinity;
      P.next = 0;
      return;
    }
    if (P.phase === 'push') {
      if (gone(v) || gone(p)) return this.pushOff(s);
      if (this.time >= P.sparks || !P.sparks) {
        P.sparks = this.time + between(0.4, 0.9);
        this.pushSparks(c, 1, false);
      }
      const speed = Math.hypot(P.vx, P.vy, P.vz);
      if (this.time >= P.next || P.gap < speed * 2 + 40) {
        P.gap = this.pushGap(v, P.pv, p, P.qv, P.dir, Math.max(800, speed * 12));
        P.next = this.time + 0.5;
      }
      if (this.time > P.until) return this.pushOff(s);
      if (P.gap > speed / LOGIC_FPS + TOUCH) return;
      // The crash: both are lost, and they go on together, slowing, the corvette still dug in.
      P.phase = 'crash';
      P.vx *= 0.4;
      P.vy *= 0.4;
      P.vz *= 0.4;
      this.pushSparks(v, 4, true, p);
      this.bf2EndScene(true);
      this.bf2Doom(v);
      this.bf2Doom(p);
    }
  },

  // The corvette's end, once the story has moved on (updateBf2): dug into the rammed ship, it goes up when that ship does.
  updatePushes() {
    const P = this.pushNow;
    if (!P || P.phase === 'ram' || P.phase === 'push') return;
    if (P.phase !== 'crash') {
      this.pushNow = null;
      return;
    }
    const c = P.ram,
      o = P.other;
    // (a ship jumped in for the scene is on no lane, so its breakup is run from here)
    if (P.warped && o.sfDoom && !o.dead && !o.hyper) this.bf2Burn(null, o);
    if (P.victim.dead && !c.dead) {
      for (let i = 0; i < 3; i++) this.bf2HullBlast(c, between(120, 220), i === 2);
      c.sfInvincible = false;
      this.world.damage(c, c.maxHealth * 10 + 99999, { shields: false });
    }
    if (c.dead && o.dead) {
      P.phase = 'done';
      this.pushNow = null;
    }
  },

  // The scene is given up before the crash: the ships go back to what they were doing (lane ships to their lanes, the
  // corvette to roaming the battle), and the scene's loss is still due.
  pushOff(s) {
    const P = s.push;
    P.phase = 'done';
    this.bf2EndScene();
    for (const u of [P.ram, P.victim, P.other]) {
      if (!u || u.dead || !u.sfFlight?.push) continue;
      u.sfFlight = u.sfFlight.was;
      // (the ships that came for the scene leave the way they came)
      if (u === P.ram || (P.warped && u === P.other)) {
        u.sfFlight = null;
        if (!u.hyper) this.world.startHyperOut(u);
      }
    }
  },

  // Sparks and blasts where the corvette meets the hull (or, `b` given, where the two capital ships meet).
  pushSparks(c, n, big, b = null) {
    const w = this.world;
    if (!w.fx || !w.viewerSees(c)) return;
    const P = c.sfFlight?.push;
    const d = P?.dir || { x: Math.cos(c.heading), y: Math.sin(c.heading) },
      hh = this.hullHeight(c);
    for (let i = 0; i < n; i++) {
      const reach = b ? (c.hitB || 0) : (c.hitA || 0),
        x = c.x + d.x * reach + (simRandom() - 0.5) * (b ? c.hitA : c.hitB),
        y = c.y + d.y * reach + (simRandom() - 0.5) * (b ? c.hitA : c.hitB),
        z = (c.z || 0) + hh.z0 + (simRandom() - 0.5) * hh.h;
      w.fx.explosion(x, y, z, (big ? 160 : 60) * between(0.7, 1.3), big);
    }
  },

  // Flies a ship in a push (flyShip calls this for one with sfFlight.push).
  flyPush(u, dt) {
    const F = u.sfFlight,
      P = F.push,
      w = this.world;
    const ease = k => Math.min(1, dt * k);
    if (P.phase === 'ram' && u === P.ram) {
      // Full ahead at its mark's side, square on, at the height of the mark's hull.
      // Full ahead at its mark's side (or belly, or back), homing on the point it was aimed at.
      const v = P.victim,
        vh = this.hullHeight(v),
        me = this.hullHeight(u),
        top = Math.max(u.maxSpeed || 40, 50) * 1.3,
        tx = v.x + Math.cos(v.heading) * P.along - u.x,
        ty = v.y + Math.sin(v.heading) * P.along - u.y,
        tz = (v.z || 0) + vh.z0 - (u.z || 0) - me.z0,
        turn = 0.12 * dt;
      u.speed = Math.min(top, (u.speed || 0) + Math.max(u.accel || 8, top * 0.3) * dt);
      u.heading = wrap(u.heading + clamp(wrap(Math.atan2(ty, tx) - u.heading), -turn, turn));
      u.pitch = clamp((u.pitch || 0) + clamp(Math.atan2(tz, Math.hypot(tx, ty)) - (u.pitch || 0), -turn, turn), -1.2, 1.2);
      u.roll = (u.roll || 0) * (1 - ease(2));
      const flat = Math.cos(u.pitch) * u.speed;
      u.x += Math.cos(u.heading) * flat * dt;
      u.y += Math.sin(u.heading) * flat * dt;
      u.z = (u.z || 0) + Math.sin(u.pitch) * u.speed * dt;
    } else if (P.phase === 'ram') {
      // The two capital ships slow to a stop, holding their heading.
      u.speed = Math.max(0, (u.speed || 0) - Math.max(1, (u.accel || 4) * 0.4) * dt);
      u.x += Math.cos(u.heading) * u.speed * dt;
      u.y += Math.sin(u.heading) * u.speed * dt;
    } else if (u === P.ram && P.phase !== 'done') {
      // Dug into the rammed ship's side: it goes where that ship goes.
      const v = P.victim,
        ch = Math.cos(v.heading),
        sh = Math.sin(v.heading);
      u.x = v.x + ch * P.at.a - sh * P.at.b;
      u.y = v.y + sh * P.at.a + ch * P.at.b;
      u.z = (v.z || 0) + P.at.z;
      u.heading = wrap(v.heading + P.at.h);
      u.speed = Math.hypot(P.vx, P.vy, P.vz);
    } else if (u === P.ram) {
      u.speed = 0;
    } else {
      // Pushed (the rammed ship) or struck (the other): carried sideways, slowing once they have met, and once lost,
      // settling and heeling over (bf2Doom).
      if (u === P.victim && P.phase === 'push') {
        // (gathering way slowly: a corvette's engines against a capital ship's weight)
        const want = Math.min(P.top, Math.hypot(P.vx, P.vy, P.vz) + P.top * 0.08 * dt);
        P.vx = P.dir.x * want;
        P.vy = P.dir.y * want;
        P.vz = P.dir.z * want;
        u.heading = wrap(u.heading + P.spin * dt);
        u.roll = (u.roll || 0) + (0.05 * Math.sign(P.spin || 1) - (u.roll || 0)) * ease(0.3);
      }
      if (P.phase === 'push' && u === P.other) {
        u.speed = Math.max(0, (u.speed || 0) - Math.max(1, (u.accel || 4) * 0.4) * dt);
        u.x += Math.cos(u.heading) * u.speed * dt;
        u.y += Math.sin(u.heading) * u.speed * dt;
      } else if (P.phase !== 'push' || u === P.victim) {
        if (P.phase !== 'push') {
          const slow = Math.exp(-dt / 12);
          P.vx *= u === P.victim ? slow : 1;
          P.vy *= u === P.victim ? slow : 1;
          P.vz *= u === P.victim ? slow : 1;
        }
        u.x += P.vx * dt;
        u.y += P.vy * dt;
        u.z = (u.z || 0) + P.vz * dt;
        u.speed = Math.hypot(P.vx, P.vy, P.vz);
      }
      if (u.sfDoom) {
        const me = this.hullHeight(u);
        // (settling as it goes, on top of the way the crash carries it)
        u.z = Math.max((u.z || 0) - 4 * dt, floorAt(w, u.x, u.y) + me.h - me.z0);
        u.roll = (u.roll || 0) + (u.sfDoom.roll - (u.roll || 0)) * ease(0.35);
        u.pitch = (u.pitch || 0) + (-0.11 - (u.pitch || 0)) * ease(0.35);
      }
    }
    u.going = u.speed > 1;
    u.x = clamp(u.x, w.min.x, w.max.x);
    u.y = clamp(u.y, w.min.y, w.max.y);
    u.syncObj();
  }
};
