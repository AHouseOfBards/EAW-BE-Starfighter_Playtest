// Pilot Stats: what this browser keeps of its pilot's battles, and how it is read. Nothing is sent anywhere.
//
// The save is one JSON text (KEY). `rows` has one row for each kind of battle flown: its mode, AI difficulty, game (the
// base game or a supported mod), side, and whether it was solo or multiplayer. A row is sums, and the best of a single
// battle. So any question ("Fleet Battle on Hardcore, every game") is the sum of the rows that fit it: sumStats. An easy
// battle and a hard one never share a row, and a best always comes with its difficulty.
//
// For another mode: addBattle(facts, tally) counts one (facts.mode is any mode key), readStats() and sumStats()
// read them. What a tally holds is in sftally.js.

export const STATS_VERSION = 1;
export const KEY = 'sbf.pilotStats',
  // the save before the last one (read when the save is damaged), one that could not be read, and battles being flown
  KEY_LAST = KEY + '.last',
  KEY_BAD = KEY + '.damaged',
  KEY_OPEN = KEY + '.open.';

// The kinds of kill (`ground`: a ground base's guns and buildings), and what a pilot's craft can be lost to (`gun`: a
// ground base's guns).
export const KILL_KINDS = ['fighter', 'bomber', 'hero', 'corvette', 'frigate', 'transport', 'capital', 'ground'];
export const DEATH_KINDS = ['craft', 'ship', 'gun', 'crash', 'out', 'other'];
export const DIFFICULTIES = ['easy', 'medium', 'hard', 'hardcore'];
const RESULTS = { win: 'won', loss: 'lost', none: 'left' };
// a craft's numbers: seconds flown, kills, deaths, blaster shots and hits, torpedoes and missiles fired and hit, and
// damage to ships
export const CRAFT_FIELDS = ['time', 'kills', 'deaths', 'shots', 'hits', 'fired', 'struck', 'damage'];
const EXTRAS = ['people', 'assists', 'hardpoints', 'intercepts']; // (a tally's own, over the whole battle)
const SUMS = ['battles', 'won', 'lost', 'left', ...EXTRAS];
const BESTS = ['bestKills', 'bestStreak'];
const LOG_MOST = 20,
  IDS_MOST = 60;

const num = v => (typeof v === 'number' && v > 0 && v < 1e15 ? v : 0);
// (a name every object has, such as constructor, is no key)
const word = v => {
  const w = String(v ?? '').replace(/[^\w.-]/g, '').slice(0, 80);
  return w in {} ? '' : w;
};
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const counts = (v, kinds) => Object.fromEntries(kinds.map(k => [k, num(v?.[k])]));
const craftIn = v => {
  const out = {};
  if (isMap(v)) for (const k of Object.keys(v).slice(0, 80)) if (word(k)) out[word(k)] = counts(v[k], CRAFT_FIELDS);
  return out;
};

export const emptyStats = () => ({ v: STATS_VERSION, since: 0, rows: {}, names: {}, games: {}, practice: emptyPractice(), log: [], ids: [] });
const emptyPractice = () => ({ runs: 0, time: 0, onTarget: 0, shots: 0, hits: 0, kills: counts(null, DIFFICULTIES), bestKills: 0, bestAccuracy: 0 });

// A row's parts are kept apart in its name: mode|difficulty|game|side|solo or mp
export const rowKey = f => [word(f.mode), DIFFICULTIES.includes(f.difficulty) ? f.difficulty : 'medium', word(f.game) || 'base', word(f.side) || '-', f.mp ? 'mp' : 'solo'].join('|');
export function rowFacts(key) {
  const [mode, difficulty, game, side, link] = key.split('|');
  return { mode, difficulty, game, side, mp: link === 'mp' };
}
const rowIn = v => ({ ...counts(v, SUMS), ...counts(v, BESTS), kills: counts(v?.kills, KILL_KINDS), deaths: counts(v?.deaths, DEATH_KINDS), craft: craftIn(v?.craft) });

// Any save, from this version or an earlier one, as this version has it: a field it does not have is 0, and what is not
// a number is dropped. (An earlier version whose fields meant something else gets a step here that turns it into the
// next one's.) null: not a save, or one from a later version.
export function statsIn(v) {
  if (!isMap(v) || !Number.isInteger(v.v) || v.v < 1 || v.v > STATS_VERSION || !isMap(v.rows)) return null;
  const out = emptyStats();
  out.since = num(v.since);
  for (const [k, r] of Object.entries(v.rows)) {
    const f = rowFacts(k);
    if (isMap(r) && f.mode && rowKey(f) === k) out.rows[k] = rowIn(r);
  }
  for (const list of ['names', 'games']) if (isMap(v[list])) for (const [k, n] of Object.entries(v[list])) if (typeof n === 'string') out[list][k.slice(0, 160)] = n.slice(0, 60);
  const P = v.practice;
  if (isMap(P)) out.practice = { ...counts(P, Object.keys(out.practice)), kills: counts(P.kills, DIFFICULTIES) };
  if (Array.isArray(v.log)) out.log = v.log.filter(b => isMap(b) && typeof b.row === 'string' && RESULTS[b.result]).slice(0, LOG_MOST).map(b => ({ row: b.row.slice(0, 200), result: b.result, at: num(b.at), kills: num(b.kills), deaths: num(b.deaths), time: num(b.time), craft: word(b.craft), battle: num(b.battle) }));
  if (Array.isArray(v.ids)) out.ids = v.ids.filter(x => typeof x === 'string').slice(-IDS_MOST);
  return out;
}

// --- reading and writing

// (a browser that keeps nothing throws on any use of its storage: the stats then last as long as the page)
let memory = null,
  state = 'ok';
const store = () => globalThis.localStorage;
function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

// How the last read or write went: 'ok', 'blocked' (the browser keeps nothing), 'full' (no room), 'damaged' (the save
// could not be read: the one before it is in use, or none), 'newer' (saved by a later version, and left as it is).
export const statsState = () => state;

export function readStats() {
  let text;
  try {
    text = store().getItem(KEY);
  } catch {
    state = 'blocked';
    return (memory ||= emptyStats());
  }
  if (memory && state === 'full') return memory;
  if (text === null) return emptyStats();
  const v = parse(text),
    data = statsIn(v);
  if (data) return data;
  if (Number.isInteger(v?.v) && v.v > STATS_VERSION) {
    state = 'newer';
    return emptyStats();
  }
  state = 'damaged';
  let last = null;
  try {
    // (kept aside once, before the next battle writes over it)
    if (store().getItem(KEY_BAD) !== text) store().removeItem(KEY_BAD + '.told');
    store().setItem(KEY_BAD, text);
    last = store().getItem(KEY_LAST);
  } catch {}
  return statsIn(parse(last)) || emptyStats();
}

export function writeStats(data) {
  if (state === 'newer') return false;
  const text = JSON.stringify(data);
  try {
    const S = store(),
      was = S.getItem(KEY);
    try {
      if (was !== null && statsIn(parse(was))) S.setItem(KEY_LAST, was);
    } catch {}
    try {
      S.setItem(KEY, text);
    } catch {
      // (no room: the copy of the save before goes, then once more)
      S.removeItem(KEY_LAST);
      S.setItem(KEY, text);
    }
    memory = null;
    state = 'ok';
    return true;
  } catch {
    memory = data;
    if (state !== 'blocked') state = 'full';
    return false;
  }
}

// Whether a save that could not be read is kept aside and the pilot has not been told: said once.
export function damagedNote() {
  try {
    const S = store();
    if (S.getItem(KEY_BAD) === null || S.getItem(KEY_BAD + '.told') !== null) return false;
    S.setItem(KEY_BAD + '.told', '1');
    return true;
  } catch {
    return false;
  }
}

export function resetStats() {
  memory = null;
  state = 'ok';
  try {
    const S = store();
    for (const k of Object.keys(S)) if (k === KEY || k.startsWith(KEY + '.')) S.removeItem(k);
  } catch {
    state = 'blocked';
  }
}

// To a file's text and back: null for a file that is not a save, or is from a later version.
export const statsFile = data => JSON.stringify({ game: 'Starfighter Command', ...data }, null, 1);
export const statsFromFile = text => statsIn(parse(text));

// --- counting a battle

const add = (to, from, fields) => {
  for (const f of fields) to[f] += from[f];
};

// Counts one battle in `data`. `facts`: { id (its own, so it is counted once), battle (which battle: a pilot who comes
// back to one has another id), mode, difficulty, game, gameName, side, mp, result ('win', 'loss', or 'none' for one left
// or cut off before its end), at (ms), names (craft key -> name) }. Returns what it added (`record`: which bests it
// beat), or null when it was counted already.
export function addBattle(data, facts, tally) {
  if (data.ids.includes(facts.id)) return null;
  const T = tallyIn(tally),
    key = rowKey(facts),
    r = (data.rows[key] ||= rowIn(null)),
    result = RESULTS[facts.result] ? facts.result : 'none',
    game = word(facts.game) || 'base',
    was = data.log[0],
    // (the pilot was in this battle before, and left it or lost the link: one battle, not two)
    again = !!facts.battle && was?.battle === facts.battle && was.result === 'none' && was.row === key;
  data.since ||= facts.at || Date.now();
  if (again) r.left = Math.max(0, r.left - 1);
  else r.battles++;
  r[RESULTS[result]]++;
  add(r, T, EXTRAS);
  add(r.kills, T.kills, KILL_KINDS);
  add(r.deaths, T.deaths, DEATH_KINDS);
  for (const [k, c] of Object.entries(T.craft)) {
    add((r.craft[k] ||= counts(null, CRAFT_FIELDS)), c, CRAFT_FIELDS);
    if (facts.names?.[k]) data.names[game + '|' + k] = String(facts.names[k]).slice(0, 60);
  }
  if (facts.gameName) data.games[game] = String(facts.gameName).slice(0, 60);
  const sum = totals(T),
    now = { bestKills: sum.kills, bestStreak: T.streak },
    // (a record is against the pilot's own at that difficulty in that mode, whatever the game, side or company)
    best = sumStats(data, { mode: facts.mode, difficulty: rowFacts(key).difficulty }),
    record = BESTS.filter(f => now[f] > best[f] && best.battles > 1);
  for (const f of BESTS) r[f] = Math.max(r[f], now[f]);
  if (again) data.log.shift();
  data.log.unshift({ row: key, result, at: facts.at || 0, kills: sum.kills + (again ? was.kills : 0), deaths: sum.deaths + (again ? was.deaths : 0), time: sum.time + (again ? was.time : 0), craft: sum.favourite, battle: facts.battle || 0 });
  data.log.length = Math.min(data.log.length, LOG_MOST);
  data.ids.push(facts.id);
  data.ids = data.ids.slice(-IDS_MOST);
  return { record, best, sum };
}

// Counts one run of Target Practice: `T` is its tally (sfacademy.js academyCount).
export const PRACTICE_SHOTS = 100; // the fewest shots whose accuracy can be a best
export function addPractice(data, facts, T) {
  if (data.ids.includes(facts.id)) return null;
  const P = data.practice,
    kills = counts(T.kills, DIFFICULTIES),
    all = DIFFICULTIES.reduce((n, k) => n + kills[k], 0),
    shots = num(T.shots),
    hits = Math.min(shots, num(T.hits)),
    accuracy = shots >= PRACTICE_SHOTS ? hits / shots : 0,
    record = P.runs ? [all > P.bestKills && 'bestKills', accuracy > P.bestAccuracy && 'bestAccuracy'].filter(Boolean) : [];
  data.since ||= facts.at || Date.now();
  P.runs++;
  P.time += num(T.time);
  P.onTarget += num(T.onTarget);
  P.shots += shots;
  P.hits += hits;
  add(P.kills, kills, DIFFICULTIES);
  P.bestKills = Math.max(P.bestKills, all);
  P.bestAccuracy = Math.max(P.bestAccuracy, accuracy);
  data.ids = [...data.ids, facts.id].slice(-IDS_MOST);
  return { record };
}

// A tally as it is counted. It may come from another computer (the host's), so nothing in it is taken as it is: only the
// fields there are, in whole numbers, none more than a long battle could give (a pilot's sums are for good, and one
// broken number would spoil them), and no more hits than shots.
const MOST = { time: 86400, shots: 1e6, hits: 1e6, damage: 1e8 },
  MOST_OTHER = 1e4;
const whole = (v, kinds) => Object.fromEntries(kinds.map(k => [k, Math.min(MOST[k] ?? MOST_OTHER, Math.round(num(v?.[k])))]));
export function tallyIn(v) {
  const craft = {};
  for (const [k, c] of Object.entries(craftIn(v?.craft))) {
    const C = (craft[k] = whole(c, CRAFT_FIELDS));
    C.hits = Math.min(C.hits, C.shots);
    C.struck = Math.min(C.struck, C.fired);
  }
  return { ...whole(v, EXTRAS), ...whole(v, ['streak']), kills: whole(v?.kills, KILL_KINDS), deaths: whole(v?.deaths, DEATH_KINDS), craft };
}

// The sums over a tally's or a row's craft, kinds of kill and deaths, and what they come to.
export function totals(r) {
  const out = { ...counts(null, CRAFT_FIELDS), favourite: '' };
  let most = -1;
  for (const [k, c] of Object.entries(r.craft)) {
    for (const f of ['time', 'shots', 'hits', 'fired', 'struck', 'damage']) out[f] += c[f];
    if (c.time > most) ((most = c.time), (out.favourite = k));
  }
  for (const k of KILL_KINDS) out.kills += r.kills[k];
  for (const k of DEATH_KINDS) out.deaths += r.deaths[k];
  return out;
}

// --- reading them

// The sum of every row that fits `want` ({ mode, difficulty, game, side, mp }: any left out fits all). `byKind` and
// `byDeath` are its kills by kind and its deaths by cause; `craft` its craft, each under game|key.
export function sumStats(data, want = {}) {
  const out = { ...counts(null, SUMS), ...counts(null, BESTS), ...counts(null, CRAFT_FIELDS), byKind: counts(null, KILL_KINDS), byDeath: counts(null, DEATH_KINDS), craft: {} };
  for (const [key, r] of Object.entries(data.rows)) {
    const f = rowFacts(key);
    if (Object.keys(want).some(k => want[k] !== undefined && want[k] !== null && want[k] !== '' && want[k] !== f[k])) continue;
    add(out, r, SUMS);
    for (const b of BESTS) out[b] = Math.max(out[b], r[b]);
    add(out.byKind, r.kills, KILL_KINDS);
    add(out.byDeath, r.deaths, DEATH_KINDS);
    add(out, totals(r), CRAFT_FIELDS);
    for (const [k, c] of Object.entries(r.craft)) add((out.craft[f.game + '|' + k] ||= counts(null, CRAFT_FIELDS)), c, CRAFT_FIELDS);
  }
  return out;
}
