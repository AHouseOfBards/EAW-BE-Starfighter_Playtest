// The key systems of a Deep Strike target whose mod lets none of its hardpoints be shot away (all of Humanity's
// Retaliation's, and living ships): some of its own are opened for the raid, so that its second phase has something to
// destroy. A target with two or more systems that can be destroyed keeps those (sfdeepstrike.js markSystems).
import { meshHitNormal, meshSet, solidOf } from './collmesh.js';
import { craftEngines } from './sfengines.js';
import { MATCH } from './sfshipguns.js';
import { SF_SOURCES, sfSource } from './sffactions.js';
import { db } from '../gamedata.js';
import { BufferAttribute, BufferGeometry, Mesh, ShaderMaterial, Vector3 } from '../../vendor/three/build/three.module.js';

// The kinds of hardpoint a raid's words mean by a key system, one of each first. A living ship's dovin basal, which is
// its engine and its shield, is a WEAPON_SPECIAL.
const KINDS = [/ENGINE/i, /SHIELD_GENERATOR/i, /FIGHTER_BAY|HANGAR/i, /WEAPON_SPECIAL/i];
// At most this many, and its largest guns make up the number where there are fewer than the second.
const MOST = 4,
  LEAST = 3;
// No two nearer each other than this share of the hull's length, and none further out than this: a raid flies from one to
// the next, and a station's arms can be kilometres long.
const APART = 0.15,
  CLOSE = 0.1,
  REACH = 1500;
// How tough one is: a Flagship's are made tougher still, as any Flagship's systems are. A Starbase's are as the base game's.
const HEALTH = { capital: MATCH.hardpoint.flagship, station: 1450 };
// A place in the model that is deeper in the hull than this is marked on the plating over it.
const DEEP = 20,
  LIFT = 6;
// Guns this near one that is destroyed are of the same battery (the four hardpoints of a twin MAC, say) and go with it.
const BATTERY = 140;
const batteries = new WeakMap();

// How large one goes up.
const BLAST = 170;

const unit = v => Math.max(0, Math.min(1, v));
const kindOf = h => String(h.kind || h.def?.name || '');
const between = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z),
  gap = (a, b) => between(a.local, b.local);

// What a pilot is told a system is (its mark, and the part of a ship a target lock is on). First by its kind, which every
// mod gives in the engine's own words, then for a gun by its name and by what it fires: a mod's own guns have names of
// their own, and no name is given that the mod does not use itself. (starfighter-names.md lists them.)
const PART_NAMES = [
    [/ENGINE/i, 'ENGINES'],
    [/SHIELD_GENERATOR/i, 'SHIELDS'],
    [/FIGHTER_BAY|HANGAR/i, 'HANGAR'],
    [/GRAVITY_WELL/i, 'GRAVITY WELL'],
    [/TRACTOR_BEAM/i, 'TRACTOR BEAM']
  ],
  GUN_NAMES = [
    [/DOVIN|BASAL/i, 'DOVIN BASAL'],
    [/SHIELD_LEECH/i, 'SHIELD LEECH'],
    [/COMM_ARRAY|COMMS|COMMUNICATION/i, 'COMMS ARRAY'],
    [/(^|_)MAC(?=_|$|\d)/i, 'MAC'],
    [/PLASMA_LANCE|PROJECTOR|_BFG/i, 'ENERGY PROJECTOR'],
    [/SUPER_?LASER|(^|_)AXIAL/i, 'SUPERLASER'],
    [/TORP/i, 'TORPEDOES'],
    [/MISSILE|ROCKET|ARCHER|SHIVA|CONC/i, 'MISSILES'],
    [/PLASMA/i, 'PLASMA CANNON'],
    [/MEGAMASER/i, 'MEGAMASER'],
    [/(^|_)ION(?=_|CANNON|$)/i, 'ION CANNON'],
    [/MASS_?DRIVER|RAILGUN/i, 'MASS DRIVER'],
    [/TURBO|(^|_)TL(?=_|$)/i, 'TURBOLASER'],
    [/LASER|(^|_)LC(?=_|$)/i, 'LASER CANNON'],
    [/MAIN_CANNON/i, 'MAIN CANNON']
  ];
export function systemName(h) {
  const kind = kindOf(h);
  const part = PART_NAMES.find(([re]) => re.test(kind));
  if (part) return part[1];
  // (a gun's own name first: a mod's shots can be named after another's. Its kind last: it is only the engine's nearest)
  for (const said of [h.def?.name, h.proj?.name, kind]) {
    const gun = GUN_NAMES.find(([re]) => re.test(said || ''));
    if (gun) return gun[1];
  }
  // (what is no gun and no system is plating: a mod's own piece of the hull)
  return /WEAPON/i.test(kind) ? 'GUN' : /(^|_)BRIDGE(?=_|$|\d)/i.test(h.def?.name || '') ? 'BRIDGE' : 'HULL';
}

// Gives `u` the engine hardpoint its mod left out though the model has the engines (raidEngines in sffactions.js), last of
// its hardpoints. The host's page does before it picks the systems, a joined one before it reads which they are.
export function fitEngines(u) {
  const def = db.hardpoint(SF_SOURCES[sfSource()]?.raidEngines?.[u.type?.name]);
  if (!def || !u.model || !u.hardpoints?.length || u.hardpoints.some(h => /ENGINE/i.test(kindOf(h)))) return;
  const h = new u.hardpoints[0].constructor(u, def);
  u.withModelHeld(() => u.attachHardpoint(h));
  u.hardpoints.push(h);
}

// The hardpoints of `u` that stand in for the systems its mod does not let be destroyed.
export function pickSystems(u) {
  const all = (u.hardpoints || []).filter(h => h.maxHealth > 0 && Math.hypot(h.local.x, h.local.y, h.local.z) <= REACH),
    long = Math.min(2 * Math.max(u.hitA || 0, u.hitB || 0), 2.4 * REACH),
    places = new Map(),
    list = [];
  // (as far apart as they will be marked, on the plating)
  const place = h => places.get(h) || places.set(h, onPlating(u, h)).get(h);
  const room = h => list.reduce((n, o) => Math.min(n, between(place(h), place(o))), Infinity);
  const add = h => {
    if (h && list.every(o => between(place(h), place(o)) >= long * (kindOf(o) === kindOf(h) ? APART : CLOSE))) list.push(h);
  };
  // (a hangar whose mouth is open to space before one that opens into the hull or is shut in by it)
  const shut = h => (BAY.test(kindOf(h)) && mouthOf(u, h)?.shut ? 1 : 0);
  const tough = (a, b) => shut(a) - shut(b) || b.maxHealth - a.maxHealth || Math.abs(a.local.y) - Math.abs(b.local.y);
  for (const kind of KINDS) add(all.filter(h => kind.test(kindOf(h))).sort(tough)[0]);
  const gun = SF_SOURCES[sfSource()]?.raidGun;
  if (gun) add(all.filter(h => h.isWeapon && gun.test(h.def?.name || '')).sort(tough)[0]);
  // then the systems furthest from those
  const rest = all.filter(h => KINDS.some(k => k.test(kindOf(h))) && !list.includes(h));
  while (list.length < MOST && rest.length) {
    rest.sort((a, b) => shut(a) - shut(b) || room(b) - room(a));
    add(rest.shift());
  }
  for (const h of all.filter(h => h.isWeapon && !list.includes(h)).sort(tough)) if (list.length < LEAST) add(h);
  return list;
}

// Lets `list`, hardpoints of `u`, be aimed at and destroyed. On a joined page too, when the host's list of them comes in.
export function openSystems(u, list) {
  for (const h of list) {
    if (!h || h.destroyable) continue;
    h.destroyable = h.canBeAimedAt = true;
    h.route = h; // (two of a mod's hangars can share one name, and hits on both would go to the first)
    h.maxHealth = h.health = HEALTH[u.isStation || u.sfRole === 'station' ? 'station' : 'capital'];
    if (h.isWeapon) batteries.set(h, u.hardpoints.filter(o => o !== h && o.isWeapon && gap(o, h) < BATTERY));
    h.local = onPlating(u, h);
    u.hpDriven = u.sfOpened = true;
  }
}

// A hangar's mouth: `at`, its place in the ship's space, and `shut`, whether the way out of it is not clear. A model may
// have the mouths as a mesh of their own (the Covenant's glowing windows): then the middle of the nearest of those. Else
// the hardpoint itself, which stands in the mouth and points out of it or into it. No place where neither is so.
const BAY = /FIGHTER_BAY|HANGAR/i,
  WAY_OUT = 100, // the least clear way in front of a mouth
  WINDOW = 400; // how far a mouth's own mesh may be from its hardpoint
const windows = new WeakMap(),
  mouths = new WeakMap();
function mouthOf(u, h) {
  if (mouths.has(h)) return mouths.get(h);
  const hull = u.rawModel && solidOf(u.rawModel),
    p = h.local,
    k = u.scale || 1,
    far = 3 * Math.max(u.hitA || 0, u.hitB || 0, u.hitC || 0);
  if (!hull || !(far > 0)) return null;
  const clear = (at, d) => {
    const t = meshHitNormal(hull, at[0], at[1], at[2], (d[0] * far) / k, (d[1] * far) / k, (d[2] * far) / k);
    return t < 0 ? Infinity : t * far;
  };
  const from = [p.y / k, -p.x / k, p.z / k],
    pane = paneNear(meshSet(u.rawModel, windows, m => !m.hidden && !m.collision && /HANGAR/i.test(m.name || ''))?.T, from, WINDOW / k),
    at = pane ? pane.at : from,
    way = pane ? pane.way : [p.ay || 0, -(p.ax || 0), p.az || 0];
  let best = null;
  if (Math.hypot(way[0], way[1], way[2]) > 0.5)
    for (const e of [1, -1]) {
      const d = way.map(v => v * e),
        // (off a pane first, which is itself part of the hull)
        off = at.map((v, i) => v + (d[i] * LIFT) / k),
        free = clear(off, d);
      if (!best || free > best.free) best = { free, off };
    }
  const out = pane || best?.free >= WAY_OUT ? (best ? best.off : at) : null,
    mouth = { at: out && { x: -out[1] * k, y: out[0] * k, z: out[2] * k }, shut: !(best?.free === Infinity) };
  mouths.set(h, mouth);
  return mouth;
}

// The middle and the facing of the pane of `T` (triangles that share corners) nearest to `p`, within `reach`.
function paneNear(T, p, reach) {
  if (!T) return null;
  const n = T.length / 9,
    corners = i => [0, 3, 6].map(c => [T[i * 9 + c], T[i * 9 + c + 1], T[i * 9 + c + 2]]),
    key = c => c.map(v => v.toFixed(2)).join();
  let first = -1,
    least = reach;
  for (let i = 0; i < n; i++) {
    const on = nearestOn(T.subarray ? T.subarray(i * 9, i * 9 + 9) : T.slice(i * 9, i * 9 + 9), p),
      d = Math.hypot(on[0] - p[0], on[1] - p[1], on[2] - p[2]);
    if (d < least) {
      least = d;
      first = i;
    }
  }
  if (first < 0) return null;
  const mine = new Set([first]),
    met = new Set(corners(first).map(key));
  for (let grew = true; grew; ) {
    grew = false;
    for (let i = 0; i < n; i++)
      if (!mine.has(i) && corners(i).some(c => met.has(key(c)))) {
        mine.add(i);
        for (const c of corners(i)) met.add(key(c));
        grew = true;
      }
  }
  const at = [0, 0, 0],
    way = [0, 0, 0];
  let all = 0;
  for (const i of mine) {
    const [a, b, c] = corners(i),
      e = b.map((v, j) => v - a[j]),
      f = c.map((v, j) => v - a[j]),
      x = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]],
      area = Math.hypot(x[0], x[1], x[2]),
      turn = x[0] * way[0] + x[1] * way[1] + x[2] * way[2] < 0 ? -1 : 1; // (a pane may be drawn from both sides)
    all += area;
    for (let j = 0; j < 3; j++) {
      at[j] += (area * (a[j] + b[j] + c[j])) / 3;
      way[j] += turn * x[j];
    }
  }
  const l = Math.hypot(way[0], way[1], way[2]) || 1;
  return all > 0 ? { at: at.map(v => v / all), way: way.map(v => v / l) } : null;
}

// The place of an opened hardpoint, moved onto the hull as it is seen (the collision shape can stand off it, or bridge its
// gaps). One inside goes out to the plating: an engine's aft, a shield generator's above it, any other's to the nearest
// side. One in the open goes to the nearest surface. A hangar is marked in its mouth.
const AFT = [[-1, 0, 0]],
  ABOVE = [[0, 0, 1]],
  SIDES = [[0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0]];
function onPlating(u, h) {
  const mesh = u.rawModel && solidOf(u.rawModel),
    p = h.local,
    k = u.scale || 1,
    far = 4 * Math.max(u.hitA || 0, u.hitB || 0, u.hitC || 0),
    kind = kindOf(h);
  if (!mesh || !(far > 0)) return p;
  const mouth = BAY.test(kind) && mouthOf(u, h);
  if (mouth && mouth.at) return { ...p, ...mouth.at };
  // (the model's own space, whose y is the ship's aft and x its left)
  const at = [p.y / k, -p.x / k, p.z / k],
    turned = d => [d[1] / k, -d[0] / k, d[2] / k];
  let best = null;
  for (const way of /ENGINE/i.test(kind) ? AFT : /SHIELD_GENERATOR/i.test(kind) ? ABOVE : SIDES) {
    const d = turned(way),
      t = meshHitNormal(mesh, at[0] + d[0] * far, at[1] + d[1] * far, at[2] + d[2] * far, -d[0] * far, -d[1] * far, -d[2] * far),
      deep = t < 0 ? 0 : (1 - t) * far;
    if (!best || deep < best.deep) best = { deep, d };
  }
  if (best.deep > DEEP) for (let i = 0; i < 3; i++) at[i] += best.d[i] * best.deep;
  const on = nearestOn(mesh.T, at),
    off = Math.hypot(at[0] - on[0], at[1] - on[1], at[2] - on[2]) * k;
  // (just off the surface, on the side it came from)
  if (off > LIFT) for (let i = 0; i < 3; i++) at[i] = on[i] + ((at[i] - on[i]) * LIFT) / off;
  else if (best.deep > DEEP) for (let i = 0; i < 3; i++) at[i] += best.d[i] * LIFT;
  return { ...p, x: -at[1] * k, y: at[0] * k, z: at[2] * k };
}

// The place on the triangles `T` (nine numbers each) nearest to `p`.
function nearestOn(T, p) {
  let least = Infinity,
    out = p;
  for (let i = 0; i < T.length; i += 9) {
    const ax = T[i], ay = T[i + 1], az = T[i + 2],
      ex = T[i + 3] - ax, ey = T[i + 4] - ay, ez = T[i + 5] - az,
      fx = T[i + 6] - ax, fy = T[i + 7] - ay, fz = T[i + 8] - az,
      dx = p[0] - ax, dy = p[1] - ay, dz = p[2] - az,
      ee = ex * ex + ey * ey + ez * ez,
      ef = ex * fx + ey * fy + ez * fz,
      ff = fx * fx + fy * fy + fz * fz,
      de = dx * ex + dy * ey + dz * ez,
      df = dx * fx + dy * fy + dz * fz,
      det = ee * ff - ef * ef;
    const test = (a, b) => {
      const x = ax + a * ex + b * fx,
        y = ay + a * ey + b * fy,
        z = az + a * ez + b * fz,
        d = Math.hypot(p[0] - x, p[1] - y, p[2] - z);
      if (d < least) {
        least = d;
        out = [x, y, z];
      }
    };
    const a = (ff * de - ef * df) / det,
      b = (ee * df - ef * de) / det;
    if (det > 1e-9 && a >= 0 && b >= 0 && a + b <= 1) test(a, b);
    else {
      // (else on one of its sides)
      const s = unit((df - de - ef + ee) / (ee - 2 * ef + ff || 1));
      test(unit(de / (ee || 1)), 0);
      test(0, unit(df / (ff || 1)));
      test(1 - s, s);
    }
  }
  return out;
}

// An opened system has been destroyed: what it did stops. The hardpoints of its kind that cannot be shot go out with the
// last of those that could (a hull's three engines are one system), and a destroyed gun's battery with it.
export function systemLost(hp) {
  const u = hp.unit;
  if (!u?.sfOpened) return;
  // (its mod has no wreck of it to show, and the common explosion is lost on a hull this long)
  const at = hp.worldPos({ x: 0, y: 0, z: 0 });
  if (u.world.viewerSees(u)) u.world.fx.explosion(at.x, at.y, at.z, BLAST, true);
  const whole = /ENGINE|SHIELD_GENERATOR/i.test(hp.kind) && !u.hardpoints.some(h => h.kind === hp.kind && h.destroyable && h.alive);
  // (the hull burns there from then on, sfdamage.js, and at every nozzle for the engines: a joined page is sent the places)
  const nozzles = whole && /ENGINE/i.test(hp.kind) ? nozzlesOf(u) : [];
  u.sfWear ??= [0, 0, 1];
  u.sfScar = [...(u.sfScar || [])];
  for (const p of nozzles.length ? nozzles : [hp.local]) u.sfScar.push(...inModel(u, p).map(v => Math.round(v) || 0), Math.round(u.world.time * 10) / 10, u.id + u.sfScar.length);
  for (const h of u.hardpoints) if (!h.destroyable && h.alive && (whole ? h.kind === hp.kind : batteries.get(hp)?.includes(h))) h.alive = false;
}

// The places of ship `u`'s engine nozzles, in its own space: where its engines' effects are, or its engine card's corners.
// A model whose only mark of them is its glowing meshes has none: `glow` asks for the places of those.
function nozzlesOf(u, glow = false) {
  const set = craftEngines(u.rawModel)?.sets[0],
    k = u.scale || 1;
  return set && (set.source === 'glow') === glow ? set.open.map(p => ({ x: p.x * k, y: p.y * k, z: p.z * k })) : [];
}
// A place in the ship's own space (ahead, left, up), in the model's.
const inModel = (u, p) => [p.y / (u.scale || 1), -p.x / (u.scale || 1), p.z / (u.scale || 1)];

// The lights of a Deep Strike target where it has lost a key system (render.js, each frame). Its engines' go out with
// them: the glowing parts are taken away, and the hull round each nozzle is burnt, as many models have the light painted
// on it. Any other's go out only near the place itself, as a model's lights are often one mesh for the
// whole hull. The places are those that burn (sfScar), so a page that joins the battle late darkens them too.
const ENGINE_LIGHTS = /ENGINE|THRUST|EXHAUST/i,
  DARK = 170, // how far round the place
  // and round a nozzle, as shares of the ship's half length: on every side of it (a cowl can stand far out), and ahead of it
  NOZZLE = 0.16,
  AHEAD = 0.06,
  THIN = 0.77, // (and at most this share of its half width)
  // round an engine that is only a glowing piece of the model (a window can look like one: not in the ship's fore half),
  // and further out for what glows along the ship, as an engine's lamps do and a side's windows do not
  LAMP = 0.05,
  LAMPS = 0.18;
// (blue at its birth, far more than red)
const coldLight = ({ tracks: [r, , b] = [] }) => !!r && !!b && b[0] > 1.5 * r[0];
// (steady light, not a blast's, wide against the ship's half length `long`, both in the model's own units. One that bursts
// for ever is steady too: that is a fire's own glow, unless it is blue)
const wideGlow = ({ blend, burst, nBursts, tracks }, long) => {
  const most = i => Math.max(tracks?.[i]?.[0] || 0, tracks?.[i]?.[16] || 0);
  return blend === 1 && most(4) > 0.3 * long && (!burst || (nBursts > 1e6 && most(2) > 1.5 * most(0)));
};
const darkening = new WeakMap(), // each target's meshes still to be darkened, a little in each frame
  A_FRAME = 1.5; // (ms: a large hull's take a tenth of a second and more in all, under the blast)
// (`effect` gives a particle effect by its name: particles.js cannot be brought in here, as workers run this file too)
export function lightsOut(u, effect) {
  if (!u.model || !u.obj) return;
  craftEngines(u.rawModel); // (kept once found: looked for while the battle loads, as a large hull's take a tenth of a second)
  const work = darkening.get(u),
    rising = sooty.get(u);
  if (rising) {
    for (const r of rising) r.risen.value = unit((u.world.time - r.from) / RISE);
    if (rising.every(r => r.risen.value === 1)) sooty.delete(u);
  }
  if (work) {
    const till = performance.now() + A_FRAME;
    while (work.length && performance.now() < till) if (work[0].next().done) work.shift();
    if (!work.length) darkening.delete(u);
  }
  // (a still ship is drawn from a list made before, which a changed material or a new mesh does not tell of: instances.js)
  if (work || rising) u.instPlan = u.instKeep = null;
  const engines = u.hardpoints.filter(h => h.kind === 'HARD_POINT_ENGINE'),
    gone = engines.filter(h => !h.alive).length;
  if (gone > (u.sfEnginesOut || 0)) {
    u.sfEnginesOut = gone;
    const glowing = [];
    u.obj.traverse(o => o.isMesh && o.visible && o.geometry?.index && o.material?.userData?.additive && glowing.push(o));
    if (gone === engines.length)
      for (const [name, mesh] of u.model.meshByName)
        if (ENGINE_LIGHTS.test(name))
          mesh.traverse(o => {
            if (o.material?.userData?.additive) o.visible = false;
          });
    // (a nozzle is of the engine whose fire is in it, or else the nearest: a Star Destroyer may have three to lose, one by one)
    const long = Math.max(u.hitA || 0, u.hitB || 0) / (u.scale || 1),
      own = (u.proxies || []).filter(px => px.damage && px.hp?.kind === 'HARD_POINT_ENGINE'),
      out = p => !(own.find(px => between(px.local, p) < 0.04 * long * (u.scale || 1))?.hp || engines.reduce((n, h) => (between(h.local, p) < between(n.local, p) ? h : n))).alive,
      // (a model with no mark of its nozzles has its engine hardpoint's own fires in them: Thrawn's Revenge's)
      known = nozzlesOf(u),
      nozzles = (known.length ? known : own.filter(px => px.local.x < 0).map(px => px.local)).filter(out),
      lamps = nozzlesOf(u, true).filter(p => p.x < 0 && out(p));
    u.sfNozzleOut = out; // (sfenginelight.js)
    // (a damage effect can look like an engine that still runs: the base game's Star Destroyer blows cyan vapour out of its
    // nozzles, and Awakening of the Rebellion's are lit through by a glow as wide as they are. Such an effect in a dead
    // nozzle is not drawn, and the nozzle burns instead, sfdamage.js)
    for (const px of u.proxies || []) {
      if (own.includes(px) ? px.hp.alive : !out(px.local)) continue;
      if (/engine|^pe_/i.test(px.name)) px.sfOut = true;
      const at = px.damage && nozzles.length && nozzles.reduce((n, p) => (between(p, px.local) < between(n, px.local) ? p : n)),
        inIt = at && between(at, px.local) < NOZZLE * long * (u.scale || 1);
      if (inIt || (at && own.includes(px)))
        Promise.resolve(effect(px.name)).then(
          d => {
            if (!d?.emitters?.length || !(d.emitters.every(coldLight) || d.emitters.some(e => wideGlow(e, long)))) return;
            px.sfOut = true;
            // (as far aft as it was: the model's nozzle can end behind the mark of it)
            if (inIt) burnAt(u, { x: Math.min(at.x, px.local.x), y: at.y, z: at.z });
          },
          () => {}
        );
    }
    // (and one that the model gives no fire of its own burns too. An opened target's do already: systemLost)
    if (!u.sfOpened)
      for (const p of nozzles) if (!u.proxies?.some(px => px.damage && between(p, px.local) < NOZZLE * long * (u.scale || 1))) burnAt(u, p);
    if (nozzles.length) scorch(u, nozzles, long);
    else if (lamps.length) {
      const near = lamps.some(p => engines.some(h => between(h.local, p) < ROUND * long * (u.scale || 1))),
        engine = new Set([...u.model.meshByName].filter(([name]) => ENGINE_LIGHTS.test(name)).flatMap(([, mesh]) => (mesh.isMesh ? [mesh] : mesh.children)));
      darkening.set(u, [...(darkening.get(u) || []), near ? discs(u, glowing, lamps, long) : discs(u, glowing.filter(o => engine.has(o)), [], long)]);
    }
    if (lamps.length) darken(u, lamps.flatMap(p => [[...inModel(u, p), LAMP * long, Infinity], [...inModel(u, p), LAMPS * long, Infinity, true]]), () => false);
  }
  const S = u.sfOpened && u.sfScar;
  if (!S || (u.sfDarkened || 0) >= S.length) return;
  const at = [];
  for (let s = u.sfDarkened || 0; s + 2 < S.length; s += 5) at.push([S[s], S[s + 1], S[s + 2], DARK / (u.scale || 1), Infinity]);
  darken(u, at, name => /HANGAR/i.test(name));
  u.sfDarkened = S.length;
}

// Fires in the dead nozzle at `p` (sfdamage.js).
function burnAt(u, p) {
  const fires = (u.sfNozzleFires ||= []),
    q = inModel(u, p);
  if (!fires.some(f => f[0] === q[0] && f[2] === q[2])) fires.push(q);
}
// Soot over the hull round the dead nozzles.
function scorch(u, nozzles, long) {
  // (a hull as thin as a Recusant's would be black along its whole stern)
  const reach = Math.min(NOZZLE * long, (THIN * Math.min(u.hitA || Infinity, u.hitB || Infinity)) / (u.scale || 1));
  darken(
    u,
    nozzles.map(p => {
      // (how wide it can be: half way to the next)
      const next = nozzles.reduce((n, q) => (between(p, q) > 0.02 * long ? Math.min(n, between(p, q)) : n), Infinity) / (u.scale || 1);
      return [...inModel(u, p), reach, AHEAD * long, false, Math.min(next / 2, 0.75 * reach)];
    }),
    () => true
  );
}
// A model that says nothing of its nozzles but their glow (Thrawn's Revenge's Nebula): of its glowing places aft, those
// with a disc of light this large facing along the ship (a share of its half length, squared) are nozzles, not windows.
// Where the glow's place is not at any engine (the end of a long wake, on its MC80B), the discs are looked for round the
// dead engines instead, in the meshes named for them: `places` is empty then.
const DISC = 0.002,
  ROUND = 0.4; // (how far round an engine, as a share of the half length)
function* discs(u, meshes, places, long) {
  const hull = u.obj.matrixWorld.clone().invert(),
    round = !places.length && u.hardpoints.filter(h => h.kind === 'HARD_POINT_ENGINE' && !h.alive).map(h => inModel(u, h.local)),
    lit = [],
    at = places.map(p => inModel(u, p)),
    size = at.map(() => 0);
  for (const o of meshes) {
    const where = placesOf(o, hull),
      index = o.geometry.index.array;
    for (let i = 0; i + 2 < index.length; i += 3) {
      if (i % 900 === 0) yield;
      const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
      if (!endOn(where, a, b, c)) continue;
      const mid = [0, 1, 2].map(r => (where[a * 3 + r] + where[b * 3 + r] + where[c * 3 + r]) / 3),
        wide = Math.abs(facing(where, a, b, c)[1]) / 2;
      if (round) {
        if (round.some(h => Math.hypot(...mid.map((v, r) => v - h[r])) < ROUND * long)) lit.push([wide, mid]);
        continue;
      }
      let best = -1,
        near = LAMP * 2 * long;
      for (let n = 0; n < at.length; n++) {
        const d = Math.hypot(...mid.map((v, r) => v - at[n][r]));
        if (d < near) ((near = d), (best = n));
      }
      if (best >= 0) size[best] += wide;
    }
  }
  // (each disc from its largest piece out. None of these is a window, so a smaller one counts too)
  lit.sort((a, b) => b[0] - a[0]);
  for (const [wide, mid] of lit) {
    let n = at.findIndex(p => Math.hypot(...mid.map((v, r) => v - p[r])) < (LAMP / 2) * long);
    if (n < 0) {
      n = at.push(mid) - 1;
      size.push(0);
      places.push({ x: -mid[1] * (u.scale || 1), y: mid[0] * (u.scale || 1), z: mid[2] * (u.scale || 1) });
    }
    size[n] += wide;
  }
  const nozzles = places.filter((p, n) => size[n] > (round ? DISC / 3 : DISC) * long * long);
  if (!nozzles.length) return;
  for (const p of nozzles) burnAt(u, p);
  scorch(u, nozzles, long);
}

// Near the places `at` (each its x, y and z in the model's space, how far round it, how far ahead of it, if only
// what faces along the ship, and how wide a nozzle there is): the glowing triangles are taken away, and the meshes `burns` names are blackened.
function darken(u, at, burns) {
  const hull = u.obj.matrixWorld.clone().invert(),
    work = darkening.get(u) || [],
    soot = { at: [], dark: [], index: [] };
  for (const [name, mesh] of u.model.meshByName)
    mesh.traverse(o => {
      const m = o.material;
      if (!o.isMesh || !o.visible || !o.geometry?.index || !m?.userData || /SHIELD|SHADOW/i.test(name)) return;
      if (m.userData.additive) work.push(putOut(o, hull, at));
      else if (m.userData.alpha === false && !m.defines?.SKINNED && burns(name)) work.push(blacken(o, hull, at, soot));
    });
  work.push(laySoot(u, soot));
  darkening.set(u, work);
}

// A mesh's corners in the model's space, one after another.
function placesOf(o, hull, what = 'position') {
  const M = hull.clone().multiply(o.matrixWorld).elements,
    position = o.geometry.attributes[what],
    at = what === 'position' ? 1 : 0, // (a way it faces is only turned, not moved)
    where = [];
  if (!position) return where;
  for (let v = 0; v < position.count; v++) {
    const x = position.getX(v),
      y = position.getY(v),
      z = position.getZ(v);
    for (let r = 0; r < 3; r++) where.push(M[r] * x + M[r + 4] * y + M[r + 8] * z + at * M[r + 12]);
  }
  return where;
}
// How far out in place `p`'s reach a point is: 1 at its edge (the model's y is the ship's aft).
// Within a nozzle's own width it reaches as far ahead as to its sides: the bowl of it is deep.
function outOf(p, x, y, z) {
  const inside = p[6] ? unit(5 - (Math.hypot(x - p[0], z - p[2]) / p[6]) * 4) : 0,
    ahead = inside ? p[4] + inside * (p[3] - p[4]) : p[4];
  return Math.max(Math.hypot(x - p[0], y - p[1], z - p[2]) / p[3], (p[1] - y) / ahead);
}
// The way the triangle of corners a, b and c faces, as long as twice its size; does it face along the ship; is it a line?
function facing(where, a, b, c) {
  const [ux, uy, uz, vx, vy, vz] = [b, c].flatMap(q => [0, 1, 2].map(r => where[q * 3 + r] - where[a * 3 + r]));
  return [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx, ux * ux + uy * uy + uz * uz + vx * vx + vy * vy + vz * vz];
}
function endOn(where, a, b, c) {
  const [x, y, z] = facing(where, a, b, c);
  return Math.abs(y) > 0.25 * Math.hypot(x, y, z);
}
function thin(where, a, b, c) {
  const [x, y, z, sides] = facing(where, a, b, c);
  return Math.hypot(x, y, z) < 1e-3 * sides;
}

// (Both of these stop now and then, to be gone on with in a later frame: lightsOut.)
// Leaves the glowing triangles near the places out of this one mesh. Its shape is shared with every other ship of its
// kind, so it gets one of its own, with the same corners. And a material of its own: the renderer draws a ship's meshes
// of one material as one shape, made before, and lets go of a mesh only when its material changes (instances.js unmerge).
function* putOut(o, hull, at) {
  const where = placesOf(o, hull),
    index = o.geometry.index.array,
    kept = [];
  for (let i = 0; i + 2 < index.length; i += 3) {
    const [a, b, c] = [index[i], index[i + 1], index[i + 2]],
      mid = [0, 1, 2].map(r => (where[a * 3 + r] + where[b * 3 + r] + where[c * 3 + r]) / 3);
    if (!at.some(p => outOf(p, ...mid) <= 1 && (!p[5] || endOn(where, a, b, c)))) kept.push(a, b, c);
    if (i % 900 === 0) yield;
  }
  if (kept.length === index.length) return;
  if (!kept.length) return void (o.visible = false);
  if (!o.material.userData.plain) o.material = plainOf(o.material);
  o.geometry = shapeOf(o.geometry, kept);
}
const plains = new WeakMap();
function plainOf(material) {
  let m = plains.get(material);
  if (!m) {
    const notes = material.userData;
    material.userData = {};
    m = material.clone();
    material.userData = notes;
    m.userData = { additive: true, alpha: false, depthOk: notes.depthOk, modEffect: notes.modEffect, plain: true };
    m.uniforms = { ...material.uniforms };
    plains.set(material, m);
  }
  return m;
}

// Lays soot over the hull near the places: its own triangles again, black, as dark at each corner as that is near. The
// large ones are cut small where the soot thins out, or it would end along them.
const FINE = 0.16, // the longest side of a cut triangle, as a share of the place's reach
  CORE = 0.65, // the share of the reach that is all black
  BLACK = 0.94,
  // (hull that looks away from the nozzle and from aft, as the back and the far side of a round hull do, is out of the
  // fire's sight: the soot reaches only this share as far there, which is the outside of the cowl)
  AWAY = 0.3;
function* blacken(o, hull, at, soot) {
  const where = placesOf(o, hull),
    looks = placesOf(o, hull, 'normal'),
    index = o.geometry.index.array,
    whole = at[0][4] === Infinity, // (no end ahead: a pane, black to its rim)
    side = FINE * at[0][3],
    laid = new Map(), // each corner's place in the soot
    halves = new Map(),
    todo = [];
  let done = 0;
  yield;
  const corner = (p, v) => {
      const [x, y, z] = where.slice(v * 3, v * 3 + 3),
        far = outOf(p, x, y, z);
      if (whole || !looks.length) return far;
      const [nx, ny, nz] = looks.slice(v * 3, v * 3 + 3),
        to = ((p[0] - x) * nx + (p[1] - y) * ny + (p[2] - z) * nz) / (Math.hypot(p[0] - x, p[1] - y, p[2] - z) || 1),
        sees = unit((Math.max(to, ny) / (Math.hypot(nx, ny, nz) || 1) - 0.25) * 4);
      return far / (AWAY + (1 - AWAY) * sees);
    },
    apart = (a, b) => Math.hypot(where[a * 3] - where[b * 3], where[a * 3 + 1] - where[b * 3 + 1], where[a * 3 + 2] - where[b * 3 + 2]),
    half = (a, b) => {
      const key = a < b ? a * 4194304 + b : b * 4194304 + a;
      let v = halves.get(key);
      if (v === undefined) {
        halves.set(key, (v = where.length / 3));
        for (const list of [where, looks]) for (let r = 0; r < 3 && list.length; r++) list.push((list[a * 3 + r] + list[b * 3 + r]) / 2);
      }
      return v;
    },
    lay = v => {
      let k = laid.get(v);
      if (k === undefined) {
        laid.set(v, (k = soot.dark.length));
        const [x, y, z] = where.slice(v * 3, v * 3 + 3);
        let near = Infinity;
        for (const p of at) near = Math.min(near, corner(p, v));
        // (an uneven edge, as fire leaves one)
        near += 0.05 * (Math.sin((x * 0.35 + z * 0.5) / side) + Math.sin((y * 0.4 - z * 0.25) / side + 1));
        const t = whole ? 1 : unit((1 - near) / (1 - CORE));
        soot.at.push(x, y, z);
        soot.dark.push(BLACK * t * t * (3 - 2 * t));
      }
      soot.index.push(k);
    };
  const put = (a, b, c) => {
    const x = (where[a * 3] + where[b * 3] + where[c * 3]) / 3,
      y = (where[a * 3 + 1] + where[b * 3 + 1] + where[c * 3 + 1]) / 3,
      z = (where[a * 3 + 2] + where[b * 3 + 2] + where[c * 3 + 2]) / 3,
      long = Math.max(apart(a, b), apart(b, c), apart(c, a));
    let near = false,
      core = whole;
    for (const p of at) {
      if (whole) near ||= outOf(p, x, y, z) <= 1;
      else if (Math.hypot(x - p[0], y - p[1], z - p[2]) <= p[3] * 1.1 + long && Math.max(where[a * 3 + 1], where[b * 3 + 1], where[c * 3 + 1]) >= p[1] - (p[6] ? p[3] : p[4]) * 1.1) {
        near = true;
        core ||= [a, b, c].every(v => corner(p, v) < CORE - 0.1);
      }
    }
    if (!near) return;
    if (core || long <= side) {
      for (const v of [a, b, c]) lay(v);
      return;
    }
    const m = apart(a, b) === long ? half(a, b) : apart(b, c) === long ? half(b, c) : half(c, a);
    if (apart(a, b) === long) todo.push(a, m, c, m, b, c);
    else if (apart(b, c) === long) todo.push(a, b, m, a, m, c);
    else todo.push(a, b, m, m, b, c);
  };
  for (let i = 0; i + 2 < index.length; i += 3) {
    // (a triangle with no width to it draws nothing in the hull, and would be a black line in the soot)
    if (thin(where, index[i], index[i + 1], index[i + 2])) continue;
    todo.push(index[i], index[i + 1], index[i + 2]);
    while (todo.length) {
      const c = todo.pop(),
        b = todo.pop();
      put(todo.pop(), b, c);
      if (++done % 200 === 0) yield;
    }
  }
}

// The soot, once all of it is worked out: one mesh on the ship, which comes up over a second or two (lightsOut) behind the
// blast. It is drawn a hair nearer to the eye than the hull it lies on. (WebGPU's twin: gpu/programs-sf.js sfSoot.)
const RISE = 1.5;
const sooty = new WeakMap(); // each target's, that are still coming up
// What soot is painted with, `risen` ({ value }) of it come up.
export const sootMaterial = risen =>
  new ShaderMaterial({
    name: 'sfSoot',
    transparent: true,
    depthWrite: false,
    side: 2,
    uniforms: { black: { value: new Vector3(0.012, 0.011, 0.01) }, risen },
    vertexShader: `attribute float soot; varying float vSoot;
void main() { vSoot = soot; vec4 p = modelViewMatrix * vec4(position, 1.0); p.xyz *= 0.9992; gl_Position = projectionMatrix * p; }`,
    fragmentShader: `uniform vec3 black; uniform float risen; varying float vSoot;
void main() { gl_FragColor = vec4(black, vSoot * risen); }`
  });
function* laySoot(u, soot) {
  yield;
  if (!soot.index.length) return;
  const shape = new BufferGeometry();
  shape.setAttribute('position', new BufferAttribute(new Float32Array(soot.at), 3));
  shape.setAttribute('soot', new BufferAttribute(new Float32Array(soot.dark), 1));
  shape.setIndex(soot.index);
  yield;
  const mesh = new Mesh(shape, sootMaterial({ value: 0 }));
  mesh.name = 'sf_soot';
  u.obj.add(mesh);
  if (!sooty.has(u)) sooty.set(u, []);
  sooty.get(u).push({ risen: mesh.material.uniforms.risen, from: u.world.time });
}
function shapeOf(old, index) {
  const shape = new old.constructor();
  for (const name in old.attributes) shape.setAttribute(name, old.attributes[name]);
  shape.setIndex(index);
  shape.boundingSphere = old.boundingSphere;
  shape.boundingBox = old.boundingBox;
  return shape;
}
