// A pilot's own squadron out of hyperspace (public/js/game/sfwingin.js), and its Sword and Shield formations: each wingman
// rides the tunnel in the pilot's view with its own hand, comes out at its own moment, some before the pilot and some after,
// and is nowhere moved in a jump beside them; and one that keeps formation is never quite still, never far from its place
// and never in step with another. The chase view is the flight view by the time the craft is the pilot's: nothing in it jumps
// as the tunnel ends. On the page that runs the battle, and on one that joined it over a link.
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
const { driftAt, lengthOf } = await import('../public/js/game/sflandhand.js');
const { dropIn, fallBack, placeOf, waitOf } = await import('../public/js/game/sfwingin.js');
const { formationOffset } = await import('../public/js/game/pilotai/index.js');
const { ChaseView } = await import('../public/js/game/chaseview.js');
const { uiMethods } = await import('../public/js/game/sfui.js');
const { loadMap } = await import('../public/js/ted.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');

const STEP = 1 / 30,
  LATENCY = 0.06,
  SIDES = ['Rebel', 'Empire'],
  nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined }),
  wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

const names = new Set(),
  seen = new Set();
for (const k of ['REBEL', 'EMPIRE']) {
  const f = FACTION_FLEETS[k];
  for (const key of [...f.aiFighters, ...f.aiBombers, ...f.roster.map(r => r.key)]) if (db.type(key)) S.modelsForType(db.type(key), null, names, seen);
}
await preloadModels([...names].filter(Boolean));

const setup = { starfighterMode: 'flash_action', teamFactions: SIDES, seed: 7, sfOptions: {} },
  lay = () => loadMap(dynamicName('small', 7));
function world(map, options, human) {
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent() {} });
  SIDES.forEach((f, i) => w.addPlayer(new S.Player(i, w.addTeam(new S.Team(i, f)), { human: i === human, credits: 0, color: new THREE.Color(1), name: 'P' + i })));
  w.starfighterMode = new StarfighterMode(w, 'flash_action', { ...options });
  return w;
}

// A pilot's page: it takes the craft it is given and holds the stick still.
class Page {
  constructor(w) {
    this.w = w;
    this.rows = [];
    const chase = new ChaseView({});
    chase.showReticle = () => {};
    this.r = { chase, camera: new THREE.PerspectiveCamera(50, 1.78, 1, 60000), cameraOverride: null };
    this.views = { ...uiMethods({ rideFrac: () => 0.8 }), r: this.r, world: w, flightInput: { cameraMode: 'chase' }, sfNeedChaseEnter: true };
    w.onEvent = (k, d) => {
      if (k !== 'sfPlayerSpawned' || !d?.player?.human || !d.squad || (w === H) !== (d.player.id === 0)) return;
      const D = S.directState();
      D.battlefront = true;
      D.throttle = 0.66;
      D.wingmanMode = 3;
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
    const c = Math.cos(lead.heading),
      s = Math.sin(lead.heading);
    // (the chase view, as the page draws it: sfui.js)
    const { r, views: ui } = this,
      cam = r.camera;
    r.chase.setFlightPose(lead.x, lead.y, lead.z, lead.heading, lead.pitch || 0, lead.roll || 0, 'chase', 0.66, 0, 0, 0, 0, lead.type.name, lead.speed);
    if (lead.hyper) ui.rideInView(lead);
    else (assert.ok(!ui.sfNeedChaseEnter, 'the flight view has the craft before the tunnel ends'), (r.cameraOverride = null));
    r.chase.frameAt = performance.now();
    if (r.cameraOverride) r.cameraOverride(STEP);
    else r.chase.frame(cam, 0, 0, 0, null, null, this.w);
    const d = cam.getWorldDirection(new THREE.Vector3()),
      e = [cam.position.x - lead.x, cam.position.y - lead.y];
    this.rows.push({
      t,
      view: [e[0] * c + e[1] * s, e[1] * c - e[0] * s, cam.position.z - lead.z, wrap(Math.atan2(d.y, d.x) - lead.heading) * 100, Math.asin(d.z) * 100],
      out: !lead.hyper,
      form: this.D.wingmanFormation,
      crew: this.squad.fighters.slice(1).map(u => {
        const x = u.x - lead.x,
          y = u.y - lead.y;
        return { at: [x * c + y * s, y * c - x * s, u.z - lead.z], roll: u.roll || 0, way: wrap(u.heading - lead.heading), out: !u.hyper, drop: u.hyper ? dropIn(u, lead) : null, back: u.hyper ? fallBack(u, lead) || 0 : 0 };
      })
    });
  }
}

const map = await lay();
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
  hostNet = new SfNet({ world: H, setup: { starfighterMode: 'flash_action', players: [], teamFactions: SIDES, sfOptions: setup.sfOptions }, message() {} }, { role: 'host', session: session('host'), now });
hostNet.start();
for (; t < 6; t += STEP) H.update(STEP);

const C = world(await lay(), setup.sfOptions, -1),
  eye = { x: 0, y: 0, z: 600 },
  net = new SfNet({ world: C, setup: { starfighterMode: 'flash_action', sfOptions: setup.sfOptions }, ui: {}, renderer: { camera: { position: eye } }, message() {} }, { role: 'client', session: session('client'), now });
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
const end = t + 54;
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
    // (then Sword, and Shield)
    const out = p.rows.find(r => r.out)?.t;
    if (p.D && out) p.D.wingmanFormation = t < out + 20 ? 0 : 2;
    for (const u of p.squad?.fighters || []) if (!u.dead) (u.health = u.maxHealth), (u.shield = u.maxShield);
  }
}


const span = a => Math.max(...a) - Math.min(...a),
  alike = (a, b) => {
    const m = v => v.reduce((x, y) => x + y, 0) / v.length,
      [p, q] = [m(a), m(b)];
    return a.reduce((x, v, i) => x + (v - p) * (b[i] - q), 0) / Math.sqrt(a.reduce((x, v) => x + (v - p) ** 2, 0) * b.reduce((x, v) => x + (v - q) ** 2, 0));
  };
for (const [name, p] of Object.entries(pages)) {
  const L = lengthOf(p.squad.fighters[1]),
    n = p.rows[0].crew.length,
    out = p.rows.find(r => r.out).t,
    ride = p.rows.filter(r => r.t > p.rows[0].t + 0.1 && r.t < out + 1.3);
  assert.ok(out - p.rows[0].t > 3 && n >= 3, `${name}: the squadron is there through the tunnel`);
  // (the view: how far it goes in the ride's last second and the first of the flight, and its sharpest change from step to step)
  const view = p.rows.filter(r => r.t > out - 1.6 && r.t < out + 1).map(r => r.view),
    jerk = Math.max(...view.slice(2).map((v, i) => Math.max(...v.map((x, j) => Math.abs(x - 2 * view[i + 1][j] + view[i][j])))));
  if (process.env.SHOW) console.log(name.padEnd(7), 'view goes', [0, 1, 2, 3, 4].map(i => span(view.map(v => v[i])).toFixed(1)).join(' '), 'jerk', jerk.toFixed(2));
  assert.ok(jerk < 0.4, `${name}: the view does not jump as the tunnel ends (${jerk.toFixed(2)} units or hundredths of a radian)`);
  const moments = [];
  for (let k = 0; k < n; k++) {
    const at = ride.map(r => r.crew[k].at),
      jump = Math.max(...at.slice(2).map((v, i) => Math.hypot(...[0, 1, 2].map(j => v[j] - 2 * at[i + 1][j] + at[i][j])))),
      turn = Math.max(...ride.slice(2).map((r, i) => Math.abs(r.crew[k].roll - 2 * ride[i + 1].crew[k].roll + ride[i].crew[k].roll))),
      home = placeOf(k + 1);
    moments.push(p.rows.find(r => r.crew[k].out).t - out);
    if (process.env.SHOW > 1) for (const r of ride) console.log(name, k + 1, (r.t - out).toFixed(3), r.crew[k].at.map(v => v.toFixed(2)).join(' '), +r.crew[k].out);
    if (process.env.SHOW) console.log(name.padEnd(7), 'wingman', k + 1, 'out', moments[k].toFixed(2), 'jump', jump.toFixed(2), turn.toFixed(4), ' goes', [0, 1, 2].map(i => span(at.map(v => v[i])).toFixed(1)).join(' '));
    assert.ok(jump < 1.2 && turn < 0.02, `${name}: wingman ${k + 1} does not jump beside its pilot (${jump.toFixed(2)} units, ${turn.toFixed(3)})`);
    assert.ok(at.every(v => v[0] > 20 && Math.hypot(v[0] - home.x, v[1] - home.y, v[2] - home.z) < L * 3.4), `${name}: wingman ${k + 1} is in the pilot's view, about its place`);
    assert.ok(span(at.map(v => v[2])) > L * 0.08, `${name}: wingman ${k + 1} is not still`);
    if (moments[k] > 0.1) assert.ok(p.rows.some(r => r.out && r.crew[k].drop > 0 && r.crew[k].drop < 1), `${name}: wingman ${k + 1} is seen to come`);
    // (as it is drawn: one that is still to come when the pilot is out is behind them by then, and got there smoothly)
    const seen = p.rows.filter(r => !r.out).map(r => r.crew[k].at[0] - r.crew[k].back),
      first = p.rows.find(r => r.out).crew[k];
    if (first.drop !== null) assert.ok(seen.at(-1) < -140, `${name}: wingman ${k + 1} is out of view before it is hidden (${seen.at(-1).toFixed(0)})`);
    else assert.ok(seen.every((v, i) => v === p.rows[i].crew[k].at[0]), `${name}: wingman ${k + 1}, there at the exit, keeps its place`);
    const kick = Math.max(...seen.slice(4).map((v, i) => (v < -130 ? 0 : Math.abs(v - 2 * seen[i + 3] + seen[i + 2])))); // (past that nobody sees it stop)
    assert.ok(kick < 6, `${name}: wingman ${k + 1} drops back smoothly (${kick.toFixed(1)})`);
    if (process.env.SHOW) console.log(name.padEnd(7), 'wingman', k + 1, 'drops back', Math.max(...p.rows.map(r => r.crew[k].back)).toFixed(0), 'kick', kick.toFixed(2), 'at the exit', seen.at(-1).toFixed(0));
    for (let o = 0; o < k; o++) assert.ok(Math.min(...ride.map(r => Math.hypot(...[0, 1, 2].map(i => r.crew[k].at[i] - r.crew[o].at[i])))) > L, `${name}: wingmen ${o + 1} and ${k + 1} stay clear of each other`);
  }
  assert.ok(Math.min(...moments) < -0.1 && Math.max(...moments) > 0.25 && Math.max(...moments) < 1.2, `${name}: some are out before the pilot, some after (${moments.map(m => m.toFixed(2))})`);
  moments.sort((a, b) => a - b).forEach((m, i) => assert.ok(!i || m - moments[i - 1] > 0.09, `${name}: one after another`));
  for (const [form, from, to] of [[0, out + 12, out + 20], [2, out + 30, out + 44]]) {
    const rows = p.rows.filter(r => r.t > from && r.t < to),
      gap = 72 * 1.6,
      up = [];
    for (let k = 0; k < n; k++) {
      const at = rows.map(r => r.crew[k].at),
        home = formationOffset(k + 1, n + 1, form, 1.6),
        off = Math.max(...at.map(v => Math.hypot(v[0] - home.x, v[1] - home.y, v[2] - home.z))),
        goes = [0, 1, 2].map(i => span(at.map(v => v[i]))),
        bank = span(rows.map(r => r.crew[k].roll)),
        still = Math.max(...rows.slice(45).map((r, i) => (span(rows.slice(i, i + 45).map(q => q.crew[k].at[2])) < 0.15 ? 1 : 0)));
      if (process.env.SHOW) console.log(name.padEnd(7), form ? 'Shield' : 'Sword ', k + 1, 'off', off.toFixed(1), 'goes', goes.map(v => v.toFixed(1)).join(' '), 'banks', bank.toFixed(3), 'way', span(rows.map(r => r.crew[k].way)).toFixed(3));
      assert.ok(off < gap * 0.25, `${name}: craft ${k + 1} keeps its place in formation ${form} (${off.toFixed(1)} off)`);
      assert.ok(goes[2] > 3 && bank > 0.03 && !still, `${name}: craft ${k + 1} is never quite still in formation ${form}`);
      up.push(at.map(v => v[2]));
      for (let o = 0; o < k; o++) assert.ok(Math.min(alike(up[k], up[o]), alike(rows.map(r => r.crew[k].roll), rows.map(r => r.crew[o].roll))) < 0.9, `${name}: ${o + 1} and ${k + 1} are not in step`);
    }
  }
}
for (let n = 2; n <= 12; n++) for (let k = 1; k < n; k++) assert.ok(waitOf(k, n) <= 3.001 && (k < 2 || waitOf(k, n) > waitOf(k - 1, n)), `craft ${k} of ${n} is free to fight in time`);
// The drift is small at every spacing, and never brings two craft of a formation together.
for (const sc of [0.45, 1.6, 3.2])
  for (const form of [0, 2])
    for (const n of [2, 3, 4, 5, 6, 12]) {
      const crew = Array.from({ length: n }, (_, k) => ({ id: 40 + k + n * 7 })),
        home = crew.map((_, k) => formationOffset(k, n, form, sc));
      let least = Infinity,
        plain = Infinity;
      for (let a = 1; a < n; a++) for (let b = 0; b < a; b++) plain = Math.min(plain, Math.hypot(home[a].x - home[b].x, home[a].y - home[b].y, home[a].z - home[b].z));
      for (let t = 0; t < 60; t += 0.5) {
        const at = crew.map((u, k) => {
          const w = k ? driftAt(u, t, 72 * sc, {}) : { x: 0, y: 0, z: 0 };
          return [home[k].x + w.x, home[k].y + w.y, home[k].z + w.z];
        });
        for (let a = 1; a < n; a++) for (let b = 0; b < a; b++) least = Math.min(least, Math.hypot(...[0, 1, 2].map(i => at[a][i] - at[b][i])));
      }
      assert.ok(least > plain * 0.68, `formation ${form} of ${n} at ${sc}: ${least.toFixed(1)} apart, ${plain.toFixed(1)} without`);
    }
console.log('wingmen ok: out of hyperspace one after another beside their pilot, with no jump, and never quite still in Sword and Shield, on the host and a joined page');
process.exit(0);
