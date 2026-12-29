// Pilot Stats, the battle's side: a tally for each person flying in it, counted where the battle is fought (the page, its
// battle thread, or the host's page). It only looks on: it draws no random numbers and changes nothing, so a battle is the
// same with it or without. The host sends each joined pilot their own tally (sfnethost.js); sflogbook.js, on the pilot's
// page, keeps it.
//
// Only what the person does while they are in control counts: their own craft possessed and steered by them. So not their
// wingmen, and not an AI pilot who has their craft (between two craft, or before and after they fly it). What the craft's
// auto-turret does meanwhile is the pilot's too, but its shots and hits stay out of their accuracy: it aims itself. A
// shot, missile or torpedo fired in control counts whenever it lands. The scoreboard's K is something else: every craft
// their whole squadron shot down.
//
// A tally (it goes over the wire as it is):
//   kills       by kind (sfrecord.js KILL_KINDS); people: how many of them were craft flown by another person
//   assists     craft and ships lost to others soon after the person hit them (as the kill feed says ASSIST)
//   hardpoints  destroyed; intercepts: bombers of a strike shot down
//   deaths      deaths, by what the craft was lost to (DEATH_KINDS); streak: the most kills in one craft
//   craft       by squadron type: CRAFT_FIELDS
//   end         the winning side's id, once the battle is won
import { SF_MODES } from './sfmodes.js';
import { isGun } from './sfheat.js';
import { CRASH } from './sfcrash.js';
import { boostClassOf } from './sfdefs.js';
import { ASSIST_WINDOW } from './sfmode.js';
import { CRAFT_FIELDS, KILL_KINDS, DEATH_KINDS } from './sfrecord.js';

// on: off only in tests, to show a battle is the same without it. turret: whether the kills, assists and damage of a
// craft's auto-turret count as its pilot's; they are counted apart too (turretOf).
export const TALLIES = { on: true, turret: true };
const EVERY = 2; // seconds of battle between two tallies sent to a pilot

const OWN = 1,
  TURRET = 2; // whose doing a shot or a hit is (0: neither the person's nor their turret's)
const ours = by => by === OWN || (by === TURRET && TALLIES.turret);

// the battle's mode -> Map(player id -> { player, T, turret, runs (craft -> its kills), sentAt, ended })
const books = new WeakMap();

const none = kinds => Object.fromEntries(kinds.map(k => [k, 0]));
const newTally = () => ({ kills: none(KILL_KINDS), people: 0, assists: 0, hardpoints: 0, intercepts: 0, deaths: none(DEATH_KINDS), streak: 0, craft: {} });

// What kind of kill `u` is.
export function killKind(u) {
  if (u.isFighter) {
    const c = boostClassOf(u.squad?.type?._sfKind === 'hero' ? u.squad.type : u.type);
    return c === 'hero' || c === 'bomber' ? c : 'fighter';
  }
  if (u.sfGround) return 'ground';
  if (u.sfTransport) return 'transport';
  if (u.sfRole === 'capital' || u.sfRole === 'flagship' || u.sfRole === 'station') return 'capital';
  if (u.sfRole === 'frigate' || u.sfCruiser) return 'frigate';
  return 'corvette';
}

export function countPilots(mode) {
  const w = mode.world;
  if (!TALLIES.on || books.has(mode) || w.netCopy || SF_MODES[mode.kind]?.solo || !w.players.some(p => p.human)) return;
  const book = new Map();
  books.set(mode, book);
  const of = player => {
    let B = book.get(player.id);
    if (!B) book.set(player.id, (B = { player, T: newTally(), turret: { kills: 0, hits: 0, damage: 0 }, runs: new WeakMap(), sentAt: -Infinity, ended: false }));
    return B;
  };
  const craftOf = u => {
    const C = of(u.player).T.craft,
      k = (u.squad?.type || u.type).name;
    return (C[k] ||= none(CRAFT_FIELDS));
  };
  const inControl = u => !!u?.player?.human && w.isPossessed(u) && !!(u.squad ? u.squad.direct : u.direct);

  const shots = new WeakMap(), // a shot -> whose doing it is
    hits = new WeakMap(); // what was hit -> Map(player id -> { by, at }): the last hit from that player's squadron
  let turret = false, // the auto-turret is firing
    striking = null, // whose doing the shot that lands now is
    dying = null; // the person's craft being lost now
  const doneBy = from => striking ?? (inControl(from) ? OWN : 0);

  const { addShot, shotStruck, shotFliesOn, damage, kill, updatePlayerAutoTurret } = w;
  w.updatePlayerAutoTurret = function (...a) {
    turret = true;
    try {
      return updatePlayerAutoTurret.apply(this, a);
    } finally {
      turret = false;
    }
  };
  w.addShot = function (made) {
    const shot = addShot.call(this, made);
    if (made.from?.player?.human && !this.winner && inControl(made.from)) {
      const by = turret ? TURRET : OWN;
      shots.set(shot, by);
      if (by === OWN) craftOf(made.from)[isGun(made.def) ? 'shots' : 'fired']++;
    }
    return shot;
  };
  // (its blast too, and one that goes off at the end of its flight)
  const landing = (p, act) => {
    const was = striking;
    striking = shots.get(p) || 0;
    try {
      return act();
    } finally {
      striking = was;
    }
  };
  w.shotStruck = function (p, k, x0, y0, z0) {
    const by = p.from?.player?.human && !this.winner ? shots.get(p) : 0;
    if (by) {
      const hit = this._hitters[k];
      if (hit && !hit.dead && hit.player.id >= 0 && hit.player.team !== p.team) {
        if (by === TURRET) of(p.from.player).turret.hits++;
        else craftOf(p.from)[isGun(p.def) ? 'hits' : 'struck']++;
      }
    }
    return landing(p, () => shotStruck.call(this, p, k, x0, y0, z0));
  };
  w.shotFliesOn = function (p, keep) {
    return p.from?.player?.human ? landing(p, () => shotFliesOn.call(this, p, keep)) : shotFliesOn.call(this, p, keep);
  };
  w.damage = function (u, amount, o) {
    const from = o?.from;
    if (!from?.player?.human || this.winner || u.dead || u.player.id < 0 || u.player.team === from.player.team) return damage.call(this, u, amount, o);
    const by = doneBy(from);
    let m = hits.get(u);
    if (!m) hits.set(u, (m = new Map()));
    const own = ours(by) ? this.time : (m.get(from.player.id)?.own ?? -Infinity);
    m.set(from.player.id, { by, own });
    if (u.isFighter || u.sfGround || !by) return damage.call(this, u, amount, o); // (`damage` is to ships)
    // (a hit on a hardpoint is taken by the hardpoint, not the hull)
    const hp = o.hp && !u.sfNoHp ? o.hp.route || o.hp : null,
      left = () => Math.max(0, u.health) + Math.max(0, u.shield || 0) + (hp ? Math.max(0, hp.health || 0) : 0),
      before = left(),
      armor = damage.call(this, u, amount, o),
      dealt = Math.max(0, before - left());
    if (by === TURRET) of(from.player).turret.damage += dealt;
    if (ours(by)) craftOf(from).damage += dealt;
    return armor;
  };
  // (who had the craft is known only before it is lost)
  w.kill = function (u, attacker) {
    const was = dying;
    dying = u.player?.human && inControl(u) ? u : null;
    try {
      return kill.call(this, u, attacker);
    } finally {
      dying = was;
    }
  };

  const { onUnitKilled, onHardpointDestroyed, noteKill, onPlayerLeft, update } = mode;
  mode.onUnitKilled = function (u, attacker) {
    if (this.started && u && !w.winner) {
      if (dying === u) died(u);
      killed(u, attacker);
    }
    return onUnitKilled.call(this, u, attacker);
  };
  const died = u => {
    const by = u.hitFrom,
      // (sfcrash.js crash sets this just before the craft is lost)
      crashed = u.fstate?.crashSafeUntil === w.time + CRASH.safe;
    of(u.player).T.deaths[crashed ? 'crash' : by ? (by.isFighter ? 'craft' : by.sfGround ? 'gun' : 'ship') : outside(u) ? 'out' : 'other']++;
    craftOf(u).deaths++;
  };
  const outside = u => u.x <= w.min.x || u.x >= w.max.x || u.y <= w.min.y || u.y >= w.max.y;
  const killed = (u, attacker) => {
    const by = attacker ? attacker.player || (attacker.team ? attacker : null) : null,
      from = u.hitFrom?.player === by ? u.hitFrom : attacker;
    if (!by?.human || !from?.isFighter || !u.player || u.player.id < 0 || by.team === u.player.team) return;
    // (a ship can go some time after the hit that did it)
    const whose = striking ?? hits.get(u)?.get(by.id)?.by ?? doneBy(from),
      B = of(by);
    if (whose === TURRET) B.turret.kills++;
    if (!ours(whose)) return;
    if (u.sfPiloted && u.player.human) B.T.people++;
    if (u.sfEventBomber) B.T.intercepts++;
    B.T.kills[killKind(u)]++;
    const run = (B.runs.get(from) || 0) + 1;
    B.runs.set(from, run);
    B.T.streak = Math.max(B.T.streak, run);
    craftOf(from).kills++;
  };
  mode.onHardpointDestroyed = function (hp, attacker) {
    const by = attacker?.player || attacker,
      has = by?.human && this.playerState.get(by.id),
      n = has && has.hardpoints;
    onHardpointDestroyed.call(this, hp, attacker);
    if (has && has.hardpoints > n && ours(striking ?? hits.get(hp.unit)?.get(by.id)?.by)) of(by).T.hardpoints += has.hardpoints - n;
  };
  // (the mode says who assisted: of those, the ones whose own shot it was)
  mode.noteKill = function (u, atkPlayer, bp) {
    const m = hits.get(u),
      had = m && [...m.keys()].map(id => [id, this.playerState.get(id)?.assists || 0]);
    noteKill.call(this, u, atkPlayer, bp);
    if (m) for (const [id, n] of had) {
      const ps = this.playerState.get(id);
      if (ps?.player.human && (ps.assists || 0) > n && w.time - m.get(id).own <= ASSIST_WINDOW) of(ps.player).T.assists++;
    }
  };
  // (their seat is an AI pilot's from here on; one who comes back starts a new tally)
  mode.onPlayerLeft = function (player) {
    if (player) book.delete(player.id);
    return onPlayerLeft.call(this, player);
  };
  mode.update = function (dt) {
    if (!w.winner && this.matchLive)
      for (const [id] of w.possessedByPlayer) {
        const ps = this.playerState.get(id),
          sq = ps?.squad;
        if (!sq || !ps.player.human || !sq.direct) continue;
        const k = sq.type.name,
          C = of(ps.player).T.craft;
        (C[k] ||= none(CRAFT_FIELDS)).time += dt;
      }
    return update.call(this, dt);
  };
}

// `player`'s tally as it is now, in whole numbers, or null when they have not flown.
export function tallyOf(mode, player) {
  const B = mode && player && books.get(mode)?.get(player.id);
  if (!B) return null;
  const out = { ...B.T, craft: {} };
  for (const [k, c] of Object.entries(B.T.craft)) out.craft[k] = { ...c, time: Math.round(c.time), damage: Math.round(c.damage) };
  if (mode.world.winner) out.end = mode.world.winner.id;
  return out;
}

// What `player`'s auto-turret did: { kills, hits, damage }.
export const turretOf = (mode, player) => books.get(mode)?.get(player.id)?.turret || null;

// The tally to send `player` now: every EVERY seconds, and once more when the battle is won. null: nothing to send.
export function tallyNews(mode, player) {
  const B = mode && player && books.get(mode)?.get(player.id);
  if (!B || B.ended) return null;
  const now = mode.world.time;
  if (mode.world.winner) B.ended = true;
  else if (now - B.sentAt < EVERY) return null;
  B.sentAt = now;
  return tallyOf(mode, player);
}
