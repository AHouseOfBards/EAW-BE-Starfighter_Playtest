// Deep Strike's Ground Base target (its `ground` variant): starfighters attack a base on a planet, over a land map's
// ground (sfland.js). Its anti-aircraft guns go first, then its shield generators,
// then its command centre. Phases, tickets, clocks and bomber strikes are Deep Strike's (sfdeepstrike.js), which asks
// here for what differs.
//
// Also how craft come and go over a planet, where nothing jumps: every squadron comes in from above, over its edge of the
// battle, down through the clouds to the height it fights at, and a strike that is done flies away again.
import { db } from '../gamedata.js';
import { simRandom } from './simrandom.js';
import { getModelData } from '../model.js';
import { preloadModels } from '../model.js';
import { loadMap, skirmishMaps } from '../ted.js';
import { startTime } from './sftimeofday.js';
import { sfOwn } from './sffactions.js';
import { SMALL_GUN, baseOf, gunShot, ownBase, stillType } from './sflandbase.js';
import { SETS, fallOf, firstOf, gunsAt, pickSet } from './sflandsets.js';
import { gunStep } from './sflandguns.js';
import { skillOf } from './sfdifficulty.js';
import { landSolidOf } from './collmesh.js';
import { setBeta } from './sfbetamaps.js';
import { landMapFor, landModelOf, layLand } from './sfland.js';
import { isThing, plainerFiles, standThings } from './sflandthings.js';
import { handAt, handOf, holdBeside } from './sflandhand.js';
import { placeRider } from './sfwingin.js';
import { footBox, footOf, wholeOf } from './sflandseat.js';
import { decksOf, SLAB, slabUnder } from './sflandslab.js';
import { sideOf } from './sflandmade.js';
import { readyClouds } from './sfcloudrule.js';
import { layWeather } from './sfweather.js';
import { allThere, poseThings } from './sfremake.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const live = u => !!u && !u.dead;
// (a jump's length: sim.js HYPER.frames and LOGIC_FPS, which this file is loaded too early to read)
const FRAMES = 150,
  FPS = 30;

// The raid's numbers.
export const RAID = {
  // The attackers have this many, and all of them again with each phase they win (sfdeepstrike.js dsPool): one number for
  // every game and side
  tickets: 28,
  // but for a game with its own, by game (sffactions.js sfSource), then `any` for all its sides
  pools: {
    // Humanity's Retaliation (its squadrons have only two or three craft)
    1886416517: { any: 42 }
  },
  // How tough the buildings are for some sides, by game, then attacker and defender (their `identity` there), or `any` of
  // either: this many times the hull, and as many strikes to destroy
  tough: {
    base: { EMPIRE: { ZANN: 0.93 } },
    1976399102: { REPUBLIC: { CIS: 0.8 }, CIS: { REPUBLIC: 0.72 } },
    2712013423: { MANDALORIANS: { REBELLION: 1.25, EMPIRE: 1.1 } },
    1770851727: { REBELLION: { EMPIRE: 0.65, ZANN: 1.1 }, EMPIRE: { ZANN: 1.3 }, ZANN: { EMPIRE: 0.55 } },
    1397421866: { any: 0.9, EMPIRE: { BLACK_SUN: 0.78 }, BLACK_SUN: { any: 1.32 } },
    1886416517: { UNSC: { COVENANT: 0.78 } }
  },
  // and what a phase missed on its clock costs of them: about a third, so a raid can still be won after it
  miss: 9,
  // each phase's clock (seconds)
  time: [0, 300, 300, 300],
  // Each stage's buildings: about where each stands (`at`: how far toward the defenders' edge of the battle, and to one
  // side of its middle, as shares of the way), how large it is made (`wide`: units across, never smaller than the game
  // has it), the ground made level for it, its hull, and what a whole bomber strike does to them, in buildings.
  stages: {
    1: { at: [[-0.1, -0.56], [0.04, -0.17], [0.04, 0.22], [-0.1, 0.58]], wide: 92, level: 110, hull: 1500, strike: 1.9 },
    2: { at: [[0.32, -0.56], [0.32, 0.56]], wide: 330, level: 230, hull: 2600, strike: 1.05 },
    3: { at: [[0.42, 0]], wide: 0, level: 330, hull: 9000, strike: 0.5 },
    // Its small guns, which no stage is about: they defend what is left once the large ones are gone, and can be destroyed
    // at any time. `each`: how many stand round each generator and round the command center; `round`: how far from a
    // generator, and `off` from the shield's edge; `first`: how many stand `by` each of phase 1's four where those are no guns; `reach` and `guns`: an anti-aircraft gun's reach for them, and the share
    // of its damage they do.
    [SMALL_GUN]: { each: 3, round: 430, off: 160, first: 3, by: 300, wide: 60, level: 75, hull: 500, reach: 1100, guns: 0.6, strike: 0 }
  },
  // how far from there it may be put for better ground (a share of the battle's half), and the least room between two
  about: 0.08,
  apart: 1300,
  // The shield over the command center: this many times as far across as it, at least `least`
  dome: { room: 1.3, least: 200, most: 330 },
  // an anti-aircraft gun's reach, and the share of its usual damage a craft takes
  reach: 1500,
  guns: 0.4,
  // and what that is multiplied by in some games, whose craft are hit more or less often: a fighter then lasts about as
  // long within a gun's reach in all of them
  flak: { 1125571106: 0.78, 1976399102: 0.8, 1770851727: 0.7, 2712013423: 1.25, 1397421866: 1.25 },
  // a fighter's hits on any of them, but for a strike's torpedoes, do this share
  pilots: 0.65,
  // seconds a craft flies in for: from outside the battle's edge, then inside it until it is its pilot's; and its speed
  // as a share of its top speed
  outside: 0.9,
  inside: 1.5,
  pace: 0.9,
  // The dive before that: `high` over the battle and `back` from it a craft is `secs` before it is down (units), and how
  // long before it is looked at for hills in the way (`free`)
  drop: { high: 750, back: 1600, secs: 3.4, free: 3.1 },
  // A pilot's own squadron only comes in for the last of that (seconds), wherever its edge is, since they wait for it: the
  // `first` time, and each time `again`. They are in cloud, which thins from `out` before they are down until `clear` before
  own: { first: 2.1, again: 1.6, out: 1.6, clear: 0.8 },
  // seconds a pilot's wingmen then keep their places, between one leaving and the next, and each one's easy turn away
  keep: 2,
  next: 0.7,
  peel: 2.5,
  // how far along the edge from there they come in, at most (a share of it)
  along: 0.3,
  // a pilot's own squadron comes in at one of these places along the whole of that edge (shares of its half), never at the
  // one it had last, and moved along by up to `stray`; none within `clear` of an enemy gun's reach, nor so much higher
  // than the lowest of them, over a hill, that the ground is far off
  places: [-0.8, -0.5, -0.18, 0.18, 0.5, 0.8],
  stray: 0.07,
  clear: 500,
  over: 380,
  // a bomber strike comes in over the nearest edge that is about this far from its target: from its own side's, by the
  // later stages, its time was up before all its torpedoes were away
  strikeFrom: 4400,
  // and how long it lasts (seconds): over by the time the next one comes
  strikeTime: 78
};
// The number `table` (RAID.pools, RAID.tough) has for side `atk` on side `def` in the game being played, or null.
export function raidFor(table, atk, def) {
  const own = sfOwn(table);
  const ours = own?.[atk?.fleet?.identity];
  return ours?.[def?.fleet?.identity] ?? ours?.any ?? own?.any ?? null;
}
// The share of an anti-aircraft gun's damage a craft takes, in the game being played.
export const flakShare = stage => RAID.guns * (sfOwn(RAID.flak) ?? 1) * (RAID.stages[stage]?.guns ?? 1);
// The whole of it, at least, but for a pilot's own (flyInstead); it ends at the frame a jump does (`hyper.f`).
export const FLY_IN = RAID.outside + RAID.inside;

// A land building as something a starfighter battle can have: one of its game's defence satellites, with the
// building's model and none of its guns but an anti-aircraft gun's, or a small gun's (its buildings: sflandbase.js).
function buildingType(name, stage, faction, map, armed = stage === SMALL_GUN) {
  const land = db.type(name),
    sat = stillType();
  if (!land || !sat) return null;
  const model = landModelOf(land, map),
    own = model === land.str('Land_Model_Name') ? '' : '_' + map.terrainType;
  const gun = gunShot(faction),
    { type: _, ...small } = ownBase(faction)?.small || {};
  return db.derive(`SF_Ground_${name}_${faction}${own}`, sat, {
    Space_Model_Name: model,
    Scale_Factor: land.num('Scale_Factor', 1),
    Text_ID: land.str('Text_ID'),
    SF_Name: land.str('SF_Name'),
    Affiliation: faction,
    Shield_Points: 0,
    HardPoints: '',
    Space_FOW_Reveal_Range: 2200,
    Death_Explosions: land.str('Death_Explosions') || 'Huge_Explosion_Land',
    ...(armed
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
          Targeting_Max_Attack_Distance: RAID.stages[stage].reach ?? RAID.reach,
          Fire_Inaccuracy_Distance: 'Fighter, 14.0;Bomber, 14.0;Transport, 14.0',
          ...(stage === 1 ? ownBase(faction)?.gun : small)
        }
      : {
          SpaceBehavior: 'SPACE_OBSTACLE, DUMMY_ORBITAL_STRUCTURE, SELECTABLE, REVEAL, HIDE_WHEN_FOGGED, UNIT_AI, POWERED, SHIELDED, DAMAGE_TRACKING',
          Projectile_Types: '',
          Targeting_Max_Attack_Distance: 0
        })
  });
}

// How far a base's building reaches from its middle, for its marker.
export const reachOf = u => Math.max(u.hitA || 30, u.hitB || 30, u.hitC || 30) * 1.1;

// The types a raid's base is made of, for the side `faction`, and their models' names (loaded before the battle).
// (`first`: what its first phase is about, sflandsets.js)
export function baseTypes(faction, map, first = 'guns') {
  const [, generator, centre, around, small] = baseOf(faction);
  return {
    1: buildingType(firstOf(first, faction), 1, faction, map, first === 'guns'),
    2: buildingType(generator, 2, faction, map),
    3: buildingType(centre, 3, faction, map),
    [SMALL_GUN]: buildingType(small, SMALL_GUN, faction, map),
    around: around.map(n => db.type(n))
  };
}
export function baseModels(factions, map, first) {
  const names = new Set();
  for (const f of factions) {
    const B = baseTypes(f, map, first);
    for (const k of [1, 2, 3, SMALL_GUN]) if (B[k]) names.add(B[k].str('Space_Model_Name'));
    for (const t of B.around) names.add(landModelOf(t, map));
  }
  return [...names].filter(Boolean);
}

// What each side is told as stage `p` of the raid on `land` starts, and what it has to do (sfdeepstrike.js STAGES).
export function groundStage(land, p) {
  const { atk, def, down } = SETS[land?.first] || SETS.guns;
  if (p === 1) return { atk, def };
  if (p !== 2) return LATER[p];
  return { atk: { ...LATER[2].atk, sub: down[0] }, def: { ...LATER[2].def, sub: down[1] } };
}
const LATER = {
  2: {
    atk: { title: 'ATTACK THE SHIELD GENERATORS', goal: 'DESTROY THE SHIELD GENERATORS' },
    def: { title: 'DEFEND THE SHIELD GENERATORS', goal: 'PROTECT THE SHIELD GENERATORS' }
  },
  3: {
    atk: { title: 'DESTROY THE COMMAND CENTER', sub: 'THEIR SHIELD IS DOWN', goal: 'DESTROY THE COMMAND CENTER' },
    def: { title: 'DEFEND THE COMMAND CENTER', sub: 'WE LOST OUR SHIELD', goal: 'PROTECT THE COMMAND CENTER' }
  }
};
export const GROUND_TARGET = { name: 'COMMAND CENTER', alert: 'ENEMY REINFORCEMENTS ARE CLOSE', defAlert: 'OUR REINFORCEMENTS ARE CLOSE' };
const LABELS = { 2: 'SHIELD GENERATOR', 3: 'COMMAND CENTER' };

// ---- the ground and the base's places on it

// Lays the ground of `setup`'s raid under its battle, whose map is `map`, and chooses where the base stands. Every page of
// the battle, and the battle's own thread, does this for itself from the same set-up and gets the same. In Free Flight there
// is no base, only the ground and what the map has on it.
export async function layRaid(map, setup, maps = undefined) {
  const o = (setup.sfOptions ||= {});
  o.variant = 'ground';
  const free = setup.starfighterMode === 'free_flight';
  o.landMap = landMapFor(setup, map, maps);
  // (the battle's seed, or one of its own where it has none, which goes with the set-up to every page)
  o.landSeed ??= Number.isFinite(setup.seed) ? setup.seed >>> 0 : (Math.random() * 4294967296) >>> 0;
  setup.mapFile = o.landMap;
  setBeta(setup);
  // (where a mod's custom maps are, which a battle's own thread has not looked for yet)
  if (!o.landMap.startsWith('_')) await skirmishMaps().catch(() => null);
  const defender = o.attackerTeam === 1 ? 0 : 1,
    faction = setup.teamFactions?.[defender] || '';
  const first = free
    ? 'guns'
    : pickSet((o.raidSet ??= (globalThis.location && new URLSearchParams(location.search).get('dsfirst')) || ''), faction, o.landSeed);
  if (!free) o.raidSetNow = first;
  return layLand(map, o.landMap, loadMap, src => startTime(src, o), async land => {
    await preloadModels([...(free ? [] : [...baseModels([faction], land.source, first), ...storesOf(faction).flat().map(t => landModelOf(t, land.source))]), ...land.objects.filter(x => isThing(x.type)).map(x => landModelOf(x.type, land.source))]);
    if (land.made) {
      allThere(land.made, getModelData);
      await poseThings(land.made, getModelData);
    }
    if (free) (land.seed = o.landSeed), (land.free = true);
    else planBase(land, faction, defender === 0 ? -1 : 1, o.landSeed, first);
    await layWeather(land, map, o);
    // (a page has the clouds' shapes from the worker that makes its pictures)
    if (typeof document === 'undefined') readyClouds(land);
    standThings(land, getModelData);
    // (read meanwhile, all at once: the view asks for them one after the other)
    if (typeof document !== 'undefined') preloadModels(plainerFiles(land));
  }, defender === 0);
}

// What a base has lying about, of the props this game has: walls of sandbags, and crates and barrels.
function storesOf(faction) {
  const parked = ownBase(faction)?.parked;
  if (parked) return [[], parked.map(n => db.type(n)).filter(Boolean)];
  const like = (re, most) =>
    [...db.types.values()]
      .filter(t => isThing(t) && re.test(t.name))
      .sort((a, b) => (a.name < b.name ? -1 : 1))
      .slice(0, most);
  return [like(/^Prop_SandBag_Wall_\d+(_Medium)?$/i, 12), like(/^Prop_(Crate(0[1-9]|1\d|2[0-9])(_Wooden|_Parts)?|CIS_Barrel(_Cluster)?)$/i, 14)];
}
// Lays them out, by `rnd`: sandbags or crates round each gun, crates at the corners of the floors. land.stores: what to
// stand (sflandthings.js), and `from` where a cable to it comes from.
function layStores(land, rnd, faction) {
  const sized = (list, lo, hi) =>
      list.flatMap(type => {
        const box = landSolidOf(getModelData(landModelOf(type, land.source)))?.box,
          k = type.num('Scale_Factor', 1),
          size = box && [0, 1, 2].map(i => (box[i + 3] - box[i]) * k),
          wide = size && Math.max(size[0], size[1]);
        return size && wide >= lo && wide <= hi && (parked || size[2] < 22) ? [{ type, wide, across: size[0] < size[1] }] : [];
      }),
    [bags, crates] = storesOf(faction),
    parked = !!ownBase(faction)?.parked,
    walls = sized(bags, 14, 60),
    boxes = sized(crates, 4, parked ? 80 : 26),
    room = parked ? 44 : 4,
    any = list => list[Math.floor(rnd() * list.length)],
    out = [];
  let f = null;
  const
    // Whether what stands at `o` is half on a floor and half off it.
    half = o => {
      const on = land.deckAt(o.x, o.y);
      for (let k = 0; k < 12; k++) if (land.deckAt(o.x + Math.cos(k * 0.5236) * o.r, o.y + Math.sin(k * 0.5236) * o.r) !== on) return true;
      return false;
    },
    // (a heap, or with `along` a row that way; it is moved off the floor of `f` when any of it would stand half on it)
    heap = (x, y, n, from = null, along = null) => {
      const first = out.length;
      let a = along ?? rnd() * 6.28;
      const turn = parked ? rnd() * 360 : 0;
      if (parked) along = a;
      for (let i = 0, d = 0; i < n && boxes.length; i++) {
        const b = any(boxes);
        out.push({ type: b.type, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, turn: parked ? turn : rnd() * 360, from: i || parked ? null : from, drop: parked ? 5 : 0, r: b.wide / 2 + 3 });
        a += along === null ? 1.7 + rnd() : Math.PI;
        d = parked ? b.wide * 1.3 * Math.ceil((i + 1) / 2) : along === null || i < 2 ? b.wide * 0.75 + 7 : d + 14;
      }
      const all = out.slice(first),
        away = Math.atan2(y - f.y, x - f.x);
      for (let k = 0; k < 20 && all.some(half); k++) for (const o of all) (o.x += 8 * Math.cos(away)), (o.y += 8 * Math.sin(away));
    };
  for (f of land.footings) {
    const r = Math.max(f.hu, f.hv);
    if (f.kind === 'floor') {
      // (by its corners, where the floor still reaches)
      for (const [u, v] of [
        [1, 1],
        [-1, 1],
        [1, -1],
        [-1, -1]
      ]) {
        if (rnd() < (parked ? 0.65 : 0.3)) continue;
        const side = rnd() < 0.5,
          du = u * (side ? f.hu + room : f.hu * (0.45 + 0.35 * rnd())),
          dv = v * (side ? f.hv * (0.45 + 0.35 * rnd()) : f.hv + room);
        heap(f.x + f.c * du - f.s * dv, f.y + f.s * du + f.c * dv, 2 + Math.floor(rnd() * (parked ? 1.5 : 3)), null, Math.atan2(f.s, f.c) + (side ? Math.PI / 2 : 0));
      }
      continue;
    }
    const start = rnd() * 6.28,
      // (clear of its floor, if it has one)
      round = Math.max(1.16 * r + 24, f.slab ? Math.hypot(f.slab.S.nx, f.slab.S.ny) * SLAB * 0.4 + 16 : 0),
      way = (a, d = round) => [f.x + Math.cos(a) * d, f.y + Math.sin(a) * d];
    if (walls.length && gunsAt(land, f.stage)) {
      // (three parts of a ring, with a way in)
      const w = any(walls),
        n = Math.floor((4.6 * round) / (w.wide * 0.94));
      for (let i = 0; i < n; i++) {
        const a = start + (i * 4.6) / n,
          [x, y] = way(a);
        out.push({ type: any(walls.filter(q => Math.abs(q.wide - w.wide) < 4)).type, x, y, turn: (a * 180) / Math.PI + (w.across ? 90 : 0), from: null, r: w.wide / 2 + 2 });
      }
      const [x, y] = way(start - 0.75, round + 14);
      heap(x, y, 3, [f.x, f.y]);
    } else {
      if (!parked || rnd() < 0.5) heap(...way(start, round + 18), parked ? 2 : 3, gunsAt(land, f.stage) ? [f.x, f.y] : null);
      if (!parked) heap(...way(start + 2.4 + rnd()), 2);
    }
  }
  // (none in a building or a gun, its own or the next)
  const free = o => land.footings.every(f => Math.abs((o.x - f.x) * f.c + (o.y - f.y) * f.s) > f.hu + 2 || Math.abs((o.y - f.y) * f.c - (o.x - f.x) * f.s) > f.hv + 2);
  land.stores = out.filter(o => free(o) && !half(o));
}

// Where the base of the side `side` of the middle (-1 or 1) stands: land.plan, with its ground made level, and what only
// stands about it (land.base). `first`: what its first phase is about (sflandsets.js).
export function planBase(land, faction, side, seed, first = 'guns') {
  land.seed = seed >>> 0;
  land.first = first;
  let s = seed >>> 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const face = side > 0 ? Math.PI : 0,
    sites = { 1: [], 2: [], 3: [], [SMALL_GUN]: [] },
    placed = [],
    types = baseTypes(faction, land.source, first),
    // (either side of the middle, by the seed)
    way = rnd() < 0.5 ? -1 : 1;
  for (const stage of [3, 2, 1]) {
    const S = RAID.stages[stage];
    if (types[stage]) {
      const own = stage === 1 && first !== 'guns';
      sizeUp(
        types[stage],
        db.type(own ? firstOf(first, faction) : baseOf(faction)[stage - 1]),
        own ? S.wide : (ownBase(faction)?.wide?.[stage] ?? S.wide)
      );
    }
    if (stage === 1) land.lift = (SETS[first].lift || 0) * (types[1]?.num('Scale_Factor', 1) || 0);
    // (level for the whole of it, and for the shield's edge)
    const r = Math.max(S.level, spread(types[stage], land) + 60, stage === 3 ? domeOf(types[3], { x: 0, y: 0 }, 0).r + 40 : 0);
    const own = land.made?.sites[stage];
    for (const [u, v] of own || S.at) {
      // (a map of our own has places for them, each at the height it has there)
      const p = own ? { x: u, y: v } : siteNear(land, side * land.halfX * u, way * land.halfY * v, r * 1.3, placed, rnd);
      land.level(p.x, p.y, r, true, own ? land.heightAt(u, v) : null);
      sites[stage].push(p);
      placed.push(Object.assign(p, { r }));
    }
  }
  const at = sites[3][0];
  land.dome = domeOf(types[3], at, land.heightAt(at.x, at.y));
  // the rest of the base, which is only there to be seen (and flown into), round its command center
  const around = types.around;
  const stood = [];
  land.base = around.map((type, k) => {
    // (a map of our own has places for these too)
    const own = land.opts.around?.[k % land.opts.around.length];
    if (own) return { type, x: own[0], y: own[1], z: land.heightAt(...own), heading: face };
    // (where the ground is nearest the center's own height, which it is brought to; or further out, at its own height:
    // on one brought up a long way it would stand on a knob)
    const r = Math.max(150, spread(type, land, true) + 60),
      middle = placed[0].r;
    let x = 0,
      y = 0,
      to = null,
      least = Infinity;
    for (let n = 0; n < 60; n++) {
      const near = n < 30,
        a = face + Math.PI + (k - (around.length - 1) / 2) * 1.1 + (rnd() - 0.5) * 1.4,
        d = near ? land.dome.r + Math.max(230, r + 60) + rnd() * 120 : middle * 1.35 + r + 20 + rnd() * 260,
        px = at.x + Math.cos(a) * d,
        py = at.y + Math.sin(a) * d;
      let bad = 0.5 * roughness(land, px, py, r * 1.5) + (near ? Math.abs(land.heightAt(px, py) - land.dome.z) : 15);
      for (const p of stood) bad += Math.max(0, p.r + r - Math.hypot(px - p.x, py - p.y));
      for (const p of placed) if (p !== at) bad += Math.max(0, p.r * 1.35 + r - Math.hypot(px - p.x, py - p.y));
      if (bad < least) (least = bad), (x = px), (y = py), (to = near ? land.dome.z : null);
    }
    const set = land.made?.sites.around[k];
    if (set) [x, y, to] = [...set, land.dome.z];
    land.level(x, y, r, true, to);
    stood.push({ x, y, r });
    return { type, x, y, z: land.heightAt(x, y), heading: face };
  });
  if (types[SMALL_GUN]) {
    sizeUp(types[SMALL_GUN], db.type(baseOf(faction)[SMALL_GUN]), RAID.stages[SMALL_GUN].wide);
    sites[SMALL_GUN] = smallSites(land, sites, placed, stood, face);
  }
  land.plan = { base: at, face, sites };
  // (none stands on bare grass or a clean slope: a floor of slabs under each building, sflandfloor.js, on worn ground)
  land.footings = [];
  const look = ownBase(faction)?.floor,
    grown = !!ownBase(faction)?.grown; // (a living side lays no slabs, and has no crates or cables)
  const under = (type, x, y, kind, stage = 0) => {
    const shape = type && landSolidOf(getModelData(type.str('Space_Model_Name') || landModelOf(type, land.source))),
      k = type?.num('Scale_Factor', 1),
      c = Math.cos(face) * k,
      s = Math.sin(face) * k;
    if (!shape || land.city) return;
    const m = [-s, c, 0, 0, -c, -s, 0, 0, 0, 0, k, 0, x, y, 0, 1],
      foot = footBox(shape, m);
    if (!foot) return;
    if (grown) kind = 'worn';
    const o = { ...foot, shape, m, kind, stage, sunk: stage ? sunk(faction, stage) : 0 };
    // (none on a street, or on concrete the map has already)
    if (look?.color) o.look = look;
    if (look?.all || (kind === 'floor' && !look?.none?.includes(stage) && !land.beyond?.made(land.grid.cellAt(x, y)))) o.slab = slabUnder(o);
    land.footings.push(o);
  };
  for (const stage of [1, 2, 3, SMALL_GUN])
    for (const p of sites[stage]) under(types[stage], p.x, p.y, gunsAt(land, stage) ? 'worn' : 'floor', stage);
  for (const b of land.base) under(b.type, b.x, b.y, /vehicle/i.test(b.type.tag) ? 'worn' : 'floor');
  land.deckAt = decksOf(land.footings);
  for (const b of land.base) b.z = land.groundAt(b.x, b.y);
  if (grown) land.stores = [];
  else layStores(land, rnd, faction);
  // (each building to destroy, on every page: its place, its state (`alt`, one of its models: 0 new, 3 a wreck) and
  // whether it is gone: tendBase)
  land.standing = [1, 2, 3, SMALL_GUN].flatMap(stage =>
    types[stage]
      ? sites[stage].map(p => ({
          stage,
          faction,
          type: types[stage],
          land: db.type(stage === 1 ? firstOf(first, faction) : baseOf(faction)[stage === SMALL_GUN ? stage : stage - 1]),
          x: p.x,
          y: p.y,
          z: standAt(land, p.x, p.y, faction, stage),
          heading: face,
          unit: null,
          alt: 0,
          gone: false,
          missed: 0
        }))
      : []
  );
}

// Keeps up with the raid's buildings in `world`, on the battle's own thread and on every page of it: each looks as
// damaged as it is, and is solid as it looks, and a destroyed one's wreck stays.
export function tendBase(world) {
  const land = world.sfLand;
  if (land?.traffic) land.traffic.now = world.time;
  if (!land?.standing) return;
  for (const s of land.standing) {
    if (s.gone) continue;
    if (!s.unit) {
      s.unit = world.units.find(u => u.sfGround === s.stage && !u.dead && Math.abs(u.x - s.x) + Math.abs(u.y - s.y) < 20) || null;
      if (s.unit) (land.raid ||= []).includes(s.unit) || land.raid.push(s.unit);
      // (a page that joins late never sees one that went before)
      else if (world.units.some(u => u.isFighter) && ++s.missed > 20) s.gone = true;
    }
    const u = s.unit,
      model = getModelData(s.type.str('Space_Model_Name'));
    if (u?.dead) s.gone = true;
    else if (u && gunsAt(land, s.stage)) gunStep(world, u);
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
    // (nor have some mods' buildings, nor any prop: those lie broken where they stood, sunk a little and aslant: `wreck`, as it is drawn too)
    const falls = s.gone && !made && land.things && fallOf(land, s);
    if (falls) {
      const shape = landSolidOf(model),
        k = s.type.num('Scale_Factor', 1),
        way = s.x + s.y > 0 ? 1 : -1,
        [tilt, deep] = falls;
      land.things.put({ type: s.land, name: s.land.name, x: s.x, y: s.y, z: s.z - (shape?.box?.[5] || 0) * k * deep, rot: [tilt * 0.6 * way, tilt * 0.8 * way, (s.heading * 180) / Math.PI + 3], scale: k }, shape);
      s.wreck = land.things.solid.at(-1).m;
    }
    if (s.gone && made) land.things?.put({ type: s.land, name: s.land.name, x: s.x, y: s.y, z: s.z, rot: [0, 0, (s.heading * 180) / Math.PI], scale: s.type.num('Scale_Factor', 1) }, landSolidOf(model, shows));
  }
  // the shield falls with the last of its generators, and nothing hurts what it covers before then
  const D = land.dome,
    centre = land.standing.find(s => s.stage === 3);
  D.left = land.standing.filter(s => s.stage === 2 && !s.gone).length;
  D.up = D.left > 0 && !centre?.gone;
  if (centre?.unit && !world.netCopy) centre.unit.invulnerable = D.up;
}

// Makes raid building `type` `wide` units across, if the game's own (`land`) is smaller; any mod's, however it is scaled.
function sizeUp(type, land, wide) {
  const box = landSolidOf(getModelData(type.str('Space_Model_Name')))?.box,
    scale = land.num('Scale_Factor', 1),
    // (a slim tower goes by its height)
    is = box ? Math.max(box[3] - box[0], box[4] - box[1], box[5]) * scale : 0;
  type.props.set('scale_factor', [String(is > 0 ? scale * Math.max(1, Math.min(4, wide / is)) : scale)]);
  // (numbers are read once: in a second raid on this page it would still have its last one's size)
  type._num = type._raw = undefined;
  // (a command center no larger than the largest shield there may be over it)
  const { most } = RAID.dome,
    r = wide ? 0 : domeOf(type, { x: 0, y: 0 }, 0).r;
  if (r > most) type.props.set('scale_factor', [String((scale * most) / r)]);
  // (numbers are read once)
  type._num = type._raw = undefined;
}

const sunk = (faction, stage) => ownBase(faction)?.sink?.[stage] || 0;
// How high a stage's building at (x, y) stands: on its floor, or let into the ground to hide the one its model has.
// (or raised, where its model's middle is its origin)
const standAt = (land, x, y, faction, stage) =>
  stage === 1 && land.lift
    ? land.groundAt(x, y) + land.lift
    : sunk(faction, stage)
      ? land.heightAt(x, y) - sunk(faction, stage)
      : land.groundAt(x, y);

// How far building `type` reaches over the ground from its middle: its foot, or with `whole` nearly all of it.
function spread(type, land, whole = false) {
  const shape = type && landSolidOf(getModelData(type.str('Space_Model_Name') || landModelOf(type, land.source)));
  // (a walker's legs stand closer than its knees)
  return shape ? Math.max(footOf(shape).wide, whole ? Math.min(wholeOf(shape), footOf(shape).wide * 1.4) : 0) * type.num('Scale_Factor', 1) : 0;
}

// The shield over command center `type` at `at`: a ball about its foot, clear of the whole of it. `up` while any of the
// `of` generators stand, `left` of them.
function domeOf(type, at, z) {
  const shape = type && landSolidOf(getModelData(type.str('Space_Model_Name'))),
    b = shape?.box || [-100, -100, 0, 100, 100, 60],
    k = type ? type.num('Scale_Factor', 1) : 1,
    // (one stray piece of a model is no reason for a shield twice the size)
    far = Math.min(Math.hypot(Math.max(-b[0], b[3]), Math.max(-b[1], b[4]), Math.max(0, b[5])), shape ? wholeOf(shape) * 1.2 : Infinity) * k;
  return { x: at.x, y: at.y, z, r: Math.max(RAID.dome.least, far * RAID.dome.room), up: true, left: RAID.stages[2].at.length, of: RAID.stages[2].at.length };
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

// The height ground of `r` at (x, y) is made level at, by the buildings' ground (`all`) it is next to: null where none is near.
function levelBy(land, x, y, r, all) {
  // (between two buildings' ground of different heights it takes that of the one whose slope is most under it)
  let to = null,
    most = 1.35;
  for (const q of all) {
    const far = Math.max(0, Math.hypot(q.x - x, q.y - y) - r) / q.r;
    if (far < most) (most = far), (to = land.heightAt(q.x, q.y));
  }
  return to;
}
// Whether ground of `r` at (x, y), at the height it would take, has some of another building's under it that is lower or higher.
function torn(land, x, y, r, all) {
  const to = levelBy(land, x, y, r, all);
  return to !== null && all.some(q => Math.hypot(q.x - x, q.y - y) < q.r * 1.35 + r && Math.abs(land.heightAt(q.x, q.y) - to) > 3);
}
// Where the small guns stand: spaced evenly round each generator, round the command center's shield and, where the base
// has no large guns, round each of phase 1's four, each on the most
// level, dry place near there that is clear of all else (`placed`, `stood`). Each one's ground is made level.
function smallSites(land, sites, placed, stood, face) {
  const S = RAID.stages[SMALL_GUN],
    out = [];
  for (const [p, round, each] of [
    ...sites[2].map(p => [p, S.round, S.each]),
    ...sites[3].map(p => [p, land.dome.r + S.off, S.each]),
    ...(gunsAt(land, 1) ? [] : sites[1].map(p => [p, S.by, S.first]))
  ])
    for (let k = 0; k < each; k++) {
      let best = null,
        least = Infinity,
        clear = null,
        fair = Infinity;
      for (let n = 0; n < 77; n++) {
        const turn = ((n % 11) - 5) * 0.09,
          more = Math.floor(n / 11) * 30,
          a = face + ((k + 0.5) * 2 * Math.PI) / each + turn,
          x = p.x + Math.cos(a) * (round + more),
          y = p.y + Math.sin(a) * (round + more);
        let bad = roughness(land, x, y, S.level * 1.3) + 12 * Math.abs(turn) + more * 0.05;
        if (Math.abs(x) > land.halfX - 200 || Math.abs(y) > land.halfY - 200) bad += 400;
        if (land.city) bad += 3 * Math.max(0, S.level + 40 - land.city.room(x, y));
        for (const q of placed) if (q !== p) bad += Math.max(0, q.r + 2 * S.level - Math.hypot(q.x - x, q.y - y));
        for (const q of stood) bad += Math.max(0, q.r + 1.5 * S.level - Math.hypot(q.x - x, q.y - y));
        for (const q of out) bad += Math.max(0, 4 * S.level - Math.hypot(q.x - x, q.y - y));
        if (bad < least) (least = bad), (best = { x, y, r: S.level });
        if (bad < fair && !torn(land, x, y, S.level, [...placed, ...stood])) (fair = bad), (clear = { x, y, r: S.level });
      }
      // (not where the ground under it would be part one building's and part another's: its floor hung over the step)
      if (torn(land, best.x, best.y, S.level, [...placed, ...stood])) best = clear || best;
      const to = levelBy(land, best.x, best.y, S.level, [...placed, ...stood]);
      land.level(best.x, best.y, S.level, true, to);
      out.push(best);
    }
  return out;
}

// The most level, dry place about (x, y) for a building needing `r` of it, well away from those already `placed`.
function siteNear(land, x, y, r, placed, rnd) {
  // (a map of our own has places for them)
  if (land.opts.sites) return { x: land.opts.sites[placed.length][0], y: land.opts.sites[placed.length][1] };
  let best = null,
    least = Infinity;
  for (let k = 0; k < 90; k++) {
    const px = x + (rnd() - 0.5) * 2 * RAID.about * land.halfX,
      py = y + (rnd() - 0.5) * 2 * RAID.about * land.halfY;
    let bad = roughness(land, px, py, r);
    // (nor on the top of a hill, which would be cut to a stand for it)
    let about = 0;
    for (let a = 0; a < 8; a++) about += land.heightAt(px + Math.cos((a * Math.PI) / 4) * r * 2, py + Math.sin((a * Math.PI) / 4) * r * 2) / 8;
    bad += 0.7 * Math.max(0, land.heightAt(px, py) - about);
    // (in a city, on a square or a wide street)
    if (land.city) bad += 3 * Math.max(0, r + 60 - land.city.room(px, py));
    for (const p of placed) bad += Math.max(0, RAID.apart - Math.hypot(p.x - px, p.y - py));
    if (bad < least) {
      least = bad;
      best = { x: px, y: py };
    }
  }
  return best;
}

export const landRaidMethods = {
  // ---- the base

  setupGround(st) {
    const land = this.world.sfLand,
      B = baseTypes(st.team.factionName || '', land.source, land.first),
      { base: at, face, sites } = land.plan,
      tough = raidFor(RAID.tough, this.otherTeam(st), st) ?? 1;
    st.base = at;
    st.ground = { 1: [], 2: [], 3: [], [SMALL_GUN]: [] };
    for (const stage of [3, 2, 1, SMALL_GUN])
      for (const p of sites[stage]) {
        const u = B[stage] && this.world.spawn(B[stage], st.owner, p.x, p.y, face);
        if (!u || u.isSquad) continue;
        u.z = standAt(land, p.x, p.y, st.team.factionName, stage);
        u.noGarrison = true;
        u.sfRole = 'ground';
        u.sfGround = stage;
        u.sfNoHp = true;
        u.hpDies = false;
        u.maxSpeed = u.turnRate = 0;
        u.maxHealth = u.health = RAID.stages[stage].hull * (stage === SMALL_GUN ? 1 : tough);
        u.maxShield = u.shield = 0;
        if (ownBase(st.team.factionName)?.power === false) u.energy = null;
        // (solid as it is drawn)
        u._shape = landSolidOf(getModelData(B[stage].str('Space_Model_Name')));
        u.syncObj?.();
        st.ground[stage].push(u);
      }
    land.raid = [1, 2, 3, SMALL_GUN].flatMap(k => st.ground[k]);
    st.target = st.ground[3][0] || null;
    this.holdGround(st);
    tendBase(this.world);
  },

  // A building that is not this stage's yet cannot be destroyed, and the defenders come in behind this stage's.
  holdGround(st) {
    const land = this.world.sfLand,
      side = sideOf(this.world, st.index),
      now = this.groundShips(st);
    for (const stage of [1, 2, 3]) for (const u of st.ground[stage]) u.sfHullFloor = stage > this.dsPhase && stage < 3 ? 0.85 : stage === 3 ? 0.002 : 0;
    if (!now.length) return;
    const x = now.reduce((s, u) => s + u.x, 0) / now.length,
      y = now.reduce((s, u) => s + u.y, 0) / now.length;
    st.stageAnchor = { x: side * land.halfX, y: y * 0.5, heading: st.anchor.heading };
    st.midAnchor = { ...st.midAnchor, x: x + side * 900, y };
  },

  // A torpedo of strike bomber `u` at (x, y, z), sent at the raid's building `t`: some, more the easier the battle, come
  // down in the ground beside it. The way such a one goes, or null.
  strikeWide(u, t, x, y, z) {
    const land = this.world.sfLand,
      miss = land && u.sfLoad > 0 && t.sfGround ? skillOf(this.world, u).strikeMiss : 0;
    if (!(miss > 0) || simRandom() >= miss) return null;
    const a = Math.atan2(t.y - y, t.x - x) + (simRandom() < 0.5 ? -1 : 1) * (Math.PI / 2),
      r = (t.hitRadius || 100) + 40 + simRandom() * 100,
      gx = t.x + Math.cos(a) * r,
      gy = t.y + Math.sin(a) * r;
    return { x: gx - x, y: gy - y, z: land.heightAt(gx, gy) - z };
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
      label: foe ? LABELS[u.sfGround] || (SETS[this.world.sfLand.first] || SETS.guns).mark : 'PROTECT',
      color: foe ? '#ff6a48' : '#7dff9c',
      big: true,
      half: reachOf(u),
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
  // (`from`: over one of the edges beside that, this far from the building, when its own edge is further)
  landLaunch(st, from = 0) {
    const w = this.world,
      land = w.sfLand,
      side = sideOf(w, st.index),
      now = this.deepStrikeShips(),
      base = this.deepStrikeSides().def?.base || { x: 0, y: 0 };
    return this.safestPoint(st, k => {
      // (toward one of this stage's buildings)
      const to = now.length ? now[Math.floor(simRandom() * now.length)] : base;
      if (from && Math.abs(side * land.halfX - to.x) > from) {
        const y = ((Math.abs(to.y) > 400 ? to.y : simRandom() - 0.5) < 0 ? -1 : 1) * land.halfY,
          x = to.x + side * Math.sqrt(Math.max(0, from * from - (y - to.y) ** 2)) + (simRandom() * 2 - 1) * 500,
          heading = Math.atan2(to.y - y, to.x - x);
        return { x, y, z: this.clearHeight(x, y, heading), heading };
      }
      const x = side * land.halfX,
        y = clamp(to.y * 0.6 + (simRandom() * 2 - 1) * land.halfY * (RAID.along + k * 0.03), 400 - land.halfY, land.halfY - 400),
        heading = Math.atan2(to.y - y, to.x - x);
      return { x, y, z: this.clearHeight(x, y, heading), heading };
    });
  },

  // Where the squadron of pilot `player` comes in: over their side's edge like the others', but every time somewhere else.
  pilotLaunch(st, player) {
    const land = this.world.sfLand,
      side = st.index === 0 ? -1 : 1,
      now = this.deepStrikeShips(),
      base = this.deepStrikeSides().def?.base || { x: 0, y: 0 },
      guns = this.world.units.filter(u => !u.dead && u.isStructure && u.player?.team !== st.team && u.attackRange > 0);
    const at = RAID.places.map((p, i) => {
      const x = side * land.halfX,
        y = (p + (simRandom() * 2 - 1) * RAID.stray) * land.halfY,
        // (at the building nearest it of those the battle is about now)
        to = now.reduce((a, b) => (!a || Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a), null) || base,
        heading = Math.atan2(to.y - y, to.x - x);
      return { i, x, y, heading, shot: guns.some(g => Math.hypot(g.x - x, g.y - y) < g.attackRange + RAID.clear) };
    });
    return this.elsewhere(st, player, at, p => this.clearHeight(p.x, p.y, p.heading));
  },

  // One of the places `at` ({ i, x, y, heading, shot }) for pilot `player`: by chance, but never the one they had last, none
  // that is `shot` at or far up over a hill while there are others, and the safest of what is left. `heightOf(p)`: how high
  // a squadron comes in there.
  elsewhere(st, player, at, heightOf) {
    const last = (this.cameIn ||= new Map()),
      from = last.get(player?.id);
    if (at.length > 1) at = at.filter(p => p.i !== from);
    for (let k = at.length - 1; k > 0; k--) {
      const j = Math.floor(simRandom() * (k + 1));
      [at[k], at[j]] = [at[j], at[k]];
    }
    for (const p of at) p.z = heightOf(p);
    const low = Math.min(...at.map(p => p.z)),
      bad = p => (p.shot ? 2 : 0) + (p.z > low + RAID.over ? 1 : 0),
      least = Math.min(...at.map(bad)),
      good = at.filter(p => bad(p) === least),
      p = this.safestPoint(st, k => good[k % good.length], good.length);
    last.set(player?.id, p.i);
    return { x: p.x, y: p.y, z: p.z, heading: p.heading };
  },

  // A height clear of the ground and of all that stands on it, for a whole squadron, from where it starts on its way in
  // over (x, y) to well past there.
  clearHeight(x, y, heading) {
    const land = this.world.sfLand,
      c = Math.cos(heading),
      s = Math.sin(heading);
    let z = -Infinity;
    for (let d = -600; d <= 1500; d += 100) z = Math.max(z, land.floorAt(x + c * d, y + s * d));
    // (from a to b nothing is met, and no treetop comes within a craft's wing of it either)
    const free = (ax, ay, az, bx, by, bz) => {
      if (land.hit(ax, ay, az, bx, by, bz) >= 0) return false;
      const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 120),
        at = (a, b, k) => a + ((b - a) * k) / n;
      for (let k = 0; k < n && land.things; k++) if (land.things.crowds(at(ax, bx, k), at(ay, by, k), at(az, bz, k), at(ax, bx, k + 1), at(ay, by, k + 1), at(az, bz, k + 1), 30, 16)) return false;
      return true;
    };
    const open = h => [-110, -55, 0, 55, 110].every(o => free(x - c * 600 - s * o, y - s * 600 + c * o, h, x + c * 1500 - s * o, y + s * 1500 + c * o, h));
    // (some maps have spires far higher than their hills)
    // (and the dive to there, at a craft's usual pace: a map's plants and arches hang out over open ground)
    const way = [0, 0.3, 0.6, 0.9, 1.2, 1.6, 2, 2.5, RAID.drop.free].map(s => ({ d: 130 * (RAID.inside - s) - RAID.drop.back * (s / RAID.drop.secs) ** 3, up: diveHigh(s) })),
      drops = h => [-55, 0, 55].every(o => way.every((b, i) => !i || free(x + c * way[i - 1].d - s * o, y + s * way[i - 1].d + c * o, h + way[i - 1].up, x + c * b.d - s * o, y + s * b.d + c * o, h + b.up)));
    for (let k = 0; k < 40 && ![-15, 0, 15].every(o => open(z + o) && drops(z + o)); k++) z += 45;
    return z;
  },

  // The wingmen among the craft that have just `moved` keep their places beside their pilot, after flying in with them, and
  // are let go of over a second (peelOff).
  keepPlaces(moved) {
    for (const u of moved) {
      const st = u.fstate,
        p = st?.peel,
        lead = u.squad?.fighters[0];
      if (st?.lean && st.leanAt === this.world.time && !u.dead) {
        u.roll = (u.roll || 0) + (st.leanOn = st.lean); // (a wingman in formation: sfflight.js)
        u.syncObj?.();
      }
      // (out of hyperspace, some come in a moment after their pilot)
      if (lead === u && lead.player?.human && u.world.time - (u.hyperEnd ?? -9) < 2) for (const f of u.squad.fighters) placeRider(f, u);
      if (!p || u.dead || u.hyper || !lead || lead.dead || lead === u || (lead.hyper && this.world.sfLand)) continue;
      const t = clamp(this.world.time - p.at, 0, 1),
        k = 1 - t * t * (3 - 2 * t);
      if (k <= 0) continue;
      holdBeside(p, u, lead, k);
      u.syncObj?.();
    }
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
      // how far back along its way the edge is
      const out = (at, half, v) => (Math.abs(v) < 0.05 ? Infinity : Math.max(0, (half + at * Math.sign(v)) / Math.abs(v)));
      ahead = Math.max(ahead, Math.min(4000, out(h.tx, land.halfX, c), out(h.ty, land.halfY, s)));
    });
    // (so that the foremost of them starts outside it too)
    const pilot = own && this.playerState?.get(lead.player?.id),
      ride = own ? (pilot?.flewIn ? RAID.own.again : RAID.own.first) : RAID.inside + Math.max(RAID.outside, (ahead + 20) / fly);
    if (pilot) pilot.flewIn = true;
    for (const u of crew) {
      const h = u.hyper;
      h.fly = fly;
      h.from = h.f = FRAMES - ride * FPS;
      h.h = heading;
      h.tx += c * fly * RAID.inside;
      h.ty += s * fly * RAID.inside;
      h.z = u.z;
      divePlace(u, h);
      h.dark = 0;
      if (u.spawnProtectUntil) u.spawnProtectUntil += ride - FLY_IN;
      u.syncObj?.();
    }
    if (e.isSquad) e.hyper += ride - FRAMES / FPS;
  }
};

// How high over its battle height a craft is, `left` seconds before it is down.
export const diveHigh = left => RAID.drop.high * (left / RAID.drop.secs) ** 3;
const _hand = {};
// Puts craft `u` where its dive `h` has it: steep and fast at first, level at its own speed at the end. How long that still
// takes (seconds).
export function divePlace(u, h) {
  const D = RAID.drop,
    left = Math.max(0, FRAMES - h.f) / FPS,
    back = h.fly * left + D.back * (left / D.secs) ** 3;
  u.x = h.tx - Math.cos(h.h) * back;
  u.y = h.ty - Math.sin(h.h) * back;
  u.z = h.z + diveHigh(left);
  let on = h.fly + (3 * D.back * left * left) / D.secs ** 3,
    down = (3 * D.high * left * left) / D.secs ** 3;
  u.heading = h.h;
  u.roll = 0;
  // (each in its own way: sflandhand.js)
  const hand = handOf(u, h);
  if (hand) {
    const w = handAt(hand, (h.f - FRAMES) / FPS, _hand),
      c = Math.cos(h.h),
      s = Math.sin(h.h);
    u.x += c * w.x - s * w.y;
    u.y += s * w.x + c * w.y;
    u.z += w.z;
    on += w.vx;
    down -= w.vz;
    u.heading += Math.atan2(w.vy, on);
    u.roll = w.roll;
  }
  u.pitch = -Math.atan2(down, on);
  u.speed = h.fly + (hand ? _hand.vx : 0);
  return left;
}

// The jump `h` of craft `u` on a page that is only told where it is (sfnetclient.js): the same dive, or flight away, from
// the place and the frame `f` of the news.
export function flyAsTold(u, h, s, f) {
  const left = Math.max(0, FRAMES - f) / FPS,
    hand = h.out ? null : handOf(u, h),
    // (the news has it where its own hand has put it)
    own = hand && handAt(hand, -left, _hand);
  // (which comes in quarters: it goes by the same numbers until those are truly others, or it would tremble)
  const fly = Math.max(60, (s.v || 0) - (own?.vx || 0)),
    z = s.z - diveHigh(left) - (own?.z || 0);
  if (!(Math.abs(fly - h.fly) < 0.3)) h.fly = fly;
  h.dark = 0; // (else its hull is drawn black, as in a regular battle's jump)
  if (h.out) {
    h.climb ??= s.p || 0;
    return;
  }
  if (!(Math.abs(z - h.z) < 0.2)) h.z = z;
}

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
  const left = divePlace(u, h);
  if (left <= 0) {
    // (it flies on for what is left of the step, or it would stand still for a moment as it became its pilot's)
    const on = (h.fly * (h.f - FRAMES)) / FPS;
    u.x += Math.cos(h.h) * on;
    u.y += Math.sin(h.h) * on;
  }
  u.syncObj();
  if (left > 0) return;
  if (h.slot && u.fstate) {
    u.fstate.formOff = { x: h.slot.x, y: h.slot.y, z: h.slot.z };
    u.fstate.peel = { ...h.slot, at: world.time + h.slot.wait, way: h.h };
  }
  u.hyper = null;
  u.hyperEnd = world.time - (h.f - FRAMES) / FPS;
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
    u.fstate.formFrom = world.time; // (sfflight.js: the weave of its formation comes on little by little)
    return null;
  }
  return { place: p, keep: t < 0, ease: t < 0 ? 1 : 0.3 + (0.7 * t) / RAID.peel };
}

// Craft `u` of a pilot's squadron, heading for `g`, goes round its pilot's craft `lead` and not through it on its way from
// a place ahead of them to one behind: aside, the harder the nearer it is, and always to the side it was making for as it
// came near (one that crosses their nose would otherwise be sent back and forth from one step to the next).
const ROOM = 85;
export function roomBeside(u, lead, g) {
  const dx = u.x - lead.x,
    dy = u.y - lead.y,
    dz = (u.z || 0) - (lead.z || 0),
    d = Math.hypot(dx, dy, dz),
    st = u.fstate;
  if (d >= ROOM) {
    if (st) st.passSide = 0;
    return;
  }
  const c = Math.cos(lead.heading),
    s = Math.sin(lead.heading),
    b = dy * c - dx * s + 0.5 * u.speed * Math.sin(u.heading - lead.heading),
    way = st?.passSide || (Math.abs(b) > 2 ? Math.sign(b) : u.id % 2 ? 1 : -1),
    side = way * (1 - d / ROOM) * 420;
  if (st) st.passSide = way;
  g.x -= s * side;
  g.y += c * side;
  g.z += (dz < 0 ? -0.2 : 0.3) * Math.abs(side);
}

// How far a way in at `f` is drawn, `dt` seconds after the picture that had it at `was` (null at first): on evenly with
// the picture, and never more than a step and a half behind the battle, which only moves it 30 times a second.
export const drawnTo = (was, f, dt) => clamp((was ?? f - 1) + dt * FPS, f - 1.5, f);

// What a page shows of another pilot's craft that comes in. Their way in starts over the battle, where a craft would be there all
// at once: a small cloud forms first, the craft is in it, and it tears as they come out. (One that starts far outside needs none.)
const FORMS = 0.25;
export class Arrivals {
  constructor() {
    this.of = new WeakMap();
  }
  // How much cloud is round `u` at `time`, 0 to 1, and whether the craft is `unseen` as yet; null with nothing to show, and for
  // those who fly with `lead`, the craft of this page's pilot: they come in together (on a joined page a little after them).
  look(u, time, lead) {
    const sight = lead && u.squad === lead.squad ? null : arrivalSight(u, time);
    if (!sight) return null;
    let a = this.of.get(u);
    if (!a || sight.held || time - a.last > 0.5) this.of.set(u, (a = { at: time, far: (FRAMES - u.hyper.f) / FPS > RAID.own.first + 0.15 }));
    a.last = time;
    if (a.far) return null;
    const age = sight.held ? 0 : time - a.at;
    return { cloud: sight.cloud * Math.min(1, age / FORMS), unseen: age < FORMS };
  }
}

// What a pilot sees of their craft `lead` coming in: `held` while it waits to start (black), then `cloud`, how much of it
// is in front of everything, 0 to 1. Null at any other time. `f` is how far its way in is, as it is drawn (drawnTo).
export function arrivalSight(lead, time, f = lead?.hyper?.f) {
  const h = lead && !lead.dead && lead.hyper;
  if (!h?.fly || h.out) return null;
  const { out, clear } = RAID.own,
    k = clamp(((FRAMES - f) / FPS - clear) / (out - clear), 0, 1);
  return { held: h.holdUntil > time, cloud: k * k * (3 - 2 * k) };
}
