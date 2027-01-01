// Choosing a map, and our own ones most of all, never starts a battle, and a map that is not there is never offered, with no
// game installed: the screens themselves (sffreemenu.js, sfsetup.js) on a small page of this test's own, worked by mouse, by
// keyboard with Enter held down, and by controller, alone and with the whole game's controller reader (padinput.js) beside
// it. And this build has every file of each beta map (sfbetamaps.js).
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.join(import.meta.dirname, '..'),
  sleep = (ms = 0) => new Promise(r => setTimeout(r, ms));

// ---- the page: elements from HTML, the selectors our screens use, focus, clicks and keys
const VOID = /^(input|img|br)$/;
class El {
  constructor(tag = 'div') {
    Object.assign(this, { tagName: tag.toUpperCase(), attrs: {}, kids: [], parentNode: null, text: '', value: '', own: {} });
    this.style = { setProperty() {} };
    this.dataset = new Proxy(this.attrs, { get: (t, k) => t['data-' + String(k)], set: (t, k, v) => ((t['data-' + k] = String(v)), true) });
    const names = () => new Set((this.attrs.class || '').split(/\s+/).filter(Boolean)),
      put = s => (this.attrs.class = [...s].join(' '));
    this.classList = {
      contains: c => names().has(c),
      add: (...l) => put(new Set([...names(), ...l])),
      remove: (...l) => put(new Set([...names()].filter(c => !l.includes(c)))),
      toggle: (c, on = !names().has(c)) => this.classList[on ? 'add' : 'remove'](c)
    };
  }
  get id() { return this.attrs.id || ''; }
  set id(v) { this.attrs.id = v; }
  get className() { return this.attrs.class || ''; }
  set className(v) { this.attrs.class = v; }
  get hidden() { return 'hidden' in this.attrs; }
  set hidden(v) { v ? (this.attrs.hidden = '') : delete this.attrs.hidden; }
  get children() { return this.kids; }
  get textContent() { return this.text + this.kids.map(k => k.textContent).join(''); }
  set textContent(v) { this.replaceChildren(); this.text = String(v); }
  set innerHTML(html) {
    this.replaceChildren();
    const at = [this];
    for (const [, end, tag, rest, text] of html.matchAll(/<(\/?)([a-z][a-z0-9]*)((?:"[^"]*"|[^">])*)>|([^<]+)/g)) {
      if (text !== undefined) at.at(-1).text += text;
      else if (end) at.pop();
      else {
        const el = new El(tag);
        for (const [, k, v] of rest.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) el.attrs[k] = v ?? '';
        at.at(-1).append(el);
        if (!VOID.test(tag)) at.push(el);
      }
    }
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  appendChild(k) { this.append(k); }
  append(...l) { for (const k of l) (k.parentNode = this), this.kids.push(k); }
  replaceChildren(...l) { for (const k of this.kids) k.parentNode = null; this.kids = []; this.text = ''; this.append(...l); }
  remove() { const p = this.parentNode; if (p) (p.kids = p.kids.filter(k => k !== this)), (this.parentNode = null); }
  get isConnected() { return this === body || !!this.parentNode?.isConnected; }
  contains(el) { for (; el; el = el.parentNode) if (el === this) return true; return false; }
  // (`[a="b"]`, `.c`, `#d`, a tag, `:not()` of one of these, one inside another, and lists of these)
  matches(sel) {
    return sel.split(',').some(one => {
      const steps = one.trim().split(/\s+/),
        is = (el, s) => ![...s.matchAll(/:not\(([^)]*)\)/g)].some(([, n]) => is(el, n)) && s.replace(/:not\([^)]*\)/g, '').match(/\[[^\]]*\]|[.#]?[\w-]+/g).every(p => (p[0] === '[' ? (([, k, v]) => k in el.attrs && (v === undefined || el.attrs[k] === v))(/\[([\w-]+)(?:="?(.*?)"?)?\]/.exec(p)) : p[0] === '.' ? el.classList.contains(p.slice(1)) : p[0] === '#' ? el.id === p.slice(1) : el.tagName === p.toUpperCase()));
      if (!is(this, steps.pop())) return false;
      for (let el = this.parentNode; steps.length && el; el = el.parentNode) if (is(el, steps.at(-1))) steps.pop();
      return !steps.length;
    });
  }
  querySelectorAll(sel) { return this.kids.flatMap(k => [...(k.matches(sel) ? [k] : []), ...k.querySelectorAll(sel)]); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { for (let el = this; el; el = el.parentNode) if (el.matches(sel)) return el; return null; }
  get offsetWidth() { for (let el = this; el; el = el.parentNode) if (el.hidden || el.style.display === 'none') return 0; return 10; }
  getBoundingClientRect() { return { left: 0, top: 0, right: 10, bottom: 10, width: 10, height: 10 }; }
  addEventListener(type, fn) { (this.own[type] ||= []).push(fn); }
  removeEventListener() {}
  dispatchEvent() {}
  focus() { if (this.isConnected && this.offsetWidth) document.activeElement = this; }
  blur() { document.activeElement = body; }
  scrollIntoView() {}
  click() { for (let el = this; el; el = el.parentNode) for (const fn of el.own.click || []) fn({ target: this }); }
  getContext() { return { drawImage() {} }; }
}
const body = new El('body'),
  heard = {};
globalThis.window = globalThis;
globalThis.Element = globalThis.HTMLElement = El;
globalThis.document = { body, head: new El('head'), documentElement: new El('html'), activeElement: body, hidden: false, baseURI: 'http://localhost/play.html', createElement: t => new El(t), getElementById: id => body.querySelector('#' + id), querySelectorAll: s => body.querySelectorAll(s), querySelector: s => body.querySelector(s), addEventListener() {}, removeEventListener() {} };
globalThis.addEventListener = (t, fn) => (heard[t] ||= new Set()).add(fn);
globalThis.removeEventListener = (t, fn) => heard[t]?.delete(fn);
globalThis.location = new URL('http://localhost/play.html');
globalThis.getComputedStyle = el => ({ display: el.style.display || '', visibility: 'visible', pointerEvents: 'auto', opacity: '1', cursor: 'default' });
globalThis.matchMedia = () => ({ matches: false });
let frame = null;
globalThis.requestAnimationFrame = fn => ((frame = fn), 1);
const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
let pads = [];
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: '', getGamepads: () => pads } });
// (a beta map's picture comes late: what a player presses before it is there counts too)
globalThis.Image = class extends El { async decode() { await sleep(30); } };
const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
globalThis.sessionStorage = globalThis.localStorage;
console.warn = () => {};

// What the site answers for the files of our maps: a status by path, or null for no answer.
let answer = () => 200;
const asked = [];
globalThis.fetch = async (u, o) => {
  if (o?.method !== 'HEAD') return new Response(null, { status: 404 });
  asked.push(String(u));
  const s = answer(String(u));
  if (s === null) throw new TypeError('no answer');
  return new Response(null, { status: s });
};
// A key as a browser gives it: a press of Enter that nobody stops clicks what has the focus, and again for as long as it is held.
const key = (code, repeat = false) => {
  let stopped = false;
  for (const fn of [...(heard.keydown || [])]) fn({ code, key: code, repeat, target: document.activeElement, preventDefault: () => (stopped = true), stopPropagation() {}, stopImmediatePropagation() {} });
  if (!stopped && code === 'Enter' && document.activeElement.tagName === 'BUTTON') document.activeElement.click();
};
const hold = async () => { key('Enter'); for (let i = 0; i < 20; i++) await sleep(4), key('Enter', true); },
  poll = () => { const f = frame; frame = null; f?.(); },
  press = async n => { buttons[n].pressed = true; poll(); await sleep(4); for (let i = 0; i < 20; i++) poll(); buttons[n].pressed = false; poll(); };

const { BETA_MAPS, betaUnknown, findBetaMaps } = await import('../public/js/game/sfbetamaps.js'),
  { openFreeMenu } = await import('../public/js/game/sffreemenu.js'),
  { openSetup } = await import('../public/js/game/sfsetup.js'),
  { PACKS } = await import('../public/js/game/sfpacklist.js'),
  { packs } = await import('./sf-packs.mjs');

// ---- every file of each beta map goes with this build, and under the name a player's browser asks for
const files = new Set(execFileSync('git', ['ls-files', '-z', '--', 'public'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0'));
for (const b of Object.values(BETA_MAPS))
  for (const f of [...b.at, ...(b.picture ? [b.picture] : [])]) assert(files.has('public/' + f) && fs.existsSync(path.join(ROOT, 'public', f)), `${b.name}: ${f} is not in this build`);
assert.deepEqual(PACKS, packs(), 'sfpacklist.js is out of date: node tools/sf-packs.mjs');

// ---- Free Flight
const SPACE = ['A.TED', 'B.TED'],
  started = [];
let closed = 0;
const open = async saved => {
    if (saved) store.set('sbf.freeFlight', JSON.stringify(saved));
    await openFreeMenu({ maps: SPACE, start: p => started.push(p), onClose: () => closed++ });
    await sleep();
    return body.querySelector('#sf-free-menu');
  },
  card = (el, name) => el.querySelectorAll('.card').find(c => c.textContent.includes(name)),
  kept = () => JSON.parse(store.get('sbf.freeFlight')),
  stays = (el, what) => assert(el.isConnected && !started.length && document.activeElement?.dataset.do !== 'start', what);

// (no answer: none is offered, the screen says so, they come in when the site answers, and the one chosen last is chosen again)
answer = () => null;
let el = await open({ over: 'ground', groundMap: 'beta ENDOR' });
assert(betaUnknown() && !el.querySelectorAll('.card').length);
assert(!el.querySelector('.late').hidden && /^Beta maps are still loading\.$/.test(el.querySelector('.late').textContent));
el.querySelector('[data-do="start"]').click();
stays(el, 'nothing to fly');
answer = () => 503;
await findBetaMaps();
assert(betaUnknown(), 'an error says nothing of the file');
answer = () => 200;
await sleep(4300);
assert(!betaUnknown() && el.querySelector('.late').hidden);
assert(card(el, 'Endor').classList.contains('on') && card(el, 'Coruscant'), 'there now');
assert.equal(el.querySelector('.name').textContent, 'Endor');
asked.length = 0;
await findBetaMaps();
assert.equal(asked.length, 0, 'asked once, when it is known');

for (const [over, name] of [['space', SPACE[1][0]], ...Object.values(BETA_MAPS).map(b => ['ground', b.name])]) {
  const fresh = async () => {
    body.replaceChildren();
    for (const k in heard) heard[k].clear();
    el = await open({ over });
    const c = over === 'space' ? el.querySelectorAll('.card').find(c => !c.classList.contains('on')) : card(el, name);
    return c;
  };
  // (Enter held from the menu before, which the first card then has the focus of)
  await fresh();
  for (let i = 0; i < 20; i++) key('Enter', true), await sleep(4);
  stays(el, `${name}: Enter held from the menu before`);
  // the mouse, twice
  let c = await fresh();
  c.focus(), c.click(), c.click();
  stays(el, `${name}: clicked`);
  assert(c.classList.contains('on'));
  // Enter held, and pressed time after time
  c = await fresh();
  c.focus();
  await hold();
  stays(el, `${name}: Enter held`);
  for (let i = 0; i < 5; i++) key('Enter'), await sleep(15);
  stays(el, `${name}: Enter pressed again and again`);
  // the controller's A, held and again
  pads = [{ connected: true, mapping: 'standard', buttons, axes: [0, 0, 0, 0] }];
  c = await fresh();
  poll();
  c.focus();
  for (let i = 0; i < 5; i++) await press(0), await sleep(10);
  stays(el, `${name}: A`);
  pads = [];
  // and its own button flies it
  c = await fresh();
  c.click();
  el.querySelector('[data-do="start"]').click();
  assert.equal(started.length, 1);
  assert.equal(started[0].beta, Object.keys(BETA_MAPS).find(k => BETA_MAPS[k].name === name));
  assert.equal(closed, 0);
  started.length = 0;
}
// (held, it presses nothing, wherever the focus is)
body.replaceChildren();
el = await open({ over: 'space' });
el.querySelector('[data-do="start"]').focus();
for (let i = 0; i < 20; i++) key('Enter', true);
assert(el.isConnected && !started.length, 'Enter held on the button itself');
// (the arrows still go on while held, and a box still takes a held key)
const box = el.querySelector('.find');
el.querySelector('.card').focus();
let stopped = 0;
const held = code => { for (const fn of heard.keydown) fn({ code, repeat: true, preventDefault: () => stopped++, stopPropagation() {}, stopImmediatePropagation() {} }); };
held('ArrowDown');
assert.equal(stopped, 1, 'an arrow is ours, held or not');
box.focus();
for (const code of ['KeyA', 'Backspace', 'ArrowLeft']) held(code);
assert.equal(stopped, 1, 'the box has them');

// (a map chosen last that this game or version has not: another is chosen, it is said, and it is not forgotten)
for (const [saved, name] of [[{ over: 'ground', groundMap: 'beta GONE' }, 'That map'], [{ over: 'space', spaceMap: 'GONE.TED' }, 'Gone']]) {
  body.replaceChildren();
  el = await open(saved);
  const about = el.querySelector('.about');
  assert(!about.hidden && /is not available here\. Another map was chosen\./.test(about.textContent) && about.textContent.toLowerCase().startsWith(name.toLowerCase()), about.textContent);
  stays(el, 'nothing starts for it');
  el.querySelector('[data-do="back"]').click();
  assert.deepEqual([kept().groundMap, kept().spaceMap], [saved.groundMap, saved.spaceMap]);
  closed = 0;
}

// (choosing a land map, the focus goes on to Time of day, the first of its rows, and not to Clouds)
body.replaceChildren();
el = await open({ over: 'ground', groundMap: 'beta CORUSCANT' });
card(el, 'Endor').focus();
card(el, 'Endor').click();
await sleep(100);
assert.equal(document.activeElement.dataset.key, 'time', 'on to Time of day, not Clouds');
// (with the focus on an option that the next map does not yet have, the redraw leaves it on that map's card, never on Fly)
body.replaceChildren();
el = await open({ over: 'ground', groundMap: 'beta CORUSCANT' });
{
  const fly = el.querySelector('[data-do="start"]'),
    focus = fly.focus.bind(fly),
    next = card(el, 'Endor');
  let onFly = 0;
  fly.focus = () => (onFly++, focus());
  el.querySelectorAll('.opts button').at(-1).focus();
  next.click();
  assert.equal(onFly, 0, 'a redraw that lost the focused option does not go to Fly');
  assert(document.activeElement === next, 'it is on the map\'s card');
}
stays(el, 'nothing started');

// (one file of a map not there: it is not offered. In a module of its own, as what is known is kept)
answer = u => (u.endsWith('MAP.TED') ? 404 : 200);
const other = await import('../public/js/game/sfbetamaps.js?other');
assert.deepEqual((await other.findBetaMaps()).map(b => b.key), Object.keys(BETA_MAPS).filter(k => !BETA_MAPS[k].at.some(f => f.endsWith('MAP.TED'))));
assert(!other.betaUnknown());

// ---- Set Up Battle: opened with Enter held, and then pressed again, it stays open; a ground base kept from another game does not start
for (const saved of [null, { mode: 'deep_strike', dsVariant: 'ground', mapFile: '_MP_LAND_HOTH.TED' }]) {
  for (const k in heard) heard[k].clear();
  body.replaceChildren();
  store.set('swr-sf-setup', JSON.stringify(saved));
  for (const k of [...store.keys()]) if (/setup/i.test(k)) store.set(k, JSON.stringify(saved));
  await openSetup({ maps: SPACE, factions: ['REBEL', 'EMPIRE'], init: { teamFactions: ['REBEL', 'EMPIRE'], players: [] }, start: s => started.push(s) });
  el = body.querySelector('#sf-setup');
  for (let i = 0; i < 20; i++) key('Enter', true);
  for (let i = 0; i < 3; i++) key('Enter'), await sleep(5);
  stays(el, 'Set Up Battle stays open');
  el.querySelectorAll('.card')[1].click();
  await hold();
  stays(el, 'a map chosen in it starts nothing');
  assert(el.querySelector('.opts').contains(document.activeElement), 'and the focus is on what it has to choose');
  // (a pilot who has moved on to another option before the map's facts are in stays on that one)
  el.querySelectorAll('.card')[0].click();
  const on = el.querySelectorAll('.opts button').at(-1);
  on.focus();
  await hold();
  assert(!on.isConnected && document.activeElement.isConnected, 'the options were drawn anew');
  assert.equal(document.activeElement.textContent, on.textContent, 'the focus is on the same option');
  el.querySelector('[data-do="start"]').click();
  assert(SPACE.includes(started[0].mapFile) && started.length === 1, 'a map of the list: ' + started[0]?.mapFile);
  started.length = 0;
}

// ---- both readers of a controller at once, as the page has them: menupad.js (our screens' own) and padinput.js (the whole
// game's, with a pointer of its own). On our screens only the first acts; everywhere else the second does as ever.
// Places are given to what is to be reached, and nothing else has one.
Object.assign(El.prototype, {
  getBoundingClientRect() {
    const [x, y, w, h] = this.at || [0, 0, 0, 0];
    return { left: x, top: y, right: x + w, bottom: y + h, width: w, height: h };
  },
  getClientRects() { return [this.getBoundingClientRect()]; },
  dispatchEvent(e) {
    if (e.type === 'click') this.click();
    if (e.type === 'keydown') for (const fn of [...(heard.keydown || [])]) fn(e);
    return true;
  }
});
Object.defineProperty(El.prototype, 'parentElement', { get() { return this.parentNode; } });
for (const name of ['PointerEvent', 'MouseEvent', 'KeyboardEvent', 'WheelEvent'])
  globalThis[name] = class { constructor(type, o) { Object.assign(this, { type, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} }, o); } };
Object.assign(globalThis, { innerWidth: 1000, innerHeight: 600, screenX: 0, screenY: 0, dispatchEvent() {} });
document.visibilityState = 'visible';
document.styleSheets = [];
const all = el => el.kids.flatMap(k => [k, ...all(k)]);
document.elementFromPoint = (x, y) => all(body).findLast(e => e.at && e.isConnected && x >= e.at[0] && y >= e.at[1] && x < e.at[0] + e.at[2] && y < e.at[1] + e.at[3]) || body;
let frames = [];
globalThis.requestAnimationFrame = fn => frames.push(fn);
frames.push(...(frame ? [frame] : []));
const { padTest } = await import('../public/js/padinput.js'),
  { padKeyboardOpen, closePadKeyboard } = await import('../public/js/padkeyboard.js'),
  { default: trap } = await import('../public/js/pointertrap.js');
const pad = { connected: true, mapping: 'standard', id: 'pad', index: 0, buttons, axes: [0, 0, 0, 0] };
let now = 0,
  pageFirst = false;
const step = () => {
    const due = frames;
    frames = [];
    if (pageFirst) padTest.step((now += 16));
    for (const f of due) f();
    if (!pageFirst) padTest.step((now += 16));
  },
  hit = async n => { buttons[n].pressed = true; step(); await sleep(4); step(); buttons[n].pressed = false; step(); step(); },
  A = 0, B = 1, Y = 3, RIGHT = 15;
answer = () => 200;
for (pageFirst of [false, true]) {
  const order = pageFirst ? 'padinput first' : 'menupad first';
  pads = [pad];
  // Free Flight: D-pad right goes to the next map, A chooses it, and nothing flies
  for (const k in heard) heard[k].clear();
  body.replaceChildren();
  Object.assign(trap, { x: 500, y: 300 });
  store.delete('sbf.freeFlight');
  el = await open({ over: 'space' });
  const [one, two] = el.querySelectorAll('.card'),
    fly = el.querySelector('[data-do="start"]');
  one.at = [100, 100, 100, 50];
  two.at = [300, 100, 100, 50];
  fly.at = [700, 500, 100, 50];
  one.focus();
  step();
  await hit(RIGHT);
  assert(document.activeElement === two, `${order}: the D-pad goes to the next map`);
  await hit(A);
  assert(el.isConnected && !started.length && two.classList.contains('on'), `${order}: A on it chooses the map and starts nothing`);
  await hit(Y);
  await hit(A);
  assert.equal(started.length, 1, `${order}: Y, then A, flies`);
  started.length = 0;
  // Set Up Battle: a map chosen changes no setting, B goes one step back, and A held while it opens does nothing
  body.replaceChildren();
  store.clear();
  buttons[A].pressed = true;
  step();
  await openSetup({ maps: SPACE, factions: ['REBEL', 'EMPIRE'], init: { teamFactions: ['REBEL', 'EMPIRE'], players: [] }, start: s => started.push(s) });
  el = body.querySelector('#sf-setup');
  const other = el.querySelectorAll('.card')[1],
    under = el.querySelector('[data-do="start"]');
  other.at = [100, 100, 100, 50];
  under.at = [450, 275, 100, 50]; // (where the pointer lies)
  el.querySelector('[data-do="back"]').at = [600, 20, 50, 30];
  for (let i = 0; i < 5; i++) step();
  buttons[A].pressed = false;
  step();
  stays(el, `${order}: A held while the screen opens`);
  other.focus();
  await hit(A);
  assert(el.isConnected && !started.length, `${order}: A on a map presses nothing else`);
  el.querySelector('[data-do="change"]').click();
  await hit(B);
  assert(el.isConnected && !el.querySelector('[data-do="side"]'), `${order}: B closes the choice of faction, and only that`);
  // the keyboard on the screen still comes for a box to type in, and B puts it away without leaving
  const find = el.querySelector('.find');
  find.at = [100, 20, 100, 30];
  await hit(A); // (back from there, the first A goes to the top of the screen: the box)
  await hit(A);
  assert(padKeyboardOpen(), `${order}: A on the search box brings the keyboard`);
  await hit(B);
  assert(!padKeyboardOpen() && el.isConnected, `${order}: B puts the keyboard away and stays`);
  await hit(B);
  await hit(B); // (the first B leaves the box)
  assert(!el.isConnected, `${order}: and B again leaves`);
  // on a screen that menupad.js does not work, the pointer clicks what is under it
  body.replaceChildren();
  const plain = body.appendChild(new El('button')) || body.children[0];
  let clicks = 0;
  plain.at = [450, 275, 100, 50];
  plain.addEventListener('click', () => clicks++);
  Object.assign(trap, { x: 500, y: 300 });
  step();
  await hit(A);
  assert.equal(clicks, 1, `${order}: elsewhere the pointer clicks as ever`);
  // the Hangar and the scoreboard read the controller themselves: the pointer clicks nothing over them
  clicks = 0;
  let menus = 0;
  for (const [what, up, down] of [
    ['the Hangar', () => (window.game = { setup: {}, ui: { hangarPicker: { visible: true } }, toggleMenu: () => menus++ }), () => delete window.game],
    ['the scoreboard', () => (body.appendChild(new El('div')), (body.children.at(-1).id = 'sbf-post-scoreboard')), () => body.children.at(-1).remove()]
  ]) {
    up();
    step();
    await hit(A);
    assert.equal(clicks, 0, `${order}: ${what}`);
    if (window.game) {
      await hit(9);
      assert.equal(menus, 1, `${order}: Menu over ${what} opens the game's menu, once`);
    }
    down();
    step();
  }
  pads = [];
  step();
}
closePadKeyboard();

// ---- the battle itself says which of our maps it is on, before its map is read, however it was started (main.js)
const main = fs.readFileSync(path.join(ROOT, 'public/js/main.js'), 'utf8');
assert(/setBeta\(this\.setup\);\s*let map =\s*\(betaMap\(mapFile\)/.test(main), 'Game.start sets it');
console.log('sf map choice: ok');
process.exit();
