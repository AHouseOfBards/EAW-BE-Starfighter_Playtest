// A hosted Starfighter battle on a thread of its own (public/js/game/sfbattlehost.js, sfroomline.js), in one process: the
// host's page and a pilot who joins in the middle, over the room the host's page holds. Both see the same ships, both fly
// and hit, both read a chat line, the password and the game's version are asked on the page, a pilot who leaves gives
// the seat back, and the battle goes on without a word from the host's page.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { openGame } from './megfs.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => fs.existsSync(p));
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found (set SWR_GAME)');
const archive = openGame(GAME_DIR, []);
globalThis.fetch = async input => {
  const p = String(input);
  if (p.startsWith('api/find?q=')) {
    const re = new RegExp(decodeURIComponent(p.slice(11)), 'i');
    return new Response(JSON.stringify([...archive.index.keys()].filter(n => re.test(n))));
  }
  const key = archive.resolve(decodeURIComponent(p.replace(/^asset\//, '').split('?')[0])),
    data = key && archive.read(key);
  return new Response(data ? new Uint8Array(data) : null, { status: data ? 200 : 404 });
};
globalThis.location ||= { search: '', href: 'http://localhost/' };

const THREE = await import('../public/vendor/three/build/three.module.js');
const { loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const S = await import('../public/js/game/sim.js');
const { StarfighterMode } = await import('../public/js/game/sfmode.js');
const { rosterForFaction } = await import('../public/js/game/sfstats.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const { battleSnapshot } = await import('../public/js/game/spaceprobe.js');
const { BattleHost, buildBattle } = await import('../public/js/game/sfbattlehost.js');
const { wantsThread } = await import('../public/js/game/sfbattlelink.js');
const { HOST_PEER, PAGE_PEER, PORT_LINK, PortSession, THREAD_PEER } = await import('../public/js/game/sfport.js');
const { RoomRelay, RoomSession } = await import('../public/js/game/sfroomline.js');
const { SF_NET_FORMAT } = await import('../public/js/game/sfmodes.js');
const { SfNet } = await import('../public/js/game/sfnet.js');

const players = [{ human: true }, { human: true }, { human: false }];
assert.equal(wantsThread({ starfighterMode: 'flash_action', sfNet: { role: 'host' }, players }), true);
assert.equal(wantsThread({ starfighterMode: 'flash_action', sfNet: { role: 'client' }, players }), false);

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const STEP = 1 / 30,
  FACTIONS = ['Rebel', 'Empire'],
  GUEST = 3;
const heard = async () => {
  for (let k = 0; k < 4; k++) await new Promise(r => setImmediate(r));
};

class Wire {
  handlers = {};
  on(kind, f) {
    (this.handlers[kind] ||= []).push(f);
    return () => (this.handlers[kind] = this.handlers[kind].filter(x => x !== f));
  }
  emit(kind, ...a) {
    for (const f of this.handlers[kind] || []) f(...a);
  }
}
// the guest's end of the connection, and the host's (a NetSession: what crosses it is text or bytes)
const guest = Object.assign(new Wire(), {
  id: GUEST,
  send: (to, m) => queueMicrotask(() => room.emit('message', GUEST, JSON.parse(JSON.stringify(m)))),
  linkMode: () => mode
});
let mode = 'direct',
  kicked = 0,
  admitted = 0,
  asText = 0;
const listed = [];
const room = Object.assign(new Wire(), {
  links: new Map(),
  send: (to, m) => to === GUEST && guest.emit('message', 0, JSON.parse(JSON.stringify(m))),
  sendFast(to, m) {
    this.send(to, m);
  },
  sendBytes(to, bytes, text) {
    assert.ok(bytes.byteLength <= 16384, 'a packet the fast channel takes');
    if (Math.random() < 0.05) this.send(to, (asText++, text()));
    else guest.emit('bytes', 0, bytes.slice().buffer);
  },
  linkMode: () => mode,
  passwordAccepted: (from, m) => m.password === 'red',
  kick: () => kicked++,
  admit: () => admitted++,
  setListing: m => listed.push(m)
});

function makePage(setup, map, rows, mine) {
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, skirmish: true, fog: false });
  const teams = FACTIONS.map((f, i) => w.addTeam(new S.Team(i, f)));
  for (const r of rows) {
    const p = w.addPlayer(new S.Player(r.id, teams[r.team], { human: r.human, color: new THREE.Color(r.color ?? 1), name: r.name }));
    if (r.peer !== null && r.peer !== undefined) p.peer = r.peer;
  }
  const me = (w.viewer = w.players.find(p => p.peer === mine));
  w.starfighterMode = new StarfighterMode(w, setup.starfighterMode, setup.sfOptions);
  const ui = { direct: null, ctl: null },
    eye = { x: 0, y: 0, z: 0 },
    lines = [],
    page = { world: w, map, setup, human: me, ui, lines, renderer: { camera: { position: eye } }, message() {}, chatLine: (p, text) => lines.push(p.name + ': ' + text) };
  const pilot = { page, w, me, ui, eye, spawned: 0, hits: 0, flown: 0 };
  w.onEvent = (k, d) => {
    if (k === 'sbfHit') pilot.hits++;
    if (k !== 'sfPlayerSpawned' || d?.player !== me || !d.squad) return;
    pilot.spawned++;
    const lead = d.squad.fighters.find(f => !f.dead),
      D = S.directState();
    Object.assign(D, { battlefront: true, throttle: 1 });
    d.squad.setOrder({ kind: 'idle' });
    d.squad.direct = D;
    ui.direct = d.squad;
    ui.ctl = D;
    lead.sfPiloted = true;
    w.setPossessed(me, lead.id);
  };
  return pilot;
}

// (a Fleet Battle, and then in a process of its own the raid on a ground base of the land map LAND)
const LAND = process.env.LAND || '',
  [map, mapT] = [await loadMap(LAND || dynamicName('large', 7)), LAND && (await loadMap(LAND))],
  setup = {
    starfighterMode: LAND ? 'deep_strike' : 'bf2_fleet_battle',
    teamFactions: FACTIONS,
    seed: 7,
    mapFile: map.file,
    players: [
      { human: true, team: 0, peer: 0, name: 'Host' },
      { human: false, team: 1 }
    ],
    sfOptions: LAND ? { variant: 'ground', attackerTeam: 0, landMap: LAND } : { variant: 'capital' },
    sfNet: { role: 'host', me: 0, name: 'Host', session: room, version: 9, listing: { name: 'A battle' } }
  };
if (LAND) await (await import('../public/js/game/sflandraid.js')).layRaid(map, setup);
const host = makePage(setup, map, [{ id: 0, team: 0, human: true, peer: 0, name: 'Host' }, { id: 1, team: 1, human: false, name: 'Bot 1' }], 0);

// ---- the thread, as sfbattlelink.js and sfbattleworker.js make it ----
const line = new MessageChannel(),
  roomLine = new MessageChannel();
const m = structuredClone({ ...battleSnapshot(host.page, {}, new Map()), seed: 7, room: { cfg: { listing: setup.sfNet.listing }, peers: { 0: 0 } } });
const relay = new RoomRelay(roomLine.port1, setup.sfNet);
const battle = await buildBattle(m, mapT || map),
  H = battle.world,
  session = new RoomSession(roomLine.port2, HOST_PEER);
const said = [];
battle.game.message = text => said.push(text);
await session.opened;
const thread = new BattleHost(battle, new PortSession(line.port2, THREAD_PEER, HOST_PEER), {}, { ...m.room.cfg, session });
let now = 0;
host.net = new SfNet(host.page, { role: 'client', me: HOST_PEER, session: new PortSession(line.port1, PAGE_PEER), link: PORT_LINK, now: () => now });
host.page.sfNet = host.net;
host.net.start();
await heard();
assert.ok(host.net.ready, "the host's page has the battle before its first step");
assert.equal(host.net.me, host.me.id);
assert.ok(listed.at(-1)?.started && listed.at(-1).name === 'A battle', 'the game list hears that it has started');

const pilots = [host],
  live = w => [...w.units, ...w.squads].filter(e => !e.dead).map(e => e.id).sort((a, b) => a - b);
const step = async () => {
  now += STEP * 1000;
  thread.step();
  await heard();
  for (const p of pilots) p.w.update(STEP);
  await heard();
};
// a pilot flies on, and shoots at an enemy held in front of them
function fly(p) {
  const lead = p.ui.direct?.fighters.find(f => !f.dead),
    hl = lead && H.units.find(u => u.id === lead.id);
  if (!lead || !hl || lead.hyper || hl.hyper) return;
  Object.assign(p.eye, { x: lead.x, y: lead.y, z: lead.z });
  hl.invulnerable = true;
  if (++p.flown < 30) return;
  p.mark = p.mark && !p.mark.dead ? p.mark : H.units.find(u => u.isFighter && !u.dead && !u.hyper && u.player.team.id !== p.me.team.id && !u.invulnerable && !pilots.some(o => o.mark === u));
  if (!p.mark) return;
  Object.assign(p.mark, { x: hl.x + Math.cos(hl.heading) * 400, y: hl.y + Math.sin(hl.heading) * 400, z: hl.z, spawnProtectUntil: 0 });
  p.ui.ctl.target = p.ui.ctl.spot = { x: lead.x + Math.cos(lead.heading) * 400, y: lead.y + Math.sin(lead.heading) * 400, z: lead.z, free: true, hitRadius: 0 };
  p.ui.ctl.firing = Math.floor(H.time) % 3 < 2;
}
const pick = p => p.w.starfighterMode.spawnPlayerSquadron(p.me, rosterForFaction(p.me.team.factionName).filter(r => !r.bp)[1].key);

pick(host);
for (let k = 0; k < 12 * 30; k++) {
  await step();
  fly(host);
}
assert.equal(thread.net.held, undefined, 'the line to the page has no say in the countdown');

// ---- a pilot joins ----
const answers = [];
const offAnswers = guest.on('message', (from, a) => answers.push(a));
room.links.set(GUEST, {});
room.emit('join', GUEST, 'Guest');
const hello = { k: 'hello', name: 'Guest', version: 9, fmt: SF_NET_FORMAT, password: 'red' };
guest.send(0, { ...hello, version: 8 });
await heard();
assert.equal(answers.at(-1).k, 'refuse', 'another version is turned away');
guest.send(0, { ...hello, password: 'blue' });
await heard();
assert.equal(answers.length, 1, 'the wrong password never reaches the battle');
await step();
guest.send(0, hello);
await heard();
assert.equal(answers.at(-1).k, 'sf-sides');
assert.equal(admitted, 1);
// (the AI pilot whose seat it is has a squadron out, on every page)
const before = thread.net.freeSeat(H.starfighterMode.teams[1]),
  out = H.squads.find(q => !q.dead && !q.player.human && q.player.team === before.team && host.w.squads.some(h => h.id === q.id));
assert.ok(out, 'a squadron to hand over');
for (const w of [H, host.w]) {
  const q = w.squads.find(x => x.id === out.id);
  for (const o of [q, ...q.fighters]) o.player = w.players.find(p => p.id === before.id);
}
guest.send(0, { k: 'sf-side', team: 1 });
await heard();
const start = answers.at(-1);
assert.ok(start.k === 'start' && start.setup.seed === 7 && !start.setup.sfNet);
offAnswers();
const other = makePage(start.setup, map, start.setup.sfNetPlayers, GUEST);
other.net = new SfNet(other.page, { role: 'client', me: GUEST, session: guest, now: () => now });
other.net.start();
await heard();
assert.ok(other.net.ready && other.net.me === other.me.id, 'the pilot who joined has the battle');
assert.ok(said.some(t => t.startsWith('Guest joined')), 'and the host is told');
assert.deepEqual(live(other.w), live(H));
for (let k = 0; k < 3; k++) await step();
for (const w of [host.w, other.w]) assert.equal(w.squads.find(q => q.id === out.id)?.player.id, out.player.id, 'every page knows whose the squadron is now');
pilots.push(other);
pick(other);
let worst = 0;
for (let k = 0; k < 45 * 30; k++) {
  if (k === 20 * 30) {
    mode = 'relay';
    room.emit('link', GUEST, 'relay');
  }
  await step();
  pilots.forEach(fly);
  const lead = other.ui.direct?.fighters.find(f => !f.dead),
    hl = lead && other.flown > 10 && H.units.find(u => u.id === lead.id);
  if (hl) worst = Math.max(worst, Math.hypot(hl.x - lead.x, hl.y - lead.y) - 4 * STEP * lead.speed);
}
for (const [who, p] of [['the host', host], ['the guest', other]]) {
  assert.equal(p.spawned, 1, `${who} came in`);
  assert.ok(p.flown > 300, `${who} flew (${p.flown} steps)`);
  assert.ok(p.hits > 0, `${who} is told of their hits`);
  const missing = live(H).filter(id => !live(p.w).includes(id));
  assert.ok(missing.length <= 2, `${who}'s page keeps up (missing ${missing})`);
}
assert.ok(worst < 40, `the guest's craft is where they fly it (${worst.toFixed(1)})`);
assert.ok(host.net.delay < 0.1 && asText > 0, `the host's page is close behind (${host.net.delay})`);
assert.equal(session.linkMode(GUEST), 'relay');
assert.equal(host.w.players.find(p => p.peer === GUEST)?.name, 'Guest', "and knows who is there (the scoreboard's next battle seats them)");

// ---- chat, both ways ----
host.net.say('Form up');
await heard();
other.net.say('Copy that');
await heard();
for (const p of pilots) assert.deepEqual(p.page.lines, ['Host: Form up', 'Guest: Copy that']);

// ---- the pilot leaves ----
const seat = H.players.find(p => p.peer === GUEST);
room.links.delete(GUEST);
room.emit('leave', GUEST);
await heard();
pilots.pop();
for (let k = 0; k < 30; k++) await step();
assert.equal(seat.human, false, 'an AI pilot has the seat again');
assert.ok(said.some(t => t.startsWith('Guest left')));

const report = thread.report();
relay.close();
assert.equal(room.handlers.message.length, 0, 'the room is the page\'s again');
console.log(`hosted: ${live(H).length} live, host flew ${host.flown} steps and hit ${host.hits} times, guest ${other.flown} and ${other.hits} (worst ${worst.toFixed(1)} off), ${asText} packets as text, delays ${host.net.delay.toFixed(3)} and ${other.net.delay.toFixed(3)} s, step ${report.step.toFixed(1)} ms (${report.net.toFixed(1)} of it the links)`);
console.log('sf thread hosted ok');
if (!LAND) execFileSync(process.execPath, process.argv.slice(1), { env: { ...process.env, LAND: '_MP_LAND_KESSEL.TED' }, stdio: 'inherit' });
process.exit(0);
