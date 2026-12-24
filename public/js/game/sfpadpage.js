// Options > Keyboard > Flight > Controller: the controller's buttons and stick layout in the Starfighter modes
// (sfpadbinds.js). A page of the game's own keyboard dialog, opened over it.

import { activePad } from './padcursor.js';
import { PAD_ACTIONS, PAD_BUTTONS, PAD_MODIFIER, PAD_STICKS, bindPad, padActionLabel, padBindingName, padBindings, padBindingsName, padDefaults, padOwner, setPadBindings, setPadKind } from './sfpadbinds.js';

const DIALOG = 'IDD_KEYBOARD_OPTIONS_DIALOG_4';
const LEFT = 'IDC_DIALOG_BOX_BUTTON_LEFT',
  RIGHT = 'IDC_DIALOG_BOX_BUTTON_RIGHT';
const WAIT = 8; // seconds to press a button before the question closes by itself

// The button pressed on the controller, or with the modifier held 'MOD+' and the button. The modifier alone counts when
// it is let go. `now`: which are down. Returns null until there is one.
export function padListener(modifier) {
  let armed = false,
    alone = false;
  return now => {
    const down = PAD_BUTTONS.filter((_, i) => now[i]);
    // (whatever opened the question must be let go first)
    if (!armed) {
      armed = !down.length;
      return null;
    }
    const other = down.find(b => b !== modifier);
    if (other) return down.includes(modifier) ? 'MOD+' + other : other;
    if (down.length) {
      alone = true;
      return null;
    }
    return alone ? modifier : null;
  };
}

// Asks for a button. Resolves to a binding, '' for none, or null when left as it was.
function listen(menus, action, work) {
  return new Promise(async done => {
    const dlg = await menus.push('IDD_DIALOG_BOX_QUIT_CONFIRM');
    if (!dlg) return done(null);
    // (the controller is being listened to, so it must not work the dialog's buttons)
    dlg.padScope = () => new Set();
    let raf = 0;
    const finish = r => {
      cancelAnimationFrame(raf);
      menus.listening = false;
      removeEventListener('keydown', key, true);
      menus.pop();
      done(r);
    };
    const key = e => {
      if (e.code !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      finish(null);
    };
    const modifier = work[PAD_MODIFIER][0],
      hear = padListener(action.id === PAD_MODIFIER ? null : modifier),
      until = performance.now() + WAIT * 1000;
    let shown = -1;
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const pad = activePad(),
        left = Math.ceil((until - performance.now()) / 1000);
      if (left <= 0) return finish(null);
      if (left !== shown) dlg.setText('IDC_USER_TEXT_STRING_2', `Now: ${names(action, work)}. This closes in ${(shown = left)}.`);
      const k = pad && hear((pad.buttons || []).map(b => !!b && (b.pressed || b.value > 0.5)));
      if (k) finish(k);
    };
    menus.listening = true;
    addEventListener('keydown', key, true);
    const plain = action.id === PAD_MODIFIER;
    dlg.setText('IDC_CAPTION', action.label);
    dlg.setText('IDC_USER_TEXT_STRING_1', plain ? 'Press a button on the controller.' : `Press a button on the controller, or hold ${padBindingName(modifier, work)} and press one.`);
    dlg.show('IDC_USER_TEXT_STRING_3', false);
    dlg.setText(LEFT, 'Unset');
    dlg.setText(RIGHT, 'Cancel');
    dlg.enable(LEFT, !action.keep && work[action.id].length > 0);
    dlg.on(LEFT, () => finish(''));
    dlg.on(RIGHT, () => finish(null));
    poll();
  });
}

const names = (a, work) => padBindingsName(work[a.id], work) || 'None';

// `grid`: where the dialog's rows and columns go, `fit`: makes a box's text fit it (both menus.js's own).
export async function openPadPage(menus, { grid, fit }) {
  const work = padBindings();
  setPadKind(activePad()?.id);
  const rows = [{ id: 'STICKS', label: 'Sticks' }, ...PAD_ACTIONS],
    half = Math.ceil(rows.length / 2),
    step = Math.min(23.4375, (grid.lastRowY - grid.firstRowY) / (half - 1)),
    boxOf = a => 'IDC_EDIT_SF_PAD_' + a.id;
  const extra = rows.flatMap((a, i) => {
    const col = i < half ? 0 : 1,
      y = Math.round(grid.firstRowY + step * (i % half));
    return [
      { kind: 'LTEXT', text: a.label, id: 'IDC_STATIC_SF_PAD_' + a.id, x: grid.labelX[col], y, w: 235, h: 23, style: '' },
      { kind: 'EDITTEXT', text: '', id: boxOf(a), x: grid.editX[col] - 22, y: y + 1, w: 130, h: 15, style: 'ES_CENTER | ES_AUTOHSCROLL' }
    ];
  });
  const dlg = await menus.push(DIALOG, { extra });
  if (!dlg) return;
  const mine = new Set(rows.map(boxOf));
  dlg.setText('IDC_STATIC_MEDIUM', 'Controller');
  for (const a of rows) dlg.setText('IDC_STATIC_SF_PAD_' + a.id, a.label);
  // (the page's own keys and tabs are the keyboard's)
  for (const e of dlg.el.querySelectorAll('.dlg-txt[data-id="IDC_STATIC"], .dlg-edit, .dlg-radio')) if (!mine.has(e.dataset.id)) e.hidden = true;
  const show = () => {
    for (const a of rows) {
      const box = dlg.edit(boxOf(a));
      if (!box) continue;
      box.value = a.id === 'STICKS' ? PAD_STICKS.find(s => s.id === work.sticks).label : names(a, work);
      box.title = box.value;
      fit(box);
    }
  };
  const change = async a => {
    if (a.id === 'STICKS') {
      work.sticks = PAD_STICKS[(PAD_STICKS.findIndex(s => s.id === work.sticks) + 1) % PAD_STICKS.length].id;
      return show();
    }
    const k = await listen(menus, a, work);
    if (k === null || work[a.id].includes(k)) return;
    if (!k) {
      work[a.id] = [];
      return show();
    }
    const modifier = work[PAD_MODIFIER][0],
      own = a.id === PAD_MODIFIER,
      take = () => {
        bindPad(work, a.id, k);
        show();
      };
    // (the modifier's button is given up by moving the modifier, not by taking its button away)
    const from = k === modifier && !own ? PAD_MODIFIER : padOwner(work, k, a.id)?.id;
    if (from === PAD_MODIFIER)
      return menus.ask('Controller', [`${padBindingName(k, work)} is the modifier.`, 'Change the modifier first to use this button here.'], () => {}, null);
    if (!from) return take();
    const had = work[a.id][0];
    if (!had && PAD_ACTIONS.find(x => x.id === from).keep)
      return menus.ask('Controller', [`${padBindingName(k, work)} is used for ${padActionLabel(from)}, which always needs a button.`, 'Move that one first to use this button here.'], () => {}, null);
    menus.ask(
      'Controller',
      [
        `${padBindingName(k, work)} is already used for ${padActionLabel(from)}.`,
        had ? `Swap them, so that ${padActionLabel(from)} gets ${padBindingName(had, work)}?` : `Use it for ${a.label} instead?`
      ],
      take
    );
  };
  for (const a of rows) {
    const box = dlg.edit(boxOf(a));
    if (!box) continue;
    box.readOnly = true;
    box.style.caretColor = 'transparent';
    box.style.cursor = 'pointer';
    box.addEventListener('click', () => change(a));
    box.addEventListener('keydown', e => {
      if (e.code !== 'Enter' && e.code !== 'Space') return;
      e.preventDefault();
      change(a);
    });
  }
  show();
  dlg.on('IDC_OK', () => menus.pop());
  dlg.on('IDC_APPLY', () => {
    setPadBindings(work);
    menus.pop();
  });
  dlg.on('IDC_RESTORE_DEFAULTS', () => {
    Object.assign(work, padDefaults());
    show();
  });
}
