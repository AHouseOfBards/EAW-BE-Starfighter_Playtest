// The files of our own land maps are listed as they are (tools/sf-packs.mjs), and the service worker (public/sw.js) downloads
// each once: a later build that has the same file asks the network for nothing, one with another file gets that one and drops
// the old; a file cut short is not kept; and quiet loading stops, unless a battle has asked for the same file. No game files.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import vm from 'node:vm';
import { packs } from './sf-packs.mjs';
import { PACKS } from '../public/js/game/sfpacklist.js';
import { BETA_MAPS } from '../public/js/game/sfbetamaps.js';

assert.deepEqual(PACKS, packs(), 'a map of ours has changed: run node tools/sf-packs.mjs');
for (const [key, b] of Object.entries(BETA_MAPS)) if (b.at.some(p => PACKS[p])) for (const p of b.at) assert(PACKS[p], `${key} has ${p}`);

const SITE = 'https://x.test/repo/',
  shaOf = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16),
  stores = new Map([
    ['swr-shell-v4', new Map()],
    ['swr-kept-/repo/|SFMAPS/OTHER/LIST.BIN@1', new Map()]
  ]),
  caches = {
    keys: async () => [...stores.keys()],
    delete: async k => stores.delete(k),
    match: async (url, { cacheName }) => stores.get(cacheName)?.get(url)?.clone(),
    open: async k => (
      stores.has(k) || stores.set(k, new Map()),
      { put: async (url, res) => void stores.get(k).set(url, res), match: async url => stores.get(k).get(url)?.clone() }
    )
  };
let site = {},
  asked = [],
  gate = null,
  line = []; // (what becomes of the next requests: 'drops', 'silent', 'halfway')
// The worker of one build. (A page opened later has a new one: nothing but the stores is left of the last.)
function build() {
  const on = {},
    ctx = vm.createContext({
      URL,
      Map,
      Set,
      Headers,
      Response,
      AbortController,
      Uint8Array,
      Array,
      Blob,
      crypto,
      console,
      clearTimeout,
      caches,
      setTimeout: (fn, ms) => setTimeout(fn, ms / 100),
      location: new URL('sw.js', SITE),
      navigator: {},
      fetch: async (r, { signal } = {}) => {
        const rel = new URL(r.url ?? r).pathname.slice('/repo/'.length);
        asked.push(rel);
        const now = line.shift();
        if (now === 'drops') throw new Error('Failed to fetch');
        const cut = new Promise((_, no) => signal?.addEventListener('abort', () => no(new Error('stopped'))));
        cut.catch(() => {});
        if (now === 'silent') await cut;
        if (now === 'halfway')
          return new Response(
            new ReadableStream({ start: ctl => (ctl.enqueue(new TextEncoder().encode('fi')), cut.catch(e => ctl.error(e))) })
          );
        if (gate) await Promise.race([gate, new Promise((_, no) => signal?.addEventListener('abort', () => no(new Error('stopped'))))]);
        return site[rel] ? new Response(site[rel]) : new Response('', { status: 404 });
      }
    });
  ctx.self = {
    registration: { scope: SITE },
    addEventListener: (k, fn) => (on[k] = fn),
    skipWaiting() {},
    clients: { claim: async () => {} }
  };
  vm.runInContext(fs.readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), ctx);
  return {
    // (its text, once what is to be kept is)
    async get(rel, headers = {}) {
      const waits = [];
      let answer;
      on.fetch({
        request: { method: 'GET', url: SITE + rel, mode: 'cors', destination: '', headers: new Headers(headers) },
        respondWith: p => (answer = p),
        waitUntil: p => waits.push(p)
      });
      const text = await (await answer).text();
      await Promise.all(waits);
      return text;
    },
    say: data => on.message({ data, waitUntil() {} })
  };
}
const L = 'SFMAPS/ENDOR/LIST.BIN',
  at = text => `${L}?sha=${shaOf(text)}`,
  mine = () => [...stores.keys()].filter(k => k.includes(L));

site[L] = 'first map';
let sw = build();
assert.deepEqual(await Promise.all([sw.get(at('first map')), sw.get(at('first map'))]), ['first map', 'first map']);
assert.deepEqual(asked, [L], 'asked for twice at once, downloaded once');
sw = build();
site = {};
assert.equal(await sw.get(at('first map')), 'first map', 'the next build has it without the network');
assert.equal(asked.length, 1);

site[L] = 'second map';
assert.equal(await sw.get(at('second map')), 'second map');
assert.equal(asked.length, 2);
assert.deepEqual(mine(), [`swr-kept-/repo/|${L}@${shaOf('second map')}`], 'the old one is gone');
assert.equal(stores.size, 3, 'other stores are left alone');

site[L] = 'third m';
assert.equal(await sw.get(at('third map')), 'third m');
assert.equal(mine()[0].split('@')[1], shaOf('second map'), 'what is not the file asked for is not kept, and drops nothing');
site[L] = 'third map';
assert.equal(await sw.get(at('third map')), 'third map', 'and is asked for again');

// quiet loading
let open;
gate = new Promise(r => (open = r));
site[L] = 'fourth map';
const quiet = () => sw.get(at('fourth map'), { 'x-quiet': '1' }),
  stop = () => sw.say({ stopQuiet: SITE + at('fourth map') }),
  soon = () => new Promise(r => setTimeout(r, 5));
let q = quiet().catch(e => e.message);
await soon();
stop();
assert.equal(await q, 'stopped');
q = quiet();
await soon();
const battle = sw.get(at('fourth map'));
await soon();
stop();
open();
assert.deepEqual(await Promise.all([q, battle]), ['fourth map', 'fourth map'], 'a battle that waits for it gets it');

// a bad line: dropped twice, then it comes; one that never answers, and one that stops in the middle, end by themselves, and
// the next to ask gets a new download
gate = null;
asked = [];
site[L] = 'fifth map';
line = ['drops', 'drops'];
assert.equal(await sw.get(at('fifth map')), 'fifth map');
assert.equal(asked.length, 3);
site[L] = 'sixth map';
line = ['silent'];
assert.equal(await sw.get(at('sixth map')), 'sixth map', 'an answer that never comes is asked for again');
site[L] = 'seventh map';
line = ['halfway'];
assert.equal(await sw.get(at('seventh map')).catch(e => e.message), 'stopped', 'whoever waits for it is told');
assert.equal(await sw.get(at('seventh map')), 'seventh map');
assert.equal(mine()[0].split('@')[1], shaOf('seventh map'));
line = ['drops', 'drops', 'drops'];
assert.equal(await sw.get(at('eighth')).catch(e => e.message), 'Failed to fetch');
site = {};
assert.equal(await sw.get(at('ninth')), '', 'none there: its answer as it is');
console.log('sf packs: ok');
