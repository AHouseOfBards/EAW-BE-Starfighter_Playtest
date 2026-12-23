// Deep Strike's Ground Base target (its `ground` variant): starfighters attack a base on a planet, over a land map's
// ground (sfland.js). Its anti-aircraft guns go first, then its shield generators,
// then its command centre. Phases, tickets, clocks and bomber strikes are Deep Strike's (sfdeepstrike.js), which asks
// here for what differs.
//
// Also how craft come and go over a planet: nobody jumps out of hyperspace into an atmosphere, so every squadron flies in
// from beyond its edge of the battle, for as long as a jump takes, and a strike that is done flies away again.
import { db } from '../gamedata.js';
import { simRandom } from './simrandom.js';
import { getModelData } from '../model.js';
import { preloadModels } from '../model.js';
import { loadMap, startEnvironment } from '../ted.js';
import { landSolidOf } from './collmesh.js';
import { landMapFor, landModelOf, layLand } from './sfland.js';
import { isThing, standThings } from './sflandthings.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const live = u => !!u && !u.dead;
// (a jump's length: sim.js HYPER.frames and LOGIC_FPS, which this file is loaded too early to read)
const FRAMES = 150,
  FPS = 30;

// The raid's numbers.
export const RAID = {
  tickets: 56,
  // and what a phase missed on its clock costs of them
  miss: 15,
  // where the base lies, as a share of the way from the battle's middle to the defenders' edge
  depth: 0.34,
  // Each stage: how many of its buildings (`n`), how far from the base's middle (`out`), their hull, and what a whole
  // bomber strike does to them, in buildings.
  stages: {
    1: { n: 4, out: [820, 1250], hull: 1500, strike: 1.9 },
    2: { n: 2, out: [420, 560], hull: 2600, strike: 1.05 },
    3: { n: 1, out: [0, 0], hull: 9000, strike: 0.5 }
  },
  // an anti-aircraft gun's reach, and the share of its usual damage a craft takes
  reach: 1500,
  guns: 0.4,
  // a fighter's hits on any of them, but for a strike's torpedoes, do this share
  pilots: 0.65,
  // seconds a craft flies in for: from outside the battle's edge, then inside it until it is its pilot's; and its speed
  // as a share of its top speed
  outside: 0.9,
  inside: 1.5,
  pace: 0.9,
  // seconds a pilot's wingmen then keep their places, between one leaving and the next, and each one's easy turn away
  keep: 2,
  next: 0.7,
  peel: 2.5,
  // how far along the edge from the middle they come in, at most (a share of it)
  along: 0.5
};
// The whole of it, at least (flyInstead); it ends at the frame a jump does (`hyper.f`).
export const FLY_IN = RAID.outside + RAID.inside;

// A side's buildings, by the start of its faction's name: anti-aircraft gun, shield generator, command centre, and the
// ones that only stand about.
const BASES = {
  EMPIRE: ['Empire_Anti_Aircraft_Turret', 'Power_Generator_E', 'Imperial_Command_Center', ['E_Ground_Barracks', 'Secondary_Heavy_Factory_E', 'E_Ground_Barracks']],
  REBEL: ['Rebel_Anti_Aircraft_Turret', 'Power_Generator_R', 'Rebel_Command_Center', ['R_Ground_Barracks', 'Secondary_Heavy_Factory_R', 'R_Ground_Barracks']],
  UNDERWORLD: ['Pirate_Anti_Aircraft_Turret', 'Power_Generator_R', 'U_Ground_Palace', ['U_Ground_Barracks', 'U_Ground_Barracks']]
};
const baseOf = faction => BASES[Object.keys(BASES).find(k => String(faction || '').toUpperCase().startsWith(k))] || BASES.REBEL;
const GUN = { EMPIRE: 'Proj_Ship_Small_Laser_Cannon_Green', REBEL: 'Proj_Ship_Small_Laser_Cannon_Red' };

// A land building as something a starfighter battle can have: one of the base game's defence satellites, with the
// building's model and none of its guns but an anti-aircraft gun's.
function buildingType(name, stage, faction, map) {
  const land = db.type(name),
    sat = db.type('Empire_Defense_Satellite_Laser');
  if (!land || !sat) return null;
  const model = landModelOf(land, map),
    own = model === land.str('Land_Model_Name') ? '' : '_' + map.terrainType;
  const gun = db.type(GUN[Object.keys(GUN).find(k => faction.toUpperCase().startsWith(k))] || GUN.REBEL) || db.type('Proj_Ship_Large_Laser_Cannon_Red');
  return db.derive(`SF_Ground_${name}_${faction}${own}`, sat, {
    Space_Model_Name: model,
    Scale_Factor: land.num('Scale_Factor', 1),
    Text_ID: land.str('Text_ID'),
    Affiliation: faction,
    Shield_Points: 0,
    Space_FOW_Reveal_Range: 2200,
    Death_Explosions: land.str('Death_Explosions') || 'Huge_Explosion_Land',
    ...(stage === 1
      ? {
          // (its guns turn to what they shoot at, as the land game's do)
          Turret_Bone_Name: land.str('Turret_Bone_Name'),
          Barrel_Bone_Name: land.str('Barrel_Bone_Name'),
          Turret_Rotate_Speed: land.str('Turret_Rotate_Speed') || 10,
          Turret_Rotate_Extent_Degrees: 360,
          Turret_Elevate_Extent_Degrees: 180,
          Projectile_Types: gun.name,
          Projectile_Fire_Pulse_Count: 6,
          Projectile_Fire_Pulse_Delay_Seconds: 0.1,
          Projectile_Fire_Recharge_Seconds: 1.4,
          Targeting_Max_Attack_Distance: RAID.reach,
          Fire_Inaccuracy_Distance: 'Fighter, 14.0;Bomber, 14.0;Transport, 14.0'
        }
      : {
          SpaceBehavior: 'SPACE_OBSTACLE, DUMMY_ORBITAL_STRUCTURE, SELECTABLE, REVEAL, HIDE_WHEN_FOGGED, UNIT_AI, POWERED, SHIELDED, DAMAGE_TRACKING',
          Projectile_Types: '',
          Targeting_Max_Attack_Distance: 0
        })
  });
}

// The types a raid's base is made of, for the side `faction`, and their models' names (loaded before the battle).
export function baseTypes(faction, map) {
  const [gun, generator, centre, around] = baseOf(faction);
  return {
    1: buildingType(gun, 1, faction, map),
    2: buildingType(generator, 2, faction, map),
    3: buildingType(centre, 3, faction, map),
    around: around.map(n => db.type(n)).filter(Boolean)
  };
}
export function baseModels(factions, map) {
  const names = new Set();
  for (const f of factions) {
    const B = baseTypes(f, map);
    for (const k of [1, 2, 3]) if (B[k]) names.add(B[k].str('Space_Model_Name'));
    for (const t of B.around) names.add(landModelOf(t, map));
  }
  return [...names].filter(Boolean);
}

export const GROUND_STAGES = {
  1: {
    atk: { title: 'RAID THE ENEMY BASE', sub: 'DESTROY ITS ANTI-AIRCRAFT GUNS', goal: 'DESTROY THE ANTI-AIRCRAFT GUNS' },
    def: { title: 'DEFEND THE BASE', sub: 'PROTECT ITS ANTI-AIRCRAFT GUNS', goal: 'PROTECT THE ANTI-AIRCRAFT GUNS' }
  },
  2: {
    atk: { title: 'THEIR GUNS ARE DOWN', sub: 'DESTROY THE SHIELD GENERATORS', goal: 'DESTROY THE SHIELD GENERATORS' },
    def: { title: 'WE LOST OUR GUNS', sub: 'PROTECT THE SHIELD GENERATORS', goal: 'PROTECT THE SHIELD GENERATORS' }
  },
  3: {
    atk: { title: 'THEIR SHIELD IS DOWN', sub: 'DESTROY THE COMMAND CENTER', goal: 'DESTROY THE COMMAND CENTER' },
    def: { title: 'WE LOST OUR SHIELD', sub: 'PROTECT THE COMMAND CENTER', goal: 'PROTECT THE COMMAND CENTER' }
  }
};
export const GROUND_TARGET = { name: 'COMMAND CENTER', alert: 'ENEMY REINFORCEMENTS ARE CLOSE', defAlert: 'OUR REINFORCEMENTS ARE CLOSE' };
const LABELS = { 1: 'AA GUN', 2: 'SHIELD GENERATOR', 3: 'COMMAND CENTER' };

// ---- the ground and the base's places on it

// Lays the ground of `setup`'s raid under its battle, whose map is `map`, and chooses where the base stands. Every page of
// the battle, and the battle's own thread, does this for itself from the same set-up and gets the same.
export async function layRaid(map, setup) {
  const o = (setup.sfOptions ||= {});
  o.variant = 'ground';
  o.landMap = landMapFor(setup, map);
  // (the battle's seed, or one of its own where it has none, which goes with the set-up to every page)
  o.landSeed ??= Number.isFinite(setup.seed) ? setup.seed >>> 0 : (Math.random() * 4294967296) >>> 0;
  setup.mapFile = o.landMap;
  const defender = o.attackerTeam === 1 ? 0 : 1,
    faction = setup.teamFactions?.[defender] || '';
  return layLand(map, o.landMap, loadMap, src => startEnvironment(src, { net: true, seed: o.landSeed }), async land => {
    await preloadModels([...baseModels([faction], land.source), ...land.objects.filter(x => isThing(x.type)).map(x => landModelOf(x.type, land.source))]);
    planBase(land, faction, defender === 0 ? -1 : 1, o.landSeed);
    standThings(land, getModelData);
  });
}

// Where the base of the side `side` of the middle (-1 or 1) stands: land.plan, with its ground made level, and what only
// stands about it (land.base).
export function planBase(land, faction, side, seed) {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const at = baseSite(land, side, rnd),
    face = side > 0 ? Math.PI : 0,
    sites = { 1: [], 2: [], 3: [] };
  land.level(at.x, at.y, 330);
  for (const stage of [3, 2, 1]) {
    const S = RAID.stages[stage],
      pad = [0, 70, 150, 0][stage];
    for (let k = 0; k < S.n; k++) {
      // (its guns in an arc toward the raiders, its generators either side of the middle)
      const spread = S.n > 1 ? (k / (S.n - 1) - 0.5) * (stage === 1 ? 3.4 : 2.6) : 0,
        p = stage === 3 ? at : siteNear(land, at, face + spread, S.out, stage === 1, rnd);
      if (pad) land.level(p.x, p.y, pad);
      sites[stage].push(p);
    }
  }
  // the rest of the base, which is only there to be seen (and flown into)
  const types = baseTypes(faction, land.source),
    around = types.around;
  land.base = around.map((type, k) => {
    const p = siteNear(land, at, face + Math.PI + (k - (around.length - 1) / 2) * 1.1, [430, 600], false, rnd);
    land.level(p.x, p.y, 170);
    return { type, x: p.x, y: p.y, z: land.heightAt(p.x, p.y), heading: face };
  });
  land.plan = { base: at, face, sites };
  // (each building to destroy, on every page: its place, its state (`alt`, one of its models: 0 new, 3 a wreck) and
  // whether it is gone: tendBase)
  land.standing = [1, 2, 3].flatMap(stage =>
    types[stage] ? sites[stage].map(p => ({ stage, faction, type: types[stage], land: db.type(baseOf(faction)[stage - 1]), x: p.x, y: p.y, z: land.heightAt(p.x, p.y), heading: face, unit: null, alt: 0, gone: false, missed: 0 })) : []
  );
}

// Keeps up with the raid's buildings in `world`, on the battle's own thread and on every page of it: each looks as
// damaged as it is, and is solid as it looks, and a destroyed one's wreck stays.
export function tendBase(world) {
  const land = world.sfLand;
  if (!land?.standing) return;
  for (const s of land.standing) {
    if (s.gone) continue;
    if (!s.unit) {
      s.unit = world.units.find(u => u.sfGround === s.stage && !u.dead && Math.abs(u.x - s.x) + Math.abs(u.y - s.y) < 20) || null;
      if (s.unit) (land.raid ||= []).includes(s.unit) || land.raid.push(s.unit);
      // (a page that joins late never sees one that went before)
      else if (world.units.some(u => u.isFighter) && ++s.missed > 90) s.gone = true;
    }
    const u = s.unit,
      model = getModelData(s.type.str('Space_Model_Name'));
    if (u?.dead) s.gone = true;
    const at = s.land.list('Land_Damage_Thresholds').map(Number),
      to = s.land.list('Land_Damage_Alternates').map(Number),
      left = s.gone ? 0 : u ? u.health / u.maxHealth : 1;
    let k = 0;
    while (k + 1 < at.length && left <= at[k + 1]) k++;
    const alt = to[k] || 0,
      made = alt && model?.meshes.some(m => new RegExp('_ALT' + alt + '(?!\\d)', 'i').test(m.name)),
      shows = made ? alt : 0;
    if (u && !s.gone && (u._shape === undefined || s.alt !== shows)) u._shape = landSolidOf(model, shows);
    s.alt = shows;
    // (a gun has no wreck of its own to leave)
    if (s.gone && made) land.things?.put({ type: s.land, name: s.land.name, x: s.x, y: s.y, z: s.z, rot: [0, 0, (s.heading * 180) / Math.PI], scale: s.type.num('Scale_Factor', 1) }, landSolidOf(model, shows));
  }
}

// The flattest, driest place for the base in its part of the map.
function baseSite(land, side, rnd) {
  let best = null,
    least = Infinity;
  for (let k = 0; k < 60; k++) {
    const x = side * land.halfX * (RAID.depth + (rnd() - 0.5) * 0.3),
      y = land.halfY * (rnd() - 0.5) * 0.9;
    const bad = roughness(land, x, y, 500) + Math.abs(y) * 0.01;
    if (bad < least) {
      least = bad;
      best = { x, y };
    }
  }
  return best;
}

// How uneven the ground is within `r` of (x, y): the most it differs from its middle, much worse where it is water.
function roughness(land, x, y, r) {
  const z = land.heightAt(x, y);
  let most = 0;
  for (let a = 0; a < 12; a++)
    for (const d of [0.5, 1]) {
      const px = x + Math.cos((a * Math.PI) / 6) * r * d,
        py = y + Math.sin((a * Math.PI) / 6) * r * d,
        h = land.heightAt(px, py);
      most = Math.max(most, Math.abs(h - z));
      if (land.water !== null && h < land.water + 6) most += 60;
    }
  return most;
}

// A place about `way` from the base's middle, `out` away: a high one for a gun, a level one for a building.
function siteNear(land, at, way, out, high, rnd) {
  let best = null,
    least = Infinity;
  for (let k = 0; k < 16; k++) {
    const a = way + (rnd() - 0.5) * 0.5,
      d = out[0] + rnd() * (out[1] - out[0]),
      x = at.x + Math.cos(a) * d,
      y = at.y + Math.sin(a) * d,
      bad = roughness(land, x, y, high ? 70 : 170) - (high ? land.heightAt(x, y) * 0.5 : 0);
    if (bad < least) {
      least = bad;
      best = { x, y };
    }
  }
  return best;
}

export const landRaidMethods = {
  // ---- the base

  setupGround(st) {
    const land = this.world.sfLand,
      B = baseTypes(st.team.factionName || '', land.source),
      side = st.index === 0 ? -1 : 1,
      { base: at, face, sites } = land.plan;
    st.base = at;
    st.ground = { 1: [], 2: [], 3: [] };
    for (const stage of [3, 2, 1])
      for (const p of sites[stage]) {
        const u = B[stage] && this.world.spawn(B[stage], st.owner, p.x, p.y, face);
        if (!u || u.isSquad) continue;
        u.z = land.heightAt(p.x, p.y);
        u.noGarrison = true;
        u.sfRole = 'ground';
        u.sfGround = stage;
        u.sfNoHp = true;
        u.hpDies = false;
        u.maxSpeed = u.turnRate = 0;
        u.maxHealth = u.health = RAID.stages[stage].hull;
        u.maxShield = u.shield = 0;
        // (solid as it is drawn)
        u._shape = landSolidOf(getModelData(B[stage].str('Space_Model_Name')));
        u.syncObj?.();
        st.ground[stage].push(u);
      }
    land.raid = [1, 2, 3].flatMap(k => st.ground[k]);
    st.target = st.ground[3][0] || null;
    this.holdGround(st);
    const edge = side * land.halfX;
    st.stageAnchor = { x: edge, y: at.y * 0.5, heading: st.anchor.heading };
    st.midAnchor = { ...st.midAnchor, x: at.x + side * 900, y: at.y };
  },

  // A building that is not this stage's yet cannot be destroyed.
  holdGround(st) {
    for (const stage of [1, 2, 3]) for (const u of st.ground[stage]) u.sfHullFloor = stage > this.dsPhase ? 0.85 : stage === 3 ? 0.002 : 0;
  },

  groundShips(def, stage = this.dsPhase) {
    return (def.ground?.[stage] || []).filter(live);
  },

  // The markers of this stage's buildings, for a side attacking them (`foe`) or guarding them.
  groundMarks(foe) {
    // (big, for its dark edge, to be read against bright ground; an arrow to the first when that is out of view)
    return this.deepStrikeShips().map((u, k) => ({
      x: u.x,
      y: u.y,
      z: u.z + (u.hitC || 30),
      label: foe ? LABELS[u.sfGround] : 'PROTECT',
      color: foe ? '#ff6a48' : '#7dff9c',
      big: true,
      plate: true,
      edge: k === 0
    }));
  },

  // ---- coming and going

  // How a craft comes in and leaves (the cutscenes ask this): it is in sight all the way, with no flash.
  travel(u) {
    if (!this.world.sfLand) return null;
    return {
      shown: 0,
      done: FLY_IN,
      leaves: FRAMES / FPS,
      slow: false,
      flash: false,
      place: (c, t) => {
        const h = c.hyper;
        if (!h?.fly) return { x: c.x, y: c.y };
        const s = h.fly * t;
        return { x: c.x + Math.cos(h.h) * s, y: c.y + Math.sin(h.h) * s };
      }
    };
  },

  // Where a squadron crosses its side's edge, heading for the base, clear of the hills and all else in front of it.
  landLaunch(st) {
    const w = this.world,
      land = w.sfLand,
      side = st.index === 0 ? -1 : 1,
      to = this.deepStrikeSides().def?.base || { x: 0, y: 0 };
    return this.safestPoint(st, k => {
      const x = side * land.halfX,
        y = clamp(to.y * 0.5 + (simRandom() * 2 - 1) * land.halfY * (RAID.along + k * 0.03), 400 - land.halfY, land.halfY - 400),
        heading = Math.atan2(to.y - y, to.x - x);
      return { x, y, z: this.clearHeight(x, y, heading), heading };
    });
  },

  // A height clear of the ground and of all that stands on it, for a whole squadron, from where it starts on its way in
  // over (x, y) to well past there.
  clearHeight(x, y, heading) {
    const land = this.world.sfLand,
      c = Math.cos(heading),
      s = Math.sin(heading);
    let z = -Infinity;
    for (let d = -600; d <= 1500; d += 100) z = Math.max(z, land.floorAt(x + c * d, y + s * d));
    const open = h => [-110, -55, 0, 55, 110].every(o => land.hit(x - c * 600 - s * o, y - s * 600 + c * o, h, x + c * 1500 - s * o, y + s * 1500 + c * o, h) < 0);
    for (let k = 0; k < 12 && !open(z - 15); k++) z += 45;
    return z;
  },

  // Squadron or craft `e`, just given its jump (sffleet.js jumpIn), flies in instead. A pilot's own (`own`) has its other
  // craft beside and a little ahead of the pilot's, in their view.
  flyInstead(e, own) {
    const crew = (e.isSquad ? e.fighters : [e]).filter(u => u.hyper),
      lead = crew[0];
    if (!lead) return;
    const { h: heading, tx, ty } = lead.hyper,
      c = Math.cos(heading),
      s = Math.sin(heading),
      land = this.world.sfLand,
      side = tx < 0 ? -1 : 1,
      fly = Math.min(...crew.map(f => Math.max(90, (f.maxSpeed || 150) * RAID.pace)));
    // (over the edge at its place in the squadron, and on from there)
    let ahead = -Infinity;
    crew.forEach((u, k) => {
      const h = u.hyper;
      if (own && k && u.isFighter) {
        const pair = Math.ceil(k / 2),
          fwd = 40 + pair * 32,
          out = (k % 2 ? 1 : -1) * (10 + pair * 26);
        h.tx = tx + c * fwd - s * out;
        h.ty = ty + s * fwd + c * out;
        u.z = lead.z + 2 + pair * 3;
        // (they keep these places a little after the pilot takes over, then leave one after another: peelOff)
        h.slot = { x: fwd, y: out, z: 2 + pair * 3, wait: RAID.keep + (k - 1) * RAID.next };
      }
      // how far inside the edge that is
      ahead = Math.max(ahead, (land.halfX - Math.abs(h.tx)) * (Math.sign(h.tx) === side ? 1 : 0));
    });
    // (so that the foremost of them starts outside it too)
    const more = Math.max(0, (ahead + 15) / Math.max(0.3, Math.abs(c)) / fly - RAID.outside),
      ride = RAID.outside + more + RAID.inside;
    for (const u of crew) {
      const h = u.hyper;
      h.fly = fly;
      h.from = h.f = FRAMES - ride * FPS;
      h.h = heading;
      h.tx += c * fly * RAID.inside;
      h.ty += s * fly * RAID.inside;
      u.x = h.tx - c * fly * ride;
      u.y = h.ty - s * fly * ride;
      u.speed = fly;
      u.pitch = u.roll = 0;
      h.dark = 0;
      if (u.spawnProtectUntil) u.spawnProtectUntil += more;
      u.syncObj?.();
    }
    if (e.isSquad) e.hyper += ride - FRAMES / FPS;
  }
};

// One step of craft `u` flying in, or away for good, in `world` (sim.js updateHyper).
export function flyStep(world, u, dt) {
  const h = u.hyper;
  if (h.out) {
    // away: straight on and up, faster and faster, until the haze has it
    h.f -= dt * FPS * 0.6;
    h.fly = Math.min(620, h.fly + 90 * dt);
    h.climb = Math.min(0.32, h.climb + 0.16 * dt);
    const c = Math.cos(h.climb);
    u.x += Math.cos(h.h) * c * h.fly * dt;
    u.y += Math.sin(h.h) * c * h.fly * dt;
    u.z += Math.sin(h.climb) * h.fly * dt;
    u.pitch = h.climb;
    u.speed = h.fly;
    u.syncObj();
    if (h.f <= 0) world.leaveMap(u);
    return;
  }
  h.f += dt * FPS;
  if (!h.shown) {
    h.shown = true;
    u.obj.scale.setScalar(u.scale);
    u.obj.updateMatrix();
  }
  const left = Math.max(0, FRAMES - h.f) / FPS;
  u.x = h.tx - Math.cos(h.h) * h.fly * left;
  u.y = h.ty - Math.sin(h.h) * h.fly * left;
  u.speed = h.fly;
  u.syncObj();
  if (left > 0) return;
  if (h.slot && u.fstate) {
    u.fstate.formOff = { x: h.slot.x, y: h.slot.y, z: h.slot.z };
    u.fstate.peel = { ...h.slot, at: world.time + h.slot.wait, way: h.h };
  }
  u.hyper = null;
  u.hyperEnd = world.time;
  if (u.fstate) u.fstate.thrustSpool = u.speed;
}

// A pilot's wingman `u` after flying in beside them: its `place` beside the pilot's craft to `keep` for now, then how hard
// it may turn (`ease`, up to 1) as it leaves for a fight or for its place in the squadron. Null for any other craft.
export function peelOff(world, u) {
  const p = u.fstate?.peel;
  if (!p) return null;
  // (a pilot who turns away is let go at once, or places ahead of them would sweep across their nose)
  const lead = u.squad?.fighters[0];
  if (lead && world.time < p.at && Math.cos(lead.heading - p.way) < 0.96) p.at = world.time;
  const t = world.time - p.at;
  if (t >= RAID.peel) {
    u.fstate.peel = null;
    return null;
  }
  return { place: p, keep: t < 0, ease: t < 0 ? 1 : 0.3 + (0.7 * t) / RAID.peel };
}

// Craft `u` of a pilot's squadron, heading for `g`, goes round its pilot's craft `lead` and not through it on its way from
// a place ahead of them to one behind: aside, on the side it is on, the harder the nearer it is.
const ROOM = 85;
export function roomBeside(u, lead, g) {
  const dx = u.x - lead.x,
    dy = u.y - lead.y,
    dz = (u.z || 0) - (lead.z || 0),
    d = Math.hypot(dx, dy, dz);
  if (d >= ROOM) return;
  const c = Math.cos(lead.heading),
    s = Math.sin(lead.heading),
    b = dy * c - dx * s,
    side = (Math.abs(b) > 2 ? Math.sign(b) : u.id % 2 ? 1 : -1) * (1 - d / ROOM) * 420;
  g.x -= s * side;
  g.y += c * side;
  g.z += (dz < 0 ? -0.2 : 0.3) * Math.abs(side);
}

// How black the pilot's view is as their craft `lead` comes in (0 to 1): black, then up out of it.
export function arrivalBlack(lead, time) {
  const h = lead && !lead.dead && lead.hyper;
  if (!h?.fly || h.out || h.holdUntil > time) return 0;
  const k = clamp(((h.f - h.from) / FPS - 0.2) / 0.9, 0, 1);
  return 1 - k * k * (3 - 2 * k);
}
