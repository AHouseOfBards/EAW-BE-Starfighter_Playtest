// The clouds over a land map as the battle knows them: what each kind of weather has, how much cloud there is at a place,
// and what it does to locks and missiles. It is worked out from the same numbers and shapes as the picture (sfclouds.js),
// never from a picture, so every page of a battle and its own thread have the same. Nothing here draws. A match whose host
// picked none (setup.sfOptions.noClouds, land.noClouds) has neither the picture nor any of this.
import { cloudHere } from './sfcloudin.js';
import { COVER_TILE as TILE, cloudOf } from './sflandtexwork.js';
import { landWind, weatherTime } from './sfweather.js';

// Each kind:
//   form    0 clouds with a flat foot and a round top, 1 a ceiling, torn below, 2 banks that lie on the ground
//   foot    where they begin and end, units over the highest ground of the battle (banks: over the lowest)
//   span    single clouds (a ceiling's: the scraps below it): where the lowest foot is, how much higher the highest, how
//           tall the flattest is and how much taller the tallest
//   rise    how much a ceiling's foot rises and falls
//   much    how much of the sky they cover
//   thick   how much of the view one unit of cloud takes
//   heap    how large their heaps are (units to a tile): the finer ones on them go by it
//   lit, dim    their light and their dark side, beside the light there is
//   shade   how much of the sun their shadow takes
//   drift   how fast they go beside the wind
//   haze    how much of the haze before them they have: a clear day's more than the ground, so that each row stands paler
//           than the one before it; a storm's would all be lost in it
export const KINDS = {
  fair: { form: 0, foot: [200, 3300], span: [270, 1450, 130, 2250], rise: 0, much: 0.34, thick: 0.013, heap: 900, lit: 1.06, dim: 0.62, shade: 0.42, drift: 2, haze: 1.35 },
  rain: { form: 1, foot: [240, 1500], span: [250, 300, 90, 260], rise: 480, much: 0.7, thick: 0.01, heap: 1300, lit: 0.98, dim: 0.4, shade: 0, drift: 1.2, haze: 0.45 },
  snow: { form: 1, foot: [270, 1600], span: [280, 340, 100, 300], rise: 520, much: 0.7, thick: 0.0045, heap: 1700, lit: 1.03, dim: 0.74, shade: 0, drift: 0.8, haze: 0.5 },
  sand: { form: 2, foot: [-60, 2100], span: [0, 0, 1, 0], rise: 0, much: 0.4, thick: 0.018, heap: 1100, lit: 1.08, dim: 0.44, shade: 0, drift: 1, haze: 0.3 }
};
// How much of the sky fair clouds cover over each kind of land in the middle one of its battles.
const COVER = { DESERT: 0.2, VOLCANIC: 0.4, URBAN: 0.4, ARCTIC: 0.48, SWAMP: 0.56, FOREST: 0.52, TEMPERATE: 0.48 };
// How cloudy the battle of this seed is, 0 (nearly clear) to 1 (well covered): the same for all who are in it.
export const cloudiness = seed => (((seed * 0.618034) % 1) + 1) % 1;
// How much of the sky that is over land of this kind. Any land can have a clear day and a covered one; over a dry one more are clear.
const MOST = 1.1;
export const coverOver = (kind, seed) => MOST * (0.02 + 0.98 * cloudiness(seed) ** Math.log2(MOST / (COVER[String(kind || '').toUpperCase()] ?? 0.46)));

// How much of the lift a land's own row asks for its fair clouds have in the battle of this seed: all of it on most days, and
// less and less on the cloudiest quarter of them, until the clouds hang as low as over any other land.
const LIFTED = 0.75;
export const liftShare = seed => {
  const low = Math.max(0, (cloudiness(seed) - LIFTED) / (1 - LIFTED));
  return 1 - low * low * (3 - 2 * low);
};

const part = (seed, k) => (((seed * k) % 1) + 1) % 1;
// What the clouds over `land` are like: a row of KINDS, with how much of the sky they cover there, where they are counted
// from (`floor`), and over which part of their picture the battle begins (`from`, shares of it).
export function lookOf(land) {
  const kind = land.weather?.kind || 'fair',
    K = { ...KINDS[kind], kind },
    seed = land.seed || 0;
  if (kind === 'fair') K.much = coverOver(land.source?.terrainType, seed);
  // (over a city they hang above its common roofs on most days, and only its great towers go up through them; on the cloudiest they sink among the roofs)
  K.floor = K.form === 2 ? land.lo : land.hi + (land.opts?.clouds?.[kind] || 0) * (kind === 'fair' ? liftShare(seed) : 1);
  K.from = [part(seed, 0.5698403), part(seed, 0.3819661)];
  // (a cloud's span as it is over the map; for banks how far the map reaches from its middle)
  K.own = K.form === 2 ? [land.halfX, land.halfY, 0, 0] : [K.floor + K.span[0], ...K.span.slice(1)];
  return K;
}
// What their pictures are made from (sflandtexwork.js cloudOf).
export const shapesOf = K => ({ much: K.kind === 'fair' ? K.much : 0.3, single: K.kind === 'fair' });
// How far they have gone by now, in `out`. The cover goes with the wind and the heaps rise through it, so their shapes change on the way.
export function driftNow(world, K, out) {
  const wind = landWind(world.sfLand, 0),
    time = weatherTime(world),
    go = time * wind.speed * K.drift;
  out.x = K.from[0] * TILE - wind.x * go;
  out.y = K.from[1] * TILE - wind.y * go;
  out.z = -time * 4;
  return out;
}
// From what share of the cover `data` on a ceiling or a bank is there, when `much` of the sky has some, and how fast it is whole.
export function gapOf(data, much) {
  const sorted = Uint8Array.from({ length: data.length / 4 }, (_, i) => data[i * 4 + 3]).sort(),
    from = sorted[Math.floor(sorted.length * (1 - much))] / 255,
    most = sorted[Math.floor(sorted.length * 0.995)] / 255;
  return [from, 1 / Math.max(0.05, most - from)];
}

// ---- how much cloud there is

// Gives `land` the shapes of its clouds. A page has them from the pictures' worker (sfclouds.js); a battle's own thread, and
// a test, make them while the land is laid (readyClouds).
export function giveClouds(land, solid, cover) {
  const K = lookOf(land);
  land.clouds = { K, solid, cover, side: Math.round(Math.sqrt(cover.length / 4)), heap: K.heap, rise: K.rise, form: K.form, own: { x: K.own[0], y: K.own[1], z: K.own[2], w: K.own[3] }, layer: [K.floor + K.foot[0], K.floor + K.foot[1], ...(K.form ? gapOf(cover, K.much) : [0, 1])], drift: { x: 0, y: 0, z: 0 } };
}
export function readyClouds(land) {
  if (land.noClouds || land.clouds) return;
  const [solid, cover] = cloudOf(shapesOf(lookOf(land))).mips;
  giveClouds(land, solid.data, cover.data);
}

// How much of what is at `b` the cloud hides from `a`, 0 to 1, as the picture does. (Each a place: x, y, z.)
const LOOKS = 16;
export function cloudHides(world, a, b) {
  const C = world.sfLand?.clouds;
  if (!C) return 0;
  const [foot, top] = C.layer,
    az = a.z || 0,
    x = b.x - a.x,
    y = b.y - a.y,
    z = (b.z || 0) - az;
  // (only the part of the way that is in their layer)
  let from = 0,
    to = 1;
  if (Math.abs(z) < 1) {
    if (az <= foot || az >= top) return 0;
  } else {
    const p = (foot - az) / z,
      q = (top - az) / z;
    from = Math.max(0, Math.min(p, q));
    to = Math.min(1, Math.max(p, q));
    if (to <= from) return 0;
  }
  driftNow(world, C.K, C.drift);
  let thick = 0;
  for (let i = 0; i < LOOKS; i++) {
    const t = from + ((to - from) * (i + 0.5)) / LOOKS;
    thick += cloudHere(C, a.x + x * t, a.y + y * t, az + z * t);
  }
  return 1 - Math.exp((-thick / LOOKS) * (to - from) * Math.hypot(x, y, z) * C.K.thick);
}

// ---- what it does (each evenly more, the more is hidden)

// With nothing hidden none of it changes anything. With all of it hidden:
//   lock     how many times as long a torpedo takes to lock on
//   seek     half of what a torpedo after a craft can see (degrees), and how long it goes between two looks
//   track    the same for a missile that tracks what comes ahead of it, and how much longer it is between its searches
export const HIDDEN = { lock: 2.5, seek: 25, seekEvery: 0.5, track: 3.5, trackEvery: 0.4 };
const RAD = Math.PI / 180;
// How many times as long as in clear air the torpedo of `a` takes to lock on to what is at `b`.
export const lockTimes = (world, a, b) => 1 + (HIDDEN.lock - 1) * cloudHides(world, a, b);
// Whether CLOUD stands at the target's mark: from a lock a quarter longer (a sixth hidden), until below half of that.
export const WORD = { shown: 1.25, gone: 1.125 };
export const cloudWord = (was, times, blocked, locked) => !blocked && !locked && times >= (was ? WORD.gone : WORD.shown);
// The cosine of half a cone of `clear` (a cosine) that is `least` degrees with all hidden, `hidden` now.
export const narrowed = (clear, least, hidden) => (hidden > 0 ? Math.cos(Math.acos(clear) + (least * RAD - Math.acos(clear)) * hidden) : clear);

// What the host can pick (`noClouds`, `dsNoClouds` in the settings), and what the settings say under it.
export const CLOUD_WISHES = [
  [false, 'On'],
  [true, 'Off']
];
export const cloudLabel = none => CLOUD_WISHES.find(([v]) => v === !!none)[1];
export const CLOUD_NOTE = 'Torpedoes lock on more slowly through clouds.';
// What the briefing says of it, or ''.
export const cloudLine = none => (none ? '' : 'Torpedoes take longer to lock on through clouds, and lose craft in them more easily.');
