// A pilot's way in to a ground raid (public/js/game/sflandraid.js flyInstead): there is no hyperspace over land. From the
// first frame of it to well after the craft is the pilot's, nothing jumps: not their craft, nor any wingman's, nor the
// chase view or the cockpit's, by more than those do in ordinary flight. On the page that runs the battle, and on one that
// joined it over a link with a little delay.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openGame } from './megfs.mjs';
import { withMade } from './sf-made.mjs';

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
withMade();
globalThis.document ||= { addEventListener() {}, removeEventListener() {}, pointerLockElement: null };

const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { preloadModels } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode, FACTION_FLEETS } = await import('../public/js/game/sfmode.js');
const { SF_NET_FORMAT } = await import('../public/js/game/sfmodes.js');
const { SfNet } = await import('../public/js/game/sfnet.js');
const { rosterForFaction } = await import('../public/js/game/sfstats.js');
const { Arrivals, RAID, arrivalSight, drawnTo, layRaid } = await import('../public/js/game/sflandraid.js');
const { handAt, handOf, lengthOf } = await import('../public/js/game/sflandhand.js');
const { ClearView, ownCraft } = await import('../public/js/game/sflandcam.js');
const { ChaseView } = await import('../public/js/game/chaseview.js');
const { uiMethods } = await import('../public/js/game/sfui.js');

const STEP = 1 / 30,
  LATENCY = 0.06,
  SIDES = ['Rebel', 'Empire'],
  FILE = '_MP_LAND_DANTOOINE.TED',
  nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined }),
  wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

const names = new Set(),
  seen = new Set();
for (const k of ['REBEL', 'EMPIRE']) {
  const f = FACTION_FLEETS[k];
  for (const key of [...f.aiFighters, ...f.aiBombers, ...f.roster.map(r => r.key)]) if (db.type(key)) S.modelsForType(db.type(key), null, names, seen);
}
await preloadModels([...names].filter(Boolean));

async function lay() {
  const map = { objects: [], playMin: [-1, -1], playMax: [1, 1], file: 'x' },
    setup = { starfighterMode: 'deep_strike', teamFactions: SIDES, seed: 7, sfOptions: { attackerTeam: 0, variant: 'ground', landMap: FILE } };
  await layRaid(map, setup);
  return { map, setup };
}
function world(map, options, human) {
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent() {} });
  SIDES.forEach((f, i) => w.addPlayer(new S.Player(i, w.addTeam(new S.Team(i, f)), { human: i === human, credits: 0, color: new THREE.Color(1), name: 'P' + i })));
  w.starfighterMode = new StarfighterMode(w, 'deep_strike', { ...options });
  return w;
}

// A pilot's page: it takes the craft it is given, holds the stick still (`steer`: what it does with it later on), and has
// both views as the page draws them.
class Page {
  constructor(w) {
    this.w = w;
    this.rows = [];
    this.views = ['chase', 'cockpit'].map(mode => {
      const chase = new ChaseView({});
      chase.showReticle = () => {};
      const r = { chase, camera: new THREE.PerspectiveCamera(50, 1.78, 1, 60000), sfLandView: {}, cameraOverride: null };
      return { r, mode, clear: new ClearView(w.sfLand), ui: { ...uiMethods({ rideFrac: () => 0 }), r, world: w, flightInput: { cameraMode: mode }, sfNeedChaseEnter: true } };
    });
    w.onEvent = (k, d) => {
      if (k !== 'sfPlayerSpawned' || !d?.player?.human || !d.squad || (w === H) !== (d.player.id === 0)) return;
      const D = S.directState();
      D.battlefront = true;
      D.throttle = 0.66;
      d.squad.setOrder({ kind: 'idle' });
      d.squad.direct = D;
      this.D = D;
      this.squad = d.squad;
      const lead = d.squad.fighters[0];
      lead.sfPiloted = true;
      w.setPossessed(d.player, lead.id);
    };
  }
  look(t) {
    const lead = this.squad?.fighters[0];
    if (!lead || lead.dead) return;
    const row = { t, fly: !!lead.hyper, sight: arrivalSight(lead, this.w.time), hyperFrac: 0, craft: this.squad.fighters.map(u => [u.x, u.y, u.z, u.heading, u.pitch || 0, u.roll || 0, u.speed, u.dead]), views: [] };
    for (const { r, mode, clear, ui } of this.views) {
      const C = r.chase,
        D = this.D;
      C.setFlightPose(lead.x, lead.y, lead.z, lead.heading, lead.pitch || 0, lead.roll || 0, mode, 0.66, 0, D.turn || 0, D.pitch || 0, D.roll || 0, lead.type.name, lead.speed);
      if (lead.hyper) {
        assert.ok(lead.hyper.fly, 'they fly in');
        assert.ok(this.squad.fighters.every(u => !u.hyper || u.hyper.dark === 0), 'and their hulls are lit');
        ui.flyInView(lead);
      } else assert.ok(!ui.sfNeedChaseEnter, 'the view was with the craft all the way in');
      assert.equal(r.cameraOverride, null, 'no other camera has the view');
      row.hyperFrac = Math.max(row.hyperFrac, C.hyperFrac || 0);
      C.frameAt = performance.now();
      C.frame(r.camera, 0, 0, 0, null, null, this.w);
      if (mode === 'chase') clear.step(r.camera, STEP, ownCraft(C));
      const c = r.camera,
        at = c.position,
        d = c.getWorldDirection(new THREE.Vector3());
      row.views.push([at.x - lead.x, at.y - lead.y, at.z - lead.z, Math.atan2(d.y, d.x), Math.asin(d.z), 0, c.fov]);
    }
    this.rows.push(row);
  }
}

// How unevenly a thing goes at row `i`: the change, from one step to the next, of how far it moved and how far it turned.
const uneven = (a, b, c) => {
  const move = Math.hypot(...[0, 1, 2].map(k => c[k] - 2 * b[k] + a[k])),
    turn = Math.max(...[3, 4, 5].map(k => Math.abs(wrap(c[k] - b[k]) - wrap(b[k] - a[k]))));
  return { move, turn, rate: Math.abs(c[6] - b[6]) };
};
function worst(rows, pick) {
  const out = { move: 0, turn: 0, rate: 0, at: {} };
  for (let i = 2; i < rows.length; i++) {
    const v = uneven(pick(rows[i - 2]), pick(rows[i - 1]), pick(rows[i]));
    for (const k of ['move', 'turn', 'rate']) if (v[k] > out[k]) (out[k] = v[k]), (out.at[k] = rows[i].t);
  }
  return out;
}

const { map, setup } = await lay();
S.resetEntityIds();
seedSim(11);
const H = world(map, setup.sfOptions, 0);
H.starfighterMode.init();
H.starfighterMode.beginLiveBattle();
const queue = [],
  ends = {};
let t = 0;
performance.now = () => 1000 + t * 1000; // (the page's clock is the battle's)
const session = role => {
  const on = { message: [], bytes: [], join: [], leave: [], closed: [] },
    post = (kind, m) => queue.push({ at: t + LATENCY, role, kind, m });
  return (ends[role] = {
    id: role === 'host' ? 0 : 1,
    on: (ev, fn) => (on[ev].push(fn), () => {}),
    emit: (ev, ...a) => on[ev].forEach(f => f(...a)),
    send: (peer, m) => post('message', JSON.stringify(m)),
    sendFast: (peer, m) => post('message', JSON.stringify(m)),
    sendBytes: (peer, b) => post('bytes', b.slice().buffer),
    admit() {},
    kick() {},
    askPassword() {},
    linkMode: () => 'direct'
  });
};
const pump = () => {
  for (const q of queue.splice(0, queue.findIndex(m => m.at > t) < 0 ? queue.length : queue.findIndex(m => m.at > t)))
    ends[q.role === 'host' ? 'client' : 'host'].emit(q.kind, q.role === 'host' ? 0 : 1, q.kind === 'message' ? JSON.parse(q.m) : q.m);
};
const now = () => t * 1000,
  hostNet = new SfNet({ world: H, setup: { starfighterMode: 'deep_strike', players: [], teamFactions: SIDES, sfOptions: setup.sfOptions }, message() {} }, { role: 'host', session: session('host'), now });
hostNet.start();
for (; t < 6; t += STEP) H.update(STEP);

const { map: own } = await lay(),
  C = world(own, setup.sfOptions, -1),
  eye = { x: 0, y: 0, z: 600 },
  net = new SfNet({ world: C, setup: { starfighterMode: 'deep_strike', sfOptions: setup.sfOptions }, ui: {}, renderer: { camera: { position: eye } }, message() {} }, { role: 'client', session: session('client'), now });
hostNet.peerOf(1, 'Joiner');
ends.client.send(0, { k: 'hello', name: 'Joiner', fmt: SF_NET_FORMAT });
ends.client.send(0, { k: 'sf-side', team: 0 });
t += LATENCY;
pump();
net.start();
const pages = { host: new Page(H), joined: new Page(C) };
net.game.ui = pages.joined.ui = { direct: null, ctl: null };
let asked = false;
const spawn = (w, me) => w.starfighterMode.spawnPlayerSquadron(me, rosterForFaction(me.team.factionName).find(r => !r.bp && !r.hero && /X-?wing/i.test(r.key)).key);
const end = t + 25;
for (; t < end; t += STEP) {
  H.update(STEP);
  pump();
  C.update(STEP);
  const P = pages.joined,
    me = C.players.find(p => p.human && p.peer === 1);
  if (P.squad) Object.assign(net.game.ui, { direct: P.squad, ctl: P.D }, Object.assign(eye, { x: P.squad.fighters[0].x, y: P.squad.fighters[0].y, z: P.squad.fighters[0].z }) && null);
  if (!asked && me && net.ready) {
    asked = true;
    assert.ok(spawn(H, H.players[0]).ok, 'the host picks a craft');
    spawn(C, me);
  }
  for (const p of Object.values(pages)) {
    p.look(t);
    // (long after, a hard turn and a climb: what ordinary flight does to the same views)
    const down = p.rows.findLast(r => r.fly)?.t;
    if (p.D && down && t > down + 5) (p.D.turn = Math.sin((t - down) * 2) > 0 ? 1 : -1), (p.D.pitch = t > down + 8 ? 0.8 : 0);
  }
}

for (const [name, p] of Object.entries(pages)) {
  const first = p.rows.find(r => r.sight && !r.sight.held),
    down = p.rows.findLast(r => r.fly).t,
    way = p.rows.filter(r => !r.sight?.held && r.t < down + 2 + STEP / 2),
    after = p.rows.filter(r => r.t > down + 5.5 && r.t < down + 11);
  const long = down - way[0].t;
  assert.ok(first.fly && long > RAID.own.first - 0.15 && long < RAID.own.first + 0.1, `${name}: the first way in is as long as it should be (${long.toFixed(2)} s)`);
  assert.equal(Math.max(...p.rows.map(r => r.hyperFrac)), 0, `${name}: with no hyperspace`);
  assert.equal(first.sight.cloud, 1, `${name}: it starts in cloud`);
  // (from the first of it on, each craft has its own place in the squadron, all pointing one way)
  for (const c of first.craft.slice(1)) assert.ok(Math.hypot(c[0] - first.craft[0][0], c[1] - first.craft[0][1]) < 260 && Math.abs(wrap(c[3] - first.craft[0][3])) < 0.12, `${name}: in formation from the start`);
  if (process.env.SHOW > 1) for (const r of p.rows.filter(r => r.t < down + 0.4)) console.log(name, (r.t - down).toFixed(2), +r.fly, r.sight ? +r.sight.held : '-', r.sight?.cloud.toFixed(2), r.craft[0].slice(0, 7).map(v => v.toFixed(2)).join(' '), '|', r.craft[1].slice(0, 7).map(v => v.toFixed(2)).join(' '), '|', r.views[0].map(v => v.toFixed(2)).join(' '));
  const look = { 'the pilot': r => r.craft[0], 'the chase view': r => r.views[0], 'the cockpit view': r => r.views[1] };
  for (let k = 1; k < first.craft.length; k++) look['wingman ' + k] = r => r.craft[k];
  for (const [what, pick] of Object.entries(look)) {
    const w = worst(way, pick),
      n = worst(after, pick);
    if (process.env.SHOW) console.log(name.padEnd(7), what.padEnd(17), 'way in', w.move.toFixed(2), w.turn.toFixed(4), w.rate.toFixed(2), JSON.stringify(Object.values(w.at).map(v => +(v - down).toFixed(2))), ' flight', n.move.toFixed(2), n.turn.toFixed(4), n.rate.toFixed(2));
    // (the dive slows evenly, by a little over a unit a step at its steepest; a jump is several units, or a turn)
    assert.ok(w.move < 1.5 && w.turn < 0.004, `${name}: ${what} does not jump on the way in (${w.move.toFixed(2)} units, ${w.turn.toFixed(3)} at ${JSON.stringify(w.at)})`);
    const end = worst(way.filter(r => r.t > down - 0.7), pick);
    assert.ok(end.move < 0.5, `${name}: nor as it becomes the pilot's (${end.move.toFixed(2)} units)`);
    assert.ok(w.rate < Math.max(1, n.rate * 1.1), `${name}: nor does its speed or its width of view (${w.rate.toFixed(2)})`);
  }
  // the wingmen stay about their places until they are let go, each in its own way: none keeps step with another, or goes as
  // near one as to touch it
  const L = lengthOf(p.squad.fighters[1]),
    hold = p.rows.filter(r => r.t > down - 2.2 && r.t < down + RAID.keep - 0.1),
    c = Math.cos(first.craft[0][3]),
    s = Math.sin(first.craft[0][3]),
    beside = (r, k) => {
      const [x, y, z] = [0, 1, 2].map(i => r.craft[k][i] - r.craft[0][i]);
      return [x * c + y * s, y * c - x * s, z];
    };
  p.own = [];
  if (process.env.SHOW && name === 'host') for (const r of p.rows.filter(r => r.t > down - 4 && r.t < down + 8)) console.log('CURVE ' + JSON.stringify({ t: r.t - down, c: r.craft.slice(1).map((c, i) => [...beside(r, i + 1), c[5]]) }));
  for (let k = 1; k < first.craft.length; k++) {
    const seen = hold.map(r => beside(r, k)),
      mean = i => seen.reduce((a, v) => a + v[i], 0) / seen.length,
      spread = i => Math.max(...seen.map(v => v[i])) - Math.min(...seen.map(v => v[i]));
    p.own.push({ up: seen.map(v => v[2]), bank: hold.map(r => r.craft[k][5]), at: [mean(0), mean(1), mean(2)] });
    if (process.env.SHOW) console.log(name.padEnd(7), 'wingman', k, 'about', p.own.at(-1).at.map(v => v.toFixed(1)).join(' '), ' goes', [0, 1, 2].map(i => spread(i).toFixed(1)).join(' '), ' banks', (Math.max(...p.own.at(-1).bank) - Math.min(...p.own.at(-1).bank)).toFixed(3), 'length', L.toFixed(1));
    assert.ok([0, 1, 2].every(i => spread(i) < L * 1.3), `${name}: wingman ${k} keeps about its place (${[0, 1, 2].map(i => spread(i).toFixed(1))})`);
    assert.ok(spread(2) > L * 0.1 && spread(2) + spread(1) > L * 0.2, `${name}: wingman ${k} moves about it`);
    for (let o = 0; o < k; o++) {
      const gap = Math.min(...p.rows.filter(r => r.t >= way[0].t && r.t < down + RAID.keep).map(r => Math.hypot(...[0, 1, 2].map(i => r.craft[k][i] - r.craft[o][i]))));
      assert.ok(gap > L * 1.05, `${name}: craft ${o} and ${k} stay clear of each other (${gap.toFixed(1)} apart, they are ${L.toFixed(1)} long)`);
    }
  }
  const alike = (a, b) => {
    const m = v => v.reduce((x, y) => x + y, 0) / v.length,
      [p, q] = [m(a), m(b)];
    return a.reduce((x, v, i) => x + (v - p) * (b[i] - q), 0) / Math.sqrt(a.reduce((x, v) => x + (v - p) ** 2, 0) * b.reduce((x, v) => x + (v - q) ** 2, 0));
  };
  for (let a = 0; a < p.own.length; a++)
    for (let b = 0; b < a; b++) {
      const [A, B] = [p.own[a], p.own[b]],
        both = Math.min(alike(A.up, B.up), alike(A.bank, B.bank));
      if (process.env.SHOW) console.log(name.padEnd(7), 'wingmen', b + 1, a + 1, 'alike in height', alike(A.up, B.up).toFixed(2), 'in bank', alike(A.bank, B.bank).toFixed(2));
      assert.ok(both < 0.9, `${name}: wingmen ${b + 1} and ${a + 1} do not move as one`);
      assert.ok(Math.abs(A.at[0] - B.at[0]) + Math.abs(Math.abs(A.at[1]) - Math.abs(B.at[1])) + Math.abs(A.at[2] - B.at[2]) > L * 0.2, `${name}: wingmen ${b + 1} and ${a + 1} are no mirror of each other`);
    }
}
// A pilot waits no longer where they come in far inside the map's edge, and less each time after the first.
{
  const M = H.starfighterMode,
    ps = M.playerState.get(H.players[0].id),
    ways = [];
  M.stagePoint = M.landLaunch = () => ({ x: 0, y: 0, z: 900, heading: 0 });
  for (const first of [true, false]) {
    for (const f of ps.squad.fighters) if (!f.dead) H.removeUnit(f);
    Object.assign(ps, { squad: null, respawnTimer: 0, flewIn: !first });
    assert.ok(spawn(H, H.players[0]).ok, 'the pilot picks another craft');
    const lead = ps.squad.fighters[0];
    assert.ok(Math.hypot(lead.hyper.tx, lead.hyper.ty) < 400, 'it comes in over the middle of the map');
    let s = 0;
    for (; lead.hyper && s < 20; s += STEP) H.update(STEP);
    ways.push(s);
  }
  assert.ok(Math.abs(ways[0] - RAID.own.first) < 0.1 && Math.abs(ways[1] - RAID.own.again) < 0.1 && ways[1] < ways[0], `a pilot waits ${ways.map(v => v.toFixed(2))} s`);
}
// Nor do craft of any size, in a squadron of any, come near enough to touch, from the places they have (flyInstead).
for (const n of [2, 3, 5, 6, 7, 12])
  for (const visualRadius of [7, 11, 16])
    for (let seed = 0; seed < 60; seed++) {
      const crew = Array.from({ length: n }, (_, k) => ({ id: seed * 37 + k, visualRadius, player: { human: true }, world: { sfLand: { seed: seed * 7919 } } }));
      for (const u of crew) u.squad = { fighters: crew };
      const hands = crew.map(u => handOf(u, {}));
      for (let t = -4; t < 4; t += 0.4) {
        const at = hands.map((H, k) => {
          if (!H) return [0, 0, 0];
          const pair = Math.ceil(k / 2),
            w = handAt(H, t);
          return [40 + pair * 32 + w.x, (k % 2 ? 1 : -1) * (10 + pair * 26) + w.y, 2 + pair * 3 + w.z];
        });
        for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) assert.ok(Math.hypot(...[0, 1, 2].map(i => at[a][i] - at[b][i])) > visualRadius * 2, `${n} craft ${visualRadius * 2} long stay clear of each other (seed ${seed}, ${b} and ${a})`);
      }
    }
// Every page has the same way for a craft, whoever it is; and another arrival, or another battle, has another.
{
  const all = [];
  for (const [seed, first] of [[5, 100], [5, 200], [6, 100]]) {
    const crew = [0, 1, 2, 3, 4].map(k => ({ id: first + k, visualRadius: 11, player: { human: true }, world: { sfLand: { seed } } }));
    for (const u of crew) u.squad = { fighters: crew };
    assert.equal(handOf(crew[0], {}), null, 'the pilot of the squadron flies where they look');
    const ways = () => crew.slice(1).map(u => JSON.stringify([-2, -1, 0, 1].map(t => handAt(handOf(u, {}), t).z)));
    assert.deepEqual(ways(), ways(), 'the same from the same numbers');
    all.push(...ways());
  }
  assert.equal(new Set(all).size, all.length, 'no two are alike');
}
// The cloud thins evenly in every picture, at any speed they are drawn, though the battle only steps 30 times a second.
for (const hz of [60, 144]) {
  const seen = [];
  let f = 0,
    owed = 0,
    was = null;
  for (let i = 0; i < 4.6 * hz; i++) {
    for (owed += 1 / hz; owed >= 1 / 30 - 1e-9; owed -= 1 / 30) f++;
    if (f < 2) continue;
    was = drawnTo(was, f, 1 / hz);
    seen.push(arrivalSight({ hyper: { fly: 1, f } }, 0, was).cloud);
  }
  const step = seen.slice(1).map((k, i) => seen[i] - k),
    most = Math.max(...step);
  assert.ok(seen[0] === 1 && seen.at(-1) === 0 && step.every((d, i) => d >= 0 && (!i || Math.abs(d - step[i - 1]) < most * 0.2)), `the cloud thins evenly at ${hz} pictures a second`);
}
// Another pilot's craft does not appear out of nothing: first the cloud, then the craft in it, then the cloud is gone. One that
// comes from far outside has none.
{
  const own = (u, lead) => {
      const A = new Arrivals(),
        seen = [];
      for (let left = u.way, time = 5; left > 0; left -= 1 / 30, time += 1 / 30) {
        u.hyper = { fly: 1, f: 150 - left * 30 };
        seen.push(A.look(u, time, lead));
      }
      return seen;
    },
    far = own({ way: RAID.inside + RAID.outside });
  assert.ok(far.every(s => !s), 'no cloud for one from outside');
  // (a joined page's pilot is there up to three frames before the last of their squadron)
  const squad = {};
  assert.ok(own({ way: 0.1, squad }, { squad }).every(s => !s), "no wingman of the page's own pilot is hidden");
  assert.ok(own({ way: 0.1, squad }, { squad: {} })[0].unseen, "another pilot's is");
  for (const way of [RAID.own.first, RAID.own.again]) {
    const seen = own({ way });
    assert.ok(seen[0].unseen && seen[0].cloud === 0, 'nothing at first');
    const out = seen.findIndex(s => !s.unseen);
    assert.ok(out > 3 && out < 12 && seen[out].cloud > 0.65, `the craft is there once the cloud hides it (${seen[out].cloud.toFixed(2)})`);
    assert.ok(seen.slice(out).every(s => !s.unseen) && seen.at(-1).cloud === 0, 'and the cloud goes');
    assert.ok(seen.every((s, i) => !i || Math.abs(s.cloud - seen[i - 1].cloud) < 0.2), 'evenly');
  }
}
console.log('land arrival ok: no hyperspace, each wingman in its own way, and no jump of a craft or a view on the way in, on the host and a joined page');
process.exit(0);
