// Hosting from the set-up screen (public/js/game/sfhostgame.js) with a stand-in for the lobby's connection: who is let in
// before the battle, what the battle is started with, and what is left behind after Back or a lost connection.
import assert from 'node:assert/strict';

const store = new Map([['swr.mpname', 'Ada']]);
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
globalThis.location = new URL('http://localhost/play.html');
const { NetSession } = await import('../public/js/net.js');
const { SF_NET_FORMAT } = await import('../public/js/game/sfmodes.js');
const { HostGame, hostBattle } = await import('../public/js/game/sfhostgame.js');
const { browserMath, parseJoinCode } = await import('../public/js/game/multiplayer.js');

let fail = false;
const did = [];
Object.assign(NetSession.prototype, {
  async connect(id, o) {
    if (fail) throw Error('could not connect');
    did.push(['connect', id, o.host, o.gated]);
    this.id = 0;
  },
  send: (to, m) => did.push(['send', to, m.k]),
  admit: p => did.push(['admit', p]),
  kick: p => did.push(['kick', p]),
  close: () => did.push(['close'])
});
const launched = [];
const make = () => new HostGame({ version: 'v1', launch: s => launched.push(s) });
const setup = { mode: 'space', mapFile: 'A.TED', starfighterMode: 'flash_action', teamFactions: ['REBEL', 'EMPIRE'], players: [{ human: true, team: 0, color: 'a', auto: false }, { human: false, team: 1, difficulty: 'hard', color: 'b', auto: false }] };

let h = make(),
  said = [];
h.say = t => said.push(t);
assert.equal(h.name, 'Ada', 'the name used before');
assert.equal(parseJoinCode(h.link), h.id, 'the link carries the code');
assert.match(h.link, /[?&]sf(&|$)/, "and opens Starfighter Command's list");
await Promise.all([h.open(), h.open()]);
assert.deepEqual(did.splice(0), [['connect', h.id, true, true]], 'opened once, and closed to strangers');

// Who uses the code early waits; another build is turned away; behind a password nobody is let in yet.
const hello = { k: 'hello', name: 'Bo', version: 'v1', data: h.data, math: browserMath(), fmt: SF_NET_FORMAT };
h.net.emit('message', 5, hello);
h.net.emit('message', 6, { ...hello, version: 'v0' });
h.password = 'x';
h.net.emit('message', 7, hello);
h.password = '';
assert.deepEqual(did.splice(0), [['admit', 5], ['send', 6, 'refuse']]);

h.name = '  Ada L ';
const net = h.net;
assert.equal(await h.start(setup), true);
const b = launched.pop();
assert.deepEqual(b.players, [{ human: true, team: 0, color: 'a', auto: false, peer: 0, name: 'Ada L' }, setup.players[1]]);
assert.deepEqual([b.type, b.spaceWorker, b.sfNet.role, b.sfNet.session === net, b.sfNet.me], ['flash_action', false, 'host', true, 0]);
assert.deepEqual([b.sfNet.listing.name, b.sfNet.listing.host, b.sfNet.listing.mode, b.sfNet.listing.ai, b.sfNet.listing.locked], ["Ada L's battle", 'Ada L', 'flash_action', 'hard', false]);
assert.ok(Number.isInteger(b.seed));
assert.equal(store.get('swr.mpname'), 'Ada L');
net.emit('message', 8, hello);
h.close();
assert.deepEqual(did.splice(0).filter(x => x[0] !== 'kick'), [], 'the battle has the connection now: the screen neither answers on it nor closes it');
assert.equal(setup.players[0].peer, undefined, "the solo set-up is not written to");
assert.equal(hostBattle(setup, 'Z', 3).seed, 3);

// No connection: said, and Start tries again. Back while it connects closes it.
fail = true;
h = make();
h.say = t => said.push(t);
assert.equal(await h.start(setup), false);
assert.equal(said.at(-1), 'No connection to the lobby');
fail = false;
assert.equal(await h.start(setup), true);
h = make();
const opening = h.open();
h.close();
assert.equal(await opening, false);
assert.ok(!h.net);
did.length = 0;

// A connection lost on the screen is opened anew at Start.
h = make();
h.say = t => said.push(t);
await h.open();
h.net.emit('closed', 'x');
assert.deepEqual([h.net, said.at(-1)], [null, 'Connection lost']);
assert.equal(await h.start(setup), true);
await new Promise(r => setTimeout(r, 400));
console.log('sf host game: ok');
process.exit(0);
