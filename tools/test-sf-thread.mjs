// A Starfighter battle on a thread of its own (public/js/game/sfbattlehost.js), in one process: the battle built from
// what a page that shows it sends, and the page's copy of it, over a MessagePort. The page gets every ship before the
// battle's first step, its pilot picks a craft, flies and hits with it, and every ship's shot near it reaches it. (The thread
// itself and the page's side of it, sfbattleworker.js and sfbattlelink.js, need a browser.)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openGame } from './megfs.mjs';

// The page's clock of the battle: it runs while the page draws it, and stops when it is paused or the page stops.
{
  const { BattleClock, BEAT_MS } = await import('../public/js/game/sfpace.js');
  let real = 1000;
  const clock = new BattleClock(() => real);
  real += 500;
  assert.equal(clock.now(), 0, 'it waits for the first frame');
  clock.frame(1);
  real += 16;
  clock.frame(2);
  real += 10;
  assert.equal(clock.now(), 36, 'it runs at the battle speed of each frame');
  clock.frame(0);
  real += 5000;
  clock.frame(0);
  assert.equal(clock.now(), 36, 'it is stopped while the battle is paused');
  clock.frame(1);
  real += 60000;
  assert.equal(clock.now(), 36 + BEAT_MS, 'it stops with the thread when the page draws nothing');
}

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
const { getModelData, preloadModels } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { StarfighterMode } = await import('../public/js/game/starfightermode.js');
const { rosterForFaction } = await import('../public/js/game/starfighterfleets.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const { battleSnapshot } = await import('../public/js/game/spaceprobe.js');
const { BattleHost, buildBattle } = await import('../public/js/game/sfbattlehost.js');
const { PAGE_PEER, PORT_LINK, PortSession, THREAD_PEER } = await import('../public/js/game/sfport.js');
const { BOLTS_BYTES } = await import('../public/js/game/sffarbolts.js');
const { SfNet } = await import('../public/js/game/sfnet.js');

const offOnCopy = [];
{
  const warn = console.warn;
  console.warn = (...a) => {
    if (a.join(' ').includes('does not run on a joined page')) offOnCopy.push(a.join(' '));
    warn(...a);
  };
}
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const STEP = 1 / 30,
  FACTIONS = ['Rebel', 'Empire'];
// (both ends' messages are in)
const heard = async () => {
  for (let k = 0; k < 3; k++) await new Promise(r => setImmediate(r));
};

async function run(kind, map) {
  // the page, as main.js makes it up to the mode's own set-up
  const names = new Set(),
    seen = new Set();
  for (const o of map.objects) S.modelsForType(o.type, null, names, seen);
  await preloadModels([...names].filter(Boolean));
  const C = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(C, { modelOpts: { headless: true }, artReady: () => true, skirmish: true, fog: kind === 'deep_strike' });
  FACTIONS.forEach((f, i) => C.addPlayer(new S.Player(i, C.addTeam(new S.Team(i, f)), { human: i === 0, color: new THREE.Color(1), name: i ? 'Bot 1' : 'You' })));
  const me = (C.viewer = C.players[0]);
  let placed = 0;
  map.objects.forEach((o, i) => {
    const t = o.type;
    if (t.behaviors().has('MARKER') || t.bool('Is_Marker') || /^TEAM_/i.test(t.name) || !t.behaviors().size || t.bool('In_Background') || t.bool('Is_Decoration')) return;
    C.addField(t, o.pos[0], o.pos[1], o.scale || 1);
    const u = getModelData(t.str('Space_Model_Name')) && C.spawn(t, C.neutral, o.pos[0], o.pos[1], (o.rot[2] * Math.PI) / 180);
    if (!u || u.isSquad) return;
    u.z = o.pos[2];
    u.mapIndex = i;
    placed++;
  });
  const setup = { starfighterMode: kind, teamFactions: FACTIONS, players: [], mapFile: map.file, sfOptions: { variant: 'capital' } };
  C.starfighterMode = new StarfighterMode(C, kind, setup.sfOptions);
  const ui = { direct: null, ctl: null },
    eye = { x: 0, y: 0, z: 0 },
    page = { world: C, map, setup, human: me, ui, renderer: { camera: { position: eye } }, message() {} };
  const m = structuredClone({ ...battleSnapshot(page, {}, new Map()), seed: 7 });
  assert.equal(m.viewer, me.id);
  assert.equal(m.mapObjects.length, placed, 'the page sends what it placed');

  const channel = new MessageChannel();
  const battle = await buildBattle(m, map),
    H = battle.world,
    host = new BattleHost(battle, new PortSession(channel.port2, THREAD_PEER));
  const net = new SfNet(page, { role: 'client', me: PAGE_PEER, session: new PortSession(channel.port1, PAGE_PEER), link: PORT_LINK, now: () => H.time * 1000 });
  net.start();
  await heard();
  assert.ok(net.ready, `${kind}: the page has the battle before its first step`);
  assert.equal(net.me, me.id, 'and is told who its pilot is');
  const live = w => [...w.units, ...w.squads].filter(e => !e.dead).map(e => e.id).sort((a, b) => a - b);
  assert.deepEqual(live(C), live(H), `${kind}: the same ships, by the same ids`);

  let spawned = 0,
    hits = 0,
    opening = 0;
  C.onEvent = (k, d) => {
    if (k === 'sfOpening') opening++;
    if (k === 'sbfHit') hits++;
    if (k !== 'sfPlayerSpawned' || d?.player !== me || !d.squad) return;
    spawned++;
    const lead = d.squad.fighters.find(f => !f.dead),
      D = S.directState();
    D.battlefront = true;
    D.throttle = 1;
    d.squad.setOrder({ kind: 'idle' });
    d.squad.direct = D;
    ui.direct = d.squad;
    ui.ctl = D;
    lead.sfPiloted = true;
    C.setPossessed(me, lead.id);
  };
  // the shots ships fire in the battle within the page's reach, and those the page is shown: none further than the
  // link's far from where the page is, and no ship's shot further than its shipShots unless it is at the pilot's craft
  let shown = 0,
    sent = 0,
    waited = 0;
  const shotOut = host.net.shotOut;
  host.net.shotOut = made => {
    const out = shotOut.call(host.net, made);
    if (out && made.from && !made.from.isFighter) {
      const s = host.net.shots.at(-1),
        P = host.net.peers.get(PAGE_PEER),
        F = P?.focus,
        L = host.net.link,
        d = F ? Math.hypot(s.x - F.x, s.y - F.y, (s.r[6] || 0) - (F.z || 0)) : 0;
      if (d <= L.far && (d <= L.shipShots || (P.flown && s.r[2] === P.flown.id))) sent++;
    }
    return out;
  };
  // and the ships' shots past that, sent only to be seen (sffarbolts.js)
  let farBolts = 0;
  const bytes = net.clientBytes;
  net.clientBytes = buf => {
    if (new Uint8Array(buf, 0, 1)[0] === BOLTS_BYTES) farBolts += new DataView(buf).getUint16(9);
    return bytes.call(net, buf);
  };
  const shot = net.shot;
  net.shot = r => {
    const from = r[1] && net.byId.get(r[1]);
    if (from && !from.isFighter) shown++;
    return shot.call(net, r);
  };
  const entry = rosterForFaction(me.team.factionName).filter(r => !r.bp)[1];
  C.starfighterMode.spawnPlayerSquadron(me, entry.key);
  await heard();
  assert.equal(H.starfighterMode.playerState.get(me.id).queuedShip, entry.key, 'a craft picked before the battle goes live is held');
  let flown = 0,
    worst = 0,
    mark = null;
  const step = async () => {
    host.step();
    await heard();
    C.update(STEP);
    await heard();
  };
  for (let k = 0; k < 45 * 30; k++) {
    await step();
    const lead = ui.direct?.fighters.find(f => !f.dead),
      hl = lead && host.net.findUnit(lead.id);
    if (!lead || !hl || lead.hyper || hl.hyper) {
      if (opening && !waited++) host.skipOpening();
      continue;
    }
    assert.equal(ui.direct.type.name, entry.key, 'the craft picked is the one flown');
    Object.assign(eye, { x: lead.x, y: lead.y, z: lead.z });
    hl.invulnerable = true;
    flown++;
    if (flown > 10) worst = Math.max(worst, Math.hypot(hl.x - lead.x, hl.y - lead.y, (hl.z || 0) - (lead.z || 0)) - 2 * STEP * lead.speed);
    // an enemy craft held in front of the pilot, whom they shoot at
    if (flown > 30) {
      mark = mark && !mark.dead ? mark : H.units.find(u => u.isFighter && !u.dead && !u.hyper && u.player.team !== H.viewer.team);
      const c = mark && net.byId.get(mark.id);
      if (c) {
        mark.x = hl.x + Math.cos(hl.heading) * 400;
        mark.y = hl.y + Math.sin(hl.heading) * 400;
        mark.z = hl.z;
        mark.spawnProtectUntil = 0;
        ui.ctl.target = ui.ctl.spot = { x: lead.x + Math.cos(lead.heading) * 400, y: lead.y + Math.sin(lead.heading) * 400, z: lead.z, free: true, hitRadius: 0 };
        ui.ctl.firing = Math.floor(H.time) % 3 < 2;
      }
    }
  }
  assert.equal(spawned, 1, `${kind}: the pilot's craft came in`);
  assert.ok(opening, `${kind}: the opening is shown`);
  assert.ok(flown > 300, `${kind}: they flew it (${flown} steps)`);
  assert.ok(worst < 5, `${kind}: the battle has their craft where they fly it (worst ${worst.toFixed(1)})`);
  assert.ok(hits > 0, `${kind}: they are told of their hits`);
  // (Flash Action's opening dogfight has no ships firing)
  assert.ok((sent > 0 || kind === 'flash_action') && shown >= sent * 0.95, `${kind}: every ship's shot in reach is shown (${shown} of ${sent})`);
  assert.ok(kind === 'flash_action' || (farBolts > 0 && C.sfFarBolts), `${kind}: far ships' bolts reach the page (${farBolts})`);
  assert.ok(net.delay < 0.1, `${kind}: the copy is drawn close behind (${net.delay})`);
  const a = new Set(live(H)),
    missing = live(H).filter(id => !live(C).includes(id)),
    extra = live(C).filter(id => !a.has(id));
  assert.ok(missing.length <= 1 && extra.length <= 2, `${kind}: the page keeps up (missing ${missing}, extra ${extra})`);
  const hs = H.starfighterMode.getScoreboard(),
    cs = C.starfighterMode.getScoreboard();
  assert.equal(cs.team0?.rows?.length ?? cs.rows?.length, hs.team0?.rows?.length ?? hs.rows?.length, 'the scoreboard has every pilot');
  const report = host.report();
  console.log(`${kind}: ${a.size} live, flown ${flown} steps (worst ${worst.toFixed(1)} off), ${hits} hits, ${shown} of ${sent} ship shots, ${farBolts} far bolts, delay ${net.delay.toFixed(3)} s, scripts ${battle.scripts ? battle.scripts.instances.length : 'none'}, battle's step ${report.step.toFixed(1)} ms (${report.net.toFixed(1)} of it the link)`);

  // the end: the news of it, the ending and its length
  H.starfighterMode.declareVictory([...H.starfighterMode.teamState.values()][0]);
  let over = 0;
  const on = C.onEvent;
  C.onEvent = (k, d) => {
    if (k === 'gameover') over++;
    on(k, d);
  };
  for (let k = 0; k < 10; k++) await step();
  assert.equal(C.winner?.id, 0, `${kind}: the page hears who won`);
  assert.equal(over, 1);
  net.stop();
  channel.port1.close();
}

const maps = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n));
await run('flash_action', await loadMap(maps.find(n => /_SPACE_PLANET_/.test(n) && /KUAT/.test(n)).split('\\').pop()));
await run('bf2_fleet_battle', await loadMap(dynamicName('large', 7)));
assert.deepEqual(offOnCopy, [], 'the copy runs only what it may');
console.log('sf thread ok');
process.exit(0);
