import { mapPlaySize } from '../ted.js';

// The starfighter game modes: their keys, names and the maps they run on. Every mode key used anywhere in the game
// is one of SF_MODES; the keys of the earlier modes are read only where saved settings and links are, through
// sfModeKey.

export const SF_MODES = {
  flash_action: {
    label: 'Flash Action (Squadrons)',
    title: 'FLASH ACTION',
    about:
      'Two-team starfighter battle. Build morale to bring in frigates and your flagship, then destroy the enemy flagship.'
  },
  bf2_fleet_battle: {
    label: 'Fleet Battle (BF2)',
    title: 'FLEET BATTLE',
    // Its fleets of real-size capital ships need a large map.
    minMap: 12000,
    about:
      'Large-scale starfighter battle between full capital fleets. Earn Battle Points for elite craft and heroes, and drain the enemy tickets. Large maps only.'
  },
  deep_strike: {
    label: 'Deep Strike',
    title: 'DEEP STRIKE',
    about:
      'Asymmetric raid. Attackers have limited tickets to destroy a lone capital ship or starbase before time runs out; defenders have unlimited respawns.'
  }
};

// Keys of the modes before they were renamed (Fleet Battle was the morale tug of war, Starfighter Assault the
// battle-line mode that became the BF2 Fleet Battle), and the short names `?sfmode=` takes.
const ALIASES = {
  fleet_battle: 'flash_action',
  starfighter_assault: 'bf2_fleet_battle',
  flash: 'flash_action',
  fleet: 'flash_action',
  squadrons: 'flash_action',
  bf2: 'bf2_fleet_battle',
  classic: 'bf2_fleet_battle',
  deep: 'deep_strike',
  strike: 'deep_strike'
};

// The mode key for a key or alias, or null when it names no starfighter mode.
export function sfModeKey(k) {
  if (SF_MODES[k]) return k;
  return ALIASES[k] || null;
}

export const isSfMode = k => !!sfModeKey(k);

// Whether a mode can be played on a map whose play area is `width` by `height`.
export function sfModeFitsMap(k, width, height) {
  const m = SF_MODES[sfModeKey(k)];
  return !m?.minMap || Math.min(width, height) >= m.minMap;
}

// Whether a mode can be played on the named map (official, custom or dynamic). A map whose size cannot be read is
// allowed.
export async function sfModeFitsMapFile(k, mapFile) {
  if (!SF_MODES[sfModeKey(k)]?.minMap) return true;
  const s = await mapPlaySize(mapFile).catch(() => null);
  return !s || sfModeFitsMap(k, s.width, s.height);
}

// Of `list`, the maps mode `k` can be played on.
export async function sfMapsFor(k, list) {
  const ok = await Promise.all(list.map(m => sfModeFitsMapFile(k, m)));
  return list.filter((m, i) => ok[i]);
}

// A synchronous map-list filter for the lobbies: each map's size is read once in the background, `onReady` is called
// when new sizes arrive (to fill the list again), and a map whose size is not known yet stays listed.
export function sfMapFilter(onReady) {
  const sizes = new Map();
  const load = list => {
    const todo = list.filter(m => m && !sizes.has(m));
    if (!todo.length) return;
    for (const m of todo) sizes.set(m, undefined);
    Promise.all(todo.map(m => mapPlaySize(m).then(s => sizes.set(m, s || null), () => sizes.set(m, null)))).then(() => onReady?.());
  };
  const filter = (k, list) => {
    if (!SF_MODES[sfModeKey(k)]?.minMap) return list;
    load(list);
    return list.filter(m => {
      const s = sizes.get(m);
      return !s || sfModeFitsMap(k, s.width, s.height);
    });
  };
  filter.preload = load;
  return filter;
}

// Fog of war: only Deep Strike's raid is fought half blind; the other modes are open battles.
export const sfModeFog = k => sfModeKey(k) === 'deep_strike';
