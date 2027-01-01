// The weather of a raid on a ground base (sflandraid.js): which there is, and what it does to the battle. Every page and
// every thread works out the same one for itself, from the battle's set-up. How it looks is in sfweatherview.js.
import { loadLandTables } from './landtables.js';
import { timeOf, timesOf } from './sftimeofday.js';

// Each kind of weather:
//   lock   the share left of the range torpedoes lock on from, and of how far ahead a tracking missile looks
//   guns   the share left of an anti-aircraft gun's reach
//   sight  how far off an AI pilot sees another craft (units): the same for every skill, and for both sides
// Clear weather has no row, and changes nothing.
export const WEATHER = {
  rain: { label: 'Rain', name: 'Heavy rain', lock: 0.8, guns: 0.85, sight: 1400 },
  snow: { label: 'Snow', name: 'Heavy snow', lock: 0.7, guns: 0.8, sight: 1200 },
  sand: { label: 'Sandstorm', name: 'Sandstorm', said: 'A sandstorm', lock: 0.6, guns: 0.7, sight: 1000 }
};
// How often a raid with random weather has none.
export const CLEAR_SHARE = 0.4;

// What the host can ask for (setup.sfOptions.dsWeather), in the order the settings show it.
export const WEATHER_WISHES = [['', 'Random'], ['none', 'Clear'], ...Object.entries(WEATHER).map(([k, w]) => [k, w.label])];
export const weatherWish = v => (WEATHER_WISHES.some(([k]) => k === v) ? v : '');
export const weatherLabel = v => WEATHER_WISHES.find(([k]) => k === weatherWish(v))[1];
// What the settings say under it.
export const WEATHER_NOTE = 'Maps it does not suit get their own weather.';

// The weather each kind of land has when its map's own files give it none, and what it can never have. (No map of these
// raids is on volcanic land, the only kind with the game's falling ash: it would have no weather.)
const LANDS = {
  ARCTIC: { has: 'snow', never: ['sand', 'rain'] },
  DESERT: { has: 'sand', never: ['snow', 'rain'] },
  VOLCANIC: { has: '', never: ['rain', 'snow', 'sand'] },
  TEMPERATE: { has: 'rain', never: ['sand', 'snow'] },
  FOREST: { has: 'rain', never: ['sand', 'snow'] },
  SWAMP: { has: 'rain', never: ['sand', 'snow'] },
  URBAN: { has: 'rain', never: ['sand', 'snow'] }
};
// The game's names for them (WeatherScenarios.xml, WeatherAudio.xml).
const NAMES = { rain: 'rain', snow: 'snow', sandstorm: 'sand' };

export const weatherSound = kind => Object.keys(NAMES).find(n => NAMES[n] === kind) || '';

// The kind an environment of a map has of its own, or ''.
export function weatherOf(env, scenarios) {
  const s = scenarios?.get(String(env?.weather || '').toUpperCase());
  for (const p of s?.phases || []) if (p.strength > 0 && NAMES[p.name]) return NAMES[p.name];
  return '';
}

// The kinds a map can have, its own first: what its environments have, where that suits the land, and what the land has.
export function weatherKinds(terrainType, environments, scenarios) {
  const all = (environments || []).map(e => weatherOf(e, scenarios)),
    type = String(terrainType || '').toUpperCase(),
    // (a "desert" its maker gave rain is none: a mod's green map can keep the type of the map it was made from)
    land = (type === 'DESERT' && all.includes('rain') ? null : LANDS[type]) || LANDS.TEMPERATE,
    own = all.filter(k => k && !land.never.includes(k));
  return [...new Set([...own, land.has])].filter(Boolean);
}

// The weather of a battle with seed `seed` on a map with `kinds`: '' is clear. A kind asked for that the map cannot have
// gives the map's own instead.
export function pickWeather(wish, kinds, seed) {
  if (wish === 'none') return '';
  if (!kinds.length) return '';
  if (wish) return kinds.includes(wish) ? wish : kinds[0];
  // (numbers of its own, not the simulation's)
  let s = (Math.imul((seed >>> 0) ^ 0x57ea7e4, 2654435761) + 0x6d2b79f5) >>> 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  if (rnd() < CLEAR_SHARE) return '';
  return kinds[Math.floor(rnd() * kinds.length)];
}

// Gives `land` its weather (land.weather, null when clear) by the set-up's options `o`, which take its kind for the
// briefing. `map` is the battle's, whose light becomes one of its own that has that weather, if it has one.
export async function layWeather(land, map, o) {
  const tables = await loadLandTables().catch(() => null),
    url = globalThis.location && new URLSearchParams(location.search),
    src = land.source,
    all = src.environments || [],
    // (`?dsweather=rain` asks for one, as `?dsmap=` does for a map: sfland.js)
    // (a map of our own is lit as it stands: none there yet)
    kind = land.opts?.made ? '' : pickWeather(weatherWish((o.dsWeather ??= url?.get('dsweather') || '')), weatherKinds(src.terrainType, all, tables?.scenarios), o.landSeed);
  o.weatherNow = kind;
  // (clouds or none, as the host picked: the same on every page. `?dsclouds=off` asks for none)
  land.noClouds = !!(o.noClouds ??= url?.get('dsclouds') === 'off');
  // (one way all battle: landWind)
  land.windTo = (((o.landSeed >>> 0) * 0.618034) % 1) * Math.PI * 2;
  // (some storms have lightning: only to be seen)
  land.weather = kind ? { kind, ...WEATHER[kind], thunder: kind === 'rain' && (o.landSeed >>> 4) % 2 ? 0.5 : 0 } : null;
  const asked = url?.has('dssky'),
    dark = e => !!e?.fog?.color && Math.max(...e.fog.color) < 0.14,
    at = all.indexOf(src.environment);
  if (asked || at < 0 || weatherOf(src.environment, tables?.scenarios) === kind) return;
  // (of the same time of day, if there is one; of another only where none was asked for)
  const time = timeOf(src.file, all[at]),
    wished = timesOf(src.file, all).includes(o.timeOfDay);
  for (const same of wished ? [true] : [true, false])
    for (let j = 1; j < all.length; j++) {
      const k = (at + j) % all.length;
      if (dark(all[k]) || weatherOf(all[k], tables?.scenarios) !== kind || (same && timeOf(src.file, all[k]) !== time)) continue;
      map.environment = src.environment = all[k];
      map.activeEnvironment = src.activeEnvironment = k;
      return;
    }
}

// --- the rules (one of these at each place that has a range of its own)

// Range `r` a torpedo locks on from, or a tracking missile looks for craft within.
export const lockRange = (world, r) => (world.sfLand?.weather ? r * world.sfLand.weather.lock : r);
// Reach `r` of an anti-aircraft gun.
export const gunReach = (world, r) => (world.sfLand?.weather ? r * world.sfLand.weather.guns : r);
// Whether the weather hides craft `b` from pilot `a`: an AI pilot does not see it, and a player has no mark of it and
// cannot target it. (A base's buildings do not move: every pilot knows where they are.) `slack` keeps a target already
// had a little longer.
export function weatherHides(world, a, b, slack = 1) {
  const W = world.sfLand?.weather;
  return !!W && !!b.isFighter && (a.x - b.x) ** 2 + (a.y - b.y) ** 2 + ((a.z || 0) - (b.z || 0)) ** 2 > (W.sight * slack) ** 2;
}

// The battle's time for the weather: the host's, on every page (a joined pilot's page has a clock of its own).
export const weatherTime = world => world.time + (world.sfAhead || 0);

// The wind over the land at `time` (weatherTime), the same on every page and only to be seen: `x`, `y` the way it blows
// (length 1, never another in one battle), `speed` how fast now (units a second) and `gust` how much of a gust is going
// through (0 to 1); `base` is its speed when it neither swells nor drops. A clear day has a light breeze.
const WIND = { rain: 30, snow: 30, sand: 130, clear: 9 };
export function landWind(land, time) {
  const to = land.windTo || 0,
    s = Math.sin(time * 0.42) + 0.6 * Math.sin(time * 1.03 + 1) + 0.35 * Math.sin(time * 1.9 + 2),
    k = Math.min(1, Math.max(0, (s + 0.5) / 1.9)),
    gust = k * k * (3 - 2 * k);
  const base = WIND[land.weather?.kind || 'clear'];
  return { x: Math.cos(to), y: Math.sin(to), speed: base * (0.8 + 0.6 * gust), gust, base };
}

// How hard it comes down at `time` (0 to 1): it swells and eases, the same on every page. Only to be seen and heard.
export const weatherLevel = time => 0.87 + 0.09 * Math.sin(time * 0.11) + 0.04 * Math.sin(time * 0.37 + 1);

// --- what the pilot is told

const less = share => Math.round((1 - share) * 100);
// A sentence for the briefing, or ''.
export function weatherLine(kind) {
  const W = WEATHER[kind];
  return W ? `${W.said || W.name} is covering the area. Torpedoes lock on at ${less(W.lock)}% shorter range, and pilots and anti-aircraft guns on both sides cannot see as far.` : '';
}
// The plate at the start of the battle, or ''.
export function weatherNews(kind) {
  const W = WEATHER[kind];
  return W ? `${W.name} · Torpedo lock range -${less(W.lock)}%`.toUpperCase() : '';
}
