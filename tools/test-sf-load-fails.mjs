// A battle that does not load (public/js/game/sfloadguard.js, sfalive.js), with no game installed: each kind of failure
// leaves the battle, keeps the screen it came from and a message for it, and tells the others of a host who fails; a slow
// but moving load is left alone; a missing or broken file of a map of ours is noticed.
import assert from 'node:assert/strict';

const store = new Map();
globalThis.sessionStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
const heard = {};
globalThis.addEventListener = (type, fn) => (heard[type] ||= new Set()).add(fn);
globalThis.removeEventListener = (type, fn) => heard[type]?.delete(fn);
const say = (type, e = {}) => [...(heard[type] || [])].forEach(fn => fn({ preventDefault() {}, stopImmediatePropagation() {}, stopPropagation() {}, ...e }));
globalThis.window = globalThis;
let open = [];
const element = () => {
  const el = { style: { setProperty() {} }, dataset: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, querySelectorAll: () => [], querySelector: q => ({ focus() {}, click: () => el.onclick({ target: { closest: () => ({ dataset: { do: /"(.*)"/.exec(q)[1] } }) } }) }), append() {}, appendChild() {}, focus() {}, addEventListener(t, fn) { el['on' + t] = fn; }, contains: () => true, remove() { open = open.filter(x => x !== el); } };
  return el;
};
globalThis.document = { hidden: false, body: { append: el => open.push(el) }, head: element(), documentElement: element(), addEventListener() {}, removeEventListener() {}, querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, createElement: element };
let buttons = null;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: '', getGamepads: () => (buttons ? [{ buttons }] : []) } });
globalThis.location = new URL('http://localhost/play.html');
console.error = () => {};
console.warn = () => {};

const { beat, checkFiles, fileError, fileTrouble } = await import('../public/js/game/sfalive.js');
const { cameFrom, failText, hostBefore, isWatched, takeAfter, watchLoad } = await import('../public/js/game/sfloadguard.js');
const { fetchBinary } = await import('../public/js/vfs.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- which battles, and where they came from
const free = { starfighterMode: 'free_flight', mapFile: '_MP_LAND_ENDOR.TED', sfOptions: { variant: 'ground', landMap: '_MP_LAND_ENDOR.TED', beta: 'ENDOR' } },
  solo = { starfighterMode: 'team_deathmatch', mapFile: '_MP_SPACE_KUAT.TED' };
assert(isWatched(free) && !isWatched({ mode: 'land' }) && !isWatched({ ...solo, attract: true }) && !isWatched({ ...solo, benchmark: 1 }), 'only a battle of ours');
assert.deepEqual([free, solo, { ...solo, sfNet: { role: 'host' } }, { ...solo, sfNet: { role: 'client' } }].map(cameFrom), ['free', 'setup', 'host', 'join']);

// ---- each failure
const session = () => {
  const on = {};
  return { on, sent: [], closed: 0, broadcast(m) { this.sent.push(m); }, close() { this.closed++; }, 
    ...{ on(ev, fn) { on[ev] = fn; return () => delete on[ev]; } }, say: (ev, ...a) => on[ev]?.(...a) };
};
async function load(setup, run, opts = {}) {
  let left = 0;
  const game = { setup, map: {}, ...opts.game };
  await Promise.race([watchLoad(game, () => run(game), () => left++, { stall: 300, tick: 20, ...opts }), (async () => { for (let i = 0; i < 800 && !left; i++) await sleep(10); })()]);
  await sleep(330);
  return { left, after: takeAfter(), game };
}
const never = () => new Promise(() => {});

let r = await load(free, async () => {});
assert.deepEqual([r.left, r.after, r.game.loadGuard], [0, null, null], 'one that loads is left alone');
assert(!heard.keydown?.size && !heard.error?.size && !open.length, 'nothing stays behind');

r = await load(free, async () => { throw new Error('boom'); });
assert.equal(r.left, 1);
assert.deepEqual([r.after.from, r.after.fail.kind, r.after.fail.map], ['free', 'error', 'Endor']);
assert(/_MP_LAND_ENDOR\.TED \| free_flight \| error \| boom/.test(r.after.fail.line), r.after.fail.line);
assert.equal(takeAfter(), null, 'the message is shown once');
r = await load(free, async () => { throw new Error('boom'); }, { game: { map: null } });
assert.equal(r.after.fail.kind, 'file', 'an error before the map is there is the map');
r = await load(free, async () => { throw fileError('gone'); });
assert.equal(r.after.fail.kind, 'file');
r = await load(solo, async g => { g.ended = true; throw new Error('its parts are gone'); });
assert.deepEqual([r.left, r.after], [0, null], 'a battle that was left says nothing');

// ---- standing still, and slow but moving
r = await load(solo, never);
assert.deepEqual([r.left, r.after.from, r.after.fail.kind], [1, 'setup', 'stall']);
r = await load(solo, async () => { for (let i = 0; i < 12; i++) await sleep(100), beat(); });
assert.deepEqual([r.left, r.after], [0, null], 'four times as long as it may stand still, but it moves');
document.hidden = true;
r = await load(solo, () => sleep(700));
assert.equal(r.left, 0, 'a hidden tab stands still');
document.hidden = false;
r = await load(solo, async () => { say('unhandledrejection', { reason: new Error('lost in a callback') }); await never(); });
assert(/lost in a callback/.test(r.after.fail.line));

// ---- the graphics device
r = await load(solo, async () => { store.set('swr-webgpu-dropped', '1'); store.set('swr-webgpu-loss-reason', 'device lost'); say('pagehide'); });
assert.equal(r.after.fail.kind, 'gpu');
assert(/device lost/.test(r.after.fail.line));
r = await load(solo, async () => { assert.equal(JSON.parse(store.get('sf-after-load')).fail.kind, 'crash', 'kept in case the browser ends the page'); say('pagehide'); assert.equal(store.size, 2, 'a page loaded again by its player has no message'); });
assert.equal(r.after, null, 'WebGL already before it loaded: no news');
store.clear();

// ---- leaving: Escape and B ask; No goes on, Yes leaves without a message
const click = what => open.at(-1).onclick({ target: { closest: () => ({ dataset: { do: what } }) } });
r = await load(free, async () => { await sleep(80); say('keydown', { code: 'Escape' }); assert.equal(open.length, 2, 'the hint and the question'); click('back'); await sleep(50); });
assert.deepEqual([r.left, r.after], [0, null]);
r = await load(free, async () => { say('keydown', { code: 'Escape' }); click('yes'); await sleep(400); });
assert.deepEqual([r.left, r.after], [1, { from: 'free', fail: null }]);
const pad = on => (buttons = [{}, { pressed: on }]);
pad(true);
r = await load(free, async () => { await sleep(200); assert.equal(open.length, 1, 'B still held from the menu asks nothing'); pad(false); await sleep(150); pad(true); await sleep(150); assert.equal(open.length, 2); pad(false); await sleep(150); pad(true); await sleep(150); assert.equal(open.length, 1, 'B is No'); pad(false); await sleep(150); pad(true); await sleep(150); click('yes'); await sleep(400); });
assert.equal(r.left, 1);
buttons = null;

// ---- online
let S = session();
r = await load({ ...solo, sfNet: { role: 'host', session: S, title: 'Kuat run', password: 'x' } }, async () => { throw new Error('boom'); });
assert.deepEqual([S.sent, S.closed, r.left, r.after.from], [[{ k: 'sf-end', why: 'host' }], 1, 1, 'host']);
assert.deepEqual([hostBefore(), hostBefore()], [{ title: 'Kuat run', password: 'x' }, {}], 'the set-up has its name again, once');
for (const [ev, args, kind] of [['closed', ['host left'], 'lost'], ['message', [0, { k: 'sf-end', why: 'host' }], 'host'], ['message', [0, { k: 'sf-end', why: 'lost' }], 'lost']]) {
  S = session();
  r = await load({ ...solo, sfNet: { role: 'client', session: S } }, async () => { S.say(ev, ...args); await never(); });
  assert.deepEqual([r.left, r.after.from, r.after.fail.kind, S.sent.length, S.closed], [1, 'join', kind, 0, 1]);
}
S = session();
r = await load({ ...solo, sfNet: { role: 'client', session: S } }, async () => { S.say('message', 3, { k: 'sf-end' }); });
assert.equal(r.left, 0, 'only the host ends it');
r = await load({ ...solo, sfNet: { role: 'client', session: S } }, async () => { throw new Error('boom'); });
assert.deepEqual([r.left, S.sent.length], [1, 0], 'the host plays on');

// ---- what is said
assert.deepEqual(failText({ kind: 'file', map: 'Endor' }, 'free'), { title: 'Endor did not load', text: 'A file of this map is missing or damaged.\nTry again, or pick another map.' });
assert.deepEqual(failText({ kind: 'lost', map: 'Kuat' }, 'join'), { title: 'Kuat did not load', text: 'The connection to the host was lost.\nJoin again, or pick another battle.' });
assert.equal(failText({ kind: 'error', map: 'Kuat' }, 'academy').title, 'The battle did not load');

// ---- files of our own maps: a missing one is noticed, one of the game's is not (a model may lack)
let answer = () => new Response(null, { status: 404 });
globalThis.fetch = async u => answer(String(u));
const read = async (...paths) => {
  await Promise.all(paths.map(p => fetchBinary(p).catch(() => null)));
  await sleep(0);
};
await load(free, async () => {
  await read('Data/Art/Models/X.ALO', 'Data/Art/Maps/../../../SFMAPS/ENDOR/TREE.TGA');
  assert.doesNotThrow(checkFiles);
  await read('Data/Art/Models/../../../SFMAPS/ENDOR/TREE.ALO');
  assert.throws(checkFiles, e => e.kind === 'file' && /TREE\.ALO/.test(e.message));
  fileTrouble('another');
  assert.throws(checkFiles, /TREE\.ALO/, 'the first cause is kept');
});
await load(free, async () => assert.doesNotThrow(checkFiles, 'the next battle starts clean'));
// (a list that is no list, and one cut short)
const { listedHere } = await import('../public/js/game/madelist.js');
answer = () => new Response(new Uint8Array(64));
await assert.rejects(listedHere('http://localhost/a/LIST.BIN', 'A.ALO'));
answer = () => new Response(Uint8Array.from([...Buffer.from('SFM2'), 9, 0, 0, 0, 200]));
await assert.rejects(listedHere('http://localhost/b/LIST.BIN', 'A.ALO'));
// (a remade map cut short: the game's own map does not stand in for it without a word)
const { setBeta } = await import('../public/js/game/sfbetamaps.js'),
  { remakeOf } = await import('../public/js/game/sfremake.js');
setBeta(free);
answer = u => (/MAP\.JSON/.test(u) ? new Response('{"types":[]}') : new Response(null, { status: 404 }));
await assert.rejects(remakeOf(free.mapFile, async () => ({ terrain: null })), e => e.kind === 'file' && /MAP\.TED/.test(e.message));
console.log('sf load fails: ok');
process.exit();
