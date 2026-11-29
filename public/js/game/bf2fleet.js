// Fleet Battle (BF2): starfighters fight through the middle of a vast fleet engagement. The two fleets pass through
// each other: capital ships and frigates of both sides cruise in lanes that are interleaved across the middle of the
// map and stacked at different heights, so every ship has an enemy beside, above or below it trading broadsides, and
// each jumps in at one end of its lane and out at the other, so the battle never stands still and never empties out.
// Corvettes dart through the gaps in three dimensions. Set-piece hulls cannot be destroyed by weapons fire (their
// hardpoints can); instead, every minute and a half one of them breaks up in a scripted explosion and a fresh ship
// jumps into its lane. The battle is won on tickets: each side starts with 250, and loses one for each of its
// starfighters shot down, two for a human pilot's own craft, and fifteen for each of its focus-fire corvettes, pairs of
// which jump into the fight every minute or so.
// Nothing jumps in until the pre-match Hangar timer runs out (see bf2Launch).
// Large maps only (starfightermodes.js).
// Methods of StarfighterMode (mixed in by starfightermode.js); `this` is the mode.

import { simRandom } from './simrandom.js';
import { setZLeash } from './fotgflightai.js';
import { setPlayerZLeash } from './battlefrontflight.js';

export const BF2_TICKETS = 250;
export const BF2_CORVETTE_TICKETS = 15;
// Lanes per side, and the most ships in one lane at once.
const CAPITAL_LANES = 2;
const FRIGATE_LANES = 2;
const MAX_PER_CAPITAL_LANE = 2;
const MAX_PER_FRIGATE_LANE = 3;
// Cruising speeds of lane ships (units/s): one speed per lane, so the ships in a lane keep their spacing.
const LANE_SPEED_MIN = 12;
const LANE_SPEED_MAX = 22;
// Clear space between ships in a lane, chosen per lane.
const SPACING_MIN = 1100;
const SPACING_MAX = 2600;
// Side-by-side lanes: the clear gap between hulls. Close enough that their broadsides (2,200 range) reach each other.
const GAP_MIN = 250;
const GAP_MAX = 900;
// Lanes are flown at heights within this of the plane, and a lane may sit over or under its neighbour.
export const BF2_Z_RANGE = 1150;
const STACK_CHANCE = 0.5;
const CLEAR_Z = 220; // vertical clearance between stacked hulls
const CLEAR_X = 150; // horizontal clearance between side-by-side hulls
const EDGE = 150; // lanes stop this far inside the map
const REFILL_EVERY = 20; // seconds between replacements jumping into one lane
const HULL_FLOOR = 0.15; // weapons fire never takes a set-piece hull below this share
const MAX_CORVETTES = 2; // live focus-fire corvettes per side
const ROAMERS = 2; // corvettes and gunboats per side that dart about the battle
const ROAMER_EVERY = 30; // seconds before a lost roamer is replaced
// The longest a lane runs (units), centred on the map: on a huge or massive map the battle stays one battle.
const MAX_LANE = 14000;
// Hangar ships sit this far outside the lanes.
const HANGAR_BACK = 1400;
// Room a fighter has to fly under the lowest hull (and over the highest) before its altitude leash pulls it back.
const UNDER_CLEARANCE = 650;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const between = (a, b) => a + simRandom() * (b - a);

export const bf2Methods = {
  setupBf2FleetBattle() {
    this.phase = 'fleet';
    this.dramaTimer = 80;
    this.dramaSide = 0;
    this.corvetteTimer = 50;
    this.corvetteSide = 0;
    const sides = [...this.teamState.values()].sort((a, b) => a.index - b.index);
    for (const st of sides) {
      st.tickets = BF2_TICKETS;
      st.roamers = [];
      st.roamerTimer = 0;
    }
    const lanes = this.bf2PlanLanes(sides);
    // Fighters may climb and dive past the stacked fleets, AI and pilots alike: the altitude leash reaches well beyond
    // the highest and lowest hull (lanes, and roaming corvettes at their extremes), so there is always room to fly
    // under (or over) any ship.
    const reach = Math.max(
      BF2_Z_RANGE + 300 + 120,
      ...lanes.map(l => Math.max(Math.abs(l.z + l.z0 - l.hz), Math.abs(l.z + l.z0 + l.hz)))
    );
    this.bf2Clearance = reach + UNDER_CLEARANCE;
    setZLeash(this.bf2Clearance);
    setPlayerZLeash(this.bf2Clearance + 50);
    for (const st of sides) {
      st.lanes = lanes.filter(l => l.st === st);
      st.stagePoints = this.bf2StagePoints(st, lanes);
      st.stageAnchor = st.stagePoints[0];
    }
  },

  // The battle goes live (the pre-match timer has run out): the fleets jump in, every ship to its place in its lane.
  bf2Launch() {
    if (this.bf2Launched) return;
    this.bf2Launched = true;
    for (const st of this.teamState.values()) {
      for (const lane of st.lanes || []) {
        const step = lane.len + lane.spacing;
        const slack = Math.max(0, lane.length - lane.capacity * step + lane.spacing);
        let y = lane.startY + lane.dir * (lane.len / 2 + simRandom() * slack);
        for (let k = 0; k < lane.capacity; k++) {
          this.bf2LaneShip(st, lane, y, true);
          y += lane.dir * step;
        }
      }
      for (let i = 0; i < ROAMERS; i++) this.bf2Roamer(st);
    }
  },

  // The hull of a lane ship type: half length (along its lane), half width, half height and the height of its middle.
  bf2Hull(typeName) {
    const h = this.hullOf(typeName);
    return h ? { hx: h.hx, hy: h.hy, hz: h.hz || h.hy * 0.4, z0: h.z0 || 0 } : null;
  },

  // Both fleets' lanes. The lanes of the two sides alternate across the middle of the map, capital lanes in the
  // middle and frigate lanes outside them; each lane either sits beside the last one (a few hundred units of clear
  // space between hulls) or over or under it. No two lanes' hulls can meet, so lane ships never need to steer.
  bf2PlanLanes(sides) {
    const w = this.world;
    const cx = (w.min.x + w.max.x) / 2;
    const length = Math.min(MAX_LANE, w.max.y - w.min.y - 2 * EDGE);
    const cy = (w.min.y + w.max.y) / 2;
    const specs = [];
    for (const st of sides) {
      const f = st.fleet;
      const cap = [f.flagship, f.heavyFrigate].filter(Boolean);
      const fr = [f.lightFrigate, f.convoy].filter((n, i, a) => n && a.indexOf(n) === i);
      const mk = (pool, role, n) => {
        const hulls = pool.map(t => this.bf2Hull(t)).filter(Boolean);
        if (!hulls.length) return;
        for (let i = 0; i < n; i++)
          specs.push({
            st,
            pool,
            role,
            half: Math.max(...hulls.map(h => h.hy)),
            len: 2 * Math.max(...hulls.map(h => h.hx)),
            hz: Math.max(...hulls.map(h => h.hz)),
            z0: hulls[0].z0,
            max: role === 'capital' ? MAX_PER_CAPITAL_LANE : MAX_PER_FRIGATE_LANE,
            rank: i
          });
      };
      mk(cap, 'capital', CAPITAL_LANES);
      mk(fr, 'frigate', FRIGATE_LANES);
    }
    // Room across the map, less space for the Hangar ships outside the lanes.
    const hangarRoom = Math.max(...sides.map(st => (this.hullOf(st.fleet.lightFrigate)?.hx || 300) * 2)) + HANGAR_BACK + EDGE;
    const room = Math.max(4000, w.max.x - w.min.x - 2 * hangarRoom);
    // Order across the map: frigate lanes outside, capital lanes in the middle, the two sides alternating.
    const pick = (role, rank) => sides.map(st => specs.find(s => s.st === st && s.role === role && s.rank === rank)).filter(Boolean);
    let order = [...pick('frigate', 1), ...pick('capital', 1), ...pick('capital', 0), ...pick('frigate', 0)];
    for (let attempt = 0; attempt < 6; attempt++) {
      const placed = this.bf2Place(order);
      const lo = Math.min(...placed.map(l => l.x - l.half)),
        hi = Math.max(...placed.map(l => l.x + l.half));
      if (hi - lo <= room || order.length <= 2) {
        const shift = cx - (lo + hi) / 2;
        let dirFlip = simRandom() < 0.5 ? 1 : -1;
        return placed.map((l, i) => {
          const dir = (i % 2 ? -1 : 1) * dirFlip;
          const capacity = Math.max(1, Math.min(l.max, Math.floor((length + l.spacing) / (l.len + l.spacing))));
          return {
            ...l,
            x: l.x + shift,
            dir,
            startY: cy - (dir * length) / 2,
            endY: cy + (dir * length) / 2,
            length,
            capacity,
            seq: i,
            nextRefill: 0,
            ships: []
          };
        });
      }
      // Too wide for the map: drop an outer frigate lane and try again.
      const drop = order.findIndex(s => s.role === 'frigate');
      order = drop >= 0 ? order.filter((_, i) => i !== drop) : order.slice(0, -1);
    }
    return [];
  },

  // Lays lanes out left to right (x relative to the first), each beside or over/under the one before.
  bf2Place(order) {
    const placed = [];
    const meets = (a, b) => Math.abs(a.x - b.x) < a.half + b.half + CLEAR_X && Math.abs(a.z + a.z0 - (b.z + b.z0)) < a.hz + b.hz + CLEAR_Z;
    const free = l => placed.every(p => !meets(l, p));
    for (const s of order) {
      const lane = { ...s, spacing: between(SPACING_MIN, SPACING_MAX), speed: between(LANE_SPEED_MIN, LANE_SPEED_MAX), x: 0, z: 0 };
      const prev = placed[placed.length - 1];
      if (!prev) {
        lane.z = between(-0.4, 0.4) * BF2_Z_RANGE;
        placed.push(lane);
        continue;
      }
      let done = false;
      // Over or under the last lane, overlapping it.
      if (simRandom() < STACK_CHANCE) {
        for (let k = 0; k < 6 && !done; k++) {
          lane.x = prev.x + (prev.half + lane.half) * between(-0.5, 0.6);
          const up = simRandom() < 0.5 ? 1 : -1;
          lane.z = prev.z + prev.z0 - lane.z0 + up * (prev.hz + lane.hz + CLEAR_Z + between(0, 250));
          if (Math.abs(lane.z) <= BF2_Z_RANGE && free(lane)) done = true;
        }
      }
      // Beside it, at a height of its own.
      let gap = between(GAP_MIN, GAP_MAX);
      for (let k = 0; k < 40 && !done; k++) {
        lane.x = prev.x + prev.half + gap + lane.half;
        lane.z = between(-0.7, 0.7) * BF2_Z_RANGE;
        if (free(lane)) done = true;
        else if (k % 8 === 7) gap += 300;
      }
      placed.push(lane);
    }
    return placed;
  },

  // Where this side's pilots jump in, in turn: behind its Hangar ship, which sits outside the lanes on its side, spread
  // along the lanes so no one spot can be camped.
  bf2StagePoints(st, lanes) {
    const w = this.world;
    const out = st.index === 0 ? -1 : 1;
    const cx = (w.min.x + w.max.x) / 2;
    const hangar = this.hullOf(st.fleet.lightFrigate) || { hx: 300, hy: 120 };
    const edgeX = (out < 0 ? w.min.x : w.max.x) - out * (EDGE + hangar.hx);
    const outer = lanes.length ? Math.max(...lanes.map(l => (l.x - cx) * out + l.half)) : 0;
    const behind = cx + out * (outer + HANGAR_BACK + hangar.hx);
    const hx = (behind - edgeX) * out > 0 ? edgeX : behind;
    const span = Math.min(MAX_LANE, w.max.y - w.min.y) / 2;
    const cy = (w.min.y + w.max.y) / 2;
    // The Hangar ship faces the battle from its side, in the middle; it is for repair and re-arming only.
    st.hangarShip = this.spawnCapital(st.owner, st.fleet.lightFrigate, hx, cy, st.anchor.heading, 1.0, 'hangar', false);
    if (st.hangarShip) st.hangarShip.sfNoHp = true;
    const px = hx - out * (hangar.hx + 400);
    return [-0.55, 0.55, -0.2, 0.2].map(k => this.clearPoint(px, cy + k * span, st.anchor.heading));
  },

  // One lane ship at y along its lane, cruising for the far end; `warp` brings it in from hyperspace.
  bf2LaneShip(st, lane, y, warp) {
    const type = lane.pool[lane.seq++ % lane.pool.length];
    const heading = lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    const u = this.spawnCapital(st.owner, type, lane.x, y, heading, 1.0, lane.role, warp, { exact: true });
    if (!u) return null;
    u.sfSetPiece = true;
    u.sfHullFloor = HULL_FLOOR;
    u.sfNoHp = true;
    u.sfLane = lane;
    u.z = lane.z + (simRandom() - 0.5) * 60;
    u.maxSpeed = lane.speed;
    u.accel = Math.max(u.accel || 0, lane.speed);
    u.sfFlight = { x: lane.x, y: lane.endY, z: u.z, speed: lane.speed, lane: true };
    u.syncObj?.();
    lane.ships.push(u);
    (lane.role === 'capital' ? st.capitals : st.frigates).push(u);
    return u;
  },

  // A corvette or gunboat that darts through the battle (see bf2Roam).
  bf2Roamer(st, type = st.fleet.raider || st.fleet.escort, focus = false, at = null) {
    const lanes = [...this.teamState.values()].flatMap(s => s.lanes || []);
    const w = this.world;
    const cx = (w.min.x + w.max.x) / 2,
      cy = (w.min.y + w.max.y) / 2;
    const spread = lanes.length ? Math.max(...lanes.map(l => Math.abs(l.x - cx) + l.half)) : 2000;
    const p = at || { x: cx + (simRandom() - 0.5) * 2 * spread, y: cy + (simRandom() - 0.5) * Math.min(MAX_LANE, w.max.y - w.min.y) * 0.8 };
    const e = this.spawnCapital(st.owner, type, p.x, p.y, st.anchor.heading, focus ? 0.9 : 1.0, 'escort', true, { exact: true });
    if (!e) return null;
    e.z = (simRandom() - 0.5) * 2 * BF2_Z_RANGE;
    e.sfRoamer = true;
    e.setOrder({ kind: 'idle' });
    e.sfFlight = null;
    this.bf2Roam(st, e);
    e.syncObj?.();
    if (focus) st.escorts.push(e);
    else st.roamers.push(e);
    return e;
  },

  // A roaming corvette's next run: alongside an enemy lane ship, past its flank and above or below it, at speed.
  bf2Roam(st, e) {
    const enemy = this.otherTeam(st);
    const marks = (enemy?.lanes || []).flatMap(l => l.ships).filter(u => u && !u.dead && !u.hyper);
    const w = this.world;
    const speed = Math.max((e.maxSpeed || 40) * 2.4, 95);
    if (!marks.length) {
      e.sfFlight = { x: (w.min.x + w.max.x) / 2, y: (w.min.y + w.max.y) / 2, z: 0, speed, until: this.time + 20 };
      return;
    }
    const m = marks[Math.floor(simRandom() * marks.length)];
    const side = simRandom() < 0.5 ? -1 : 1;
    const hz = this.hullHeight(m);
    e.sfFlight = {
      x: m.x + side * ((m.hitB || 300) + between(350, 1000)),
      y: m.y + (simRandom() - 0.5) * 2 * (m.hitA || 500),
      z: clamp((m.z || 0) + (simRandom() < 0.5 ? -1 : 1) * (hz.h + between(150, 600)), -BF2_Z_RANGE - 300, BF2_Z_RANGE + 300),
      speed,
      until: this.time + 22 + simRandom() * 10
    };
  },

  // `n` points spread over the whole battle, along the lanes and across them: the stretches AI squadrons keep to.
  bf2Sectors(n) {
    const w = this.world;
    const lanes = [...this.teamState.values()].flatMap(s => s.lanes || []);
    const cx = (w.min.x + w.max.x) / 2,
      cy = (w.min.y + w.max.y) / 2;
    const lo = lanes.length ? Math.min(...lanes.map(l => l.x)) : cx - 1500,
      hi = lanes.length ? Math.max(...lanes.map(l => l.x)) : cx + 1500;
    const span = (Math.min(MAX_LANE, w.max.y - w.min.y) / 2) * 0.85;
    const k = Math.max(4, n);
    return Array.from({ length: k }, (_, i) => ({ x: lo + ((i * 0.618034) % 1) * (hi - lo), y: cy - span + ((i + 0.5) / k) * 2 * span }));
  },

  // Half height and middle height of any ship, from its model, as drawn.
  hullHeight(u) {
    if (u.sfHz === undefined) {
      const b = u.model?.box;
      const s = u.scale || 1;
      u.sfHz = b ? ((b.max.z - b.min.z) / 2) * s : (u.hitB || 40) * 0.5;
      u.sfZ0 = b ? ((b.max.z + b.min.z) / 2) * s : 0;
    }
    return { h: u.sfHz, z0: u.sfZ0 };
  },

  // The ships a flying ship may have to get past, gathered once per step.
  flightObstacles() {
    if (this.obstaclesAt === this.world.time && this.obstacleList) return this.obstacleList;
    this.obstaclesAt = this.world.time;
    return (this.obstacleList = this.world.units.filter(o => !o.dead && !o.hyper && !o.isFighter && !o.isSquad && o.hitA > 0));
  },

  // Flies a Fleet Battle ship (sim.js calls this instead of its own movement for a ship with `sfFlight`): turn toward
  // the goal, climb or dive to its height, and get past other ships in three dimensions. A ship in the way only counts
  // if its hull shares this ship's height; then this ship climbs over or dives under it rather than steering around.
  // Lane ships fly straight: their lanes never meet.
  flyShip(u, dt) {
    const F = u.sfFlight;
    if (!F || u.hyper) return;
    const w = this.world;
    const engine = u.engineAlive?.() === false ? 0.35 : 1;
    const top = (F.speed || u.maxSpeed || 20) * engine;
    const dx = F.x - u.x,
      dy = F.y - u.y,
      d = Math.hypot(dx, dy);
    const wantH = d > 1 ? Math.atan2(dy, dx) : u.heading;
    let wantZ = F.z ?? u.z ?? 0,
      want = top;
    const me = this.hullHeight(u);
    const uz = (u.z || 0) + me.z0;
    if (!F.lane) {
      const ch = Math.cos(u.heading),
        sh = Math.sin(u.heading);
      const look = Math.max(500, u.speed * 7),
        myA = u.hitA || 100,
        myB = u.hitB || 50;
      let nearest = Infinity;
      for (const o of this.flightObstacles()) {
        if (o === u) continue;
        const rx = o.x - u.x,
          ry = o.y - u.y;
        const reach = Math.max(o.hitA || 100, o.hitB || 50);
        const along = rx * ch + ry * sh;
        if (along < -reach - myA || along > look + reach + myA) continue;
        if (Math.abs(-rx * sh + ry * ch) > myB + reach + 120) continue;
        const oh = this.hullHeight(o),
          oz = (o.z || 0) + oh.z0,
          gap = me.h + oh.h + 140;
        if (Math.abs(oz - uz) >= gap) continue; // well over or under it: it is not in the way
        if (along >= nearest) continue;
        nearest = along;
        // Over or under, whichever is nearer (or toward the goal height when level).
        const up = uz === oz ? (wantZ >= uz ? 1 : -1) : uz > oz ? 1 : -1;
        wantZ = oz - me.z0 + up * (gap + 80);
        if (along < reach + myA) want = Math.min(want, top * 0.45);
      }
    } else if (d < 1) want = 0;
    if (!F.lane && d < 400) want *= Math.max(0.35, d / 400);
    const diff = wrap(wantH - u.heading);
    const rate = (u.turnRate || 0.1) * (F.lane ? 1 : 1.8);
    const turn = clamp(diff, -rate * dt, rate * dt);
    u.heading = wrap(u.heading + turn);
    if (Math.abs(diff) > 1.2) want *= 0.55;
    const a = Math.max(u.accel || 8, top * 0.3) * dt;
    u.speed = clamp((u.speed || 0) + clamp(want - (u.speed || 0), -a * 1.5, a), 0, top);
    const climb = Math.max(14, top * 0.55) * dt;
    const dz = clamp(wantZ - (u.z || 0), -climb, climb);
    u.z = (u.z || 0) + dz;
    // A small bank into turns and a nose-up or -down while climbing, for the look of it.
    u.roll = clamp((u.roll || 0) * 0.92 - (turn / Math.max(1e-4, rate * dt)) * 0.012, -0.22, 0.22);
    u.pitch = clamp((u.pitch || 0) * 0.9 + (dz / Math.max(1e-4, climb)) * 0.008, -0.12, 0.12);
    if (u.speed > 0.01) {
      u.x += Math.cos(u.heading) * u.speed * dt;
      u.y += Math.sin(u.heading) * u.speed * dt;
    }
    u.going = u.speed > 1;
    u.x = clamp(u.x, w.min.x, w.max.x);
    u.y = clamp(u.y, w.min.y, w.max.y);
    u.syncObj();
  },

  // Every two seconds: each lane ship cruises on for the far end and jumps out when it gets there; an empty place at
  // the start of a lane is filled by a fresh ship jumping in; roaming corvettes start new runs, and lost ones are
  // replaced.
  driveLanes() {
    if (!this.bf2Launched) return;
    for (const st of this.teamState.values()) {
      for (const lane of st.lanes || []) {
        lane.ships = lane.ships.filter(u => u && !u.dead);
        for (const u of lane.ships) {
          if (u.hyper) continue;
          const left = (lane.endY - u.y) * lane.dir;
          if (left <= lane.len / 2 + 40) this.world.startHyperOut(u);
        }
        const cruising = lane.ships.filter(u => !(u.hyper && u.hyper.out));
        if (cruising.length >= lane.capacity || this.time < lane.nextRefill) continue;
        const startY = lane.startY + lane.dir * (lane.len / 2);
        const clear = cruising.every(u => {
          const at = u.hyper ? u.hyper.ty : u.y;
          return (at - startY) * lane.dir > lane.len + lane.spacing;
        });
        if (!clear) continue;
        lane.nextRefill = this.time + REFILL_EVERY;
        this.bf2LaneShip(st, lane, startY, true);
      }
      st.roamers = (st.roamers || []).filter(e => e && !e.dead);
      for (const e of [...st.roamers, ...st.escorts.filter(e => e && !e.dead && e.sfRoamer)]) {
        if (e.hyper) continue;
        const F = e.sfFlight;
        if (!F || this.time > F.until || Math.hypot(F.x - e.x, F.y - e.y) < 350) this.bf2Roam(st, e);
      }
      if (st.roamers.length < ROAMERS && (st.roamerTimer -= 2) <= 0) {
        st.roamerTimer = ROAMER_EVERY;
        this.bf2Roamer(st);
      }
    }
  },

  updateBf2(dt) {
    // Scripted capital ship losses, the two sides in turn.
    this.dramaTimer -= dt;
    if (this.dramaTimer <= 0) {
      this.dramaTimer = 75 + simRandom() * 20;
      const st = this.teams[this.dramaSide++ % 2] && this.teamState.get(this.teams[(this.dramaSide - 1) % 2].id);
      const pool = (st?.capitals || []).filter(u => u && !u.dead && !u.hyper);
      const doomed = pool.length ? pool[Math.floor(simRandom() * pool.length)] : null;
      if (doomed) this.bf2Scuttle(st, doomed);
    }
    // Focus-fire corvettes, the two sides in turn.
    this.corvetteTimer -= dt;
    if (this.corvetteTimer <= 0) {
      this.corvetteTimer = 55 + simRandom() * 15;
      const st = this.teams[this.corvetteSide % 2] && this.teamState.get(this.teams[this.corvetteSide % 2].id);
      this.corvetteSide++;
      if (st) this.bf2Corvettes(st);
    }
  },

  // A set-piece capital ship of side `st` suffers a catastrophic hull failure and breaks up.
  bf2Scuttle(st, u) {
    const enemy = this.otherTeam(st);
    const name = String(u.type.name).replace(/_/g, ' ').toUpperCase();
    this.world.onEvent('sfPhaseBanner', {
      kind: 'capital_lost',
      attackerTeamId: enemy?.team.id,
      atkTitle: 'ENEMY CAPITAL SHIP DESTROYED',
      atkSubtitle: `THE ENEMY ${name} IS BREAKING UP`,
      defTitle: 'WE HAVE LOST A CAPITAL SHIP',
      defSubtitle: `CRITICAL HULL FAILURE ABOARD OUR ${name}`
    });
    u.sfHullFloor = 0;
    u.sfScuttled = true;
    this.world.damage(u, u.maxHealth * 10 + 99999, { shields: false });
  },

  // A pair of side `st`'s anti-fighter corvettes jumps into the middle of the battle and starts making runs on the
  // enemy fleet: a prize worth fifteen of its tickets each to the enemy.
  bf2Corvettes(st) {
    const live = st.escorts.filter(e => e && !e.dead && e.sfFocus).length;
    if (live >= MAX_CORVETTES) return;
    const w = this.world;
    const cx = (w.min.x + w.max.x) / 2,
      cy = (w.min.y + w.max.y) / 2;
    const span = Math.min(MAX_LANE, w.max.y - w.min.y) / 2;
    const y0 = cy + (simRandom() - 0.5) * span;
    const spawned = [];
    for (let i = live; i < MAX_CORVETTES; i++) {
      const at = { x: cx + (simRandom() - 0.5) * 1600, y: y0 + (i - live - 0.5) * 900 };
      const e = this.bf2Roamer(st, st.fleet.escort, true, at);
      if (!e) continue;
      e.sfFocus = true;
      spawned.push(e);
    }
    if (!spawned.length) return;
    const enemy = this.otherTeam(st);
    this.world.onEvent('sfPhaseBanner', {
      kind: 'corvettes',
      attackerTeamId: enemy?.team.id,
      atkTitle: `FOCUS FIRE: ENEMY CORVETTES (-${BF2_CORVETTE_TICKETS} TICKETS)`,
      atkSubtitle: 'ANTI-FIGHTER CORVETTES HAVE JUMPED INTO THE FIGHT',
      defTitle: 'OUR CORVETTES HAVE ARRIVED',
      defSubtitle: `PROTECT THEM: EACH ONE LOST COSTS ${BF2_CORVETTE_TICKETS} TICKETS`
    });
  },

  // A unit has died in a Fleet Battle: its side pays the tickets it is worth.
  bf2Kill(u, vicSt) {
    if (!vicSt || this.world.winner) return;
    let cost = 0;
    if (u.isFighter) cost = u.player?.human && (u.sfPiloted || !u.squad) ? 2 : 1;
    else if (u.sfFocus) cost = BF2_CORVETTE_TICKETS;
    if (!cost) return;
    vicSt.tickets = Math.max(0, vicSt.tickets - cost);
    const enemy = this.otherTeam(vicSt);
    if (vicSt.tickets <= BF2_TICKETS * 0.15 && !this.victoryNearFired.has(`tickets_${vicSt.team.id}`)) {
      this.victoryNearFired.add(`tickets_${vicSt.team.id}`);
      if (enemy) this.world.onEvent('sfVictoryNear', { teamId: enemy.team.id });
    }
    if (vicSt.tickets <= 0 && enemy) this.declareVictory(enemy);
  }
};
