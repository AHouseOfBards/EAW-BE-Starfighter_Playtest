// The controller's buttons in the Starfighter modes, which the pilot can change (Flight Settings: sfsettings.js).
// Space Battlefront keeps the default buttons whatever is set here.
//
// A binding is a button ('RB') or the modifier and a button ('MOD+RB'), so moving the modifier moves every pair with it.
// Which stick does what is the layout. Every name of a button that is shown comes from here.

export const PAD_BUTTONS = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'VIEW', 'MENU', 'L3', 'R3', 'UP', 'DOWN', 'LEFT', 'RIGHT'];
export const PAD_MODIFIER = 'PAD_MODIFIER';

// The actions, in the order the Controller page lists them. An id shared with keybinds.js is the same control.
// `short`: how the in-flight controls list names it, where that differs. `keep`: always has a button, so that the menu
// and the way back to this page can be reached.
export const PAD_ACTIONS = [
  { id: 'FIRE', label: 'Fire Blasters', pad: ['RT'] },
  { id: 'ALT_FIRE', label: 'Torpedo / Alternate Fire', pad: ['RB'] },
  { id: 'FLIGHT_BOOST', label: 'Afterburner Boost (hold)', short: 'Afterburner', pad: ['L3'], hold: true },
  { id: 'FLIGHT_THROTTLE_PRESET', label: 'Speed Preset', pad: ['MOD+A'] },
  { id: 'FLIGHT_LEVEL', label: 'Auto-Level', pad: ['B'] },
  { id: 'FLIGHT_SFOILS', label: 'Toggle S-Foils', pad: ['X'] },
  { id: 'FLIGHT_TARGET', label: 'Target Ahead', pad: ['LT'] },
  { id: 'FLIGHT_NEAREST', label: 'Target Nearest Enemy', pad: ['MOD+LT'] },
  { id: 'FLIGHT_TARGET_ATTACKER', label: 'Target My Attacker', pad: [] },
  { id: 'FLIGHT_TARGET_CYCLE', label: 'Cycle Targets', pad: [] },
  { id: 'FLIGHT_HARDPOINT', label: 'Cycle Hardpoint', pad: ['A'] },
  { id: 'FLIGHT_HERO_ABILITY', label: 'Hero Ability', pad: ['MOD+RB'] },
  { id: 'FLIGHT_CAMERA', label: 'Camera View', pad: ['Y'] },
  { id: 'FLIGHT_LOOK_BEHIND', label: 'Look Behind (hold)', short: 'Look Behind', pad: ['R3'], hold: true },
  { id: 'FLIGHT_HANGAR', label: 'Free Flight: Return to Hangar (hold)', short: 'Return to Hangar', pad: ['MOD+B'], hold: true },
  { id: PAD_MODIFIER, label: 'Modifier (hold)', short: 'Modifier', pad: ['LB'], hold: true, keep: true },
  { id: 'FLIGHT_WING_ATTACK', label: 'Wing: Attack My Target', short: 'Wing: Attack', pad: ['UP'] },
  { id: 'FLIGHT_WING_COVER', label: 'Wing: Cover Me', pad: ['DOWN'] },
  { id: 'FLIGHT_WING_FORM', label: 'Wing: Form Up', pad: ['LEFT'] },
  { id: 'FLIGHT_WING_FORMATION', label: 'Wing: Cycle Formation', short: 'Cycle Formation', pad: ['RIGHT'] },
  { id: 'FLIGHT_WING_SPACING', label: 'Wing: Cycle Spacing', short: 'Cycle Spacing', pad: ['MOD+UP', 'MOD+DOWN'] },
  { id: 'PAD_CINEMA_PREV', label: 'Previous Cinematic Camera', pad: ['MOD+LEFT'] },
  { id: 'PAD_CINEMA_NEXT', label: 'Next Cinematic Camera', pad: ['MOD+RIGHT'] },
  { id: 'FLIGHT_INVERT', label: 'Invert Pitch', pad: ['MOD+X'] },
  { id: 'FLIGHT_HUD', label: 'Hide / Show HUD', short: 'Toggle HUD', pad: ['MOD+Y'] },
  { id: 'FLIGHT_CONTROLS', label: 'Show Controls', short: 'Controls', pad: ['VIEW'] },
  { id: 'PAUSE', label: 'Pause (online: hold for scores)', short: 'Pause', pad: ['MENU'] },
  { id: 'PAD_SCORES', label: 'Scoreboard (hold)', short: 'Scoreboard', pad: ['MOD+VIEW'], hold: true },
  { id: 'PAD_MENU', label: 'Options Menu', pad: ['MOD+MENU'], keep: true }
];
const BY_ID = new Map(PAD_ACTIONS.map(a => [a.id, a]));

// The stick layouts. `aim`: the stick that pitches (and, with the modifier held, looks around); the other one works the
// throttle. `yaw`: the stick that turns; the other one rolls.
export const PAD_STICKS = [
  { id: 'RIGHT', label: 'Aim: Right Stick', aim: 'RIGHT', yaw: 'RIGHT' },
  { id: 'LEFT', label: 'Aim: Left Stick', aim: 'LEFT', yaw: 'LEFT' },
  { id: 'FLIGHT', label: 'Pitch and Roll: Right Stick', aim: 'RIGHT', yaw: 'LEFT' }
];

export const padDefaults = () => ({ sticks: 'RIGHT', ...Object.fromEntries(PAD_ACTIONS.map(a => [a.id, a.pad.slice()])) });
const DEFAULTS = padDefaults();

const isBinding = k => typeof k === 'string' && PAD_BUTTONS.includes(k.replace(/^MOD\+/, ''));

// What was saved, made safe: unknown actions and buttons dropped, no button on two actions, the modifier a plain button
// of its own, and the menu always reachable.
export function cleanPad(saved) {
  const out = padDefaults();
  if (!saved || typeof saved !== 'object') return out;
  if (PAD_STICKS.some(s => s.id === saved.sticks)) out.sticks = saved.sticks;
  const given = PAD_ACTIONS.filter(a => Array.isArray(saved[a.id]));
  for (const a of given) out[a.id] = saved[a.id].filter(isBinding).slice(0, 2);
  const mod = out[PAD_MODIFIER].find(k => !k.startsWith('MOD+'));
  out[PAD_MODIFIER] = [mod || 'LB'];
  const used = new Set([out[PAD_MODIFIER][0], 'MOD+' + out[PAD_MODIFIER][0]]);
  // (what the pilot chose goes before a default an update added)
  for (const a of [...given, ...PAD_ACTIONS.filter(a => !given.includes(a))]) {
    if (a.id === PAD_MODIFIER) continue;
    out[a.id] = out[a.id].filter(k => !used.has(k) && used.add(k));
  }
  return PAD_ACTIONS.every(a => !a.keep || out[a.id].length) ? out : padDefaults();
}

const STORE = 'swr-sf-pad';
let current = DEFAULTS;
try {
  if (typeof localStorage !== 'undefined') current = cleanPad(JSON.parse(localStorage.getItem(STORE) || 'null'));
} catch {}

export const padBindings = () => structuredClone(current);
export function setPadBindings(work) {
  current = cleanPad(work);
  try {
    localStorage.setItem(STORE, JSON.stringify(current));
  } catch {}
}

// The action that has binding `k`, other than `id`.
export const padOwner = (work, k, id) => PAD_ACTIONS.find(a => a.id !== id && work[a.id].includes(k)) || null;

// Gives `id` the binding `k`. An action that had it takes what `id` had, so nothing is left without a button by accident.
export function bindPad(work, id, k) {
  const had = work[id].slice();
  if (id === PAD_MODIFIER) {
    // (the button takes the modifier's place wherever it was used, alone or in a pair)
    const old = had[0];
    if (k === old || k.startsWith('MOD+')) return work;
    for (const a of PAD_ACTIONS)
      if (a.id !== id) work[a.id] = work[a.id].map(b => (b === k ? old : b === 'MOD+' + k ? 'MOD+' + old : b));
    work[id] = [k];
    return work;
  }
  if (k === work[PAD_MODIFIER][0] || k === 'MOD+' + work[PAD_MODIFIER][0]) return work;
  const from = padOwner(work, k, id);
  if (from?.keep && !had.length) return work;
  if (from) {
    const rest = work[from.id].filter(b => b !== k);
    work[from.id] = rest.length ? rest : had.slice(0, 1);
  }
  work[id] = [k];
  return work;
}

// How a controller names its buttons: a PlayStation one by its own names, any other as on an Xbox one.
const PLAYSTATION = { A: 'Cross', B: 'Circle', X: 'Square', Y: 'Triangle', LB: 'L1', RB: 'R1', LT: 'L2', RT: 'R2', VIEW: 'Create', MENU: 'Options' };
const NAMES = { VIEW: 'View', MENU: 'Menu', UP: 'D-Pad Up', DOWN: 'D-Pad Down', LEFT: 'D-Pad Left', RIGHT: 'D-Pad Right' };
let playstation = false;
export function setPadKind(id) {
  playstation = /054c|dualsense|dualshock|playstation/i.test(id || '');
}
export const padButtonName = b => (playstation && PLAYSTATION[b]) || NAMES[b] || b;

export const padBindingName = (k, work = current) => (k.startsWith('MOD+') ? `${padButtonName(work[PAD_MODIFIER][0])} + ${padButtonName(k.slice(4))}` : padButtonName(k));

// The buttons in use: the pilot's own in the Starfighter modes, the default ones elsewhere.
export const padMap = own => (own ? current : DEFAULTS);

const PAIRS = [
  ['UP', 'DOWN', 'D-Pad Up/Down'],
  ['LEFT', 'RIGHT', 'D-Pad Left/Right']
];
// Two buttons said as one where they are the two ends of the D-pad.
export function padBindingsName(keys, work = current, or = '/') {
  const [a, b] = keys;
  if (b && a.startsWith('MOD+') === b.startsWith('MOD+')) {
    const pair = PAIRS.find(p => a.endsWith(p[0]) && b.endsWith(p[1]));
    if (pair) return (a.startsWith('MOD+') ? padButtonName(work[PAD_MODIFIER][0]) + ' + ' : '') + pair[2].replace('/', or);
  }
  return keys.map(k => padBindingName(k, work)).join(' / ');
}

// The name of an action's button ('' when it has none). `ids`: one action, or two whose buttons are named together.
export function padName(ids, own = true, or = '/') {
  const work = padMap(own);
  return padBindingsName([].concat(ids).flatMap(id => work[id] || []), work, or);
}

// What the sticks do, in words: AIM, and the throttle and roll.
const STICK = { LEFT: 'Left Stick', RIGHT: 'Right Stick' };
const other = s => (s === 'LEFT' ? 'RIGHT' : 'LEFT');
export const padSticks = (own = true) => {
  const s = PAD_STICKS.find(l => l.id === padMap(own).sticks) || PAD_STICKS[0];
  return { aim: s.aim, yaw: s.yaw, throttle: other(s.aim), roll: other(s.yaw) };
};
export function padStickName(what, own = true) {
  return STICK[padSticks(own)[what]];
}

const HELD = 0.35; // a trigger pulled this far counts as pressed

// Reads the buttons of one controller through a map of bindings. `prev`: which were down the last time.
export function padReader(buttons, prev, work) {
  const down = i => !!(buttons[i] && (buttons[i].pressed || buttons[i].value > HELD));
  const modifier = down(PAD_BUTTONS.indexOf(work[PAD_MODIFIER][0]));
  const paired = new Set(PAD_ACTIONS.flatMap(a => work[a.id]).filter(k => k.startsWith('MOD+')));
  // (a button that is held, or that has no other use with the modifier down, works whether the modifier is down or not)
  const ready = (k, any) => (k.startsWith('MOD+') ? modifier : !modifier || (any && !paired.has('MOD+' + k)));
  const index = k => PAD_BUTTONS.indexOf(k.replace(/^MOD\+/, ''));
  const some = (id, test, any) => work[id].some(k => ready(k, any) && test(index(k)));
  return {
    modifier,
    down,
    held: (id, any = false) => some(id, down, any),
    pressed: (id, any = false) => some(id, i => down(i) && !prev[i], any),
    released: id => some(id, i => !down(i) && !!prev[i])
  };
}
export const padActionLabel = id => BY_ID.get(id)?.label || id;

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
