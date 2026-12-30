// The pause menu of a starfighter battle: the entries of Starfighter Command's own menu (sfmenu.js) over the battle, in place
// of the game's dialog.
import { openSettings } from './sfsettings.js';
import { openGameOptions } from './sfgameoptions.js';
import { esc, openAsk, openScreen } from './sfscreen.js';

// Opens it for `menus` (menus.js), which pauses the battle and keeps it in its stack: returns what that keeps, { veil, close, back }.
// `quit` leaves the battle.
export function openPause(menus, quit) {
  // (a settings screen in this one's place)
  const over = open => () => {
    screen.el.style.display = 'none';
    open(() => {
      screen.el.style.display = '';
      focus(at);
    });
  };
  const items = [
    ['Resume', () => menus.pop()],
    ['Flight Settings', over(onClose => openSettings({ onClose }))],
    ['Options', over(onClose => openGameOptions({ options: () => menus.options(), onClose }))],
    ['Quit Battle', quit]
  ];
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
  // (back: a dialog over it is closed; ask: a question about one of its entries)
  let box = null;
  return {
    veil: screen.el,
    close() {
      box?.close();
      screen.close();
    },
    back: () => focus(at),
    ask: (question, yes) => over(back => (box = openAsk(question, sure => (box = null, back(), sure && yes()))))()
  };
}
