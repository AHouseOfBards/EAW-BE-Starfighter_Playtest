// The pilot's comfort settings in the Starfighter modes: what the controller lets them feel (sfrumble.js), camera shake,
// flashes and the sides' colours (sfprefs.js, sfcolours.js).
import assert from 'node:assert/strict';

const { FLASH_LEAST, FLASH_MOST, SF_PREFS, flashLit, powerDips, setSfPref } = await import('../public/js/game/sfprefs.js');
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

// Camera shake: at nothing the view holds still through a hit, a boost over a storm and a jump; at half it moves half.
{
  const { PerspectiveCamera, Quaternion } = await import('three');
  const { chaseMethods } = await import('../public/js/game/sfchase.js');
  const turned = k => {
    setSfPref('shake', k);
    const cam = new PerspectiveCamera(),
      view = { on: true, inCockpit: true, rumble: 1, shock: 1, sway: 1, rideShake: 1, shakeTime: 3 };
    chaseMethods({}).shakeView.call(view, cam, 1, 1 / 60);
    return cam.quaternion.angleTo(new Quaternion());
  };
  const all = turned(1),
    half = turned(0.5);
  assert.equal(turned(0), 0, 'no shake at all');
  assert(all > 0.002 && Math.abs(half / all - 0.5) < 0.02, `half as much (${half} of ${all})`);
  setSfPref('shake', 1);
}
// The cockpit's warning lights: three flashes in any second at most, and none with flashes turned down.
{
  const most = lit => {
    const on = [];
    for (let i = 1; i < 60 * 240; i++) if (lit(i / 240) && !lit((i - 1) / 240)) on.push(i / 240);
    return Math.max(0, ...on.map(t => on.filter(x => x >= t && x < t + 0.999).length));
  };
  setSfPref('flash', 1);
  for (const rate of [1.5, 2, 3, 5]) assert(most(t => flashLit(t, rate)) <= FLASH_MOST, `${rate} asked`);
  assert(most(t => flashLit(t, 5)) === 3, 'they do flash');
  assert(most(t => powerDips(t) > 0.1) <= FLASH_MOST, 'nor do the lights stumble faster after an ion hit');
  setSfPref('flash', 0.9);
  assert.equal(most(t => flashLit(t, 3)), 0, 'steady');
  assert(flashLit(0.3, 3) && flashLit(7.77, 1.5), 'and lit');
  assert.equal(powerDips(1), powerDips(2.1));
}
// Flashes never go out altogether.
assert.equal(setSfPref('flash', 0), FLASH_LEAST);
assert(FLASH_LEAST > 0.1);
setSfPref('flash', 1);

// The two sides' colours: today's as they are, and with the setting one pair, blue and orange, wherever a side is drawn.
{
  const { sideColour, sideDot, radarMark } = await import('../public/js/game/sfcolours.js');
  const { topBarModel, topBarKey } = await import('../public/js/game/sftopbar.js');
  const sf = { kind: 'bf2_fleet_battle', myTeamIdx: 0, team0: { name: 'A', tickets: 10 }, team1: { name: 'B', tickets: 20 }, maxTickets: 20 };
  assert.equal(sideColour('#ff5544'), '#ff5544');
  assert.equal(sideDot(true), null, "the minimap keeps the players' colours");
  const key = topBarKey(sf);
  setSfPref('safeMarkers', 1);
  const blue = c => parseInt(c.slice(5, 7), 16) > parseInt(c.slice(1, 3), 16),
    m = topBarModel(sf);
  for (const c of [sideColour('#5ef29a'), sideColour('#7dff9c'), m.left.color, m.bars[0].color, m.note.color]) assert(blue(c), `${c} for our side`);
  for (const c of [sideColour('#ff5544'), sideColour('#ff5a36'), m.right.color, m.bars[1].color, m.count.color]) assert(!blue(c), `${c} for the enemy`);
  assert.notEqual(topBarKey(sf), key, 'the bar is drawn again when the setting changes');
  assert.equal(sideColour('#ffd87a'), '#ffd87a', 'gold is neither side');
  setSfPref('safeMarkers', 0);
  const shape = enemy => {
    const did = [];
    radarMark(new Proxy({}, { get: (t, k) => (...a) => did.push(k) }), 0, 0, 4, enemy);
    return did.join();
  };
  assert.notEqual(shape(true), shape(false), 'friend and enemy differ in shape on the radar');
}
console.log('sf comfort ok');
