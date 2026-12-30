// Beta maps: land maps of our own that are not finished, to be tried in Free Flight from a section of their own in its map
// choice (sffreemenu.js). Whoever has such a map asks betaMap(file) before loading it, and loads the ordinary map of that
// file, or none, where the answer is no. It imports nothing, so that anything can ask it.

// `file`: the land map a battle on it is said to be on. `name`, and `about`, one line for the choice. `at`: its files, from
// the site's root, the first of them there being all or most of what is downloaded. `land`, `times` (sftimeofday.js) and
// `weather` (sfweather.js): as the map has them, since it is not read before it is flown. `picture`: one for the choice, from
// the site's root. `starts`: where a pilot can come in, a list of { x, y, z, heading } (z over the battle's 0, heading in
// radians), for a map whose streets a craft has to come in along; over any other it is anywhere round it (sffreeflight.js).
export const BETA_MAPS = {
  ENDOR: {
    file: '_MP_LAND_ENDOR.TED',
    name: 'Endor',
    about: 'The forest around the shield generator, with ways to fly under the trees.',
    at: ['SFMAPS/ENDOR/LIST.BIN', 'SFMAPS/ENDOR/MAP.TED'],
    land: 'Forest',
    times: ['day', 'dusk', 'night'],
    weather: ['rain'],
    picture: 'SFMAPS/ENDOR/CARD.WEBP'
  },
  CORUSCANT: {
    file: 'SF_CO_CORUSCANT.TED',
    name: 'Coruscant',
    about: 'The city, from the rooftops down to its lowest streets.',
    at: ['coruscant/SF_CO_LIST.BIN', 'coruscant/SF_CO_CORUSCANT.TED'],
    land: 'City',
    times: ['day', 'dusk', 'night'],
    weather: [],
    picture: 'coruscant/CARD.WEBP',
    // (along its avenues above the low canyon walls so an unsteered pilot never clips a building right after launch)
    starts: [
      [-3000, -400, 260, 0],
      [-1600, -400, 260, 180],
      [400, -1800, 260, 75],
      [-3000, -2000, 280, 15],
      [2600, -2000, 280, 300],
      [-2200, 800, 280, 315],
      [-1400, -1800, 280, 165],
      [-2000, 2400, 260, 30]
    ].map(([x, y, z, deg]) => ({ x, y, z, heading: (deg * Math.PI) / 180 }))
  }
};

// The beta map a battle with the set-up `setup` is flown on, or null: Free Flight's only, whatever else is in the options.
export function betaOf(setup) {
  const o = setup?.sfOptions,
    b = setup?.starfighterMode === 'free_flight' && o?.variant === 'ground' && Object.hasOwn(BETA_MAPS, o.beta || '') ? BETA_MAPS[o.beta] : null;
  return b && b.file === String(o.landMap || '').toUpperCase() ? b : null;
}

// Each battle says which it is before its map is loaded (main.js, and layRaid in sflandraid.js, on the battle's thread too), so
// one beta battle leaves nothing on for the next.
let now = null;
export const setBeta = setup => void (now = betaOf(setup));
export const betaMap = file => !!now && now.file === String(file || '').toUpperCase();

// What the choice and the loading screen say of its download, while some of it is still to come (sfpacks.js bytesToCome).
const toCome = new Map();
export const setToCome = (b, bytes) => void toCome.set(b.file, Math.ceil(bytes / 1e6));
export const downloadLine = b => (toCome.get(b?.file) ? `${toCome.get(b.file)} MB to download.` : '');

// Those whose files this build has: [{ key, ...its row }].
// (a site that does not answer must not hold up the choice, ms)
const LOOK = 8000;
let looking = null;
export const findBetaMaps = () => (looking ||= Promise.all(Object.entries(BETA_MAPS).map(look)).then(all => all.filter(Boolean)));
async function look([key, b]) {
  for (const path of b.at) {
    const r = await fetch((globalThis.SWR_BASE || '') + path, { method: 'HEAD', signal: AbortSignal.timeout(LOOK) }).catch(() => null);
    if (r?.ok && r.status !== 204) return { key, ...b };
  }
  return null;
}
