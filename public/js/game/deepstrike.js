// Deep Strike: an asymmetric raid. One side attacks with a limited pool of tickets; the other defends a single target,
// either its faction's Flagship (alone, with a heavier hull) or its Tech 5 Starbase, and respawns without limit. The
// attackers win by destroying the target. The defenders win when the attackers run out of tickets, or when a hidden
// 15-minute clock runs out; only the last two minutes of it are shown.
// Methods of StarfighterMode (mixed in by starfightermode.js); `this` is the mode.

import { db } from '../gamedata.js';
import { simRandom } from './simrandom.js';

export const DS_TICKETS = 70;
export const DS_TIME = 15 * 60;
export const DS_ALERT = 2 * 60;
// The Flagship target's hull and shields, as a share of a Flagship's usual pools.
const DS_FLAGSHIP_POOL = 1.6;

export const deepStrikeMethods = {
  // The attacking side: team index 0 or 1 (from the battle's options; the first team by default).
  setupDeepStrike(opts = {}) {
    const atkIdx = opts.attackerTeam === 1 ? 1 : 0;
    this.attackerTeamIdx = atkIdx;
    this.phase = 'deep_strike';
    // Lockstep: every client rolls the same variant from the shared simulation seed.
    this.variant = opts.variant === 'capital' || opts.variant === 'station' ? opts.variant : simRandom() < 0.5 ? 'capital' : 'station';
    this.tickets = DS_TICKETS;
    this.timeLeft = DS_TIME;
    this.alerted = false;
    this.eventTimer = 60;
    for (const st of this.teamState.values()) {
      st.attacking = st.index === atkIdx;
      if (st.attacking) {
        this.spawnHangarShip(st);
        continue;
      }
      const station = this.variant === 'station' && db.type(st.fleet.station) ? st.fleet.station : null;
      st.target = station ? this.spawnStation(st, station) : this.spawnCapital(st.owner, st.fleet.flagship, st.anchor.x, st.anchor.y, st.anchor.heading, 1.0, 'flagship');
      if (!st.target) continue;
      if (!station) {
        st.flagship = st.target;
        const u = st.target;
        u.maxHealth = Math.round(u.maxHealth * DS_FLAGSHIP_POOL);
        u.health = u.maxHealth;
        if (u.maxShield > 0) {
          u.maxShield = Math.round(u.maxShield * DS_FLAGSHIP_POOL);
          u.shield = u.maxShield;
        }
      }
      // Defenders launch from beside the target and re-arm at it.
      const side = st.index === 0 ? -1 : 1,
        dir = -side;
      const b = this.hullBox(st.target);
      st.stageAnchor = this.clearPoint(st.target.x - dir * b.hx * 0.3, st.target.y + side * (b.hy + 420), st.anchor.heading);
    }
    // The raid is fought under fog, but the attackers' intelligence has the target: it and the space around it are
    // always in their sight.
    const { atk, def } = this.deepStrikeSides();
    if (atk && def?.target && this.world.reveals) {
      const b = this.hullBox(def.target);
      this.world.reveals.push({ team: atk.team, x: def.target.x, y: def.target.y, r: Math.hypot(b.hx, b.hy) + 800, until: 1e9 });
    }
  },

  // The defenders' Tech 5 Starbase, with its own shields, weapons and garrison, deep in their half.
  spawnStation(st, typeName) {
    const t = db.type(typeName);
    const at = this.placeHull(typeName, st.anchor.x, st.anchor.y, st.index === 0 ? -1 : 1);
    const u = this.world.spawn(t, st.owner, at.x, at.y, st.anchor.heading);
    if (!u || u.isSquad) return null;
    u.sfRole = 'station';
    return u;
  },

  deepStrikeSides() {
    let atk = null,
      def = null;
    for (const st of this.teamState.values()) {
      if (st.attacking) atk = st;
      else def = st;
    }
    return { atk, def };
  },

  // A unit has died in a Deep Strike: the target's loss ends it, and attacking fighters cost tickets, two for a human
  // pilot's own craft and one for any other.
  deepStrikeKill(u, vicSt) {
    if (!vicSt) return;
    if (u === vicSt.target) {
      this.declareVictory(this.otherTeam(vicSt));
      return;
    }
    if (!vicSt.attacking || !u.isFighter) return;
    const pilot = !!u.player?.human && (u.sfPiloted || !u.squad);
    this.tickets = Math.max(0, this.tickets - (pilot ? 2 : 1));
    if (this.tickets <= Math.round(DS_TICKETS * 0.2) && !this.victoryNearFired.has('tickets')) {
      this.victoryNearFired.add('tickets');
      this.world.onEvent('sfVictoryNear', { teamId: this.otherTeam(vicSt).team.id });
    }
    if (this.tickets <= 0) this.declareVictory(this.otherTeam(vicSt));
  },

  updateDeepStrike(dt) {
    const { def } = this.deepStrikeSides();
    if (!def) return;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (!this.alerted && this.timeLeft <= DS_ALERT) {
      this.alerted = true;
      this.world.onEvent('sfPhaseBanner', {
        kind: 'deep_strike_alert',
        attackerTeamId: this.otherTeam(def).team.id,
        atkTitle: '2:00 REMAINING',
        atkSubtitle: 'DESTROY THE TARGET',
        defTitle: '2:00 REMAINING',
        defSubtitle: 'DEFEND THE TARGET'
      });
    }
    if (this.timeLeft <= 0) this.declareVictory(def);
  },

  deepStrikeBanner() {
    const { atk, def } = this.deepStrikeSides();
    if (!atk || !def) return;
    const what = this.variant === 'station' ? 'STARBASE' : 'FLAGSHIP';
    this.world.onEvent('sfPhaseBanner', {
      kind: 'deep_strike',
      attackerTeamId: atk.team.id,
      atkTitle: `DESTROY THE ENEMY ${what}`,
      atkSubtitle: `${DS_TICKETS} ATTACKER TICKETS`,
      defTitle: `DEFEND THE ${what}`,
      defSubtitle: 'UNLIMITED RESPAWNS'
    });
  },

  // The Deep Strike part of the HUD state: tickets, the target's hull, and the clock once it is in its last two minutes.
  deepStrikeHud() {
    const { atk, def } = this.deepStrikeSides();
    const t = def?.target;
    const pct = t && !t.dead && t.maxHealth > 0 ? Math.round((t.health / t.maxHealth) * 100) : 0;
    return {
      variant: this.variant,
      attackerIdx: atk?.index ?? 0,
      tickets: this.tickets,
      maxTickets: DS_TICKETS,
      targetPct: pct,
      targetLabel: this.variant === 'station' ? 'STARBASE' : 'FLAGSHIP',
      clock: this.timeLeft <= DS_ALERT ? this.timeLeft : null
    };
  }
};
