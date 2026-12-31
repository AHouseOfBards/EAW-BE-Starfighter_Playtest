import { hostMenu } from './sfhost.js';
import { ACTIONS } from './keybinds.js';

// What a player sees in a mod folder of another Browser Edition (sfhost.js): only Starfighter Command. Its own screen is the
// first one, and nothing of the RTS (its modes, saved games, keys and settings) is offered. As a site of its own, the build
// keeps the game's whole menu and none of this applies.

// The first screen: Starfighter Command's own menu, with Options and the game and mod page in it, and Back to the host.
export function openModMenu(front, at) {
  // (back from Flight Academy: this is that screen)
  sessionStorage.removeItem('swr-menu-at');
  front.starfighterMenu({ host: true, at });
  return true;
}

// The address may name a mode to start in. Only ours are taken: the rest of a mode's own parameters mean nothing without it.
const RTS_PARAMS = ['mpjoin', 'benchmark', 'mode', 'sandbox', 'battlefront', 'spaceshooter', 'mphost', 'mptest', 'orbitalrts'];
export function modParams(params) {
  if (!hostMenu()) return params;
  for (const key of RTS_PARAMS) params.delete(key);
  if (!params.has('sfmode')) params.delete('autostart');
  // (an invite link does not say which game it is from)
  if (params.has('multiplayer')) params.set('sf', '');
  return params;
}

// The keys our modes read, listed in Flight Settings, and the rest, on the game's Keyboard screen. In a mod folder that screen
// is not offered, and the two other keys a Starfighter battle reads are with ours.
const isFlight = a => a.id.startsWith('FLIGHT_');
export const FLIGHT_KEYS = [...ACTIONS.filter(isFlight), ...(hostMenu() ? [['PAUSE', 'Pause'], ['INITIATE_CHAT', 'Chat']].map(([id, label]) => ({ ...ACTIONS.find(a => a.id === id), label })) : [])];
export const KEY_ACTIONS = ACTIONS.filter(a => !isFlight(a));
export const keyDefaults = () => Object.fromEntries(KEY_ACTIONS.map(a => [a.id, a.keys.slice()]));
export function modOptions(dlg) {
  if (hostMenu()) for (const id of ['IDC_IN_GAME_OPTIONS_KEYBOARD', 'IDC_MAIN_OPTIONS_KEYBOARD']) if (dlg.ctl(id)) dlg.enable(id, false);
}

// The Tweaks pages. In a mod folder: the settings our modes read.
const TWEAKS = ['IDC_TWEAK_PARTICLE_COUNT', 'IDC_TWEAK_DISCORD'];
export function modTweaks(pages) {
  if (!hostMenu()) return pages;
  return pages
    .map(page => ({
      ...page,
      notes: [],
      groups: page.groups
        .map(group => ({ title: group.title.replace(' and recording', ''), settings: group.settings.filter(s => TWEAKS.includes(s.id)) }))
        .filter(group => group.settings.length)
    }))
    .filter(page => page.groups.length);
}
