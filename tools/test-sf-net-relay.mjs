// Starfighter multiplayer with many pilots, some of them on the lobby relay (sfnet.js, net.js, lobby/src/index.js): a
// host battle and a full copy of it for every joined page, in one process, each page on its own link with a little
// latency. Checks and reports:
// - the relay's load: messages and bytes each relayed page and the host send through it, the largest message against
//   what the relay takes (MAX_FRAME), the relay's per-socket budgets (RELAY_BURST, RELAY_RATE) never run out, and
//   what a relayed pilot costs the lobby's free plan a day (requests, room time);
// - a join over the relay: how long each step takes, in battle time, against a join over a direct link;
// - squadmates on a joined page (MATE_NEAR): drawn where the host has them beside the pilot, while the pilot turns hard;
// - the relay's seat limit (RELAY_SEATS): one more relayed page than it takes is turned away.
// SF_PILOTS (default 16, the launch's 8 a side) sets the pilots, the host's among them; 32 is the 16 a side of a later
// goal: its seat limit is lifted for the run only. SF_KIND picks the mode (default bf2_fleet_battle), SF_SECONDS how
// long all pilots fly (default 40).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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

const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { preloadModels } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode, FACTION_FLEETS } = await import('../public/js/game/sfmode.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const { SfNet } = await import('../public/js/game/sfnet.js');
const { MATE_NEAR, RELAY_SEATS } = await import('../public/js/game/sfnetwire.js');
const { sfPilotsPerSide, SF_MAX_PILOTS, SF_NET_FORMAT } = await import('../public/js/game/sfmodes.js');
const { rosterForFaction } = await import('../public/js/game/sfstats.js');

// The relay's own limits, read from the lobby worker so this stays in step with it.
const worker = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '../lobby/src/index.js'), 'utf8');
const num = re => Function('return ' + worker.match(re)[1])();
const MAX_FRAME = num(/const MAX_FRAME = ([^;]+);/);
// (messages at once and a second for an admitted sender: lobby/src/relay.js RelayBudget.accept)
const relay = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '../lobby/src/relay.js'), 'utf8');
const allowance = re => relay.match(re).slice(1).map(Number);
const [hostBurst, hostRate] = allowance(/role === 'host'\) sender\[kind\] = new Allowance\((\d+), (\d+)/),
  [joinBurst, joinRate] = allowance(/else sender\[kind\] = new Allowance\((\d+), (\d+)/);
const RELAY_BURST = { host: hostBurst, join: joinBurst },
  RELAY_RATE = { host: hostRate, join: joinRate };
// net.js: a message longer than PART goes in parts; each side pings the lobby every PING_EVERY ms
const netSrc = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '../public/js/net.js'), 'utf8');
const PART = +netSrc.match(/const PART = (\d+)/)[1],
  PING_EVERY = +netSrc.match(/const PING_EVERY = (\d+)/)[1];
// The lobby's free plan (Cloudflare Durable Objects, Workers Free): requests a day, an incoming WebSocket message
// counting as 1/20 of one (outgoing ones are free), and room time a day (128 MB a room while it is awake).
const FREE = { requests: 100000, perMessage: 1 / 20, gbs: 13000, roomGB: 0.128 };

const KIND = process.env.SF_KIND || 'bf2_fleet_battle',
  PILOTS = +(process.env.SF_PILOTS || 16),
  SECONDS = +(process.env.SF_SECONDS || 40);
const STEP = 1 / 30;
// one way, in seconds of battle time: a direct link, and the relay (one more hop, through the lobby)
const LAT = { direct: 0.04, relay: 0.09 };

const names = new Set(),
  seen = new Set();
for (const f of Object.values(FACTION_FLEETS))
  for (const key of [f.flagship, f.lightFrigate, f.heavyFrigate, f.escort, f.raider, f.convoy, ...f.aiFighters, ...f.aiBombers, ...f.roster.map(r => r.key)]) {
    const t = db.type(key);
    if (t) S.modelsForType(t, null, names, seen);
  }
await preloadModels([...names].filter(Boolean));
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });

// The relay's token bucket for one socket (lobby/src/index.js spend), in battle time.
class Bucket {
  constructor(role) {
    this.burst = RELAY_BURST[role];
    this.rate = RELAY_RATE[role];
    this.left = this.burst;
    this.at = 0;
    this.least = this.burst;
    this.refused = 0;
  }
  spend(t, cost = 1) {
    this.left = Math.min(this.burst, this.left + (t - this.at) * this.rate);
    this.at = t;
    if (this.left < cost) return !++this.refused;
    this.left -= cost;
    this.least = Math.min(this.least, this.left);
    return true;
  }
}

// Every page's link to the host. A relayed link's messages go as net.js sends them through the lobby: text, in PART
// pieces, each one a WebSocket message the lobby is paid for, counted against the sender's budget.
class Hub {
  constructor() {
    this.t = 0;
    this.queue = [];
    this.links = new Map();
    this.handlers = new Map();
    this.hostBucket = new Bucket('host');
    this.largest = { n: 0, what: '' };
  }
  link(peer, mode) {
    const L = { peer, mode, up: { n: 0, bytes: 0 }, down: { n: 0, bytes: 0 }, bucket: new Bucket('join'), kinds: {} };
    this.links.set(peer, L);
    return L;
  }
  session(id) {
    const hub = this,
      handlers = { message: [], bytes: [], join: [], leave: [], closed: [] };
    this.handlers.set(id, handlers);
    return {
      id,
      on(ev, fn) {
        handlers[ev].push(fn);
        return () => (handlers[ev] = handlers[ev].filter(f => f !== fn));
      },
      emit(ev, ...a) {
        for (const f of handlers[ev]) f(...a);
      },
      send(peer, msg) {
        hub.post(id, peer, msg);
      },
      sendFast(peer, msg) {
        hub.post(id, peer, msg, true);
      },
      sendBytes(peer, bytes, text) {
        const L = hub.links.get(id === 0 ? peer : id);
        if (L.mode !== 'direct' || bytes.byteLength > 15000) return this.send(peer, text());
        hub.carry(id, peer, L, { buf: bytes.slice().buffer, size: bytes.byteLength });
      },
      admit() {},
      kick(peer) {
        hub.kicked = (hub.kicked || new Set()).add(peer);
      },
      askPassword() {},
      linkMode(peer) {
        return hub.links.get(id === 0 ? peer : id)?.mode || 'direct';
      }
    };
  }
  post(from, to, msg) {
    const L = this.links.get(from === 0 ? to : from),
      text = JSON.stringify(msg);
    const k = msg.k + (msg.k === 'sf-b' ? '' : '');
    L.kinds[k] = (L.kinds[k] || 0) + 1;
    if (L.mode === 'relay') {
      // (as net.js Link.send and sendText, then NetSession.out)
      const parts = text.length <= PART ? [text] : Array.from({ length: Math.ceil(text.length / PART) }, (_, i) => JSON.stringify({ _part: 1, i, n: Math.ceil(text.length / PART), s: text.slice(i * PART, (i + 1) * PART) }));
      const bucket = from === 0 ? this.hostBucket : L.bucket;
      for (const p of parts) {
        const frame = JSON.stringify({ t: 'to', to, d: { m: p } }).length;
        if (frame > this.largest.n) this.largest = { n: frame, what: msg.k + (parts.length > 1 ? ' (a part)' : '') };
        if (frame > MAX_FRAME) (L.tooBig = (L.tooBig || 0) + 1), (L.lost = true);
        if (!bucket.spend(this.t)) L.lost = true;
        const dir = from === 0 ? L.down : L.up;
        dir.n++;
        dir.bytes += frame;
      }
    } else {
      const dir = from === 0 ? L.down : L.up;
      dir.n++;
      dir.bytes += text.length;
    }
    this.carry(from, to, L, { text });
  }
  carry(from, to, L, m) {
    if (m.buf) (from === 0 ? L.down : L.up).bytes += m.size;
    this.queue.push({ at: this.t + LAT[L.mode], to, from, ...m });
  }
  pump(t) {
    this.t = t;
    if (!this.queue.some(m => m.at <= t)) return;
    const due = this.queue.filter(m => m.at <= t);
    this.queue = this.queue.filter(m => m.at > t);
    for (const m of due) {
      const h = this.handlers.get(m.to);
      if (!h) continue;
      if (m.buf) for (const f of h.bytes) f(m.from, m.buf);
      else {
        const msg = JSON.parse(m.text);
        for (const f of h.message) f(m.from, msg);
      }
    }
  }
}

function world(map, fa, fb, host) {
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  w.modelOpts = { headless: true };
  w.artReady = () => true;
  w.fotgAI = true;
  w.onEvent = () => {};
  const t0 = w.addTeam(new S.Team(0, fa)),
    t1 = w.addTeam(new S.Team(1, fb));
  w.addPlayer(new S.Player(0, t0, { human: true, credits: 0, color: new THREE.Color(0x00aaff), name: 'Host' }));
  w.addPlayer(new S.Player(1, t1, { human: false, credits: 0, color: new THREE.Color(0xff4422), name: 'AI' }));
  w.starfighterMode = new StarfighterMode(w, KIND);
  if (host) w.starfighterMode.init();
  return w;
}

const mapsList = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n));
const map = KIND === 'bf2_fleet_battle' ? await loadMap(dynamicName('large', 7)) : await loadMap(mapsList.find(n => /_SPACE_PLANET_/.test(n) && /KUAT/.test(n)).split('\\').pop());

S.resetEntityIds();
seedSim(7);
const H = world(map, 'Rebel', 'Empire', true);
H.starfighterMode.beginLiveBattle();
const hub = new Hub();
const hostNet = new SfNet({ world: H, setup: { starfighterMode: KIND, players: [] }, message() {} }, { role: 'host', session: hub.session(0), now: () => hub.t * 1000 });
hostNet.start();
// (32 pilots: the seats a side the later goal of 16 a side would have, for this run)
const perSide = Math.ceil(PILOTS / 2);
if (perSide > sfPilotsPerSide(KIND)) {
  const sides = hostNet.sides.bind(hostNet);
  hostNet.sides = () => sides().map(s => ({ ...s, cap: perSide, full: s.pilots >= perSide }));
  console.log(`(seats lifted to ${perSide} a side for this run; the game has ${sfPilotsPerSide(KIND)}, SF_MAX_PILOTS ${SF_MAX_PILOTS})`);
}
let t = 0;
const step = () => {
  const a = performance.now();
  H.update(STEP);
  hostMs.push(performance.now() - a);
  hub.pump(t);
  for (const p of pages) {
    try {
      p.C.update(STEP);
    } catch (e) {
      errs.push(e);
    }
    p.each?.();
  }
  t += STEP;
};
// (squadmates are looked at while all pilots fly, not once the extra page below comes in: its copy of the battle is
// made in this same process, and a new world made beside the others is no part of what a real page sees)
let measuring = true;
const hostMs = [],
  errs = [],
  pages = [];
for (; t < 30; ) step();
hostMs.length = 0;

// The pages come in one after another, half a second apart: the first RELAY_SEATS on the relay, the rest direct.
const joiners = PILOTS - 1,
  relayed = Math.min(joiners, RELAY_SEATS);
function join(id, mode, team) {
  const L = hub.link(id, mode);
  const C = world(map, 'Rebel', 'Empire', false);
  const ui = { direct: null, ctl: null };
  const eye = { x: 0, y: 0, z: 0 };
  const game = { world: C, setup: { starfighterMode: KIND }, ui, renderer: { camera: { position: eye } }, message() {} };
  const session = hub.session(id);
  const net = new SfNet(game, { role: 'client', session, now: () => hub.t * 1000 });
  const p = { id, mode, L, C, ui, eye, net, session, at: { hello: t }, refused: null, mates: { n: 0, sum: 0, worst: 0 } };
  session.on('message', (from, m) => m.k === 'refuse' && (p.refused = m.why));
  hostNet.peerOf(id, 'Pilot ' + id);
  session.send(0, { k: 'hello', name: 'Pilot ' + id, fmt: SF_NET_FORMAT });
  session.send(0, { k: 'sf-side', team });
  hub.pump(t);
  net.start();
  C.onEvent = (k, d) => {
    if (k === 'sfPlayerSpawned' && d?.player?.peer === id && d.squad) {
      p.at.spawned ??= t;
      const lead = d.squad.fighters.find(f => !f.dead);
      const D = S.directState();
      D.battlefront = true;
      D.throttle = 1;
      d.squad.setOrder({ kind: 'idle' });
      d.squad.direct = D;
      ui.direct = d.squad;
      ui.ctl = D;
      lead.sfPiloted = true;
      C.setPossessed(d.player, lead.id);
    }
  };
  p.each = () => {
    if (net.ready) p.at.ready ??= t;
    const me = C.players.find(q => q.human && q.peer === id);
    if (me && net.ready && !p.at.asked) {
      p.at.seat = t;
      p.at.asked = t;
      const entry = rosterForFaction(me.team.factionName).find(r => !r.bp && !r.hero);
      C.starfighterMode.spawnPlayerSquadron(me, entry.key);
    }
    const sq = ui.direct;
    if (!sq || sq.dead) return;
    const lead = sq.fighters.find(f => C.possessedIds?.has?.(f.id) && !f.dead) || sq.fighters.find(f => f.id === [...C.possessedIds][0] && !f.dead);
    const hl = lead && H.units.find(x => x.id === lead.id && !x.dead);
    if (!lead || !hl || lead.hyper || hl.hyper) return;
    p.at.flying ??= t;
    Object.assign(eye, { x: lead.x, y: lead.y, z: lead.z || 0 });
    hl.invulnerable = true;
    // hard turns, one way then the other, and the guns in bursts
    const since = t - p.at.flying;
    ui.ctl.turn = Math.floor(since / 2.5) % 2 ? -1 : 1;
    ui.ctl.target = ui.ctl.spot = { x: lead.x + Math.cos(lead.heading) * 2000, y: lead.y + Math.sin(lead.heading) * 2000, z: lead.z, free: true, hitRadius: 0 };
    ui.ctl.firing = since % 3 < 1;
    // squadmates: beside the pilot here as the host has them beside the pilot's craft, when the host had them so
    // (the page shows the rest of the battle its delay and the link behind)
    if (measuring && since > 3 && Math.round(since * 30) % 6 === 0) {
      const lag = net.delay + LAT[mode];
      const then = past.at(t - lag);
      if (!then) return;
      for (const m of sq.fighters) {
        if (m === lead || m.dead || m.hyper) continue;
        const hm = then.get(m.id),
          hlead = then.get(lead.id);
        if (!hm || !hlead) continue;
        const dh = [hm[0] - hlead[0], hm[1] - hlead[1], hm[2] - hlead[2]];
        if (Math.hypot(...dh) > MATE_NEAR) continue;
        const dc = [m.x - lead.x, m.y - lead.y, (m.z || 0) - (lead.z || 0)];
        const e = Math.hypot(dc[0] - dh[0], dc[1] - dh[1], dc[2] - dh[2]);
        p.mates.n++;
        p.mates.sum += e;
        if (e > p.mates.worst) p.mates.at = { pilot: id, mate: m.id, t: +t.toFixed(2), since: +since.toFixed(2), off: Math.round(e), host: Math.round(Math.hypot(...dh)), page: Math.round(Math.hypot(...dc)), mateNow: (() => { const h = H.units.find(x => x.id === m.id); return h ? { dead: !!h.dead, hyper: !!h.hyper, d: Math.round(Math.hypot(h.x - m.x, h.y - m.y, (h.z || 0) - (m.z || 0))) } : 'gone'; })(), shift: net.mateShift ? net.mateShift.map?.(v => Math.round(v)) ?? Object.values(net.mateShift).map(v => Math.round(+v || 0)) : null };
        p.mates.worst = Math.max(p.mates.worst, e);
        p.mates.speed = Math.max(p.mates.speed || 0, lead.speed || 0);
      }
    }
  };
  pages.push(p);
  return p;
}
// where the host had every craft, step by step, for the squadmate check
const past = {
  list: [],
  note() {
    const m = new Map();
    for (const u of H.units) if (u.isFighter && !u.dead) m.set(u.id, [u.x, u.y, u.z || 0]);
    this.list.push([t, m]);
    if (this.list.length > 60) this.list.shift();
  },
  at(when) {
    let best = null;
    for (const [at, m] of this.list) if (!best || Math.abs(at - when) < Math.abs(best[0] - when)) best = [at, m];
    return best && Math.abs(best[0] - when) < STEP * 1.5 ? best[1] : null;
  }
};
for (let i = 1; i <= joiners; i++) {
  join(i, i <= relayed ? 'relay' : 'direct', i % 2);
  for (const end = t + 0.5; t < end; ) {
    past.note();
    step();
  }
}
// everyone in and flying, then measured
for (const end = t + 12; t < end && pages.some(p => p.at.flying === undefined); ) {
  past.note();
  step();
}
for (const p of pages) (p.from = { up: { ...p.L.up }, down: { ...p.L.down } }), (p.kinds0 = { ...p.L.kinds });
const hostFrom = { n: hostMs.length };
const t0 = t;
for (const end = t + SECONDS; t < end; ) {
  past.note();
  step();
}
const secs = t - t0;
if (errs.length) throw errs[0];

// --- one relayed page more than the relay's seats: turned away
let extra = null;
measuring = false;
if (process.env.SF_PROBE_WORLD) {
  // (a check of the note above: only a new world is made, nothing joins, and the squadmates are still looked at)
  measuring = true;
  world(map, 'Rebel', 'Empire', false);
  for (const end = t + 2; t < end; ) {
    past.note();
    step();
  }
} else if (relayed === RELAY_SEATS) {
  extra = join(PILOTS, 'relay', 0);
  for (const end = t + 2; t < end; ) step();
}

// --- the report
const fmt = v => v.toFixed(1);
const rows = pages.filter(p => p !== extra);
const rate = (p, d) => ({ n: (p.L[d].n - p.from[d].n) / secs, kb: (p.L[d].bytes - p.from[d].bytes) / 1024 / secs });
const R = rows.filter(p => p.mode === 'relay'),
  Dr = rows.filter(p => p.mode === 'direct');
const avg = (list, f) => list.reduce((a, p) => a + f(p), 0) / Math.max(1, list.length);
console.log(`${KIND}, ${PILOTS} pilots (${R.length} relayed, ${Dr.length} direct), ${fmt(secs)} s measured`);
for (const [label, list] of [['relayed', R], ['direct', Dr]]) {
  if (!list.length) continue;
  console.log(
    `  ${label} page: host to page ${fmt(avg(list, p => rate(p, 'down').n))} messages/s, ${fmt(avg(list, p => rate(p, 'down').kb))} KB/s; page to host ${fmt(avg(list, p => rate(p, 'up').n))} messages/s, ${fmt(avg(list, p => rate(p, 'up').kb))} KB/s`
  );
}
const hostUpKB = rows.reduce((a, p) => a + rate(p, 'down').kb, 0);
console.log(`  host sends ${fmt(hostUpKB)} KB/s in all; host step ${fmt(avg(hostMs.slice(hostFrom.n).map(v => ({ v })), x => x.v))} ms mean, ${fmt(Math.max(...hostMs.slice(hostFrom.n)))} ms worst`);
if (R.length) {
  const k = R[0];
  const kinds = Object.entries(k.L.kinds).map(([n, c]) => [n, (c - (k.kinds0[n] || 0)) / secs]).filter(([, v]) => v > 0.05);
  console.log(`  a relayed page's messages a second by kind: ${kinds.map(([n, v]) => n + ' ' + fmt(v)).join(', ')}`);
  // the lobby's free plan: messages into the lobby (both ways through it, and the pings), room time
  const inPerPilot = avg(R, p => rate(p, 'down').n + rate(p, 'up').n) + 2 / (PING_EVERY / 1000);
  const reqPerHour = inPerPilot * 3600 * FREE.perMessage;
  console.log(
    `  the relay: ${fmt(inPerPilot)} messages/s into the lobby a relayed pilot, ${Math.round(reqPerHour)} requests an hour; the free plan's ${FREE.requests} a day = ${fmt(FREE.requests / reqPerHour)} relayed pilot-hours a day; room time ${fmt(FREE.gbs / FREE.roomGB / 3600)} room-hours a day (a battle with a relayed pilot keeps its room awake)`
  );
  console.log(`  largest message through the lobby ${hub.largest.n} (${hub.largest.what}), the lobby takes ${MAX_FRAME}`);
  console.log(`  budgets: host's least left ${Math.round(hub.hostBucket.least)} of ${RELAY_BURST.host} (refused ${hub.hostBucket.refused}); a page's least ${Math.round(Math.min(...R.map(p => p.L.bucket.least)))} of ${RELAY_BURST.join}`);
}
// joins: battle time from hello to each step
const stepsOf = p => ({ ready: p.at.ready - p.at.hello, seat: p.at.seat - p.at.hello, spawned: p.at.spawned - p.at.hello, flying: p.at.flying - p.at.hello });
for (const [label, list] of [['relay', R], ['direct', Dr]]) {
  if (!list.length) continue;
  const s = list.map(stepsOf);
  const worst = k => Math.max(...s.map(x => x[k]));
  console.log(`  join over ${label} (worst of ${list.length}, s): roster ${fmt(worst('ready'))}, seat ${fmt(worst('seat'))}, craft ${fmt(worst('spawned'))}, flying ${fmt(worst('flying'))}`);
}
const mates = rows.filter(p => p.mates.n);
const mm = { n: mates.reduce((a, p) => a + p.mates.n, 0), sum: mates.reduce((a, p) => a + p.mates.sum, 0), worst: Math.max(0, ...mates.map(p => p.mates.worst)), speed: Math.max(0, ...mates.map(p => p.mates.speed)) };
for (const p of rows.filter(p => p.mates.worst > 120)) console.log('  squadmate far off:', JSON.stringify(p.mates.at));
console.log(`  squadmates near the pilot: off from the host's by ${fmt(mm.sum / Math.max(1, mm.n))} mean, ${fmt(mm.worst)} worst (${mm.n} looks; pilots up to ${Math.round(mm.speed)} a second)`);
if (extra) console.log(`  relayed page ${RELAY_SEATS + 1}: ${extra.refused ? 'turned away: ' + extra.refused : 'NOT turned away'}`);

// --- the checks
for (const p of rows) assert.ok(p.at.flying !== undefined, `pilot ${p.id} (${p.mode}) got a craft and flew it`);
for (const p of R) assert.ok(!p.L.lost, `pilot ${p.id}: nothing through the relay was too big for it or over its budget (${p.L.tooBig || 0} too big)`);
assert.equal(hub.hostBucket.refused, 0, "the host's relay budget never ran out");
assert.ok(hub.largest.n <= MAX_FRAME, `every message through the relay fits it (${hub.largest.n} of ${MAX_FRAME})`);
for (const p of R) assert.ok(rate(p, 'up').n < RELAY_RATE.join * 0.5, `a relayed page sends well under its budget (${fmt(rate(p, 'up').n)} of ${RELAY_RATE.join}/s)`);
assert.ok(avg(R, p => rate(p, 'down').n) * R.length < RELAY_RATE.host * 0.75, `the host's relayed messages stay well under its budget (${fmt(avg(R, p => rate(p, 'down').n) * R.length)} of ${RELAY_RATE.host}/s)`);
// a join over the relay takes no more than the relay's extra latency longer than a direct one, a few round trips of it
if (R.length && Dr.length) {
  const slow = Math.max(...R.map(p => stepsOf(p).flying)) - Math.max(...Dr.map(p => stepsOf(p).flying));
  assert.ok(slow < 1.5, `a join over the relay is not much slower than a direct one (${fmt(slow)} s longer to fly)`);
}
for (const p of rows) assert.ok(stepsOf(p).ready < 3, `pilot ${p.id} (${p.mode}) has the battle within 3 s of asking (${fmt(stepsOf(p).ready)})`);
assert.ok(mm.n > 50, `squadmates were looked at (${mm.n})`);
assert.ok(mm.sum / mm.n < 25 && mm.worst < 120, `squadmates fly beside the pilot as on the host (mean ${fmt(mm.sum / mm.n)}, worst ${fmt(mm.worst)})`);
if (extra) assert.ok(extra.refused, `a relayed page past the relay's ${RELAY_SEATS} seats is turned away`);
console.log('test-sf-net-relay: ok');
// (the battles' timers would keep the process alive)
process.exit(0);
