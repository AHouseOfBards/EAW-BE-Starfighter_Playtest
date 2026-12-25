// The pilot's comfort settings in the Starfighter modes: what the controller lets them feel (sfrumble.js).
import assert from 'node:assert/strict';

const { SF_PREFS, setSfPref } = await import('../public/js/game/sfprefs.js');
const { FELT, PadFeel } = await import('../public/js/game/sfrumble.js');

{
  const played = [],
    motor = { playEffect: (kind, o) => (played.push(o), Promise.resolve('complete')), reset: () => (played.push('reset'), Promise.resolve('complete')) },
    P = new PadFeel(() => ({ vibrationActuator: motor }));
  assert(!P.feel('hull', 1, 0) && !played.length, 'nothing before a flight');
  P.flying(true);
  assert(P.feel('hull', 1, 1000) && played.length === 1, 'a hit is felt');
  assert(!P.feel('hull', 1, 1200), 'the next hit so soon is not');
  assert(P.feel('lost', 1, 1100), 'a harder one takes over');
  assert(!P.feel('boost', 1, 1200), 'and is not cut short by a lighter one');
  assert(P.feel('boost', 1, 1100 + FELT.lost[2]), 'which is felt once it is over');
  assert(Math.max(...FELT.hull.slice(0, 2)) > Math.max(...FELT.shield.slice(0, 2)), 'the hull harder than the shield');
  assert(Object.values(FELT).every(f => f[2] < 500), 'none goes on');
  assert(played.every(o => o.strongMagnitude <= 1 && o.weakMagnitude <= 1), 'in the range a controller takes');
  P.flying(false);
  assert.equal(played.at(-1), 'reset', 'taking the mouse ends it');
  assert(!P.feel('hull', 1, 9000), 'and there is none with the mouse');
  P.flying(true);
  setSfPref('vibration', 0);
  P.flying(true);
  assert(!P.feel('hull', 1, 19000), 'nor when it is turned off');
  setSfPref('vibration', 1);
  for (const pad of [null, {}, { vibrationActuator: null }, { vibrationActuator: {} }]) {
    const Q = new PadFeel(() => pad);
    Q.flying(true);
    assert(!Q.feel('hull', 1, 0), 'a controller that cannot shake does nothing');
    Q.stop();
  }
  const bad = new PadFeel(() => ({ vibrationActuator: { playEffect: () => { throw new Error('no'); } } }));
  bad.flying(true);
  bad.feel('hull', 1, 0);
}
assert.equal(SF_PREFS.vibration, 1);
console.log('sf comfort ok');
