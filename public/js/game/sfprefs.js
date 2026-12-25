// The pilot's own settings for the Starfighter modes that are not controls, kept in this browser (Tweaks: sftweaks.js).
// `minimap`: the battle's map in the corner while flying, 1 or 0. `hitSound`: how loud the tick of a hit on an enemy
// and the thump of a kill are, 0 (off) to 1. Hardcore has neither (sfhardcore.js). `passSound`: how loud
// an enemy's shot going by close is (sfcues.js). `water`: what the water of a battle over
// land mirrors is drawn at full size every frame, craft too, 1; or at half size every other frame, 0 (sflandwater.js).
// `shake`: how much our cameras shake, 0 (not at all) to 1. `flash`: how bright flashes are that light up much of the view
// (hits, jumps, blasts, lightning, abilities), FLASH_LEAST to 1: never none, or a hit would not be seen.
// `safeMarkers`: the two sides in colours the colour-blind can tell apart, 1 or 0 (sfcolours.js).
// `landSpeed`: speed over a planet, on trial: 0 as usual, 1 a quicker cruise, 2 a faster craft (sflandpace.js).
// `vibration`: the controller shakes with hits, blasts and launches, 1 or 0 (sfrumble.js).
export const FLASH_LEAST = 0.2;
export const SF_PREFS = { minimap: 1, hitSound: 0.5, passSound: 0.5, water: 1, vibration: 1, shake: 1, flash: 1, safeMarkers: 0, landSpeed: 0 };
const MOST = { landSpeed: 2 };
const KEY = { minimap: 'sbf.minimap', hitSound: 'sbf.hitSound', passSound: 'sbf.passSound', water: 'sbf.water', vibration: 'sbf.vibration', shake: 'sbf.shake', flash: 'sbf.flash', safeMarkers: 'sbf.safeMarkers', landSpeed: 'sbf.landSpeed' };
const within = (k, v) => Math.max(k === 'flash' ? FLASH_LEAST : 0, Math.min(MOST[k] ?? 1, v));

try {
  if (typeof localStorage !== 'undefined')
    for (const k of Object.keys(SF_PREFS)) {
      const v = localStorage.getItem(KEY[k]);
      if (v !== null && v !== '' && Number.isFinite(+v)) SF_PREFS[k] = within(k, +v);
    }
} catch {}

export function setSfPref(name, v) {
  SF_PREFS[name] = within(name, +v || 0);
  try {
    localStorage.setItem(KEY[name], String(SF_PREFS[name]));
  } catch {}
  return SF_PREFS[name];
}

// The craft last flown for a side, by its key in the Hangar: likely the next one too, so its cockpit is made first.
const FLOWN = 'sbf.lastFlown.';
export function lastFlown(side) {
  try {
    return localStorage.getItem(FLOWN + side);
  } catch {
    return null;
  }
}
export function setLastFlown(side, key) {
  try {
    localStorage.setItem(FLOWN + side, key);
  } catch {}
}
