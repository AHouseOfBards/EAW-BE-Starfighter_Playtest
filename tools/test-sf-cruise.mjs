// Cruising (public/js/game/sfcruise.js) as a pilot's craft flies it. Needs no game files: it builds slowly from the top
// speed, keeps a boost's speed, stops at its cap, and ends, with a wait, on a hit, on firing and in a hard turn. A
// boost in the wait is not kept, S-foils and boosts do not add to it, and a strike's bombers never cruise.
import assert from 'node:assert/strict';
import { stepBattlefrontFlight } from '../public/js/game/battlefrontflight.js';
import { CRUISE, cruiseSpeed } from '../public/js/game/sfcruise.js';
import { sfCraftFlight } from '../public/js/game/starfighterdefs.js';

const STEP = 1 / 30,
  TOP = 150;

function craft(name, { sf = true, event = false } = {}) {
  const type = { name, str: () => '', num: (k, d = 0) => d, bool: () => false, list: () => [], has: () => false, behaviors: () => new Set() };
  const world = { time: 100, units: [], min: { x: -1e6, y: -1e6 }, max: { x: 1e6, y: 1e6 }, starfighterMode: sf ? { kind: 'flash_action' } : null, setPossessed() {}, damage() {}, audio: {} };
  const u = { id: 1, type, world, x: 0, y: 0, z: 0, heading: 0, pitch: 0, roll: 0, speed: TOP, maxSpeed: TOP, maxHealth: 100, scale: 1, abilities: [], hardpoints: [], player: {}, isFighter: true, sfEventBomber: event, fstate: {} };
  return { world, u, D: { throttle: 1, turn: 0, pitch: 0, roll: 0 } };
}

// Flies for `secs` on this input and returns the speed at each step.
function fly(c, secs, input = {}) {
  const D = { ...c.D, ...input },
    speeds = [];
  for (let i = 0; i < Math.round(secs / STEP); i++) {
    c.world.time += STEP;
    stepBattlefrontFlight(c.world, c.u, STEP, { D, s: null, lead: c.u, st: c.u.fstate, top: TOP, low: 40, gzBase: 0, k: 1, gx: 0, gy: 0, gz: 0, want: 0, fireAt: null, loopAllowed: false, modeTag: '' });
    const p = c.u.fstate.battlefrontPose;
    Object.assign(c.u, { x: p.x, y: p.y, z: p.z, heading: p.heading, pitch: p.pitch, roll: p.roll, speed: p.speed });
    speeds.push(p.speed);
  }
  return speeds;
}
const topOf = c => TOP * sfCraftFlight(c.u.type).pace;
const report = [];

for (const name of ['A_Wing', 'X-Wing', 'Y-Wing', 'TIE_Interceptor', 'TIE_Bomber']) {
  const c = craft(name),
    top = topOf(c),
    most = cruiseSpeed(c.u, top);
  assert.ok(most > top && most <= CRUISE.cap, `${name} can cruise`);
  const up = fly(c, 16),
    last = up[up.length - 1],
    reached = (up.findIndex(v => v >= top + (most - top) * 0.95) + 1) * STEP;
  assert.ok(Math.abs(last - most) < 2, `${name} cruises at ${most.toFixed(0)} (${last.toFixed(0)})`);
  assert.ok(up.every(v => v <= most + 0.01), `${name} never passes its cruising speed`);
  assert.ok(reached > 4, `${name} builds it slowly (${reached.toFixed(1)} s)`);

  // a hit: quickly back to its ordinary speed, and no more cruising until the wait is over
  c.u.lastHitTime = c.world.time;
  const down = fly(c, CRUISE.after.hit - 0.2),
    back = (down.findIndex(v => v <= top * 1.03) + 1) * STEP;
  assert.ok(back > 0.4 && back < 2, `${name} drops to its ordinary speed soon after a hit (${back.toFixed(1)} s)`);
  assert.ok(back < reached / 2, `${name} loses it much faster than it gains it`);
  assert.ok(down.slice(60).every(v => v <= top * 1.03), `${name} stays there for the wait`);
  assert.ok(down.every(v => v > top * 0.95), `${name} drops no further than that`);
  assert.ok(fly(c, 10).pop() > most - 3, `${name} cruises again after it`);
  report.push(`  ${name.padEnd(16)} top ${top.toFixed(0)}, cruise ${most.toFixed(0)} in ${reached.toFixed(1)} s, back in ${back.toFixed(1)} s`);

  // firing, a torpedo and a hard turn each end it too
  for (const [what, input, wait] of [
    ['firing', { firing: true }, CRUISE.after.fire],
    ['a torpedo', { fireTorp: true }, CRUISE.after.fire],
    ['a hard turn', { turn: 1 }, CRUISE.after.turn]
  ]) {
    fly(c, 16);
    fly(c, 0.8, input);
    assert.equal(c.u.fstate.cruise.speed, 0, `${name}: ${what} ends it`);
    fly(c, wait - 0.3);
    assert.equal(c.u.fstate.cruise.speed, 0, `${name}: and it waits after ${what}`);
  }
  // a gentle turn does not, and nor does looking around
  fly(c, 16);
  fly(c, 1, { turn: 0.3 });
  assert.ok(c.u.fstate.cruise.speed > 0, `${name}: a gentle turn does not end it`);
  // easing off the throttle ends it with no wait
  fly(c, 1, { throttle: 0 });
  assert.equal(c.u.fstate.cruise.speed, 0);
  assert.ok(fly(c, 8).pop() > top * 1.05, `${name}: easing off has no wait`);
}

// A boost takes it up at once, what it reached is kept when it ends, and it never goes past the cap.
{
  const c = craft('X-Wing'),
    top = topOf(c),
    most = cruiseSpeed(c.u, top);
  fly(c, 1.5);
  const boosted = fly(c, 3, { boost: true }),
    after = fly(c, 2);
  assert.ok(Math.min(...after) >= Math.min(most, Math.max(...boosted)) - 4, 'a boost is kept');
  assert.ok([...boosted, ...after].every(v => v <= Math.max(most, top * 1.45) + 0.01));

  // in the wait after a hit it still boosts, but none of it is kept
  const h = craft('X-Wing');
  fly(h, 2);
  for (let i = 0; i < 4; i++) {
    h.u.lastHitTime = h.world.time;
    fly(h, 1, { boost: true });
  }
  assert.ok(h.u.speed > top * 1.15, 'a boost still works after a hit');
  assert.equal(h.u.fstate.cruise.speed, 0);
  h.u.lastHitTime = h.world.time;
  assert.ok(fly(h, 4.5).pop() < top * 1.1, 'and is not kept');

  // closed S-foils, a boost and cruising together go no faster than the fastest of cruising and a boost
  const s = craft('X-Wing');
  s.u.abilities = [{ def: { kind: 'SPOILER_LOCK' }, active: true }];
  const all = [...fly(s, 8, { sFoils: false }), ...fly(s, 6, { sFoils: false, boost: true })];
  assert.ok(Math.max(...all) <= Math.max(most, top * 1.45) + 0.01, 'S-foils do not add to it');
}

// A strike's bombers never cruise, nor does anything outside the Starfighter modes.
{
  const e = craft('Y-Wing', { event: true });
  assert.ok(Math.max(...fly(e, 15)) <= topOf(e) + 0.01, 'a strike bomber does not cruise');
  const r = craft('X-Wing', { sf: false });
  assert.ok(Math.max(...fly(r, 15)) <= topOf(r) + 0.01, 'nothing cruises outside the Starfighter modes');
  assert.equal(r.u.fstate.cruise, undefined);
}
console.log(report.join('\n'));
console.log('sf cruise: ok');
