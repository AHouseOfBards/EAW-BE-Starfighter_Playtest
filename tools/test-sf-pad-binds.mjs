// The controller's buttons and stick layout in the Starfighter modes (sfpadbinds.js, sfpadpage.js).
import assert from 'node:assert/strict';
import fs from 'node:fs';

const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
const P = await import('../public/js/game/sfpadbinds.js');
const { PlayerFlightInput } = await import('../public/js/game/sfplayerflight.js');
const { padListener } = await import('../public/js/game/sfpadpage.js');
const { controlName, LESSONS, lessonTextFor } = await import('../public/js/game/sfacademylessons.js');
const { ACTIONS } = await import('../public/js/game/keybinds.js');

const at = b => P.PAD_BUTTONS.indexOf(b);
const pad = (down = [], axes = [0, 0, 0, 0]) => ({ connected: true, index: 0, mapping: 'standard', id: 'Xbox Wireless Controller', axes, buttons: P.PAD_BUTTONS.map((_, i) => ({ pressed: down.some(b => at(b) === i), value: 0 })) });
// What the buttons do when pressed from rest.
const press = (down, own = true, axes) => {
  const fi = new PlayerFlightInput();
  fi.notch = own;
  // (a modifier is down before the button it goes with)
  fi.pollGamepad(0.016, [pad(down.slice(0, -1))]);
  const got = fi.pollGamepad(0.016, [pad(down, axes)]);
  return { fi, on: Object.keys(got).filter(k => got[k] === true) };
};
const does = (...down) => press(down).on.sort().join(' ');

// As it comes, every button does what it did before it could be changed.
const DEFAULT = {
  RT: 'firing', L3: 'boost', R3: 'lookBehind', RB: 'altHeld fireTorp', LT: 'targetLock', A: 'cycleHardpoint', X: 'toggleSFoils', Y: 'toggleCamera', VIEW: 'toggleHelp', MENU: 'menuHeld togglePause',
  UP: 'wingAttack', DOWN: 'wingCover', LEFT: 'wingForm', RIGHT: 'wingFormation', B: '', LB: ''
};
const WITH_LB = {
  RT: 'firing', L3: 'boost', R3: 'lookBehind', RB: 'heroAbility', LT: 'lockNearest', A: 'cycleThrottle', X: 'toggleInvertPitch', Y: 'toggleHud', VIEW: 'scoreHeld', MENU: 'openMenu',
  UP: 'wingSpacing', DOWN: 'wingSpacing', LEFT: 'cinePrev hopSquadPrev', RIGHT: 'cineNext hopSquadNext'
};
for (const [b, want] of Object.entries(DEFAULT)) assert.equal(does(b), want, b);
for (const [b, want] of Object.entries(WITH_LB)) assert.equal(does('LB', b), want, 'LB + ' + b);
// Auto-level: a tap, or while held a moment. Only Space Battlefront leaves the craft on a longer hold, or with LB.
const level = own => {
  const fi = new PlayerFlightInput(),
    seen = { level: 0, leave: 0 };
  fi.notch = own;
  for (let i = 0; i < 40; i++) {
    const a = fi.pollGamepad(0.02, [pad(i > 1 && i < 35 ? ['B'] : [])]);
    seen.level += a.autoLevel;
    seen.leave += a.exitToRts;
  }
  return seen;
};
assert(level(true).level > 0 && level(true).leave === 0, 'a Starfighter pilot has no craft to leave');
assert(level(false).level > 0 && level(false).leave === 1);
assert(press(['LB', 'B'], false).on.includes('exitToRts') && !press(['LB', 'B']).on.includes('exitToRts'));

// Every action has a button by default or is one the controller never had, and no button is on two.
const base = P.padDefaults();
const used = P.PAD_ACTIONS.flatMap(a => base[a.id]);
assert.equal(new Set(used).size, used.length);
assert.deepEqual(P.PAD_ACTIONS.filter(a => !base[a.id].length).map(a => a.id), ['FLIGHT_TARGET_ATTACKER', 'FLIGHT_TARGET_CYCLE']);
for (const a of ACTIONS.filter(a => a.page === 6)) {
  const stick = /THROTTLE_(UP|DOWN)|ROLL_/.test(a.id),
    other = ['FLIGHT_SQUAD_PREV', 'FLIGHT_SQUAD_NEXT', 'FLIGHT_CINEMA'].includes(a.id);
  assert(stick || other || a.id in base, `${a.id} can be given a button`);
}

// Changing one: a button in use is swapped, never doubled and never lost.
const w = P.padDefaults();
P.bindPad(w, 'FIRE', 'RB');
assert.deepEqual([w.FIRE, w.ALT_FIRE], [['RB'], ['RT']]);
P.bindPad(w, 'FLIGHT_TARGET_ATTACKER', 'MOD+RT');
P.bindPad(w, P.PAD_MODIFIER, 'LT');
assert.deepEqual([w[P.PAD_MODIFIER], w.FLIGHT_TARGET, w.FLIGHT_NEAREST], [['LT'], ['LB'], ['MOD+LB']], 'the modifier trades places with the button it takes');
P.bindPad(w, 'FLIGHT_CAMERA', 'LT');
assert.deepEqual(w.FLIGHT_CAMERA, ['Y'], "the modifier's button is not taken from it");
P.bindPad(w, 'FLIGHT_TARGET_CYCLE', 'MOD+MENU');
assert.deepEqual([w.PAD_MENU, w.FLIGHT_TARGET_CYCLE], [['MOD+MENU'], []], 'the menu always has a button');
P.setPadBindings(w);
assert.equal(does('RB'), 'firing');
assert.equal(does('RT'), 'altHeld fireTorp');
assert.equal(does('LB'), 'targetLock');
assert.equal(does('LT', 'LB'), 'lockNearest');
assert.equal(does('LT', 'RT'), 'targetAttacker', 'a pair is that action alone');
assert.equal(does('LT', 'RB'), 'heroAbility', 'guns do not fire on a button that is another action with the modifier');
assert.deepEqual(P.cleanPad(JSON.parse(store.get('swr-sf-pad'))), P.padBindings(), 'kept for the next visit');
// Space Battlefront does not change with it.
assert(press(['RT'], false).on.includes('firing') && press(['LB', 'RB'], false).on.includes('heroAbility'));

// What was saved is made safe.
const bad = P.cleanPad({ sticks: 'FEET', FIRE: ['RT', 'NOSE'], ALT_FIRE: ['RT'], FLIGHT_TARGET: ['LB'], PAD_MODIFIER: ['MOD+A'], EXTRA: ['A'] });
assert.deepEqual([bad.sticks, bad.FIRE, bad.ALT_FIRE, bad.FLIGHT_TARGET, bad[P.PAD_MODIFIER], bad.EXTRA], ['RIGHT', ['RT'], [], [], ['LB'], undefined]);
assert.deepEqual(P.cleanPad({ PAD_MENU: [] }), base);
assert.deepEqual(P.cleanPad('x'), base);

// The names shown: in lessons and in the controls list, for the buttons in use.
assert.equal(controlName('FIRE', true), 'RB');
assert.equal(controlName('FLIGHT_NEAREST', true), 'LT + LB');
assert.equal(P.padName('FLIGHT_NEAREST', false), 'LB + LT');
P.setPadBindings(base);
assert.equal(controlName('FLIGHT_CINEMA', true), 'LB + D-PAD LEFT OR RIGHT');
assert.equal(P.padName('FLIGHT_WING_SPACING'), 'LB + D-Pad Up/Down');
assert.equal(controlName('AIM', true), 'THE RIGHT STICK');
for (const L of LESSONS)
  for (const layout of P.PAD_STICKS) {
    P.setPadBindings({ ...base, sticks: layout.id });
    let text = '';
    try {
      text = lessonTextFor(L, { lead: { type: {} } }, true);
    } catch {} // (a lesson whose text needs its battle)
    assert(!/UNBOUND|undefined|\{|_/.test(text), `${L.id}: ${text}`);
  }
P.setPadKind('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)');
assert.equal(P.padBindingName('MOD+X'), 'L1 + Square');
P.setPadKind('Xbox');

// The sticks: each layout turns, pitches, rolls and works the throttle, with nothing on both.
const axes = [0.9, -0.8, 0.7, -0.6];
const sticks = id => {
  P.setPadBindings({ ...base, sticks: id });
  const { fi } = press([], true, axes),
    before = new PlayerFlightInput().throttle;
  return [fi.padYaw, fi.padPitch, fi.padRoll].map(Math.sign).concat(Math.sign(fi.throttle - before));
};
const same = [1, -1, -1, 1];
for (const s of P.PAD_STICKS) assert.deepEqual(sticks(s.id), same, s.id);
P.setPadBindings({ ...base, sticks: 'FLIGHT' });
const look = press(['LB', 'LB'], true, axes);
assert(look.on.includes('freeLook') && look.fi.padYaw > 0 && look.fi.padPitch === 0 && look.fi.padRoll === 0, 'the aim stick looks around with the modifier held, and the other still steers');
P.setPadBindings(base);

// Listening for a button: what opened the question does not count, and the modifier counts by itself once let go.
const hear = padListener('LB'),
  now = (...b) => P.PAD_BUTTONS.map(x => b.includes(x));
assert.equal(hear(now('A')), null);
assert.equal(hear(now()), null);
assert.equal(hear(now('LB')), null);
assert.equal(hear(now('LB', 'Y')), 'MOD+Y');
const alone = padListener('LB');
alone(now());
alone(now('LB'));
assert.equal(alone(now()), 'LB');

// No button is named in the code of the flight HUD or the lessons: every one comes from the bindings.
for (const f of ['sfhud.js', 'sfacademylessons.js'])
  assert(!/['"`[ ](LB|RB|LT|RT|L3|R3) ?[+'"`\]]/.test(fs.readFileSync(new URL('../public/js/game/' + f, import.meta.url), 'utf8')), f);
console.log('sf pad binds: ok');
