// Fleet ships of a Starfighter battle: placing ships by the size of their hulls, the Hangar ships, Flash Action's
// warp-in tiers, staging squadrons between phases, and keeping every ship on station as the line advances.
// Methods of StarfighterMode (mixed in by starfightermode.js); `this` is the mode.

import { db } from '../gamedata.js';
import { buildModel, getModelData } from '../model.js';
import { simRandom } from './simrandom.js';
import { sfShipScale } from './shipscale.js';
import { normalizeCapitalStats } from './starfighterfleets.js';

// Clear space kept between two fleet ships' hulls.
const HULL_GAP = 140;

// How far each side's fleet anchor sits from the middle of the map: 42% of the width, but never more than 6500 units,
// so on a huge or massive map the fleets still face each other across one battle rather than 30 km of empty space.
export const SF_MAX_SPAN = 6500;
export const sfFleetSpan = w => {
  const width = w.max.x - w.min.x;
  return Math.min(width / 2 - 380, Math.max(1650, Math.min(SF_MAX_SPAN, width * 0.42)));
};

export const fleetMethods = {
  // Half the length (hx), half the width (hy) and half the height (hz, with z0 the height of its middle) of a fleet
  // ship of this type, as it will be drawn here, facing along x. Measured from its model before it is made, so ships can be placed by their size before they jump in.
  hullOf(typeName) {
    const cache = (this.hullCache ||= new Map());
    if (cache.has(typeName)) return cache.get(typeName);
    const t = db.type(typeName);
    const data = t && getModelData(t.str('Space_Model_Name'));
    let hull = null;
    if (data) {
      const box = buildModel(data, { headless: true }).box;
      const s = sfShipScale(this.world, t, box) || t.num('Scale_Factor', 1) * 2.5;
      hull = {
        hx: ((box.max.y - box.min.y) / 2) * s,
        hy: ((box.max.x - box.min.x) / 2) * s,
        hz: ((box.max.z - box.min.z) / 2) * s,
        z0: ((box.max.z + box.min.z) / 2) * s
      };
    }
    cache.set(typeName, hull);
    return hull;
  },

  // The axis-aligned half extents of a fleet ship's hull where it is now (where it will be, while it is in a jump).
  hullBox(u) {
    const A = u.hitA || u.visualRadius || 100,
      B = u.hitB || A * 0.5;
    const c = Math.abs(Math.cos(u.heading || 0)),
      s = Math.abs(Math.sin(u.heading || 0));
    const at = u.hyper ? { x: u.hyper.tx, y: u.hyper.ty } : u;
    return { x: at.x, y: at.y, hx: c * A + s * B, hy: s * A + c * B };
  },

  // Whether point p is within `pad` of ship u's hull.
  nearHull(p, u, pad) {
    const b = this.hullBox(u);
    return Math.abs(p.x - b.x) < b.hx + pad && Math.abs(p.y - b.y) < b.hy + pad;
  },

  // Where a fleet ship of this type, wanted at (x, y) facing along x, goes: the nearest place to it where its whole
  // hull is on the map and clear of every other fleet ship's, preferring to stay in its rank (sideways moves cost less
  // than moves forward or back) and, among equals, the `flankSign` side. A ship under a third of its length does not
  // move it (a corvette never pushes a Star Destroyer off its line): those it lands on are returned in `evict`, to be
  // moved out of its way.
  placeHull(typeName, x, y, flankSign = 1, ignore = null) {
    const me = this.hullOf(typeName);
    if (!me) return { x, y, evict: [] };
    const w = this.world,
      m = 120;
    const fit = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
    const fx = v => fit(v, w.min.x + me.hx + m, w.max.x - me.hx - m),
      fy = v => fit(v, w.min.y + me.hy + m, w.max.y - me.hy - m);
    const others = [],
      small = [];
    for (const o of w.units) {
      if (o === ignore || o.dead || !o.type || o.isFighter || o.isPad || !o.isMobile) continue;
      const b = this.hullBox(o);
      (Math.max(b.hx, b.hy) < me.hx / 3 ? small : others).push({ u: o, x: b.x, y: b.y, sx: me.hx + b.hx + HULL_GAP, sy: me.hy + b.hy + HULL_GAP });
    }
    const free = (px, py) => others.every(o => Math.abs(px - o.x) >= o.sx - 1e-6 || Math.abs(py - o.y) >= o.sy - 1e-6);
    const done = p => ({ ...p, evict: small.filter(o => Math.abs(p.x - o.x) < o.sx && Math.abs(p.y - o.y) < o.sy).map(o => o.u) });
    const want = { x: fx(x), y: fy(y) };
    if (free(want.x, want.y)) return done(want);
    // Candidates: just clear of each ship in the way, beside it or ahead of / behind it; then those moved once more.
    let cands = [];
    for (const o of others) cands.push([want.x, o.y + o.sy], [want.x, o.y - o.sy], [o.x + o.sx, want.y], [o.x - o.sx, want.y]);
    const more = [];
    for (const [cx, cy] of cands) for (const o of others) more.push([cx, o.y + o.sy], [cx, o.y - o.sy], [o.x + o.sx, cy], [o.x - o.sx, cy]);
    cands = cands.concat(more);
    let best = null,
      bd = Infinity;
    for (const [cx, cy] of cands) {
      const px = fx(cx),
        py = fy(cy);
      if (!free(px, py)) continue;
      const dy = py - want.y;
      const d = (px - want.x) ** 2 * 2.25 + dy ** 2 + (dy * flankSign < 0 ? 1 : 0);
      if (d < bd) {
        bd = d;
        best = { x: px, y: py };
      }
    }
    return done(best || want);
  },

  // Moves fleet ships out from under a ship that has just taken their place (see placeHull): each is given the nearest
  // clear station and flies to it.
  evictFrom(units) {
    for (const o of units) {
      if (o.dead || !o.sfStation) continue;
      const p = this.placeHull(o.type.name, o.sfStation.x, o.sfStation.y, o.sfStation.flankSign || 1, o);
      Object.assign(o.sfStation, { x: p.x, y: p.y, baseX: p.x, baseY: p.y });
      o.setOrder({ kind: 'move', x: p.x, y: p.y, attack: false });
    }
  },

  clearOfHazards(x, y, pad = 260, avoidShips = true, ignoreUnit = null, flankBias = 0) {
    let rx = x,
      ry = y;
    for (let pass = 0; pass < 4; pass++) {
      for (const u of this.world.units) {
        if (u.dead || u === ignoreUnit || !u.type) continue;
        // Without avoidShips nothing that moves counts: a big ship (collR >= 90) is no map obstacle, and ships that push
        // each other a little differently every step walk a whole line sideways.
        if (!avoidShips && u.isMobile) continue;
        const isHazard = u.type.bool('Is_Nebula') || u.type.bool('Is_Ion_Storm') || u.type.bool('Is_Asteroid_Field');
        const isMapObstacle = !u.isFighter && !u.isPad && (u.isStructure || (u.collR || 0) >= 90);
        const isOtherShip = avoidShips && !u.isFighter && !u.isPad && !isHazard;
        if (!isHazard && !isMapObstacle && !isOtherShip) continue;
        const r =
          isHazard || isMapObstacle
            ? Math.max(u.radius || 0, u.visualRadius || 0, u.collR || 0, 220) + pad
            : Math.max(u.hitRadius || 0, u.visualRadius || 0, 140) + Math.min(pad, 220);
        const dx = rx - u.x,
          dy = ry - u.y;
        const d = Math.hypot(dx, dy);
        if (d < r) {
          const push = r - d + 55;
          // When splitting around a large central obstacle, bias deflection cleanly onto the ship's flank (+Y or -Y)
          if (flankBias && (isHazard || isMapObstacle)) {
            ry += flankBias * push;
          } else {
            const nx = d > 1 ? dx / d : 0;
            const ny = d > 1 ? dy / d : flankBias || (ry >= 0 ? 1 : -1);
            rx += nx * push;
            ry += ny * push;
          }
        }
      }
    }
    return {
      x: Math.max(this.world.min.x + 260, Math.min(this.world.max.x - 260, rx)),
      y: Math.max(this.world.min.y + 260, Math.min(this.world.max.y - 260, ry))
    };
  },

  // `opts.exact`: spawn at (x, y) as given, for a ship whose place is already known to be clear (a Fleet Battle lane).
  spawnCapital(owner, typeName, x, y, heading, hpScale = 1, role = 'frigate', warpIn = false, opts = {}) {
    const t = db.type(typeName);
    if (!t || !owner) return null;
    const cy = (this.world.min.y + this.world.max.y) * 0.5;
    const flankSign = y >= cy ? 1 : -1;
    let place = { x, y, evict: [] };
    if (!opts.exact) {
      const safe = this.clearOfHazards(x, y, 260, false, null, flankSign);
      place = this.placeHull(typeName, safe.x, safe.y, flankSign);
    }
    x = place.x;
    y = place.y;
    const u = this.world.spawn(t, owner, x, y, heading);
    if (!u || u.isSquad) return null;
    this.evictFrom(place.evict);
    u.noGarrison = true;
    u.sfRole = role;
    u.sfInvincible = role === 'hangar';
    if (role === 'hangar') {
      u.invulnerable = true;
      u.targetableUnit = false; // No AI bomber, fighter, or cruiser will ever target the invincible rear Hangar ship!
      u.maxSpeed = 0;
      u.turnRate = 0;
    } else if (role === 'flagship' || role === 'capital') {
      // Monumental dreadnought weight — slow, deliberate turns so EaW pathfinding never pirouettes!
      u.maxSpeed *= 0.4;
      u.turnRate *= 0.22;
      u.accel *= 0.4;
    } else if (role === 'frigate') {
      // Heavy cruiser feel
      u.maxSpeed *= 0.46;
      u.turnRate *= 0.28;
      u.accel *= 0.48;
    } else {
      // Corvettes, Raiders, Convoys: smoother, less jittery turns than raw EaW RTS pathfinding
      u.maxSpeed *= 0.65;
      u.turnRate *= 0.48;
      u.accel *= 0.65;
    }
    u.sfStation = { x, y, baseX: x, baseY: y, heading, flankSign, patrolPhase: simRandom() * Math.PI * 2 };
    u.setOrder({ kind: 'idle', face: heading });
    normalizeCapitalStats(u, role, hpScale);
    if (role === 'hangar') {
      // Rear Hangar ship provides close-range spawn-camp deterrence (~620u) without firing into the main battlefield
      const HANGAR_DEF_RANGE = 620;
      if (u.weapon) u.weapon.range = Math.min(u.weapon.range || HANGAR_DEF_RANGE, HANGAR_DEF_RANGE);
      if (u.weapons) for (const g of u.weapons) if (g) g.range = Math.min(g.range || HANGAR_DEF_RANGE, HANGAR_DEF_RANGE);
      if (u.hardpoints) for (const hp of u.hardpoints) if (hp.isWeapon) hp.range = Math.min(hp.range || HANGAR_DEF_RANGE, HANGAR_DEF_RANGE);
      u.maxRange = Math.min(u.maxRange || HANGAR_DEF_RANGE, HANGAR_DEF_RANGE);
      u.attackRange = Math.min(u.attackRange || HANGAR_DEF_RANGE, HANGAR_DEF_RANGE);
    }
    if (role === 'escort' && u.hardpoints) {
      // Slightly tune anti-fighter escort flak accuracy so 3 escorts are fair to fight
      for (const hp of u.hardpoints) {
        if (hp.isWeapon) hp.inaccuracy = Math.max(hp.inaccuracy || 0, 14);
      }
    }
    // Cap long-range artillery missile/torpedo ranges on all large ships (prevents Broadside/Marauder cross-map spam!)
    const MAX_CAP_MISSILE_RANGE = 1050;
    if (u.weapon?.proj && /MISSILE|TORP|ROCKET/i.test(u.weapon.proj.name)) {
      u.weapon.range = Math.min(u.weapon.range || MAX_CAP_MISSILE_RANGE, MAX_CAP_MISSILE_RANGE);
    }
    if (u.weapons) {
      for (const g of u.weapons) {
        if (g?.proj && /MISSILE|TORP|ROCKET/i.test(g.proj.name)) {
          g.range = Math.min(g.range || MAX_CAP_MISSILE_RANGE, MAX_CAP_MISSILE_RANGE);
        }
      }
    }
    if (u.hardpoints) {
      for (const hp of u.hardpoints) {
        if (hp.isWeapon && hp.proj && /MISSILE|TORP|ROCKET/i.test(hp.proj.name)) {
          hp.range = Math.min(hp.range || MAX_CAP_MISSILE_RANGE, MAX_CAP_MISSILE_RANGE);
        }
      }
    }
    if (u.maxRange > MAX_CAP_MISSILE_RANGE && (u.weapon?.proj && /MISSILE|TORP|ROCKET/i.test(u.weapon.proj.name))) {
      u.maxRange = MAX_CAP_MISSILE_RANGE;
      u.attackRange = Math.min(u.attackRange || MAX_CAP_MISSILE_RANGE, MAX_CAP_MISSILE_RANGE);
    }
    // Boost non-missile turbolaser/laser range on frigates & flagships so fleets trade cinematic low-damage (0.12x)
    // atmospheric broadsides across the battlefield (while missiles stay capped at 1050u so no Broadside spam!)
    if (role === 'frigate' || role === 'flagship' || role === 'capital') {
      const ATMO_LASER_RANGE = 2200;
      const isMissileProj = proj => !!(proj && /MISSILE|TORP|ROCKET/i.test(proj.name));
      if (u.weapon?.proj && !isMissileProj(u.weapon.proj)) {
        u.weapon.range = Math.max(u.weapon.range || 0, ATMO_LASER_RANGE);
      }
      if (u.weapons) {
        for (const g of u.weapons) {
          if (g?.proj && !isMissileProj(g.proj)) g.range = Math.max(g.range || 0, ATMO_LASER_RANGE);
        }
      }
      if (u.hardpoints) {
        for (const hp of u.hardpoints) {
          if (hp.isWeapon && hp.proj && !isMissileProj(hp.proj)) {
            hp.range = Math.max(hp.range || 0, ATMO_LASER_RANGE);
          }
        }
      }
      u.maxRange = Math.max(u.maxRange || 0, ATMO_LASER_RANGE);
      u.attackRange = Math.max(u.attackRange || 0, ATMO_LASER_RANGE);
    }
    if (warpIn) {
      // Trigger EaW's native hyperspace warp-in animation ({ f, tx, ty, h, shown })
      this.world.startHyperspace(u);
    }
    return u;
  },

  // A point on the map, `pad` inside its edges.
  clearPoint(x, y, heading, pad = 260) {
    const w = this.world;
    return { x: Math.max(w.min.x + pad, Math.min(w.max.x - pad, x)), y: Math.max(w.min.y + pad, Math.min(w.max.y - pad, y)), heading };
  },

  // Fleet Battle lanes of one side: the Flagship holds the centre line; the frigates of every tier come in on lanes
  // either side of it, wide enough that it can jump in between them; the Hangar ship sits behind the line on the outer
  // edge of one frigate lane, and pilots launch from just ahead of its bow.
  fleetLanes(st) {
    const f = st.fleet;
    const flag = this.hullOf(f.flagship) || { hx: 1000, hy: 500 };
    const frigHy = Math.max(200, ...[f.lightFrigate, f.heavyFrigate].map(n => this.hullOf(n)?.hy || 0));
    const frigate = Math.max(390, flag.hy + frigHy + HULL_GAP + 60);
    // Where the Flagship's bow will be, so the escorts that come before it screen ahead of it rather than sit in its way.
    const dir = st.index === 0 ? 1 : -1,
      w = this.world;
    const flagX = Math.max(w.min.x + flag.hx + 120, Math.min(w.max.x - flag.hx - 120, st.anchor.x));
    const escHx = this.hullOf(f.escort)?.hx || 120;
    const ahead = (a, b) => (dir > 0 ? Math.max(a, b) : Math.min(a, b));
    const escortX = ahead(st.midAnchor.x + dir * 130, flagX + dir * (flag.hx + HULL_GAP + escHx));
    return { flag, frigate, hangar: frigate + frigHy + HULL_GAP, escortX };
  },

  setupFleetBattle() {
    this.phase = 'dogfight';
    this.morale = 0;
    this.attackerTeamIdx = -1;
    // Invincible rear Hangar / Staging Ships warp in when the battle goes live (safe spawn & re-arm protection far behind the line)
    for (const st of this.teamState.values()) this.spawnHangarShip(st);
  },

  // A side's invincible Hangar ship, behind its line on the outer edge of a frigate lane; pilots launch from just
  // ahead of its bow.
  spawnHangarShip(st) {
    const side = st.index === 0 ? -1 : 1,
      dir = -side;
    const lanes = this.fleetLanes(st);
    const hangarHy = this.hullOf(st.fleet.lightFrigate)?.hy || 150;
    st.hangarShip = this.spawnCapital(st.owner, st.fleet.lightFrigate, st.stageAnchor.x, st.stageAnchor.y + side * (lanes.hangar + hangarHy), st.anchor.heading, 1.0, 'hangar', false);
    const hs = st.hangarShip;
    if (hs) st.stageAnchor = this.clearPoint(hs.x + dir * ((hs.hitA || 150) + 260), hs.y, st.anchor.heading);
  },

  warpInDefenseTier(defSt, tier) {
    defSt.tier = tier;
    defSt.frigates = defSt.frigates.filter(f => f && !f.dead);
    defSt.escorts = defSt.escorts.filter(e => e && !e.dead);
    const f = defSt.fleet;
    const dir = defSt.index === 0 ? 1 : -1;
    let focusX = defSt.midAnchor.x,
      focusY = defSt.midAnchor.y,
      title = 'REINFORCEMENTS ARRIVING',
      subtitle = '';

    const defFac = (defSt.team.factionName || defSt.team.faction || 'DEFENDER').toUpperCase();
    const lanes = this.fleetLanes(defSt);
    if (tier === 1) {
      const a = this.spawnCapital(defSt.owner, f.lightFrigate, defSt.midAnchor.x, defSt.midAnchor.y + lanes.frigate, defSt.anchor.heading, 0.75, 'frigate', true);
      const b = this.spawnCapital(defSt.owner, f.lightFrigate, defSt.midAnchor.x, defSt.midAnchor.y - lanes.frigate, defSt.anchor.heading, 0.75, 'frigate', true);
      const e = this.spawnCapital(defSt.owner, f.escort, lanes.escortX, defSt.midAnchor.y, defSt.anchor.heading, 0.9, 'escort', true);
      if (a) defSt.frigates.push(a);
      if (b) defSt.frigates.push(b);
      if (e) defSt.escorts.push(e);
      subtitle = `${defFac} LIGHT FRIGATES WARPING IN`;
    } else if (tier === 2) {
      const a = this.spawnCapital(defSt.owner, f.heavyFrigate, defSt.midAnchor.x - dir * 120, defSt.midAnchor.y + lanes.frigate, defSt.anchor.heading, 0.9, 'frigate', true);
      const b = this.spawnCapital(defSt.owner, f.heavyFrigate, defSt.midAnchor.x - dir * 120, defSt.midAnchor.y - lanes.frigate, defSt.anchor.heading, 0.9, 'frigate', true);
      const e = this.spawnCapital(defSt.owner, f.escort, lanes.escortX - dir * 40, defSt.midAnchor.y, defSt.anchor.heading, 0.9, 'escort', true);
      if (a) defSt.frigates.push(a);
      if (b) defSt.frigates.push(b);
      if (e) defSt.escorts.push(e);
      focusX = defSt.midAnchor.x - dir * 120;
      subtitle = `${defFac} HEAVY FRIGATES WARPING IN`;
    } else if (tier === 3) {
      defSt.flagship = this.spawnCapital(defSt.owner, f.flagship, defSt.anchor.x, defSt.anchor.y, defSt.anchor.heading, 1.0, 'flagship', true);
      // Its escorts screen its bow.
      const fl = defSt.flagship;
      const bow = fl ? fl.x + dir * (this.hullBox(fl).hx + (this.hullOf(f.escort)?.hx || 120) + HULL_GAP) : defSt.anchor.x + dir * 280;
      const spread = Math.max(420, (lanes.flag.hy || 0) * 0.7);
      for (const oy of [-spread, 0, spread]) {
        const e = this.spawnCapital(defSt.owner, f.escort, bow, (fl ? fl.y : defSt.anchor.y) + oy, defSt.anchor.heading, 0.8, 'escort', true);
        if (e) defSt.escorts.push(e);
      }
      focusX = fl ? fl.x : defSt.anchor.x;
      focusY = fl ? fl.y : defSt.anchor.y;
      title = 'CAPITAL SHIP ARRIVING';
      subtitle = `${defFac} FLAGSHIP & ESCORTS WARPING IN`;
    }

    const dur = tier >= 3 ? 7.5 : 6.5;
    // The fighters' jump waits out the cutscene, so pilots ride the hyperspace tunnel in once it ends instead of
    // arriving unseen while the camera is on the fleet.
    this.resetSquadronPositions(dur);
    this.cutsceneTimer = dur;
    this.cutsceneInfo = { focusX, focusY, focusZ: 30, heading: defSt.anchor.heading, tier, title, subtitle, duration: dur, teamId: defSt.team.id };
    this.world.onEvent('sfCutscene', this.cutsceneInfo);
  },

  resetSquadronPositions(holdFor = 0) {
    // Reposition active fighters to clean staging lines so neither side can spawn-camp or snipe early
    for (const st of this.teamState.values()) {
      let row = 0;
      for (const sq of this.world.squads) {
        if (sq.dead || sq.player?.team !== st.team) continue;
        const sy = st.stageAnchor.y + ((row++ % 5) - 2) * 140;
        const sx = st.stageAnchor.x;
        sq.x = sx;
        sq.y = sy;
        for (let i = 0; i < sq.fighters.length; i++) {
          const f = sq.fighters[i];
          if (f.dead) continue;
          f.x = sx + (i % 2) * 35;
          f.y = sy + (i - 2) * 28;
          f.z = 15 + (i % 3) * 10;
          f.heading = st.anchor.heading;
          f.pitch = 0;
          f.roll = 0;
          f.speed = f.maxSpeed * 0.8;
          f.hyper = null;
          if (f.fstate) {
            f.fstate.battlefrontPose = null;
            f.fstate.oobRemaining = 0;
          }
          f.oobTimer = 0;
        }
        // Squadrons jump back in to their staging slot instead of blinking there: startHyperspace takes the slot just set
        // as each fighter's arrival point and sends it out along its heading first.
        if (sq.fighters.some(f => !f.dead)) {
          this.world.startHyperspace(sq);
          // A repositioning jump is not a reinforcement: no arrival vulnerability.
          for (const f of sq.fighters) {
            f.vulnerable = null;
            if (holdFor > 0 && f.hyper) f.hyper.holdUntil = this.world.time + holdFor;
          }
        }
      }
    }
  },

  holdFleetFormation() {
    const cx = (this.world.min.x + this.world.max.x) * 0.5;
    const halfSpan = sfFleetSpan(this.world);
    const frigateStop = Math.max(520, halfSpan * 0.36); // Frigates stop ~36% short of center
    const flagshipStop = Math.max(920, halfSpan * 0.62); // Flagships stay deep in home territory (~62% from center)
    for (const st of this.teamState.values()) {
      const sign = st.index === 0 ? -1 : 1;
      const dir = -sign; // +1 for team 0 moving right, -1 for team 1 moving left
      const liveEscorts = st.escorts.filter(e => e && !e.dead && !e.hyper);
      const fleetShips = [st.hangarShip, st.flagship, ...st.capitals, ...st.frigates, ...liveEscorts, st.raider].filter(u => u && !u.dead && !u.hyper);
      for (const u of fleetShips) {
        const home = u.sfStation;
        if (!home) continue;
        const heavy = u.sfRole === 'flagship' || u.sfRole === 'capital';
        const rankStop = heavy ? flagshipStop : frigateStop;
        // Frigates & Flagships glacially creep toward their forward stop line once battle is live (never crowding center!).
        if (this.kind === 'deep_strike') {
          // Deep Strike's target holds its station.
        } else if (this.matchLive && (u.sfRole === 'frigate' || heavy)) {
          const stopX = cx + sign * Math.max(220, rankStop);
          const distToStop = (stopX - home.x) * dir;
          if (distToStop > 12) {
            const step = Math.min(distToStop, 8); // ~4 u/s (called every 2.0s)
            // Split cleanly around any large central obstacle on the frigate's flank (+Y / -Y) while still stopping at stopX.
            // Map obstacles only: ships push each other differently each step, which walked whole lines sideways. Ships
            // were already spaced apart when they came in.
            const nextPos = this.clearOfHazards(home.x + dir * step, home.y, 160, false, u, home.flankSign || 1);
            home.x = (stopX - nextPos.x) * dir < 0 ? stopX : nextPos.x;
            home.y = nextPos.y;
          }
        } else if (this.matchLive && u.sfRole === 'escort') {
          // Corvettes fly smooth, continuous, evenly-spaced elliptical screening orbits (never awkward back-and-forth U-turns!)
          const eIdx = Math.max(0, liveEscorts.indexOf(u));
          const eCount = Math.max(1, liveEscorts.length);
          const orbitCenter =
            (st.flagship && !st.flagship.dead ? st.flagship : null) ||
            st.frigates[eIdx % Math.max(1, st.frigates.length)] ||
            { x: home.baseX ?? home.x, y: home.baseY ?? home.y };
          const ang = this.time * 0.075 + (eIdx * Math.PI * 2) / eCount;
          // The orbit rings the hull it screens, whatever that ship's size.
          const ob = orbitCenter.type ? this.hullBox(orbitCenter) : { hx: 0, hy: 0 };
          const rx = ob.hx + 210 + (eIdx % 2) * 70;
          const ry = ob.hy + 360 + (eIdx % 2) * 90;
          const wantX = orbitCenter.x + Math.cos(ang) * rx;
          const wantY = orbitCenter.y + Math.sin(ang) * ry;
          const nextPos = this.clearOfHazards(wantX, wantY, 130, true, u, home.flankSign || 1);
          home.x = nextPos.x;
          home.y = nextPos.y;
        }
        const drift = Math.hypot(u.x - home.x, u.y - home.y);
        if (drift > 45) {
          u.setOrder({ kind: 'move', x: home.x, y: home.y, attack: false });
        } else if (!u.order || u.order.kind !== 'idle') {
          u.setOrder({ kind: 'idle', face: home.heading });
        }
      }
    }
  }
};
