// Speed over a planet, on trial: two ways to make flying over land feel faster, for the pilot to fly and compare (Tweaks,
// sfprefs.js `landSpeed`). Only the pilot's own craft, and only with no other pilot in the battle.
//   1  a cruise builds up in 4 s rather than 7 (an X-wing) and holds through harder turns; a fight goes at its usual speed
//   2  the craft is a fifth faster at everything
import { SF_PREFS } from './sfprefs.js';

const CRUISE_TRIAL = { build: 0.6, turn: 0.85, boosted: 0.95 };
const FASTER = 1.2;

const trial = world => (world?.sfLand && SF_PREFS.landSpeed && world.players.filter(p => p.human && !p.left).length < 2 ? SF_PREFS.landSpeed : 0);

// The cruise's own numbers (sfcruise.js CRUISE) as they are in this battle.
export const landCruise = (world, usual) => (trial(world) === 1 ? CRUISE_TRIAL : usual);
// How many times its usual top speed the pilot's craft has.
export const landPace = world => (trial(world) === 2 ? FASTER : 1);
