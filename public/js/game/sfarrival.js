// How a ship comes into a Starfighter battle and leaves it, for whatever has to be timed by it: the start of a Fleet Battle
// (sffleetbattle.js), its ending (sfending.js) and the cutscenes (sfshots.js). A game whose ships do not jump gives the
// mode a `travel(u)` of its own, which returns the same for ship `u` (or null for the usual jump).
//
//   shown    seconds from the start of an arrival until any of the ship is seen
//   done     seconds until all of it is in and its arrival is over
//   leaves   seconds from the start of a departure until it is gone
//   slow     true for a ship that comes through bit by bit where it is, and has no streak: a camera follows it all the way,
//            and stays on it until it is through. Such a ship has `slow` set on its `hyper` too, by whatever moves it, so
//            that it counts as seen while it leaves
//   flash    whether a pilot's own arrival starts with the flash of a jump
//   place    optional (u, t): { x, y } of the ship t seconds from now, while it is coming in or leaving
export const HYPERSPACE = { shown: 35 / 30, done: 5, leaves: 3.5, slow: false, flash: true, place: null };

export const travelOf = (mode, u = null) => mode?.travel?.(u) || HYPERSPACE;
