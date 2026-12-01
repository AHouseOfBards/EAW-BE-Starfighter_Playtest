// The page's side of a Starfighter battle run on a thread of its own (sfbattleworker.js): it starts the thread, shows
// its battle as a joined page shows its host's (sfnet.js), and tells it when to run. For a battle fought alone, with
// ?sfthread in the address (wantsThread). It is not a multiplayer battle to the rest of the page: game.sfNet is not
// set, so it pauses, and so on, as one run on the page.
import * as THREE from 'three';
import { pageOverlay } from '../vfs.js';
import { Player } from './sim.js';
import { SfNet } from './sfnet.js';
import { PAGE_PEER, PORT_LINK, PortSession } from './sfport.js';
import { BattleClock } from './sfpace.js';
import { battleSnapshot } from './spaceprobe.js';

// (read as the page loads: going back to the main menu clears the address)
const ON = new URLSearchParams(location.search).has('sfthread');

// Whether `setup`'s battle runs on its own thread.
export function wantsThread(setup) {
  return !!(
    ON &&
    setup.starfighterMode &&
    !(setup.net || setup.sfNet || setup.restore || setup.benchmark || setup.attract || setup.spectate || setup.campaign) &&
    setup.players?.filter(p => p.human).length === 1
  );
}

export class SfBattleLink {
  constructor(game) {
    this.game = game;
    this.clock = new BattleClock();
    this.rate = 1; // how much of the speed asked for the thread keeps up with
    this.report = null; // what its last steps cost (BattleHost report)
    this.routeThreads = [];
  }

  // Starts the thread, and resolves once this page has its battle.
  async start() {
    const { game } = this,
      w = game.world,
      channel = new MessageChannel();
    this.worker = new Worker(new URL('./sfbattleworker.js', import.meta.url), { type: 'module' });
    const ready = new Promise((res, rej) => {
      this.fail = rej;
      this.worker.onerror = e => this.failed(e.message);
      this.worker.onmessage = e => this.hear(e.data, res);
    });
    this.worker.postMessage(
      {
        ...battleSnapshot(game, {}, new Map()),
        k: 'run',
        port: channel.port2,
        base: new URL('.', location.href).href,
        pageroutes: new URLSearchParams(location.search).has('pageroutes'),
        seed: Number.isFinite(game.setup.seed) ? game.setup.seed >>> 0 : (Math.random() * 4294967296) >>> 0,
        scenery: (w.sfScenery || []).map(({ type, x, y, z, hitRadius, sfInv, sfScale }) => ({ type: type.name, x, y, z, hitRadius, sfInv, sfScale }))
      },
      [channel.port2]
    );
    // the pilots the battle has seated, as it has them (SfNet's own news of them has no colours)
    for (const p of await ready) {
      const team = w.teams.find(t => t.id === p.team);
      if (team && !w.players.some(x => x.id === p.id)) w.addPlayer(new Player(p.id, team, { human: p.human, credits: 0, color: new THREE.Color(p.color), difficulty: p.difficulty, name: p.name }));
    }
    this.session = new PortSession(channel.port1, PAGE_PEER);
    this.net = new SfNet(game, { role: 'client', me: PAGE_PEER, session: this.session, link: PORT_LINK, now: () => this.clock.now() });
    const shown = new Promise(res => (this.net.onReady = res));
    this.net.start();
    await Promise.race([shown, new Promise((_, rej) => (this.fail = rej))]);
    this.running = true;
  }

  hear(m, ready) {
    if (m.k === 'ready') ready(m.players);
    else if (m.k === 'report') {
      this.report = m.report;
      this.rate = m.rate > 0.97 ? 1 : m.rate;
    }
    else if (m.k === 'log') console[m.level === 'warn' ? 'warn' : 'error']('[battle thread] ' + m.text);
    else if (m.k === 'failed') this.failed(m.why);
    else if (m.k === 'vfs') this.answerFile(m);
    else if (m.k === 'spawnRoute') {
      const wk = new Worker(new URL('./pathworker.js', import.meta.url), { type: 'module' });
      wk.onerror = e => console.error('route thread', e.message);
      wk.postMessage({ kind: 'port', port: m.port }, [m.port]);
      this.routeThreads.push(wk);
    }
  }

  // The thread has stopped on an error: a battle that has not started does not, and one under way cannot go on.
  failed(why) {
    console.error('[battle thread]', why);
    if (this.stopped) return;
    this.fail(new Error('The battle thread failed: ' + why));
    if (this.running) this.net.hostGone('The battle has stopped because of an error.');
  }

  // (a file from a mod folder the page has open: workeroverlay.js)
  async answerFile(m) {
    let result;
    try {
      const o = await pageOverlay();
      if (m.op === 'meta') result = o ? { names: o.names, whole: !!o.whole } : null;
      else if (o) result = await o[m.op](...m.args);
    } catch (e) {
      console.warn('battle thread file', m.op, m.args?.[0], e);
    }
    if (result instanceof ArrayBuffer) result = result.slice(0);
    else if (ArrayBuffer.isView(result)) result = result.slice().buffer;
    this.worker?.postMessage({ k: 'vfsr', id: m.id, result }, result instanceof ArrayBuffer ? [result] : []);
  }

  // Each frame the page draws.
  frame() {
    if (!this.running || this.stopped) return;
    const g = this.game,
      run = !g.paused && !g.tacticalMovies?.pausesMode;
    this.clock.frame(run ? g.speed * this.rate : 0);
    this.worker.postMessage({ k: 'pace', run, speed: g.speed });
  }

  skipOpening() {
    this.worker?.postMessage({ k: 'skipOpening' });
  }

  stop() {
    this.stopped = true;
    this.net?.stop();
    this.session?.close();
    this.worker?.terminate();
    this.worker = null;
    for (const wk of this.routeThreads.splice(0)) wk.terminate();
  }
}
