// Pilot Stats' save (public/js/game/sfrecord.js): what a battle adds, bests by difficulty, one battle counted once, a
// tally from a broken host, and a save that is damaged, from another version, or cannot be written. No game data needed.
import assert from 'node:assert/strict';

class Store {
  constructor() {
    Object.defineProperty(this, 'room', { enumerable: false, writable: true, value: Infinity });
  }
  getItem(k) {
    return Object.hasOwn(this, k) ? this[k] : null;
  }
  setItem(k, v) {
    const size = Object.keys(this).reduce((n, x) => n + (x === k ? 0 : this[x].length), 0) + String(v).length;
    if (size > this.room) throw new Error('QuotaExceededError');
    this[k] = String(v);
  }
  removeItem(k) {
    delete this[k];
  }
}
let store = (globalThis.localStorage = new Store());
const R = await import('../public/js/game/sfrecord.js');
const fresh = () => {
  store = globalThis.localStorage = new Store();
  R.resetStats();
};

const tally = (fighter, more = {}) => ({ kills: { fighter }, deaths: { craft: 1, crash: 1 }, assists: 3, streak: Math.ceil(fighter / 2), craft: { X: { time: 60, kills: fighter, deaths: 2, shots: 100, hits: 25, damage: 500 } }, ...more });
const facts = (id, more = {}) => ({ id, mode: 'flash_action', difficulty: 'easy', game: 'base', gameName: 'Empire at War', side: 'EMPIRE', result: 'win', at: 1000, names: { X: 'X-Wing' }, ...more });

// --- a battle's numbers, summed and kept apart
{
  const d = R.emptyStats();
  assert.deepEqual(R.addBattle(d, facts('a'), tally(10)).record, [], 'a first battle is no record');
  assert.equal(R.addBattle(d, facts('a'), tally(10)), null, 'the same battle is not counted twice');
  R.addBattle(d, facts('b', { difficulty: 'hardcore', result: 'loss' }), tally(3));
  R.addBattle(d, facts('c', { difficulty: 'hardcore', mode: 'deep_strike', mp: true, result: 'none' }), tally(5));
  assert.deepEqual(R.addBattle(d, facts('e', { difficulty: 'hardcore', side: 'REBELLION' }), tally(4)).record, ['bestKills'], 'a record is against the same mode and difficulty, any side');
  const all = R.sumStats(d),
    easy = R.sumStats(d, { difficulty: 'easy' }),
    hard = R.sumStats(d, { difficulty: 'hardcore' });
  assert.deepEqual([all.battles, all.won, all.lost, all.left, all.kills, all.deaths], [4, 2, 1, 1, 22, 8], 'a battle left early is not a loss');
  assert.deepEqual([easy.kills, easy.bestKills, hard.kills, hard.bestKills], [10, 10, 12, 5], 'an Easy battle never counts as a Hardcore one');
  assert.equal(R.sumStats(d, { mp: true }).battles, 1);
  assert.equal(R.sumStats(d, { mp: false }).battles, 3);
  assert.equal(R.sumStats(d, { side: 'EMPIRE' }).battles, 3);
  assert.deepEqual([all.byKind.fighter, all.byDeath.craft, all.byDeath.crash, all.assists], [22, 4, 4, 12]);
  assert.equal(all.craft['base|X'].time, 240);
  assert.equal(d.names['base|X'], 'X-Wing');
  assert.equal(d.log[0].kills, 4);
  // (another mode is only another key)
  R.addBattle(d, facts('f', { mode: 'aces' }), tally(1));
  assert.equal(R.sumStats(d, { mode: 'aces' }).kills, 1);
  assert.deepEqual(R.statsIn(JSON.parse(JSON.stringify(d))), d, 'saved and read, it is the same');
  assert.deepEqual(R.statsFromFile(R.statsFile(d)), d, 'and through a file');
  for (const text of ['', 'hello', '[]', '{"a":1}']) assert.equal(R.statsFromFile(text), null);
}

// --- a pilot who leaves a multiplayer battle and comes back: one battle
{
  const d = R.emptyStats();
  R.addBattle(d, facts('a', { battle: 77, mp: true, result: 'none' }), tally(4));
  R.addBattle(d, facts('b', { battle: 77, mp: true, result: 'win' }), tally(2));
  R.addBattle(d, facts('c', { battle: 78, mp: true, result: 'none' }), tally(1));
  const s = R.sumStats(d);
  assert.deepEqual([s.battles, s.won, s.left, s.kills, d.log.length, d.log[1].kills], [2, 1, 1, 7, 2, 6]);
}

// --- Target Practice
{
  const d = R.emptyStats(),
    run = (id, easy, shots, hits) => R.addPractice(d, { id, at: 5 }, { kills: { easy, hardcore: 1 }, shots, hits, onTarget: 10, time: 40 });
  run('a', 4, 200, 50);
  assert.equal(run('a', 4, 200, 50), null);
  assert.deepEqual(run('b', 2, 20, 20).record, [], 'a few lucky shots are no best');
  assert.deepEqual(run('c', 8, 200, 80).record, ['bestKills', 'bestAccuracy']);
  assert.deepEqual([d.practice.runs, d.practice.kills.easy, d.practice.kills.hardcore, d.practice.bestKills, d.practice.bestAccuracy], [3, 14, 3, 9, 0.4]);
}

// --- a tally from another computer: nothing in it is taken as it is
{
  const d = R.emptyStats(),
    bad = JSON.parse('{"kills":{"fighter":"many","bomber":-5,"corvette":1e14,"frigate":2.4,"evil":9},"deaths":null,"streak":1e300,"people":true,"assists":[5],"craft":{"__proto__":{"time":9},"constructor":{"time":9},"<b>X</b>":{"time":3.6,"kills":"7","shots":10,"hits":900,"evil":4}},"evil":{"a":1}}');
  bad.kills.hero = NaN;
  for (let i = 0; i < 500; i++) bad.craft['c' + i] = { time: 1, shots: Infinity };
  const objects = Object.getOwnPropertyNames(Object.prototype).length;
  R.addBattle(d, facts('a'), bad);
  const r = d.rows['flash_action|easy|base|EMPIRE|solo'];
  assert.deepEqual(r.kills, { fighter: 0, bomber: 0, hero: 0, corvette: 10000, frigate: 2, transport: 0, capital: 0, ground: 0 });
  assert.deepEqual([r.bestStreak, r.people, r.assists, r.deaths.craft], [0, 0, 0, 0]);
  assert.deepEqual(r.craft.bXb, { time: 4, kills: 0, deaths: 0, shots: 10, hits: 10, fired: 0, struck: 0, damage: 0 });
  assert.ok(Object.keys(r.craft).length <= 80 && !Object.hasOwn(r.craft, 'constructor'));
  assert.ok(!JSON.stringify(d).includes('evil'));
  assert.equal(Object.getOwnPropertyNames(Object.prototype).length, objects);
  assert.equal({}.time, undefined);
  assert.equal(Object.time, undefined);
  for (const v of Object.values(R.sumStats(d))) assert.ok(typeof v === 'object' || Number.isInteger(v), 'whole numbers only');
  assert.deepEqual(R.statsIn(JSON.parse(JSON.stringify(d))), d, 'and it is a save that can be read');
  for (const t of [null, undefined, 5, 'x', [], {}]) assert.ok(R.addBattle(d, facts('t' + JSON.stringify(t)), t));
}

// --- saved in the browser, and read back
{
  fresh();
  assert.deepEqual(R.readStats(), R.emptyStats());
  const d = R.readStats();
  R.addBattle(d, facts('a'), tally(6));
  assert.ok(R.writeStats(d));
  assert.deepEqual(R.readStats(), d);
  R.addBattle(d, facts('b'), tally(1));
  R.writeStats(d);

  // a damaged save: the one before it, the damaged one kept aside, and the pilot told once
  for (const text of ['{"v":1,"rows":{"fla', 'null', '[]', '{"v":1}', '{"v":"1","rows":{}}']) {
    store[R.KEY] = text;
    assert.equal(R.sumStats(R.readStats()).battles, 1, 'the save before: ' + text);
    assert.equal(R.statsState(), 'damaged');
    assert.equal(store[R.KEY + '.damaged'], text);
    assert.ok(R.damagedNote() && !R.damagedNote(), 'said once');
  }
  const back = R.readStats();
  R.addBattle(back, facts('c'), tally(2));
  assert.ok(R.writeStats(back));
  assert.equal(R.statsState(), 'ok');
  assert.equal(R.sumStats(R.readStats()).battles, 2);
  store[R.KEY] = store[R.KEY + '.last'] = 'x';
  assert.equal(R.sumStats(R.readStats()).battles, 0, 'both damaged: none');

  // some of it damaged: the rest is used
  const mixed = JSON.parse(JSON.stringify(back)),
    key = Object.keys(mixed.rows)[0];
  mixed.rows[key].kills = 'x';
  mixed.rows.nonsense = { battles: 5 };
  mixed.log = [null, 4, { row: key }];
  store[R.KEY] = JSON.stringify(mixed);
  const got = R.readStats();
  assert.deepEqual([R.sumStats(got).battles, R.sumStats(got).kills, got.log.length], [2, 0, 0]);

  // an older save, without what was added since
  store[R.KEY] = JSON.stringify({ v: 1, rows: { [key]: { battles: 3, won: 2 } } });
  const old = R.readStats();
  assert.deepEqual([R.sumStats(old).battles, R.sumStats(old).assists, old.practice.runs, old.ids.length], [3, 0, 0, 0]);
  R.addBattle(old, facts('z'), tally(1));
  R.writeStats(old);
  assert.equal(R.sumStats(R.readStats()).battles, 4);

  store.other = 'mine';
  R.resetStats();
  assert.deepEqual(Object.keys(store), ['other'], 'a reset leaves only what is not ours');
}

// --- a save from a later version is left as it is
{
  fresh();
  const later = JSON.stringify({ v: R.STATS_VERSION + 1, rows: {}, news: 1 });
  store[R.KEY] = later;
  const d = R.readStats();
  assert.equal(R.statsState(), 'newer');
  R.addBattle(d, facts('a'), tally(1));
  assert.equal(R.writeStats(d), false);
  assert.equal(store[R.KEY], later);
  assert.equal(R.statsFromFile(later), null);
}

// --- no room, and a browser that keeps nothing
{
  fresh();
  const d = R.readStats();
  R.addBattle(d, facts('a'), tally(1));
  R.writeStats(d);
  const was = store[R.KEY];
  store.room = was.length + 10;
  const e = R.readStats();
  for (let i = 0; i < 5; i++) R.addBattle(e, facts('n' + i, { side: 'SIDE' + i }), tally(1));
  assert.equal(R.writeStats(e), false);
  assert.equal(R.statsState(), 'full');
  assert.equal(store[R.KEY], was, 'the save there was is whole');
  assert.equal(R.sumStats(R.readStats()).battles, 6, 'the page still has them all');
  store.room = Infinity;
  assert.ok(R.writeStats(R.readStats()), 'and saves them once there is room');
  assert.equal(R.sumStats(JSON.parse(store[R.KEY])).battles, 6);

  const refuse = () => {
    throw new Error('SecurityError');
  };
  for (const get of [refuse, () => undefined]) {
    fresh();
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, get });
    const m = R.readStats();
    R.addBattle(m, facts('a'), tally(1));
    assert.equal(R.writeStats(m), false);
    assert.equal(R.statsState(), 'blocked');
    assert.equal(R.sumStats(R.readStats()).battles, 1, 'kept while the page is up');
    R.resetStats();
    assert.equal(R.sumStats(R.readStats()).battles, 0);
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: store });
  }
}
console.log('sf record ok');
