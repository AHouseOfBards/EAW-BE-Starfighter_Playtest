// Do the beta maps (public/js/game/sfbetamaps.js) load for players? To be run before every release: the page is built as the
// site's own workflow builds it (.github/workflows/pages.yml, from the files that are committed or staged only), served from a
// subfolder by a server that tells capitals apart, and each beta map is started from the menu in the base game and in every
// supported mod that is installed, until the pilot flies; then once more, as a second flight. The same again with the files
// as the desktop app packs and answers them (tools/build-app.mjs, src-tauri/src/lib.rs). It ends with 1 and says what is
// missing where any of them does not fly.
//   SWR_GAME=<game folder> node tools/check-beta-maps.mjs [--as site,app] [--games base,1770851727] [--maps ENDOR] [--gl] [--jobs 2]
//   --maps: beta maps that must be there (without it: those whose files are in this build). --gl: with WebGL; it fails where
//   the page then draws with the other renderer than the one asked for. OUT has every error and warning of each page in its
//   console.txt. CHROME: the
//   browser's program. GATE: a command put before each browser's own (a queue for browsers). OUT: where it works (tmp folder).
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasMod, modDirs } from './sf-mods.mjs';

const ME = fileURLToPath(import.meta.url),
  ROOT = path.join(path.dirname(ME), '..'),
  args = process.argv.slice(2),
  opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d),
  GAME = process.env.SWR_GAME || path.join(ROOT, '..', 'Star Wars Empire at War'),
  WORKSHOP = process.env.SWR_WORKSHOP || path.join(GAME, '..', '..', 'workshop', 'content', '32470'),
  OUT = path.resolve(process.env.OUT || path.join(os.tmpdir(), 'check-beta-maps')),
  SUB = '/a-page/', // (the site is in a folder of its host)
  sleep = ms => new Promise(r => setTimeout(r, ms));

// ---- the files, as each of the two ways hands them out
function stage(as) {
  const at = path.join(OUT, as);
  fs.rmSync(at, { recursive: true, force: true });
  // (only what git knows: a map's file that nobody added is missing here as it is on the site)
  for (const f of execFileSync('git', ['ls-files', '-z', 'public', 'tools', 'CNAME', 'package.json', '.github/workflows/pages.yml'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0')) {
    if (!f || !fs.existsSync(path.join(ROOT, f))) continue;
    fs.mkdirSync(path.dirname(path.join(at, f)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, f), path.join(at, f));
  }
  // (both builds ask git which files there are)
  const env = { ...process.env, GIT_DIR: execFileSync('git', ['rev-parse', '--absolute-git-dir'], { cwd: ROOT, encoding: 'utf8' }).trim(), GIT_WORK_TREE: at };
  if (as === 'app') {
    execFileSync(process.execPath, ['tools/build-app.mjs', '--stage'], { cwd: at, stdio: 'inherit', env });
    return;
  }
  const yml = fs.readFileSync(path.join(at, '.github/workflows/pages.yml'), 'utf8').replace(/\r/g, ''),
    run = /- name: Build\n[\s\S]*?run: \|\n((?: {10}.*\n|\n)+)/.exec(yml)?.[1];
  if (!run) throw new Error('pages.yml has no step "Build" as this check knows it');
  const sh = path.join(at, 'build.sh'),
    bash = process.platform === 'win32' ? ['C:/Program Files/Git/bin/bash.exe', 'bash'].find(b => b === 'bash' || fs.existsSync(b)) : 'bash';
  // (npx goes through a shell here, whose lines are too short for the list of files: the same program without it)
  const esbuild = /npx --yes (esbuild@[\d.]+)/.exec(run)?.[1],
    box = path.join(OUT, 'esbuild');
  let steps = run.replace(/^ {10}/gm, '');
  if (process.platform === 'win32' && esbuild) {
    const exe = path.join(box, 'node_modules/@esbuild/win32-x64/esbuild.exe');
    if (!fs.existsSync(exe)) execFileSync('npm', ['install', '--no-save', '--prefix', box, esbuild], { shell: true, stdio: 'inherit' });
    steps = steps.replaceAll('npx --yes ' + esbuild, `"${exe.replace(/\\/g, '/')}"`);
  }
  fs.writeFileSync(sh, 'set -e\n' + steps);
  execFileSync(bash, ['-e', 'build.sh'], { cwd: at, stdio: ['ignore', 'ignore', 'inherit'], env: { ...env, GITHUB_SHA: '0000000', LOBBY_URL: '' } });
  // (a player's browser keeps the maps by this list: one that is not on it would be loaded in another way than theirs is)
  const list = path.join(at, 'public/js/game/sfpacklist.js'),
    told = fs.existsSync(list) ? fs.readFileSync(list, 'utf8') : null,
    left = told === null ? [] : fs.readdirSync(path.join(at, 'public/SFMAPS'), { recursive: true }).map(f => 'SFMAPS/' + String(f).replace(/\\/g, '/')).filter(f => /\/([^/]*LIST\.BIN|[^/]+\.TED)$/.test(f) && !told.includes(f));
  if (left.length) throw new Error('not on the list of our own maps (sfpacklist.js): ' + left.join(', '));
}

// The page's own files: `get(name)` gives [bytes] or null. A name counts letter by letter, as on the site's server.
function filesOf(as) {
  const dir = path.join(OUT, as, as === 'app' ? 'dist-app' : 'public'),
    names = new Set(fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.relative(dir, path.join(e.parentPath, e.name)).replace(/\\/g, '/')));
  // (the app: tauri takes a file of a kind it does not know for a page, and the app's server passes pages on only as such.
  // Its rule is written here again; where the app's changes, this must too)
  const rust = fs.readFileSync(path.join(ROOT, 'src-tauri/src/lib.rs'), 'utf8').replace(/\s+/g, ' '),
    looks = /\.filter\(\|a\| \{? ?(?:\/\/.*?(?=!a))?!a\.mime_type\.contains\("html"\) \|\| rel\.to_lowercase\(\)\.ends_with\("\.html"\) \|\| !is_html_doc\(&a\.bytes\)/.test(rust),
    plain = /\.filter\(\|a\| \{? ?!a\.mime_type\.contains\("html"\) \|\| rel\.to_lowercase\(\)\.ends_with\("\.html"\) \}?\)/.test(rust);
  if (as === 'app' && looks === plain) throw new Error("the app answers for its files by a rule this check does not know (src-tauri/src/lib.rs, asset_resolver): write it here too");
  const KNOWN = /\.(css|less|sass|styl|csv|ico|m?js|json|jsonld|mp4|rtf|svg|txt|bin)$/i,
    // (kinds tauri knows by their first bytes)
    SEEN = /\.(png|jpe?g|webp|gif|wasm|gz|mp3|wav|woff2?|ttf|otf|webm|ogg|zip)$/i;
  return name => {
    if (!names.has(name)) return null;
    const b = fs.readFileSync(path.join(dir, name));
    if (as !== 'app' || /\.html$/i.test(name) || KNOWN.test(name) || SEEN.test(name)) return b;
    return looks && !/^\s*<(!doctype html|html)/i.test(b.subarray(0, 64).toString('latin1')) ? b : null;
  };
}
const MIME = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', wasm: 'application/wasm', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', mp3: 'audio/mpeg', wav: 'audio/wav' };

const free = () =>
  new Promise(done => {
    const s = http.createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => done(port));
    });
  });

// ---- one browser: every beta map in one game
async function one(as, id) {
  const back = await free(),
    port = await free(),
    cdp = await free(),
    work = path.join(OUT, `${as}-${id}`),
    file = filesOf(as),
    lost = new Set(),
    kids = [];
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const log = fs.openSync(path.join(work, 'server.txt'), 'w'),
    env = { ...process.env, SWR_GAME: GAME, TEMP: work, TMP: work };
  kids.push(spawn(process.execPath, ['server.mjs', '--port', String(back), ...modDirs(WORKSHOP, id).flatMap(d => ['--mod', d])], { cwd: ROOT, env, stdio: ['ignore', log, log] }));
  const front = http
    .createServer((req, res) => {
      const top = as === 'site' ? SUB : '/',
        url = new URL(req.url, 'http://x'),
        name = decodeURIComponent(url.pathname).slice(top.length);
      if (!url.pathname.startsWith(top)) return res.writeHead(404).end();
      if (/^(asset|api)\//.test(name)) {
        const to = http.request({ port: back, path: '/' + req.url.slice(top.length), method: req.method, headers: { ...req.headers, host: 'localhost:' + back } }, r => (res.writeHead(r.statusCode, r.headers), r.pipe(res)));
        to.on('error', () => res.destroy());
        return req.pipe(to);
      }
      const b = file(name || 'index.html');
      if (!b) {
        lost.add(name);
        return res.writeHead(404, { 'Content-Type': 'text/html' }).end('<!doctype html><title>404</title>');
      }
      res.writeHead(200, {
        'Content-Type': MIME[name.split('.').pop().toLowerCase()] || 'application/octet-stream',
        'Content-Length': b.length,
        ...(as === 'app' ? { 'Cache-Control': 'no-cache', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' } : { 'Cache-Control': 'max-age=600' })
      });
      res.end(req.method === 'HEAD' ? undefined : b);
    })
    .listen(port, '127.0.0.1');
  const flown = [];
  let failed = null;
  try {
    await openPage({ as, cdp, work, env, kids, url: `http://localhost:${port}${as === 'site' ? SUB : '/'}play.html${args.includes('--gl') ? '?webgl' : ''}`, back, flown });
  } catch (e) {
    failed = e;
  }
  // (a browser has programs of its own, which hold its files)
  for (const k of kids) process.platform === 'win32' ? spawnSync('taskkill', ['/PID', String(k.pid), '/T', '/F']) : k.kill();
  front.close();
  front.closeAllConnections?.();
  await sleep(1500);
  // (what cannot be cleared away now is cleared by the next run: it must not hide the result)
  try {
    fs.rmSync(path.join(work, 'profile'), { recursive: true, force: true, maxRetries: 8, retryDelay: 300 });
  } catch (e) {
    console.log(`(left behind: ${work}/profile, ${e.code})`);
  }
  // (what a page asks for that is not there: only the maps' own files count)
  const maps = [...lost].filter(n => /SFMAPS|coruscant/i.test(n) && !flown.known?.has(n));
  if (failed || maps.length) {
    console.log(`FAILED ${as} ${id}: ${failed?.message || ''}${maps.length ? `\n  not there: ${maps.slice(0, 20).join(', ')}` : ''}`);
    return 1;
  }
  console.log(`ok ${as} ${id}: ${flown.join('; ')}`);
  return 0;
}

async function openPage({ as, cdp, work, env, kids, url, back, flown }) {
  const program =
    process.env.CHROME ||
    ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => fs.existsSync(p));
  if (!program) throw new Error('no browser found (set CHROME)');
  for (let i = 0; ; i++) {
    if (await fetch(`http://localhost:${back}/play.html`).then(r => r.ok, () => false)) break;
    if (i > 240) throw new Error('the game server did not start');
    await sleep(500);
  }
  const flags = ['--headless=new', '--mute-audio', '--no-first-run', '--enable-gpu', '--enable-unsafe-webgpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-component-update', '--disable-background-networking', '--window-size=1920,1080'];
  kids.push(spawn(program, [...flags, ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), `--remote-debugging-port=${cdp}`, `--user-data-dir=${path.join(work, 'profile')}`, 'about:blank'], { stdio: 'ignore', env }));
  let page = null;
  for (let i = 0; i < 300 && !page; i++) {
    await sleep(250);
    page = await fetch(`http://127.0.0.1:${cdp}/json`).then(r => r.json(), () => []).then(l => l.find(t => t.type === 'page'));
  }
  if (!page) throw new Error('the browser did not start');
  const ws = new WebSocket(page.webSocketDebuggerUrl),
    waiting = new Map(),
    said = [];
  await new Promise(r => (ws.onopen = r));
  const note = (kind, text) => (fs.appendFileSync(path.join(work, 'console.txt'), `[${kind}] ${String(text).slice(0, 2000)}\n`), text);
  let n = 0,
    gone = false,
    last = '',
    most = 0;
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) waiting.get(m.id)?.(m), waiting.delete(m.id);
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'warning') note('warning', m.params.args.map(a => a.description ?? a.value ?? '').join(' '));
    else if (m.method === 'Runtime.exceptionThrown') said.push(note('exception', m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') said.push(note('error', m.params.args.map(a => a.description ?? a.value ?? '').join(' ')));
    else if (m.method === 'Inspector.targetCrashed') gone = true;
    else if (m.method === 'Debugger.paused') held?.(m.params.callFrames);
  };
  // where a page is that answers nothing: the lines it is held at, by their own text (they are packed small)
  let held = null;
  const place = async () => {
    const at = new Promise(r => (held = r));
    send('Debugger.pause');
    const frames = await Promise.race([at, sleep(8000).then(() => null)]);
    send('Debugger.resume');
    if (!frames) return 'nowhere: its script does not run';
    return frames.slice(0, 6).map(f => {
      const name = decodeURIComponent(new URL(f.url || 'x:/').pathname).replace(SUB, '/').slice(1),
        file = path.join(OUT, as, as === 'app' ? 'dist-app' : 'public', name),
        line = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n')[f.location.lineNumber] || '' : '';
      return `${f.functionName || '?'} ${name}:${f.location.lineNumber + 1} "${line.slice(Math.max(0, f.location.columnNumber - 60), f.location.columnNumber + 60)}"`;
    }).join(' < ');
  };
  const send = (method, params = {}) => new Promise(done => (waiting.set(++n, done), ws.send(JSON.stringify({ id: n, method, params })))),
    ask = async (expression, ms = 60000) => {
      const r = await Promise.race([send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }), sleep(ms).then(() => null)]);
      if (gone) throw new Error(`the page crashed (its browser ended it). Last seen: ${last}. Most memory: ${most} MB`);
      if (!r) throw new Error(`the page does not answer for ${ms / 1000} s. Last seen: ${last}. It is at: ${await place()}`);
      if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || 'fault in the page');
      return r.result?.result?.value;
    },
    until = async (what, seconds, name) => {
      for (const from = Date.now(); Date.now() - from < seconds * 1000; await sleep(300)) {
        // (a page that loads itself again gives no answer for a moment)
        const lost = e => (/crashed|does not answer/.test(e.message) ? Promise.reject(e) : null),
          now = JSON.parse((await ask(`JSON.stringify([(window.loadLog||[]).at(-1)?.[1]||'',Math.round((performance.memory?.usedJSHeapSize||0)/1048576)])`).catch(lost)) || 'null');
        if (now) (last = `${now[0]}, ${now[1]} MB`), (most = Math.max(most, now[1]));
        const is = await ask(what).catch(lost);
        if (is) return is;
      }
      const r = await Promise.race([send('Page.captureScreenshot', { format: 'jpeg', quality: 80 }), sleep(20000)]);
      if (r?.result?.data) fs.writeFileSync(path.join(work, 'stuck.jpg'), Buffer.from(r.result.data, 'base64'));
      throw new Error(`${name}: not after ${seconds} s. Loading: ${await ask('JSON.stringify((window.loadLog||[]).slice(-4))')}. Said: ${said.slice(-3).join(' | ').slice(0, 600) || 'nothing'}. Picture: ${path.join(work, 'stuck.jpg')}`);
    },
    press = (list, re) => ask(`(()=>{const l=[...document.querySelectorAll(${JSON.stringify(list)})].filter(e=>e.offsetWidth&&${re}.test((e.innerText||'').trim()));l.sort((a,b)=>a.innerText.length-b.innerText.length);l[0]?.click();return !!l[0]})()`);
  for (const d of ['Runtime', 'Page', 'Inspector', 'Debugger']) await send(d + '.enable');
  await send('Page.navigate', { url });
  // (by its words, which the game's own letters keep beside the picture of them: which id the button has depends on the
  // entries a mod adds to the main menu)
  const START = `[...document.querySelectorAll('[data-id^="IDC_MAIN_MENU"]')].find(e=>[e,...e.querySelectorAll('*')].some(x=>/^starfighter command$/i.test((x._nativeLabel?.text||x.textContent||'').trim())))`,
    menu = async () => {
      await until(`!!${START}||!!document.querySelector('#sf-menu')`, 300, 'the main menu');
      for (let i = 0; i < 40 && !(await ask(`!!document.querySelector('#sf-menu')`)); i++) await ask(`${START}?.click()`), await sleep(1500);
      await until(`!!document.querySelector('#sf-menu')`, 5, "the Starfighter modes' menu");
      await press('button,[data-do],a', '/^Free Flight/i');
      // (a mod that is not supported yet asks first)
      await sleep(500);
      await ask(`document.querySelector('#sf-ask [data-do="yes"]')?.click()`);
      await until(`!!document.querySelector('#sf-free-menu .card')`, 90, "Free Flight's maps");
      await press('#sf-free-menu [data-do=over]', '/^Ground$/i');
      await sleep(1000);
    };
  await menu();
  // which there are, by the page itself: their files, and the picture on their card
  const all = JSON.parse(await ask(`import(new URL('js/game/sfbetamaps.js',location.href).href).then(async m=>{const here=(await m.findBetaMaps()).map(b=>b.key);return JSON.stringify(await Promise.all(Object.entries(m.BETA_MAPS).map(async([key,b])=>({key,file:b.file,name:b.name,at:b.at,here:here.includes(key),picture:b.picture||'',seen:!b.picture||(await fetch(b.picture)).ok}))))})`)),
    want = opt('--maps', '').split(',').filter(Boolean),
    maps = all.filter(b => (want.length ? want.includes(b.key) : b.here));
  flown.known = new Set(all.filter(b => !b.here && !want.includes(b.key)).flatMap(b => [...b.at, b.picture]));
  for (const k of want) if (!all.some(b => b.key === k)) throw new Error('there is no beta map ' + k);
  for (const b of maps) if (!b.here) throw new Error(`${b.name}: none of its files is there (${b.at.join(', ')})`);
  if (!maps.length) throw new Error('no beta map is in this build');
  for (const b of maps) if (!b.seen) throw new Error(`${b.name}: its picture ${b.picture} is not there`);
  for (const b of maps)
    for (const turn of ['first', 'again']) {
      const what = `${b.name}, ${turn} time`;
      await until(`[...document.querySelectorAll('#sf-free-menu .card')].some(c=>/beta/i.test(c.innerText)&&c.innerText.includes(${JSON.stringify(b.name)}))`, 60, `${what}: its card`);
      await ask(`(()=>{window.loadLog=[];window.loadFailed='';const c=[...document.querySelectorAll('#sf-free-menu .card')].find(c=>/beta/i.test(c.innerText)&&c.innerText.includes(${JSON.stringify(b.name)}));if(!c.classList.contains('on'))c.click()})()`);
      // (Enter held down and pressed again on its card, as a player's keyboard does it: the set-up must stay open)
      await ask(`[...document.querySelectorAll('#sf-free-menu .card')].find(c=>c.classList.contains('on')).focus()`);
      for (let i = 0; i < 24; i++) {
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', autoRepeat: i % 12 !== 0 });
        if (i % 12 === 11) await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
        await sleep(30);
      }
      if (!(await ask(`!!document.querySelector('#sf-free-menu')&&!window.game?.world?.sfLand`))) throw new Error(`${what}: choosing it started the flight`);
      await sleep(800);
      said.length = 0;
      const from = Date.now();
      await press('#sf-free-menu [data-do=start]', '/./');
      const up = await until(`window.loadFailed?'!'+window.loadFailed:!!window.game?.ui?.hangarPicker?.visible`, 300, `${what}: the Hangar`);
      if (up !== true) throw new Error(`${what}: ${up.slice(1)}`);
      const took = (Date.now() - from) / 1000,
        parts = JSON.parse(await ask(`JSON.stringify([...(window.loadLog||[]),[performance.now(),'']])`)),
        long = {};
      for (let i = 1; i < parts.length; i++) long[parts[i - 1][1]] = (long[parts[i - 1][1]] || 0) + parts[i][0] - parts[i - 1][0];
      await ask(`(()=>{const p=game.ui.hangarPicker,i=Math.max(0,p.roster.findIndex(r=>!r.bp));p.selectedIdx=i;p.tryLaunch(i)})()`);
      await until(`!!game.ui.flownLead?.()&&game.world.time>3`, 60, `${what}: the pilot flies`);
      await sleep(8000);
      const drawn = await ask(`game.renderer.gpu?'WebGPU':'WebGL'`),
        wanted = args.includes('--gl') ? 'WebGL' : 'WebGPU';
      if (drawn !== wanted) throw new Error(`${what}: asked for ${wanted}, the page draws with ${drawn}`);
      const now = JSON.parse(await ask(`(()=>{const u=game.ui.flownLead?.(),L=game.world.sfLand;return JSON.stringify({flies:!!u&&!u.dead,map:String(L?.map||''),own:!!L?.made||/^SF_/.test(L?.map||''),things:L?.things?.list.length||0,x:Math.round(u?.x),y:Math.round(u?.y),z:Math.round(u?.z)})})()`));
      if (now.map.toUpperCase() !== b.file.toUpperCase() || !now.own || now.things < 1000) throw new Error(`${what}: another map was loaded (${JSON.stringify(now)})`);
      if (!now.flies) throw new Error(`${what}: the pilot was lost at once`);
      const pic = await Promise.race([send('Page.captureScreenshot', { format: 'jpeg', quality: 85 }), sleep(20000)]);
      if (pic?.result?.data) fs.writeFileSync(path.join(work, `${b.key}-${turn}.jpg`), Buffer.from(pic.result.data, 'base64'));
      const faults = said.filter(s => /exception|error|not found|did not/i.test(s) && !/lobby|websocket|ERR_CONNECTION/i.test(s));
      if (faults.length) throw new Error(`${what}: the page said ${faults.slice(0, 3).join(' | ').slice(0, 500)}`);
      flown.push(`${b.name} ${turn} ${took.toFixed(1)} s ${drawn}`);
      fs.appendFileSync(path.join(work, 'times.txt'), `${what}: ${took.toFixed(1)} s (${Object.entries(long).filter(([k, v]) => k && v > 200).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', ')}; most memory ${most} MB)\n`);
      await ask(`document.querySelector('#quitBtn')?.click()`);
      await until(`!window.game?.world?.sfLand`, 90, `${what}: back at the menu`);
      await sleep(2000);
      if (!(await ask(`!!document.querySelector('#sf-free-menu .card')`))) await menu();
    }
}

// ---- all of them
if (args[0] === '--one') process.exit(await one(args[1], args[2]));
if (!fs.existsSync(GAME)) throw new Error('no game folder (set SWR_GAME)');
const { SF_SOURCES } = await import('../public/js/game/sffactions.js'),
  games = opt('--games', '')?.split(',').filter(Boolean),
  ids = games.length ? games : ['base', ...Object.keys(SF_SOURCES).filter(id => /^\d+$/.test(id) && hasMod(WORKSHOP, id))],
  ways = opt('--as', 'site,app').split(','),
  todo = ways.flatMap(as => ids.map(id => [as, id])),
  gate = (process.env.GATE || '').split(' ').filter(Boolean);
for (const id of ids) if (id !== 'base' && !hasMod(WORKSHOP, id)) throw new Error('not installed: ' + id);
if (!args.includes('--staged')) for (const as of ways) stage(as);
let bad = 0;
await Promise.all(
  Array.from({ length: Math.min(3, +opt('--jobs', 2)) }, async () => {
    for (let t; (t = todo.shift()); ) {
      const cmd = [...gate, process.execPath, ME, '--one', ...t, ...['--maps'].flatMap(k => (opt(k) ? [k, opt(k)] : [])), ...(args.includes('--gl') ? ['--gl'] : [])],
        kid = spawn(cmd[0], cmd.slice(1), { stdio: 'inherit', env: { ...process.env, SWR_GAME: GAME, OUT } });
      bad += (await new Promise(r => kid.on('exit', r))) ? 1 : 0;
    }
  })
);
console.log(bad ? `FAILED: ${bad} of ${ways.length * ids.length}` : `all beta maps load: ${ids.length} games, ${ways.join(' and ')}`);
process.exit(bad ? 1 : 0);
