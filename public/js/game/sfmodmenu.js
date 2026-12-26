import { hostMenu } from './sfhost.js';
import { ACTIONS } from './keybinds.js';

// What a player sees in a mod folder of another Browser Edition (sfhost.js): only Starfighter Command. Its own screen is the
// first one, and nothing of the RTS (its modes, saved games, keys and settings) is offered. As a site of its own, the build
// keeps the game's whole menu and none of this applies.

// The first screen: Starfighter Command's own menu, with Options and the game and mod page in it, and Back to the host.
export function openModMenu(front) {
  // (back from Flight Academy: this is that screen)
  sessionStorage.removeItem('swr-menu-at');
  front.starfighterMenu({ host: true });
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

// The Keyboard screen's actions and first page. In a mod folder: flying, and the two other keys a Starfighter battle reads.
export const FLIGHT_PAGE = 6;
export const KEY_ACTIONS = !hostMenu()
  ? ACTIONS
  : [
      ...ACTIONS.filter(a => a.page === FLIGHT_PAGE),
      ...['PAUSE', 'INITIATE_CHAT'].map((id, col) => ({
        ...ACTIONS.find(a => a.id === id),
        page: FLIGHT_PAGE,
        edit: undefined,
        extra: { col, row: 14 },
        label: col ? 'Chat' : 'Pause'
      }))
    ];
export const KEY_PAGE = hostMenu() ? FLIGHT_PAGE : 0;
export const keyDefaults = () => Object.fromEntries(KEY_ACTIONS.map(a => [a.id, a.keys.slice()]));

// The Tweaks pages. In a mod folder: the settings our modes read.
const TWEAKS = ['PARTICLE_COUNT', 'DISCORD', 'SF_MOUSE', 'SF_PAD', 'SF_CENTRE', 'SF_VIBRATION', 'SF_SHAKE', 'SF_FLASH', 'SF_COLOURS', 'SF_MINIMAP', 'SF_HIT_SOUND', 'SF_PASS_SOUND', 'SF_WATER'].map(id => 'IDC_TWEAK_' + id);
export function modTweaks(pages) {
  if (!hostMenu()) return pages;
  return pages
    .map(page => ({
      ...page,
      notes: page.own ? page.notes : [],
      groups: page.groups
        .map(group => ({ title: group.title.replace(' and recording', ''), settings: group.settings.filter(s => TWEAKS.includes(s.id)) }))
        .filter(group => group.settings.length)
    }))
    .filter(page => page.groups.length);
}
