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
    // (above the mid-rise roofs along the avenues so an unsteered pilot never clips a tower right after launch)
    starts: [
      [-3000, -400, 520, 0],
      [-1600, -400, 520, 180],
      [400, -1800, 520, 75],
      [-3000, -2000, 520, 15],
      [2600, -2000, 520, 300],
      [-2200, 800, 520, 315],
      [-1400, -1800, 520, 165],
      [-2000, 2400, 520, 30]
    ].map(([x, y, z, deg]) => ({ x, y, z, heading: (deg * Math.PI) / 180 }))
  }
};

// The beta map a battle with the set-up `setup` is flown on, or null: Free Flight's only, whatever else is in the options.
export function betaOf(setup) {
  const o = setup?.sfOptions,
    b = setup?.starfighterMode === 'free_flight' && o?.variant === 'ground' && Object.hasOwn(BETA_MAPS, o.beta || '') ? BETA_MAPS[o.beta] : null;
  return b && b.file === String(o.landMap || '').toUpperCase() ? b : null;
}

// Each battle says which it is as its map is loaded (main.js, and layRaid in sflandraid.js, on the battle's thread too), so
// one beta battle leaves nothing on for the next.
let now = null;
export const setBeta = setup => void (now = betaOf(setup));
export const betaMap = file => !!now && now.file === String(file || '').toUpperCase();

// What the choice and the loading screen say of its download, while some of it is still to come (sfpacks.js bytesToCome).
const toCome = new Map();
export const setToCome = (b, bytes) => void toCome.set(b.file, Math.ceil(bytes / 1e6));
export const downloadLine = b => (toCome.get(b?.file) ? `${toCome.get(b.file)} MB to download.` : '');

// Those whose files this build has, all of them: [{ key, ...its row }]. One the site gave no answer for is not among them, and
// betaUnknown() is then true: asked again, it may be.
// (a site that does not answer must not hold up the choice, ms)
const LOOK = 8000,
  there = new Map();
export async function findBetaMaps() {
  await Promise.all(Object.entries(BETA_MAPS).map(look));
  return Object.entries(BETA_MAPS).flatMap(([key, b]) => (there.get(key) ? [{ key, ...b }] : []));
}
export const betaUnknown = () => Object.keys(BETA_MAPS).some(key => !there.has(key));
async function look([key, b]) {
  if (there.has(key)) return;
  const all = await Promise.all(b.at.map(has));
  if (all.includes(false)) there.set(key, false);
  else if (!all.includes(null)) there.set(key, true);
}
// (null: no answer, or one that says nothing of the file)
const has = path =>
  fetch((globalThis.SWR_BASE || '') + path, { method: 'HEAD', signal: AbortSignal.timeout(LOOK) }).then(
    r => (r.status === 204 || r.status === 404 || r.status === 410 ? false : r.ok || null),
    () => null
  );
