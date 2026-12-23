// Pilot Stats, the battle's side: a tally for each person flying in it, counted where the battle is fought (the page, its
// battle thread, or the host's page). It only looks on: it draws no random numbers and changes nothing, so a battle is the
// same with it or without. The host sends each joined pilot their own tally (sfnethost.js); sflogbook.js, on the pilot's
// page, keeps it.
//
// A tally (it goes over the wire as it is):
//   kills       by kind (sfrecord.js KILL_KINDS), by the craft the pilot was flying themselves
//   wing        kills by the pilot's wingmen; people: of all those kills, craft flown by another person
//   assists, hardpoints, score   as the scoreboard has them
//   intercepts  bombers of a strike shot down
//   losses      what the pilot's craft were lost to (LOSS_KINDS); streak: the most kills in one craft
//   craft       by squadron type: CRAFT_FIELDS
//   end         the winning side's id, once the battle is won
import { isGun } from './sfheat.js';
import { CRASH } from './sfcrash.js';
import { boostClassOf } from './sfdefs.js';
import { CRAFT_FIELDS, KILL_KINDS, LOSS_KINDS } from './sfrecord.js';

// (off only in tests, to show a battle is the same without it)
export const TALLIES = { on: true };
const EVERY = 2; // seconds of battle between two tallies sent to a pilot

const books = new WeakMap(); // the battle's mode -> Map(player id -> { player, T, run, sentAt, ended })

const none = kinds => Object.fromEntries(kinds.map(k => [k, 0]));
const newTally = () => ({ kills: none(KILL_KINDS), wing: 0, people: 0, assists: 0, hardpoints: 0, intercepts: 0, score: 0, losses: none(LOSS_KINDS), streak: 0, craft: {} });

// What kind of kill `u` is.
export function killKind(u) {
  if (u.isFighter) {
    const c = boostClassOf(u.squad?.type?._sfKind === 'hero' ? u.squad.type : u.type);
    return c === 'hero' || c === 'bomber' ? c : 'fighter';
  }
  if (u.sfTransport) return 'transport';
  if (u.sfRole === 'capital' || u.sfRole === 'flagship' || u.sfRole === 'station') return 'capital';
  if (u.sfRole === 'frigate' || u.sfCruiser) return 'frigate';
  return 'corvette';
}

const personFlying = u => !!u && u.sfPiloted === true && !!u.player?.human;

export function countPilots(mode) {
  const w = mode.world;
  if (!TALLIES.on || books.has(mode) || w.netCopy || mode.kind === 'flight_academy' || !w.players.some(p => p.human)) return;
  const book = new Map();
  books.set(mode, book);
  const of = player => {
    let B = book.get(player.id);
    if (!B) book.set(player.id, (B = { player, T: newTally(), run: 0, sentAt: -Infinity, ended: false }));
    return B;
  };
  const craftOf = u => {
    const C = of(u.player).T.craft,
      k = (u.squad?.type || u.type).name;
    return (C[k] ||= none(CRAFT_FIELDS));
  };

  const { addShot, shotStruck, damage } = w;
  w.addShot = function (made) {
    if (personFlying(made.from) && !this.winner) craftOf(made.from)[isGun(made.def) ? 'shots' : 'fired']++;
    return addShot.call(this, made);
  };
  w.shotStruck = function (p, k, x0, y0, z0) {
    const from = p.from;
    if (personFlying(from) && !this.winner) {
      const hit = this._hitters[k];
      if (hit && !hit.dead && hit.player.id >= 0 && hit.player.team !== p.team) craftOf(from)[isGun(p.def) ? 'hits' : 'struck']++;
    }
    return shotStruck.call(this, p, k, x0, y0, z0);
  };
  // (a hit on a hardpoint is taken by the hardpoint, not the hull)
  w.damage = function (u, amount, o) {
    const from = o?.from;
    if (!from || u.isFighter || !personFlying(from) || this.winner || u.dead || u.player.id < 0 || u.player.team === from.player.team) return damage.call(this, u, amount, o);
    const hp = o.hp && !u.sfNoHp ? o.hp.route || o.hp : null,
      left = () => Math.max(0, u.health) + Math.max(0, u.shield || 0) + (hp ? Math.max(0, hp.health || 0) : 0),
      before = left(),
      armor = damage.call(this, u, amount, o);
    craftOf(from).damage += Math.max(0, before - left());
    return armor;
  };

  const { onUnitKilled, onPlayerLeft, update } = mode;
  mode.onUnitKilled = function (u, attacker) {
    if (this.started && u && !w.winner) {
      lost(this, u);
      killed(u, attacker);
    }
    return onUnitKilled.call(this, u, attacker);
  };
  // (as the scoreboard counts a pilot's deaths: sfmode.js onUnitKilled)
  const lost = (m, u) => {
    if (!u.isFighter || !u.player?.human) return;
    const ps = m.playerState.get(u.player.id),
      sq = ps?.squad;
    if (!sq || (sq !== u && sq !== u.squad) || !(u.sfPiloted || !sq.isSquad)) return;
    const B = of(u.player),
      by = u.hitFrom,
      // (sfcrash.js crash sets this just before the craft is lost)
      crashed = u.fstate?.crashSafeUntil === w.time + CRASH.safe;
    B.T.losses[crashed ? 'crash' : by ? (by.isFighter ? 'craft' : 'ship') : outside(u) ? 'out' : 'other']++;
    B.run = 0;
    craftOf(u).losses++;
  };
  const outside = u => u.x <= w.min.x || u.x >= w.max.x || u.y <= w.min.y || u.y >= w.max.y;
  const killed = (u, attacker) => {
    const by = attacker ? attacker.player || (attacker.team ? attacker : null) : null;
    if (!by?.human || !u.player || u.player.id < 0 || by.team === u.player.team) return;
    const B = of(by),
      from = u.hitFrom?.player === by ? u.hitFrom : attacker;
    if (personFlying(u)) B.T.people++;
    if (u.sfEventBomber) B.T.intercepts++;
    if (from.isFighter && !from.sfPiloted) {
      B.T.wing++;
      return;
    }
    B.T.kills[killKind(u)]++;
    B.T.streak = Math.max(B.T.streak, ++B.run);
    if (from.isFighter) craftOf(from).kills++;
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
        if (!sq || !ps.player.human) continue;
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
  const ps = mode.playerState.get(player.id),
    out = { ...B.T, assists: ps?.assists || 0, hardpoints: ps?.hardpoints || 0, score: Math.floor(ps?.score || 0), craft: {} };
  for (const [k, c] of Object.entries(B.T.craft)) out.craft[k] = { ...c, time: Math.round(c.time), damage: Math.round(c.damage) };
  if (mode.world.winner) out.end = mode.world.winner.id;
  return out;
}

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
