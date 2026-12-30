// Free Flight: any craft of the game over any map, alone. No enemies, guns, clock or score: the mode's rules are its row of
// MODE_RULES (sfmode.js), and these are its methods (mixed in like the other modes'). What belongs to the map stays, and
// cannot be hurt. Solo only: it runs on the page, not on the battle thread (sfbattlelink.js wantsThread).

import { simRandom } from './simrandom.js';
import { betaOf } from './sfbetamaps.js';
import { fleetForFaction, rosterForFaction } from './sffactions.js';
import { isBuildPadType } from './sim.js';

// The craft each of `factions` has in the Hangar: one entry for each side with craft of its own, in the order given.
export function freeSides(factions) {
  const seen = new Set();
  return (factions || []).filter(f => {
    const fleet = fleetForFaction(f);
    return !fleet.unsupported && !seen.has(fleet) && seen.add(fleet) && rosterForFaction(f).length;
  });
}

// How far out a craft comes in over a land map (a share of the way to its edge), at so many places round it, each moved to
// either side by up to `STRAY` of the way to the next.
const IN = 0.92,
  PLACES = 10,
  STRAY = 0.35;

export const freeMethods = {
  // The sides the Hangar offers craft of.
  freeFactions() {
    return (this.freeList ||= freeSides(this.options.factions?.length ? this.options.factions : this.teams.map(t => t.factionName || t.faction)));
  },

  // The craft with Hangar key `key`, whichever side's it is.
  freeEntry(key) {
    for (const f of this.freeFactions()) {
      const entry = rosterForFaction(f).find(r => r.key === key);
      if (entry) return entry;
    }
    return null;
  },

  // Whether `u` of the map's own stays: what no side of the battle owns, but not the pads a player would build on.
  freeKeeps(u) {
    if (!(u.player?.id < 0 || u.player?.team?.mapSide) || u.isPad || isBuildPadType(u.type)) return false;
    u.sfInvincible = true;
    u.holdFire = true;
    return true;
  },

  // A pilot whose craft was lost, and what is on the map, held (a script or its own AI can clear a hold).
  freeStep() {
    for (const u of this.world.units) if (!u.dead && u.sfInvincible && !u.holdFire && !u.player?.human) u.holdFire = true;
    for (const ps of this.playerState.values()) if (ps.freeLost) this.recallPilot(ps.player);
  },

  // Free Flight's part of onUnitKilled: the pilot's own craft lost ends the flight, a wingman does not.
  freeKill(u) {
    for (const ps of this.playerState.values())
      if (ps.squad && (ps.squad === u || ps.squad === u.squad) && (u.sfPiloted || !ps.squad.isSquad || !ps.squad.fighters.some(f => !f.dead))) ps.freeLost = true;
  },

  // The pilot goes back to the Hangar at once, and their squadron is gone (lockstep command `sfRecall`, or directly).
  recallPilot(player) {
    const ps = player && this.playerState.get(player.id);
    if (this.kind !== 'free_flight' || !ps?.squad) return { ok: false, why: 'Not flying' };
    const w = this.world,
      sq = ps.squad;
    for (const f of sq.isSquad ? [...sq.fighters] : [sq]) if (!f.dead) w.removeUnit(f);
    sq.dead = true;
    ps.squad = null;
    ps.freeLost = false;
    ps.needsPick = true;
    ps.respawnTimer = 0;
    w.setPossessed?.(player, 0);
    w.onEvent('sfRecalled', { player });
    return { ok: true };
  },

  // Where pilot `player` comes in: over a land map from any side of it, every time from another, heading for its middle; on
  // a beta map at one of its own places, where it names some; in space at the launch point of their side.
  freeLaunch(st, player = null) {
    const land = this.world.sfLand;
    if (!land) return this.stagePoint(st, player);
    const own = betaOf({ starfighterMode: this.kind, sfOptions: this.options })?.starts;
    if (own)
      return this.elsewhere(
        st,
        player,
        own.map((p, i) => ({ ...p, i })),
        p => p.z
      );
    const at = Array.from({ length: PLACES }, (_, i) => {
      const a = ((i + (simRandom() * 2 - 1) * STRAY) / PLACES) * 2 * Math.PI,
        // (on the edge of the field, which is no circle)
        out = IN / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))),
        x = Math.cos(a) * out * land.halfX,
        y = Math.sin(a) * out * land.halfY;
      return { i, x, y, heading: Math.atan2(-y, -x) };
    });
    return this.elsewhere(st, player, at, p => this.clearHeight(p.x, p.y, p.heading));
  }
};
