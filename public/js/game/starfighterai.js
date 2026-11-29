// AI squadrons of a Starfighter battle: fighter and bomber waves (and the Heroes AI pilots buy with Battle Points),
// the timed Bomber Strike and Convoy events, and the orders that spread AI squadrons across the battle.
// Methods of StarfighterMode (mixed in by starfightermode.js); `this` is the mode.

import { db } from '../gamedata.js';
import { simRandom } from './simrandom.js';
import { skillOf } from './aidifficulty.js';
import { localOdds } from './fotgflightai.js';
import { ELITE_BP_COST, normalizeSquadStats } from './starfighterfleets.js';

// How long a commander keeps a squadron on a reinforce or hunt order before it may send it elsewhere.
const ROLE_HOLD = 8;
// Elite bombers and heavy strikers go out with the bomber waves, Elite interceptors with the fighter waves.
const isBomberEntry = r => /BOMBER|HEAVY/i.test(r.role || '');
const leadOf = sq => (sq?.isSquad ? sq.fighters.find(f => !f.dead) : sq) || null;
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

export const aiMethods = {
  spawnAiWave(st, bomber = false, count = 1) {
    const pool = bomber ? st.fleet.aiBombers : st.fleet.aiFighters;
    const valid = pool.map(n => db.type(n)).filter(Boolean);
    if (!valid.length || !st.owner) return [];
    const spawned = [];
    const dir = st.index === 0 ? 1 : -1;
    const pilots = st.aiPilots?.length ? st.aiPilots : [st.owner];
    const humansOnTeam = [...this.playerState.values()].filter(x => x.player.human && x.player.team === st.team).length;
    const maxHeroes = humansOnTeam >= 4 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const pilot = pilots[st.aiWaveSeq++ % pilots.length] || st.owner;
      const ps = this.playerState.get(pilot.id);
      let t = valid[Math.floor(simRandom() * valid.length)];
      let heroEntry = null;
      // Allow AI pilots to spend earned Battle Points to warp in as faction Hero Ships, when the commander judges it the
      // moment (see heroMoment).
      if (!bomber && ps && st.heroCooldown <= 0 && this.heroMoment(st)) {
        st.heroActives = st.heroActives.filter(h => h && !h.dead && (!h.isSquad || h.fighters.some(f => !f.dead)));
        if (st.heroActives.length < maxHeroes) {
          const heroPool = st.fleet.roster.filter(r => r.hero && ps.bp >= r.bp && db.type(r.key));
          if (heroPool.length) {
            heroEntry = heroPool[Math.floor(simRandom() * heroPool.length)];
            t = db.type(heroEntry.key);
            ps.bp = Math.max(0, ps.bp - heroEntry.bp);
          }
        }
      }
      // A pilot with Battle Points to spare (more than an Elite craft, and not near a Hero) sometimes flies an Elite.
      let eliteEntry = null;
      if (!heroEntry && ps && ps.bp >= ELITE_BP_COST && simRandom() < 0.25) {
        const nextHero = Math.min(...st.fleet.roster.filter(r => r.hero).map(r => r.bp));
        const saving = ps.bp >= nextHero * 0.6;
        const elites = st.fleet.roster.filter(r => r.elite && db.type(r.key) && !!isBomberEntry(r) === !!bomber);
        if (!saving && elites.length) {
          eliteEntry = elites[Math.floor(simRandom() * elites.length)];
          t = db.type(eliteEntry.key);
          ps.bp = Math.max(0, ps.bp - eliteEntry.bp);
        }
      }
      // Spawn AI waves forward of the Hangar across wide flanks so dogfights spread across the battlefield, never behind your Hangar!
      const side = (simRandom() < 0.5 ? -1 : 1) * (280 + simRandom() * 620);
      // Forward of the Flagship's bow when that is further forward than the frigate line, so no squadron jumps in inside it.
      const fl = [st.flagship, st.target].find(u => u && !u.dead) || null;
      const bowX = fl ? fl.x + dir * (this.hullBox(fl).hx + 480) : st.midAnchor.x;
      let sx = (dir > 0 ? Math.max(st.midAnchor.x, bowX) : Math.min(st.midAnchor.x, bowX)) - dir * (120 + simRandom() * 240);
      let sy = st.midAnchor.y + side;
      // A Fleet Battle's squadrons jump in on their own side of the fleets, anywhere along the length of the battle.
      const bf2 = this.kind === 'bf2_fleet_battle' && st.stagePoints?.length;
      if (bf2) {
        const w = this.world;
        const span = Math.min(14000, w.max.y - w.min.y) / 2;
        sx = st.stagePoints[0].x + dir * (200 + simRandom() * 900);
        sy = (w.min.y + w.max.y) / 2 + (simRandom() * 2 - 1) * span * 0.85;
      }
      const sq = this.world.spawn(t, pilot, sx, sy, st.anchor.heading);
      if (!sq) continue;
      normalizeSquadStats(sq, !!heroEntry);
      // Stagger initial wave altitudes across true 3D space (-180..+200; the whole height of a Fleet Battle's fleets)
      const waveZ = bf2 ? (simRandom() * 2 - 1) * 800 : -180 + simRandom() * 380;
      for (const f of sq.isSquad ? sq.fighters : [sq]) f.z = waveZ + (simRandom() - 0.5) * 40;
      // ALL squadrons warp in via EaW's native hyperspace jump-in!
      this.world.startHyperspace(sq);
      if (heroEntry) {
        st.heroActives.push(sq);
        this.world.onEvent('sfPhaseBanner', {
          kind: 'hero_arrival',
          attackerTeamId: st.team.id,
          atkTitle: 'ALLIED HERO ENTERING THE BATTLE',
          atkSubtitle: `${heroEntry.name.toUpperCase()} HAS WARPED IN`,
          defTitle: 'ENEMY HERO DETECTED',
          defSubtitle: `${heroEntry.name.toUpperCase()} HAS ENTERED THE SECTOR`
        });
      }
      sq.sfAiBomber = bomber;
      sq.sfAiTeam = st.team.id;
      if (bomber) st.aiBombers.push(sq);
      else st.aiFighters.push(sq);
      spawned.push(sq);
    }
    return spawned;
  },

  triggerBomberStrikeEvent(atkSt) {
    if (!atkSt) return;
    const waves = this.spawnAiWave(atkSt, true, 2);
    const units = [];
    for (const sq of waves) {
      for (const f of sq.isSquad ? sq.fighters : [sq]) {
        f.sfEventBomber = true; // 1.85x anti-capital/hardpoint damage!
        units.push(f);
      }
    }
    if (!units.length) return;
    this.activeEvent = {
      kind: 'bomber_raid',
      attackerTeamId: atkSt.team.id,
      units,
      expiresAt: this.time + 85
    };
    this.world.onEvent('sfPhaseBanner', {
      kind: 'bomber_raid',
      attackerTeamId: atkSt.team.id,
      atkTitle: 'HEAVY BOMBER STRIKE LAUNCHED',
      atkSubtitle: 'PROTECT FRIENDLY BOMBERS ON THEIR ATTACK RUN',
      defTitle: 'INCOMING HEAVY BOMBER RAID',
      defSubtitle: 'INTERCEPT ENEMY BOMBERS BEFORE THEY CRIPPLE THE FLEET'
    });
  },

  // The commander's difficulty for one side: that of its AI owner (the hardest AI opponent's for a human-owned side).
  commandSkill(st) {
    return skillOf(this.world, st.owner);
  },

  // Whether now is the moment for this side's AI pilots to spend Battle Points on a Hero.
  // Eager (Easy) buys as soon as it can. Measured (Medium) holds off through the opening minute and a half.
  // Tactical (Hard) buys to win a phase: in Fleet Battle when either side is on offense (to drive the push home, or to
  // break the enemy's) or when the morale bar is running against it; in Fleet Battle when level or behind on tickets,
  // or once the battle is four minutes old.
  heroMoment(st) {
    const timing = this.commandSkill(st).heroTiming;
    if (timing === 'eager') return true;
    if (timing === 'measured') return this.phase !== 'dogfight' || this.time > 90;
    if (this.kind === 'deep_strike') {
      // Attackers buy for the final assault (the target hurt or the clock short); defenders when the target is hurt.
      const t = this.deepStrikeSides().def?.target;
      const hurt = t && t.maxHealth > 0 ? t.health / t.maxHealth : 1;
      return st.attacking ? hurt < 0.5 || this.timeLeft < 240 : hurt < 0.6;
    }
    if (this.kind === 'flash_action') {
      if (this.attackerTeamIdx >= 0 && this.phase !== 'dogfight') return true;
      const against = st.index === 0 ? -this.morale : this.morale;
      return against > 40;
    }
    const enemy = this.otherTeam(st);
    // Fleet Battle: when level or behind on tickets, or once the battle is four minutes old.
    return !enemy || st.tickets <= enemy.tickets || this.time > 240;
  },

  // What a side's bombers go for: anti-fighter escorts, then the raider, frigates, line capital ships, the Flagship.
  bomberTargetOf(enemy) {
    return (
      enemy.escorts.find(e => e && !e.dead) ||
      (enemy.raider && !enemy.raider.dead ? enemy.raider : null) ||
      enemy.frigates.find(f => f && !f.dead) ||
      enemy.capitals.find(c => c && !c.dead) ||
      (enemy.flagship && !enemy.flagship.dead ? enemy.flagship : null) ||
      (enemy.target && !enemy.target.dead ? enemy.target : null)
    );
  },

  // Whether a bomber strike by `atkSt` has an opening: few defending fighters (AI or human) within 1800 of the
  // bombers' first target, or the anti-fighter escorts gone and only a handful of fighters left to stop it.
  strikeWindow(atkSt) {
    const defSt = this.otherTeam(atkSt);
    const target = defSt && this.bomberTargetOf(defSt);
    if (!target) return true;
    let defenders = 0;
    for (const sq of this.world.squads) {
      if (sq.dead || sq.player?.team !== defSt.team) continue;
      for (const f of sq.fighters) if (!f.dead && !f.hyper && dist2(f, target) < 1800 * 1800) defenders++;
    }
    const escorts = defSt.escorts.filter(e => e && !e.dead).length;
    return defenders <= 2 || (escorts === 0 && defenders <= 4);
  },

  // Called when the bomber strike timer runs out (and then every 3 seconds while held): true to hold the strike. A
  // commander holds it while there is no opening, for at most its difficulty's strikeHold seconds per strike.
  holdBomberStrike(atkSt) {
    const max = this.commandSkill(atkSt).strikeHold;
    atkSt.strikeHeld = atkSt.strikeHeld || 0;
    if (max <= 0 || atkSt.strikeHeld >= max || this.strikeWindow(atkSt)) {
      atkSt.strikeHeld = 0;
      return false;
    }
    atkSt.strikeHeld += 3;
    return true;
  },

  // Each side's commander, every 2 seconds (less often at lower difficulties): bombers on the priority target; fighter
  // squadrons to intercept enemy bombers, escort a friendly strike, guard the fleet, reinforce the fight where its
  // pilots are most outnumbered, hunt an enemy pilot who has strayed from their team, harass the enemy fleet, and
  // otherwise pair off against different enemy squadrons so the battle spreads across several fronts.
  directAiWaves() {
    for (const st of this.teamState.values()) {
      const enemy = this.otherTeam(st);
      if (!enemy) continue;
      const cmd = this.commandSkill(st);
      if (this.time < (st.cmdNext || 0)) continue;
      st.cmdNext = this.time + cmd.commandEvery - 0.01;
      const bomberTarget = this.bomberTargetOf(enemy);

      for (const sq of st.aiBombers) {
        if (sq.dead) continue;
        // Re-ordered only when the target changes: re-issuing the same order would restart its approach.
        if (bomberTarget && (sq.order?.kind !== 'attack' || sq.order.target !== bomberTarget)) sq.setOrder({ kind: 'attack', target: bomberTarget });
      }

      const liveFighters = st.aiFighters.filter(sq => sq && !sq.dead);
      if (!liveFighters.length) continue;
      const pool = new Set(liveFighters);
      const orders = new Map();
      const give = (sq, kind, target, hold = 0) => {
        if (!sq || !pool.has(sq) || !target) return false;
        pool.delete(sq);
        orders.set(sq, { kind, target, hold });
        return true;
      };
      const nearest = (point, from = pool) => {
        let best = null,
          bd = Infinity;
        for (const sq of from) {
          const l = leadOf(sq);
          if (!l) continue;
          const d = dist2(l, point);
          if (d < bd) {
            bd = d;
            best = sq;
          }
        }
        return best;
      };
      // A job goes to a squadron already doing it if there is one, so orders do not shuffle between squadrons as they
      // move; otherwise to the nearest free squadron.
      const assign = (kind, target, point, hold = 0) => {
        for (const sq of pool) if (sq.order?.kind === kind && sq.order.target === target) return give(sq, kind, target, hold);
        return give(nearest(point), kind, target, hold);
      };
      // Squadrons keep a reinforce or hunt order for ROLE_HOLD seconds while its target lives.
      for (const sq of liveFighters) if (sq.cmdUntil > this.time && sq.order?.target && !sq.order.target.dead) pool.delete(sq);

      // 1. Intercept enemy bombers, the ones nearest our own fleet first.
      const myShips = [...st.escorts, ...st.frigates, ...st.capitals, st.flagship].filter(u => u && !u.dead);
      const shipGap = b => {
        const l = leadOf(b);
        let d = Infinity;
        for (const m of myShips) d = Math.min(d, dist2(l, m));
        return d;
      };
      const enemyBombers = enemy.aiBombers.filter(b => b && !b.dead && leadOf(b)).sort((a, b) => shipGap(a) - shipGap(b));
      for (let k = 0; k < cmd.interceptors && enemyBombers.length; k++) {
        const target = enemyBombers[k % enemyBombers.length];
        assign('attack', target, leadOf(target));
      }
      // 2. Escort our own bomber strike.
      const myBomber = st.aiBombers.find(b => !b.dead && leadOf(b)) || null;
      if (myBomber && pool.size > 1) assign('guard', myBomber, leadOf(myBomber));
      // 3. Guard our frigates / Flagship.
      const defendAnchor = st.frigates.find(f => f && !f.dead) || [st.flagship, st.target].find(u => u && !u.dead) || null;
      if (defendAnchor && pool.size > 1) assign('guard', defendAnchor, defendAnchor);

      // 4. Reinforce: the friendly pilot (AI or human) most outnumbered where it is fighting, by at least two, gets
      // help: up to the commander's `reinforce` squadrons, the nearest free ones, sent at the enemy squadron closest
      // to that pilot.
      if (cmd.reinforce > 0 && pool.size) {
        let worst = null,
          worstBy = 1;
        for (const sq of this.world.squads) {
          if (sq.dead || sq.player?.team !== st.team) continue;
          const l = leadOf(sq);
          if (!l || l.hyper) continue;
          const o = localOdds(this.world, l);
          const by = o.foes - (o.friends + 1);
          if (by > worstBy) {
            worstBy = by;
            worst = l;
          }
        }
        if (worst) {
          const foe = nearest(
            worst,
            this.world.squads.filter(q => !q.dead && q.player?.team === enemy.team && leadOf(q))
          );
          for (let k = 0; k < cmd.reinforce && foe && pool.size; k++) assign('attack', foe, worst, ROLE_HOLD);
        }
      }

      // 5. Hunt strays: an enemy human pilot with no other friendly squadron within 1500 and away from their own ships
      // draws one squadron. At Medium only once they have strayed deep, past the middle of the battle.
      if (cmd.huntStrays > 0 && pool.size) {
        const mid = (this.world.min.x + this.world.max.x) * 0.5;
        for (const ps of this.playerState.values()) {
          if (!ps.player.human || ps.player.team !== enemy.team || !ps.squad || ps.squad.dead) continue;
          const l = leadOf(ps.squad);
          if (!l || l.hyper) continue;
          const o = localOdds(this.world, l);
          if (o.others > 0 || o.nearShip) continue;
          const deep = enemy.index === 0 ? l.x > mid : l.x < mid;
          if (cmd.huntStrays < 1 && !deep) continue;
          const already = liveFighters.some(q => (q.cmdUntil > this.time || orders.get(q)) && (orders.get(q)?.target ?? q.order?.target) === ps.squad);
          if (!already && assign('attack', ps.squad, l, ROLE_HOLD)) break;
        }
      }

      // 6. Fleet Battle: the rest are spread along the whole length of the battle, each squadron keeping its own
      // stretch of it (its sector): it fights the enemy squadrons nearest there, or else harasses the enemy ship
      // nearest there.
      if (this.kind === 'bf2_fleet_battle' && pool.size) {
        const enemySquads = this.world.squads.filter(q => !q.dead && q.player?.team === enemy.team && leadOf(q) && !leadOf(q).hyper);
        const enemyShips = (enemy.lanes || []).flatMap(l => l.ships).filter(u => u && !u.dead && !u.hyper);
        const points = this.bf2Sectors(liveFighters.length);
        liveFighters.forEach((sq, i) => {
          if (!pool.has(sq)) return;
          if (sq.sfSector === undefined) sq.sfSector = (st.sectorSeq = (st.sectorSeq || 0) + 1) % points.length;
          const p = points[sq.sfSector % points.length];
          const foe = nearest(p, enemySquads);
          const foeL = foe && leadOf(foe);
          const ship = enemyShips.reduce((b, u) => (!b || dist2(u, p) < dist2(b, p) ? u : b), null);
          const target = foeL && dist2(foeL, p) < 3000 * 3000 ? foe : ship || foe;
          if (target) give(sq, 'attack', target);
        });
      }
      // 7. Harass the enemy fleet with one squadron, then pair the rest off against different enemy squadrons. A
      // squadron already on a live target keeps it.
      if (bomberTarget && pool.size > 1) assign('attack', bomberTarget, bomberTarget);
      const enemyFighters = enemy.aiFighters.filter(f => f && !f.dead);
      let k = 0;
      for (const sq of liveFighters) {
        if (!pool.has(sq)) continue;
        if (sq.order?.target && !sq.order.target.dead && sq.order.kind !== 'idle') {
          pool.delete(sq);
          continue;
        }
        give(sq, 'attack', enemyFighters.length ? enemyFighters[k++ % enemyFighters.length] : bomberTarget);
      }

      for (const [sq, o] of orders) {
        if (o.hold) sq.cmdUntil = this.time + o.hold;
        if (sq.order?.kind !== o.kind || sq.order.target !== o.target) sq.setOrder({ kind: o.kind, target: o.target });
      }
    }
  }
};
