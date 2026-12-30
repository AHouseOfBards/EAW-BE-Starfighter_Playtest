// Pilot Stats, the pilot's page: follows the battle this page's pilot flies in and puts it in their stats (sfrecord.js)
// once, when it is over or they leave it. The numbers are counted where the battle is fought (sftally.js): on this page,
// or on its battle thread or a host's page, which send the whole tally every 2 seconds, so whatever ends the battle
// (leaving, a lost connection, a host who quits) loses no more than that.
//
// While it is flown, the battle is also kept in the browser every few seconds under its own name (KEY_OPEN). A page that
// was closed or crashed never gets to count it: the next page that reads the stats does (settle).
import { SF_MODES } from './sfmodes.js';
import { db } from '../gamedata.js';
import { contentNow } from '../content.js';
import { fleetForFaction, rosterForFaction, sfSource } from './sffactions.js';
import { opponentDifficulty } from './sfdifficulty.js';
import { displayName } from './sfnotices.js';
import { tallyOf } from './sftally.js';
import { KEY_OPEN, addBattle, addPractice, readStats, statsState, tallyIn, totals, writeStats } from './sfrecord.js';

const KEEP_EVERY = 5000, // ms between two looks at the battle
  STALE = 180000, // a battle not kept for this long (ms) is over: its page is gone (a hidden tab's timers run each minute)
  LAST_WAIT = 3000; // how long (ms) after the win the last tally may take

const books = new WeakMap(); // game -> the battle being followed
let last = null; // the one followed last
const heard = new WeakMap(); // game -> the last tally its host or battle thread sent

const titled = s => String(s).toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, a, b) => a + b.toUpperCase());

// A tally from the host or the battle thread (sfnetclient.js notes): the whole of it each time, so the last one is all
// that counts.
export function hearTally(game, T) {
  // (a host may send anything: only its numbers, for craft this game has, and a win by a team in this battle)
  const t = tallyIn(T);
  for (const k of Object.keys(t.craft)) if (!db.type(k)) delete t.craft[k];
  if (game.world?.teams?.some(m => m.id === T?.end)) t.end = T.end;
  heard.set(game, t);
  if (t.end !== undefined) look(books.get(game));
}

// The page's pilot has launched (sfui.js): from here the battle is followed.
export function followPilot(game) {
  if (books.has(game)) return;
  const mode = game.world?.starfighterMode;
  if (!mode || game.observer || !game.human) return;
  const practice = !!mode.academyScore;
  if (SF_MODES[mode.kind]?.solo && !practice) return;
  settle();
  const side = fleetForFaction(game.human.team.factionName || game.human.team.faction),
    source = sfSource(),
    mod = source !== 'base' && (contentNow()?.mods || []).find(m => String(m.workshop || '') === source),
    seed = (game.setup?.seed ?? 0) >>> 0,
    B = {
      game,
      // (a game that has been left has none of these any more)
      world: game.world,
      mode,
      human: game.human,
      practice,
      done: false,
      facts: {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
        // (only a battle others are in goes on without the pilot, for them to come back to)
        battle: game.sfNet ? seed : 0,
        mode: mode.kind,
        difficulty: opponentDifficulty(game.world),
        game: source,
        gameName: source === 'base' ? 'Empire at War' : mod?.name || 'Mod ' + source,
        side: side?.identity,
        mp: !!game.sfNet,
        result: 'none',
        names: {}
      }
    };
  books.set(game, B);
  last = B;
  B.timer = setInterval(() => look(B), KEEP_EVERY);
  B.hide = e => (e.persisted ? look(B) : finish(B));
  globalThis.addEventListener?.('pagehide', B.hide);
}

const tallyNow = B => (B.practice ? B.mode.academyScore : heard.get(B.game) || tallyOf(B.mode, B.human));

// The battle as it stands: counted if it is over or the pilot is no longer in it, else kept.
function look(B) {
  if (!B || B.done) return;
  const { game } = B,
    T = tallyNow(B),
    won = B.world.winner;
  if (T?.end !== undefined || won) {
    B.facts.result = (T?.end ?? won.id) === B.human.team.id ? 'win' : 'loss';
    B.wonAt ??= Date.now();
    if (T?.end !== undefined || B.practice || Date.now() - B.wonAt >= LAST_WAIT) return finish(B);
  }
  if (globalThis.game !== game || game.modeSuspended) return finish(B);
  keep(B, T);
}

const worth = (B, T) => {
  if (!T) return false;
  if (B.practice) return T.shots > 0;
  const t = tallyIn(T),
    sum = totals(t);
  return sum.time >= 5 || sum.kills + sum.deaths > 0;
};

// The names the craft and the game are shown by, saved with them: another game's are not loaded when they are read.
function nameCraft(B, T) {
  for (const k of Object.keys(T?.craft || {})) {
    if (B.facts.names[k]) continue;
    const at = rosterForFaction(B.human.team.factionName || B.human.team.faction).find(r => r.key.toUpperCase() === k.toUpperCase());
    B.facts.names[k] = at?.name || titled(displayName(db.type(k), k));
  }
}

function keep(B, T) {
  if (!worth(B, T)) return;
  nameCraft(B, T);
  try {
    localStorage.setItem(KEY_OPEN + B.facts.id, JSON.stringify({ at: Date.now(), practice: B.practice, facts: B.facts, tally: T }));
  } catch {}
}

const count = (data, { practice, facts, tally }) => (practice ? addPractice : addBattle)(data, facts, tally);

function finish(B) {
  if (B.done) return;
  B.done = true;
  if (last === B) last = null;
  clearInterval(B.timer);
  globalThis.removeEventListener?.('pagehide', B.hide);
  const T = tallyNow(B);
  if (!worth(B, T)) return;
  nameCraft(B, T);
  B.facts.at = Date.now();
  B.tally = T;
  const data = readStats();
  B.added = count(data, { practice: B.practice, facts: B.facts, tally: T });
  if (B.added) writeStats(data);
  try {
    localStorage.removeItem(KEY_OPEN + B.facts.id);
  } catch {}
}

// Counts the battles whose pages are gone, and this page's last one if the pilot has left it. (Before the stats are read.)
export function settle(now = Date.now()) {
  look(last);
  try {
    const S = localStorage;
    for (const k of Object.keys(S)) {
      if (!k.startsWith(KEY_OPEN)) continue;
      let b = null;
      try {
        b = JSON.parse(S.getItem(k));
      } catch {}
      if (b && now - b.at < STALE && b.at <= now + STALE) continue;
      const data = readStats();
      // (nothing is written over a save from a later version: the battle waits for it)
      if (statsState() === 'newer') return;
      if (b?.facts?.id && b.tally && count(data, { ...b, facts: { ...b.facts, at: b.at } })) writeStats(data);
      S.removeItem(k);
    }
  } catch {}
}

// The battle just flown, for its end screen: its facts, its tally, and what it added (sfrecord.js addBattle). null when
// this page's pilot has not flown in it.
export function battleFlown(game) {
  const B = books.get(game);
  if (!B) return null;
  if (!B.done) {
    look(B);
    // (the end screen is up: nothing more is coming)
    if (!B.done) finish(B);
  }
  return B.added ? { practice: B.practice, facts: B.facts, tally: B.practice ? B.tally : tallyIn(B.tally), added: B.added } : null;
}
