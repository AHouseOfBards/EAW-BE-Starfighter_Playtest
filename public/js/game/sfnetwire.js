// What the battle's pages send each other (sfnet.js): the constants of the link, and how ships, references, the
// mode's state and ships' marks are written down.
import { db } from '../gamedata.js';
import { Player } from './sim.js';
import { marksSent } from './sfmarks.js';

// The slots of the controls (encodeDirectState) that are buttons or picks: a change to one goes at once, reliably.
export const BUTTON_SLOTS = [2, 10, 11, 13, 14, 15, 17, 18, 19];

// (`delay` is the least the copy is drawn behind the host; an uneven link draws it later, up to `most`: within what the
// host will rewind for a pilot's shots, sfhits.js MAX_REWIND)
export const SNAP = { every: 1 / 15, delay: 0.15, most: 0.3, keep: 12, drift: 0.5 };
// How many of the last snapshots' arrivals the display delay is worked out from.
export const SPREAD_OF = 45;
export const MODE_EVERY = 0.25;
export const FLAG_EVERY = 0.5;
// Ships further than this from a pilot, and ships bigger than fighters, are sent every FAR_EVERY snapshots; shots
// further than this are not sent.
export const FAR = 9000;
// Ships' shots (the most of a Fleet Battle's) go to a page only this near its camera, unless at its pilot's craft.
export const SHIP_SHOTS_FAR = 6000;
export const FAR_EVERY = 3;
// What a link may have its own of (SfNet `link`: sfport.js has one within a page). `wait` is how much of the display
// delay covers the gap between snapshots; `far` and `shipShots` are FAR and SHIP_SHOTS_FAR; `mode` and `flags` are how
// often the mode's state and ships' marks go; `part` is the most bytes one part of a snapshot comes to (splitSnap).
export const LINK = { every: SNAP.every, wait: 2 * SNAP.every, delay: SNAP.delay, farEvery: FAR_EVERY, far: FAR, shipShots: SHIP_SHOTS_FAR, mode: MODE_EVERY, flags: FLAG_EVERY, part: 10000 };
export const INPUT_EVERY = 1 / 30;
// Pilots one battle seats on the lobby relay (each costs the relay about 45 messages a second), and how much less often
// a pilot on it sends its controls.
export const RELAY_SEATS = 12;
export const RELAY_INPUT_SLOWER = 2;
export const READY_EVERY = 2000;
// How long a page asks for the host's battle before it gives up (ms), and how long the host's countdown waits for
// the pilots who are still loading (seconds of battle).
export const GIVE_UP = 120000;
export const HOLD = 20;
// Where a pilot's own fighter is (they fly it) counts this long after it last came.
export const POSE_FRESH = 0.5;
// How far a page may move its pilot's fighter: a budget that fills at MOVE_RATE units a second, up to MOVE_MAX (a page
// that stalled catches up over a few steps), or MOVE_FIRST from where the host has it when there is no recent pose.
export const MOVE_RATE = 2500;
export const MOVE_MAX = 1500;
export const MOVE_FIRST = 3100;
// How often a page may have the whole battle sent again (seconds of battle), and ask for a seat or vote (ms).
export const RESYNC_EVERY = 1.5;
export const ASK_EVERY = 400;
// How long a joined page goes without a snapshot from its host before it tells its pilot (ms).
export const HOST_QUIET = 3000;
// Where a shot's row has the host's id of a homing one.
export const HOMING_ID = 25;
// A joined pilot's squadmates are drawn shifted by how far the host's copy of the pilot's craft is behind it, in full
// within MATE_NEAR of that copy, less and less out to MATE_FAR, and not at all beyond (a squadmate off in its own fight
// is drawn where its fight is).
export const MATE_NEAR = 800;
export const MATE_FAR = 1600;
export const ANG = 32767 / Math.PI;

// Events of the host's battle the pages see as their own (the HUD, banners, cutscenes and the ending listen for them).
// `killed` and `died` are not among them: a page's copy raises those itself when the host's kill reaches it.
export const FORWARD = new Set([
  'sfPhaseBanner',
  'sfVictoryNear',
  'sfPlayerSpawned',
  'sfScore',
  'sfKillNote',
  'sfSquadWiped',
  'sfCutscene',
  'sfOpening',
  'sfEndCutscene',
  'gameover',
  'teamDefeated'
]);
// The mode's fields that are not state: what it is part of, and what the copy works out for itself.
// (A Fleet Battle side's lanes, and the caches of where hulls and obstacles are, only steer the host's set pieces.)
// (lastTicketsTo, a whole side's state, is only the host's last time-out tie-break)
export const MODE_SKIP = new Set(['world', 'options', 'lanes', 'hullCache', 'obstacleList', 'mapBlockList', 'mapFloorList', 'bf2Taken', 'story', 'dsCourse', 'dsLead', 'dsBack', 'lastTicketsTo']);
// A field bigger than this is working state of the host's, not something a page shows.
export const BIG = 16384;
// A still ship is sent this many times before a page is taken to have it, and every still ship again after this
// many snapshots (about 4 s).
export const STILL_SENDS = 3;
export const STILL_AGAIN = 60;

export const wrapA = a => {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
};
export const lerpA = (a, b, k) => a + wrapA(b - a) * k;
export const r1 = v => Math.round(v * 10) / 10;
export const r3 = v => Math.round(v * 1000) / 1000;

export function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(s) {
  const bin = atob(s),
    out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// --- A snapshot { k: 'sf-s', t, u (the ships' records, bytes), s and h (shots, when there are any), p (which part of
// the step's snapshot it is, when not the first: splitSnap) }. As bytes: what it is (SNAP_BYTES), its time, how long
// the ships' records are, which part it is, the records, and the shots as JSON. As a message: the same with the
// records in base64 (`b`).
export const SNAP_BYTES = 1;
export const SNAP_HEAD = 14;
// The most bytes one part of a snapshot comes to (net.js sends nothing over its fast channel above 15000).
export const SNAP_PART = LINK.part;
export function packSnap(m) {
  const shots = m.s || m.h ? new TextEncoder().encode(JSON.stringify({ s: m.s, h: m.h })) : new Uint8Array(0),
    out = new Uint8Array(SNAP_HEAD + m.u.length + shots.length),
    dv = new DataView(out.buffer);
  dv.setUint8(0, SNAP_BYTES);
  dv.setFloat64(1, m.t);
  dv.setUint32(9, m.u.length);
  dv.setUint8(13, Math.min(255, m.p || 0));
  out.set(m.u, SNAP_HEAD);
  out.set(shots, SNAP_HEAD + m.u.length);
  return out;
}
// (null for anything that is not a whole snapshot)
export function unpackSnap(buf) {
  if (!(buf instanceof ArrayBuffer) || buf.byteLength < SNAP_HEAD) return null;
  const dv = new DataView(buf),
    n = dv.getUint32(9),
    t = dv.getFloat64(1);
  if (dv.getUint8(0) !== SNAP_BYTES || !Number.isFinite(t) || SNAP_HEAD + n > buf.byteLength) return null;
  const m = { k: 'sf-s', t, u: new Uint8Array(buf, SNAP_HEAD, n) },
    p = dv.getUint8(13);
  if (p) m.p = p;
  if (SNAP_HEAD + n === buf.byteLength) return m;
  try {
    const { s, h } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, SNAP_HEAD + n)));
    if (Array.isArray(s)) m.s = s;
    if (Array.isArray(h)) m.h = h;
    return m;
  } catch {
    return null;
  }
}
export const snapText = ({ u, ...m }) => ({ ...m, b: toB64(u) });

// A snapshot as parts of about even size, each no more than `most` bytes as packSnap writes it (a ship's record, a
// shot or a homing shot is never cut): each part is a snapshot of its own, with the step's time, that a page reads
// as it comes, whatever else of the step is lost. One that fits goes whole.
export function splitSnap(m, most = SNAP_PART) {
  const u = m.u,
    s = m.s || [],
    h = m.h || [];
  // (packSnap's JSON: {"s":[...],"h":[...]}, each row and the comma after it)
  const sLen = s.map(r => JSON.stringify(r).length + 1),
    hLen = h.map(r => JSON.stringify(r).length + 1),
    rows = (L, from = 0) => L.reduce((a, b) => a + b, 0) - from;
  const total = SNAP_HEAD + u.length + rows(sLen) + rows(hLen) + 16;
  if (total <= most) return [m];
  // (each part has room for its share and one more of the biggest thing in it, so the last part is not left a scrap)
  const biggest = Math.max(REC + HYP, ...sLen, ...hLen),
    room = Math.min(most, Math.ceil(total / Math.ceil(total / (most - SNAP_HEAD - 16 - biggest))) + SNAP_HEAD + 16 + biggest),
    parts = [];
  let part = null,
    size = 0;
  const next = need => {
    if (part && size + need <= room) return;
    parts.push((part = { k: 'sf-s', t: m.t, a: 0, b: 0, s: [], h: [] }));
    if (parts.length > 1) part.p = parts.length - 1;
    size = SNAP_HEAD + 16;
  };
  // the ships' records, whole (sfnetclient.js reads them so: a jumping ship's has HYP more)
  for (let o = 0; o < u.length; ) {
    const len = REC + (u[o + 26] & 1 ? HYP : 0),
      had = part;
    next(len);
    if (part !== had) part.a = o;
    part.b = o += len;
    size += len;
  }
  for (let i = 0; i < s.length; i++) next(sLen[i]), part.s.push(s[i]), (size += sLen[i]);
  for (let i = 0; i < h.length; i++) next(hLen[i]), part.h.push(h[i]), (size += hLen[i]);
  return parts.map(({ a, b, s, h, ...p }) => {
    const out = { ...p, u: u.subarray(a, b) };
    if (s.length) out.s = s;
    if (h.length) out.h = h;
    return out;
  });
}

// --- References between the battles: ships, squadrons, players, sides, hardpoints and game types go by id or name.
export const isEntity = v => v.world && v.type && v.id !== undefined && (v.isSquad !== undefined || v.fighters !== undefined || v.hardpoints !== undefined);
export const isPlayer = v => v instanceof Player;
export const isTeam = v => Array.isArray(v.players) && 'station' in v && 'bit' in v;
export const isHardpoint = v => v.unit && v.def && 'alive' in v && Array.isArray(v.unit.hardpoints);
export const isGameType = v => typeof v.name === 'string' && typeof v.str === 'function' && typeof v.num === 'function';

export function encodeRef(v, depth = 0) {
  if (v === null || v === undefined) return v === null ? null : undefined;
  const t = typeof v;
  if (t === 'number') return Number.isFinite(v) ? r3(v) : null;
  if (t === 'string' || t === 'boolean') return v;
  if (t !== 'object') return undefined;
  if (depth > 6) return null;
  if (v.isColor || v.isVector3 || v.isQuaternion || v.isObject3D || v.isMatrix4) return undefined;
  if (isHardpoint(v)) return { $h: [v.unit.id, v.unit.hardpoints.indexOf(v)] };
  if (isEntity(v)) return { $u: v.id };
  if (isPlayer(v)) return { $p: v.id };
  if (isTeam(v)) return { $t: v.id };
  if (isGameType(v)) return { $y: v.name };
  if (Array.isArray(v)) return v.map(x => {
    const e = encodeRef(x, depth + 1);
    return e === undefined ? null : e;
  });
  if (v instanceof Map) return { $m: [...v].map(([a, b]) => [encodeRef(a, depth + 1), encodeRef(b, depth + 1)]) };
  if (v instanceof Set) return { $s: [...v].map(x => encodeRef(x, depth + 1)) };
  const o = {};
  for (const k of Object.keys(v)) {
    const e = encodeRef(v[k], depth + 1);
    if (e !== undefined) o[k] = e;
  }
  return o;
}

export function decodeRef(v, find) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(x => decodeRef(x, find));
  if (v.$u !== undefined) return find.entity(v.$u);
  if (v.$p !== undefined) return find.player(v.$p);
  if (v.$t !== undefined) return find.team(v.$t);
  if (v.$y !== undefined) return db.type(v.$y) || null;
  if (v.$h !== undefined) {
    const u = find.entity(v.$h[0]);
    return u?.hardpoints?.[v.$h[1]] || null;
  }
  if (v.$m !== undefined) return new Map(v.$m.map(([a, b]) => [decodeRef(a, find), decodeRef(b, find)]));
  if (v.$s !== undefined) return new Set(v.$s.map(x => decodeRef(x, find)));
  const o = {};
  for (const k of Object.keys(v)) o[k] = decodeRef(v[k], find);
  return o;
}

// The mode's state as path -> JSON text: its own fields, and each field of each side's and each pilot's state.
// What the host sends, field by field: the mode's own fields, each side's (teamState), each pilot's (playerState), and
// the marks on ships (unitFlags). A field on none of these lists, and not in MODE_SKIP or FLAG_SKIP (sfmarks.js), is not sent, and
// the host says so once in the console: a new field goes on a list, or in a skip list, on purpose.
export const SENT = {
  mode: new Set([
    'activeEvent', 'aiOrderTimer', 'alerted', 'attackerTeamIdx', 'bf2Area', 'bf2ArrivedBy', 'bf2Clearance',
    'bf2Launched', 'bf2Reach', 'corvetteSide', 'corvetteTimer', 'cutsceneInfo', 'cutsceneTimer',
    'dsCruisers', 'dsEndReveal', 'dsMissed', 'dsPhase', 'dsReveal', 'endReason', 'ending', 'eventTimer', 'fighterWaveTimer',
    'flakTimer', 'jumpPoint', 'kind', 'lossSide', 'matchLive', 'morale', 'nextArrive', 'nextDepart',
    'nextJumpAt', 'obstaclesAt', 'offenseRound', 'openingUntil', 'phase', 'phaseTimer', 'playerState',
    'preMatchTimer', 'preMatchWait', 'relief', 'scenesLost', 'started', 'storyAt', 'storySeq', 'strikeDueAt',
    'teamState', 'teams', 'ticketDebt', 'tickets', 'time', 'variant', 'victoryNearFired'
  ]),
  side: new Set([
    'aiBombers', 'aiFighters', 'aiHeroCooldown', 'aiPilots', 'aiWaveSeq', 'anchor', 'attacking', 'capitals',
    'cmdNext', 'cmdStage', 'corvetteRespawnTimer', 'escorts', 'flagEscortRespawns', 'flagship', 'fleet', 'frigates',
    'hangarShip', 'heightSeq', 'heroActives', 'heroCooldown', 'index', 'launchSeq', 'midAnchor', 'owner', 'raider',
    'roamerTimer', 'roamers', 'score', 'sectorSeq', 'stageAnchor', 'strikeHeld', 'target',
    'team', 'ticketDebt', 'tickets', 'tier', 'transports', 'waveZSeq'
  ]),
  pilot: new Set([
    'assists', 'bp', 'capDmgAccum', 'deaths', 'hardpoints', 'kills', 'lastShipKey', 'needsPick', 'player',
    'queuedShip', 'rearmAccum', 'recentKills', 'respawnTimer', 'score', 'scoreAt', 'squad'
  ]),
  unit: new Set(['cannotDie', 'invulnerable', 'scale', ...marksSent(true)])
};
const told = new Set();
// (once for each field, in the console of the page that hosts)
function tell(what) {
  if (told.has(what)) return;
  told.add(what);
  console.warn(`Starfighter net: ${what}`);
}

export function modeFlat(mode) {
  const out = new Map();
  for (const k of Object.keys(mode)) {
    if (MODE_SKIP.has(k)) continue;
    const v = mode[k];
    if (typeof v === 'function') continue;
    if (!SENT.mode.has(k)) {
      tell(`the mode's field ${k} is on no list (sfnetwire.js SENT): not sent`);
      continue;
    }
    if (v instanceof Map && (k === 'teamState' || k === 'playerState')) {
      const list = k === 'teamState' ? SENT.side : SENT.pilot;
      out.set(k, JSON.stringify([...v.keys()]));
      for (const [mk, obj] of v)
        for (const f of Object.keys(obj)) {
          if (MODE_SKIP.has(f)) continue;
          if (!list.has(f)) {
            tell(`the ${k === 'teamState' ? 'side' : 'pilot'}'s field ${f} is on no list (sfnetwire.js SENT): not sent`);
            continue;
          }
          const e = encodeRef(obj[f]);
          if (e === undefined) continue;
          const j = JSON.stringify(e);
          if (j.length <= BIG) out.set(k + '|' + mk + '|' + f, j);
          else tell(`${k} field ${f} is over ${BIG} bytes: not sent`);
        }
      continue;
    }
    const e = encodeRef(v);
    if (e === undefined) continue;
    const j = JSON.stringify(e);
    if (j.length <= BIG) out.set(k, j);
    else tell(`the mode's field ${k} is over ${BIG} bytes: not sent`);
  }
  return out;
}

// The marks a mode puts on ships (sfCruiser, sfFocus, sfSystems, sfNoHp, ...) and a few the HUD reads.
export const FLAG_KEYS = new Set(['cannotDie', 'invulnerable', 'scale']);
// the ones that stay on the host or on each page (sfmarks.js)
export const FLAG_SKIP = new Set(marksSent(false));
export function unitFlags(u) {
  const out = {};
  for (const k of Object.keys(u)) if ((k.startsWith('sf') && !FLAG_SKIP.has(k)) || FLAG_KEYS.has(k)) {
    if (!SENT.unit.has(k)) {
      tell(`the ships' mark ${k} is on no list (sfnetwire.js SENT): not sent`);
      continue;
    }
    const e = encodeRef(u[k]);
    if (e === undefined) continue;
    if (JSON.stringify(e).length <= 512) out[k] = e;
    else tell(`the ships' mark ${k} is over 512 bytes: not sent`);
  }
  return out;
}

// The marks unitFlags sends, read by name rather than found among all of a ship's fields: the same marks and values
// (in the order of SENT.unit), put on `out`, without the warning for a mark on no list. It returns a text that differs
// whenever the marks do, for telling whether they have changed.
const SENT_UNIT = [...SENT.unit];
function putFlag(out, k, v) {
  const e = encodeRef(v);
  if (e === undefined) return '';
  const t = typeof e;
  // (a number, a flag or a short string is well under the limit even written out)
  const j = t === 'number' || t === 'boolean' || e === null ? String(e) : JSON.stringify(e);
  if (j.length > 512) {
    tell(`the ships' mark ${k} is over 512 bytes: not sent`);
    return '';
  }
  out[k] = e;
  return k + ':' + j + ',';
}
export const sentFlags = new Function(
  'putFlag',
  'hasOwn',
  'return function sentFlags(u, out) { let v, s = "";' +
    SENT_UNIT.map(k => `v = u[${JSON.stringify(k)}]; if (v !== undefined && hasOwn(u, ${JSON.stringify(k)})) s += putFlag(out, ${JSON.stringify(k)}, v);`).join('') +
    'return s; }'
)(putFlag, Object.hasOwn);

// A ship's pose and state in a snapshot: id, position, heading/pitch/roll, speed, hull and shields, and its jump (how
// far along it is, where it comes out, and how long it is held before it goes on, in fiftieths of a second).
export const REC = 27;
export const HYP = 16;
export function writeUnit(dv, o, u) {
  dv.setUint32(o, u.id);
  dv.setFloat32(o + 4, u.x);
  dv.setFloat32(o + 8, u.y);
  dv.setFloat32(o + 12, u.z || 0);
  dv.setInt16(o + 16, Math.round(wrapA(u.heading || 0) * ANG));
  dv.setInt16(o + 18, Math.round(wrapA(u.pitch || 0) * ANG));
  dv.setInt16(o + 20, Math.round(wrapA(u.roll || 0) * ANG));
  dv.setUint16(o + 22, Math.max(0, Math.min(65535, Math.round((u.speed || 0) * 4))));
  dv.setUint8(o + 24, u.maxHealth > 0 ? Math.max(0, Math.min(255, Math.ceil((u.health / u.maxHealth) * 255))) : 255);
  dv.setUint8(o + 25, u.maxShield > 0 ? Math.max(0, Math.min(255, Math.round(((u.shield || 0) / u.maxShield) * 255))) : 0);
  const h = u.hyper,
    hold = h && ((h.holdUntil && u.world.time < h.holdUntil) || u.world.holdHyperspace);
  dv.setUint8(o + 26, (h ? 1 : 0) | (h?.out ? 2 : 0) | (hold ? 4 : 0) | (h?.shown ? 8 : 0));
  if (!h) return REC;
  dv.setFloat32(o + 27, h.f);
  dv.setFloat32(o + 31, h.tx);
  dv.setFloat32(o + 35, h.ty);
  dv.setInt16(o + 39, Math.round(wrapA(h.h) * ANG));
  dv.setUint16(o + 41, hold && h.holdUntil ? Math.min(65535, Math.round(Math.max(0, h.holdUntil - u.world.time) * 50)) : 0);
  return REC + HYP;
}
