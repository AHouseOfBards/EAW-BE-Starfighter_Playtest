// What a map is called in Starfighter Command. Mostly the game's own name for it; a land map some mods never named has one of
// ours (sfland.js), and so has a space map whose name does not belong in the mod played: Halo has no Hoth. The strategy game
// keeps every name as it is.
import { mapTitle } from '../ted.js';
import { LAND_NAMES } from './sfland.js';
import { sfOwn } from './sffactions.js';

// By mod (its Workshop number): each says what a pilot sees there.
export const SPACE_NAMES = {
  // Humanity's Retaliation: the game's own maps, then its own, whose files are named for tests and films
  1886416517: {
    '_MP_SPACE_ALDERAAN.TED': 'Border Colony',
    '_MP_SPACE_BESPIN.TED': 'Amber Clouds',
    '_MP_SPACE_BOTHAWUI.TED': 'Twin Storms',
    '_MP_SPACE_CORUSCANT.TED': 'Silver Moon',
    '_MP_SPACE_DAGOBAH.TED': 'Green Shroud',
    '_MP_SPACE_DATHOMIR.TED': 'Debris Trail',
    '_MP_SPACE_ENDOR.TED': "Giant's Shadow",
    '_MP_SPACE_FELUCIA.TED': 'Eye of the Storm',
    '_MP_SPACE_GEONOSIS.TED': 'Dust Ring',
    '_MP_SPACE_HOTH.TED': 'Winter Watch',
    '_MP_SPACE_HYPORI.TED': 'Crimson Front',
    '_MP_SPACE_KAMINO.TED': 'Ocean World',
    '_MP_SPACE_KASHYYYK.TED': 'Storm Corridor',
    '_MP_SPACE_KESSEL.TED': 'Red Rock',
    '_MP_SPACE_KUAT.TED': 'Orbital Shipyards',
    '_MP_SPACE_NABOO.TED': 'Blue Haven',
    '_MP_SPACE_POLUS.TED': 'Ice Moons',
    '_MP_SPACE_RYLOTH.TED': 'Copper Drift',
    '_MP_SPACE_SALEUCAMI.TED': 'Violet Expanse',
    '_MP_SPACE_SHOLA.TED': 'Ember Field',
    '_MP_SPACE_TATOOINE.TED': 'Nebula Gate',
    '_MP_SPACE_THEMAW.TED': 'Dark Station',
    '_MP_SPACE_UTAPAU.TED': 'Dusty Orbit',
    '_MP_SPACE_YAVIN.TED': 'Distant Giant',
    '_MP_SPACE_PURPLE_NEBULA.TED': 'Purple Nebula',
    'DEMO_SPACE_GAS_GIANT.TED': 'Gas Giant',
    'DEMO_PROMO.TED': 'Blue Nebula',
    'DEMO_SCALE_TEST.TED': 'Pink Nebula',
    'DEMO_SHIPYARDS.TED': 'Shipyards',
    'DEMO_VIDEO_UPDATE_PREVIEW.TED': 'Teal Nebula',
    'FIREFIGHT_REACH.TED': 'Firefight: Reach',
    '_MP_SPACE_FIREFIGHT_TEST.TED': 'Low Orbit',
    'PLAYTESTER_MAP.TED': 'Azure Veil'
  }
};

const key = file => String(file || '').toUpperCase();
// The name of ours a space map has, if any.
export const ownSpaceName = file => sfOwn(SPACE_NAMES)?.[key(file)] || '';
export const sfMapName = file => LAND_NAMES[key(file)] || ownSpaceName(file) || mapTitle(file);
