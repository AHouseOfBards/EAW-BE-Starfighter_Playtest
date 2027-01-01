// The flight HUD keeps parts that change only now and then: the top bar in a layer redrawn when topBarKey changes, and
// the stats row's measured widths (drawRow's memo). Checks that the key follows everything the bar shows and that a
// remembered row draws exactly what a measured one does.
import assert from 'node:assert/strict';
import { topBarKey } from '../public/js/game/sftopbar.js';
import { clearOf, clearOfPanel, edgeCover, keptOn, wordsUnder } from '../public/js/game/sfhud.js';
import { drawRow } from '../public/js/game/hudtext.js';

const fb = () => ({
  kind: 'bf2_fleet_battle',
  myTeamIdx: 0,
  team0: { name: 'Galactic Empire', tickets: 180 },
  team1: { name: 'Rebel Alliance', tickets: 161 },
  maxTickets: 200,
  matchTimeLeft: 612.3,
  bp: 340.6
});
const k0 = topBarKey(fb(), '');
assert.equal(topBarKey(fb(), ''), k0, 'the same state gives the same key');
assert.equal(topBarKey({ ...fb(), matchTimeLeft: 612.01 }, ''), k0, 'the clock within the same second keeps the key');
assert.equal(topBarKey({ ...fb(), bp: 340.9 }, ''), k0, 'BP within the same whole point keeps the key');
for (const [why, sf, under] of [
  ['the clock ticking', { ...fb(), matchTimeLeft: 611.2 }, ''],
  ['a ticket lost', { ...fb(), team1: { name: 'Rebel Alliance', tickets: 160 } }, ''],
  ['BP earned', { ...fb(), bp: 341 }, ''],
  ['the hero cost reached', { ...fb(), bp: 100000 }, ''],
  ['a side renamed', { ...fb(), team0: { name: 'Empire', tickets: 180 } }, ''],
  ['the clock gone', { ...fb(), matchTimeLeft: null }, ''],
  ['the clock turning red', { ...fb(), matchTimeLeft: 59.5 }, ''],
  ['a reward line', fb(), 'SQUADRON DESTROYED +50 BP'],
  ['the pilot on the other side', { ...fb(), myTeamIdx: 1 }, '']
])
  assert.notEqual(topBarKey(sf, under), k0, `the key changes with ${why}`);
const fa = m => ({ kind: 'flash_action', myTeamIdx: 0, attackerTeamIdx: 0, morale: m, phase: 'assault', nextStep: 'DESTROY THE STATION', phaseTimer: 40, bp: 0, team0: { name: 'A' }, team1: { name: 'B' } });
assert.notEqual(topBarKey(fa(10), ''), topBarKey(fa(12), ''), 'Flash Action: the shared bar moving changes the key');
const ds = (t, pct) => ({
  kind: 'deep_strike',
  myTeamIdx: 0,
  bp: 0,
  deepStrike: { attackerIdx: 0, tickets: t, maxTickets: 60, targetPct: pct, targetText: 'STAR DESTROYER 80%', clock: 300, objective: { atk: 'DESTROY IT', def: 'DEFEND IT' }, count: null }
});
assert.notEqual(topBarKey(ds(40, 80), ''), topBarKey(ds(40, 79), ''), 'Deep Strike: the target bar changes the key');
assert.notEqual(topBarKey(ds(40, 80), ''), topBarKey(ds(39, 80), ''), 'Deep Strike: the tickets change the key');

// A recording 2D context: text widths from the font size, every call kept.
const ctx = () => {
  const c = { font: '', fillStyle: '', textAlign: 'start', calls: [], measured: 0 };
  c.measureText = s => (c.measured++, { width: s.length * parseFloat(c.font.split(' ')[1]) * 0.6 });
  c.fillText = (s, x, y) => c.calls.push(['fillText', s, x, y, c.font, c.fillStyle, c.textAlign]);
  return c;
};
const items = spd => [
  { text: `SPD ${spd}`, widest: 'SPD 000', color: '#e4f5ff' },
  { text: 'THR 75%', widest: 'THR 100%', color: '#9dd4ee' },
  { text: 'BOOST 60%', widest: 'BOOST 100%', color: '#f2c96b' },
  { text: 'TRP 4', widest: 'TRP 00', color: '#ffd86b' }
];
const memo = { key: '' };
for (const spd of [142, 151, 98]) {
  const a = ctx(),
    b = ctx();
  drawRow(a, items(spd), 14, 83, 282, 11.5, 'mono');
  drawRow(b, items(spd), 14, 83, 282, 11.5, 'mono', 8, memo);
  assert.deepEqual(b.calls, a.calls, `a remembered row draws what a measured one does (speed ${spd})`);
  assert.equal(b.font, a.font, 'and leaves the same font set');
  if (spd !== 142) assert.equal(b.measured, 0, 'a remembered row is not measured again');
}
const narrow = ctx();
drawRow(narrow, items(142), 14, 83, 120, 11.5, 'mono', 8, memo);
assert(narrow.measured > 0, 'less space: measured again');
const plain = ctx();
drawRow(plain, items(142), 14, 83, 120, 11.5, 'mono');
assert.deepEqual(narrow.calls, plain.calls, 'and drawn smaller, as without the memo');
memo.key = '';
const reset = ctx();
drawRow(reset, items(142), 14, 83, 120, 11.5, 'mono', 8, memo);
assert(reset.measured > 0, 'an emptied memo (fonts loaded) measures again');

// A mark's words go under it while the crosshair is on them, and do not jump to and fro at the edge.
{
  const on = (x, y, was = false) => wordsUnder({ x, y }, 500, 400, 60, 1, was);
  assert.equal(on(500, 385), true, 'aimed just over a gun: under it');
  assert.equal(on(500, 440), false, 'aimed under the mark: above it');
  assert.equal(on(600, 385), false, 'aimed beside it: above it');
  assert.equal(on(500, 425), false, 'at the edge, words above stay above');
  assert.equal(on(500, 425, true), true, 'and words under it stay under');
}

// Looking aside, with the cabin's wall in the middle of the view, an arrow at the edge goes up to the window.
{
  const wall = (x, y) => y > 200;
  const [x, y] = clearOfPanel(wall, 500, 400, 40, 600, 40);
  assert.equal(x, 40);
  assert(y < 200 && y > 100, 'it is on the window, no higher than it has to be: ' + y);
  assert.deepEqual(clearOfPanel(() => true, 500, 400, 40, 600, 40), [40, 600], 'no window there: where it was');
}

// In the chase view an arrow at the edge stays off the minimap and the ship's card.
{
  const over = edgeCover(null, 200, { left: 800, top: 650 }, 800, 10);
  const [x, y] = clearOfPanel(over, 500, 400, 40, 700, 40);
  assert(!over(x, y) && x > 210, `moved in off the minimap: ${x}, ${y}`);
  const [a, b] = clearOfPanel(over, 500, 400, 960, 760, 40);
  assert(!over(a, b) && a < 960, `and off the card: ${a}, ${b}`);
  assert.deepEqual(clearOfPanel(over, 500, 400, 40, 300, 40), [40, 300], 'one above the minimap stays at the edge');
  assert.equal(edgeCover(null, 0, null, 800, 10), null, 'nothing to keep off with both away');
}

console.log('sf hud layers: ok');

// A mark's words stay on the screen, and a farther mark's move clear of a nearer one's.
{
  assert.equal(keptOn(40, 160, 3440), 84, 'at the left edge: moved in');
  assert.equal(keptOn(3430, 160, 3440), 3356, 'at the right edge: moved in');
  assert.equal(keptOn(900, 160, 3440), 900, 'clear of the edges: where it was');
  const near = { x: 100, y: 200, w: 90, h: 32 },
    at = y => ({ x: 110, y, w: 90, h: 28 });
  assert.deepEqual(clearOf(at(300), [near]), { y: 300, side: 0 }, 'clear: where it was');
  assert.deepEqual(clearOf(at(190), [near]), { y: 170, side: -1 }, 'mostly above it: over it');
  assert.deepEqual(clearOf(at(225), [near]), { y: 234, side: 1 }, 'mostly below it: under it');
  assert.equal(clearOf(at(215), [near], -1).side, -1, 'it keeps its side while they still meet');
  assert.equal(clearOf(at(238), [near], 1).y, 234, 'and until it is well clear');
  assert.deepEqual(clearOf(at(245), [near], 1), { y: 245, side: 0 }, 'then it is back');
  assert.deepEqual(clearOf(at(190), [near], 0, 180), { y: 234, side: 1 }, 'under it where over it is off the top');
  assert.equal(clearOf(at(190), [near, { x: 100, y: 150, w: 90, h: 32 }]).y, 120, 'past all that are in the way');
  // (the nearer mark's own brackets are under its words)
  const mark = { ...near, box: { x: 120, y: 240, w: 50, h: 50 } };
  assert.deepEqual(clearOf(at(225), [mark]), { y: 170, side: -1 }, 'not onto the nearer mark: over its words');
  assert.equal(clearOf(at(225), [mark], 1).side, -1, 'even from the side it had');
  assert.deepEqual(clearOf(at(225), [mark], 0, 180), { y: null, side: 0 }, 'neither side free: left out');
  assert.equal(clearOf(at(225), [near], 0, 0, y => y < 230).y, 170, 'not under the screen or onto a panel');
}
console.log('marks ok');

