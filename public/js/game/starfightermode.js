// The Starfighter modes' rules: Flash Action (the morale tug of war), Fleet Battle (bf2fleet.js) and Deep Strike
// (deepstrike.js). Part of the simulation, so it draws only on simRandom. In multiplayer it runs on the host's page
// alone, and joined pilots see its state through sfnet.js.
// The rules live here (phases, morale, scoring, victory, Hangar and Hero rules, HUD and scoreboard state); fleet ships
// are in starfighterfleet.js, AI squadrons in starfighterai.js, and the factions' fleets in starfighterfleets.js.

import { sfModeArea, sfModeKey, sfSquadsPerSide } from './starfightermodes.js';
import { db } from '../gamedata.js';
import { simRandom } from './simrandom.js';
import { displayName, seconds } from './sfnotices.js';
import { HYPER, LOGIC_FPS } from './sim.js';
import { starfighterProfileForType } from './starfighterdefs.js';
import { fleetMethods, sfFleetSpan } from './starfighterfleet.js';
import { aiMethods } from './starfighterai.js';
import { deepStrikeMethods, DS_STRIKE_EVERY } from './deepstrike.js';
import { bf2Methods, BF2_TICKETS } from './bf2fleet.js';
import { endingMethods } from './starfighterending.js';
import {
  HERO_COOLDOWN_S,
  RESPAWN_DELAY_BASE,
  RESPAWN_DELAY_NO_HANGAR,
  SPAWN_PROTECT_AFTER_JUMP,
  callsignsForFaction,
  fleetForFaction,
  rosterForFaction,
  normalizeSquadStats,
  SF_FACTIONS
} from './starfighterfleets.js';

export * from './starfighterfleets.js';

// Flash Action: the whole battle's clock. When it runs out the side that has taken more of the other's fleet wins.
export const FA_MATCH_TIME = 1200;
export const BF2_MATCH_TIME = 1200; // a Fleet Battle's clock: tickets normally end it long before

// The scoreboard's order, the same in every mode and on every page. Highest score first (every BP earned: kills,
// assists, ships, hardpoints and objectives, spent BP included). Ties go to more kills, then more assists, then fewer
// deaths, then whoever reached the score first, then a pilot over an AI pilot, then seat order. No two rows tie.
export function rankRows(rows) {
  return rows.sort(
    (a, b) =>
      b.score - a.score ||
      b.kills - a.kills ||
      b.assists - a.assists ||
      a.deaths - b.deaths ||
      a.scoreAt - b.scoreAt ||
      (b.human ? 1 : 0) - (a.human ? 1 : 0) ||
      a.id - b.id
  );
}
// Morale a Flash Action side gains for each kind of kill (a pilot's fighter counts more than an AI's).
const FA_MORALE = { fighter: 8, humanFighter: 14, bomber: 10, streak: 4 };
// The bar starts level at every stage and whenever the offense changes hands, so ground lost in one stage does not make
// the next harder to hold. The side on offense can build up this much of it at most: enough to hold off a few kills, but
// the defenders are never more than that past level from taking the offense back.
export const FA_LEAD = 30;
// A pilot who hit something in the last this many seconds before it died gets an assist, worth this many BP.
const ASSIST_WINDOW = 10;
const ASSIST_BP = 30;
// A pilot's third kill inside this many seconds is a streak.
const STREAK_WINDOW = 25;
// Morale for wearing down a Flash Action target, per whole hull of it (so a frigate taken from full to nothing is +45).
const DAMAGE_MORALE = { flagship: 70, frigate: 45, escort: 25 };
// The opening (seconds): the cameras watch the fleets arrive (sfcinema.js), and the pilots' own jump waits it out.
export const OPENING = { flash_action: 7, bf2_fleet_battle: 9, deep_strike: 8 };
// In Flash Action the Hangar ships come in this far into it, one side's a moment after the other's. A pilot's own jump
// starts OPENING_RIDE before its end: they ride the tunnel in as the cameras let go.
const OPENING_HANGARS = [0.2, 0.7],
  OPENING_RIDE = 2.5;
// A Fleet Battle's opening runs on this long after the last command ship is out of its jump.
const OPENING_AFTER = 3;

export class StarfighterMode {
  // `options`: Deep Strike's { attackerTeam: 0 | 1, variant: 'capital' | 'station' | 'convoy' } (the variant is rolled when not set).
  constructor(world, kind = 'bf2_fleet_battle', options = null) {
    this.world = world;
    this.kind = sfModeKey(kind) || 'bf2_fleet_battle';
    this.options = options || {};
    // (Deep Strike on a large map is fought in the middle of it: its edges are the battle's, here and on joined pages)
    const area = sfModeArea(this.kind, world.min, world.max);
    world.min = area.min;
    world.max = area.max;
    this.started = false;
    this.matchLive = false; // false through the Hangar countdown: no waves, and every pick is held until it ends
    this.preMatchTimer = 10.0;
    this.preMatchWait = 0; // pilots still loading, whom a host-run battle holds that countdown for (sfnet.js)
    this.time = 0;

    // Per-team state (indexed by team.id for the 2 active combat teams)
    this.teams = [];
    this.teamState = new Map();
    // Per-player state (BP, active squad, respawn timer, kill/objective stats)
    this.playerState = new Map();

    // Flash Action's tug-of-war
    this.phase = this.kind === 'flash_action' ? 'dogfight' : 'assault';
    this.morale = 0; // -100 (team 1 offense) .. +100 (team 0 offense)
    this.attackerTeamIdx = -1; // the side on offense in Flash Action (it stays set through a dogfight that follows)
    this.offenseRound = 0; // Increments every phase flip to progressively tighten timers so matches never stall
    this.phaseTimer = this.kind === 'flash_action' ? 120 : 0; // 2:00 opening dogfight, scaling shorter each push
    this.cutsceneTimer = 0;
    this.cutsceneInfo = null;
    this.victoryNearFired = new Set();

    // Bomber Strike events (Flash Action's side on offense, Deep Strike's attackers)
    this.eventTimer = 45;
    this.activeEvent = null; // { kind, attackerTeamId, units, expiresAt }

    // AI wave timers (regular AI spawns are fighters/interceptors only; bombers are special high-impact events.)
    this.fighterWaveTimer = 4;
    this.aiOrderTimer = 1.5;
  }

  init() {
    if (this.started) return;
    this.started = true;
    const w = this.world;

    // Identify the two opposing combat teams
    const activeTeams = w.teams.filter(t => !t.mapSide && w.players.some(p => p.id >= 0 && p.team === t));
    this.teams = activeTeams.slice(0, 2);
    if (this.teams.length < 2) return;

    // Remove all vanilla skirmish starbases, build pads, turrets, mining asteroids, merchant docks, sensor nodes, and neutral structures.
    // Keep only visual environmental props (Nebulas, Ion Storms, Asteroid Fields).
    for (const u of [...w.units]) {
      if (u.dead) continue;
      if (u.type && (u.type.bool('Is_Nebula') || u.type.bool('Is_Ion_Storm') || u.type.bool('Is_Asteroid_Field'))) continue;
      u.dead = true;
      w.removeUnit(u);
    }
    for (const sq of [...w.squads]) {
      if (sq.dead) continue;
      for (const f of sq.fighters) {
        f.dead = true;
        w.removeUnit(f);
      }
      sq.dead = true;
    }

    // Compute clean opposing fleet anchors from map bounds (generous separation so 2.28x Flagships sit deep in home territory.)
    const cx = (w.min.x + w.max.x) * 0.5;
    const cy = (w.min.y + w.max.y) * 0.5;
    const halfW = (w.max.x - w.min.x) * 0.5;
    const spanX = sfFleetSpan(w);
    const hangarSpanX = Math.min(halfW - 200, spanX * 1.12);
    const matchDiff = w.players.find(p => !p.human && p.difficulty)?.difficulty || 'medium';

    for (let i = 0; i < this.teams.length; i++) {
      const team = this.teams[i];
      const sign = i === 0 ? -1 : 1;
      const anchor = { x: cx + sign * spanX, y: cy, heading: i === 0 ? 0 : Math.PI };
      const midAnchor = { x: cx + sign * spanX * 0.68, y: cy, heading: i === 0 ? 0 : Math.PI };
      const stageAnchor = { x: cx + sign * hangarSpanX, y: cy, heading: i === 0 ? 0 : Math.PI };
      const facName = team.factionName || team.faction || w.players.find(p => p.team === team)?.factionName || 'Rebel';
      const PlayerCtor = w.players[0]?.constructor;
      const baseP = w.players.find(p => p.team === team);
      const teamHumans = w.players.filter(p => p.team === team && p.human);
      const existingBots = w.players.filter(p => p.team === team && !p.human && p.id >= 0);
      const aiPilots = [...existingBots];
      const names = callsignsForFaction(facName);
      // Fill each team's roster (humans + named AI pilots) to one pilot a squadron, so the scoreboard ranks all pilots,
      // AI pilots earn BP for Heroes, and a player joining takes an AI pilot's seat.
      const targetTeamSize = sfSquadsPerSide(this.kind);
      let nameIdx = 0;
      // The battle's own AI player keeps its seat but flies under a callsign, not its lobby name ("Bot 1").
      for (const p of existingBots) if (/^Bot \d+$/.test(p.name || '')) p.name = names[nameIdx++ % names.length];
      while (teamHumans.length + aiPilots.length < targetTeamSize && PlayerCtor) {
        const nextId = w.players.reduce((m, p) => Math.max(m, p.id), -1) + 1;
        const botName = names[nameIdx++ % names.length];
        const botP = w.addPlayer(
          new PlayerCtor(nextId, team, {
            human: false,
            credits: 0,
            color: baseP?.color,
            difficulty: matchDiff,
            name: botName
          })
        );
        aiPilots.push(botP);
      }
      // The side's fleet (capital ships, strikes, AI waves) answers to a commander who is never a pilot's seat, so every
      // squadron can be flown by a player and no human ends up owning the fleet.
      let aiOwner = null;
      if (PlayerCtor) {
        const cmdId = w.players.reduce((m, p) => Math.max(m, p.id), -1) + 1;
        aiOwner = w.addPlayer(new PlayerCtor(cmdId, team, { human: false, credits: 0, color: baseP?.color, difficulty: matchDiff, name: 'Fleet Command' }));
        aiOwner.sfCommander = true;
      }
      aiOwner = aiOwner || aiPilots[0] || baseP;
      const fleet = fleetForFaction(facName);
      this.teamState.set(team.id, {
        index: i,
        team,
        owner: aiOwner,
        aiPilots,
        aiWaveSeq: 0,
        fleet,
        anchor,
        midAnchor,
        stageAnchor,
        score: 0,
        tier: 0, // Fleet Battle: 0=none, 1=light frigates, 2=heavy frigates, 3=flagship
        hangarShip: null,
        flagship: null,
        capitals: [], // Fleet Battle: the side's capital ships cruising in their lanes
        frigates: [],
        escorts: [],
        raider: null,
        corvetteRespawnTimer: 75,
        raiderRespawnTimer: 75,
        heroActives: [],
        heroCooldown: 0,
        aiFighters: [],
        aiBombers: [],
        launchSeq: 0
      });
      team.station = null;
    }

    for (const p of w.players) {
      if (p.id < 0 || p.sfCommander) continue;
      this.playerState.set(p.id, {
        player: p,
        bp: 0,
        score: 0, // every BP earned this battle, spent or not: what the scoreboard ranks by (rankRows)
        scoreAt: 0, // when the score last went up, for the tie-break
        capDmgAccum: 0,
        rearmAccum: 0,
        kills: 0,
        assists: 0,
        deaths: 0,
        hardpoints: 0,
        squad: null,
        respawnTimer: 0,
        needsPick: !!p.human,
        lastShipKey: null
      });
    }

    if (this.kind === 'bf2_fleet_battle') {
      this.setupBf2FleetBattle();
    } else if (this.kind === 'deep_strike') {
      this.setupDeepStrike(this.options);
    } else {
      this.setupFleetBattle();
    }
  }

  // The pre-match Hangar timer has run out (or a test starts the battle): everything jumps in together. A Fleet
  // Battle's fleets, the opening AI squadrons, and every pilot in the squadron they picked in the Hangar (or the last
  // one they flew, or the first on the list, if they picked none).
  beginLiveBattle() {
    if (this.matchLive) return;
    this.matchLive = true;
    this.preMatchTimer = 0;
    const bf2 = this.kind === 'bf2_fleet_battle';
    if (bf2) this.bf2Launch();
    // (a Fleet Battle's opening lasts until its command ships are in, bf2fleet.js bf2Launch)
    const open = this.world.sfNoOpening ? 0 : Math.max(OPENING[this.kind] || 0, bf2 ? (this.bf2ArrivedBy || 0) - this.world.time + OPENING_AFTER : 0);
    this.openingUntil = this.world.time + open;
    // Flash Action's Hangar ships have waited in hyperspace through the Hangar (starfighterfleet.js): now they come in.
    for (const st of this.teamState.values()) {
      const hs = st.hangarShip;
      if (hs?.hyper && !hs.hyper.out) hs.hyper.holdUntil = this.world.time + (OPENING_HANGARS[st.index] ?? 0) * Math.min(1, open);
    }
    for (const st of this.teamState.values()) {
      // All opening squadrons jump in via hyperspace so the battle feels like both forces arriving. A Flash Action side
      // opens with every AI seat filled, so its dogfight is a full one from the start.
      const humans = [...this.playerState.values()].filter(x => x.player.human && x.player.team === st.team).length;
      this.spawnAiWave(st, false, bf2 ? 8 : this.kind === 'flash_action' ? Math.max(0, sfSquadsPerSide(this.kind) - humans) : 2);
    }
    for (const ps of this.playerState.values()) {
      if (!ps.player.human || ps.player.left || (ps.squad && !ps.squad.dead)) continue;
      const st = this.teamState.get(ps.player.team?.id);
      if (!st) continue;
      const roster = rosterForFaction(st.team.factionName || st.team.faction || ps.player.factionName);
      // (a pick can fail by now: two pilots of a side may both have picked its one Hero; the free craft never does)
      const free = roster.find(r => !r.bp)?.key,
        keys = [ps.queuedShip, ps.lastShipKey, free].filter((k, i, a) => k && a.indexOf(k) === i && roster.some(r => r.key === k));
      ps.queuedShip = null;
      for (const key of keys) if (this.spawnPlayerSquadron(ps.player, key).ok) break;
    }
    if (this.kind === 'deep_strike') this.deepStrikeBanner();
    if (open > 0) this.world.onEvent('sfOpening', { duration: open, kind: this.kind, variant: this.variant || null });
  }

  // Called by lockstep command `sfSpawn` (or directly in SP) when a human player picks a squadron from the Hangar Picker.
  spawnPlayerSquadron(player, shipKey) {
    if (!player || this.world.winner) return { ok: false, why: 'Battle ended' };
    const ps = this.playerState.get(player.id);
    const st = this.teamState.get(player.team?.id);
    if (!ps || !st) return { ok: false, why: 'Invalid player' };
    if (ps.respawnTimer > 0) return { ok: false, why: 'Not ready to launch yet' };
    if (ps.squad && !ps.squad.dead) return { ok: false, why: 'Squadron still active' };

    const roster = rosterForFaction(st.team.factionName || st.team.faction || player.factionName);
    const entry = roster.find(r => r.key === shipKey);
    if (!entry) return { ok: false, why: 'Ship unavailable' };

    const humansOnTeam = [...this.playerState.values()].filter(x => x.player.human && x.player.team === st.team).length;
    const maxHeroes = humansOnTeam >= 4 ? 2 : 1;
    st.heroActives = st.heroActives.filter(h => h && !h.dead && (!h.isSquad || h.fighters.some(f => !f.dead)));
    // Elite and Hero craft both cost Battle Points; only Heroes have a team limit and cooldown.
    if (entry.bp > 0 && ps.bp < entry.bp) return { ok: false, why: `Needs ${entry.bp} BP` };
    if (entry.hero) {
      if (st.heroActives.length >= maxHeroes) return { ok: false, why: maxHeroes > 1 ? 'Your team already has two Heroes out' : 'Your team already has a Hero out' };
      if (st.heroCooldown > 0) return { ok: false, why: `Hero ready in ${seconds(st.heroCooldown).toLowerCase()}` };
    }

    const t = db.type(entry.key);
    if (!t) return { ok: false, why: 'Unit type missing' };

    // Before the pre-match timer runs out a pick is only remembered: every pilot jumps in together when it does.
    if (!this.matchLive && this.preMatchTimer > 0) {
      ps.queuedShip = entry.key;
      return { ok: true, queued: true };
    }

    // Pilots jump in clear of enemies and of their own fleet's hulls (starfighterfleet.js).
    const at = this.launchPoint(st);
    const sq = this.world.spawn(t, player, at.x, at.y, at.heading);
    if (!sq) return { ok: false, why: 'Spawn failed' };
    normalizeSquadStats(sq, !!entry.hero);

    // A pilot's jump waits out the opening, so they come in as it ends.
    const hold = Math.max(0, (this.openingUntil || 0) - OPENING_RIDE - this.world.time);
    // Spawn protection: the whole jump plus 4.5s of flight after it (firing ends it early, see sim.js).
    const protectUntil = this.world.time + hold + HYPER.frames / LOGIC_FPS + SPAWN_PROTECT_AFTER_JUMP;
    // (Some squadrons stack their craft one above another: they keep their heights round their leader's.)
    const crew = sq.isSquad ? sq.fighters : [sq],
      z0 = crew[0].slot?.z || 0;
    for (const f of crew) {
      f.spawnProtectUntil = protectUntil;
      f.z = at.z + (f.slot?.z || 0) - z0;
    }

    // Use EaW's native hyperspace jump-in so the player's camera rides their squadron out of hyperspace into battle.
    this.jumpIn(sq, { now: true, hold });

    if (entry.bp > 0) ps.bp = Math.max(0, ps.bp - entry.bp);
    if (entry.hero) st.heroActives.push(sq);
    sq.sfPlayerOwner = player.id;
    ps.squad = sq;
    ps.needsPick = false;
    ps.lastShipKey = entry.key;

    this.world.onEvent('sfPlayerSpawned', { player, squad: sq, entry });
    return { ok: true, squad: sq };
  }

  onPlayerLeft(player) {
    if (!player) return;
    const ps = this.playerState.get(player.id);
    if (ps) {
      ps.squad = null;
      ps.needsPick = false;
    }
    const st = this.teamState.get(player.team?.id);
    if (st) st.heroActives = st.heroActives.filter(h => h && !h.dead && h.player !== player);
  }

  // BP to spend, and the same to the score that ranks the pilot.
  earn(ps, amount) {
    if (!(amount > 0)) return;
    ps.bp += amount;
    ps.score = (ps.score || 0) + amount;
    ps.scoreAt = this.time;
  }

  awardBP(player, amount, reason = '') {
    if (!player) return;
    const ps = this.playerState.get(player.id);
    if (!ps) return;
    this.earn(ps, amount);
    if (player.human) this.world.onEvent('sfScore', { player, bp: amount, totalBp: ps.bp, reason });
  }

  onCapitalDamaged(victim, attacker, amount) {
    // (once the battle is won nothing more is scored: the ending is only to be watched)
    if (!this.started || this.world.winner || !victim || victim.isFighter || victim.sfInvincible || !(amount > 0)) return;
    const victimTeam = victim.player?.team;
    const atkPlayer = attacker?.player || (attacker?.team ? attacker : null);
    if (!victimTeam || !atkPlayer?.team || atkPlayer.team === victimTeam) return;
    const ps = this.playerState.get(atkPlayer.id);
    if (ps) {
      ps.capDmgAccum = (ps.capDmgAccum || 0) + amount;
      const bpGain = Math.floor(ps.capDmgAccum / 25);
      if (bpGain > 0) {
        ps.capDmgAccum -= bpGain * 25;
        this.earn(ps, bpGain);
      }
    }
    // Flash Action: wearing down the ships of the side under attack moves morale, so an attack that is hurting the
    // enemy fleet holds its push even before anything breaks.
    const per = DAMAGE_MORALE[victim.sfRole];
    if (this.kind === 'flash_action' && this.phase !== 'dogfight' && per && victim.maxHealth > 0) {
      const atkSt = this.teamState.get(atkPlayer.team.id);
      if (atkSt && atkSt.index === this.attackerTeamIdx) this.shiftMorale(atkSt.index, (Math.min(amount, victim.maxHealth) / victim.maxHealth) * per);
    }
    // Fire one-shot "Victory Near" voice cue when an enemy Flagship drops below 30% hull.
    if (victim.sfRole === 'flagship' && victim.maxHealth > 0 && victim.health / victim.maxHealth < 0.3) {
      const key = `flag_${victimTeam.id}`;
      if (!this.victoryNearFired.has(key)) {
        this.victoryNearFired.add(key);
        this.world.onEvent('sfVictoryNear', { teamId: atkPlayer.team.id });
      }
    }
  }

  onHardpointDestroyed(hp, attacker) {
    if (!this.started || this.world.winner || !hp?.unit || !attacker) return;
    const victimTeam = hp.unit.player?.team;
    const atkPlayer = attacker.player || (attacker.team ? attacker : null);
    const atkTeam = atkPlayer?.team;
    if (!victimTeam || !atkTeam || victimTeam === atkTeam) return;
    const atkSt = this.teamState.get(atkTeam.id);
    if (atkPlayer) this.awardBP(atkPlayer, 100, 'HARDPOINT DESTROYED');
    const ps = atkPlayer && this.playerState.get(atkPlayer.id);
    if (ps) ps.hardpoints++;
    if (atkSt) this.shiftMorale(atkSt.index, 4);
  }

  onUnitKilled(u, attacker) {
    if (!this.started || !u || this.world.winner) return;
    const victimTeam = u.player?.team;
    const atkPlayer = attacker ? attacker.player || (attacker.team ? attacker : null) : null;
    const atkTeam = atkPlayer?.team;
    const atkSt = atkTeam && this.teamState.get(atkTeam.id);
    const vicSt = victimTeam && this.teamState.get(victimTeam.id);

    // Track Hero death -> start cooldown
    // (an AI pilot's Hero lost only holds back the AI's next one: the pilots' own slot is not theirs to cool down)
    if (vicSt && vicSt.heroActives.length) {
      const lost = vicSt.heroActives.filter(h => !(h && !h.dead && (!h.isSquad || h.fighters.some(f => !f.dead))));
      vicSt.heroActives = vicSt.heroActives.filter(h => !lost.includes(h));
      if (lost.some(h => h?.player?.human)) vicSt.heroCooldown = HERO_COOLDOWN_S;
      else if (lost.length) vicSt.aiHeroCooldown = HERO_COOLDOWN_S;
    }

    // Track player fighter death & squadron wipe -> trigger Killer Death Cam + Hangar Respawn Picker
    const hitFrom = u.hitFrom && atkPlayer && u.hitFrom.player === atkPlayer ? u.hitFrom : attacker;
    const killerUnit = hitFrom && hitFrom.x !== undefined && !hitFrom.dead ? hitFrom : null;
    const killerType = killerUnit && (killerUnit.squad?.type || killerUnit.type);
    const killerCraft = killerType ? displayName(killerType) : null;
    const killerPilot = killerUnit?.player && !killerUnit.player.sfCommander && killerUnit.isFighter ? killerUnit.player.name : null;
    const killerName = killerCraft ? (killerPilot ? `${killerPilot} · ${killerCraft}` : killerCraft).toUpperCase() : null;
    for (const ps of this.playerState.values()) {
      if (ps.squad && (ps.squad === u || ps.squad === u.squad)) {
        if (u.isFighter && (u.sfPiloted || !ps.squad.isSquad)) ps.deaths++;
        const alive = ps.squad.isSquad ? ps.squad.fighters.some(f => !f.dead) : !ps.squad.dead;
        if (!alive) {
          ps.squad = null;
          const hangarAlive = this.teamHangarAlive(vicSt);
          ps.respawnTimer = hangarAlive ? RESPAWN_DELAY_BASE : RESPAWN_DELAY_NO_HANGAR;
          ps.needsPick = true;
          this.world.onEvent('sfSquadWiped', { player: ps.player, respawnTimer: ps.respawnTimer, killer: killerUnit, killerName });
        }
      }
    }

    // An AI pilot dies as a pilot does: when the craft leading its squadron is lost (a wingman lost is not a death).
    if (u.isFighter && u.player && !u.player.human && (!u.squad?.isSquad || u.sfLed)) {
      const vicPs = this.playerState.get(u.player.id);
      if (vicPs) vicPs.deaths++;
    }

    if (this.kind === 'deep_strike') {
      this.deepStrikeKill(u, vicSt);
      if (this.world.winner) return;
    } else if (this.kind === 'bf2_fleet_battle') {
      this.bf2Kill(u, vicSt);
      if (this.world.winner) return;
    }

    if (!atkSt || !vicSt || atkSt === vicSt) {
      // Still check flagship death even on self-destruct/collision
      if (vicSt && u === vicSt.flagship) this.declareVictory(this.otherTeam(vicSt));
      return;
    }

    // Award Battle Points to both human pilots and AI pilots (human kills emit HUD toast; AI pilots spend BP to spawn Hero ships.)
    // Morale shifts in Fleet Battle are paced for ~10-14 minute tug-of-war battles.
    if (u.isFighter) {
      // Only a bomber of a strike event is an intercept; any other bomber is a kill like a fighter.
      const intercept = !!u.sfEventBomber;
      const isHumanVictim = !!u.player?.human;
      const bp = intercept ? 120 : 80;
      // (a fighter kill goes in the pilot's kill feed, not the objective line: noteKill says it)
      if (atkPlayer) this.awardBP(atkPlayer, bp, intercept ? 'BOMBER INTERCEPT' : '');
      this.noteKill(u, atkPlayer, intercept ? 0 : bp);
      const ps = atkPlayer && this.playerState.get(atkPlayer.id);
      if (ps) ps.kills++;
      let gain = isHumanVictim ? FA_MORALE.humanFighter : intercept ? FA_MORALE.bomber : FA_MORALE.fighter;
      // A pilot's third kill in a short time is a streak, worth a little more.
      if (ps && this.kind === 'flash_action') {
        ps.recentKills = (ps.recentKills || []).filter(t => this.time - t < STREAK_WINDOW);
        ps.recentKills.push(this.time);
        if (ps.recentKills.length >= 3) {
          gain += FA_MORALE.streak;
          ps.recentKills = [];
        }
      }
      this.shiftMorale(atkSt.index, gain);
    } else if (u.sfRole === 'escort' || u.sfRole === 'raider') {
      if (atkPlayer) this.awardBP(atkPlayer, 180, u.sfCruiser ? 'ESCORT DESTROYED' : 'CORVETTE DESTROYED');
      this.noteKill(u, atkPlayer, 0);
      this.shiftMorale(atkSt.index, u.sfRole === 'raider' ? 22 : 14);
    } else if (u.sfTransport) {
      if (atkPlayer) this.awardBP(atkPlayer, 250, 'TRANSPORT DESTROYED');
      this.noteKill(u, atkPlayer, 0);
    } else if (u.sfRole === 'frigate') {
      if (atkPlayer) this.awardBP(atkPlayer, 250, 'FRIGATE DESTROYED');
      this.noteKill(u, atkPlayer, 0);
      this.shiftMorale(atkSt.index, 18);
      this.checkFleetBattleTierAdvance(vicSt, atkSt);
    } else if (u.sfRole === 'capital') {
      if (atkPlayer) this.awardBP(atkPlayer, 350, 'CAPITAL SHIP DESTROYED');
      this.noteKill(u, atkPlayer, 0);
    } else if (u.sfRole === 'flagship') {
      if (atkPlayer) this.awardBP(atkPlayer, 500, 'FLAGSHIP DESTROYED');
      this.declareVictory(atkSt);
    }
  }

  // Flash Action's clock has run out: the side that has broken more of the other's tiers wins, then the one whose
  // enemy Flagship is worse hurt, then the one morale favours, then the one with more kills, then the higher total
  // score, then the one that lost fewer pilots, then the side defending at the end (in a dogfight, the side that
  // defended last; at the very start, the first side).
  timeWinner() {
    const [a, b] = this.teams.map(t => this.teamState.get(t.id));
    if (this.kind === 'bf2_fleet_battle') return this.bf2TimeWinner(a, b);
    // How far a side has got into the other's fleet: the tiers the other has had to send, less one still standing.
    const taken = en => Math.max(0, (en.tier || 0) - ((en.tier >= 3 ? en.flagship && !en.flagship.dead : en.frigates.some(f => f && !f.dead)) ? 1 : 0));
    const hurt = en => (en.flagship && !en.flagship.dead && en.flagship.maxHealth > 0 ? 1 - en.flagship.health / en.flagship.maxHealth : 0);
    const sum = (st, k) => [...this.playerState.values()].filter(ps => ps.player.team === st.team).reduce((n, ps) => n + (ps[k] || 0), 0);
    const holding = st => (this.attackerTeamIdx === 0 || this.attackerTeamIdx === 1 ? st.index !== this.attackerTeamIdx : st.index === 0);
    const score = [
      [taken(b), taken(a)],
      [hurt(b), hurt(a)],
      [this.morale, -this.morale],
      [sum(a, 'kills'), sum(b, 'kills')],
      [sum(a, 'score'), sum(b, 'score')],
      [sum(b, 'deaths'), sum(a, 'deaths')],
      [holding(a) ? 1 : 0, holding(b) ? 1 : 0]
    ];
    for (const [x, y] of score) if (Math.abs(x - y) > 1e-6) return x > y ? a : b;
    return a;
  }

  // A side's name as players know it: its faction row's (the Confederacy, not the engine's REBEL).
  sideName(st) {
    const row = SF_FACTIONS[st?.fleet?.identity];
    return row?.short || row?.label || st?.team?.factionName || st?.team?.faction || 'Fleet';
  }

  // The kill feed: the pilot who made a kill is told so quietly ("KILL · TIE FIGHTER +80"), and so is every other
  // pilot of that side who hit it in the last ASSIST_WINDOW seconds ("ASSIST", worth ASSIST_BP).
  noteKill(u, atkPlayer, bp) {
    const name = displayName(u.type);
    // (no points here: the reward line has told the killer already, so only the assists are left to say)
    if (atkPlayer?.human && bp) this.world.onEvent('sfKillNote', { player: atkPlayer, kind: 'kill', name, bp });
    if (!u.sfHitBy) return;
    for (const [id, at] of u.sfHitBy) {
      if (id === atkPlayer?.id || this.world.time - at > ASSIST_WINDOW) continue;
      const ps = this.playerState.get(id);
      if (!ps || ps.player.team === u.player?.team) continue;
      ps.assists = (ps.assists || 0) + 1;
      this.earn(ps, ASSIST_BP);
      this.world.onEvent('sfKillNote', { player: ps.player, kind: 'assist', name, bp: ASSIST_BP });
    }
  }

  // Where a side's pilots repair and re-arm: its Hangar ship, else its Flagship (or Deep Strike target), else its
  // launch point. There is nowhere to in a Fleet Battle: a pilot makes their ordnance last until they are shot down.
  homeOf(st) {
    if (this.kind === 'bf2_fleet_battle') return null;
    return [st.hangarShip, st.flagship, st.target].find(u => u && !u.dead) || st.stageAnchor;
  }

  otherTeam(st) {
    for (const o of this.teamState.values()) if (o !== st) return o;
    return null;
  }

  teamHangarAlive(st) {
    // Deep Strike's defenders respawn at full pace whatever happens to the target's hangar.
    if (this.kind === 'deep_strike' || !st || !st.flagship || st.flagship.dead) return true;
    const hangars = (st.flagship.hardpoints || []).filter(h => /HANGAR|FIGHTER/i.test(h.kind || h.def?.name || ''));
    return !hangars.length || hangars.some(h => h.alive);
  }

  declareVictory(winSt) {
    if (!winSt || this.world.winner) return;
    const loseSt = this.otherTeam(winSt);
    if (loseSt) loseSt.team.defeated = true;
    this.world.winner = winSt.team;
    this.world.onEvent('sfEndCutscene', { winnerTeamId: winSt.team.id, ...this.beginEnding(winSt, loseSt) });
    this.world.onEvent('gameover', { winner: winSt.team });
  }

  // Flash Action morale: team 0 pushes toward +100, team 1 toward -100.
  // Filling the morale bar to 100% on the defending/dogfighting side always flips Offense immediately.
  shiftMorale(teamIdx, amount) {
    if (this.kind !== 'flash_action' || this.world.winner) return;
    const sign = teamIdx === 0 ? 1 : -1;
    this.morale = Math.max(-100, Math.min(100, this.morale + sign * amount));
    if (this.phase !== 'dogfight') this.morale = this.attackerTeamIdx === 0 ? Math.min(FA_LEAD, this.morale) : Math.max(-FA_LEAD, this.morale);
    if (this.phase === 'dogfight') {
      if (this.morale >= 100) this.beginOffense(0);
      else if (this.morale <= -100) this.beginOffense(1);
    } else if (this.attackerTeamIdx === 0 && this.morale <= -100) {
      this.beginOffense(1);
    } else if (this.attackerTeamIdx === 1 && this.morale >= 100) {
      this.beginOffense(0);
    }
  }

  beginOffense(atkIdx) {
    const atkSt = this.teams[atkIdx] && this.teamState.get(this.teams[atkIdx].id);
    const defSt = this.teams[1 - atkIdx] && this.teamState.get(this.teams[1 - atkIdx].id);
    if (!atkSt || !defSt) return;
    // The other side's bomber strike ends with its offense: its bombers jump out.
    if (this.activeEvent?.kind === 'bomber_raid' && this.activeEvent.attackerTeamId !== atkSt.team.id) {
      this.withdrawStrike(defSt.aiBombers.flatMap(sq => (!sq || sq.dead ? [] : sq.isSquad ? [...sq.fighters] : [sq])));
      defSt.aiBombers = [];
      this.activeEvent = null;
    }
    this.attackerTeamIdx = atkIdx;
    this.offenseRound++;
    this.morale = 0;
    this.eventTimer = this.time > 600 ? 25 : 35; // Guarantee 1st Bomber Strike arrives promptly into each offense push

    // Spawn offensive Raider Escort for attackers if missing
    if (!atkSt.raider || atkSt.raider.dead) {
      const dir = atkSt.index === 0 ? 1 : -1;
      atkSt.raider = this.spawnCapital(
        atkSt.owner,
        atkSt.fleet.raider,
        atkSt.midAnchor.x + dir * 160,
        atkSt.midAnchor.y,
        atkSt.anchor.heading,
        0.85,
        'raider',
        true
      );
    }

    // Check if defenders need their next reinforcement tier jumped in.
    const hasLiveFrigates = defSt.frigates.some(f => f && !f.dead);
    const hasLiveFlagship = !!(defSt.flagship && !defSt.flagship.dead);
    let warped = false;
    if (defSt.tier === 0) {
      this.warpInDefenseTier(defSt, 1);
      warped = true;
    } else if (defSt.tier === 1 && !hasLiveFrigates) {
      this.warpInDefenseTier(defSt, 2);
      warped = true;
    } else if (defSt.tier === 2 && !hasLiveFrigates && !hasLiveFlagship) {
      this.warpInDefenseTier(defSt, 3);
      warped = true;
    }

    this.phase = defSt.tier >= 3 ? 'flagship' : defSt.tier === 2 ? 'heavy_frigates' : 'light_frigates';
    // Scale offense timers progressively shorter as phases go on (-20s per push after round 2) so matches never drag forever.
    const decay = Math.max(0, this.offenseRound - 2) * 20;
    this.phaseTimer = defSt.tier >= 3 ? Math.max(120, 240 - decay) : Math.max(90, 210 - decay);
    if (!warped) {
      this.world.onEvent('sfPhaseBanner', {
        attackerTeamId: atkSt.team.id,
        atkTitle: 'WE HAVE THE OFFENSE',
        atkSubtitle: this.phase === 'flagship' ? 'DESTROY THE FLAGSHIP' : this.phase === 'heavy_frigates' ? 'DESTROY THE HEAVY FRIGATES' : 'DESTROY THE LIGHT FRIGATES',
        defTitle: 'THEY HAVE THE OFFENSE',
        defSubtitle: this.phase === 'flagship' ? 'PROTECT THE FLAGSHIP' : this.phase === 'heavy_frigates' ? 'PROTECT THE HEAVY FRIGATES' : 'PROTECT THE LIGHT FRIGATES'
      });
    }
  }

  checkFleetBattleTierAdvance(defSt, atkSt) {
    if (this.kind !== 'flash_action' || this.world.winner) return;
    // only jump in the next enemy tier immediately if atkSt is actively ON OFFENSE.
    // If defenders finish off a weakened enemy frigate while on defense, the next tier waits until they flip back to offense.
    if (atkSt.index !== this.attackerTeamIdx) return;
    const aliveFrigates = defSt.frigates.some(f => f && !f.dead);
    if (aliveFrigates) return;
    if (defSt.tier === 1) {
      this.warpInDefenseTier(defSt, 2);
      this.phase = 'heavy_frigates';
      this.morale = 0;
      this.phaseTimer = Math.max(90, 210 - Math.max(0, this.offenseRound - 2) * 20);
    } else if (defSt.tier === 2) {
      this.warpInDefenseTier(defSt, 3);
      this.phase = 'flagship';
      this.morale = 0;
      this.phaseTimer = Math.max(120, 240 - Math.max(0, this.offenseRound - 2) * 20);
    }
  }

  update(dt) {
    if (!this.started) return;
    if (this.world.winner) return this.updateEnding(dt);
    // 10s Pre-Match Hangar Lobby countdown before battle goes live (or early launch in SP)
    if (!this.matchLive) {
      if (this.preMatchTimer > 0 && !this.preMatchWait) this.preMatchTimer = Math.max(0, this.preMatchTimer - dt);
      if (this.kind !== 'bf2_fleet_battle') this.holdFleetFormation();
      if (this.preMatchTimer > 0) return;
      this.beginLiveBattle();
    }
    this.time += dt;
    if ((this.kind === 'flash_action' && this.time >= FA_MATCH_TIME) || (this.kind === 'bf2_fleet_battle' && this.time >= BF2_MATCH_TIME)) {
      this.endReason = 'time';
      this.declareVictory(this.timeWinner());
      return;
    }
    if (this.kind === 'flash_action' && this.phaseTimer > 0) {
      this.phaseTimer = Math.max(0, this.phaseTimer - dt);
      if (this.phaseTimer <= 0) {
        if (this.phase === 'dogfight') {
          this.beginOffense(this.morale >= 0 ? 0 : 1);
        } else {
          // Offensive timer expired -> Defenders counter-attack.
          this.beginOffense(1 - this.attackerTeamIdx);
        }
      }
    }
    if (this.kind === 'deep_strike') {
      this.updateDeepStrike(dt);
      if (this.world.winner) return;
    } else if (this.kind === 'bf2_fleet_battle') {
      this.updateBf2(dt);
      if (this.world.winner) return;
    }
    if (this.cutsceneTimer > 0) {
      this.cutsceneTimer = Math.max(0, this.cutsceneTimer - dt);
      if (this.cutsceneTimer <= 0) this.cutsceneInfo = null;
    }

    // Tick player respawn timers & Hangar repair/re-arm (gradual re-arm after 5s out of combat)
    for (const ps of this.playerState.values()) {
      if (ps.respawnTimer > 0) ps.respawnTimer = Math.max(0, ps.respawnTimer - dt);
      const st = this.teamState.get(ps.player.team?.id);
      if (ps.squad && !ps.squad.dead && st) {
        const lead = ps.squad.isSquad ? ps.squad.fighters.find(f => !f.dead) : ps.squad;
        const home = this.homeOf(st);
        const outOfCombat = this.world.time - (lead?.lastHitTime ?? -99) >= 5.0;
        if (lead && home && outOfCombat && (home.type ? this.hullGap(lead, home) < 300 : Math.hypot(lead.x - home.x, lead.y - home.y) < 300)) {
          lead.sfRepairing = true;
          lead.health = Math.min(lead.maxHealth, lead.health + lead.maxHealth * 0.14 * dt);
          if (lead.maxShield > 0) lead.shield = Math.min(lead.maxShield, lead.shield + lead.maxShield * 0.2 * dt);
          const prof = starfighterProfileForType(lead.type);
          const capMax = prof.torpMax || 0;
          if (capMax > 0) {
            const rate = prof.ordnanceKind === 'missile' ? 2.0 : 1.0;
            ps.rearmAccum = (ps.rearmAccum || 0) + rate * dt;
            const add = Math.floor(ps.rearmAccum);
            if (add > 0) {
              ps.rearmAccum -= add;
              if (lead.fstate) lead.fstate.torpAmmo = Math.min(capMax, (lead.fstate.torpAmmo ?? capMax) + add);
              if (ps.squad.direct) ps.squad.direct.rearmAdd = (ps.squad.direct.rearmAdd || 0) + add;
            }
          }
        } else if (lead) {
          lead.sfRepairing = false;
          ps.rearmAccum = 0;
        }
      }
    }

    // Tick per-team Hero cooldowns and Corvette respawns
    for (const st of this.teamState.values()) {
      if (st.heroCooldown > 0) st.heroCooldown = Math.max(0, st.heroCooldown - dt);
      if (st.aiHeroCooldown > 0) st.aiHeroCooldown = Math.max(0, st.aiHeroCooldown - dt);
      st.frigates = st.frigates.filter(f => f && !f.dead);
      st.capitals = st.capitals.filter(c => c && !c.dead);
      st.escorts = st.escorts.filter(e => e && !e.dead);
      st.aiFighters = st.aiFighters.filter(sq => sq && !sq.dead);
      st.aiBombers = st.aiBombers.filter(sq => sq && !sq.dead);

      // Fleet Battle Defense Escort respawn timers (75s) when destroyed mid-phase
      if (this.kind === 'flash_action') {
        const wantEscorts = st.tier >= 3 ? 3 : st.tier >= 1 ? 1 : 0;
        // The Flagship's screen comes back once at most: a last stand can be broken.
        const spent = st.tier >= 3 && (st.flagEscortRespawns || 0) >= 1;
        if (wantEscorts > 0 && !spent && st.escorts.length < wantEscorts && (st.frigates.length > 0 || (st.flagship && !st.flagship.dead))) {
          st.corvetteRespawnTimer -= dt;
          if (st.corvetteRespawnTimer <= 0) {
            st.corvetteRespawnTimer = 75;
            if (st.tier >= 3) st.flagEscortRespawns = (st.flagEscortRespawns || 0) + 1;
            const dir = st.index === 0 ? 1 : -1;
            const base = st.tier >= 3 ? st.anchor : st.midAnchor;
            const e = this.spawnCapital(st.owner, this.pickFor(st, 'escortFrigate'), base.x + dir * 200, base.y + (simRandom() - 0.5) * 320, st.anchor.heading, st.tier >= 3 ? 0.8 : 0.9, 'escort', true);
            if (e) st.escorts.push(e);
          }
        }
      }
    }

    // Regular AI Fighter waves only (scale down AI fighters as more human pilots join).
    // Bombers are not regular spawns: they arrive as high-damage special Protect/Intercept events.
    this.fighterWaveTimer -= dt;
    if (this.fighterWaveTimer <= 0) {
      // Each side flies sfSquadsPerSide squadrons (16 Fleet Battle, 10 Flash Action, 5 Deep Strike): AI squadrons fill
      // the seats human pilots leave, so a full side of players flies no AI squadrons.
      const bf2 = this.kind === 'bf2_fleet_battle';
      this.fighterWaveTimer = (bf2 ? 7 : 18) * (0.7 + simRandom() * 0.6);
      for (const st of this.teamState.values()) {
        const humans = [...this.playerState.values()].filter(x => x.player.human && x.player.team === st.team).length;
        const targetAi = Math.max(0, sfSquadsPerSide(this.kind) - humans);
        const have = st.aiFighters.length;
        if (have < targetAi) this.spawnAiWave(st, false, bf2 ? Math.min(3, targetAi - have) : 1);
      }
    }

    // Special Tactical Events:
    // - Fleet Battle: High-damage Bomber Strike Event every ~75s during Offense phases (Protect vs Intercept.)
    // - Deep Strike: the same for the attackers only
    if (this.activeEvent) {
      this.activeEvent.units = this.activeEvent.units.filter(u => u && !u.dead);
      const over = this.time >= this.activeEvent.expiresAt;
      if (over && this.kind === 'deep_strike') this.withdrawStrike(this.activeEvent.units);
      if (!this.activeEvent.units.length || over) this.activeEvent = null;
    }
    // Bomber strikes: Flash Action's side on offense, or Deep Strike's attackers. A Fleet Battle has corvettes instead.
    const canRunEvent = this.kind !== 'bf2_fleet_battle' && this.phase !== 'dogfight' && this.attackerTeamIdx >= 0;
    // Flash Action's timer waits for the last strike to be over. Deep Strike's runs all the time, and one held back does
    // not put off the next: they are due DS_STRIKE_EVERY apart all through the raid.
    const steady = this.kind === 'deep_strike';
    if (canRunEvent && (steady || !this.activeEvent)) {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) {
        const atkSt = this.teams[this.attackerTeamIdx] && this.teamState.get(this.teams[this.attackerTeamIdx].id);
        this.strikeDueAt ??= this.time;
        // The attacking commander may hold the strike a few seconds at a time for an opening (starfighterai.js).
        if (this.activeEvent) this.eventTimer = 1;
        else if (atkSt && this.holdBomberStrike(atkSt)) this.eventTimer = 3;
        else {
          this.eventTimer = steady ? DS_STRIKE_EVERY - (this.time - this.strikeDueAt) : this.time > 600 ? 50 : 75;
          this.strikeDueAt = null;
          if (atkSt) this.triggerBomberStrikeEvent(atkSt);
        }
      }
    }

    // Direct AI Bomber waves with strict priority: Anti-Fighter Escorts -> Frigates -> Flagship
    // and keep Flagships / Frigates / Escorts on station so they never clump or rush to wipe each other out.
    this.aiOrderTimer -= dt;
    if (this.aiOrderTimer <= 0) {
      this.aiOrderTimer = 2.0;
      this.directAiWaves();
      if (this.kind === 'bf2_fleet_battle') this.driveLanes();
      else this.holdFleetFormation();
      this.moveAnchors();
    }
  }

  getHudState(player) {
    if (!this.started || this.teams.length < 2) return null;
    const t0 = this.teamState.get(this.teams[0].id);
    const t1 = this.teamState.get(this.teams[1].id);
    const mySt = player && this.teamState.get(player.team?.id);
    const enSt = mySt && this.otherTeam(mySt);
    const ps = player && this.playerState.get(player.id);

    const objectives = [];
    const arrived = u => !!(u && !u.dead && !(u.hyper && !u.hyper.shown));
    // While a Deep Strike's key systems are the objective they are marked, and the target they are on is not.
    const systems = this.kind === 'deep_strike' && this.dsPhase === 2 ? (this.deepStrikeSides().def?.target?.sfSystems || []).filter(h => h.alive) : [];
    const mark = (u, label, color) => objectives.push({ x: u.x, y: u.y, z: u.z || 0, label, color });
    const convoy = this.variant === 'convoy';
    if (convoy && mySt) {
      // The ships this phase is about, the convoy itself while they are its escorts, and where it is going.
      const foe = !!enSt?.target;
      for (const u of this.deepStrikeShips()) if (arrived(u)) mark(u, foe ? (u.sfTransport ? 'TRANSPORT' : 'ESCORT') : 'PROTECT', foe ? '#ff5a36' : '#7dff9c');
      const lead = this.deepStrikeSides().def?.target;
      if (this.dsPhase === 1 && arrived(lead)) mark(lead, 'CONVOY', foe ? '#ff9a3c' : '#7dff9c');
      if (this.jumpPoint) mark(this.jumpPoint, 'JUMP POINT', '#ffd87a');
    }
    if (enSt && !convoy) {
      for (const e of enSt.escorts)
        if (arrived(e)) objectives.push({ x: e.x, y: e.y, z: e.z || 0, label: e.sfFocus ? 'FOCUS FIRE' : 'CORVETTE', color: '#ff9a3c' });
      // A Fleet Battle's capital ships and frigates are scenery that cannot be destroyed: no markers for them.
      // Flash Action's raider: the corvette leading the push of the side on offense.
      if (this.kind === 'flash_action' && arrived(enSt.raider)) objectives.push({ x: enSt.raider.x, y: enSt.raider.y, z: enSt.raider.z || 0, label: 'RAIDER', color: '#ff9a3c' });
      if (this.kind !== 'bf2_fleet_battle') {
        for (const f of enSt.frigates) if (arrived(f)) objectives.push({ x: f.x, y: f.y, z: f.z || 0, label: f.sfCruiser ? 'CRUISER' : 'FRIGATE', color: '#ff5a36' });
        for (const c of enSt.capitals) if (arrived(c)) objectives.push({ x: c.x, y: c.y, z: c.z || 0, label: 'CAPITAL SHIP', color: '#ff4632' });
      }
      if (arrived(enSt.flagship)) {
        objectives.push({ x: enSt.flagship.x, y: enSt.flagship.y, z: enSt.flagship.z || 0, label: 'FLAGSHIP', color: '#ff3b30' });
      } else if (arrived(enSt.target) && !systems.length) {
        objectives.push({ x: enSt.target.x, y: enSt.target.y, z: enSt.target.z || 0, label: 'STARBASE', color: '#ff3b30' });
      }
    }
    if (mySt && this.kind === 'bf2_fleet_battle') {
      for (const e of mySt.escorts) if (arrived(e) && e.sfFocus) objectives.push({ x: e.x, y: e.y, z: e.z || 0, label: 'PROTECT', color: '#5cf2ff' });
    }
    // Flash Action's side on defense: what the enemy is after.
    const defending = this.kind === 'flash_action' && mySt && this.phase !== 'dogfight' && this.attackerTeamIdx >= 0 && mySt.index !== this.attackerTeamIdx;
    if (defending) {
      for (const f of mySt.frigates) if (arrived(f)) objectives.push({ x: f.x, y: f.y, z: f.z || 0, label: 'PROTECT', color: '#7dff9c' });
      if (mySt.tier >= 3 && arrived(mySt.flagship)) objectives.push({ x: mySt.flagship.x, y: mySt.flagship.y, z: mySt.flagship.z || 0, label: 'PROTECT FLAGSHIP', color: '#7dff9c' });
    }
    if (mySt && !convoy && arrived(mySt.target)) {
      if (!systems.length) objectives.push({ x: mySt.target.x, y: mySt.target.y, z: mySt.target.z || 0, label: 'PROTECT', color: '#7dff9c' });
      for (const f of mySt.frigates) if (arrived(f) && f.sfCruiser) objectives.push({ x: f.x, y: f.y, z: f.z || 0, label: 'PROTECT', color: '#7dff9c' });
    }
    for (const h of systems) {
      const mine = h.unit === mySt?.target;
      mark(h.worldPos({ x: 0, y: 0, z: 0 }), mine ? 'PROTECT SYSTEM' : 'SYSTEM', mine ? '#7dff9c' : '#ffb03c');
    }
    let activeEventLabel = this.activeEvent?.label || null;
    if (this.activeEvent) {
      const isFriendlyStrike = this.activeEvent.attackerTeamId === mySt?.team?.id;
      if (this.activeEvent.kind === 'bomber_raid') {
        activeEventLabel = isFriendlyStrike ? 'PROTECT FRIENDLY BOMBERS' : 'INTERCEPT ENEMY BOMBERS';
      }
      for (const u of this.activeEvent.units) {
        if (arrived(u))
          objectives.push({
            x: u.x,
            y: u.y,
            z: u.z || 0,
            label: isFriendlyStrike ? 'PROTECT' : 'INTERCEPT',
            color: isFriendlyStrike ? '#5cf2ff' : '#ff4b3e'
          });
      }
    }
    const home = mySt && this.homeOf(mySt);
    if (home && home !== mySt.target) objectives.push({ x: home.x, y: home.y, z: home.z || 0, label: 'HANGAR', color: '#5cf2ff' });

    const flagshipPct = st => (st?.flagship && !st.flagship.dead && st.flagship.maxHealth > 0 ? Math.round((st.flagship.health / st.flagship.maxHealth) * 100) : st?.tier >= 3 ? 0 : 100);

    return {
      kind: this.kind,
      phase: this.phase,
      phaseTimer: this.phaseTimer,
      matchTimeLeft:
        this.kind === 'flash_action' ? Math.max(0, FA_MATCH_TIME - this.time) : this.kind === 'bf2_fleet_battle' ? Math.max(0, BF2_MATCH_TIME - this.time) : null,
      nextStep: this.kind === 'flash_action' ? this.flashNextStep(mySt, enSt) : null,
      morale: this.morale,
      attackerTeamIdx: this.attackerTeamIdx,
      myTeamIdx: mySt?.index ?? 0,
      maxTickets: BF2_TICKETS,
      team0: { name: this.sideName(t0), score: t0.score, tickets: t0.tickets, flagshipPct: flagshipPct(t0), frigates: t0.frigates.length, escorts: t0.escorts.length, tier: t0.tier },
      team1: { name: this.sideName(t1), score: t1.score, tickets: t1.tickets, flagshipPct: flagshipPct(t1), frigates: t1.frigates.length, escorts: t1.escorts.length, tier: t1.tier },
      bp: ps?.bp ?? 0,
      kills: ps?.kills ?? 0,
      respawnTimer: ps?.respawnTimer ?? 0,
      preMatchTimer: this.matchLive ? 0 : this.preMatchTimer,
      preMatchWait: this.matchLive ? 0 : this.preMatchWait,
      canRearm: this.kind !== 'bf2_fleet_battle',
      needsPick: !!ps?.needsPick,
      queuedShip: ps?.queuedShip || null,
      heroCooldown: mySt?.heroCooldown ?? 0,
      heroActive: !!(mySt && mySt.heroActives.filter(h => h && !h.dead).length >= ([...this.playerState.values()].filter(x => x.player.human && x.player.team === mySt.team).length >= 4 ? 2 : 1)),
      activeEvent: activeEventLabel,
      cutscene: this.cutsceneTimer > 0 ? this.cutsceneInfo : null,
      deepStrike: this.kind === 'deep_strike' ? this.deepStrikeHud() : null,
      objectives
    };
  }

  // Flash Action: what the player's side has to do next, in a few words.
  flashNextStep(mySt, enSt) {
    if (!mySt || !enSt) return null;
    if (this.phase === 'dogfight') return 'WIN THE DOGFIGHT TO TAKE THE OFFENSE';
    const offense = mySt.index === this.attackerTeamIdx,
      st = offense ? enSt : mySt,
      verb = offense ? 'DESTROY' : 'PROTECT';
    if (st.tier >= 3) return `${verb} THE FLAGSHIP`;
    const n = st.frigates.filter(f => f && !f.dead).length,
      what = st.tier === 2 ? 'HEAVY FRIGATE' : 'LIGHT FRIGATE';
    // (with none left, the attackers are waiting for the next ships, and the defenders need kills to turn the battle)
    if (!n) return offense ? 'PRESS THE ATTACK' : 'WIN KILLS TO TAKE THE OFFENSE';
    return n > 1 ? `${verb} ${n} ${what}S` : `${verb} THE LAST ${what}`;
  }

  getScoreboard() {
    const rows = [...this.playerState.values()]
      .map(ps => ({
        name: ps.player.name || (ps.player.human ? 'Pilot' : 'AI Ace'),
        human: !!ps.player.human,
        teamId: ps.player.team?.id ?? 0,
        faction: this.sideName(this.teamState.get(ps.player.team?.id)) || ps.player.factionName || '',
        kills: ps.kills,
        assists: ps.assists || 0,
        deaths: ps.deaths,
        hardpoints: ps.hardpoints,
        bp: Math.floor(ps.bp),
        score: Math.floor(ps.score || 0),
        scoreAt: ps.scoreAt || 0,
        id: ps.player.id
      }));
    rankRows(rows);
    const t0 = this.teams[0] && this.teamState.get(this.teams[0].id);
    const t1 = this.teams[1] && this.teamState.get(this.teams[1].id);
    return {
      kind: this.kind,
      time: this.time,
      maxTickets: BF2_TICKETS,
      team0: t0 ? { name: this.sideName(t0), score: t0.score, tickets: t0.tickets, tier: t0.tier } : null,
      team1: t1 ? { name: this.sideName(t1), score: t1.score, tickets: t1.tickets, tier: t1.tier } : null,
      deepStrike: this.kind === 'deep_strike' ? this.deepStrikeHud() : null,
      rows
    };
  }
}

Object.assign(StarfighterMode.prototype, fleetMethods, aiMethods, deepStrikeMethods, bf2Methods, endingMethods);
