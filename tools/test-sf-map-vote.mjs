// The vote on the next battle (sfscoreboard.js showStarfighterScoreboard) from the presses of three pages at once: the
// host's and two joined ones, each with its own scoreboard on a small page of its own and a room between them. Every page
// shows the same cards and the same tally, a changed vote moves, the card with the most votes is fought next, on the
// same set-up for all, with the sides swapped, whether the countdown ends or the host presses LAUNCH NOW.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';

const GAME_DIR = process.env.SWR_GAME || ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p => fs.existsSync(p));
if (!GAME_DIR || !fs.existsSync(GAME_DIR)) {
  console.log('sf map vote: skipped (no game here)');
  process.exit(0);
}
installMegFetch(openGame(GAME_DIR));

// A page's elements, as far as the scoreboard uses them: markup read into a tree, and [attribute], .class and #id looked up.
class El {
  constructor(tag = 'div') {
    this.tag = tag;
    this.attrs = {};
    this.kids = [];
    this.style = {};
    this.scrollTop = 0;
    this.parentNode = null;
    this.classList = {
      list: new Set(),
      toggle(c, on = !this.list.has(c)) {
        this.list[on ? 'add' : 'delete'](c);
      },
      add(c) {
        this.list.add(c);
      }
    };
  }
  set id(v) {
    this.attrs.id = v;
  }
  get isConnected() {
    return !!this.parentNode;
  }
  appendChild(k) {
    k.parentNode = this;
    this.kids.push(k);
    return k;
  }
  removeChild(k) {
    k.parentNode = null;
    this.kids.splice(this.kids.indexOf(k), 1);
  }
  set innerHTML(html) {
    for (const k of this.kids) k.parentNode = null;
    this.kids = [];
    this.own = '';
    const open = [this];
    for (const [, end, tag, attrs, text] of html.matchAll(/<(\/?)([a-z][a-z0-9]*)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/gi)) {
      if (text !== undefined) open.at(-1).own = (open.at(-1).own || '') + text;
      else if (end) open.pop();
      else {
        const e = open.at(-1).appendChild(new El(tag));
        for (const [, k, v] of attrs.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) e.attrs[k] = v ?? '';
        for (const c of (e.attrs.class || '').split(/\s+/)) if (c) e.classList.add(c);
        if (!/^(img|br|input)$/i.test(tag)) open.push(e);
      }
    }
    assert.equal(open.length, 1, 'the markup closes what it opens');
  }
  set textContent(t) {
    this.kids = [];
    this.own = t;
  }
  get textContent() {
    return ((this.own || '') + this.kids.map(k => k.textContent).join(' ')).replace(/\s+/g, ' ').trim();
  }
  getAttribute(a) {
    return this.attrs[a] ?? null;
  }
  hasAttribute(a) {
    return a in this.attrs;
  }
  querySelectorAll(q) {
    const [, attr, cls, id] = q.match(/^(?:\[([\w-]+)\]|\.([\w-]+)|#([\w-]+))$/) || assert.fail(`selector ${q}`),
      hit = e => (attr ? attr in e.attrs : cls ? e.classList.list.has(cls) : e.attrs.id === id);
    return this.kids.flatMap(k => [...(hit(k) ? [k] : []), ...k.querySelectorAll(q)]);
  }
  querySelector(q) {
    return this.querySelectorAll(q)[0] || null;
  }
}
const body = new El('body');
globalThis.document = { body, head: new El('head'), createElement: t => new El(t), getElementById: id => body.querySelector('#' + id) || document.head.querySelector('#' + id), pointerLockElement: null, addEventListener() {}, removeEventListener() {} };
globalThis.window = { addEventListener() {}, removeEventListener() {} };
globalThis.requestAnimationFrame = f => setTimeout(f, 16);
globalThis.cancelAnimationFrame = clearTimeout;
// (the countdown's seconds, 25 to one of the clock's)
const every = globalThis.setInterval;
globalThis.setInterval = (f, ms, ...a) => every(f, ms === 1000 ? 40 : ms, ...a);

const { loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { skirmishMaps, mapTitle } = await import('../public/js/ted.js');
const { showStarfighterScoreboard } = await import('../public/js/game/sfscoreboard.js');
const map = (await skirmishMaps()).space[0],
  sleep = ms => new Promise(r => setTimeout(r, ms));

// A room of pages 0 (the host), 1 and 2: what one sends comes to the other as a copy, a little later.
function room(n) {
  const ears = Array.from({ length: n }, () => ({ message: new Set(), closed: new Set() })),
    pass = (to, from, m) => setTimeout(c => ears[to].message.forEach(f => f(from, c)), 3, JSON.parse(JSON.stringify(m)));
  return ears.map((e, id) => ({
    id,
    on(k, f) {
      (e[k] ||= new Set()).add(f);
      return () => e[k].delete(f);
    },
    send: (to, m) => pass(to, id, m),
    broadcast: m => ears.forEach((_, to) => to !== id && pass(to, id, m))
  }));
}

async function battleOver(mode) {
  const sessions = room(3),
    pages = [];
  for (const [i, session] of sessions.entries()) {
    const players = [0, 1, 2].map(p => ({ human: true, team: p % 2, name: 'Pilot ' + p, peer: p })),
      page = { started: null },
      sf = { variant: null, getScoreboard: () => ({ kind: mode, time: 300, rows: players.map((p, id) => ({ id, name: p.name, human: true, teamId: p.team, faction: 'X', kills: 1, assists: 0, deaths: 0, hardpoints: 0, score: 10 })) }) },
      game = {
        world: { starfighterMode: sf, players: players.map((p, id) => ({ ...p, id, team: { id: p.team }, color: { getHexString: () => 'ffffff' } })), units: [] },
        setup: { mapFile: map, starfighterMode: mode, players, sfNet: { session, role: i ? 'client' : 'host', name: 'Pilot ' + i, relaunch: s => (page.started = s) } }
      };
    game.human = game.world.players[i];
    const before = body.kids.length;
    page.done = showStarfighterScoreboard(game, i === 0);
    for (let k = 0; k < 400 && body.kids.length === before; k++) await sleep(10);
    page.el = body.kids[before];
    assert(page.el, `page ${i} has its scoreboard`);
    page.press = (what, idx = 0, button = 0) => page.el.querySelectorAll(what)[idx].onpointerdown({ button });
    page.cards = () => page.el.querySelectorAll('[data-sf-card]');
    page.tally = () => page.el.querySelectorAll('.eaw-vote-badge').map(b => parseInt(b.textContent, 10));
    page.mine = () => page.cards().findIndex(c => c.classList.list.has('is-voted'));
    pages.push(page);
  }
  // (the joined pages have the cards from the host's next news of the vote, however late they opened)
  for (let k = 0; k < 100 && !pages.every(p => p.cards().length === 3); k++) await sleep(10);
  assert(pages.every(p => p.cards().length === 3), `three cards on each page: ${pages.map(p => p.cards().length)}`);
  const names = pages.map(p => p.cards().map(c => c.textContent.replace(/\d+ VOTES?/, '')).join('|'));
  assert(names.every(n => n === names[0]), `the same cards: ${names.join(' / ')}`);
  return pages;
}

const same = async (pages, want, why) => {
  await sleep(300);
  for (const [i, p] of pages.entries()) assert.deepEqual(p.tally(), want, `${why}: page ${i}`);
};

for (const launch of [false, true]) {
  const pages = await battleOver('flash_action'),
    [host, one, two] = pages;
  host.press('[data-sf-card]', 0);
  one.press('[data-sf-card]', 1);
  await same(pages, [1, 1, 0], 'a vote each');
  assert.deepEqual(pages.map(p => p.mine()), [0, 1, -1], 'each page marks its own');
  two.press('[data-sf-card]', 2, 2);
  await same(pages, [1, 1, 0], 'the right button is no vote');
  one.press('[data-sf-card]', 2);
  two.press('[data-sf-card]', 2);
  two.press('[data-sf-card]', 2);
  await same(pages, [1, 0, 2], 'a vote moved, and one pressed twice counts once');
  const winner = host.cards()[2].textContent;
  if (launch) host.press('[data-sf-launch]');
  await Promise.all(pages.map(p => p.done));
  await sleep(20);
  assert(pages.every(p => p.started), 'every page starts the next battle');
  assert.equal(body.kids.length, 0, 'and the scoreboards are gone');
  const [a, b, c] = pages.map(p => p.started);
  assert(a.mapFile !== map && a.mapFile === b.mapFile && b.mapFile === c.mapFile && a.seed === b.seed && b.seed === c.seed, 'the same battle for all');
  assert.deepEqual([a, b, c].map(s => [s.sfNet.role, s.sfNet.me]), [['host', 0], ['client', 1], ['client', 2]]);
  assert.deepEqual([0, 1, 2].map(p => a.players.find(r => r.peer === p).team), [1, 0, 1], 'the sides have swapped');
  assert(winner.includes(mapTitle(a.mapFile)), `the card with two votes is fought: ${winner}, not ${mapTitle(a.mapFile)}`);
}
console.log('sf map vote: ok (three pages, by the countdown and by LAUNCH NOW)');
process.exit(0);
