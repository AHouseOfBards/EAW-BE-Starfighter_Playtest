// What the pilot sees close to (sfflightfx.js, sfreticle.js): near bolts keep their front where the shot is and never
// reach behind the gun, the flash is gone in time, only badly hit craft near the view smoke, and the hull bars and hit
// sound come up when they should.
import assert from 'node:assert/strict';
import { HurtCraft, clearOfEye, drawDust, gunFlash, nearBolt } from '../public/js/game/sfflightfx.js';
import { HitSound, drawHealthTicks } from '../public/js/game/sfreticle.js';
import { SF_PREFS } from '../public/js/game/sfprefs.js';

const b = {};
for (const [age, flown] of [[0, 0], [0.01, 8], [0.05, 40], [0.12, 96], [0.2, 160], [0.5, 400], [2, 1600]]) {
  nearBolt(6, 1, age, flown, b);
  assert.ok(b.length >= 6 && b.length <= 24, `length ${b.length} at ${age}`);
  assert.ok(Math.abs(-b.back + b.length / 2 - 3) < 1e-9, 'the front stays at the shot');
  assert.ok(b.back + b.length / 2 <= flown + 3 + 1e-9, 'it does not reach behind the gun');
}
assert.deepEqual([nearBolt(6, 1, 2, 1600, b).length, b.width], [12, 1], 'far off: twice as long, no wider');

// From the cockpit, a bolt from a gun beside the pilot's eye is drawn only where it is small; one from a wing is whole.
const seen = (x, side) => clearOfEye({ x: 0, y: 0, z: 0 }, x, side, 0, 1, 0, 0, 1.4, 26);
assert.deepEqual([seen(22, 0.6), seen(150, 0.6), seen(22, 5), seen(-3, 5)], [0, 26, 26, 26]);
assert.ok(seen(40, 0.6) > 0 && 40 - seen(40, 0.6) > 1.4 * 16, 'its near end is sixteen half widths off or more');

const batch = () => {
  const list = [];
  return { list, add: (...a) => list.push(a) };
};
const craft = { id: 3, x: 0, y: 0, z: 0, heading: 0, pitch: 0, speed: 100, maxHealth: 100, health: 100, visualRadius: 12, inIon: false, maxShield: 50, shield: 50 };
const shot = age => ({ age, flown: 800 * age, x: 10 + 800 * age, y: 4, z: 0, vx: 800, vy: 0, vz: 0 });
let s = batch(),
  l = batch();
gunFlash(shot(0.02), craft, 1 / 800, [1, 0, 0], s, l);
assert.equal(s.list.length, 2);
assert.ok(Math.abs(s.list[0][0] - 12) < 1e-6, 'the flash is at the gun, gone along with the craft');
assert.equal(l.list.length, 1);
gunFlash(shot(0.06), craft, 1 / 800, [1, 0, 0], s, l);
assert.deepEqual([s.list.length, l.list.length], [2, 2], 'after the flash only its light');
gunFlash(shot(0.1), craft, 1 / 800, [1, 0, 0], s, l);
assert.equal(l.list.length, 2, 'then neither');
for (const [side, n] of [[4, 0], [3.5, 0], [-3, 2]]) {
  const f = batch();
  gunFlash(shot(0.02), craft, 1 / 800, [1, 0, 0], f, null, { x: 2, y: side, z: 0 });
  assert.equal(f.list.length, n, `in the cockpit no flash over the middle of the view (${side})`);
}

const smoke = (health, d, n = 1) => {
  const h = new HurtCraft(),
    sp = batch();
  let puffs = 0;
  for (let f = 0; f < 60; f++) {
    h.begin();
    for (let i = 0; i < n; i++) h.see({ ...craft, id: i, health }, d * d);
    h.end(f / 60, 1 / 60, sp, () => puffs++);
  }
  return { puffs, fire: sp.list.length };
};
assert.deepEqual(smoke(60, 100), { puffs: 0, fire: 0 }, 'a craft over half its hull is clean');
assert.equal(smoke(40, 1600).puffs, 0, 'nor is one far off');
const grey = smoke(40, 100);
assert.ok(grey.puffs >= 24 && grey.puffs <= 27 && !grey.fire, `smoke at 40%: ${grey.puffs}`);
assert.ok(smoke(20, 100).fire > 0, 'fire at 20%');
assert.ok(smoke(40, 100, 40).puffs <= 27 * 16, 'at most 16 craft smoke');

// Dust stands still in the world while the view moves through it.
const dustAt = cam => {
  const d = batch();
  drawDust(d, cam, { ...craft, speed: 0 }, 1);
  return new Set(d.list.map(q => q.slice(0, 3).map(v => v.toFixed(1)).join()));
};
const a0 = dustAt({ x: 1000, y: 2000, z: 50 }),
  a1 = dustAt({ x: 1010, y: 2000, z: 50 });
assert.ok(a0.size > 80 && a0.size <= 300, `motes: ${a0.size}`);
assert.ok([...a1].filter(q => a0.has(q)).length > a0.size * 0.8, 'the same motes a moment later');

const ctx = () => new Proxy({ n: 0 }, { get: (t, k) => (k === 'n' ? t.n : k === 'fillRect' ? () => t.n++ : typeof t[k] === 'undefined' ? () => {} : t[k]), set: (t, k, v) => ((t[k] = v), true) });
const at = now => ({ cx: 0, cy: 0, scale: 1, now }),
  memo = {},
  shown = (u, now) => {
    const c = ctx();
    drawHealthTicks(c, memo, u, at(now));
    return c.n > 0;
  };
assert.equal(shown(craft, 0), false, 'a whole craft shows no bars');
assert.equal(shown({ ...craft, shield: 30 }, 100), true, 'a hit brings them up');
assert.equal(shown({ ...craft, shield: 30 }, 5000), false, 'and they go');
assert.equal(shown({ ...craft, shield: 30, health: 40 }, 90000), true, 'they stay up on a hurt hull');

// The pilot's own hits by ear.
const made = [];
const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
  source = wave => ({ connect() {}, set type(w) {
    this.wave = w;
  }, wave, start(t) {
    made.push([this.wave, t]);
  }, stop() {}, frequency: param, playbackRate: {} }),
  loud = [],
  into = [],
  master = {};
const ac = {
  state: 'running',
  currentTime: 0,
  sampleRate: 8000,
  destination: {},
  createOscillator: () => source('sine'),
  createBufferSource: () => source('noise'),
  createBiquadFilter: () => ({ Q: {}, frequency: param, connect() {} }),
  createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }),
  createGain: () => ({ gain: { ...param, linearRampToValueAtTime: v => loud.push(v) }, connect: to => into.push(to) })
};
SF_PREFS.hitSound = 0.5;
const hits = new HitSound({ sfxVolume: 1, master, ctx: ac }),
  cue = (kind, now) => {
    made.length = loud.length = 0;
    return hits.play(kind, now) ? made.map(m => m[0]).join() + '|' + Math.max(...loud).toFixed(3) : '';
  };
const kinds = ['shield', 'hull', 'torpedo', 'kill'].map((k, i) => cue(k, 1000 + i * 1000));
assert(kinds.every(Boolean) && new Set(kinds).size === 4, `shield, hull, torpedo and kill each sound their own: ${kinds}`);
assert(cue('hull', 6000) && !cue('hull', 6050), 'at most eight ticks a second');
assert(cue('kill', 6060) && cue('torpedo', 6070), 'a kill and a torpedo are always heard');
const level = c => +c.split('|')[1],
  first = level(cue('hull', 9000));
let low = first;
for (let i = 1; i < 30; i++) low = level(cue('hull', 9000 + i * 130));
assert(low < first * 0.7 && low > first * 0.5, `a long run of hits gets softer, never silent: ${first} to ${low}`);
assert.equal(level(cue('hull', 20000)), first, 'and is back at full after a rest');
assert(into.every(to => to === master), 'it goes through the game\'s own volume, not straight to the speakers');
SF_PREFS.hitSound = 0;
assert.equal(cue('kill', 30000), '', 'off is silent');

// Near misses (sfcues.js): an enemy's shot is heard once, as it goes by, on the side it passed; hits, far shots, friends'
// shots and missiles are not. A ship's shot carries further than a fighter's.
const { FlightCues, shotPass } = await import('../public/js/game/sfcues.js');
const out = {};
assert.equal(shotPass(-100, 20, 0, 1000, 0, 0, 45, out), -1, 'still on its way');
assert.equal(shotPass(50, 20, 0, 1000, 0, 0, 45, out), 20);
assert.equal(shotPass(200, 20, 0, 1000, 0, 0, 45, out), -1, 'long gone');
assert.equal(shotPass(50, 3, 0, 1000, 0, 0, 45, out), -1, 'a hit has a sound of its own');
SF_PREFS.passSound = 1;
let panned = 0;
ac.createStereoPanner = () => ({ pan: { set value(v) { panned = v; } }, connect() {} });
const lead = { x: 0, y: 0, z: 0, heading: 0, pitch: 0, speed: 100, player: { team: 'A' } },
  fighter = { isFighter: true },
  bolt = (id, y, more = {}) => ({ id, x: 40, y, z: 0, vx: 1000, vy: 0, vz: 0, team: 'B', from: fighter, ...more }),
  cues = new FlightCues({ sfxVolume: 1, master, ctx: ac });
assert.equal(cues.passes(lead, [bolt(1, 20)], 1000), 'bolt');
assert(panned < 0, 'heading along x, a shot at +y goes by on the left');
assert.equal(cues.passes(lead, [bolt(1, 20)], 1200), null, 'once each');
assert.equal(cues.passes(lead, [bolt(2, 20)], 1340), null, 'not all at once');
assert.equal(cues.passes(lead, [bolt(2, 20), bolt(20, -80, { from: { isFighter: false } })], 1345), 'heavy', "a ship's does not wait for a fighter's");
assert.equal(cues.passes(lead, [bolt(2, 20)], 1510), 'bolt');
assert.equal(cues.passes(lead, [bolt(4, 20, { team: 'A' }), bolt(5, 20, { missile: true }), bolt(6, 80), bolt(7, 20, { dead: true })], 2000), null);
assert.equal(cues.passes(lead, [bolt(8, -80, { from: { isFighter: false } })], 2400), 'heavy');
assert(panned > 0);
SF_PREFS.passSound = 0;
assert.equal(cues.passes(lead, [bolt(9, 20)], 3000), null, 'off is silent');
// Torpedoes: 'empty' once the last one's launch has gone by, 'ready' only when one can be fired. A new craft starts quietly.
const says = (...a) => cues.ordnance(...a);
assert.deepEqual([says(lead, 2, 0, 0), says(lead, 1, 3, 10), says(lead, 1, 1, 20), says(lead, 1, 0, 30), says(lead, 0, 3, 40), says(lead, 0, 2, 400), says(lead, 0, 1, 500), says(lead, 0, 0, 600), says(lead, 6, 0, 700), says({}, 0, 0, 800)], [null, null, null, 'ready', null, null, 'empty', null, 'ready', null]);
assert.deepEqual([says(lead, 1, 0, 0), says(lead, 0, 3, 10), says(lead, 2, 2.8, 100), says(lead, 2, 1, 900), says(lead, 2, 0, 1900), says(lead, 2, 0, 2000)], [null, null, null, null, 'ready', null], 'more aboard while the tubes reload: one ready, when it is so');
// The glow of a pilot's own styled shot (sfshotstyles.js) stays off the crosshair in the cockpit: a point of light on the
// line the craft points along, never past halfway to it beside it, and no wider than its share of the distance far off it.
{
  const { ShotStyles } = await import('../public/js/game/sfshotstyles.js');
  const styles = new ShotStyles(),
    lights = [],
    style = { color: [1, 0, 0], len: 30, width: 1, glow: 100 },
    widest = (y, own) => ((lights.length = 0), styles.streak(style, 100, y, 0, 1, 0, 0, 0, { add: (...l) => lights.push(l[3]) }, null, own && styles.ownGlow(own, 100, y, 0)), Math.max(...lights));
  styles.cam = { x: 0, y: 0, z: 0 };
  assert(widest(0, lead) < 2, 'on the crosshair, a point');
  assert(widest(5, lead) < 5, 'beside it, clear of it');
  assert(widest(60, lead) > widest(5, lead), 'further off, larger');
  assert(widest(0) > 5 * widest(0, lead), "anyone else's as before");
}
console.log('ok');
