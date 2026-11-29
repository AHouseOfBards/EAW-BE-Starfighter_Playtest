// Starfighter battle data: each faction's fleet (capital ships, AI squadrons, the Hangar roster, the Deep Strike
// Starbase), AI callsigns, and the hull/shield pools fleet ships are normalised to. Data and pure helpers only.

import { db } from '../gamedata.js';
import { starfighterProfileForType } from './starfighterdefs.js';

// The Hangar's three tiers: four free craft, two Elite craft (no team limit or cooldown) and two Heroes.
export const ELITE_BP_COST = 500;
export const HERO_BP_COST = 2200;
export const HERO_FREIGHTER_BP_COST = 2800;
export const HERO_COOLDOWN_S = 60;
export const RESPAWN_DELAY_BASE = 4.0;
export const RESPAWN_DELAY_NO_HANGAR = 7.0;
export const SPAWN_PROTECT_AFTER_JUMP = 4.5;

export const FACTION_FLEETS = {
  REBEL: {
    flagship: 'Calamari_Cruiser',
    lightFrigate: 'Nebulon_B_Frigate',
    heavyFrigate: 'Alliance_Assault_Frigate',
    escort: 'Corellian_Corvette',
    raider: 'Corellian_Gunboat',
    convoy: 'Marauder_Missile_Cruiser',
    station: 'Rebel_Star_Base_5', // Deep Strike's Station target
    aiFighters: ['Rebel_X-Wing_Squadron', 'A_Wing_Squadron', 'Z95_Headhunter_Rebel_Squadron'],
    aiBombers: ['Y-Wing_Squadron', 'B-Wing_Squadron'],
    roster: [
      { key: 'Rebel_X-Wing_Squadron', name: 'X-Wing', role: 'Fighter', desc: 'Balanced shields, quad lasers, and 6 proton torpedoes.', bp: 0 },
      { key: 'VWing_Squadron_R', name: 'V-Wing', role: 'Interceptor', desc: 'Fast-firing close-range dogfighter with no ordnance.', bp: 0 },
      { key: 'Z95_Headhunter_Rebel_Squadron', name: 'Z-95 Headhunter', role: 'Fighter', desc: 'Heavy shields and 8 concussion missiles.', bp: 0 },
      { key: 'Y-Wing_Squadron', name: 'Y-Wing', role: 'Bomber', desc: '12 proton torpedoes and a dorsal ion auto-turret.', bp: 0 },
      { key: 'A_Wing_Squadron', name: 'A-Wing', role: 'Interceptor', desc: 'Top speed, tight turn rate, and 6 concussion missiles.', bp: ELITE_BP_COST, elite: true },
      { key: 'B-Wing_Squadron', name: 'B-Wing', role: 'Heavy Bomber', desc: 'Heavy armor, heavy cannons, and 18 proton torpedoes.', bp: ELITE_BP_COST, elite: true },
      { key: 'Red_Squadron', name: 'Red Squadron', role: 'Hero', desc: 'Six-ship X-Wing ace wing with 8 proton torpedoes.', bp: HERO_BP_COST, hero: true },
      { key: 'Millennium_Falcon', name: 'Millennium Falcon', role: 'Hero', desc: 'Fast YT-1300 freighter with auto-turret and 10 missiles.', bp: HERO_FREIGHTER_BP_COST, hero: true }
    ]
  },
  EMPIRE: {
    flagship: 'Star_Destroyer',
    lightFrigate: 'Acclamator_Assault_Ship',
    heavyFrigate: 'Victory_Destroyer',
    escort: 'Tartan_Patrol_Cruiser',
    raider: 'Broadside_Class_Cruiser',
    convoy: 'Acclamator_Assault_Ship',
    station: 'Empire_Star_Base_5',
    aiFighters: ['TIE_Fighter_Squadron', 'TIE_Interceptor_Squadron', 'TIE_Defender_Squadron'],
    aiBombers: ['TIE_Bomber_Squadron'],
    roster: [
      { key: 'TIE_Fighter_Squadron', name: 'TIE Fighter', role: 'Fighter', desc: 'Seven-ship wing with higher hull durability than the Interceptor.', bp: 0 },
      { key: 'TIE_Interceptor_Squadron', name: 'TIE Interceptor', role: 'Interceptor', desc: 'High speed and rapid quad lasers on a light hull.', bp: 0 },
      { key: 'TIE_Scout_Squadron', name: 'TIE Scout', role: 'Fighter', desc: 'Shielded recon fighter with extended sensors and 6 missiles.', bp: 0 },
      { key: 'TIE_Bomber_Squadron', name: 'TIE Bomber', role: 'Bomber', desc: 'Four-ship bomber wing carrying 16 proton torpedoes.', bp: 0 },
      { key: 'TIE_Phantom_Squadron', name: 'TIE Phantom', role: 'Interceptor', desc: 'High-speed shielded ambush fighter with heavy laser output.', bp: ELITE_BP_COST, elite: true },
      { key: 'TIE_Defender_Squadron', name: 'TIE Defender', role: 'Heavy Fighter', desc: 'Heavy shields, strong lasers, and 10 proton torpedoes.', bp: ELITE_BP_COST, elite: true },
      { key: 'Darth_Vader_TIE_Fighter_Squadron', name: "Vader's TIE Adv.", role: 'Hero', desc: 'Darth Vader and Black Squadron with 6 proton torpedoes.', bp: HERO_BP_COST, hero: true },
      { key: 'Slave_I', name: 'Slave I', role: 'Hero', desc: 'Boba Fett heavy gunship with 12 concussion missiles.', bp: HERO_FREIGHTER_BP_COST, hero: true }
    ]
  },
  UNDERWORLD: {
    flagship: 'Kedalbe_Battleship',
    lightFrigate: 'Interceptor4_Frigate',
    heavyFrigate: 'Vengeance_Frigate',
    escort: 'Crusader_Gunship',
    raider: 'Marauder_Underworld',
    convoy: 'Corellian_Corvette_Underworld',
    station: 'Underworld_Star_Base_5',
    aiFighters: ['Underworld_Pirate_Fighter_Squadron', 'StarViper_Squadron', 'VWing_Squadron_P', 'Z95_Headhunter_Underworld_Squadron'],
    aiBombers: ['Skipray_Squadron'],
    roster: [
      { key: 'Underworld_Pirate_Fighter_Squadron', name: 'Pirate Fighter', role: 'Fighter', desc: 'Sturdy frontline fighter armed with 8 concussion missiles.', bp: 0 },
      { key: 'VWing_Squadron_P', name: 'Pirate V-Wing', role: 'Interceptor', desc: 'Light, fast-firing dogfighter with no ordnance.', bp: 0 },
      { key: 'Z95_Headhunter_Underworld_Squadron', name: 'Z-95 Headhunter', role: 'Fighter', desc: 'Shielded raider armed with 6 proton torpedoes.', bp: 0 },
      { key: 'Skipray_Squadron', name: 'Skipray Blastboat', role: 'Bomber', desc: 'Armored gunboat with 12 proton torpedoes and an ion turret.', bp: 0 },
      { key: 'StarViper_Squadron', name: 'StarViper', role: 'Interceptor', desc: 'High agility, heavy lasers, and 6 concussion missiles.', bp: ELITE_BP_COST, elite: true },
      { key: 'Underworld_TIE_Defender_Squadron', name: 'Stolen TIE Defender', role: 'Heavy Fighter', desc: 'Heavy shields, strong lasers, and 10 proton torpedoes.', bp: ELITE_BP_COST, elite: true },
      { key: 'IG-2000', name: 'IG-2000', role: 'Hero', desc: 'IG-88 solo interceptor with heavy regenerating shields.', bp: HERO_BP_COST, hero: true },
      { key: 'Houndstooth', name: "Hound's Tooth", role: 'Hero', desc: 'Bossk armored freighter with heavy shields and 16 missiles.', bp: HERO_FREIGHTER_BP_COST, hero: true }
    ]
  }
};

const AI_CALLSIGNS = {
  REBEL: ['Red Two', 'Gold Three', 'Blue Four', 'Green Five', 'Rogue Six'],
  EMPIRE: ['Obsidian Two', 'Saber Three', 'Black Four', 'Onyx Five', 'Scimitar Six'],
  UNDERWORLD: ['Viper Two', 'Krayt Three', 'Talon Four', 'Rancor Five', 'Banshee Six']
};

export function callsignsForFaction(name) {
  const k = String(name || '').toUpperCase();
  if (k.includes('EMPIRE')) return AI_CALLSIGNS.EMPIRE;
  if (k.includes('UNDERWORLD') || k.includes('CONSORTIUM') || k.includes('ZANN') || k.includes('PIRATE')) return AI_CALLSIGNS.UNDERWORLD;
  return AI_CALLSIGNS.REBEL;
}

export function fleetForFaction(name) {
  const k = String(name || '').toUpperCase();
  if (k.includes('EMPIRE')) return FACTION_FLEETS.EMPIRE;
  if (k.includes('UNDERWORLD') || k.includes('CONSORTIUM') || k.includes('ZANN') || k.includes('PIRATE')) return FACTION_FLEETS.UNDERWORLD;
  return FACTION_FLEETS.REBEL;
}

export function rosterForFaction(name) {
  return fleetForFaction(name).roster.filter(r => !!db.type(r.key));
}

export function normalizeCapitalStats(u, role, hpScale = 1) {
  if (!u) return;
  // Normalize baseline hull/shield pools across Rebel, Empire, and Underworld so no faction's escorts/frigates steamroll another.
  const targetHull =
    role === 'flagship'
      ? 9000
      : role === 'capital'
        ? 6000
      : role === 'frigate'
        ? Math.round(3200 * hpScale)
        : role === 'raider'
          ? 780
          : role === 'escort'
            ? Math.round(620 * hpScale)
            : role === 'convoy'
              ? 1100
              : u.maxHealth;
  const k = u.maxHealth > 0 ? targetHull / u.maxHealth : 1;
  u.maxHealth = Math.max(120, targetHull);
  u.health = u.maxHealth;
  if (u.maxShield > 0 || role === 'convoy') {
    const targetShield =
      role === 'flagship'
        ? 4500
        : role === 'capital'
          ? 3000
        : role === 'frigate'
          ? Math.round(1400 * hpScale)
          : role === 'convoy'
            ? 500
            : role === 'raider' || role === 'escort'
              ? Math.round(360 * hpScale)
              : Math.round(u.maxShield * k);
    u.maxShield = Math.max(80, targetShield);
    u.shield = u.maxShield;
  }
  if (u.hardpoints) {
    for (const hp of u.hardpoints) {
      if (hp.maxHealth > 0) {
        hp.maxHealth = Math.max(50, Math.round(hp.maxHealth * Math.max(0.55, Math.min(1.4, k))));
        hp.health = hp.maxHealth;
      }
    }
  }
}

// Starfighter modes fly every craft on one balance curve (the sf* fields of its starfighterdefs.js profile) instead
// of the RTS's own pools, which were never meant for cockpit dogfights. Speeds keep the X-wing's as the reference
// (144 top speed at a 1.25 flight scale for an effective 5.6). In a Hero squadron the leader carries the Hero's pools
// and every wingman flies the leader's craft at a share of them.
const REF_PACE = 144 * 1.25,
  REF_EFF = 5.6,
  HERO_WINGMAN_SHARE = 0.35;
export function normalizeFighterStats(u, lead = null) {
  if (!u?.isFighter) return;
  const own = starfighterProfileForType(u.type);
  const p = lead ? starfighterProfileForType(lead.type) : own;
  if (!(p?.sfHull > 0)) return;
  const k = lead && lead !== u ? HERO_WINGMAN_SHARE : 1;
  u.maxHealth = Math.max(1, Math.round(p.sfHull * k));
  u.health = u.maxHealth;
  u.maxShield = Math.round((p.sfShield || 0) * k);
  u.shield = u.maxShield;
  u.shieldRate = (p.sfShieldRegen || 0) * k;
  if (p.sfEffSpeed > 0) u.maxSpeed = (REF_PACE * (p.sfEffSpeed / REF_EFF)) / (own.speedScale || 1);
}

// The same for every craft of a newly spawned squadron (or a lone Hero ship).
export function normalizeSquadStats(sq, hero = false) {
  const fighters = sq?.isSquad ? sq.fighters : sq ? [sq] : [];
  const lead = hero && fighters.length > 1 ? fighters[0] : null;
  for (const f of fighters) normalizeFighterStats(f, lead);
}

export function isBomberType(type) {
  const n = String(type?.name || '').toUpperCase();
  return /BOMBER|Y[-_]?WING|B[-_]?WING|SKIPRAY|DEFENDER/.test(n);
}
