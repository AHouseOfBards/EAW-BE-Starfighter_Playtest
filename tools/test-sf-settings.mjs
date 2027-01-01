// Flight Settings (public/js/game/sfsettings.js) with no game installed: every setting of the old pages is on it, a value
// saved before stays, a reset touches its own group only, and a key is given to one action at a time.
import assert from 'node:assert/strict';

const store = new Map([['sbf.shake', '0.3'], ['sbf.invertPitch', '1']]);
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const { SETTINGS, bindKey, resetGroup } = await import('../public/js/game/sfsettings.js');
const { SF_PREFS } = await import('../public/js/game/sfprefs.js');
const { SF_SENS } = await import('../public/js/game/sfplayerflight.js');
const K = await import('../public/js/game/keybinds.js');
const P = await import('../public/js/game/sfpadbinds.js');

const group = id => SETTINGS.find(g => g.id === id),
  row = label => SETTINGS.flatMap(g => g.rows).find(r => r.label === label),
  rows = SETTINGS.flatMap(g => g.rows);

// Each setting moves its own value and no other: all of SF_PREFS and SF_SENS, the sticks and the inverted pitch.
const state = () => ({ ...SF_PREFS, ...Object.fromEntries(Object.entries(SF_SENS).map(([k, v]) => ['sens ' + k, v])), sticks: P.padBindings().sticks, invert: store.get('sbf.invertPitch') });
assert.equal(row('Camera shake').get(), 0.3, 'what was saved before stays');
assert.equal(row('Invert pitch').get(), 1);
const seen = new Set();
for (const r of rows) {
  const before = state(),
    was = r.get(),
    to = r.list ? r.list.find(([v]) => v !== was)[0] : was === r.min ? r.max : r.min;
  r.set(to);
  assert.equal(r.get(), to, r.label);
  const moved = Object.keys(before).filter(k => state()[k] !== before[k]);
  assert.equal(moved.length, 1, `${r.label} moves one value: ${moved}`);
  seen.add(moved[0]);
  assert((r.note || '').split(' ').filter(Boolean).length <= 8, `${r.label}: a note of 8 words at most`);
}
assert.deepEqual([...seen].sort(), Object.keys(state()).sort(), 'no setting is left out');

// A reset is its own group's.
const vibration = SF_PREFS.vibration;
resetGroup(group('comfort'));
assert.deepEqual([SF_PREFS.shake, SF_PREFS.flash, SF_PREFS.water, SF_PREFS.vibration], [1, 1, 1, vibration]);
for (const g of SETTINGS) resetGroup(g);
assert.deepEqual({ ...SF_PREFS }, { minimap: 1, hitSound: 0.5, passSound: 0.5, water: 1, clouds: 1, vibration: 1, shake: 1, flash: 1, safeMarkers: 0 });
assert.deepEqual({ ...SF_SENS }, { mouse: 1, pad: 1, centre: 1 });

// Keys: one taken from another action leaves that one the key given up; one added leaves the first in place.
const work = K.bindings(),
  [a] = work.FLIGHT_TARGET,
  [b] = work.FLIGHT_NEAREST;
assert.equal(bindKey(work, 'FLIGHT_TARGET', b).id, 'FLIGHT_NEAREST');
assert.deepEqual([work.FLIGHT_TARGET, work.FLIGHT_NEAREST], [[b], [a]]);
assert.equal(bindKey(work, 'FLIGHT_TARGET', 'F9', true), null);
assert.deepEqual(work.FLIGHT_TARGET, [b, 'F9']);
assert.equal(bindKey(work, 'FLIGHT_TARGET', b), null, 'its own key again');
// (the strategy game's keys are never taken, nor reset)
const rts = K.ACTIONS.find(x => !x.id.startsWith('FLIGHT_') && x.keys.length);
K.setBindings({ ...K.bindings(), ...work, [rts.id]: ['F8'] });
assert.equal(K.keysOf('FLIGHT_TARGET')[0], b);
resetGroup(group('keyboard'));
assert.deepEqual([K.keysOf('FLIGHT_TARGET'), K.keysOf(rts.id)], [[a], ['F8']]);
console.log('sf settings: ok');
