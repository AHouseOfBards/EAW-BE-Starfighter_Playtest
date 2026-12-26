// The time of day over a land map: day, dusk or night. A map's file names its lights in its own words ('Noon_Clear',
// 'Sunrise_Rain'); a sunrise and a sunset look alike from a cockpit, so both are dusk. Every page of a battle works out the
// same one from its set-up (setup.sfOptions.timeOfDay, and the seed).
import { environmentRoll, startEnvironment } from '../ted.js';

// What can be asked for, in the order the set-up shows it.
export const TIMES = { day: 'Day', dusk: 'Dusk', night: 'Night' };
export const timeWish = v => (TIMES[v] ? v : '');

// Lights whose names say nothing of the time, or say it wrong, by map: { name: time }.
const NAMED = {
  // (it has no day)
  '_LAND_PLANET_UMBARA_02.TED': { 'Umb 1': 'night', 'Umb 2': 'night' }
};

// The time of day of `env`, a light of land map `file`.
export function timeOf(file, env) {
  const name = String(env?.name || '');
  return (
    NAMED[String(file || '').toUpperCase()]?.[name] ||
    (/night|midnight/i.test(name) ? 'night' : /sunrise|sunset|dawn|dusk|evening/i.test(name) ? 'dusk' : 'day')
  );
}

// The times land map `file` has, of its lights `environments`, in the order of TIMES.
export const timesOf = (file, environments) => Object.keys(TIMES).filter(t => environments?.some(e => timeOf(file, e) === t));

// Chooses the light `map` (a land map, loaded) starts with: of the time asked for by set-up options `o`, or of any it has,
// each as likely; a time the map has no light of counts as none asked for.
export function startTime(map, o) {
  const all = map.environments || [],
    has = timesOf(map.file, all),
    seed = (o.landSeed || 0) >>> 0,
    // (a roll apart from the one that picks between lights of the same time)
    time = has.includes(o.timeOfDay) ? o.timeOfDay : has[Math.min(has.length - 1, Math.floor(environmentRoll(seed ^ 0x3c6ef372) * has.length))];
  if (has.length < 2) return startEnvironment(map, { net: true, seed });
  const fit = all.filter(e => timeOf(map.file, e) === time),
    env = fit[Math.min(fit.length - 1, Math.floor(environmentRoll(seed) * fit.length))];
  map.environment = env;
  map.activeEnvironment = all.indexOf(env);
}
