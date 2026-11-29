// Starfighter Space Battle Mode Director: Flash Action (the morale tug of war), Fleet Battle (BF2, bf2fleet.js) and Deep
// Strike (deepstrike.js).
// Pure deterministic simulation module — runs cleanly inside sim.js for SP, worker, and MP lockstep.
// The rules live here (phases, morale, scoring, victory, Hangar and Hero rules, HUD and scoreboard state); fleet ships
// are in starfighterfleet.js, AI squadrons in starfighterai.js, and the factions' fleets in starfighterfleets.js.

import { sfModeKey } from './starfightermodes.js';
import { db } from '../gamedata.js';
import { simRandom } from './simrandom.js';
import { HYPER, LOGIC_FPS } from './sim.js';
import { starfighterProfileForType } from './starfighterdefs.js';
import { fleetMethods, sfFleetSpan } from './starfighterfleet.js';
import { aiMethods } from './starfighterai.js';
import { deepStrikeMethods } from './deepstrike.js';
import { bf2Methods, BF2_TICKETS } from './bf2fleet.js';
import {
  HERO_COOLDOWN_S,
  RESPAWN_DELAY_BASE,
  RESPAWN_DELAY_NO_HANGAR,
  SPAWN_PROTECT_AFTER_JUMP,
  callsignsForFaction,
  fleetForFaction,
  rosterForFaction,
  isBomberType,
  normalizeSquadStats
} from './starfighterfleets.js';

export * from './starfighterfleets.js';

export class StarfighterMode {
  // `options`: Deep Strike's { attackerTeam: 0 | 1, variant: 'capital' | 'station' } (the variant is rolled when not set).
  constructor(world, kind = 'bf2_fleet_battle', options = null) {
    this.world = world;
    this.kind = sfModeKey(kind) || 'bf2_fleet_battle';
    this.options = options || {};
    this.started = false;
    this.matchLive = false; // Holds combat/waves during 10s pre-match Hangar Lobby until countdown hits 0 or pilot launches
    this.preMatchTimer = 10.0;
    this.time = 0;

    // Per-team state (indexed by team.id for the 2 active combat teams)
    this.teams = [];
    this.teamState = new Map();
    // Per-player state (BP, active squad, respawn timer, kill/objective stats)
    this.playerState = new Map();

    // Fleet Battle tug-of-war state
    this.phase = this.kind === 'flash_action' ? 'dogfight' : 'assault';
    this.morale = 0; // -100 (team 1 offense) .. +100 (team 0 offense)
    this.attackerTeamIdx = -1; // 0 or 1 during Fleet Battle offense phases
    this.offenseRound = 0; // Increments every phase flip to progressively tighten timers so matches never stall
    this.phaseTimer = this.kind === 'flash_action' ? 120 : 0; // 2:00 opening dogfight, scaling shorter each push
    this.cutsceneTimer = 0;
    this.cutsceneInfo = null;
    this.victoryNearFired = new Set();

    // Bomber Strike events (Flash Action's side on offense, Deep Strike's attackers)
    this.eventTimer = 45;
    this.activeEvent = null; // { kind, attackerTeamId, units, expiresAt }

    // AI wave timers (regular AI spawns are fighters/interceptors only; bombers are special high-impact events!)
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

    // Remove ALL vanilla skirmish starbases, build pads, turrets, mining asteroids, merchant docks, sensor nodes, and neutral structures.
    // Keep ONLY visual environmental props (Nebulas, Ion Storms, Asteroid Fields).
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

    // Compute clean opposing fleet anchors from map bounds (generous separation so 2.28x Flagships sit deep in home territory!)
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
      // Fill each team up to a 5-pilot roster (humans + named AI pilots) so the scoreboard ranks all pilots & AI can earn BP for Heroes!
      const targetTeamSize = 5;
      let nameIdx = 0;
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
      const aiOwner = aiPilots[0] || baseP;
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
      if (p.id < 0) continue;
      this.playerState.set(p.id, {
        player: p,
        bp: 0,
        capDmgAccum: 0,
        rearmAccum: 0,
        kills: 0,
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
    for (const st of this.teamState.values()) {
      // All opening squadrons warp in via hyperspace so the battle feels like both forces arriving!
      this.spawnAiWave(st, false, bf2 ? 8 : 2);
    }
    for (const ps of this.playerState.values()) {
      if (!ps.player.human || ps.player.left || (ps.squad && !ps.squad.dead)) continue;
      const st = this.teamState.get(ps.player.team?.id);
      if (!st) continue;
      const roster = rosterForFaction(st.team.factionName || st.team.faction || ps.player.factionName);
      const key = [ps.queuedShip, ps.lastShipKey, roster.find(r => !r.bp)?.key].find(k => k && roster.some(r => r.key === k));
      ps.queuedShip = null;
      if (key) this.spawnPlayerSquadron(ps.player, key);
    }
    if (this.kind === 'deep_strike') this.deepStrikeBanner();
  }

  // Called by lockstep command `sfSpawn` (or directly in SP) when a human player picks a squadron from the Hangar Picker.
  spawnPlayerSquadron(player, shipKey) {
    if (!player || this.world.winner) return { ok: false, why: 'Battle ended' };
    const ps = this.playerState.get(player.id);
    const st = this.teamState.get(player.team?.id);
    if (!ps || !st) return { ok: false, why: 'Invalid player' };
    if (ps.respawnTimer > 0) return { ok: false, why: 'Respawn cooling down' };
    if (ps.squad && !ps.squad.dead) return { ok: false, why: 'Squadron still active' };

    const roster = rosterForFaction(st.team.factionName || st.team.faction || player.factionName);
    const entry = roster.find(r => r.key === shipKey);
    if (!entry) return { ok: false, why: 'Ship unavailable' };

    const humansOnTeam = [...this.playerState.values()].filter(x => x.player.human && x.player.team === st.team).length;
    const maxHeroes = humansOnTeam >= 4 ? 2 : 1;
    st.heroActives = st.heroActives.filter(h => h && !h.dead && (!h.isSquad || h.fighters.some(f => !f.dead)));
    // Elite and Hero craft both cost Battle Points; only Heroes have a team limit and cooldown.
    if (entry.bp > 0 && ps.bp < entry.bp) return { ok: false, why: `Requires ${entry.bp} BP` };
    if (entry.hero) {
      if (st.heroActives.length >= maxHeroes) return { ok: false, why: maxHeroes > 1 ? 'Team Hero limit reached' : 'Hero already active on your team' };
      if (st.heroCooldown > 0) return { ok: false, why: `Hero ready in ${Math.ceil(st.heroCooldown)}s` };
    }

    const t = db.type(entry.key);
    if (!t) return { ok: false, why: 'Unit type missing' };

    // Before the pre-match timer runs out a pick is only remembered: every pilot jumps in together when it does.
    if (!this.matchLive && this.preMatchTimer > 0) {
      ps.queuedShip = entry.key;
      this.world.onEvent('sfPlayerQueued', { player, entry });
      return { ok: true, queued: true };
    }

    // Spawn players safely BEHIND their Flagship / rear staging line so you fly past your own fleet into combat (zero spawn-camping!)
    const slotIdx = st.launchSeq++ % 8;
    const laneY = ((slotIdx % 4) - 1.5) * 190;
    const laneX = Math.floor(slotIdx / 4) * 150;
    // The launch point is clear of the fleet's hulls (see setupFleetBattle, setupDeepStrike): behind the Flagship would
    // be inside it now that fleet ships are drawn at their real sizes. A Fleet Battle side has several, used in turn.
    const spawnAnchor = st.stagePoints ? st.stagePoints[(st.launchSeq - 1) % st.stagePoints.length] : st.stageAnchor;
    const dir = st.index === 0 ? 1 : -1;
    const sx = Math.max(this.world.min.x + 260, Math.min(this.world.max.x - 260, spawnAnchor.x - dir * (180 + laneX)));
    const sy = Math.max(this.world.min.y + 260, Math.min(this.world.max.y - 260, spawnAnchor.y + laneY));
    const sq = this.world.spawn(t, player, sx, sy, st.anchor.heading);
    if (!sq) return { ok: false, why: 'Spawn failed' };
    normalizeSquadStats(sq, !!entry.hero);

    // Spawn protection: the whole jump plus 4.5s of flight after it (firing ends it early, see sim.js).
    const protectUntil = this.world.time + HYPER.frames / LOGIC_FPS + SPAWN_PROTECT_AFTER_JUMP;
    for (const f of sq.isSquad ? sq.fighters : [sq]) {
      f.spawnProtectUntil = protectUntil;
      f.z = 45 + (slotIdx % 3) * 35;
    }

    // Use EaW's native hyperspace jump-in so the player's camera rides their squadron out of hyperspace into battle!
    this.world.startHyperspace(sq);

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

  awardBP(player, amount, reason = '') {
    if (!player) return;
    const ps = this.playerState.get(player.id);
    if (!ps) return;
    ps.bp += amount;
    if (player.human) this.world.onEvent('sfScore', { player, bp: amount, totalBp: ps.bp, reason });
  }

  onCapitalDamaged(victim, attacker, amount) {
    if (!this.started || !victim || victim.isFighter || victim.sfInvincible || !(amount > 0)) return;
    const victimTeam = victim.player?.team;
    const atkPlayer = attacker?.player || (attacker?.team ? attacker : null);
    if (!victimTeam || !atkPlayer?.team || atkPlayer.team === victimTeam) return;
    const ps = this.playerState.get(atkPlayer.id);
    if (ps) {
      ps.capDmgAccum = (ps.capDmgAccum || 0) + amount;
      const bpGain = Math.floor(ps.capDmgAccum / 25);
      if (bpGain > 0) {
        ps.capDmgAccum -= bpGain * 25;
        ps.bp += bpGain;
      }
    }
    // Fire one-shot "Victory Near" voice cue when an enemy Flagship drops below 30% hull!
    if (victim.sfRole === 'flagship' && victim.maxHealth > 0 && victim.health / victim.maxHealth < 0.3) {
      const key = `flag_${victimTeam.id}`;
      if (!this.victoryNearFired.has(key)) {
        this.victoryNearFired.add(key);
        this.world.onEvent('sfVictoryNear', { teamId: atkPlayer.team.id });
      }
    }
  }

  onHardpointDestroyed(hp, attacker) {
    if (!this.started || !hp?.unit || !attacker) return;
    const victimTeam = hp.unit.player?.team;
    const atkPlayer = attacker.player || (attacker.team ? attacker : null);
    const atkTeam = atkPlayer?.team;
    if (!victimTeam || !atkTeam || victimTeam === atkTeam) return;
    const atkSt = this.teamState.get(atkTeam.id);
    if (atkPlayer) this.awardBP(atkPlayer, 100, 'HARDPOINT DESTROYED');
    const ps = atkPlayer && this.playerState.get(atkPlayer.id);
    if (ps) ps.hardpoints++;
  }

  onUnitKilled(u, attacker) {
    if (!this.started || !u || this.world.winner) return;
    const victimTeam = u.player?.team;
    const atkPlayer = attacker ? attacker.player || (attacker.team ? attacker : null) : null;
    const atkTeam = atkPlayer?.team;
    const atkSt = atkTeam && this.teamState.get(atkTeam.id);
    const vicSt = victimTeam && this.teamState.get(victimTeam.id);

    // Track Hero death -> start cooldown
    if (vicSt && vicSt.heroActives.length) {
      const before = vicSt.heroActives.length;
      vicSt.heroActives = vicSt.heroActives.filter(h => h && !h.dead && (!h.isSquad || h.fighters.some(f => !f.dead)));
      if (vicSt.heroActives.length < before) vicSt.heroCooldown = HERO_COOLDOWN_S;
    }

    // Track player fighter death & squadron wipe -> trigger Killer Death Cam + Hangar Respawn Picker
    const killerUnit = attacker && attacker.x !== undefined && !attacker.dead ? attacker : null;
    const killerName = killerUnit ? String((killerUnit.squad?.type || killerUnit.type)?.name || 'HOSTILE').replace(/_/g, ' ').toUpperCase() : null;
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

    // Track AI pilot fighter deaths for accurate scoreboard K/D
    if (u.isFighter && u.player && !u.player.human) {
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

    // Award Battle Points to BOTH human pilots and AI pilots (human kills emit HUD toast; AI pilots spend BP to spawn Hero ships!)
    // Morale shifts in Fleet Battle are paced for ~10-14 minute tug-of-war battles.
    if (u.isFighter) {
      const bomber = isBomberType(u.type) || !!u.sfEventBomber;
      const isHumanVictim = !!u.player?.human;
      if (atkPlayer) this.awardBP(atkPlayer, bomber ? 120 : 80, bomber ? 'BOMBER INTERCEPT' : 'STARFIGHTER KILL');
      const ps = atkPlayer && this.playerState.get(atkPlayer.id);
      if (ps) ps.kills++;
      this.shiftMorale(atkSt.index, isHumanVictim ? 12 : bomber ? 10 : 5);
    } else if (u.sfRole === 'escort' || u.sfRole === 'raider') {
      if (atkPlayer) this.awardBP(atkPlayer, 180, 'CORVETTE DESTROYED');
      this.shiftMorale(atkSt.index, u.sfRole === 'raider' ? 22 : 14);
    } else if (u.sfRole === 'frigate') {
      if (atkPlayer) this.awardBP(atkPlayer, 250, 'FRIGATE DESTROYED');
      this.shiftMorale(atkSt.index, 18);
      this.checkFleetBattleTierAdvance(vicSt, atkSt);
    } else if (u.sfRole === 'capital') {
      if (atkPlayer) this.awardBP(atkPlayer, 350, 'CAPITAL SHIP DESTROYED');
    } else if (u.sfRole === 'flagship') {
      if (atkPlayer) this.awardBP(atkPlayer, 500, 'FLAGSHIP DESTROYED');
      this.declareVictory(atkSt);
    }
  }

  // Where a side's pilots repair and re-arm: its Hangar ship, else its Flagship (or Deep Strike target), else its
  // launch point.
  homeOf(st) {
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
    // Focus cinematic end cutscene on the defeated team's Flagship (or Frigate/Hangar) exploding!
    const doomShip =
      loseSt?.flagship ||
      loseSt?.target ||
      loseSt?.frigates?.find(f => f && !f.dead) ||
      loseSt?.hangarShip ||
      null;
    const focusX = doomShip ? doomShip.x : loseSt?.anchor?.x || 0;
    const focusY = doomShip ? doomShip.y : loseSt?.anchor?.y || 0;
    const focusZ = doomShip ? doomShip.z || 20 : 20;
    const heading = doomShip ? doomShip.heading : loseSt?.anchor?.heading || 0;
    if (doomShip && !doomShip.dead) {
      // Trigger dramatic capital ship breakup explosion if victory was via Assault Points or dev key
      doomShip.sfInvincible = false;
      doomShip.invulnerable = false;
      this.world.damage(doomShip, doomShip.maxHealth * 10 + 99999, { shields: false, quiet: false });
    }
    this.world.onEvent('sfEndCutscene', {
      winnerTeamId: winSt.team.id,
      focusX,
      focusY,
      focusZ,
      heading,
      duration: 4.5
    });
    this.world.onEvent('gameover', { winner: winSt.team });
  }

  // Fleet Battle morale shift: team 0 pushes toward +100, team 1 pushes toward -100.
  // Filling the morale bar to 100% on the defending/dogfighting side ALWAYS flips Offense immediately!
  shiftMorale(teamIdx, amount) {
    if (this.kind !== 'flash_action' || this.world.winner) return;
    const sign = teamIdx === 0 ? 1 : -1;
    this.morale = Math.max(-100, Math.min(100, this.morale + sign * amount));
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
    // Cleanly clear any leftover Bomber Strike Event from the previous phase so old event bombers don't spill across phase flips
    if (this.activeEvent?.kind === 'bomber_raid' && this.activeEvent.attackerTeamId !== atkSt.team.id) {
      for (const sq of defSt.aiBombers) {
        if (!sq || sq.dead) continue;
        for (const f of sq.isSquad ? sq.fighters : [sq]) {
          f.dead = true;
          this.world.removeUnit?.(f);
        }
        sq.dead = true;
      }
      defSt.aiBombers = [];
      this.activeEvent = null;
    }
    this.attackerTeamIdx = atkIdx;
    this.offenseRound++;
    this.morale = atkIdx === 0 ? 35 : -35;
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

    // Check if defenders need their next reinforcement tier warped in!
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
    // Scale offense timers progressively shorter as phases go on (-20s per push after round 2) so matches never drag forever!
    const decay = Math.max(0, this.offenseRound - 2) * 20;
    this.phaseTimer = defSt.tier >= 3 ? Math.max(120, 240 - decay) : Math.max(90, 210 - decay);
    if (!warped) {
      this.resetSquadronPositions();
      this.world.onEvent('sfPhaseBanner', {
        attackerTeamId: atkSt.team.id,
        atkTitle: `${(atkSt.team.factionName || atkSt.team.faction || 'FLEET').toUpperCase()} ON OFFENSE`,
        atkSubtitle: this.phase === 'flagship' ? 'DESTROY THE ENEMY FLAGSHIP' : 'DESTROY ENEMY FRIGATES',
        defTitle: 'DEFEND THE FLEET',
        defSubtitle: this.phase === 'flagship' ? 'PROTECT THE FLAGSHIP' : 'DEFEND OUR FRIGATES'
      });
    }
  }

  checkFleetBattleTierAdvance(defSt, atkSt) {
    if (this.kind !== 'flash_action' || this.world.winner) return;
    // ONLY warp in the next enemy tier immediately if atkSt is actively ON OFFENSE!
    // If defenders finish off a weakened enemy frigate while on defense, the next tier waits until they flip back to offense.
    if (atkSt.index !== this.attackerTeamIdx) return;
    const aliveFrigates = defSt.frigates.some(f => f && !f.dead);
    if (aliveFrigates) return;
    if (defSt.tier === 1) {
      this.warpInDefenseTier(defSt, 2);
      this.phase = 'heavy_frigates';
      this.morale = atkSt.index === 0 ? 45 : -45;
      this.phaseTimer = Math.max(90, 210 - Math.max(0, this.offenseRound - 2) * 20);
    } else if (defSt.tier === 2) {
      this.warpInDefenseTier(defSt, 3);
      this.phase = 'flagship';
      this.morale = atkSt.index === 0 ? 55 : -55;
      this.phaseTimer = Math.max(120, 240 - Math.max(0, this.offenseRound - 2) * 20);
    }
  }

  update(dt) {
    if (!this.started || this.world.winner) return;
    // 10s Pre-Match Hangar Lobby countdown before battle goes live (or early launch in SP)
    if (!this.matchLive) {
      if (this.preMatchTimer > 0) this.preMatchTimer = Math.max(0, this.preMatchTimer - dt);
      if (this.kind !== 'bf2_fleet_battle') this.holdFleetFormation();
      if (this.preMatchTimer > 0) return;
      this.beginLiveBattle();
    }
    this.time += dt;
    if (this.kind === 'flash_action' && this.phaseTimer > 0) {
      this.phaseTimer = Math.max(0, this.phaseTimer - dt);
      if (this.phaseTimer <= 0) {
        if (this.phase === 'dogfight') {
          this.beginOffense(this.morale >= 0 ? 0 : 1);
        } else {
          // Offensive timer expired -> Defenders counter-attack!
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
        const home = this.homeOf(st);
        const lead = ps.squad.isSquad ? ps.squad.fighters.find(f => !f.dead) : ps.squad;
        const outOfCombat = this.world.time - (lead?.lastHitTime ?? -99) >= 5.0;
        if (lead && outOfCombat && (home.type ? this.nearHull(lead, home, 300) : Math.hypot(lead.x - home.x, lead.y - home.y) < 300)) {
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
      st.frigates = st.frigates.filter(f => f && !f.dead);
      st.capitals = st.capitals.filter(c => c && !c.dead);
      st.escorts = st.escorts.filter(e => e && !e.dead);
      st.aiFighters = st.aiFighters.filter(sq => sq && !sq.dead);
      st.aiBombers = st.aiBombers.filter(sq => sq && !sq.dead);

      // Fleet Battle Defense Escort respawn timers (75s) when destroyed mid-phase
      if (this.kind === 'flash_action') {
        const wantEscorts = st.tier >= 3 ? 3 : st.tier >= 1 ? 1 : 0;
        if (wantEscorts > 0 && st.escorts.length < wantEscorts && (st.frigates.length > 0 || (st.flagship && !st.flagship.dead))) {
          st.corvetteRespawnTimer -= dt;
          if (st.corvetteRespawnTimer <= 0) {
            st.corvetteRespawnTimer = 75;
            const dir = st.index === 0 ? 1 : -1;
            const base = st.tier >= 3 ? st.anchor : st.midAnchor;
            const e = this.spawnCapital(st.owner, st.fleet.escort, base.x + dir * 200, base.y + (simRandom() - 0.5) * 320, st.anchor.heading, st.tier >= 3 ? 0.8 : 0.9, 'escort', true);
            if (e) st.escorts.push(e);
          }
        }
      }
    }

    // Regular AI Fighter waves only (scale down AI fighters as more human pilots join).
    // Bombers are NOT regular spawns — they arrive as high-damage special Protect/Intercept events!
    this.fighterWaveTimer -= dt;
    if (this.fighterWaveTimer <= 0) {
      // A Fleet Battle fills its sky faster, with up to fifteen AI squadrons a side.
      const bf2 = this.kind === 'bf2_fleet_battle';
      this.fighterWaveTimer = bf2 ? 7 : 18;
      for (const st of this.teamState.values()) {
        const humans = [...this.playerState.values()].filter(x => x.player.human && x.player.team === st.team).length;
        // Deep Strike's defenders keep a tighter screen around their target.
        const targetAi = bf2
          ? Math.max(8, 15 - humans)
          : this.kind === 'deep_strike' && !st.attacking
            ? Math.max(2, 5 - humans)
            : Math.max(1, 4 - humans);
        // A Starbase's own garrison squadrons count toward its defenders' screen.
        const have =
          this.kind === 'deep_strike' && !st.attacking
            ? this.world.squads.filter(q => !q.dead && q.player?.team === st.team && !q.player.human).length
            : st.aiFighters.length;
        if (have < targetAi) this.spawnAiWave(st, false, bf2 ? Math.min(3, targetAi - have) : 1);
      }
    }

    // Special Tactical Events:
    // - Fleet Battle: High-damage Bomber Strike Event every ~75s during Offense phases (Protect vs Intercept!)
    // - Deep Strike: the same for the attackers only
    if (this.activeEvent) {
      this.activeEvent.units = this.activeEvent.units.filter(u => u && !u.dead);
      if (!this.activeEvent.units.length || this.time >= this.activeEvent.expiresAt) this.activeEvent = null;
    }
    // Bomber strikes: Flash Action's side on offense, or Deep Strike's attackers. A Fleet Battle has corvettes instead.
    const canRunEvent = this.kind !== 'bf2_fleet_battle' && this.phase !== 'dogfight' && this.attackerTeamIdx >= 0;
    if (canRunEvent && !this.activeEvent) {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) {
        this.eventTimer = this.time > 600 ? 50 : 75;
        const atkSt = this.teams[this.attackerTeamIdx] && this.teamState.get(this.teams[this.attackerTeamIdx].id);
        // The attacking commander may hold the strike a few seconds at a time for an opening (starfighterai.js).
        if (atkSt && this.holdBomberStrike(atkSt)) this.eventTimer = 3;
        else if (atkSt) this.triggerBomberStrikeEvent(atkSt);
      }
    }

    // Direct AI Bomber waves with strict priority: Anti-Fighter Escorts -> Frigates -> Flagship
    // and keep Flagships / Frigates / Escorts on station so they never clump or rush to wipe each other out!
    this.aiOrderTimer -= dt;
    if (this.aiOrderTimer <= 0) {
      this.aiOrderTimer = 2.0;
      this.directAiWaves();
      if (this.kind === 'bf2_fleet_battle') this.driveLanes();
      else this.holdFleetFormation();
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
    if (enSt) {
      for (const e of enSt.escorts)
        if (arrived(e)) objectives.push({ x: e.x, y: e.y, z: e.z || 0, label: e.sfFocus ? 'FOCUS FIRE' : 'CORVETTE', color: '#ff9a3c' });
      // A Fleet Battle's capital ships and frigates are scenery that cannot be destroyed: no markers for them.
      if (this.kind !== 'bf2_fleet_battle') {
        for (const f of enSt.frigates) if (arrived(f)) objectives.push({ x: f.x, y: f.y, z: f.z || 0, label: 'FRIGATE', color: '#ff5a36' });
        for (const c of enSt.capitals) if (arrived(c)) objectives.push({ x: c.x, y: c.y, z: c.z || 0, label: 'CAPITAL SHIP', color: '#ff4632' });
      }
      if (arrived(enSt.flagship)) {
        objectives.push({ x: enSt.flagship.x, y: enSt.flagship.y, z: enSt.flagship.z || 0, label: 'FLAGSHIP', color: '#ff3b30' });
      } else if (arrived(enSt.target)) {
        objectives.push({ x: enSt.target.x, y: enSt.target.y, z: enSt.target.z || 0, label: 'STARBASE', color: '#ff3b30' });
      }
    }
    if (mySt && this.kind === 'bf2_fleet_battle') {
      for (const e of mySt.escorts) if (arrived(e) && e.sfFocus) objectives.push({ x: e.x, y: e.y, z: e.z || 0, label: 'PROTECT', color: '#5cf2ff' });
    }
    if (mySt && arrived(mySt.target)) {
      objectives.push({ x: mySt.target.x, y: mySt.target.y, z: mySt.target.z || 0, label: 'DEFEND', color: '#7dff9c' });
    }
    let activeEventLabel = this.activeEvent?.label || null;
    if (this.activeEvent) {
      const isFriendlyStrike = this.activeEvent.attackerTeamId === mySt?.team?.id;
      if (this.activeEvent.kind === 'bomber_raid') {
        activeEventLabel = isFriendlyStrike ? 'PROTECT FRIENDLY BOMBER STRIKE' : 'INTERCEPT ENEMY BOMBER RAID';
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
    if (home && home !== mySt.target) objectives.push({ x: home.x, y: home.y, z: 0, label: 'HANGAR', color: '#5cf2ff' });

    const flagshipPct = st => (st?.flagship && !st.flagship.dead && st.flagship.maxHealth > 0 ? Math.round((st.flagship.health / st.flagship.maxHealth) * 100) : st?.tier >= 3 ? 0 : 100);

    return {
      kind: this.kind,
      phase: this.phase,
      phaseTimer: this.phaseTimer,
      morale: this.morale,
      attackerTeamIdx: this.attackerTeamIdx,
      myTeamIdx: mySt?.index ?? 0,
      maxTickets: BF2_TICKETS,
      team0: { name: t0.team.factionName || t0.team.faction || 'TEAM 1', score: t0.score, tickets: t0.tickets, flagshipPct: flagshipPct(t0), frigates: t0.frigates.length, escorts: t0.escorts.length, tier: t0.tier },
      team1: { name: t1.team.factionName || t1.team.faction || 'TEAM 2', score: t1.score, tickets: t1.tickets, flagshipPct: flagshipPct(t1), frigates: t1.frigates.length, escorts: t1.escorts.length, tier: t1.tier },
      bp: ps?.bp ?? 0,
      kills: ps?.kills ?? 0,
      respawnTimer: ps?.respawnTimer ?? 0,
      preMatchTimer: this.matchLive ? 0 : this.preMatchTimer,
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

  getScoreboard() {
    const rows = [...this.playerState.values()]
      .map(ps => ({
        name: ps.player.name || (ps.player.human ? 'Pilot' : 'AI Ace'),
        human: !!ps.player.human,
        teamId: ps.player.team?.id ?? 0,
        faction: ps.player.team?.factionName || ps.player.team?.faction || ps.player.factionName || '',
        kills: ps.kills,
        deaths: ps.deaths,
        hardpoints: ps.hardpoints,
        bp: Math.floor(ps.bp)
      }))
      .sort((a, b) => b.bp - a.bp || b.kills - a.kills || a.deaths - b.deaths || (b.human ? 1 : 0) - (a.human ? 1 : 0));
    const t0 = this.teams[0] && this.teamState.get(this.teams[0].id);
    const t1 = this.teams[1] && this.teamState.get(this.teams[1].id);
    return {
      kind: this.kind,
      time: this.time,
      maxTickets: BF2_TICKETS,
      team0: t0 ? { name: t0.team.factionName || t0.team.faction || 'Team 1', score: t0.score, tickets: t0.tickets, tier: t0.tier } : null,
      team1: t1 ? { name: t1.team.factionName || t1.team.faction || 'Team 2', score: t1.score, tickets: t1.tickets, tier: t1.tier } : null,
      deepStrike: this.kind === 'deep_strike' ? this.deepStrikeHud() : null,
      rows
    };
  }
}

Object.assign(StarfighterMode.prototype, fleetMethods, aiMethods, deepStrikeMethods, bf2Methods);
