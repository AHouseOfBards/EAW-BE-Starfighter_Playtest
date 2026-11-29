// Fate of the Galaxy (FotG) + Squadrons/BFII inspired 3D tactical dogfight AI for EaW:BE starfighters.
// Drives 3D flight phases (Formation, Intercept/Pursuit, Extend/Overshoot, Defensive Break, Capital Attack Run)
// with role-based ship personalities (Interceptor / Fighter / Bomber), global local-threat awareness,
// burst-fire cadence, and true 3D altitude bands while preserving vanilla RTS orders & lockstep determinism.

import { sbfThrottle } from './battlefrontlog.js';
import { skillOf } from './aidifficulty.js';

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;

export const FOTG_STATE = {
  FORMATION: 'formation',
  INTERCEPT: 'intercept',
  EXTEND: 'extend',
  EVADE: 'evade',
  ATTACK_RUN: 'attack_run',
  RETREAT: 'retreat'
};

// Soft Z-axis leash around the tactical plane (keeps dogfights genuinely 3D while ensuring RTS selection
// boxes and AoE abilities still register reliably).
// A Fleet Battle, whose capital ships are stacked at different heights, widens it (setZLeash); every other battle uses
// these. Live bindings: importers see the current values.
export const Z_LEASH_DEFAULT = 520;
export let Z_LEASH_MIN = -Z_LEASH_DEFAULT;
export let Z_LEASH_MAX = Z_LEASH_DEFAULT;
export function setZLeash(half = Z_LEASH_DEFAULT) {
  Z_LEASH_MIN = -half;
  Z_LEASH_MAX = half;
}
export const FIRE_CONE_RAD = 9.0 * DEG;

export const FOTG_STALEMATE_TIME = 4.5;
export const FOTG_STALEMATE_DIST = 550;
export const FOTG_GET_AWAY_CHANCE = 0.8;
export const AI_EVADE_COOLDOWN = 4.8;
export const LOCAL_DOGFIGHT_RANGE = 1150;
// Battle awareness: how far a craft counts friends and enemies around it, and how often those counts are redone.
export const ODDS_RANGE = 1500;
const ODDS_EVERY = 0.25;
// Boost: AI craft fly at their ship's top speed at most, faster only on a boost like the player's (visible trail).
const BOOST_SPEED = 1.3,
  BOOST_TIME = 1.6,
  BOOST_COOLDOWN = 6.5;

export const SHIP_ROLE = {
  INTERCEPTOR: 'interceptor',
  FIGHTER: 'fighter',
  BOMBER: 'bomber'
};

const ROLE_PROFILES = {
  [SHIP_ROLE.INTERCEPTOR]: {
    role: SHIP_ROLE.INTERCEPTOR,
    speedScale: 1.04,
    turnMaxRad: 1.22,
    slashDist: 230,
    extendMin: 1.85,
    extendSpan: 0.7,
    burstOn: 1.75,
    burstOff: 0.35,
    altSpan: 320,
    evadeThreshold: 0.14
  },
  [SHIP_ROLE.FIGHTER]: {
    role: SHIP_ROLE.FIGHTER,
    speedScale: 0.98,
    turnMaxRad: 1.06,
    slashDist: 175,
    extendMin: 1.75,
    extendSpan: 0.65,
    burstOn: 1.85,
    burstOff: 0.35,
    altSpan: 260,
    evadeThreshold: 0.16
  },
  [SHIP_ROLE.BOMBER]: {
    role: SHIP_ROLE.BOMBER,
    speedScale: 0.86,
    turnMaxRad: 0.68,
    slashDist: 280,
    extendMin: 2.5,
    extendSpan: 0.95,
    burstOn: 1.9,
    burstOff: 0.55,
    altSpan: 200,
    evadeThreshold: 0.24
  }
};

export function shipRoleProfile(u) {
  if (u?.squad?.sfAiBomber || u?.sfEventBomber) return ROLE_PROFILES[SHIP_ROLE.BOMBER];
  const t = u?.type;
  if (t && t._sbfRoleProfile) return t._sbfRoleProfile;
  const name = String(t?.name || '').toUpperCase();
  const cats = t?.categories?.();
  let p = ROLE_PROFILES[SHIP_ROLE.FIGHTER];
  if (/BOMBER|Y[-_ ]?WING|B[-_ ]?WING|SKIPRAY/.test(name) || cats?.has('BOMBER')) p = ROLE_PROFILES[SHIP_ROLE.BOMBER];
  else if (/INTERCEPTOR|A[-_ ]?WING|TIE[-_ ]?FIGHTER|TIE[-_ ]?SCOUT|V[-_ ]?WING|Z[-_ ]?95|STARVIPER/.test(name)) p = ROLE_PROFILES[SHIP_ROLE.INTERCEPTOR];
  if (t) t._sbfRoleProfile = p;
  return p;
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapAngle = a => {
  a %= TAU;
  if (a > Math.PI) a -= TAU;
  else if (a < -Math.PI) a += TAU;
  return a;
};

// Deterministic pseudo-random in [0, 1) from unit id and world time tick.
function detUnitRand(u, time, salt = 0) {
  let x = ((u.id | 0) * 73856093) ^ ((Math.round(time * 30) | 0) * 19349663) ^ ((salt | 0) * 83492791);
  x = ((x >>> 16) ^ x) * 0x45d9f3b;
  x = ((x >>> 16) ^ x) * 0x45d9f3b;
  x = (x >>> 16) ^ x;
  return (x >>> 0) / 4294967296;
}

// Finger-Four / V-formation 3D offset in leader-local coordinates (x: forward, y: right, z: up).
export function fingerFourOffset(index, spacingScale = 1.0) {
  if (index <= 0) return { x: 0, y: 0, z: 0 };
  const side = index & 1 ? 1 : -1;
  const rank = Math.ceil(index / 2);
  const back = (-rank * 75 - (index === 2 ? 25 : 0)) * spacingScale;
  const lat = side * (rank * 70 + (index >= 3 ? 30 : 0)) * spacingScale;
  const vert = (index & 1 ? 1 : -1) * (rank * 26) * spacingScale;
  return { x: back, y: lat, z: vert };
}

// Computes 3D wingman slot offset in leader-local coordinates (x: forward, y: right, z: up)
// for formation shape: 0 = Sword (line), 1 = Daggers (pairs), 2 = Shield (vertical 2D plane), 3 = Patrol (echelon).
export function formationOffset(index, count, formation = 1, spacingScale = 1.0) {
  if (index <= 0) return { x: 0, y: 0, z: 0 };
  const sc = spacingScale;
  if (formation === 0) {
    return { x: -index * 72 * sc, y: 0, z: index * 24 * sc };
  }
  if (formation === 2) {
    if (count === 5) {
      const R = 78 * sc;
      const a = (index * Math.PI * 2) / 5;
      return { x: 0, y: Math.sin(a) * R, z: (Math.cos(a) - 1) * R };
    }
    const cols = Math.max(2, Math.ceil(Math.sqrt(Math.max(1, count))));
    const col = index % cols;
    const row = Math.floor(index / cols);
    return { x: 0, y: col * 72 * sc, z: -row * 62 * sc };
  }
  if (formation === 3) {
    const side = index & 1 ? 1 : -1;
    const rank = Math.ceil(index / 2);
    return { x: -rank * 65 * sc, y: side * rank * 55 * sc, z: 0 };
  }
  const pair = Math.floor(index / 2);
  const isWing = (index & 1) === 1;
  if (pair === 0) {
    return { x: -44 * sc, y: 52 * sc, z: -10 * sc };
  }
  const side = pair & 1 ? -1 : 1;
  const baseBack = -pair * 92 * sc;
  const baseLat = side * (86 + (pair - 1) * 44) * sc;
  const baseZ = pair * 16 * sc;
  if (!isWing) return { x: baseBack, y: baseLat, z: baseZ };
  return { x: baseBack - 40 * sc, y: baseLat + side * 44 * sc, z: baseZ - 10 * sc };
}

// Computes a 3D velocity-lead point for projectile speed `projSpeed`.
export function computeLeadPoint(shooter, target, projSpeed, out) {
  const dx = target.x - shooter.x;
  const dy = target.y - shooter.y;
  const dz = (target.z || 0) - (shooter.z || 0);
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-3 || !(projSpeed > 1)) {
    out.x = target.x;
    out.y = target.y;
    out.z = target.z || 0;
    return out;
  }
  const tp = target.pitch || 0;
  const tc = Math.cos(tp);
  const tv = target.speed || 0;
  const vx = Math.cos(target.heading || 0) * tc * tv;
  const vy = Math.sin(target.heading || 0) * tc * tv;
  const vz = Math.sin(tp) * tv;
  const t = clamp(dist / projSpeed, 0, 1.8);
  out.x = target.x + vx * t;
  out.y = target.y + vy * t;
  out.z = clamp((target.z || 0) + vz * t, Z_LEASH_MIN, Z_LEASH_MAX);
  return out;
}

function unitProjectileSpeed(u) {
  const w = u.weapon;
  if (w && w.proj) {
    const s = w.proj.num('Max_Speed', 20) * 30;
    if (s > 0) return s;
  }
  return 900;
}

function totalHealth(u) {
  return (u.health ?? u.hp ?? 0) + (u.shield || 0);
}

function getFotgState(u) {
  const st = u.fstate;
  return (st.fotg ||= {
    state: FOTG_STATE.FORMATION,
    evadeTimer: 0,
    evadeCooldown: 0,
    evadeHeading: u.heading || 0,
    evadeZ: u.z || 0,
    extendTimer: 0,
    extendHeading: u.heading || 0,
    extendZ: u.z || 0,
    engageTimer: 0,
    isGetAway: true,
    evadeDir: 1,
    evadePitch: 1,
    evadeMode: 'jink',
    evadePhase: 0,
    evadePhaseTimer: 0,
    evadeThreat: null,
    runPhase: 'approach',
    runTimer: 0,
    lastHealth: totalHealth(u),
    damageAccum: 0,
    checkTimer: 0,
    stalemateTimer: 0,
    aimTimer: 0,
    burstTimer: ((u.id || 0) % 7) * 0.15,
    cachedLeadX: u.x,
    cachedLeadY: u.y,
    cachedLeadZ: u.z || 0,
    smoothGx: null,
    smoothGy: null,
    smoothGz: null
  });
}

// Smooths AI steering waypoints so fighters fly graceful, predictable arcs instead of janky tick-to-tick snaps.
function smoothDirective(fg, u, dir, dt, rate = 4.2) {
  if (!dir) return dir;
  // A new state starts from its own goal, not from wherever the last smoothed state was steering (possibly long ago).
  if (fg.smoothFor !== fg.state) {
    fg.smoothFor = fg.state;
    fg.smoothGx = null;
  }
  if (!Number.isFinite(dir.gx) || !Number.isFinite(dir.gy)) {
    dir.gx = u.x + Math.cos(u.heading || 0) * 300;
    dir.gy = u.y + Math.sin(u.heading || 0) * 300;
  }
  if (!Number.isFinite(dir.gz)) dir.gz = u.z || 0;
  const k = Math.min(1, 1 - Math.exp(-rate * dt));
  if (fg.smoothGx === null || !Number.isFinite(fg.smoothGx) || !Number.isFinite(fg.smoothGy) || !Number.isFinite(fg.smoothGz)) {
    fg.smoothGx = dir.gx;
    fg.smoothGy = dir.gy;
    fg.smoothGz = dir.gz ?? (u.z || 0);
  } else {
    fg.smoothGx += (dir.gx - fg.smoothGx) * k;
    fg.smoothGy += (dir.gy - fg.smoothGy) * k;
    fg.smoothGz += ((dir.gz ?? (u.z || 0)) - fg.smoothGz) * k;
  }
  dir.gx = fg.smoothGx;
  dir.gy = fg.smoothGy;
  dir.gz = clamp(fg.smoothGz, Z_LEASH_MIN, Z_LEASH_MAX);
  return dir;
}

function isEnemyFighter(u, e) {
  if (!e || e.dead) return false;
  if (u.player && e.player) return e.player.id >= 0 && e.player.team !== u.player.team;
  return e !== u;
}

// Collects candidate enemy fighters from all enemy squadrons in the world (breaking RTS squad-lock tunnel vision),
// with fallback to `squad.target` for headless unit tests without `world.squads`.
function forEachEnemyFighter(world, fighter, fallbackSquad, cb) {
  if (world.squads && world.squads.length) {
    const myTeam = fighter.player?.team;
    for (const sq of world.squads) {
      if (!sq || sq.dead || !sq.fighters?.length) continue;
      if (myTeam !== undefined && sq.player && sq.player.team === myTeam) continue;
      for (const e of sq.fighters) {
        if (e.dead || !isEnemyFighter(fighter, e)) continue;
        if (e.cloaked) continue;
        if (world.canSee && fighter.player && !world.canSee(fighter.player, e)) continue;
        cb(e);
      }
    }
    return;
  }
  if (fallbackSquad && !fallbackSquad.dead && fallbackSquad.fighters) {
    for (const e of fallbackSquad.fighters) {
      if (!e.dead) cb(e);
    }
  }
}

// Finds an enemy fighter from ANY squadron currently threatening `protectedUnit` (close and aimed at it).
export function findThreatFor(world, fighter, protectedUnit, maxRange = 950) {
  if (!protectedUnit || protectedUnit.dead) return null;
  const fallback = fighter.squad?.target?.isSquad ? fighter.squad.target : null;
  let best = null;
  let bestScore = Infinity;
  const r2 = maxRange * maxRange;
  forEachEnemyFighter(world, fighter, fallback, e => {
    const dx = protectedUnit.x - e.x;
    const dy = protectedUnit.y - e.y;
    const dz = (protectedUnit.z || 0) - (e.z || 0);
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > r2) return;
    if (world.inCone(e, protectedUnit.x, protectedUnit.y, protectedUnit.z || 0, 0.72, 0.72, r2)) {
      if (d2 < bestScore) {
        bestScore = d2;
        best = e;
      }
    }
  });
  return best;
}

// The difficulty table and the rule for whose difficulty a craft flies at live in aidifficulty.js.
export const aiSkillForUnit = skillOf;

// Friends and enemies within ODDS_RANGE of every craft in squadrons, redone every ODDS_EVERY seconds of battle time
// (the same on every machine of a multiplayer battle). `others` leaves out the craft's own squadron, `close` counts
// only friends within mutual-support range (800); `nearShip` says whether a friendly capital ship or station is close
// enough to shelter under.
export function localOdds(world, u) {
  const bucket = Math.floor((world.time || 0) / ODDS_EVERY);
  if (world._fotgOddsAt !== bucket || !world._fotgOdds) {
    world._fotgOddsAt = bucket;
    const map = (world._fotgOdds ||= new Map());
    map.clear();
    const all = [];
    for (const sq of world.squads || []) {
      if (!sq || sq.dead || !sq.fighters) continue;
      for (const f of sq.fighters) if (!f.dead && !f.hyper && f.player) all.push(f);
    }
    const ships = [];
    for (const c of world.units || []) if (!c.dead && !c.isFighter && !c.hyper && c.player && c.player.id >= 0 && (c.isStation || (c.hitRadius || 0) >= 65)) ships.push(c);
    const R2 = ODDS_RANGE * ODDS_RANGE,
      C2 = 800 * 800,
      S2 = 1600 * 1600;
    for (const f of all) map.set(f.id, { friends: 0, others: 0, close: 0, foes: 0, nearShip: false });
    for (let i = 0; i < all.length; i++) {
      const a = all[i],
        oa = map.get(a.id);
      for (let j = i + 1; j < all.length; j++) {
        const b = all[j];
        const d2 = (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + ((a.z || 0) - (b.z || 0)) ** 2;
        if (d2 > R2) continue;
        const ob = map.get(b.id);
        if (a.player.team === b.player.team) {
          oa.friends++;
          ob.friends++;
          if (d2 <= C2) {
            oa.close++;
            ob.close++;
          }
          if (a.squad !== b.squad) {
            oa.others++;
            ob.others++;
          }
        } else {
          oa.foes++;
          ob.foes++;
        }
      }
      for (const c of ships)
        if (c.player.team === a.player.team && (a.x - c.x) ** 2 + (a.y - c.y) ** 2 < S2) {
          oa.nearShip = true;
          break;
        }
    }
  }
  return world._fotgOdds.get(u.id) || NO_ODDS;
}
const NO_ODDS = { friends: 0, others: 0, close: 0, foes: 0, nearShip: false };

// Finds the best local enemy fighter within the 3D dogfight bubble:
// - Interceptors prioritize enemy bombers, above all bombers near our capital ships.
// - Higher difficulties favour enemies far from their allies, and damaged ones, so a pilot who strays gets hunted.
// - Caps how many craft pursue one human pilot: more when that pilot flies alone, fewer near other friendly squadrons.
export function findLocalDogfightTarget(world, fighter, preferredSquad, maxRange = LOCAL_DOGFIGHT_RANGE, idx = 0) {
  const r2 = maxRange * maxRange;
  const myRole = shipRoleProfile(fighter).role;
  const skill = aiSkillForUnit(world, fighter);
  const isTargetPossessed = u => (world.isPossessed ? world.isPossessed(u) : !!(world.possessedEntityId && u.id === world.possessedEntityId));
  const attackerCounts = new Map();
  if ((world.possessedIds?.size || world.possessedEntityId) && world.squads) {
    const myTeam = fighter.player?.team;
    for (const sq of world.squads) {
      if (!sq || sq.dead || (myTeam !== undefined && sq.player && sq.player.team !== myTeam)) continue;
      for (const f of sq.fighters || []) {
        const pid = !f.dead && f !== fighter ? f.fstate?.partner?.id : 0;
        if (pid) attackerCounts.set(pid, (attackerCounts.get(pid) || 0) + 1);
      }
    }
  }
  const friendlyCaps = [];
  if (world.units && myRole !== SHIP_ROLE.BOMBER) {
    const myTeam = fighter.player?.team;
    for (const u of world.units) {
      if (!u.dead && !u.isFighter && u.player?.team === myTeam && (u.isStation || (u.hitRadius || 0) >= 65)) friendlyCaps.push(u);
    }
  }
  const candidates = [];
  forEachEnemyFighter(world, fighter, preferredSquad, e => {
    const dx = e.x - fighter.x;
    const dy = e.y - fighter.y;
    const dz = (e.z || 0) - (fighter.z || 0);
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > r2) return;
    let score = d2;
    if (preferredSquad && e.squad === preferredSquad) score *= 0.72;
    if (world.inCone(e, fighter.x, fighter.y, fighter.z || 0, 0.65, 0.65, r2)) score *= 0.6;
    if (shipRoleProfile(e).role === SHIP_ROLE.BOMBER) {
      if (myRole === SHIP_ROLE.INTERCEPTOR) score *= 0.45;
      // Dynamic bomber interception: prioritize bombers threatening our capital ships or station!
      for (const cap of friendlyCaps) {
        const cd2 = (e.x - cap.x) ** 2 + (e.y - cap.y) ** 2;
        if (cd2 < 1100 * 1100) {
          score *= 0.38;
          break;
        }
      }
    }
    if (skill.isolationBias > 0) {
      const o = localOdds(world, e);
      // Alone: up to 45% more attractive. Each ally within 800 makes it 20% less so (including e's own squadron).
      const isolation = o.close === 0 && !o.nearShip ? -0.45 : Math.min(1, (o.close + (o.nearShip ? 2 : 0)) * 0.2);
      const maxHp = (e.maxHealth || e.maxHp || 1) + (e.maxShield || 0);
      const hurt = 1 - clamp(totalHealth(e) / maxHp, 0, 1);
      score *= (1 + skill.isolationBias * isolation) * (1 - skill.isolationBias * 0.3 * hurt);
    }
    if (isTargetPossessed(e)) {
      const cap = localOdds(world, e).others > 0 ? skill.attackersWithAllies : skill.attackersAlone;
      if ((attackerCounts.get(e.id) || 0) >= cap) score *= 9.0;
    }
    candidates.push({ e, score });
  });
  if (!candidates.length) return null;
  candidates.sort((a, b) => a.score - b.score);
  const pickPool = Math.min(candidates.length, 3);
  return candidates[Math.max(0, idx) % pickPool].e;
}

// Smoothly steers a fighter's goal around nearby capital ships / stations (tangential hull-skim, never radial bounce!)
function applyObstacleAvoidance(world, u, dir) {
  if (!dir || !world.units || !world.units.length) return dir;
  const hx = Math.cos(u.heading || 0),
    hy = Math.sin(u.heading || 0);
  for (const obs of world.units) {
    if (obs.dead || obs === u || obs.isFighter || !(obs.hitRadius >= 55)) continue;
    const safeR = obs.hitRadius + 65;
    const dx = u.x - obs.x;
    const dy = u.y - obs.y;
    const dz = (u.z || 0) - (obs.z || 0);
    const d = Math.hypot(dx, dy, dz);
    if (d > safeR * 1.4 || d < 1e-3) continue;
    const gx = dir.gx - u.x,
      gy = dir.gy - u.y;
    const toward = -(gx * dx + gy * dy);
    if (toward > 0 || d < safeR) {
      const push = clamp((safeR * 1.45 - d) / safeR, 0.15, 1.35);
      const nx = dx / d,
        ny = dy / d,
        nz = dz / d;
      // Tangential skim around the hull along current velocity side + gentle dorsal/ventral clearance
      const crossZ = hx * ny - hy * nx;
      const side = crossZ >= 0 ? 1 : -1;
      const tx = -ny * side,
        ty = nx * side;
      dir.gx += (tx * 0.8 + nx * 0.45) * safeR * push;
      dir.gy += (ty * 0.8 + ny * 0.45) * safeR * push;
      dir.gz = clamp((dir.gz ?? u.z ?? 0) + (nz >= 0 ? 55 : -55) * Math.min(1, push), Z_LEASH_MIN, Z_LEASH_MAX);
      break;
    }
  }
  return dir;
}

// Short-range 3D Boids micro-separation so furballs stay clean and legible without clipping through hulls.
function applyFighterSeparation(world, u, dir) {
  if (!dir || !world.squads?.length) return dir;
  const sepR = 58;
  const sepR2 = sepR * sepR;
  let sx = 0,
    sy = 0,
    sz = 0,
    hits = 0;
  for (const sq of world.squads) {
    if (!sq || sq.dead || !sq.fighters?.length) continue;
    for (const o of sq.fighters) {
      if (o === u || o.dead) continue;
      const dx = u.x - o.x,
        dy = u.y - o.y,
        dz = (u.z || 0) - (o.z || 0);
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= sepR2 || d2 < 1e-3) continue;
      const d = Math.sqrt(d2);
      const w = (sepR - d) / sepR;
      sx += (dx / d) * w;
      sy += (dy / d) * w;
      sz += (dz / d) * w;
      if (++hits >= 4) break;
    }
    if (hits >= 4) break;
  }
  if (hits > 0) {
    dir.gx += sx * 85;
    dir.gy += sy * 85;
    dir.gz = clamp((dir.gz ?? u.z ?? 0) + sz * 55, Z_LEASH_MIN, Z_LEASH_MAX);
  }
  return dir;
}

const _lead = { x: 0, y: 0, z: 0 };

// A friendly craft close enough to drag a pursuer past: within 1000, not evading itself, and not behind us (we should
// not have to turn back through the pursuer to reach it).
function dragPartner(world, u, threat) {
  const team = u.player?.team;
  if (team === undefined || !world.squads) return null;
  const hx = Math.cos(u.heading || 0),
    hy = Math.sin(u.heading || 0);
  let best = null,
    bd = 1000 * 1000;
  for (const sq of world.squads) {
    if (!sq || sq.dead || sq.player?.team !== team) continue;
    for (const f of sq.fighters || []) {
      if (f === u || f.dead || f.hyper || f === threat || f.fstate?.fotg?.evadeTimer > 0) continue;
      const dx = f.x - u.x,
        dy = f.y - u.y,
        d2 = dx * dx + dy * dy + ((f.z || 0) - (u.z || 0)) ** 2;
      if (d2 >= bd || d2 < 1) continue;
      if ((dx * hx + dy * hy) / Math.sqrt(d2) < -0.2) continue;
      bd = d2;
      best = f;
    }
  }
  return best;
}

// Where a craft losing a fight runs to: the nearest friendly capital ship or station within 6000, else the nearest
// friendly craft of another squadron within 3000, else straight away from the enemy it was fighting.
function retreatPoint(world, u, from) {
  const team = u.player?.team;
  let best = null,
    bd = 6000 * 6000;
  for (const c of world.units || []) {
    if (c.dead || c.isFighter || c.hyper || c.player?.team !== team || !(c.isStation || (c.hitRadius || 0) >= 65)) continue;
    const d2 = (c.x - u.x) ** 2 + (c.y - u.y) ** 2;
    if (d2 < bd) {
      bd = d2;
      best = c;
    }
  }
  if (best) return { x: best.x, y: best.y, z: best.z || 0, ship: best };
  bd = 3000 * 3000;
  for (const sq of world.squads || []) {
    if (!sq || sq.dead || sq === u.squad || sq.player?.team !== team) continue;
    for (const f of sq.fighters || []) {
      if (f.dead || f.hyper) continue;
      const d2 = (f.x - u.x) ** 2 + (f.y - u.y) ** 2;
      if (d2 < bd) {
        bd = d2;
        best = f;
      }
    }
  }
  if (best) return { x: best.x, y: best.y, z: best.z || 0, ship: null };
  const away = from ? Math.atan2(u.y - from.y, u.x - from.x) : u.heading || 0;
  return { x: u.x + Math.cos(away) * 2500, y: u.y + Math.sin(away) * 2500, z: u.z || 0, ship: null };
}

// Speed and boost: no craft flies faster than its ship's top speed except on a boost, which lasts BOOST_TIME, needs
// BOOST_COOLDOWN to come back, and shows as the afterburner glow. A craft that wants more than top speed (closing on
// a target, escaping, surging out of a break) boosts if it is ready, as often as its difficulty's boostUse allows.
function governSpeed(world, u, fg, skill, dir, top, dt) {
  fg.boostLeft = Math.max(0, (fg.boostLeft || 0) - dt);
  fg.boostCd = Math.max(0, (fg.boostCd || 0) - dt);
  if (dir && dir.want > top * 1.02 && fg.boostLeft <= 0 && fg.boostCd <= 0 && detUnitRand(u, Math.floor(world.time), 31) < skill.boostUse) {
    fg.boostLeft = BOOST_TIME;
    fg.boostCd = BOOST_TIME + BOOST_COOLDOWN;
  }
  const boosting = fg.boostLeft > 0;
  const st = u.fstate;
  st.boostBlend = (st.boostBlend || 0) + ((boosting ? 1 : 0) - (st.boostBlend || 0)) * Math.min(1, dt * (boosting ? 2.5 : 1.2));
  if (dir) dir.want = Math.min(dir.want, top * (boosting ? BOOST_SPEED : 1));
  return dir;
}

function burstAllowsFire(fg, profile, dt) {
  const cycle = profile.burstOn + profile.burstOff;
  fg.burstTimer = (fg.burstTimer + dt) % cycle;
  return fg.burstTimer <= profile.burstOn;
}

/**
 * Evaluates FotG + Squadrons/BFII 3D tactical dogfight AI for fighter `u` over step `dt`.
 * Returns a steering directive `{ gx, gy, gz, want, turnFactor, fireAt, loopAllowed, modeTag }`
 * or `null` if vanilla fallback should handle this fighter.
 */
export function evaluateFotGFlightAI(world, u, dt, ctx) {
  const dir = evaluateDirective(world, u, dt, ctx);
  return governSpeed(world, u, getFotgState(u), skillOf(world, u), dir, ctx.top, dt);
}

function evaluateDirective(world, u, dt, ctx) {
  const { squad, lead, mode, tgt, top, low, gzBase, protectUnit = null, exactTarget = null } = ctx;
  const fg = getFotgState(u);
  const profile = shipRoleProfile(u);
  const skill = aiSkillForUnit(world, u);
  const idx = squad ? Math.max(0, squad.fighters.indexOf(u)) : 0;

  // Always advance burst cadence so cooldown recovers naturally while turning.
  const canBurstNow = burstAllowsFire(fg, profile, dt);
  // Throttle expensive world threat scans to ~4 Hz per fighter (immediate on first tick, then staggered by unit id).
  fg.scanTimer = (fg.scanTimer === undefined ? 0 : fg.scanTimer) - dt;
  const doScan = fg.scanTimer <= 0;
  if (doScan) fg.scanTimer = 0.21 + ((u.id || 0) % 5) * 0.015;

  // 1. Track damage spikes & combat commitment so squadrons don't randomly disengage mid-dogfight.
  fg.evadeCooldown = Math.max(0, fg.evadeCooldown - dt);
  fg.engageTimer = Math.max(0, (fg.engageTimer || 0) - dt);
  const curHealth = totalHealth(u);
  if (curHealth < fg.lastHealth) {
    fg.damageAccum += fg.lastHealth - curHealth;
    // Taking fire commits the fighter to defending/dogfighting rather than flying away on an RTS move order.
    if (!u.retreatFlight) fg.engageTimer = Math.max(fg.engageTimer, 6.0);
  }
  fg.lastHealth = curHealth;
  fg.checkTimer += dt;
  if (fg.checkTimer >= 0.22) {
    const maxTotal = (u.maxHealth || u.maxHp || 1) + (u.maxShield || 0);
    const spikeThreshold = Math.max(8, maxTotal * profile.evadeThreshold * (skill.evadeTriggerScale ?? 1.0));
    if (fg.damageAccum >= spikeThreshold && fg.evadeTimer <= 0 && fg.evadeCooldown <= 0 && (tgt || protectUnit || fg.engageTimer > 0)) {
      const sixThreat = profile.role !== SHIP_ROLE.BOMBER ? findThreatFor(world, u, u, 360) : null;
      const canBrakeTrap = !!(sixThreat && skill.brakeFactor < 0.75);
      fg.evadeTimer = (canBrakeTrap ? 2.1 : 1.9) + detUnitRand(u, world.time, 1) * 1.05;
      fg.evadeCooldown = skill.evadeCooldown ?? AI_EVADE_COOLDOWN;
      fg.extendTimer = 0;
      fg.isGetAway = detUnitRand(u, world.time, 9) < FOTG_GET_AWAY_CHANCE;
      fg.evadeDir = detUnitRand(u, world.time, 2) >= 0.5 ? 1 : -1;
      fg.evadePitch = (u.z || 0) > gzBase + 340 ? -1 : (u.z || 0) < gzBase - 340 ? 1 : detUnitRand(u, world.time, 3) >= 0.5 ? 1 : -1;
      fg.evadeMode = canBrakeTrap ? 'brake_trap' : 'jink';
      fg.evadePhase = 0;
      fg.evadeThreat = sixThreat;
      fg.evadePhaseTimer = canBrakeTrap ? 0.8 + detUnitRand(u, world.time, 13) * 0.3 : skill.jinkInterval || 0;
      // Higher-skill pilots break harder and snap altitude faster so they aren't sitting ducks when hit.
      const turnAmt = (canBrakeTrap ? 1.48 : fg.isGetAway ? 0.92 : 1.35) * fg.evadeDir * clamp(skill.turnSkill || 1, 0.75, 1.25);
      fg.evadeHeading = wrapAngle(u.heading + turnAmt);
      fg.evadeZ = clamp((u.z || 0) + fg.evadePitch * (210 * clamp(skill.turnSkill || 1, 0.8, 1.3)), Z_LEASH_MIN, Z_LEASH_MAX);
    }
    fg.damageAccum = 0;
    fg.checkTimer = 0;
  }

  // Detect incoming enemy missiles / proton torpedoes within difficulty-scaled reaction range & probability.
  // Easy pilots rarely notice/dodge in time; Medium pilots break moderately; Hard aces snap sharp perpendicular evasive maneuvers!
  const mReact2 = skill.missileReactDist * skill.missileReactDist;
  const mChance = skill.missileEvadeChance ?? 0.62;
  const mTurn = skill.missileEvadeTurn ?? 1.15;
  if (fg.evadeTimer <= 0 && fg.evadeCooldown <= 0 && world.projectiles && world.projectiles.length) {
    for (const p of world.projectiles) {
      if (!p || !p.missile || p.dead || p.target !== u) continue;
      if (u.player?.team !== undefined && (p.team ?? p.owner?.team) === u.player.team) continue;
      const d2 = (p.x - u.x) ** 2 + (p.y - u.y) ** 2 + ((p.z || 0) - (u.z || 0)) ** 2;
      if (d2 < mReact2) {
        const pid = p.id || Math.round((p.x + p.y) * 0.1);
        if (fg.ignoredMissileId === pid) continue;
        // Roll once per incoming projectile so lower-difficulty AI doesn't re-roll every tick until it dodges!
        const roll = detUnitRand(u, pid * 13 + 7, 19);
        if (roll >= mChance) {
          fg.ignoredMissileId = pid;
          continue;
        }
        fg.ignoredMissileId = null;
        fg.evadeTimer = 1.45 + 0.55 * clamp(skill.turnSkill || 1, 0.6, 1.15);
        fg.evadeCooldown = Math.min(skill.evadeCooldown ?? 3.4, 2.2 + (1 - mChance) * 3.0);
        fg.evadeDir = detUnitRand(u, world.time, 6) >= 0.5 ? 1 : -1;
        fg.evadeMode = 'missile';
        fg.evadePhase = 0;
        fg.evadePhaseTimer = skill.jinkInterval || 0;
        fg.evadeThreat = null;
        const incomingAngle = Math.atan2(u.y - p.y, u.x - p.x);
        fg.evadeHeading = wrapAngle(incomingAngle + fg.evadeDir * mTurn);
        fg.evadeZ = clamp(
          (u.z || 0) + (detUnitRand(u, world.time, 7) >= 0.5 ? 1 : -1) * profile.altSpan * (0.45 + 0.35 * clamp(skill.turnSkill || 1, 0.6, 1.15)),
          Z_LEASH_MIN,
          Z_LEASH_MAX
        );
        break;
      }
    }
  }

  // Someone on our six: the craft notices only after the pursuer has stayed there for its reaction time (Hard about
  // a third of a second, Easy a second and a half), so a skilled pilot can hold a firing solution for a moment. Then
  // it commits to one defensive move: lead the pursuer across a nearby friend's guns, bait an overshoot with a
  // brake turn when the pursuer is close, or break and jink. A bomber pressing an attack run holds its course.
  if (doScan) {
    const since = world.time - (fg.lastScanAt ?? world.time);
    fg.lastScanAt = world.time;
    const pressingRun = fg.state === FOTG_STATE.ATTACK_RUN && fg.runPhase === 'approach' && profile.role === SHIP_ROLE.BOMBER;
    const th = pressingRun ? null : findThreatFor(world, u, u, 420);
    fg.sixTime = th && th === fg.sixThreat ? (fg.sixTime || 0) + since : 0;
    fg.sixThreat = th;
  }
  const six = fg.sixThreat;
  if (six && !six.dead && fg.sixTime >= skill.reaction && fg.evadeTimer <= 0 && fg.evadeCooldown <= 0) {
    // Running straight out of an extension is the worst place to be with someone behind: that ends it too.
    fg.sixTime = 0;
    fg.extendTimer = 0;
    const sixDist = Math.hypot(six.x - u.x, six.y - u.y, (six.z || 0) - (u.z || 0));
    const mate = skill.dragChance > 0 && detUnitRand(u, Math.floor(world.time / 3), 32) < skill.dragChance ? dragPartner(world, u, six) : null;
    fg.evadeCooldown = skill.evadeCooldown ?? AI_EVADE_COOLDOWN;
    fg.isGetAway = detUnitRand(u, world.time, 9) < FOTG_GET_AWAY_CHANCE;
    fg.evadeDir = detUnitRand(u, world.time, 6) >= 0.5 ? 1 : -1;
    fg.evadePitch = -Math.sign((u.z || 0) - gzBase) || 1;
    fg.evadePhase = 0;
    fg.evadeThreat = six;
    if (mate) {
      // Drag: fly past the friend's nose with the pursuer in tow and ask the friend to take the shot.
      fg.evadeMode = 'drag';
      fg.dragMate = mate;
      fg.evadeTimer = 3.2;
      fg.evadePhaseTimer = 0;
      const mfg = getFotgState(mate);
      mfg.dragCall = { threat: six, until: world.time + 4 };
    } else {
      const canBrakeTrap = skill.brakeFactor < 0.75 && sixDist < 320 && profile.role !== SHIP_ROLE.BOMBER;
      fg.evadeTimer = 2.0 + detUnitRand(u, world.time, 5) * 0.95;
      fg.evadeMode = canBrakeTrap ? 'brake_trap' : 'jink';
      fg.evadePhaseTimer = canBrakeTrap ? 0.8 + detUnitRand(u, world.time, 14) * 0.3 : skill.jinkInterval || 0;
      fg.evadeHeading = wrapAngle(u.heading + fg.evadeDir * (canBrakeTrap ? 1.45 : 0.9));
      fg.evadeZ = clamp((u.z || 0) + fg.evadePitch * (canBrakeTrap ? 135 : 100), Z_LEASH_MIN, Z_LEASH_MAX);
    }
  }

  // State: EVADE (Difficulty-scaled multi-phase defensive combat maneuvers:
  // Hard-Brake Overshoot Trap -> Boost Surge Reversal & Corkscrew S-Turn Jinks on Medium/Hard;
  // clean smooth break turn on Easy.)
  if (fg.evadeTimer > 0) {
    fg.evadeTimer = Math.max(0, fg.evadeTimer - dt);
    fg.state = FOTG_STATE.EVADE;
    u.fstate.partner = null;

    let want = top * (profile.speedScale * 0.96);
    const maxEvadeTurn = skill.evadeTurnCap ?? 0.72;
    let turnCap = clamp((profile.turnMaxRad * (skill.turnSkill || 1)) / Math.max(0.1, u.turnRate || 1.5), 0.1, maxEvadeTurn);

    if (fg.evadeMode === 'drag') {
      const m = fg.dragMate;
      if (!m || m.dead) fg.evadeMode = 'jink';
      else {
        // Pass 140 units to one side of the friend, heading where it is pointed, so the pursuer crosses its nose.
        const side = fg.evadeDir * 140;
        const mh = m.heading || 0;
        const px = m.x + Math.cos(mh) * 180 - Math.sin(mh) * side,
          py = m.y + Math.sin(mh) * 180 + Math.cos(mh) * side;
        fg.evadeHeading = Math.atan2(py - u.y, px - u.x);
        fg.evadeZ = clamp(m.z || 0, Z_LEASH_MIN, Z_LEASH_MAX);
        want = top * clamp(profile.speedScale * (skill.surgeFactor || 1.12), 0.95, 1.24);
        // Past the friend: break away hard and leave the pursuer to it.
        if (Math.hypot(px - u.x, py - u.y) < 160) {
          fg.evadeMode = 'surge';
          fg.evadeDir = -fg.evadeDir;
          fg.evadePhaseTimer = skill.jinkInterval || 0.9;
          fg.evadeHeading = wrapAngle(u.heading + fg.evadeDir * 1.2);
          fg.evadeTimer = Math.min(fg.evadeTimer, 1.4);
        }
      }
    }
    if (fg.evadeMode === 'brake_trap') {
      fg.evadePhaseTimer -= dt;
      // Smooth throttle cut + committed banked break turn (realistic ship momentum, never stopping on a dime)
      want = Math.max(low * 0.82, top * skill.brakeFactor);
      turnCap = clamp((profile.turnMaxRad * (skill.turnSkill || 1)) / Math.max(0.1, u.turnRate || 1.5), 0.14, maxEvadeTurn);
      let overshotUs = false;
      const th = fg.evadeThreat;
      if (th && !th.dead) {
        const tdx = th.x - u.x;
        const tdy = th.y - u.y;
        const td = Math.hypot(tdx, tdy, (th.z || 0) - (u.z || 0));
        const inFrontDot = td > 1 ? (tdx * Math.cos(u.heading) + tdy * Math.sin(u.heading)) / Math.max(1, Math.hypot(tdx, tdy)) : 0;
        if (inFrontDot > 0.25 || td > 420) overshotUs = true;
      }
      if (overshotUs || fg.evadePhaseTimer <= 0) {
        fg.evadeMode = 'surge';
        fg.evadePhase++;
        fg.evadeDir = -fg.evadeDir;
        fg.evadePitch = -fg.evadePitch;
        fg.evadePhaseTimer = skill.jinkInterval || 0.9;
        want = top * clamp(profile.speedScale * (skill.surgeFactor || 1.12), 0.95, 1.24);
        if (th && !th.dead && overshotUs) {
          // Chaser overshot! Snap counter-turn back toward their six while surging to boost speed!
          fg.evadeHeading = wrapAngle(Math.atan2(th.y - u.y, th.x - u.x) + fg.evadeDir * 0.35);
          fg.evadeZ = clamp((th.z || 0) + fg.evadePitch * 45, Z_LEASH_MIN, Z_LEASH_MAX);
        } else {
          fg.evadeHeading = wrapAngle(u.heading + fg.evadeDir * (1.1 + detUnitRand(u, world.time, 15) * 0.45));
          fg.evadeZ = clamp((u.z || 0) + fg.evadePitch * 120, Z_LEASH_MIN, Z_LEASH_MAX);
        }
      }
    } else if (fg.evadeMode === 'surge' || fg.evadeMode === 'missile') {
      // Boost surge away or into a counter-turn, with periodic corkscrew S-turn reversals on Medium/Hard.
      want = top * clamp(profile.speedScale * (skill.surgeFactor || 1.12), 0.95, 1.24);
      if (skill.jinkInterval > 0) {
        fg.evadePhaseTimer -= dt;
        if (fg.evadePhaseTimer <= 0) {
          fg.evadePhase++;
          fg.evadeDir = -fg.evadeDir;
          fg.evadePitch = (u.z || 0) > gzBase + 340 ? -1 : (u.z || 0) < gzBase - 340 ? 1 : -fg.evadePitch;
          fg.evadePhaseTimer = skill.jinkInterval * (0.85 + detUnitRand(u, world.time, 16) * 0.3);
          fg.evadeHeading = wrapAngle(u.heading + fg.evadeDir * (0.95 + detUnitRand(u, world.time, 17) * 0.45));
          fg.evadeZ = clamp((u.z || 0) + fg.evadePitch * (190 + detUnitRand(u, world.time, 18) * 90), Z_LEASH_MIN, Z_LEASH_MAX);
        }
      }
    } else if (fg.evadeMode !== 'drag' && skill.jinkInterval > 0) {
      // Multi-phase Corkscrew / Jink S-Turns: alternate sharp throttle-chop snap turns with boost-surge reversals!
      fg.evadePhaseTimer -= dt;
      if (fg.evadePhaseTimer <= 0) {
        fg.evadePhase++;
        fg.evadeDir = -fg.evadeDir;
        fg.evadePitch = (u.z || 0) > gzBase + 340 ? -1 : (u.z || 0) < gzBase - 340 ? 1 : -fg.evadePitch;
        fg.evadePhaseTimer = skill.jinkInterval * (0.85 + detUnitRand(u, world.time, 19) * 0.3);
        fg.evadeHeading = wrapAngle(u.heading + fg.evadeDir * (1.0 + detUnitRand(u, world.time, 20) * 0.5));
        fg.evadeZ = clamp((u.z || 0) + fg.evadePitch * (190 + detUnitRand(u, world.time, 21) * 90), Z_LEASH_MIN, Z_LEASH_MAX);
      }
      const isChopPhase = (fg.evadePhase & 1) === 0;
      want = isChopPhase
        ? Math.max(low * 0.78, top * Math.min(0.92, skill.brakeFactor + 0.12))
        : top * clamp(profile.speedScale * (skill.surgeFactor || 1.12), 0.96, 1.22);
    }

    const dist = Math.max(460, u.speed * 2.1);
    // Subtle helical corkscrew offset during defensive breaks & missile dodges for authentic Star Wars evasive banking
    const helix = fg.evadeMode === 'missile' || fg.evadeMode === 'jink' ? Math.sin(world.time * 3.4 + u.id * 1.3) * 75 : 0;
    const gx = u.x + Math.cos(fg.evadeHeading) * dist - Math.sin(fg.evadeHeading) * helix;
    const gy = u.y + Math.sin(fg.evadeHeading) * dist + Math.cos(fg.evadeHeading) * helix;
    const gzHelix = clamp(fg.evadeZ + Math.cos(world.time * 3.4 + u.id * 1.3) * (helix ? 55 : 0), Z_LEASH_MIN, Z_LEASH_MAX);
    return smoothDirective(
      fg,
      u,
      applyFighterSeparation(
        world,
        u,
        applyObstacleAvoidance(world, u, {
          gx,
          gy,
          gz: gzHelix,
          want,
          turnFactor: turnCap,
          fireAt: null,
          loopAllowed: false,
          modeTag: 'break'
        })
      ),
      dt,
      skill.jinkInterval > 0 ? 7.0 : 4.2
    );
  }

  // State: EXTEND (Clean 2.4-3.8s banked straightaway climb/dive — creates fun, readable kill windows!)
  if (fg.extendTimer > 0) {
    fg.extendTimer = Math.max(0, fg.extendTimer - dt);
    fg.state = FOTG_STATE.EXTEND;
    u.fstate.partner = null;
    const dist = Math.max(500, u.speed * 2.2);
    const gx = u.x + Math.cos(fg.extendHeading) * dist;
    const gy = u.y + Math.sin(fg.extendHeading) * dist;
    const turnCap = clamp((profile.turnMaxRad * 0.6) / Math.max(0.1, u.turnRate || 1.5), 0.05, 0.32);
    const allowSplitS = Math.abs((u.z || 0) - gzBase) > 130 && profile.role !== SHIP_ROLE.BOMBER;
    return smoothDirective(
      fg,
      u,
      applyFighterSeparation(
        world,
        u,
        applyObstacleAvoidance(world, u, {
          gx,
          gy,
          gz: fg.extendZ,
          want: top * Math.min(0.94, profile.speedScale),
          turnFactor: turnCap,
          fireAt: null,
          loopAllowed: allowSplitS,
          modeTag: 'break'
        })
      ),
      dt,
      3.8
    );
  }

  // State: RETREAT. A craft clearly losing the local fight (enemies near it outnumber friends by its difficulty's
  // retreatRatio, with no friendly capital ship close) breaks for the nearest friendly ship or squadron, boosting if
  // it can, then turns back in. Chasing it there means flying into its friends' guns. Escorts of a human pilot and
  // craft ordered onto one exact target stay put.
  fg.retreatCd = Math.max(0, (fg.retreatCd || 0) - dt);
  if (fg.retreatTimer > 0) {
    fg.retreatTimer = Math.max(0, fg.retreatTimer - dt);
    const o = localOdds(world, u);
    if (o.nearShip && fg.retreatTo?.ship) fg.retreatTimer = Math.min(fg.retreatTimer, 0.6);
    if (fg.retreatTimer <= 0) fg.retreatCd = 6;
    fg.state = FOTG_STATE.RETREAT;
    u.fstate.partner = null;
    const rt = fg.retreatTo;
    if (rt?.ship && !rt.ship.dead) {
      rt.x = rt.ship.x;
      rt.y = rt.ship.y;
    }
    return smoothDirective(
      fg,
      u,
      applyFighterSeparation(
        world,
        u,
        applyObstacleAvoidance(world, u, {
          gx: rt.x,
          gy: rt.y,
          gz: clamp(rt.z, Z_LEASH_MIN, Z_LEASH_MAX),
          want: top * 1.25,
          turnFactor: clamp((profile.turnMaxRad * (skill.turnSkill || 1)) / Math.max(0.1, u.turnRate || 1.5), 0.1, skill.evadeTurnCap ?? 0.6),
          fireAt: null,
          loopAllowed: false,
          modeTag: 'break'
        })
      ),
      dt,
      4.2
    );
  }
  if (doScan && fg.retreatCd <= 0 && !protectUnit && !exactTarget && !u.retreatFlight && !(fg.state === FOTG_STATE.ATTACK_RUN && fg.runPhase === 'approach')) {
    const o = localOdds(world, u);
    if (o.foes >= 2 && !o.nearShip && o.foes >= (o.friends + 1) * skill.retreatRatio) {
      fg.retreatTimer = 3.5 + detUnitRand(u, world.time, 34) * 1.5;
      fg.retreatTo = retreatPoint(world, u, u.fstate.partner || fg.sixThreat);
      sbfThrottle(`retreat-${u.id}`, 1000, 'FotGAI', `fighter ${u.id} outnumbered, falling back`, { foes: o.foes, friends: o.friends });
    }
  }

  // Opportunistic local dogfight acquisition:
  // - Non-bombers break RTS tunnel vision if an enemy fighter is threatening them or close in the dogfight bubble.
  // - Idle friendly/enemy squadrons scramble to intercept nearby enemy fighters instead of passively orbiting.
  let dogfightTarget = null;
  if (exactTarget && !exactTarget.dead && exactTarget.isFighter) {
    dogfightTarget = exactTarget;
    u.fstate.partner = exactTarget;
  }
  const call = fg.dragCall;
  if (!dogfightTarget && call && call.until > world.time && call.threat && !call.threat.dead && profile.role !== SHIP_ROLE.BOMBER) {
    dogfightTarget = call.threat;
    u.fstate.partner = call.threat;
    fg.engageTimer = Math.max(fg.engageTimer, 4);
  } else if (call && call.until <= world.time) fg.dragCall = null;
  if (!dogfightTarget && protectUnit) {
    if (doScan) {
      dogfightTarget = findThreatFor(world, u, protectUnit, 1100);
      if (dogfightTarget) u.fstate.partner = dogfightTarget;
      else if (profile.role === SHIP_ROLE.BOMBER) u.fstate.partner = null;
    } else if (u.fstate.partner && !u.fstate.partner.dead && Math.hypot(u.fstate.partner.x - protectUnit.x, u.fstate.partner.y - protectUnit.y) <= 1250) {
      dogfightTarget = u.fstate.partner;
    }
  }
  if (!dogfightTarget && tgt && tgt.isSquad) {
    // Wingman pair screen across ALL enemy squadrons.
    if (doScan && squad && idx > 0 && (idx & 1) === 1) {
      const pairLeader = squad.fighters[idx - 1] || lead;
      dogfightTarget = findThreatFor(world, u, pairLeader, 750);
    }
    if (!dogfightTarget) {
      let partner = u.fstate.partner;
      const partnerDist = partner && !partner.dead ? Math.hypot(partner.x - u.x, partner.y - u.y) : Infinity;
      // Dynamically break RTS squad-lock if a much closer enemy fighter or immediate threat enters our bubble!
      if (doScan && profile.role !== SHIP_ROLE.BOMBER && partnerDist > 560) {
        const closeThreat = findThreatFor(world, u, u, 680) || findLocalDogfightTarget(world, u, null, 540, idx);
        if (closeThreat && closeThreat !== partner) {
          partner = closeThreat;
          u.fstate.partner = partner;
        }
      }
      if (!partner || partner.dead || (partner.squad && partner.squad !== tgt && partnerDist > LOCAL_DOGFIGHT_RANGE)) {
        partner = findLocalDogfightTarget(world, u, tgt, LOCAL_DOGFIGHT_RANGE * 1.6, idx);
        if (!partner) {
          const enemies = tgt.fighters.filter(f => !f.dead);
          if (enemies.length) {
            enemies.sort((a, b) => (a.x - u.x) ** 2 + (a.y - u.y) ** 2 - ((b.x - u.x) ** 2 + (b.y - u.y) ** 2));
            partner = enemies[idx % enemies.length];
          }
        }
        u.fstate.partner = partner;
      }
      dogfightTarget = partner;
    }
  } else if (!dogfightTarget && profile.role !== SHIP_ROLE.BOMBER && !u.retreatFlight) {
    let partner = u.fstate.partner;
    if (partner && !partner.dead && Math.hypot(partner.x - u.x, partner.y - u.y) <= LOCAL_DOGFIGHT_RANGE) {
      dogfightTarget = partner;
    } else if (doScan) {
      const scrambleRange = fg.engageTimer > 0 || !tgt ? LOCAL_DOGFIGHT_RANGE : 900;
      const localEnemy = findThreatFor(world, u, u, scrambleRange) || findLocalDogfightTarget(world, u, null, scrambleRange, idx);
      if (localEnemy) {
        dogfightTarget = localEnemy;
        u.fstate.partner = localEnemy;
        fg.engageTimer = Math.max(fg.engageTimer, 4.0);
      } else {
        u.fstate.partner = null;
      }
    }
  }

  // Wingman teamwork ("clear my six"): a craft with nothing to fight goes after whoever is shooting a squadmate. With
  // its difficulty's teamwork chance (rolled every 2 seconds, not every scan) it also drops its own target for one
  // sitting on a squadmate's tail, so chasing one craft of a pair brings the other onto yours.
  const helping = doScan && squad && squad.fighters && squad.fighters.length > 1 && profile.role !== SHIP_ROLE.BOMBER && !u.retreatFlight;
  const teamPlay = helping && !!dogfightTarget && detUnitRand(u, Math.floor(world.time / 2), 33) < skill.teamwork;
  if (helping && (!dogfightTarget || teamPlay)) {
    const pairMate = squad.fighters[idx ^ 1] || lead;
    const mates = pairMate && pairMate !== u && !pairMate.dead ? [pairMate, ...squad.fighters] : squad.fighters;
    const curD = dogfightTarget ? Math.hypot(dogfightTarget.x - u.x, dogfightTarget.y - u.y) : Infinity;
    for (const mate of mates) {
      if (!mate || mate === u || mate.dead) continue;
      if (!dogfightTarget && world.time - (mate.lastHitTime || -99) >= 2.4) continue;
      const sixThreat = findThreatFor(world, u, mate, skill.clearSixRange || 750);
      if (sixThreat && sixThreat !== dogfightTarget && Math.hypot(sixThreat.x - u.x, sixThreat.y - u.y) < curD * 1.3) {
        dogfightTarget = sixThreat;
        u.fstate.partner = sixThreat;
        fg.engageTimer = Math.max(fg.engageTimer, 4.5);
        break;
      }
    }
  }

  // State: ATTACK_RUN (Capital Ship / Non-Squadron Target — smooth dive curves & grazing fly-past climb-outs!)
  if (!dogfightTarget && tgt && !tgt.isSquad) {
    fg.state = FOTG_STATE.ATTACK_RUN;
    u.fstate.partner = null;
    // Smart bomber hardpoint prioritization: Shield Generators -> Hangars -> Heavy Weapons
    let priHp = null;
    if (tgt.hardpoints && tgt.hardpoints.length) {
      let bestPri = -1;
      for (const h of tgt.hardpoints) {
        if (!h || !h.alive) continue;
        const hn = String(h.def?.name || h.type || '').toUpperCase();
        const pri = /SHIELD/.test(hn) ? 4 : /HANGAR|FIGHTER/.test(hn) ? 3 : /TURBO|ION|HEAVY|LASER|CONCUSSION|TORP/.test(hn) ? 2 : 1;
        if (pri > bestPri) {
          bestPri = pri;
          priHp = h;
        }
      }
    }
    u.fstate.aimHp = priHp;
    const hpPos = priHp && typeof priHp.worldPos === 'function' ? priHp.worldPos({ x: 0, y: 0, z: 0 }) : null;
    const aim = hpPos || (squad && !squad.direct && squad.aim ? squad.aim : { x: tgt.x, y: tgt.y, z: tgt.z || 0 });
    const slotOff = idx > 0 ? fingerFourOffset(idx, 1.15) : { x: 0, y: 0, z: 0 };
    // Rotate formation slot into the approach heading frame so squadrons fan cleanly across the attack axis
    const approachYaw = Math.atan2(aim.y - u.y, aim.x - u.x);
    const ca = Math.cos(approachYaw),
      sa = Math.sin(approachYaw);
    const perchSign = idx % 3 === 0 ? 1 : idx % 3 === 1 ? -1 : 0.35;
    const perchZ = perchSign * (profile.altSpan * 0.55);
    const flankYaw = approachYaw + Math.PI + ((idx % 4) - 1.5) * 0.34;
    const flankDist = Math.max(0, (tgt.hitRadius || 80) * 0.3);
    const ax = aim.x + (ca * slotOff.x - sa * slotOff.y) * 0.35 + Math.cos(flankYaw) * flankDist;
    const ay = aim.y + (sa * slotOff.x + ca * slotOff.y) * 0.35 + Math.sin(flankYaw) * flankDist;
    const az = clamp((aim.z || 0) + slotOff.z * 1.2, Z_LEASH_MIN, Z_LEASH_MAX);

    const dx = ax - u.x;
    const dy = ay - u.y;
    const dz = az - (u.z || 0);
    const dist = Math.hypot(dx, dy, dz);
    const minSafe = Math.max((tgt.hitRadius || 80) + 125, (world.flight(u).strafe || 260) * 0.48);
    const reentryDist = minSafe + Math.max(420, u.speed * 2.4);

    if (fg.runPhase === 'approach') {
      if (dist <= minSafe) {
        fg.runPhase = 'break';
        fg.runTimer = 2.9 + (idx % 3) * 0.4;
        // Fly-through break heading: continue past the hull at ±28° tangent and climb/dive steeply over/under before banking back!
        fg.breakYaw = wrapAngle(u.heading + (idx & 1 ? 0.48 : -0.48));
        sbfThrottle(`atk-break-${u.id}`, 1000, 'FotGAI', `fighter ${u.id} breaking off capital attack run`, { dist: Math.round(dist) });
      }
    } else {
      fg.runTimer -= dt;
      if ((fg.runTimer <= 0 && dist >= reentryDist) || fg.runTimer <= -3.5) {
        fg.runPhase = 'approach';
        sbfThrottle(`atk-in-${u.id}`, 1000, 'FotGAI', `fighter ${u.id} starting capital attack run`, { dist: Math.round(dist) });
      }
    }

    if (fg.runPhase === 'break') {
      const flyYaw = fg.breakYaw ?? wrapAngle(u.heading + (idx & 1 ? 0.48 : -0.48));
      const gx = u.x + Math.cos(flyYaw) * 520;
      const gy = u.y + Math.sin(flyYaw) * 520;
      const gz = clamp((tgt.z || gzBase) + perchZ * 1.75, Z_LEASH_MIN, Z_LEASH_MAX);
      return smoothDirective(
        fg,
        u,
        applyObstacleAvoidance(world, u, {
          gx,
          gy,
          gz,
          want: top * profile.speedScale,
          turnFactor: clamp(profile.turnMaxRad / Math.max(0.1, u.turnRate || 1.5), 0.2, 0.55),
          fireAt: null,
          loopAllowed: true,
          modeTag: 'break'
        }),
        dt,
        4.2
      );
    }

    const inFireCone = world.inCone(u, ax, ay, az, FIRE_CONE_RAD * 1.5, FIRE_CONE_RAD * 1.5, Infinity);
    const canBurst = inFireCone && canBurstNow;
    // Smoothstep dive curve from 900u -> 260u so bombers dive gracefully onto shield generators/hardpoints (no nose-bob step!)
    const diveT = clamp((dist - 260) / 640, 0, 1);
    const smoothDive = diveT * diveT * (3 - 2 * diveT);
    const approachZ = clamp(az + perchZ * smoothDive, Z_LEASH_MIN, Z_LEASH_MAX);
    return smoothDirective(
      fg,
      u,
      applyObstacleAvoidance(world, u, {
        gx: ax,
        gy: ay,
        gz: approachZ,
        want: top * (profile.role === SHIP_ROLE.BOMBER ? profile.speedScale : profile.speedScale * 0.95),
        turnFactor: clamp(profile.turnMaxRad / Math.max(0.1, u.turnRate || 1.5), 0.2, 0.55),
        fireAt: canBurst ? tgt : null,
        loopAllowed: true,
        modeTag: 'attack'
      }),
      dt,
      5.0
    );
  }

  // State: INTERCEPT / PURSUIT (3D Dogfighting with Overshoot -> Extend Rhythm & Burst Cadence)
  if (dogfightTarget && !dogfightTarget.dead) {
    fg.state = FOTG_STATE.INTERCEPT;
    const projSpeed = unitProjectileSpeed(u);
    fg.aimTimer -= dt;
    if (fg.aimTimer <= 0) {
      fg.aimTimer = skill.aimDelay;
      computeLeadPoint(u, dogfightTarget, projSpeed, _lead);
      fg.cachedLeadX = _lead.x;
      fg.cachedLeadY = _lead.y;
      fg.cachedLeadZ = _lead.z;
    } else {
      const tv = dogfightTarget.speed || 0;
      const tp = dogfightTarget.pitch || 0;
      const tc = Math.cos(tp);
      fg.cachedLeadX += Math.cos(dogfightTarget.heading || 0) * tc * tv * dt;
      fg.cachedLeadY += Math.sin(dogfightTarget.heading || 0) * tc * tv * dt;
      fg.cachedLeadZ = clamp(fg.cachedLeadZ + Math.sin(tp) * tv * dt, Z_LEASH_MIN, Z_LEASH_MAX);
    }

    // Add gentle lateral flank offset for wingmen attacking the same target so they don't stack in one line.
    let aimX = fg.cachedLeadX;
    let aimY = fg.cachedLeadY;
    let aimZ = fg.cachedLeadZ;
    const dx = aimX - u.x;
    const dy = aimY - u.y;
    const dz = aimZ - (u.z || 0);
    const dist = Math.hypot(dx, dy, dz);
    if (dist > 320) {
      // Pincer: when a squadmate is already on the same target, the second craft swings wide and high to come at it
      // from the flank (difficulty's teamwork chance, rolled every 3 seconds).
      let pincer = false;
      if (idx > 0 && squad && dist > 380 && detUnitRand(u, Math.floor(world.time / 3), 35) < skill.teamwork) {
        for (const m of squad.fighters) if (m !== u && !m.dead && m.fstate?.partner === dogfightTarget && squad.fighters.indexOf(m) < idx) pincer = true;
      }
      if (pincer) {
        const side = idx & 1 ? 1 : -1;
        const flank = side * Math.min(dist * 0.5, 420);
        const th = Math.atan2(dy, dx);
        aimX += -Math.sin(th) * flank;
        aimY += Math.cos(th) * flank;
        aimZ = clamp(aimZ + side * Math.min(dist * 0.2, 160), Z_LEASH_MIN, Z_LEASH_MAX);
      } else if (idx > 0) {
        const flank = (idx & 1 ? 1 : -1) * skill.flankSpread;
        const th = Math.atan2(dy, dx);
        aimX += -Math.sin(th) * flank;
        aimY += Math.cos(th) * flank;
      }
      // Smooth distance-interpolated High-Yo-Yo climb-and-dive arc (no step-function nose-bob!)
      const vertSign = (u.id & 1) ? 1 : -1;
      const yoFrac = clamp((dist - 280) / 340, 0, 1);
      const vertOff = (profile.role === SHIP_ROLE.INTERCEPTOR ? 210 : 145) * (yoFrac * yoFrac * (3 - 2 * yoFrac));
      aimZ = clamp(aimZ + vertSign * vertOff, Z_LEASH_MIN, Z_LEASH_MAX);
    }

    const canShoot = world.inCone(u, fg.cachedLeadX, fg.cachedLeadY, fg.cachedLeadZ, FIRE_CONE_RAD * skill.coneScale, FIRE_CONE_RAD * skill.coneScale, Infinity);
    // Lining up: the target must stay in the cone for the difficulty's telegraph time before the first shot.
    fg.solution = canShoot && fg.solutionOn === dogfightTarget ? (fg.solution || 0) + dt : 0;
    fg.solutionOn = canShoot ? dogfightTarget : null;

    // Overshoot / Too-Close Tail-Crowd -> EXTEND transition (prevents AI from parking right on your tail!).
    const toTgtDot =
      dist > 1
        ? (dx * Math.cos(u.heading) + dy * Math.sin(u.heading)) / Math.max(1, Math.hypot(dx, dy))
        : 1;
    const realDist = Math.hypot(dogfightTarget.x - u.x, dogfightTarget.y - u.y, (dogfightTarget.z || 0) - (u.z || 0));
    // Overshot: we passed the target (or are about to ram it) and should extend and come back around. Not when the
    // target is behind us pointing at us: that is someone on our six, which the defensive moves above handle, and
    // flying straight away from it would only hand it the shot.
    // A craft that was in front of us within the last 1.5 s and is now behind is one we passed, even though it points
    // at us right after the pass.
    if (toTgtDot > 0.3) fg.aheadAt = world.time;
    const justPassed = world.time - (fg.aheadAt ?? -99) < 1.5;
    const chasingUs = !justPassed && world.inCone(dogfightTarget, u.x, u.y, u.z || 0, 0.72, 0.72, Infinity);
    const overshot = !chasingUs && ((dist < profile.slashDist && toTgtDot < 0.15) || realDist < 145 || (realDist < 185 && !canBurstNow));
    if (overshot) {
      const extScale = skill.extendScale ?? 0.85;
      fg.extendTimer = (profile.extendMin + detUnitRand(u, world.time, 11) * profile.extendSpan) * extScale;
      const peelSign = detUnitRand(u, world.time, 12) >= 0.5 ? 1 : -1;
      fg.extendHeading = wrapAngle(u.heading + peelSign * (realDist < 185 ? 0.65 : 0.32));
      const climbSign = (u.z || 0) > gzBase + 120 ? -1 : (u.z || 0) < gzBase - 120 ? 1 : idx & 1 ? 1 : -1;
      fg.extendZ = clamp((u.z || 0) + climbSign * profile.altSpan * 0.8, Z_LEASH_MIN, Z_LEASH_MAX);
      fg.stalemateTimer = 0;
      fg.state = FOTG_STATE.EXTEND;
      return smoothDirective(
        fg,
        u,
        applyFighterSeparation(
          world,
          u,
          applyObstacleAvoidance(world, u, {
            gx: u.x + Math.cos(fg.extendHeading) * 520,
            gy: u.y + Math.sin(fg.extendHeading) * 520,
            gz: fg.extendZ,
            want: top * clamp(profile.speedScale * (skill.surgeFactor || 1.08), 0.96, 1.2),
            turnFactor: clamp((profile.turnMaxRad * 0.65 * (skill.turnSkill || 1)) / Math.max(0.1, u.turnRate || 1.5), 0.08, 0.55),
            fireAt: null,
            loopAllowed: false,
            modeTag: 'break'
          })
        ),
        dt,
        3.8
      );
    }

    // Stalemate detection: break turning circles after 4.5s into a clean climbing extension.
    if (dist <= FOTG_STALEMATE_DIST && !canShoot) {
      fg.stalemateTimer += dt;
      if (fg.stalemateTimer >= FOTG_STALEMATE_TIME) {
        fg.stalemateTimer = 0;
        fg.extendTimer = (profile.extendMin + detUnitRand(u, world.time, 7) * profile.extendSpan) * (skill.extendScale ?? 0.85);
        fg.extendHeading = wrapAngle(u.heading + (detUnitRand(u, world.time, 8) >= 0.5 ? 0.5 : -0.5));
        fg.extendZ = clamp((u.z || 0) + ((u.z || 0) > gzBase ? -1 : 1) * profile.altSpan * 0.85, Z_LEASH_MIN, Z_LEASH_MAX);
        sbfThrottle(`stalemate-${u.id}`, 1000, 'FotGAI', `fighter ${u.id} breaking stalemate into climb`, { dist: Math.round(dist) });
      }
    } else {
      fg.stalemateTimer = Math.max(0, fg.stalemateTimer - dt * 0.6);
    }

    // Realistic pursuit standoff & difficulty-scaled energy management (matches player speed band & surges to close).
    const spdCap = top * clamp(profile.speedScale, 0.72, 1.22);
    const standoff = Math.max(240, (world.flight(u).follow || 90) * 2.5);
    const turnCap = clamp((profile.turnMaxRad * skill.turnSkill) / Math.max(0.1, u.turnRate || 1.5), 0.1, skill.interceptTurnCap ?? 0.74);
    const tgtSpd = dogfightTarget.speed || top * 0.86;
    const minDogfightSpd = Math.max(low * 0.9, spdCap * 0.56);
    let want;
    if (realDist < standoff * 0.85) {
      // Match or brake behind a slower target to stay in the guns envelope instead of overshooting
      want = clamp(tgtSpd * 0.84, minDogfightSpd, spdCap);
    } else if (realDist < standoff * 1.45) {
      // Guns engagement envelope: pace the target with clean closing energy
      const closeFrac = (realDist - standoff * 0.85) / (standoff * 0.6);
      want = clamp(tgtSpd * (0.94 + closeFrac * 0.26), minDogfightSpd, spdCap);
    } else {
      want = spdCap;
    }
    // Subtle organic pursuit weave inside the engagement envelope so chasers don't look glued on rails
    if (realDist > 180 && realDist < 520) {
      const weave = Math.sin(world.time * 1.15 + u.id * 2.3) * 28;
      const th = Math.atan2(dy, dx);
      aimX += -Math.sin(th) * weave;
      aimY += Math.cos(th) * weave;
      aimZ = clamp(aimZ + Math.cos(world.time * 0.9 + u.id * 1.7) * 18, Z_LEASH_MIN, Z_LEASH_MAX);
    }
    const fireNow = canShoot && canBurstNow && fg.solution >= skill.telegraph;
    return smoothDirective(
      fg,
      u,
      applyFighterSeparation(
        world,
        u,
        applyObstacleAvoidance(world, u, {
          gx: aimX,
          gy: aimY,
          gz: aimZ,
          want,
          turnFactor: turnCap,
          fireAt: fireNow ? dogfightTarget : null,
          loopAllowed: false,
          modeTag: 'attack'
        })
      ),
      dt,
      4.5
    );
  }

  // State: PATROL (idle at destination with gentle undulating 3D altitude orbits & tight 3D wingman formation)
  if (squad && mode === 'idle' && !tgt) {
    fg.state = FOTG_STATE.FORMATION;
    const center = squad.about || lead;
    const patrolR = 400;
    const patrolZ = clamp(gzBase + Math.sin(world.time * 0.42 + (squad.id || 0) * 1.3) * 48, Z_LEASH_MIN, Z_LEASH_MAX);
    if (u === lead) {
      const ang = Math.atan2(u.y - center.y, u.x - center.x) + 0.45;
      return {
        gx: center.x + Math.cos(ang) * patrolR,
        gy: center.y + Math.sin(ang) * patrolR,
        gz: patrolZ,
        want: Math.max(low, top * 0.68),
        turnFactor: 0.65,
        fireAt: null,
        loopAllowed: false,
        modeTag: 'form'
      };
    }
    const off = formationOffset(idx, squad.fighters.length, 3 /* PATROL */, 1.6);
    const ch = Math.cos(lead.heading),
      sh = Math.sin(lead.heading);
    const cp = Math.cos(lead.pitch || 0),
      sp = Math.sin(lead.pitch || 0);
    const px = lead.x + ch * cp * off.x - sh * off.y;
    const py = lead.y + sh * cp * off.x + ch * off.y;
    const pz = clamp((lead.z || patrolZ) + sp * off.x + off.z * 0.5, Z_LEASH_MIN, Z_LEASH_MAX);
    const along = (px - u.x) * ch + (py - u.y) * sh;
    return {
      gx: px + ch * 140,
      gy: py + sh * 140,
      gz: pz,
      want: clamp(lead.speed + clamp(along * 0.9, -0.28 * top, 0.28 * top), low, top),
      turnFactor: 0.75,
      fireAt: null,
      loopAllowed: false,
      modeTag: 'form'
    };
  }

  // State: WINGMAN FORMATION (true 3D transit formation with longitudinal catch-up speed control)
  if (squad && u !== lead && mode === 'move') {
    fg.state = FOTG_STATE.FORMATION;
    const off = formationOffset(Math.max(1, idx), squad.fighters.length, 1 /* DAGGERS */, 1.6);
    const ch = Math.cos(lead.heading),
      sh = Math.sin(lead.heading);
    const cp = Math.cos(lead.pitch || 0),
      sp = Math.sin(lead.pitch || 0);
    const lr = clamp((lead.roll || 0) * 0.4, -0.5, 0.5);
    const ry = off.y * Math.cos(lr) - off.z * Math.sin(lr);
    const rz = off.y * Math.sin(lr) + off.z * Math.cos(lr);
    const px = lead.x + ch * cp * off.x - sh * ry;
    const py = lead.y + sh * cp * off.x + ch * ry;
    const pz = clamp((lead.z || gzBase) + sp * off.x + cp * rz * 0.6, Z_LEASH_MIN, Z_LEASH_MAX);
    const along = (px - u.x) * ch + (py - u.y) * sh;
    const ahead = Math.max(lead.speed, u.speed) / Math.max(0.1, u.turnRate);
    return {
      gx: px + ch * ahead,
      gy: py + sh * ahead,
      gz: pz,
      want: clamp(lead.speed + clamp(along * 0.9, -0.28 * top, 0.28 * top), low, top),
      turnFactor: 0.75,
      fireAt: null,
      loopAllowed: true,
      modeTag: 'form'
    };
  }

  return null;
}
