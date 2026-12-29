// Host-authoritative starfighter netcode (public/js/game/sfnet.js): a host battle and a page's copy of it in one
// process, joined by an in-memory link with a little latency. The copy, joining a battle already being fought, gets
// every ship the host has (by the host's ids), follows them, loses them when the host does, shows the mode's state as
// the host's HUD does, and a pilot who takes a seat and flies is where they fly on the host. Also the traffic a page
// costs the host. (What is sent, and how it is read, is checked on stubs in test-sf-net-wire.)
// With a mod's Workshop ID (and SWR_WORKSHOP), only those three battles, between that mod's factions: the ones named
// after the ID, two at a time, or else its first ones. The page joins the second of each two.
import { HEAT, gunsLocked } from '../public/js/game/sfheat.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openGame } from './megfs.mjs';
import { modDirs } from './sf-mods.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => fs.existsSync(p));
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found (set SWR_GAME)');

const MOD = process.argv[2];
const archive = openGame(GAME_DIR, MOD ? modDirs(process.env.SWR_WORKSHOP, MOD) : []);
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
const { SfNet, encodeRef, pilotRows, sfNetLink, modeFlat } = await import('../public/js/game/sfnet.js');
// The mode's fields the copy keeps going itself between the host's news: its clocks.
const QUIET_MODE = new Set(['time', 'phaseTimer', 'eventTimer', 'preMatchTimer', 'cutsceneTimer', 'dsCourseAt']);
const { notePast, pastPlace, seenDelay, MAX_REWIND } = await import('../public/js/game/sfhits.js');
const { DS_POOLS } = await import('../public/js/game/sfdeepstrike.js');
const { sfSquadsPerSide, SF_NET_FORMAT } = await import('../public/js/game/sfmodes.js');
const { rosterForFaction, normalizeSquadStats } = await import('../public/js/game/sfstats.js');

const names = new Set(),
  seen = new Set();
for (const f of Object.values(FACTION_FLEETS))
  for (const key of [f.flagship, f.lightFrigate, f.heavyFrigate, f.escort, f.raider, f.convoy, ...f.aiFighters, ...f.aiBombers, ...f.roster.map(r => r.key)]) {
    const t = db.type(key);
    if (t) S.modelsForType(t, null, names, seen);
  }
await preloadModels([...names].filter(Boolean));

// (what the copy's step tried to run and may not: none of it, in these battles)
const offOnCopy = [];
{
  const warn = console.warn;
  console.warn = (...a) => {
    if (a.join(' ').includes('does not run on a joined page')) offOnCopy.push(a.join(' '));
    warn(...a);
  };
}

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const STEP = 1 / 30;
const { MODE_EVERY, MODE_SHARES } = await import('../public/js/game/sfnetwire.js');
const LATENCY = 0.06; // one way, in seconds of battle time

// A fake relay: messages go as JSON text and land LATENCY later; `fast` ones may be dropped (SF_DROP, a share) and
// come up to SF_JITTER seconds later still, out of order.
const JITTER = +(process.env.SF_JITTER || 0);
let seed = 12345;
const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
class Link {
  constructor() {
    this.queue = [];
    this.t = 0;
    this.drop = +(process.env.SF_DROP || 0);
    this.bytes = { host: 0, client: 0 };
    // snapshots sent as bytes: how many, what they cost, and what they would have as messages
    this.snaps = { n: 0, bytes: 0, text: 0 };
    this.largest = 0;
    this.tooBig = 0;
  }
  session(role, id) {
    const link = this,
      handlers = { message: [], bytes: [], join: [], leave: [], closed: [] };
    const S = {
      id,
      on(ev, fn) {
        handlers[ev].push(fn);
        return () => (handlers[ev] = handlers[ev].filter(f => f !== fn));
      },
      emit(ev, ...a) {
        for (const f of handlers[ev]) f(...a);
      },
      send(peer, msg) {
        link.post(role, peer, msg, false);
      },
      sendFast(peer, msg) {
        link.post(role, peer, msg, true);
      },
      // (as net.js: over the relay, or with too many for one fast message, the message they stand for goes instead)
      sendBytes(peer, bytes, text) {
        link.largest = Math.max(link.largest, bytes.byteLength);
        if (this.linkMode() !== 'direct' || bytes.byteLength > 15000) {
          link.tooBig++;
          return this.send(peer, text());
        }
        link.snaps.n++;
        link.snaps.bytes += bytes.byteLength;
        link.snaps.text += JSON.stringify(text()).length;
        link.postBytes(role, bytes);
      },
      admit() {},
      kick() {},
      askPassword() {},
      // (SF_RELAY=1 runs the whole test as if the page could only reach the host through the lobby relay)
      linkMode() {
        return process.env.SF_RELAY ? 'relay' : 'direct';
      }
    };
    this[role] = S;
    return S;
  }
  postBytes(role, bytes) {
    this.bytes[role] += bytes.byteLength;
    this.count = (this.count || 0) + (role === 'host' ? 1 : 0);
    if (this.drop && rand() < this.drop) return;
    const to = role === 'host' ? this.client : this.host,
      from = role === 'host' ? 0 : this.client.id;
    this.queue.push({ at: this.t + LATENCY + (JITTER ? rand() * JITTER : 0), to, from, buf: bytes.slice().buffer });
  }
  post(role, peer, msg, fast) {
    const text = JSON.stringify(msg);
    this.bytes[role] += text.length;
    this.count = (this.count || 0) + (role === 'host' ? 1 : 0);
    if (process.env.DBG && role === 'host') {
      const by = (this.by ||= {});
      for (const k of Object.keys(msg)) by[msg.k + '.' + k] = (by[msg.k + '.' + k] || 0) + JSON.stringify(msg[k]).length;
    }
    if (fast && this.drop && rand() < this.drop) return;
    if (process.env.SF_LOSE && role === 'host' && (msg.k === 'sf-e' || (msg.k === 'sf-b' && msg.b.some(x => x.k === 'sf-e'))) && (this.sent = (this.sent || 0) + 1) % 40 === 0) {
      this.lost = (this.lost || 0) + 1;
      return;
    }
    if (process.env.SF_LOSE && role === 'client' && msg.k === 'sf-resync') this.resyncs = (this.resyncs || 0) + 1;
    const to = role === 'host' ? this.client : this.host,
      from = role === 'host' ? 0 : this.client.id;
    this.queue.push({ at: this.t + LATENCY + (fast && JITTER ? rand() * JITTER : 0), to, from, text });
  }
  pump(t) {
    this.t = t;
    // (in the order sent, among those due: a late fast message is passed by later ones)
    if (!this.queue.some(m => m.at <= t)) return;
    const due = this.queue.filter(m => m.at <= t);
    this.queue = this.queue.filter(m => m.at > t);
    for (const m of due) {
      if (m.buf) m.to.emit('bytes', m.from, m.buf);
      else m.to.emit('message', m.from, JSON.parse(m.text));
    }
  }
}

// (a raid's are its attackers')
const ticketsOf = h => h.deepStrike?.tickets ?? h.team0.tickets;

function world(map, fa, fb, kind, host, options) {
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  w.modelOpts = { headless: true };
  w.artReady = () => true;
  w.fotgAI = true;
  w.onEvent = () => {};
  const t0 = w.addTeam(new S.Team(0, fa)),
    t1 = w.addTeam(new S.Team(1, fb));
  w.addPlayer(new S.Player(0, t0, { human: true, credits: 0, color: new THREE.Color(0x00aaff), name: 'Host' }));
  w.addPlayer(new S.Player(1, t1, { human: false, credits: 0, color: new THREE.Color(0xff4422), name: 'AI' }));
  w.starfighterMode = new StarfighterMode(w, kind, options);
  if (host) {
    // (a side a mod's script had made for a faction that is not in the battle: scripts.js inBattle. No page gets it.)
    w.addPlayer(new S.Player(2, w.addTeam(new S.Team(2, 'Underworld')), { credits: 0, name: 'Underworld' }));
    w.starfighterMode.init();
  }
  return w;
}

async function run(kind, map, { joinAt = 40, seconds = 40, fa = 'Rebel', fb = 'Empire', options, before } = {}) {
  S.resetEntityIds();
  seedSim(7);
  const H = world(map, fa, fb, kind, true, options);
  H.starfighterMode.beginLiveBattle();
  const link = new Link();
  const hostGame = { world: H, setup: { starfighterMode: kind, players: [], teamFactions: [fa, fb] }, message() {} };
  const hostNet = new SfNet(hostGame, { role: 'host', session: link.session('host', 0), now: () => link.t * 1000 });
  hostNet.start();
  let t = 0;
  for (; t < joinAt; t += STEP) H.update(STEP);
  before?.(H);
  const ticketLog = [];

  // a page comes in with the battle well under way
  const C = world(map, fa, fb, kind, false);
  const events = [];
  C.onEvent = (k, d) => events.push([k, d]);
  const ui = { direct: null, ctl: null };
  // (the page's view: the middle of the map, then its pilot's fighter; what is far from it is sent less often)
  const eye = { x: 0, y: 0, z: 0 };
  const clientGame = { world: C, setup: { starfighterMode: kind }, ui, renderer: process.env.SF_NOCAM ? undefined : { camera: { position: eye } }, message() {} };
  const clientNet = new SfNet(clientGame, { role: 'client', session: link.session('client', 1), now: () => link.t * 1000 });
  hostNet.peerOf(1, 'Joiner');
  // the page asks for a side; the host gives it an AI pilot's seat (as the game list's join does), then the page's
  // battle starts
  link.client.send(0, { k: 'hello', name: 'Joiner', fmt: SF_NET_FORMAT });
  link.client.send(0, { k: 'sf-side', team: 1 });
  link.pump(t);
  clientNet.start();
  link.pump(t);
  const errs = [];
  // once seated, the pilot picks a craft (the request goes to the host) and flies it when it comes, as the page does
  let picked = false,
    flyFrom = null,
    poseErr = [],
    sunk = 0;
  C.onEvent = (k, d) => {
    events.push([k, d]);
    if (k === 'sfPlayerSpawned' && d?.player?.peer === 1 && d.squad) {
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
  let hostBytesAt = null,
    worst = 0,
    worstAt = null,
    samples = 0,
    sumErr = 0;
  const end = t + seconds;
  // homing shots: how many the page was shown, and how far each was from the host's
  const homing = { seen: new Set(), worst: 0, strays: 0 };
  let noted = 0;
  // the pilot's guns: when each side's overheated, and the shots each fired while they could not (sfheat.js)
  const guns = { host: null, page: null, hostShots: 0, pageShots: 0, pairs: 0, hurtAt: 0, hurtSeen: false, named: false };
  for (const [w, key] of [[H, 'hostShots'], [C, 'pageShots']]) {
    const single = w.fireFighterSingle;
    w.fireFighterSingle = function (u, ...a) {
      // (the second shot of the linked pair that overheated them leaves with the first)
      const left = gunsLocked(u, this.time) ? u.fstate.heat.until - this.time : 0,
        ok = single.call(this, u, ...a);
      if (ok && left && this.isPossessed(u)) {
        if (left > HEAT.lock - 1e-6) guns.pairs++;
        else guns[key]++;
      }
      return ok;
    };
  }
  for (; t < end; t += STEP) {
    H.update(STEP);
    ticketLog.push([t, ticketsOf(H.starfighterMode.getHudState(H.players[0]))]);
    link.pump(t);
    for (const [id, p] of clientNet.homers) {
      if (p.dead || p.quiet > 0.2) continue;
      homing.seen.add(id);
      const h = H.projectiles.find(q => q.id === id && !q.dead);
      if (h) homing.worst = Math.max(homing.worst, Math.hypot(h.x - p.x, h.y - p.y, h.z - p.z) - h.speed * (LATENCY + 0.15));
    }
    // none is flown on the page alone
    homing.strays += C.projectiles.filter(p => p.homing && !p.remote).length;
    try {
      C.update(STEP);
    } catch (e) {
      errs.push(e);
      if (errs.length > 3) break;
    }
    if (clientNet.ready && hostBytesAt === null && t > joinAt + 3) hostBytesAt = { t, b: link.bytes.host, n: link.count || 0, snaps: { ...link.snaps } };
    const mine = ui.direct?.fighters.find(f => !f.dead);
    if (mine) Object.assign(eye, { x: mine.x, y: mine.y, z: mine.z || 0 });
    const me = C.players.find(p => p.human && p.peer === 1);
    if (me && !picked && clientNet.ready) {
      picked = true;
      const entry = rosterForFaction(me.team.factionName).find(r => !r.bp && !r.hero);
      C.starfighterMode.spawnPlayerSquadron(me, entry.key);
    }
    // the pilot steers: a slow turn. Where their fighter is on the host is where it is on their page, LATENCY ago.
    const sq = ui.direct;
    if (sq && !sq.dead) {
      ui.ctl.turn = 0.4;
      const lead = sq.fighters.find(f => f.id === [...C.possessedIds][0] && !f.dead);
      const hl = lead && H.units.find(x => x.id === lead.id && !x.dead);
      // (the host names the pilot on the craft they fly, and the page is told: teammates' HUDs show it)
      if (lead?.sfFlier === 'Joiner') guns.named = true;
      if (lead && hl && !lead.hyper && !hl.hyper) {
        flyFrom ||= { t, x: lead.x, y: lead.y, z: lead.z };
        // (they never climb or dive)
        sunk = Math.max(sunk, Math.abs(lead.z - flyFrom.z), Math.abs(hl.z - flyFrom.z));
        // what happens to the pilot on the host is told to their page, and only there
        if (!noted && t - flyFrom.t > 2) {
          noted = t;
          H.pilotNote(hl, 'sbfHit', { kill: true, shield: false, name: 'TIE_Fighter' });
          H.pilotNote(H.units.find(u => u.isFighter && !u.dead && u !== hl), 'sbfHit', { kill: true, name: 'not theirs' });
          hl.fstate.torpAmmo = 3;
        }
        // They hold the trigger, and their page lets it go for them while their guns cannot fire (as ui.js does).
        hl.invulnerable = true;
        ui.ctl.target = ui.ctl.spot = { x: lead.x + Math.cos(lead.heading) * 2000, y: lead.y + Math.sin(lead.heading) * 2000, z: lead.z, free: true, hitRadius: 0 };
        ui.ctl.firing = t - flyFrom.t > 1 && !gunsLocked(lead, C.time);
        if (gunsLocked(lead, C.time)) guns.page ??= t;
        if (gunsLocked(hl, H.time)) guns.host ??= t;
        // a hit the host deals is one on their page too (it ends their cruising)
        if (!guns.hurtAt && t - flyFrom.t > 4) {
          guns.hurtAt = C.time;
          hl.health *= 0.8;
        }
        if (guns.hurtAt && lead.lastHitTime > guns.hurtAt) guns.hurtSeen = true;
        if (t - flyFrom.t > 1) poseErr.push(Math.hypot(hl.x - lead.x, hl.y - lead.y) - (lead.speed || 0) * (LATENCY + 2 * STEP));
      }
    }
    // the copy is its display delay (sfnet.js adaptDelay) + LATENCY behind: compare a fighter with where the host had it then
    if (clientNet.ready && t > joinAt + 3 && Math.round(t * 30) % 15 === 0) {
      for (const u of C.units) {
        if (u.dead || !u.isFighter || u.hyper) continue;
        const h = H.units.find(x => x.id === u.id && !x.dead && !x.hyper);
        if (!h) continue;
        const lag = clientNet.delay + LATENCY + 0.05,
          d = Math.hypot(h.x - u.x, h.y - u.y, (h.z || 0) - (u.z || 0)) - (h.speed || 0) * lag;
        samples++;
        sumErr += Math.max(0, d);
        if (d > worst) {
          worst = d;
          worstAt = `${u.type.name} ${u.id} at ${t.toFixed(1)}s`;
        }
      }
    }
  }
  if (errs.length) throw errs[0];
  assert.ok(clientNet.ready, kind + ': the page joined (got the roster)');
  if (process.env.SF_LOSE) {
    console.log(`  lost ${link.lost || 0} of the host's news, page asked for the battle ${link.resyncs || 0} times`);
    assert.ok(link.resyncs > 0, kind + ': a page that lost news asked for the battle again');
  }
  const live = w => new Set([...w.units.filter(u => !u.dead).map(u => u.id), ...w.squads.filter(q => !q.dead).map(q => q.id)]);
  link.pump(t + 1);
  const hs = live(H),
    cs = live(C);
  const missing = [...hs].filter(id => !cs.has(id)),
    extra = [...cs].filter(id => !hs.has(id));
  const secs = t - hostBytesAt.t,
    kbs = (link.bytes.host - hostBytesAt.b) / 1024 / secs,
    mps = ((link.count || 0) - hostBytesAt.n) / secs,
    up = link.bytes.client / 1024 / seconds;
  const hh = H.starfighterMode.getHudState(H.players[0]),
    ch = C.starfighterMode.getHudState(C.players[0]);
  const seat = C.players.find(p => p.human && p.peer === 1);
  console.log(
    `${kind}: host ${hs.size} live, copy ${cs.size} (missing ${missing.length}, extra ${extra.length}); host sends ${kbs.toFixed(1)} KB/s in ${mps.toFixed(1)} messages/s, page ${up.toFixed(1)} KB/s; fighter error mean ${(sumErr / Math.max(1, samples)).toFixed(1)} worst ${worst.toFixed(0)} (${worstAt}); seat ${seat ? seat.name + ' #' + seat.id + ' team ' + seat.team.id : 'none'}; events ${events.length}`
  );
  {
    const of = k => (link.snaps[k] - hostBytesAt.snaps[k]) / secs;
    console.log(`  snapshots: ${of('n').toFixed(1)}/s as bytes, ${(of('bytes') / 1024).toFixed(1)} KB/s (${(of('text') / 1024).toFixed(1)} as messages); largest ${link.largest}, sent as messages instead ${link.tooBig}`);
    if (process.env.SF_RELAY) assert.equal(link.snaps.n, 0, `${kind}: over the relay, no snapshot goes as bytes`);
    else assert.ok(link.snaps.n > 100 && link.tooBig < link.snaps.n * 0.02, `${kind}: snapshots go as bytes (${link.snaps.n}, and ${link.tooBig} as messages)`);
  }
  if (process.env.DBG) console.log(Object.entries(link.by).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => k + ' ' + (v / 1024 / (t - joinAt)).toFixed(1)).join(', '));
  if (process.env.DBG) {
    const sz = new Map();
    for (const u of H.units) if (!u.dead) for (const k of Object.keys(u)) if (k.startsWith('sf')) sz.set(k, (sz.get(k) || 0) + JSON.stringify(encodeRef(u[k]) ?? null).length);
    console.log('flags', [...sz].sort((a, b) => b[1] - a[1]).slice(0, 8).join(' '));
    const M = H.starfighterMode, ms = [];
    for (const k of Object.keys(M)) if (k !== 'world') ms.push([k, JSON.stringify(encodeRef(M[k]) ?? null).length]);
    for (const [tk, st] of M.teamState) for (const f of Object.keys(st)) ms.push(['ts.' + f, JSON.stringify(encodeRef(st[f]) ?? null).length]);
    console.log('mode', ms.sort((a, b) => b[1] - a[1]).slice(0, 10).join(' '));
  }
  const flew = flyFrom ? { sunk, n: poseErr.length, worst: Math.max(0, ...poseErr) } : null;
  console.log('  piloting', JSON.stringify(flew));

  // The copy decides nothing: stepped on its own, with nothing from the host, none of the battle's state changes. Only
  // what is shown moves (poses, shots in flight, effects). A new piece of the simulation that changes state on the
  // copy fails here.
  {
    // (what was sent before is all in, and shown; a ship lost meanwhile must be one the host has lost, or one already
    // jumping out when the host's news stopped: the host started that, and the copy only plays it out)
    const had = C.units.filter(u => !u.dead && !u.hyper?.out).map(u => u.id);
    for (let k = 0; k < 45; k++) C.update(STEP);
    const own = had.filter(id => !C.units.some(u => u.id === id && !u.dead) && H.units.some(u => u.id === id && !u.dead));
    assert.deepEqual(own, [], `${kind}: the copy lost ships on its own`);
    // (and the ships already jumping out, and their squadrons: the host started that, and the copy plays it out)
    const leaving = new Set(C.units.filter(u => u.hyper?.out).flatMap(u => [u.id, u.squad?.id]));
    const state = () =>
      JSON.stringify({
        // (the dead are only waiting to be cleared away; one that dies here is missing afterwards)
        units: C.units.filter(u => !u.dead && !leaving.has(u.id)).map(u => [u.id, r(u.health), r(u.shield), (u.hardpoints || []).map(h => [!!h.alive, r(h.health)]), u.statuses?.length || 0]),
        // (as with ships: a squadron already lost is only waiting to be cleared away; one lost here is missing after)
        squads: C.squads.filter(q => !q.dead && !leaving.has(q.id)).map(q => [q.id, q.fighters.length]),
        players: C.players.map(p => [p.id, p.team?.id, p.credits, JSON.stringify(p.stats || {})]),
        mode: [...modeFlat(C.starfighterMode)].filter(([k]) => !QUIET_MODE.has(k.split('|').pop()))
      });
    const r = v => Math.round((v || 0) * 1000) / 1000;
    const before = state();
    for (let k = 0; k < 45; k++) C.update(STEP);
    const after = state();
    if (before !== after) {
      const a = JSON.parse(before),
        b = JSON.parse(after);
      const diff = [];
      for (const key of Object.keys(a)) if (JSON.stringify(a[key]) !== JSON.stringify(b[key])) diff.push(key);
      for (let i = 0; i < a.mode.length; i++) if (JSON.stringify(a.mode[i]) !== JSON.stringify(b.mode[i])) diff.push('mode ' + a.mode[i][0]);
      assert.fail(`${kind}: the copy changed the battle on its own: ${diff.slice(0, 8).join(', ')}`);
    }
  }
  return { guns, homing, noted, delay: hostNet.peers.get(1).delay, ammo: ui.torpAmmo, flew, H, C, hostNet, clientNet, link, missing, extra, hh, ch, kbs, worst, seat, events, t, ticketLog };
}

const mapsList = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n));
const small = await loadMap(mapsList.find(n => /_SPACE_PLANET_/.test(n) && /KUAT/.test(n)).split('\\').pop());
const large = await loadMap(dynamicName('large', 7));

// (a side at a time through the mod's factions, so three battles show up to six of them)
let sides = process.argv.slice(3);
if (MOD && !sides.length) {
  const { SF_SOURCES, sfSource } = await import('../public/js/game/sffactions.js');
  sides = Object.keys(SF_SOURCES[sfSource()].factions);
}
const pair = i => (MOD ? { fa: sides[(2 * i) % sides.length], fb: sides[(2 * i + 1) % sides.length] } : {});
function wonPhase(H) {
  const sf = H.starfighterMode;
  sf.spendTickets(sf.tickets - 1);
  for (const u of sf.stageParts()) H.damage(u, u.maxHealth * 10 + 99999, { shields: false });
  H.update(STEP);
  H.update(STEP);
  assert.equal(sf.dsPhase, 2);
  assert.equal(sf.tickets, DS_POOLS.capital.base.REBELLION.EMPIRE, 'the host: a phase won gives all the tickets back');
}
for (const [kind, map, opts] of [
  ['flash_action', small, pair(0)],
  ['bf2_fleet_battle', large, pair(1)],
  // (a raid whose attackers had few tickets left and have won a phase just before the page joins: they have them all back)
  ['deep_strike', small, { ...pair(2), ...(MOD ? {} : { options: { variant: 'capital' }, before: wonPhase }) }]
]) {
  const r = await run(kind, map, opts);
  assert.ok(r.missing.length <= 2, `${kind}: the copy has every ship the host has (missing ${r.missing.slice(0, 8)})`);
  assert.ok(r.extra.length <= 2, `${kind}: the copy has nothing the host has not (extra ${r.extra.slice(0, 8)})`);
  assert.ok(r.worst < 400, `${kind}: fighters on the copy follow the host's (worst ${r.worst.toFixed(0)})`);
  assert.ok(r.seat, `${kind}: the joining page has a seat`);
  assert.equal(r.seat.team.id, 1, `${kind}: on the side it asked for`);
  const hostSeat = r.H.players.find(p => p.id === r.seat.id);
  assert.ok(hostSeat.human && hostSeat.peer === 1, `${kind}: the host's pilot is the joiner's`);
  const teams = r.H.starfighterMode.teamState.get(1).aiPilots.length + r.H.players.filter(p => p.team.id === 1 && p.human).length;
  assert.equal(teams, sfSquadsPerSide(kind), `${kind}: a side has one pilot seat a squadron`);
  // the copy's HUD reads as the host's
  for (const k of ['phase', 'attackerTeamIdx', 'maxTickets']) assert.deepEqual(r.ch[k], r.hh[k], `${kind}: HUD ${k}`);
  if (opts?.before) {
    const { phase, maxTickets, tickets } = r.ch.deepStrike;
    assert.deepEqual([phase, maxTickets], [2, DS_POOLS.capital.base.REBELLION.EMPIRE], `${kind}: a late page has the phase and the whole pool`);
    assert.ok(tickets > 1 && tickets <= maxTickets, `${kind}: and what is left of it (${tickets})`);
  }
  // (its tickets come with its side, one side or pilot in MODE_SHARES every MODE_EVERY, and later still over a bad connection: the host had them then)
  const late = MODE_SHARES * MODE_EVERY + LATENCY + JITTER + 3 * STEP,
    recent = r.ticketLog.filter(([at]) => at >= r.ticketLog.at(-1)[0] - late).map(([, n]) => n);
  assert.ok(recent.includes(ticketsOf(r.ch)), `${kind}: the page's tickets (${ticketsOf(r.ch)}) are the host's in the last ${late.toFixed(2)} s (${[...new Set(recent)]})`);
  assert.ok(Math.abs(r.ch.objectives.length - r.hh.objectives.length) <= 1, `${kind}: objective markers match (${r.ch.objectives.length} vs ${r.hh.objectives.length})`);
  assert.ok(r.flew && r.flew.n > 30, `${kind}: the joiner got a craft and flew it`);
  assert.ok(r.flew.sunk < 300, `${kind}: and stayed at the height they came in at (${r.flew.sunk.toFixed(0)} off it)`);
  assert.ok(r.flew.worst < 60, `${kind}: the host has the pilot's fighter where they fly it (worst ${r.flew.worst.toFixed(0)})`);
  // Hits: the host knows how far behind the pilot's page is, tells the page what its shots did and what its torpedoes
  // are down to, and says where every homing shot is.
  // (on a steady connection the page shows it SNAP.delay late; with jitter, as much later as it needs)
  const shown = r.clientNet.delay;
  console.log(`  the page shows the battle ${shown.toFixed(3)} s late, and the host has it ${r.delay.toFixed(3)} s behind`);
  if (!JITTER && !process.env.SF_DROP) assert.ok(Math.abs(shown - 0.15) < 0.01, `${kind}: a steady connection is shown ${shown.toFixed(3)} s late`);
  assert.ok(Math.abs(r.delay - (shown + 2 * LATENCY)) < 0.07 + JITTER, `${kind}: the host has the pilot seeing the battle ${r.delay.toFixed(3)} s late`);
  const marks = r.events.filter(([k]) => k === 'sbfHit').map(([, d]) => d.name);
  assert.ok(r.noted && marks.includes('TIE_Fighter') && !marks.includes('not theirs'), `${kind}: a confirmed hit reaches its pilot (${marks})`);
  assert.equal(r.ammo, 3, `${kind}: so does what they have left`);
  const G = r.guns;
  console.log(`  guns overheated on the page at ${G.page?.toFixed(2)}, on the host at ${G.host?.toFixed(2)}; shots while overheated ${G.pageShots} and ${G.hostShots} (and ${G.pairs} with the shot that did it)`);
  assert.ok(G.page && G.host && Math.abs(G.page - G.host) < 2 * LATENCY + 0.4, `${kind}: the pilot's guns overheat on their page and on the host alike`);
  assert.equal(G.pageShots + G.hostShots, 0, `${kind}: and fire no shots on either while they cannot`);
  assert.ok(G.hurtSeen, `${kind}: a hit on the pilot's craft is one on their page`);
  assert.ok(G.named, `${kind}: the page is told the name of the person flying its craft`);
  console.log(`  homing shots shown ${r.homing.seen.size}, worst ${r.homing.worst.toFixed(0)} from the host's`);
  assert.equal(r.homing.strays, 0, `${kind}: no homing shot is flown on the page alone`);
  if (kind !== 'deep_strike') assert.ok(r.homing.seen.size > 2, `${kind}: homing shots are shown`);
  assert.ok(r.homing.worst < 60, `${kind}: where the host has them (worst ${r.homing.worst.toFixed(0)})`);
  assert.ok(r.kbs < 400, `${kind}: a page costs the host under 400 KB/s (${r.kbs.toFixed(0)})`);
}
if (MOD) {
  console.log(`sf net, ${MOD}: ok (${sides.join(', ')})`);
  process.exit(0);
}

// --- a pilot's guns are tested against where they saw each fighter
{
  S.resetEntityIds();
  seedSim(5);
  const w = world(small, 'Rebel', 'Empire', 'flash_action', false);
  const one = (key, player) => {
    const q = w.spawn(db.type(key), player, 0, 0, 0),
      [u, ...rest] = q.fighters;
    for (const r of rest) r.dead = true;
    w.units = w.units.filter(x => !x.dead);
    u.hyper = null;
    return u;
  };
  const me = one('Rebel_X-Wing_Squadron', w.players[0]),
    foe = one('TIE_Fighter_Squadron', w.players[1]);
  const shoot = lag => {
    // the foe crosses at 180 a second; the pilot fires at where it was `lag` ago, half a second in
    Object.assign(foe, { x: 400, y: -90, z: 600, maxHealth: 1e6, health: 1e6, shield: 0, maxShield: 0, netPast: null });
    const at = {};
    for (let i = 0; i < 15; i++) {
      w.time += STEP;
      foe.y += 180 * STEP;
      notePast(w);
    }
    pastPlace(foe, w.time - 0.25, at);
    assert.ok(Math.abs(at.y - (foe.y - 45)) < 0.01, 'where it was a quarter of a second ago');
    const gun = me.weapon?.proj || me.weapons.find(g => g?.proj).proj,
      add = w.addShot;
    w.addShot = function (made) {
      // (a fast bolt, so it is there at once)
      const k = 6000 / made.speed;
      return add.call(this, Object.assign(made, { lag, vx: made.vx * k, vy: made.vy * k, vz: made.vz * k, speed: 6000 }));
    };
    Object.assign(me, { x: 0, y: at.y, z: 600, heading: 0, pitch: 0 });
    w.launch(gun, me, foe, null, 0, at.y, 600, 'Damage_Fighter', null, { range: 900, damage: 10, forward: 0, pitch: 0 });
    w.addShot = add;
    for (let i = 0; i < 4; i++) w.updateProjectiles(STEP);
    return foe.health < 1e6;
  };
  assert.ok(!shoot(0), 'a bolt at where a fighter was misses it');
  assert.ok(shoot(0.25), "but hits, from a pilot whose page showed it there");
  assert.equal(seenDelay(undefined, 10, 9.8).toFixed(2), '0.20');
  assert.equal(seenDelay(undefined, 10, 2), MAX_REWIND, 'never further back than the limit, whatever a page says');
  assert.equal(seenDelay(undefined, 10, 50), 0, 'and never ahead');
  assert.ok(Math.abs(seenDelay(0.2, 10, 9.7) - 0.21) < 1e-9, 'evened out');
  assert.equal(seenDelay(0.2, 10, NaN), 0.2);
}
// --- the countdown waits for pilots who are loading, and no longer than it should
{
  const start = (peers, links) => {
    S.resetEntityIds();
    seedSim(3);
    const w = world(small, 'Rebel', 'Empire', 'deep_strike', false);
    w.players[0].peer = 0;
    for (const peer of peers) {
      const p = w.addPlayer(new S.Player(w.players.length + 5, w.teams.find(t => t.id === 1), { human: true, credits: 0, color: new THREE.Color(1), name: 'P' + peer }));
      p.peer = peer;
    }
    w.starfighterMode.init();
    const link = new Link(),
      session = link.session('host', 0);
    link.session('client', peers[0] ?? 1);
    if (links) session.links = new Map(links.map(p => [p, {}]));
    const net = new SfNet({ world: w, setup: { players: [] }, message() {} }, { role: 'host', me: 0, session, now: () => link.t * 1000 });
    net.start();
    return { w, net, mode: w.starfighterMode, run: s => { for (let i = 0; i < s * 30; i++) w.update(STEP); } };
  };
  const a = start([1, 2]);
  a.run(5);
  assert.equal(a.mode.preMatchWait, 2, 'the countdown waits for two pilots');
  assert.equal(a.mode.preMatchTimer, 10, 'and has not started');
  assert.equal(a.mode.getHudState(a.w.players[0]).preMatchWait, 2, 'the Hangar says so');
  a.net.hostMessage(1, { k: 'sf-ready' });
  a.run(0.2);
  assert.equal(a.mode.preMatchWait, 1, 'one is in');
  a.net.hostMessage(2, { k: 'sf-ready' });
  a.run(1);
  assert.equal(a.mode.preMatchWait, 0, 'both are in');
  assert.ok(a.mode.preMatchTimer < 10 && a.mode.preMatchTimer > 8, 'so it starts from the top');
  const b = start([1]);
  b.run(19);
  assert.equal(b.mode.preMatchTimer, 10, 'one pilot never comes up');
  b.run(4);
  assert.ok(!b.mode.preMatchWait && b.mode.preMatchTimer < 9, 'and the battle goes on without them');
  const c = start([]);
  c.run(1);
  assert.ok(!c.mode.preMatchWait && c.mode.preMatchTimer < 9.5, 'alone, the host does not wait');
  const d = start([1, 2], [2]);
  d.run(0.2);
  assert.equal(d.mode.preMatchWait, 1, 'nor for a pilot who left while the host was loading');
  assert.ok(!d.w.players.some(p => p.human && p.peer === 1), 'whose seat an AI pilot has');
}

// --- who flies in the next battle: everyone here now, within its seats
{
  const color = { getHexString: () => 'ffffff' },
    T = [{ id: 0 }, { id: 1 }];
  const game = {
    setup: { players: [{ human: true, peer: 0, team: 0, name: 'Host' }, { human: true, peer: 1, team: 1, name: 'Gone' }, { human: false, team: 1, difficulty: 'hard' }] },
    world: {
      players: [
        { id: 0, human: true, peer: 0, name: 'Host', team: T[0], color },
        { id: 1, human: false, name: 'Gone', team: T[1], color },
        { id: 2, human: false, name: 'Bot', team: T[1], color },
        { id: 7, human: true, peer: 4, name: 'Late', team: T[1], color }
      ]
    }
  };
  const rows = pilotRows(game);
  assert.deepEqual(rows.filter(r => r.human).map(r => [r.peer, r.team]), [[0, 0], [4, 1]], 'a late pilot is in it and one who left is not');
  assert.equal(rows.filter(r => !r.human && r.team === 1).length, 2, 'an AI pilot has the empty seat');
  // the host's next set-up takes a seated page straight in; one with no seat asks to join it
  const went = [];
  const cfg = id => ({ role: id ? 'client' : 'host', me: id, session: { id, on: () => () => {}, send: (to, m) => went.push(m.k) }, relaunch: s => went.push(s) });
  const link = sfNetLink({ ...game, setup: { ...game.setup, sfNet: cfg(0) } });
  const next = link.seat({ starfighterMode: 'deep_strike', seed: 5 }, true);
  assert.deepEqual(next.players.filter(r => r.human).map(r => [r.peer, r.team]), [[0, 1], [4, 0]], 'the sides are swapped');
  sfNetLink({ ...game, setup: { sfNet: cfg(4) } }).follow(true, next);
  assert.equal(went.at(-1).sfNet?.role, 'client', 'a page with a seat loads the battle at once');
  assert.equal(went.at(-1).seed, 5);
  // (its give-up timer would hold this process open)
  const timers = [],
    real = [globalThis.setInterval, globalThis.setTimeout];
  globalThis.setInterval = globalThis.setTimeout = () => timers.push(1);
  sfNetLink({ ...game, human: { team: T[0] }, setup: { sfNet: cfg(9) } }).follow(true, next);
  [globalThis.setInterval, globalThis.setTimeout] = real;
  assert.equal(went.at(-1), 'hello', 'one without asks to join it');
}
// --- a pilot whose page is still loading when their battle launches (the host waits HOLD seconds for it, then launches
// them in a craft of their own): their page flies that squadron once it comes in, as one that picked it would, over a
// direct link and over the relay. One that joins once the battle is on picks a craft and flies it.
{
  const { HOLD } = await import('../public/js/game/sfnetwire.js');
  const joinCase = (kind, map, { relay = false, hot = false } = {}) => {
    const was = process.env.SF_RELAY;
    if (relay) process.env.SF_RELAY = '1';
    else delete process.env.SF_RELAY;
    try {
      S.resetEntityIds();
      seedSim(9);
      const H = world(map, 'Rebel', 'Empire', kind, true);
      const link = new Link();
      const hostNet = new SfNet({ world: H, setup: { starfighterMode: kind, players: [] }, message() {} }, { role: 'host', session: link.session('host', 0), now: () => link.t * 1000 });
      hostNet.start();
      const C = world(map, 'Rebel', 'Empire', kind, false),
        ui = { direct: null },
        spawned = [];
      C.onEvent = (k, d) => {
        if (k !== 'sfPlayerSpawned' || d?.player?.peer !== 1 || !d.squad) return;
        spawned.push(d.squad.id);
        ui.direct = d.squad;
        C.setPossessed(d.player, d.squad.fighters.find(f => !f.dead).id);
      };
      const clientNet = new SfNet({ world: C, setup: { starfighterMode: kind }, ui, message() {} }, { role: 'client', session: link.session('client', 1), now: () => link.t * 1000 });
      hostNet.peerOf(1, 'Joiner');
      // the pilot is seated early (in the countdown) or late (the battle on), and their page comes in well after
      const seatAt = hot ? HOLD + 15 : 1,
        readyAt = hot ? HOLD + 25 : HOLD + 8,
        end = readyAt + 12;
      let t = 0,
        asked = false,
        started = false;
      for (; t < end; t += STEP) {
        if (!hostNet.peers.get(1)?.player && t >= seatAt) {
          link.client.send(0, { k: 'hello', name: 'Joiner', fmt: SF_NET_FORMAT });
          link.client.send(0, { k: 'sf-side', team: 1 });
        }
        if (t >= readyAt && !started) {
          started = true;
          clientNet.start();
        }
        H.update(STEP);
        link.pump(t);
        if (clientNet.ready) C.update(STEP);
        // (one with nothing in the air picks a craft from the Hangar)
        const me = C.players.find(p => p.human && p.peer === 1),
          hud = me && clientNet.ready && C.starfighterMode.getHudState(me);
        if (hud?.needsPick && !asked) {
          asked = true;
          C.starfighterMode.spawnPlayerSquadron(me, rosterForFaction(me.team.factionName).find(r => !r.bp && !r.hero).key);
        }
      }
      const seat = H.players.find(p => p.human && p.peer === 1),
        ps = seat && H.starfighterMode.playerState.get(seat.id);
      return { seat, squad: ps?.squad, ui, spawned, asked, clientNet };
    } finally {
      if (was === undefined) delete process.env.SF_RELAY;
      else process.env.SF_RELAY = was;
    }
  };
  for (const [kind, map] of [['flash_action', small], ['deep_strike', small], ['bf2_fleet_battle', large]])
    for (const relay of [false, true])
      for (const hot of [false, true]) {
        const r = joinCase(kind, map, { relay, hot }),
          what = `${kind}, ${relay ? 'relay' : 'direct'}, ${hot ? 'joined with the battle on' : 'seated in the countdown'}`;
        assert.ok(r.clientNet.ready && r.seat, `${what}: the page came in, with a seat`);
        assert.ok(r.squad && !r.squad.dead, `${what}: the host has the pilot's squadron in the air`);
        // (nothing launches a pilot who picked nothing: in the countdown the pick is held, and flown in at the start)
        assert.ok(r.asked, `${what}: ${hot ? 'the pilot picked a craft' : 'the pilot picked a craft, held until the start'}`);
        assert.equal(r.ui.direct?.id, r.squad.id, `${what}: and the page flies it (${r.spawned})`);
        assert.equal(r.spawned.length, 1, `${what}: once`);
      }
}
// --- a joined pilot flies a Hero: their key fires its ability on the host, and their page is shown what it did, what an
// enemy Hero does to them, and what was on already when they came in (sfheroabilities.js)
{
  const { SF_HERO_RULES, heroThreat } = await import('../public/js/game/sfheroabilities.js');
  S.resetEntityIds();
  seedSim(11);
  const H = world(small, 'Rebel', 'Empire', 'flash_action', true);
  H.starfighterMode.beginLiveBattle();
  const link = new Link(),
    hostNet = new SfNet({ world: H, setup: { starfighterMode: 'flash_action', players: [] }, message() {} }, { role: 'host', session: link.session('host', 0), now: () => link.t * 1000 });
  hostNet.start();
  let t = 0;
  for (; t < 20; t += STEP) H.update(STEP);
  // an AI Hero of the other side has its Plot Armor on as they join
  const hero = (player, key) => {
    const q = H.spawn(db.type(key), player, 0, 0, 0);
    normalizeSquadStats(q, true);
    for (const f of q.fighters) f.hyper = null;
    return q.fighters[0];
  };
  const falcon = hero(H.players.find(p => p.team.id === 0 && !p.human) || H.players[0], 'Millennium_Falcon');
  for (let i = 0; i < 5; i++, t += STEP) H.update(STEP);
  const { useAbility } = await import('../public/js/game/abilities.js');
  assert.equal(useAbility(H, falcon, 'INVULNERABILITY', true), null, 'the Falcon has its Plot Armor up');
  const C = world(small, 'Rebel', 'Empire', 'flash_action', false),
    ui = { direct: null, ctl: null };
  C.onEvent = (k, d) => {
    if (k !== 'sfPlayerSpawned' || d?.player?.peer !== 1 || !d.squad) return;
    const D = S.directState();
    D.battlefront = true;
    D.throttle = 1;
    d.squad.direct = D;
    ui.direct = d.squad;
    ui.ctl = D;
    const lead = d.squad.fighters.find(f => !f.dead);
    lead.sfPiloted = true;
    C.setPossessed(d.player, lead.id);
  };
  const clientNet = new SfNet({ world: C, setup: { starfighterMode: 'flash_action' }, ui, message() {} }, { role: 'client', session: link.session('client', 1), now: () => link.t * 1000 });
  hostNet.peerOf(1, 'Joiner');
  link.client.send(0, { k: 'hello', name: 'Joiner', fmt: SF_NET_FORMAT });
  link.client.send(0, { k: 'sf-side', team: 1 });
  link.pump(t);
  clientNet.start();
  const step = n => {
    for (let i = 0; i < n; i++, t += STEP) {
      H.update(STEP);
      link.pump(t);
      if (clientNet.ready) C.update(STEP);
    }
  };
  const wait = (done, secs) => {
    for (let i = 0; i < secs * 30 && !done(); i++) step(1);
    return done();
  };
  assert.ok(wait(() => clientNet.ready, 3), 'the page came in');
  let shown;
  assert.ok(wait(() => (shown = C.units.find(u => u.id === falcon.id))?.sfHeroOn?.some(e => e.k === 'INVULNERABILITY'), 1), 'a page that comes in halfway is shown the Plot Armor that is on');
  assert.ok(shown.abilities.some(a => a.def.kind === 'INVULNERABILITY' && a.active), 'and has it on its own copy');
  assert.ok(wait(() => !shown.sfHeroOn.length && !shown.abilities.some(a => a.active), 6), 'until it is over');
  // a third player takes the seat of an AI pilot: this page is told that what that pilot has in the air is the commander's
  const side = H.starfighterMode.teams[0],
    ai = hostNet.freeSeat(side),
    left = H.squads.find(q => !q.dead && !q.player.human && q.player.team === side && !q.fighters.includes(falcon) && C.squads.some(c => c.id === q.id)),
    mine = C.squads.find(q => q.id === left.id);
  for (const o of [left, ...left.fighters]) o.player = ai;
  for (const o of [mine, ...mine.fighters]) o.player = C.players.find(p => p.id === ai.id);
  hostNet.peerOf(2, 'Third');
  hostNet.hostMessage(2, { k: 'hello', name: 'Third', fmt: SF_NET_FORMAT });
  hostNet.hostMessage(2, { k: 'sf-side', team: 0 });
  assert.ok(ai.human && left.player !== ai, 'the seat is theirs');
  assert.ok(wait(() => mine.player.id === left.player.id && mine.fighters.every(f => f.player === mine.player), 1), 'every page knows whose the squadron is');
  // they pick Slave I
  const me = C.players.find(p => p.human && p.peer === 1),
    seat = H.players.find(p => p.human && p.peer === 1);
  H.starfighterMode.playerState.get(seat.id).bp = 99999;
  C.starfighterMode.spawnPlayerSquadron(me, 'Slave_I');
  assert.ok(wait(() => ui.direct && C.possessedEntityId, 6), 'the pilot flies Slave I');
  assert.ok(wait(() => !H.units.find(u => u.id === C.possessedEntityId)?.hyper, 15), 'and is out of hyperspace');
  step(6);
  const lead = C.units.find(u => u.id === C.possessedEntityId),
    own = H.units.find(u => u.id === lead.id);
  // an enemy that stays 100 behind them: hurt by the ring, once, on the host alone
  const foe = H.units.find(u => u.isFighter && !u.dead && !u.hyper && u.player.team.id === 0 && u !== falcon);
  Object.assign(foe, { maxHealth: 5000, health: 5000, shield: 0, maxShield: 0 });
  own.invulnerable = true;
  const hold = n => {
    for (let i = 0; i < n; i++) {
      const e = own.sfHeroOn?.find(x => x.k === 'HARMONIC_BOMB') || hold.at || own;
      hold.at = { x: e.x, y: e.y, z: e.z };
      Object.assign(foe, { x: hold.at.x - 100, y: hold.at.y, z: hold.at.z });
      step(1);
    }
  };
  ui.ctl.heroAbility = true;
  hold(9);
  ui.ctl.heroAbility = false;
  assert.ok(own.abilities.some(a => a.def.kind === 'HARMONIC_BOMB' && a.cooldown > 0), "the pilot's key drops the charge on the host");
  hold(9);
  assert.ok(lead.sfHeroOn?.some(e => e.k === 'HARMONIC_BOMB'), 'their page is shown it');
  assert.ok(Math.abs(ui.heroAbilityNote?.list.find(a => a[0] === 'HARMONIC_BOMB')?.[3] - SF_HERO_RULES.HARMONIC_BOMB.rech) < 2, 'and how long until the next');
  C.modelOpts = {}; // (a page that draws)
  hold(75);
  C.modelOpts = { headless: true };
  const blasts = C.seismicBlasts || [];
  assert.equal(blasts.length, 1, 'and its blast, once');
  assert.ok(blasts[0].radius === 400 && Math.hypot(blasts[0].x - hold.at.x, blasts[0].y - hold.at.y) < 1, 'where it went off');
  // (weaker the further out it meets them: 100 away, less the craft's own size)
  const ring = SF_HERO_RULES.HARMONIC_BOMB, due = ring.damage + (ring.edge - ring.damage) * Math.max(0, 100 - (foe.hitRadius || 0)) / ring.radius;
  assert.ok(Math.abs(5000 - foe.health - due) < 1.5, `the ring hurt who it went through (${(5000 - foe.health).toFixed(1)} of ${due.toFixed(1)})`);
  // an enemy Hero has a Tractor Beam on them: their page slows and warns them, as the host has it, and lets go with it
  const { addStatus } = await import('../public/js/game/abilities.js');
  const R = SF_HERO_RULES.SF_TRACTOR;
  falcon.dead || Object.assign(falcon, { health: falcon.maxHealth });
  assert.ok(!falcon.dead, 'the Falcon is still there');
  addStatus(H, own, { kind: 'SF_TRACTOR', source: falcon, dur: R.dur, speed: R.speed, turn: R.turn });
  falcon.sfHeroOn = [{ k: 'SF_TRACTOR', l: '', at: H.time, till: H.time + R.dur, to: [own] }];
  step(12);
  assert.ok(own.mods.speed === R.speed && lead.mods.speed === R.speed && lead.mods.turn === R.turn, 'a craft held on the host is held on its page');
  assert.equal(heroThreat(C, lead)?.kind, 'SF_TRACTOR', 'and its pilot is told');
  step(Math.ceil(R.dur * 30) + 6);
  assert.ok(wait(() => lead.mods.speed === 1 && lead.mods.turn === 1 && !heroThreat(C, lead), 1), 'and it is let go on both');
  assert.ok(encodeRef(falcon.sfHeroOn), 'the mark can be sent');
  // an enemy Hero that is hard to hit is so on both: the pilot's page knows why its guns get no aim help
  const { aimSpoil, aimSpoiled } = await import('../public/js/game/sfheroabilities.js');
  const hound = hero(falcon.player, 'Houndstooth');
  let its;
  assert.ok(wait(() => (its = C.units.find(u => u.id === hound.id)), 2), 'the Houndstooth is on their page');
  hound.invulnerable = true;
  assert.equal(aimSpoil(H, hound) + aimSpoil(C, its), 0, 'easy to hit until it uses its ability');
  assert.equal(useAbility(H, hound, 'SENSOR_JAMMING', true), null, 'it jams');
  assert.ok(wait(() => aimSpoil(C, its) > 0, 1) && aimSpoil(H, hound) === aimSpoil(C, its), 'jammed on the host and on their page');
  assert.match(aimSpoiled(C, its), /^JAMMED/);
  assert.ok(wait(() => !aimSpoil(H, hound) && !aimSpoil(C, its), 13), 'until it is over');
  // (no Hero of the base game has Evasive Maneuvers: its rule on this one's ability, on both)
  for (const u of [hound, its]) {
    const st = u.abilities.find(a => a.def.kind === 'SENSOR_JAMMING');
    st.def = { ...st.def, kind: 'SF_EVADE', mods: new Map([['SF_TURN', SF_HERO_RULES.SF_EVADE.turn], ['SF_MISS', SF_HERO_RULES.SF_EVADE.miss]]) };
    st.cooldown = 0;
  }
  assert.equal(useAbility(H, hound, 'SF_EVADE', true), null, 'it evades');
  assert.ok(wait(() => aimSpoil(C, its) === SF_HERO_RULES.SF_EVADE.miss, 1) && aimSpoil(H, hound) === aimSpoil(C, its), 'evading on the host and on their page');
  assert.ok(!C.jammed(its) && /^EVADING/.test(aimSpoiled(C, its)), 'and it can be locked on');
}
assert.deepEqual(offOnCopy, [], 'the copy runs only what it may');
console.log('sf net ok');
