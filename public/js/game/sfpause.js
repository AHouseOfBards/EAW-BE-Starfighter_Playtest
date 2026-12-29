// The pause menu of a starfighter battle: the entries of Starfighter Command's own menu (sfmenu.js) over the battle, in place
// of the game's dialog.
import { openSettings } from './sfsettings.js';
import { esc, openScreen } from './sfscreen.js';

// Opens it for `menus` (menus.js), which pauses the battle and keeps it in its stack: returns what that keeps, { veil, close, back }.
// `quit` leaves the battle.
export function openPause(menus, quit) {
  const g = menus.game,
    rehost = g.setup.net?.rehost;
  const items = [
    ['Resume', () => menus.pop()],
    g.over && g.reopenReport && ['Battle Report', () => (menus.pop(), g.reopenReport())],
    rehost && ['Back to Game Setup', () => menus.confirm('Bring every player back to the game setup?', () => rehost())],
    [
      'Flight Settings',
      () => {
        screen.el.style.display = 'none';
        openSettings({
          onClose() {
            screen.el.style.display = '';
            focus(at);
          }
        });
      }
    ],
    ['Options', () => menus.options()],
    ['Quit Battle', quit]
  ].filter(Boolean);
  let at = 0;
  const focus = i => screen.$(`[data-i="${i}"]`)?.focus();
  const screen = openScreen({
    id: 'sf-pause',
    html: `<div class="menu"><div class="name"><img src="icons/starfighter/name.svg" alt="Starfighter Command" draggable="false"></div><div class="list">${items
      .map(([label], i) => `<button class="pl sfb mi${i ? '' : ' start'}" data-do="${i ? 'item' : 'back'}" data-i="${i}"><span>${esc(label)}</span></button>`)
      .join('')}</div></div>`,
    acts: {
      item(b) {
        at = +b.dataset.i;
        items[at][1]();
      },
      back: items[0][1]
    }
  });
  screen.el.classList.add('open');
  screen.el.addEventListener('pointerover', e => e.target.closest('.mi')?.focus());
  focus(0);
  // (back: a dialog over it is closed)
  return { veil: screen.el, close: screen.close, back: () => focus(at) };
}
