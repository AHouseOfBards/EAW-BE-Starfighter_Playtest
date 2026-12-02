// A Starfighter battle on a thread of its own (sfbattlelink.js starts it): the battle (sfbattlehost.js), and when it
// steps.
import './workeroverlay.js';
import { db, loadGameData } from '../gamedata.js';
import { keepPositionsOnly } from '../alo.js';
import { loadMap } from '../ted.js';
import { BattleHost, buildBattle } from './sfbattlehost.js';
import { PORT_LINK_ALL_SHOTS, PortSession, THREAD_PEER } from './sfport.js';
import { BEAT_MS } from './sfpace.js';

keepPositionsOnly();

const TICK = 1 / 30;
const REPORT_EVERY = 30,
  BEHIND_MS = 100;

// Errors and warnings here go to the page too, for its log and a bug report.
const logText = v => (v instanceof Error ? v.stack || String(v) : String(v));
for (const level of ['error', 'warn']) {
  const own = console[level].bind(console);
  let told = 0;
  console[level] = (...a) => {
    own(...a);
    if (told++ < 200) postMessage({ k: 'log', level, text: a.map(logText).join(' ') });
  };
}

async function run(m) {
  // (no helper threads to look for targets ahead: a battle steps here as it does on the page)
  globalThis.SWR_NOJOBS = true;
  globalThis.SWR_PAGE_ROUTES = !!m.pageroutes;
  globalThis.SWR_SPAWN_ROUTE = port => postMessage({ k: 'spawnRoute', port }, [port]);
  await loadGameData(() => {}, { language: m.language });
  const map = m.map
    ? { ...m.map, objects: m.map.objects.map(o => ({ ...o, type: db.type(o.type) })).filter(o => o.type) }
    : await loadMap(m.mapFile);
  const host = new BattleHost(await buildBattle(m, map), new PortSession(m.port, THREAD_PEER), m.allShots ? { link: PORT_LINK_ALL_SHOTS } : {});
  globalThis.battle = host; // (for the console, as the page has window.game)

  let pace = { run: false, speed: 1 },
    beat = 0,
    due = 0,
    lost = 0,
    timer = 0;
  const tick = () => {
    timer = 0;
    const now = performance.now();
    // (the page has paused the battle, or has stopped drawing it: sfpace.js)
    if (!pace.run || now - beat > BEAT_MS) return;
    for (let n = 0; n < 2 && due <= now; n++) {
      host.step();
      due += (TICK * 1000) / pace.speed;
      if (host.times.n < REPORT_EVERY) continue;
      const took = (REPORT_EVERY * TICK * 1000) / pace.speed;
      postMessage({ k: 'report', report: host.report(), rate: took / (took + lost) });
      lost = 0;
    }
    // (a battle that cannot keep up runs slower, rather than falling further and further behind, and its page with it)
    const late = performance.now() - BEHIND_MS - due;
    if (late > 0) {
      due += late;
      lost += late;
    }
    timer = setTimeout(tick, Math.max(0, due - performance.now()));
  };
  onmessage = e => {
    const c = e.data;
    if (c.k === 'pace') {
      pace = { run: !!c.run, speed: c.speed || 1 };
      beat = performance.now();
      if (pace.run && !timer) {
        due = beat;
        timer = setTimeout(tick, 0);
      }
    } else if (c.k === 'skipOpening') host.skipOpening();
  };
  postMessage({ k: 'ready', players: host.net.playerRows(true) });
}

onmessage = e => {
  const m = e.data;
  if (m?.k !== 'run') return;
  globalThis.SWR_BASE = m.base;
  run(m).catch(err => postMessage({ k: 'failed', why: String(err?.stack || err) }));
};
