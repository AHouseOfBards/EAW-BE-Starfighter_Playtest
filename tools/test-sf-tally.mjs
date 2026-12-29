// Pilot Stats counted in real battles (public/js/game/sftally.js, sflogbook.js): a seeded battle against a count kept
// here from what the pilot's page is told; only what the pilot does while they are in control (not a wingman's kill, an
// AI pilot's in their craft), their auto-turret's kills but not its aim; the same battle with the tally and without; and a joined pilot, who
// gets their own from the host and keeps it when they leave, lose the link or the battle ends.
import assert from 'node:assert/strict';
import fs from 'node:fs';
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
// the browser's storage, as far as the stats use it
class Store {
  getItem(k) {
    return Object.hasOwn(this, k) ? this[k] : null;
  }
  setItem(k, v) {
    this[k] = String(v);
  }
  removeItem(k) {
    delete this[k];
  }
}
globalThis.localStorage = new Store();

const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { preloadModels } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { seedSim, simRandom } = await import('../public/js/game/simrandom.js');
const { StarfighterMode, FACTION_FLEETS } = await import('../public/js/game/sfmode.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const { SfNet } = await import('../public/js/game/sfnet.js');
const { SF_NET_FORMAT } = await import('../public/js/game/sfmodes.js');
const { rosterForFaction } = await import('../public/js/game/sfstats.js');
const { TALLIES, killKind, tallyOf, turretOf } = await import('../public/js/game/sftally.js');
const { followPilot, battleFlown, hearTally, settle } = await import('../public/js/game/sflogbook.js');
const { KEY_OPEN, KILL_KINDS, readStats, resetStats, sumStats, tallyIn, totals } = await import('../public/js/game/sfrecord.js');

const names = new Set(),
  seen = new Set();
for (const f of Object.values(FACTION_FLEETS))
  for (const key of [f.flagship, f.lightFrigate, f.heavyFrigate, f.escort, f.raider, f.convoy, ...f.aiFighters, ...f.aiBombers, ...f.roster.map(r => r.key)]) {
    const t = db.type(key);
    if (t) S.modelsForType(t, null, names, seen);
  }
await preloadModels([...names].filter(Boolean));

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const STEP = 1 / 30;
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);

function world(map, kind, host) {
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent: () => {} });
  ['Rebel', 'Empire'].forEach((f, i) => w.addPlayer(new S.Player(i, w.addTeam(new S.Team(i, f)), { human: !i, credits: 0, color: new THREE.Color(1), name: i ? 'AI' : 'Host' })));
  w.starfighterMode = new StarfighterMode(w, kind);
  if (host) w.starfighterMode.init();
  return w;
}
// The page's part of taking a craft (sfui.js).
function takeControl(w, player, squad, ui) {
  const lead = squad.fighters.find(f => !f.dead),
    D = S.directState();
  D.battlefront = true;
  D.throttle = 1;
  squad.setOrder({ kind: 'idle' });
  squad.direct = D;
  ui.direct = squad;
  ui.ctl = D;
  lead.sfPiloted = true;
  w.setPossessed(player, lead.id);
}
const pickOf = (w, me, n = 0) => rosterForFaction(me.team.factionName).filter(r => !r.bp && !r.hero)[n].key;
const flying = w => (w.possessedByPlayer.get(0) ? w.units.find(u => u.id === w.possessedByPlayer.get(0) && !u.dead) : null);

// One battle with the host's own pilot in it: an enemy craft is held in front of them, whom they shoot at, two seconds
// of every three. `each(w, step)` looks on. (Ships' route searches are limited by a count, not by the clock: a busy
// computer would give another battle.)
async function battle(kind, map, seconds, each = () => {}) {
  S.resetEntityIds();
  seedSim(7);
  const w = world(map, kind, true),
    me = (w.viewer = w.players[0]),
    ui = {},
    mode = w.starfighterMode;
  w.onEvent = (k, d) => {
    if (k === 'sfPlayerSpawned' && d?.player === me && d.squad) takeControl(w, me, d.squad, ui);
  };
  const looks = each.start?.(w, me);
  await w.paths.deterministic();
  mode.beginLiveBattle();
  let mark = null;
  for (let k = 0; k < seconds * 30 && !w.winner; k++) {
    if (k % 30 === 0 && mode.playerState.get(0)?.needsPick) mode.spawnPlayerSquadron(me, pickOf(w, me, Math.floor(k / 900) % 2));
    const lead = flying(w);
    if (lead && !lead.hyper && k > 60) {
      mark = mark && !mark.dead ? mark : w.units.find(u => u.isFighter && !u.dead && !u.hyper && u.player.team !== me.team);
      if (mark) {
        mark.x = lead.x + Math.cos(lead.heading) * 300;
        mark.y = lead.y + Math.sin(lead.heading) * 300;
        mark.z = lead.z;
        ui.ctl.target = ui.ctl.spot = { x: mark.x, y: mark.y, z: mark.z, free: true, hitRadius: 0 };
        ui.ctl.firing = Math.floor(w.time) % 3 < 2;
      }
    }
    each(w, k);
    w.update(STEP);
    looks?.(w, k);
  }
  return { w, me, ui, mode };
}
// Everything a battle came to.
const picture = w => JSON.stringify([w.time, w.units.map(u => [u.id, u.x, u.y, u.z, u.heading, u.health, u.shield]), w.projectiles.length, w.starfighterMode.getScoreboard?.(), simRandom()]);

const maps = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n)),
  small = await loadMap(maps.find(n => /_SPACE_PLANET_/.test(n) && /KUAT/.test(n)).split('\\').pop()),
  large = await loadMap(dynamicName('large', 7));

// --- counted here too, from what the pilot is told and what is on the field
{
  const mine = { shots: 0, hits: 0, kills: 0, deaths: 0 };
  let late = 0; // the pilot's shots in the air when they lost their craft
  const look = () => {};
  look.start = (w, me) => {
    const note = w.pilotNote,
      known = new WeakSet();
    w.pilotNote = function (u, kind, d) {
      if (kind === 'sbfHit' && u.player === me && w.isPossessed(u)) {
        mine.hits++;
        if (d.kill) mine.kills++;
      }
      return note.call(this, u, kind, d);
    };
    // (at point-blank range a shot lands in the very step it is fired, and is gone again when the step ends)
    const fired = [],
      launch = w.launch;
    w.launch = function (...a) {
      const n = w.projectiles.length,
        out = launch.apply(this, a);
      fired.push(...w.projectiles.slice(n));
      return out;
    };
    let had = null;
    return () => {
      const lead = flying(w);
      for (const p of [...fired.splice(0), ...w.projectiles]) {
        if (known.has(p)) continue;
        known.add(p);
        if (p.from?.player === me && (p.from === lead || p.from === had)) mine.shots++;
      }
      if (had?.dead) {
        mine.deaths++;
        late += w.projectiles.filter(p => p.from === had).length;
      }
      had = lead || null;
    };
  };
  const { mode, me } = await battle('flash_action', small, 150, look),
    T = tallyOf(mode, me),
    t = totals(tallyIn(T)),
    board = mode.playerState.get(me.id);
  console.log(`counted here ${JSON.stringify(mine)}, ${late} shots landing late; tally ${t.shots + t.fired} shots, ${t.hits + t.struck} hits, ${t.kills} kills, ${t.deaths} deaths; scoreboard ${board.kills}/${board.assists}/${board.deaths}`);
  assert.ok(mine.kills >= 5 && mine.shots > 100, 'they fought');
  assert.ok(Math.abs(t.shots + t.fired - mine.shots) <= 2, 'shots');
  assert.ok(t.hits + t.struck >= mine.hits && t.hits + t.struck <= mine.hits + late, 'hits');
  assert.ok(t.kills >= mine.kills && t.kills <= mine.kills + late, 'kills');
  assert.equal(t.deaths, mine.deaths, 'deaths');
  assert.ok(board.kills >= T.kills.fighter + T.kills.bomber + T.kills.hero, "the scoreboard's K has them all");
  assert.ok(T.assists <= board.assists);
  assert.ok(T.streak >= 1 && T.streak <= t.kills);
  assert.equal(sum(Object.fromEntries(Object.entries(T.craft).map(([k, c]) => [k, c.kills]))), t.kills);
}

// --- only while the pilot is in control
{
  const { w, me, ui, mode } = await battle('flash_action', small, 20),
    kills = () => sum(tallyOf(mode, me).kills),
    board = () => mode.playerState.get(me.id).kills;
  for (let k = 0; k < 600 && !(flying(w) && !flying(w).hyper); k++) {
    if (mode.playerState.get(0).needsPick) mode.spawnPlayerSquadron(me, pickOf(w, me));
    w.update(STEP);
  }
  const lead = flying(w),
    enemy = () => {
      const e = w.units.find(u => u.isFighter && !u.dead && !u.hyper && u.player.team !== me.team && !u.sfInvincible);
      e.spawnProtectUntil = 0;
      return e;
    },
    kill = (from, u = enemy()) => w.damage(u, 1e6, { from, attacker: me, damageType: 'Damage_Default', shields: false }),
    // what one kill adds: [Pilot Stats, scoreboard]
    adds = act => {
      const a = [kills(), board()];
      act();
      return [kills() - a[0], board() - a[1]];
    };
  assert.ok(lead, 'the pilot is flying');
  const wing = lead.squad.fighters.find(f => f !== lead && !f.dead);
  assert.deepEqual(adds(() => kill(lead)), [1, 1], "the pilot's own kill");
  assert.deepEqual(adds(() => kill(wing)), [0, 1], "a wingman's kill is not the pilot's");

  // an AI pilot has the craft: control not given yet, taken away, or between two craft
  w.setPossessed(me, 0);
  assert.deepEqual(adds(() => kill(lead)), [0, 1], "nor one while the AI has the pilot's craft");
  w.setPossessed(me, lead.id);
  lead.squad.direct = null;
  assert.deepEqual(adds(() => kill(lead)), [0, 1], 'nor one while nobody steers it');
  lead.squad.direct = ui.ctl;
  assert.deepEqual(adds(() => kill(lead)), [1, 1], 'and with control back, it is');

  // a shot fired in control that lands once the AI has the craft
  const shoot = (fire, inFlight = () => {}) => {
    const mark = enemy();
    mark.health = 1;
    mark.shield = 0;
    for (const u of w.units) u.holdFire = u !== lead;
    w.projectiles.length = 0;
    const place = () => Object.assign(mark, { x: lead.x + Math.cos(lead.heading) * 250, y: lead.y + Math.sin(lead.heading) * 250, z: lead.z, hyper: null });
    place();
    lead.pitch = 0;
    fire(mark);
    const p = w.projectiles.at(-1);
    assert.ok(p?.from === lead, 'a shot is in the air');
    inFlight();
    // (straight into the mark, as the step would do it)
    p.x = mark.x;
    p.y = mark.y;
    p.z = mark.z;
    w._hitters = [mark];
    w.strikeAlong = 1;
    w.strikePart = null;
    w.shotStruck(p, 0, p.x, p.y, p.z);
    assert.ok(mark.dead, 'and kills');
  };
  const gun = lead.weapon?.proj || lead.hardpoints.find(h => h.proj)?.proj,
    fire = mark => w.launch(gun, lead, mark, null, lead.x, lead.y, lead.z, gun.str('Damage_Type'), null, { range: 900, damage: 10 });
  const was = totals(tallyIn(tallyOf(mode, me)));
  assert.deepEqual(adds(() => shoot(fire, () => w.setPossessed(me, 0))), [1, 1], "the pilot's shot counts whenever it lands");
  const now = totals(tallyIn(tallyOf(mode, me)));
  assert.deepEqual([now.shots - was.shots, now.hits - was.hits], [1, 1]);
  assert.deepEqual(adds(() => shoot(fire, () => w.setPossessed(me, lead.id))), [0, 1], "an AI pilot's does not, though it lands in control");
  assert.deepEqual(totals(tallyIn(tallyOf(mode, me))).shots, now.shots);

  // the auto-turret: its kills are the pilot's, its shots and hits no part of their accuracy
  const turret = mark => {
    for (const u of w.units) if (u !== mark && u.player.team !== me.team) u.cloaked = true;
    w.updatePlayerAutoTurret(lead, 0, { autoTurretCd: 0 }, { id: 'falcon', hasAutoTurret: true });
    for (const u of w.units) u.cloaked = false;
  };
  const aim = () => (({ shots, hits, fired, struck }) => [shots, hits, fired, struck])(totals(tallyIn(tallyOf(mode, me)))),
    aimed = aim();
  assert.deepEqual(adds(() => shoot(turret)), [1, 1], "an auto-turret's kill is the pilot's");
  assert.deepEqual(aim(), aimed, 'and its shot is not in their accuracy');
  assert.deepEqual([turretOf(mode, me).kills, turretOf(mode, me).hits], [1, 1]);
  assert.deepEqual(adds(() => shoot(turret, () => w.setPossessed(me, 0))), [1, 1], 'whenever it lands');
  w.setPossessed(me, lead.id);
  assert.deepEqual(adds(() => (w.setPossessed(me, 0), shoot(turret), w.setPossessed(me, lead.id))), [0, 1], 'but not one fired while the AI has the craft');
  TALLIES.turret = false;
  assert.deepEqual(adds(() => shoot(turret)), [0, 1], 'nor any with it switched off');
  TALLIES.turret = true;

  // a ground base's building is its own kind, no ship and no damage to ships
  const sum0 = tallyOf(mode, me),
    hut = w.units.find(u => !u.isFighter && !u.dead && u.player.team !== me.team);
  if (hut) {
    hut.sfGround = 1;
    assert.equal(killKind(hut), 'ground');
    hut.spawnProtectUntil = 0;
    hut.sfInvincible = false;
    w.damage(hut, 5, { from: lead, attacker: me, damageType: 'Damage_Default', shields: false });
    assert.equal(totals(tallyIn(tallyOf(mode, me))).damage, totals(tallyIn(sum0)).damage);
    hut.sfGround = 0;
  }

  // an assist is the pilot's own hit
  const ally = w.units.find(u => u.isFighter && !u.dead && u.player.team === me.team && !u.player.human),
    assists = () => [tallyOf(mode, me).assists, mode.playerState.get(me.id).assists],
    assist = by => {
      const [a, b] = assists(),
        e = enemy();
      e.health = e.maxHealth;
      e.spawnProtectUntil = 0;
      w.damage(e, 0.5, { from: by, attacker: me, damageType: 'Damage_Default', shields: false });
      w.damage(e, 1e6, { from: ally, attacker: ally.player, damageType: 'Damage_Default', shields: false });
      const [c, d] = assists();
      return [c - a, d - b];
    };
  assert.deepEqual(assist(lead), [1, 1]);
  assert.deepEqual(assist(wing), [0, 1]);

  // a death while the AI has the craft is not theirs; one in control is, and says what did it
  const deaths = () => sum(tallyOf(mode, me).deaths),
    before = deaths();
  lead.spawnProtectUntil = 0;
  lead.invulnerable = false;
  w.damage(lead, 1e6, { from: enemy(), attacker: w.players[1], damageType: 'Damage_Default', shields: false });
  assert.equal(deaths(), before + 1);
  for (let k = 0; k < 300 && !flying(w); k++) {
    if (mode.playerState.get(0).needsPick) mode.spawnPlayerSquadron(me, pickOf(w, me));
    w.update(STEP);
  }
  assert.ok(flying(w), 'the pilot has their next craft');
}

// --- the battle is the same with the tally and without
for (const [kind, map, seconds] of [['flash_action', small, 60], ['deep_strike', small, 45], ['bf2_fleet_battle', large, 30]]) {
  const run = async on => {
    TALLIES.on = on;
    const marks = [],
      r = await battle(kind, map, seconds, (w, k) => k % 150 === 0 && marks.push(JSON.stringify(w.units.map(u => [u.id, u.x, u.y, u.health])))),
      T = tallyOf(r.mode, r.me);
    TALLIES.on = true;
    return { T, marks, end: picture(r.w) };
  };
  const a = await run(true),
    b = await run(false);
  assert.ok(totals(tallyIn(a.T)).shots > 20, `${kind}: with the tally, it counts`);
  assert.equal(b.T, null, `${kind}: without, it does not`);
  for (let i = 0; i < a.marks.length; i++) assert.ok(a.marks[i] === b.marks[i], `${kind}: the same battle ${i * 5} s in`);
  assert.ok(a.end === b.end, `${kind}: to its end, its scores and its random numbers`);
}

// --- a joined pilot
class Link {
  constructor() {
    this.queue = [];
    this.t = 0;
  }
  session(role, id) {
    const link = this,
      on = {};
    return (this[role] = {
      id,
      on(ev, fn) {
        (on[ev] ||= []).push(fn);
        return () => (on[ev] = on[ev].filter(f => f !== fn));
      },
      emit(ev, ...a) {
        for (const f of on[ev] || []) f(...a);
      },
      send(peer, msg) {
        link.queue.push({ at: link.t + 0.06, to: role === 'host' ? 'client' : 'host', from: id, msg: JSON.parse(JSON.stringify(msg)) });
      },
      sendFast(peer, msg) {
        this.send(peer, msg);
      },
      sendBytes(peer, bytes, text) {
        this.send(peer, text());
      },
      admit() {},
      kick() {},
      askPassword() {},
      linkMode: () => 'direct'
    });
  }
  pump(t) {
    this.t = t;
    const due = this.queue.filter(m => m.at <= t);
    this.queue = this.queue.filter(m => m.at > t);
    for (const m of due) this[m.to].emit('message', m.from, m.msg);
  }
}

function joined(how) {
  S.resetEntityIds();
  seedSim(7);
  resetStats();
  const H = world(small, 'flash_action', true),
    hm = H.starfighterMode,
    link = new Link(),
    hostNet = new SfNet({ world: H, setup: { starfighterMode: 'flash_action', players: [], seed: 77 }, message() {} }, { role: 'host', session: link.session('host', 0), now: () => link.t * 1000 });
  hm.beginLiveBattle();
  hostNet.start();
  let t = 0;
  for (; t < 6; t += STEP) H.update(STEP);
  const C = world(small, 'flash_action', false),
    ui = {},
    page = { world: C, setup: { starfighterMode: 'flash_action', seed: 77 }, ui, renderer: { camera: { position: { x: 0, y: 0, z: 0 } } }, message() {} },
    net = new SfNet(page, { role: 'client', session: link.session('client', 1), now: () => link.t * 1000 });
  page.sfNet = net;
  globalThis.game = page;
  hostNet.peerOf(1, 'Joiner');
  link.client.send(0, { k: 'hello', name: 'Joiner', fmt: SF_NET_FORMAT });
  link.client.send(0, { k: 'sf-side', team: 1 });
  C.onEvent = (k, d) => {
    if (k !== 'sfPlayerSpawned' || d?.player?.peer !== 1 || !d.squad) return;
    page.human = d.player;
    takeControl(C, d.player, d.squad, ui);
    followPilot(page);
  };
  // (seated first, as the game list's join does, then the page's battle starts)
  link.pump(t);
  net.start();
  link.pump(t);
  let picked = false,
    seat = null,
    mark = null;
  const step = () => {
    H.update(STEP);
    link.pump((t += STEP));
    C.update(STEP);
    const me = C.players.find(p => p.human && p.peer === 1);
    seat ||= H.players.find(p => p.human && p.peer === 1);
    if (me && net.ready && !picked) {
      picked = true;
      C.starfighterMode.spawnPlayerSquadron(me, pickOf(C, me));
    }
    const lead = ui.direct?.fighters.find(f => !f.dead && C.isPossessed(f)),
      hl = lead && H.units.find(u => u.id === lead.id && !u.dead);
    if (!lead || !hl || lead.hyper || hl.hyper) return;
    hl.invulnerable = true;
    mark = mark && !mark.dead ? mark : H.units.find(u => u.isFighter && !u.dead && !u.hyper && u.player.team !== seat.team);
    if (!mark) return;
    Object.assign(mark, { x: hl.x + Math.cos(hl.heading) * 300, y: hl.y + Math.sin(hl.heading) * 300, z: hl.z });
    ui.ctl.target = ui.ctl.spot = { x: lead.x + Math.cos(lead.heading) * 300, y: lead.y + Math.sin(lead.heading) * 300, z: lead.z, free: true, hitRadius: 0 };
    ui.ctl.firing = Math.floor(t) % 3 < 2;
  };
  for (let k = 0; k < 40 * 30; k++) step();
  const host = totals(tallyIn(tallyOf(hm, seat)));
  assert.ok(host.kills > 0 && host.shots > 50, `the host counts for them (${host.kills} kills, ${host.shots} shots)`);
  assert.equal(tallyOf(C.starfighterMode, page.human), null, 'their page counts nothing itself');
  assert.equal(tallyOf(hm, H.players[0]), null, 'and the host who never flew has none');
  return { host, page, ...how({ H, hm, C, link, hostNet, net, page, step, seat }) };
}
const only = () => sumStats(readStats());
{
  // the battle is won: the last tally is the whole of it
  const { page, host } = joined(({ hm, H, page, step, seat }) => {
    // (a host whose news makes no sense ends nothing, and what it says next is what counts)
    for (const news of [null, 5, 'x', { end: 'x', kills: { fighter: 1e300 }, craft: { nope: { shots: 5 } } }, { end: 99, craft: [] }]) hearTally(page, news);
    step();
    hm.declareVictory(hm.teamState.get(seat.team.id));
    for (let k = 0; k < 15; k++) step();
    assert.equal(page.world.winner?.id, seat.team.id);
    // (shots in the air when it was won have landed since)
    return { host: totals(tallyIn(tallyOf(hm, seat))) };
  });
  const F = battleFlown(page),
    s = only();
  assert.deepEqual([F.facts.result, F.facts.mp, F.added.sum.kills, F.added.sum.shots], ['win', true, host.kills, host.shots], "the page has the host's count");
  assert.deepEqual([s.battles, s.won, s.kills, s.hits], [1, 1, host.kills, host.hits]);
  battleFlown(page);
  settle();
  assert.equal(only().battles, 1, 'once');
}
{
  // they leave: what was counted stays, as a battle left
  const { page, host } = joined(({ net, page }) => (net.stop(), (page.world = page.human = null), (globalThis.game = null), {}));
  settle();
  const s = only();
  assert.deepEqual([s.battles, s.won, s.lost, s.left], [1, 0, 0, 1]);
  assert.ok(s.kills <= host.kills && s.shots > 0 && s.shots >= host.shots * 0.6, `at most the last 2 seconds are lost (${s.shots} of ${host.shots} shots)`);
  settle();
  assert.equal(only().battles, 1);
  assert.equal(Object.keys(localStorage).filter(k => k.startsWith(KEY_OPEN)).length, 0);
}
{
  // the host quits, or the link is lost
  joined(({ link }) => (link.client.emit('closed'), (globalThis.game = null), {}));
  settle();
  assert.deepEqual([only().battles, only().left], [1, 1]);
}
console.log('sf tally ok');
process.exit(0);
