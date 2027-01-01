// Menus on a controller: the D-pad or left stick moves, A presses, B goes back and Menu accepts.
//
// Only for the main menus, and the Starfighter modes and their menus. No other mode, and none of its menus, ever reads
// the controller here. A dialog that is not named below gets nothing:
//   in a Starfighter battle   every dialog
//   in front of the game      MAIN (less what leads only to other modes: ELSEWHERE) and the set-up screens they share
//                             with other modes, which say for themselves what may be reached (dlg.padScope)
//   SHARED                    boxes that open over another dialog: as the one they are over
// The Hangar and the scoreboard read the controller themselves. The Hangar, and the craft being
// flown, leave it to a menu that is up (padMenuOpen).

import { activePad, mouseMoved, watchPadCursor } from './padcursor.js';
import { openPadKeyboard, padKeyboardOpen } from '../padkeyboard.js';

const MAIN = new Set([
  'IDD_MAIN_MENU_DIALOG',
  'IDD_SINGLE_PLAYER_GAMES_MENU_DIALOG',
  'IDD_MULTIPLAYER_DIALOG',
  'IDD_MAIN_OPTIONS_DIALOG',
  'IDD_INTERNET_LOBBY_DIALOG',
  'IDD_LAN_LOBBY_DIALOG',
  'IDD_INTERNET_HOST_OPTIONS_DIALOG'
]);
const SHARED =
  /^IDD_(DIALOG_BOX|DIALOG_BOX_QUIT_CONFIRM|ENTER_GAME_PASSWORD_DIALOG|LOAD_GAME_DIALOG|IN_GAME_OPTIONS_DIALOG|AUDIO_OPTIONS_DIALOG|(ADVANCED_)?VIDEO_OPTIONS_DIALOG|GAMEPLAY_OPTIONS_DIALOG|KEYBOARD_OPTIONS_DIALOG(_\d)?|INTERNET_STAGING_DIALOG_ADVANCED_SKIRMISH_OPTIONS)$/;
// Buttons of the main menus that lead only to other modes' menus, where the controller would be stuck.
const ELSEWHERE = new Set([
  'IDC_MAIN_MENU_TUTORIAL',
  'IDC_NEW_CAMPAIGN_BUTTON',
  'IDC_CUSTOM_CAMPAIGN_BUTTON',
  'IDC_INSTANT_BATTLE_BUTTON',
  'IDC_SKIRMISH_GAMES_BUTTON_EXTRA_INSTANT_BATTLE',
  'IDC_LOAD_GAME_MAIN'
]);

// B presses the first of these a dialog has, and Menu the first of those.
const BACK = [
  'IDC_CANCEL_BUTTON',
  'IDC_BUTTON_CANCEL',
  'IDC_CANCEL',
  'IDC_SAVE_CANCEL_BUTTON',
  'IDC_LOAD_CANCEL_BUTTON',
  'IDC_LAN_CANCEL_BUTTON',
  'IDC_INTERNET_CANCEL_BUTTON',
  'IDC_INTERNET_EXIT_BUTTON',
  'IDC_BACK_BUTTON',
  'IDC_BACK_BUTTON_MAIN',
  'IDC_OK_MAIN',
  'IDC_OK_IN_GAME',
  'IDC_GAME_OPTIONS_RESUME',
  'IDC_NO_BUTTON',
  'IDC_DIALOG_BOX_BUTTON_RIGHT',
  'IDC_DIALOG_CLOSE_BUTTON',
  // (the key page's Back; a dialog with a Cancel has been left by that)
  'IDC_OK'
];
const ACCEPT = [
  'IDC_SKIRMISH_START_GAME_BUTTON',
  'IDC_INTERNET_START_GAME_BUTTON',
  'IDC_LAN_START_GAME_BUTTON',
  'IDC_INTERNET_CREATE_GAME_BUTTON',
  'IDC_START_BUTTON',
  'IDC_BUTTON_ACCEPT',
  'IDC_ACCEPT_BUTTON',
  'IDC_BEGIN_BUTTON',
  'IDC_YES_BUTTON',
  'IDC_OK_BUTTON',
  'IDC_OK',
  'IDC_GAME_OPTIONS_RESUME'
];
const ITEMS =
  '.dlg-btn, .dlg-check, .dlg-radio, .dlg-combo, .dlg-row, .dlg-native-row, .dlg-slider, select, button, input:not([type="hidden"])';
const REPEAT = 0.13; // seconds between steps with the stick or D-pad held
const INITIAL_REPEAT = 0.25; // initial delay before holding repeats

// The dialogs up, the newest last: { id, veil, ctls, api }.
const dialogs = [];
const prev = {};
// (the keyboard on the screen was up in the last frame)
let typed = false;
let raf = 0,
  focused = null,
  nextStep = 0,
  hooked = false;

// What the controller may reach in the dialog at `i`: true for all of it, false for none, or a Set of control ids.
export function padScopeOf(list, i, game) {
  if (game && !game.setup?.attract) return !!game.world?.starfighterMode;
  const d = list[i];
  if (!d) return false;
  if (d.api?.padScope) return d.api.padScope();
  if (MAIN.has(d.id)) return true;
  // (a box over a screen that is only partly open to the controller belongs to another mode)
  if (SHARED.test(d.id)) return i === 0 || padScopeOf(list, i - 1, game) === true;
  return false;
}

const top = () => {
  while (dialogs.length && !dialogs[dialogs.length - 1].veil.isConnected) dialogs.pop();
  return dialogs.length - 1;
};
// The loading screen, which a Starfighter battle passes straight through (endLoading, main.js), and the chat box, which
// is not a menu.
const readsItself = d => /_LOAD_DIALOG$|_CHAT_DIALOG$/.test(d.id) && d.id !== 'IDD_LOAD_GAME_DIALOG';
const game = () => (typeof window === 'undefined' ? null : window.game);

// Whether a menu has the controller in a battle being flown, so the craft must not also act on what is pressed.
export function padMenuOpen() {
  const i = top();
  return i >= 0 && !readsItself(dialogs[i]) && dialogs[i].veil.style.display !== 'none' && padScopeOf(dialogs, i, game()) !== false;
}

// Whether a screen of our own has the controller: one that is worked from here (`page` or `own`), or else the Hangar or
// the scoreboard, which read it themselves. padinput.js then leaves it alone: it moves a pointer of its own and clicks
// under it, and would press a second button with the same A.
export function padOnScreen() {
  // (a menu over them has it, and so has the chat box, which is typed in by the pointer's keyboard)
  if (!padMenuOpen() && !game()?.chatDlg && (document.getElementById('sbf-post-scoreboard') || game()?.ui?.hangarPicker?.visible)) return true;
  const i = top(),
    d = dialogs[i];
  return !!(d?.page || d?.own) && d.veil.style.display !== 'none' && padScopeOf(dialogs, i, game()) !== false;
}

function unfocus() {
  focused?.classList.remove('eaw-gp-focus');
  focused = null;
}

function focus(el) {
  if (!el) return;
  if (!document.getElementById('eaw-gp-focus-style')) {
    const st = document.createElement('style');
    st.id = 'eaw-gp-focus-style';
    st.textContent = `.eaw-gp-focus { outline: 2.5px solid #ffe07a !important; outline-offset: 1px; box-shadow: 0 0 14px rgba(255, 224, 122, 0.78) !important; z-index: 20; }`;
    document.head.appendChild(st);
  }
  if (el !== focused) window.game?.audio?.play?.('GUI_Highlight_Mouse_Over');
  unfocus();
  focused = el;
  el.classList.add('eaw-gp-focus');
  el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}

// The control chosen in `d`. A screen of our own (sfscreen.js, `d.page`) lights the one with the page's focus, so the
// controller goes on from that, and takes it along.
const chosen = d => {
  if (focused && d.veil.contains(focused)) return focused;
  const at = d.page && document.activeElement;
  return at && at !== d.veil && d.veil.contains(at) ? at : null;
};
function take(d, el) {
  focus(el);
  if (!d.page || !el) return;
  // (a text box is typed in only once A has been pressed on it)
  if (el.tagName === 'INPUT') document.activeElement?.blur?.();
  else el.focus({ preventScroll: true, focusVisible: true });
}

const usable = el => {
  if (el.disabled || el.closest('[hidden], .off, .disabled, [aria-disabled="true"]')) return false;
  const s = getComputedStyle(el),
    r = el.getBoundingClientRect();
  return s.visibility !== 'hidden' && s.display !== 'none' && (s.pointerEvents !== 'none' || el.tagName === 'INPUT') && r.width > 4 && r.height > 4;
};

// What can be moved to: an open drop-down's options, else the box laid over the dialog (data-pad-box), else its own
// controls.
function items(d, scope) {
  const drop = [...d.veil.querySelectorAll('.dlg-drop')].find(x => !x.hidden);
  if (drop) return [...drop.querySelectorAll('.dlg-opt')].filter(usable);
  const over = [...d.veil.querySelectorAll('[data-pad-box]')].pop();
  return [...(over || d.veil).querySelectorAll(ITEMS)].filter(el => {
    // (a slider is one thing, not its two buttons)
    const within = el.parentElement?.closest('.dlg-slider');
    if (within || !usable(el)) return false;
    const id = el.closest('[data-id]')?.dataset.id;
    if (!over && d.api?.padScope === undefined && ELSEWHERE.has(id) && MAIN.has(d.id)) return false;
    return over || scope === true || scope.has(id);
  });
}

// The nearest item that way from `cur`; `cur` itself when there is none. `box` gives each one's place.
// Prefers controls that share column/row overlap and uses edge-to-edge gap so wide buttons don't pull focus sideways.
export function padStep(list, cur, dx, dy, box = el => el.getBoundingClientRect()) {
  if (!list.length) return null;
  if (!cur || !list.includes(cur)) return list[0];
  const cr = box(cur),
    crR = cr.left + cr.width,
    crB = cr.top + cr.height,
    cx = cr.left + cr.width / 2,
    cy = cr.top + cr.height / 2;
  let best = cur,
    score = Infinity;
  for (const el of list) {
    if (el === cur) continue;
    const r = box(el),
      rR = r.left + r.width,
      rB = r.top + r.height,
      x = r.left + r.width / 2,
      y = r.top + r.height / 2,
      along = (x - cx) * dx + (y - cy) * dy;
    if (along <= 4) continue;
    // Edge-to-edge gap along the direction of travel, plus true cross-axis gap (0 when overlapping in the same column/row)
    const gap = dx > 0 ? Math.max(0, r.left - crR) : dx < 0 ? Math.max(0, cr.left - rR) : dy > 0 ? Math.max(0, r.top - crB) : Math.max(0, cr.top - rB);
    const crossGap = dx
      ? Math.max(0, Math.max(r.top - crB, cr.top - rB))
      : Math.max(0, Math.max(r.left - crR, cr.left - rR));
    const across = Math.abs((x - cx) * dy) + Math.abs((y - cy) * dx);
    const s = gap + along * 0.35 + crossGap * 3.0 + (crossGap === 0 ? across * 0.25 : across * 1.8);
    if (s < score) {
      score = s;
      best = el;
    }
  }
  return best;
}

// Where the controller starts in a dialog: its top control (the leftmost of a row), but not the Credits in the corner
// of the main menus.
const first = list => {
  const at = el => el.getBoundingClientRect(),
    some = list.filter(el => el.closest('[data-id]')?.dataset.id !== 'IDC_MENU_CREDITS');
  return (some.length ? some : list).reduce((a, b) => {
    const p = at(a),
      q = at(b);
    return q.top < p.top - 4 || (Math.abs(q.top - p.top) <= 4 && q.left < p.left) ? b : a;
  }, (some.length ? some : list)[0]);
};

// (a dialog may name another: `start`)
const start = (d, list) => (list.includes(d.start) ? d.start : first(list));

function step(d, scope, dx, dy) {
  const cur = chosen(d);
  if (dx && cur?.classList.contains('dlg-slider')) return (dx > 0 ? cur._plus : cur._minus)?.click?.();
  if (dx && d.page && (cur?.dataset?.do === 'less' || cur?.dataset?.do === 'more')) {
    const btn = cur.closest('.st')?.querySelector(`[data-do="${dx > 0 ? 'more' : 'less'}"]`);
    if (btn) {
      btn.click();
      return focus(chosen(d));
    }
  }
  if (dx && cur?.tagName === 'SELECT') return choose(cur, dx);
  if (dx && cur?.type === 'range') {
    dx > 0 ? cur.stepUp() : cur.stepDown();
    cur.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  // past the last row a list shows, it scrolls (its rows are made as they come into view)
  if (dy && cur?.classList.contains('dlg-native-row')) {
    const list = cur.closest('[role="listbox"]'),
      rows = () => [...list.querySelectorAll('.dlg-native-row')].filter(usable),
      words = () => rows().map(r => r.textContent).join('|');
    if (list && cur === rows().at(dy > 0 ? -1 : 0)) {
      const was = words();
      cur.dispatchEvent(new WheelEvent('wheel', { deltaY: dy, bubbles: true, cancelable: true }));
      if (words() !== was) return focus(rows().at(dy > 0 ? -1 : 0));
    }
  }
  const list = items(d, scope);
  take(d, cur ? padStep(list, cur, dx, dy) : start(d, list));
}

// A native drop-down list steps through its choices: a synthetic click does not open one.
function choose(sel, by, wrap = false) {
  const n = sel.options.length;
  if (!n) return;
  let i = sel.selectedIndex + by;
  if (wrap) i = (i + n) % n;
  if (i < 0 || i >= n || i === sel.selectedIndex) return;
  sel.selectedIndex = i;
  sel.dispatchEvent(new Event('input', { bubbles: true }));
  sel.dispatchEvent(new Event('change', { bubbles: true }));
}

function press(d, scope, ids) {
  for (const id of ids) {
    const c = d.ctls.get(id);
    if (c && usable(c) && (scope === true || scope.has(id))) return c.click();
  }
}

function activate(d, scope) {
  const list = items(d, scope);
  const cur = chosen(d);
  if (!cur || !list.includes(cur)) return take(d, start(d, list));
  if (cur !== focused) focus(cur);
  // (a key's box on the keyboard pages is pressed, not typed in)
  if (focused.tagName === 'INPUT' && !focused.readOnly && !/checkbox|radio|button/.test(focused.type)) {
    focused.focus();
    // (on a screen of ours no click of the pointer brings the keyboard)
    if ((d.page || d.own) && focused.type !== 'range') openPadKeyboard(focused);
    return;
  }
  if (focused.tagName === 'SELECT') return choose(focused, 1, true);
  const combo = focused.classList.contains('dlg-combo') ? focused : null,
    option = focused.classList.contains('dlg-opt');
  const from = option ? focused._padFrom : null;
  focused.click();
  // (a page of our own may move focus on click — e.g. selecting a map jumps to setup/options)
  if (d.page && dialogs[top()] === d && d.veil.style.display !== 'none') {
    const nextEl = document.activeElement;
    if (nextEl && nextEl !== d.veil && d.veil.contains(nextEl) && nextEl !== focused) focus(nextEl);
    else if (!focused?.isConnected) focus(chosen(d));
  }
  if (combo && !combo._drop?.hidden) {
    const options = [...combo._drop.querySelectorAll('.dlg-opt')];
    for (const o of options) o._padFrom = combo;
    focus(options.find(o => o.textContent === combo._label.textContent && o.style.background === combo._label.style.background) || options[0]);
  } else if (option && from) focus(from);
}

function back(d, scope) {
  const drop = [...d.veil.querySelectorAll('.dlg-drop')].find(x => !x.hidden);
  if (drop) {
    const from = drop.querySelector('.dlg-opt')?._padFrom;
    // (as a click elsewhere does)
    d.veil.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    return from && focus(from);
  }
  // B first leaves a text box being typed in
  const typing = document.activeElement;
  if (typing?.tagName === 'INPUT' && !/checkbox|radio|button|range/.test(typing.type) && d.veil.contains(typing)) return typing.blur();
  // (a box laid over the dialog is answered by its own cancel, if it has one: data-pad-cancel)
  const box = [...d.veil.querySelectorAll('[data-pad-box]')].pop();
  if (box) return box.querySelector('[data-pad-cancel]')?.click();
  press(d, scope, BACK);
}

// LB / RB (4 / 5) switch tabs, modes, or settings pages directly on our Starfighter Command screens.
function stepTab(d, dir) {
  if (!d.page) return;
  for (const sel of ['[data-do="over"]', '[data-do="mode"]', '[data-do="group"]']) {
    const tabs = [...d.veil.querySelectorAll(sel)].filter(usable);
    if (tabs.length < 2) continue;
    const cur = tabs.findIndex(t => t.classList.contains('on'));
    const next = tabs[((cur < 0 ? 0 : cur) + dir + tabs.length) % tabs.length];
    next.click();
    if (d.veil.contains(next)) take(d, next);
    else focus(chosen(d));
    return;
  }
}

function poll() {
  raf = 0;
  const i = top();
  if (i < 0) return unfocus();
  raf = requestAnimationFrame(poll);
  const pad = activePad();
  const down = n => !!(pad?.buttons[n] && (pad.buttons[n].pressed || pad.buttons[n].value > 0.45)),
    just = n => down(n) && !prev[n];
  const d = dialogs[i],
    scope = padScopeOf(dialogs, i, game());
  // (while the keyboard is up, and in the frame that closes it, what is pressed is the keyboard's: padinput.js)
  const typing = padKeyboardOpen(),
    away = document.getElementById('sbf-post-scoreboard') || readsItself(d) || ((d.page || d.own) && (typing || typed));
  typed = typing;
  if (!pad || scope === false || away || d.veil.style.display === 'none') {
    unfocus();
    for (const n of [0, 1, 2, 3, 4, 5, 9]) prev[n] = down(n);
    return;
  }
  const now = performance.now() / 1000,
    ax = pad.axes[0] || 0,
    ay = pad.axes[1] || 0,
    ry = pad.axes[3] || 0;
  let dx = (down(15) ? 1 : 0) - (down(14) ? 1 : 0),
    dy = (down(13) ? 1 : 0) - (down(12) ? 1 : 0);
  if (!dx && !dy && Math.max(Math.abs(ax), Math.abs(ay)) > 0.45) {
    if (Math.abs(ax) >= Math.abs(ay)) dx = Math.sign(ax);
    else dy = Math.sign(ay);
  }
  if (dx && dy) dy = 0;
  // Right stick smoothly scrolls the active grid/list/settings pane on Starfighter Command screens
  if (d.page && Math.abs(ry) > 0.22) {
    const cur = chosen(d);
    const scroller = cur?.closest('.grid, .body, .list') || d.veil.querySelector('.grid, .body, .list');
    if (scroller) scroller.scrollTop += ry * 14;
  }
  // (and whatever was pressed, the rest of what is down is not new next time)
  const pressed = [0, 1, 2, 3, 4, 5, 9].find(just);
  for (const n of [0, 1, 2, 3, 4, 5, 9]) prev[n] = down(n);
  if (!dx && !dy) nextStep = 0;
  else if (now >= nextStep) {
    nextStep = now + (nextStep ? REPEAT : INITIAL_REPEAT);
    step(d, scope, dx, dy);
  }
  if (pressed === 0) activate(d, scope);
  else if (pressed === 1) back(d, scope);
  else if (pressed === 2 && d.page) {
    const card = d.veil.querySelector('.card.on, .card');
    if (card && usable(card)) take(d, card);
  } else if (pressed === 3 && d.page) {
    const go = d.veil.querySelector('[data-do="start"], .start');
    if (go && usable(go)) take(d, go);
  } else if (pressed === 4) stepTab(d, -1);
  else if (pressed === 5) stepTab(d, 1);
  else if (pressed === 9) press(d, scope, ACCEPT);
}

export function registerPadDialog(d) {
  if (typeof window === 'undefined' || typeof requestAnimationFrame === 'undefined' || !window.addEventListener) return;
  dialogs.push(d);
  // a button held as a dialog opens does nothing in it
  prev[0] = prev[1] = prev[2] = prev[3] = prev[4] = prev[5] = prev[9] = true;
  if (!hooked) {
    hooked = true;
    window.addEventListener('mousemove', e => mouseMoved(e) && unfocus(), { passive: true });
  }
  raf ||= requestAnimationFrame(poll);
}

export function unregisterPadDialog(veil) {
  const i = dialogs.findIndex(d => d.veil === veil);
  if (i >= 0) dialogs.splice(i, 1);
  prev[0] = prev[1] = prev[2] = prev[3] = prev[4] = prev[5] = prev[9] = true;
  if (focused && veil.contains(focused)) unfocus();
}

// Whether the controller does anything on this screen: a craft being flown, a Starfighter battle's Hangar and
// scoreboard, or a menu it reaches.
function padReaches() {
  const g = game();
  if (g && !g.setup?.attract) return !!(g.world?.starfighterMode || g.ui?.ctl?.battlefront);
  const i = top();
  return i >= 0 && padScopeOf(dialogs, i, g) !== false;
}
watchPadCursor(padReaches);
