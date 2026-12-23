// Voices in the Starfighter modes where a game's own data leaves one out or gets it wrong. Sound only: nothing here is
// part of the simulation.

import { db } from '../gamedata.js';
import { SF_SOURCES, sfIdentity, sfOwn, sfSource } from './sffactions.js';

const FOTR = '1976399102';

// A craft with no voice of its own speaks with another craft's, by source and type name (a squadron or its craft).
const VOICE_OF = {
  [FOTR]: { VULPUS_SQUADRON_MP: 'Belbullab24', GINIVEX_VULPUS_ESCORT: 'Belbullab24' }
};

// A craft's voice line for `tag` (SFXEvent_Select and the like), or another's that stands in for it. '' for none.
export function craftVoice(type, tag) {
  const own = type?.str?.(tag);
  if (own) return own;
  const other = sfOwn(VOICE_OF)?.[String(type?.name || '').toUpperCase()];
  return (other && db.type(other)?.str(tag)) || '';
}

// A gun's sound in the Starfighter modes, never a voice line: a mod can give a craft's guns its attack call (Humanity's
// Retaliation's Sabre has SFXEvent_Fire Unit_Attack_UNSC_Sabre), which would then speak at every shot. '' for one.
// A gun of `proj` with no sound of its own (none, a voice, or one the mod does not have: its craft borrow the base
// game's Unit_Y_Wing_Fire) is heard by its source's gunSounds (sffactions.js), where it gives one.
export function sfGunSound(name, proj = null) {
  let own = gunSoundOf(name);
  // (the base game's TIE Defender fires its ion cannon with a torpedo's sound)
  if (proj && /ION_CANNON/i.test(proj.name) && /TORPEDO/i.test(own) && db.sfx.get('UNIT_ION_FIRE')) own = 'Unit_Ion_Fire';
  if (own && db.sfx.get(own.trim().toUpperCase())) return own;
  const table = proj && SF_SOURCES[sfSource()]?.gunSounds;
  return (table && table.find(([re]) => re.test(proj.name))?.[1]) || own;
}
// A fleet ship's hardpoint guns whose sound the mod leaves out are heard by the source's gunSounds too.
export function giveGunSounds(u) {
  if (!SF_SOURCES[sfSource()]?.gunSounds) return;
  for (const h of u.hardpoints || [])
    if (h.isWeapon && h.proj && !db.sfx.has(String(h.fireSfx || '').trim().toUpperCase())) h.fireSfx = sfGunSound(h.fireSfx, h.proj) || h.fireSfx;
}
function gunSoundOf(name) {
  if (!name) return '';
  const ev = db.sfx.get(String(name).trim().toUpperCase());
  if (!ev) return name;
  if (ev.bool('Is_Unit_Response_VO') || ev.bool('Is_HUD_VO') || ev.bool('Is_Ambient_VO')) return '';
  const all = [...ev.list('Samples'), ...ev.list('Pre_Samples')];
  return all.some(s => /[\\/]Voices?[\\/]|_ENG\.wav$/i.test(s)) ? '' : name;
}

// How much further than its own a gun's sound is heard in the Starfighter modes: as far as the base game's guns
// (their sounds' Volume_Saturation_Distance), where a mod's fade within a few lengths (Humanity's Retaliation's at
// 50 to 150). 1 for one heard that far already.
const GUN_HEARD = 300;
export function sfGunReach(name) {
  const sat = name ? db.sfx.get(String(name).trim().toUpperCase())?.num('Volume_Saturation_Distance', GUN_HEARD) : GUN_HEARD;
  return sat > 0 ? Math.max(1, GUN_HEARD / sat) : 1;
}

// How deep a ship's gun sounds for the ship's size, as a share of its sound's own pitch. Only for the sounds the base game
// (and most mods) give every ship alike: one turbolaser is heard from a gunboat and from a Super Star Destroyer. A sound
// a mod made for one ship or one size of gun stays as it is.
const SHARED = /^UNIT_(TURBO|ION|UNDERWORLD_TURBO|UNDERWORLD_ION|(REBEL|EMPIRE|UNDERWORLD|PIRATE)_SHIP_LASER(_CANNON)?)_FIRE$/i;
const FRIGATE = 120; // half the length of a ship heard as the sound was made
export function sfGunPitch(ship, name) {
  if (!ship || ship.isFighter || !(ship.hitA > 0) || !SHARED.test(String(name || '').trim())) return 1;
  return Math.max(0.7, Math.min(1.12, 1 - Math.log2(ship.hitA / FRIGATE) * 0.09));
}

// A side's own lines for winning and losing, by identity, where its faction borrows another side's announcer.
const OWN_END = {
  CIS: ['CIS_Battle_Victory', 'CIS_Battle_Lost'],
  REPUBLIC: ['Republic_Battle_Victory', 'Republic_Battle_Lost']
};
const has = n => !!n && db.sfx.has(n.toUpperCase());

// The line `faction` speaks for the end of a battle (`tag` is SFXEvent_HUD_Won_Space_Battle or the like), without any
// of its recordings named for the other result (a mod's defeat line that holds a victory, say).
export function sfEndLine(faction, tag) {
  const won = !/LOST/i.test(tag),
    own = OWN_END[sfIdentity(faction?.name)]?.[won ? 0 : 1],
    name = has(own) ? own : faction?.str?.(tag) || '';
  const ev = db.sfx.get(name.toUpperCase());
  if (!ev) return name;
  const wrong = won ? /DEFEAT|LOST|LOSE/i : /VICTORY|WIN/i,
    all = ev.list('Samples'),
    keep = all.filter(s => !wrong.test(s));
  if (!keep.length || keep.length === all.length) return name;
  const key = 'SF_' + name.toUpperCase();
  if (!db.sfx.has(key)) {
    const only = Object.create(ev);
    only.list = k => (k === 'Samples' ? keep : ev.list(k));
    db.sfx.set(key, only);
  }
  return key;
}
