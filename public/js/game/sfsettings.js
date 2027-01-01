// Flight Settings: every setting of the Starfighter modes on one screen, from Starfighter Command's menu and from a battle's
// pause menu. A change counts at once and is kept where it always was (sfprefs.js, sfplayerflight.js, keybinds.js,
// sfpadbinds.js), so what a pilot set before stays.
import { MAX_KEYS, bindings, comboFrom, defaultBindings, isMouseAction, keyNames, modifierOf, mouseCode, sameCombo, setBindings } from './keybinds.js';
import { activePad } from './padcursor.js';
import { FLASH_LEAST, SF_PREFS, setSfPref } from './sfprefs.js';
import { SF_SENS, SF_SENS_RANGE, setSfSens } from './sfplayerflight.js';
import { PAD_ACTIONS, PAD_MODIFIER, PAD_STICKS, bindPad, padActionLabel, padBindingName, padBindings, padBindingsName, padDefaults, padListener, padOwner, setPadBindings, setPadKind } from './sfpadbinds.js';
import { FLIGHT_KEYS } from './sfmodmenu.js';
import { esc, openScreen } from './sfscreen.js';

const INVERT = 'sbf.invertPitch';

// The pilot's inverted pitch: the battle's own while one is flown, else the one kept for the next.
const flying = () => globalThis.window?.game?.ui?.flightInput || null;
const inverted = () => {
  try {
    return flying()?.invertPitch ?? localStorage.getItem(INVERT) === '1';
  } catch {
    return false;
  }
};
function setInverted(on) {
  const f = flying();
  if (f) {
    f.invertPitch = on;
    f.savePreferences();
  } else
    try {
      localStorage.setItem(INVERT, on ? '1' : '0');
    } catch {}
}

const times = v => `${v.toFixed(2)}x`,
  percent = v => (v > 0 ? `${Math.round(v * 100)}%` : 'Off');
const sens = (kind, label, note = '') => ({
  label,
  note,
  min: SF_SENS_RANGE[kind][0],
  max: SF_SENS_RANGE[kind][1],
  step: 0.05,
  normal: 1,
  show: v => (kind === 'centre' && v <= 0 ? 'Off' : times(v)),
  get: () => SF_SENS[kind],
  set: v => setSfSens(kind, v)
});
const share = (name, normal, label, note = '', min = 0) => ({ label, note, min, max: 1, step: 0.1, normal, show: percent, get: () => SF_PREFS[name], set: v => setSfPref(name, v) });
const choice = (get, set, normal, label, note, list) => ({ label, note, list, normal, get, set });
export const ON = [
  [0, 'Off'],
  [1, 'On']
];
const flip = (name, normal, label, note = '') => choice(() => SF_PREFS[name], v => setSfPref(name, v), normal, label, note, ON);

// The groups, and each one's settings; Keyboard and Controller have a list of what can be bound besides.
export const SETTINGS = [
  {
    id: 'flight',
    title: 'Flight',
    rows: [
      sens('mouse', 'Mouse sensitivity'),
      sens('centre', 'Stick centring', 'Higher stops a turn sooner'),
      choice(() => +inverted(), v => setInverted(!!v), 0, 'Invert pitch', '', ON)
    ]
  },
  { id: 'keyboard', title: 'Keyboard', rows: [], binds: 'keys' },
  {
    id: 'controller',
    title: 'Controller',
    rows: [
      sens('pad', 'Controller sensitivity', 'Higher turns harder from a small push'),
      choice(
        () => padBindings().sticks,
        v => setPadBindings({ ...padBindings(), sticks: v }),
        'RIGHT',
        'Sticks',
        '',
        PAD_STICKS.map(s => [s.id, s.label])
      ),
      flip('vibration', 1, 'Vibration')
    ],
    binds: 'pad'
  },
  {
    id: 'comfort',
    title: 'Comfort',
    rows: [
      share('shake', 1, 'Camera shake'),
      share('flash', 1, 'Flash strength', 'Hits, jumps, explosions and lightning', FLASH_LEAST),
      flip('water', 1, 'Detailed water', 'Turn off if battles over water run slowly'),
      flip('clouds', 1, 'Clouds', 'Clouds over land maps')
    ]
  },
  { id: 'hud', title: 'HUD', rows: [flip('minimap', 1, 'Minimap', 'Off leaves the round radar'), flip('safeMarkers', 0, 'Colourblind-safe markers', 'Blue for your side, orange for the enemy')] },
  { id: 'sound', title: 'Flight Sounds', rows: [share('hitSound', 0.5, 'Hits'), share('passSound', 0.5, 'Near misses')] }
];

// Gives flight action `id` the key `k`, `add`ed to the ones it has or in their place. An action that had it takes the one
// given up, so none is left without a key by accident. Returns that action, or null.
export function bindKey(work, id, k, add = false) {
  const had = work[id].slice(),
    from = FLIGHT_KEYS.find(a => a.id !== id && work[a.id].some(x => sameCombo(x, k)));
  if (from) {
    const rest = work[from.id].filter(x => !sameCombo(x, k));
    work[from.id] = rest.length || add ? rest : had.slice(0, 1);
  }
  work[id] = add ? [...had.filter(x => !sameCombo(x, k)), k].slice(-MAX_KEYS) : [k];
  return from || null;
}

export function resetGroup(group) {
  for (const r of group.rows) if (!r.stays) r.set(r.normal);
  if (group.binds === 'keys') {
    const fresh = defaultBindings();
    setBindings({ ...bindings(), ...Object.fromEntries(FLIGHT_KEYS.map(a => [a.id, fresh[a.id]])) });
  }
  if (group.binds === 'pad') setPadBindings(padDefaults());
}

// Opens it. `options`: opens the screen its corner button (`optionsLabel`) names, or null for no button; `onClose` after Back.
// The Options screen (sfgameoptions.js) is this one with groups of its own.
const last = {}; // each screen's group shown last
export function openSettings({ id = 'sf-settings', title = 'Flight Settings', groups = SETTINGS, options = null, optionsLabel = 'Options', onClose } = {}) {
  let group = groups.find(g => g.id === last[id]) || groups[0],
    wait = null; // the action being given a key or a button: { id, add, stop }
  const keep = sel => screen.$(sel)?.focus();
  const say = text => (screen.$('.say').textContent = text);

  function begin(id, add, stop) {
    wait = { id, add, stop };
    draw();
    screen.$(`[data-bind="${id}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  function end(text = '') {
    const id = wait?.id;
    wait?.stop?.();
    wait = null;
    draw();
    say(text);
    keep(`[data-bind="${id}"]`);
  }
  const labelOf = id => FLIGHT_KEYS.find(a => a.id === id).label.replace(/ \(hold\)$/, '');
  function takeKey(k) {
    const { id, add } = wait,
      work = bindings();
    const from = bindKey(work, id, k, add);
    setBindings(work);
    end(from ? `${keyNames([k])} was ${labelOf(from.id)}, which now has ${keyNames(work[from.id]) || 'no key'}` : '');
  }
  function askKey(id, add) {
    // (a modifier counts by itself once it is let go)
    const up = e => {
        if (modifierOf(e.code)) takeKey(e.code);
      },
      mouse = e => {
        e.preventDefault();
        e.stopImmediatePropagation();
        const k = mouseCode(e.button);
        if (k && isMouseAction(id)) takeKey(k);
        else end();
      };
    addEventListener('keyup', up, true);
    addEventListener('pointerdown', mouse, true);
    begin(id, add, () => {
      removeEventListener('keyup', up, true);
      removeEventListener('pointerdown', mouse, true);
    });
  }
  function askPad(id) {
    const work = padBindings(),
      modifier = work[PAD_MODIFIER][0],
      hear = padListener(id === PAD_MODIFIER ? null : modifier);
    let raf = 0;
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const pad = activePad(),
        k = pad && hear((pad.buttons || []).map(b => !!b && (b.pressed || b.value > 0.5)));
      if (!k) return;
      const from = padOwner(work, k, id);
      let text = '';
      if (k === modifier && id !== PAD_MODIFIER) text = `${padBindingName(k, work)} is the modifier. Change that first.`;
      else if (from?.keep && !work[id].length) text = `${padActionLabel(from.id)} needs a button. Give it another one first.`;
      else {
        bindPad(work, id, k);
        setPadBindings(work);
        if (from && id !== PAD_MODIFIER) text = `${padBindingName(k, work)} was ${padActionLabel(from.id)}, which now has ${padBindingsName(work[from.id], work) || 'no button'}`;
      }
      end(text);
    };
    begin(id, false, () => cancelAnimationFrame(raf));
    poll();
  }

  const acts = {
    group(b, e) {
      if (wait) end();
      last[id] = b.dataset.group;
      group = groups.find(g => g.id === last[id]);
      draw();
      screen.$('.body').scrollTop = 0;
      // If chosen by pressing A/Enter (not LB/RB tab cycle), jump straight into the first setting control
      if (!e?.detail && screen.$('.body button')) screen.$('.body button').focus({ focusVisible: true });
      else keep(`[data-group="${group.id}"]`);
    },
    pick(b) {
      const r = group.rows[b.dataset.row];
      r.set(r.list[b.dataset.i][0]);
      draw();
      keep(`[data-do="pick"][data-row="${b.dataset.row}"][data-i="${b.dataset.i}"]`);
    },
    less: b => nudge(+b.dataset.row, -1, 'less'),
    more: b => nudge(+b.dataset.row, 1, 'more'),
    bind(b) {
      if (wait) end();
      if (group.binds === 'pad') askPad(b.dataset.bind);
      else askKey(b.dataset.bind, false);
    },
    add: b => askKey(b.dataset.add, true),
    reset() {
      if (wait) end();
      resetGroup(group);
      draw();
      keep('[data-do="reset"]');
    },
    options() {
      screen.close(true);
      options();
    },
    // (every key goes to the action being bound: Escape leaves it as it was, Backspace takes its keys away)
    key(e) {
      if (!wait) return false;
      if (e.code === 'Escape') end();
      else if (e.code === 'Backspace' || e.code === 'Delete') {
        if (group.binds === 'pad') {
          const work = padBindings();
          if (!PAD_ACTIONS.find(a => a.id === wait.id).keep) work[wait.id] = [];
          setPadBindings(work);
        } else setBindings({ ...bindings(), [wait.id]: [] });
        end();
      } else if (group.binds === 'keys' && !e.repeat && !modifierOf(e.code) && modifierOf(e.code) !== null)
        takeKey(comboFrom([e.ctrlKey && 'Ctrl', e.shiftKey && 'Shift', e.altKey && 'Alt'].filter(Boolean), [e.code]));
      return true;
    },
    // (the controller is being listened to: it works nothing on the screen meanwhile)
    scope: () => (wait ? new Set() : true)
  };
  function nudge(row, by, side) {
    const r = group.rows[row];
    r.set(Math.min(r.max, Math.max(r.min, Math.round((r.get() + by * r.step) / r.step) * r.step)));
    draw();
    keep(`[data-do="${side}"][data-row="${row}"]`);
  }

  const line = (r, n) => {
    const v = r.get(),
      name = `<div class="st-name">${esc(r.label)}${r.note ? `<small>${esc(r.note)}</small>` : ''}</div>`;
    if (r.list)
      return `<div class="st">${name}<div class="set">${r.list.map(([x, label], i) => `<button class="pl sfb${x === v ? ' on' : ''}" aria-pressed="${x === v}" data-do="pick" data-row="${n}" data-i="${i}"><span>${esc(label)}</span></button>`).join('')}</div></div>`;
    const at = ((v - r.min) / (r.max - r.min)) * 100;
    return `<div class="st">${name}<div class="row"><button class="pl sfb" data-do="less" data-row="${n}" aria-label="Less"><span>−</span></button><div class="sl" data-row="${n}"><b style="width:${at}%"></b><i style="left:${at}%"></i></div><button class="pl sfb" data-do="more" data-row="${n}" aria-label="More"><span>+</span></button><div class="val">${r.show(v)}</div></div></div>`;
  };
  const binds = () => {
    const pad = group.binds === 'pad',
      work = pad ? padBindings() : bindings(),
      list = pad ? PAD_ACTIONS : FLIGHT_KEYS;
    return `<div class="dim ask">${wait ? (list.find(a => a.id === wait.id).keep ? 'Escape keeps the old one' : 'Escape keeps the old one, Backspace clears it') : `Choose an action, then press its new ${pad ? 'button' : 'key'}`}</div><div class="binds">${list
      .map(a => {
        const on = wait?.id === a.id,
          has = pad ? padBindingsName(work[a.id], work) : keyNames(work[a.id], true);
        return `<div class="bind"><button class="pl sfb${on ? ' on' : ''}" data-do="bind" data-bind="${a.id}"><span>${esc(a.label)}</span><span class="sp"></span><i>${on ? (pad ? 'Press a button' : 'Press a key') : esc(has || 'None')}</i></button>${
          pad ? '' : `<button class="pl sfb" data-do="add" data-add="${a.id}" aria-label="Another key for ${esc(a.label)}"${work[a.id].length && work[a.id].length < MAX_KEYS ? '' : ' disabled'}><span>+</span></button>`
        }</div>`;
      })
      .join('')}</div>`;
  };
  function draw() {
    const box = screen.$('.body'),
      was = box.scrollTop;
    for (const b of screen.el.querySelectorAll('[data-group]')) b.classList.toggle('on', b.dataset.group === group.id);
    screen.$('.title').textContent = group.title;
    screen.$('[data-do="reset"] span').textContent = `Reset ${group.title}`;
    box.innerHTML = group.rows.map(line).join('') + (group.binds ? binds() : '');
    box.scrollTop = was;
    say('');
  }

  const screen = openScreen({
    id,
    acts,
    onClose() {
      wait?.stop?.();
      wait = null;
      document.removeEventListener('fullscreenchange', draw);
      onClose?.();
    },
    html: `<div class="top"><button class="pl sfb tall" data-do="back"><span>Back</span></button><h1>${title}</h1><span class="sp"></span>${options ? `<button class="pl sfb tall" data-do="options"><span>${optionsLabel}</span></button>` : ''}</div>
    <div class="cols" style="grid-template-columns:calc(30 * var(--u)) 1fr"><div class="col" style="gap:calc(.9 * var(--u))">${groups.map(g => `<button class="pl sfb tall nav" data-do="group" data-group="${g.id}"><span>${g.title}</span></button>`).join('')}</div>
    <div class="col"><div class="pl pad" style="flex:1;min-height:0"><div class="page"><div class="row"><h2 class="title"></h2><span class="dim say" aria-live="polite"></span><span class="sp"></span><button class="pl sfb" data-do="reset"><span></span></button></div><div class="body"></div></div></div></div></div>`
  });
  // (a slider is dragged as well as stepped)
  screen.el.addEventListener('pointerdown', e => {
    const bar = e.target.closest('.sl');
    if (!bar) return;
    const row = +bar.dataset.row,
      r = group.rows[row],
      { left, width } = bar.getBoundingClientRect(),
      to = ev => {
        const v = r.min + Math.max(0, Math.min(1, (ev.clientX - left) / width)) * (r.max - r.min);
        r.set(Math.min(r.max, Math.max(r.min, Math.round(v / r.step) * r.step)));
        draw();
      },
      done = () => {
        removeEventListener('pointermove', to);
        removeEventListener('pointerup', done);
      };
    to(e);
    addEventListener('pointermove', to);
    addEventListener('pointerup', done);
  });
  document.addEventListener('fullscreenchange', draw); // (it is asked for, and comes a moment later)
  setPadKind(activePad()?.id);
  draw();
  keep(`[data-group="${group.id}"]`);
  return screen;
}
