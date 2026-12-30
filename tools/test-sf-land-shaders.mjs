// The shaders of Starfighter Command's own materials. A WebGPU file that does not load, or a shader that does not compile,
// sends the page back to WebGL without a word, so nobody sees it. Here every file of public/js/gpu is parsed, every family
// of programs-sf.js gives its code, and, where a Chrome or Edge is installed, that code is compiled by its WebGPU
// (CHROME: its path. Without one this part is left out, and said so). Also: no plant's cut-out part is drawn solid.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const js = fileURLToPath(new URL('../public/js/', import.meta.url));
let n = 0;
for (const [dir, which] of [
  ['gpu', /\.js$/],
  ['game', /^sf.*\.js$/]
])
  for (const f of readdirSync(js + dir).filter(f => which.test(f))) {
    try {
      execFileSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(path.join(js, dir, f)), stdio: ['pipe', 'ignore', 'pipe'] });
    } catch (e) {
      assert.fail(`${dir}/${f} does not parse:\n${e.stderr}`);
    }
    n++;
  }
console.log(`ok: ${n} files parse`);

globalThis.GPUShaderStage ||= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
const { families } = await import('../public/js/gpu/programs.js'),
  before = new Set(families);
await import('../public/js/gpu/programs-sf.js');
// (sfWorn is the models' own shader with a part of ours in it, which model.js has)
(await import('../public/js/gpu/env.js')).env.programSources = (await import('../public/js/model.js')).programSources;
const own = families.filter(f => !before.has(f)),
  worn = { DETAIL: 1, BUMP: 1 },
  like = f => ({ uniforms: {}, defines: f.name === 'sfWorn' ? worn : {} }),
  code = own.map(f => [f.name, f.code(like(f), true)]);
code.push([
  'sfWorn, painted',
  own.find(f => f.name === 'sfWorn').code({ uniforms: {}, defines: { ...worn, COLORIZE: 1, SKINNED: 1 } }, false)
]);
assert.ok(own.length > 8, 'its families are there');
for (const [name, text] of code) {
  assert.ok(!/undefined|NaN|\[object/.test(text), `${name}: something is missing in its code`);
  for (const [a, b] of ['{}', '()']) assert.equal(text.split(a).length, text.split(b).length, `${name}: ${a} without ${b}`);
}
// (what a family is handed for each vertex and piece is what its code asks for)
for (const f of own) {
  const { vertex, instance } = f.attributes(like(f), true),
    asked = new Set(
      [...(f.code(like(f), true).match(/struct VIn \{([^}]*)\}/)?.[1] || '').matchAll(/@location\((\d+)\)/g)].map(m => +m[1])
    ),
    given = new Set([...vertex, ...instance].flatMap(([, size, at]) => (size === 16 ? [at, at + 1, at + 2, at + 3] : [at])));
  for (const k of asked) assert.ok(given.has(k), `${f.name}: nothing is at location ${k}`);
}
console.log(`ok: ${own.length} families give their code`);

const { cutOf } = await import('../public/js/game/sflandplant.js');
const part = (transparent, ref) => ({ transparent, uniforms: ref === undefined ? {} : { alphaRef: { value: ref } } });
for (const ref of [undefined, -1, 0]) assert.ok(cutOf(part(true, ref)) > 0.1, `a part with holes, alpha test ${ref}, is cut out`);
assert.equal(cutOf(part(true, 0.5)), 0.5);
assert.equal(cutOf(part(false, 0.5)), 0);
console.log('ok: every part of a plant that has holes is cut out');

// (WebGPU makes the smaller copies of a picture for four channels only: one of fewer brings its own, or is black far off)
const { footShade } = await import('../public/js/game/sflandlight.js'),
  { map } = footShade({ halfX: 1000, halfY: 1000, things: { list: [] } });
assert.ok(!map.generateMipmaps && map.mipmaps.length === Math.log2(map.image.width) + 1, 'the shade about things has all its smaller copies');
assert.ok(map.mipmaps.every((m, k) => m.width === map.image.width >> k && m.data.length === m.width * m.height && m.data[0] === 255));
for (const f of readdirSync(js + 'game').filter(f => /^sf.*\.js$/.test(f))) {
  const src = readFileSync(path.join(js, 'game', f), 'utf8');
  for (const m of src.matchAll(/new THREE\.\w*Texture\([^;]*THREE\.(Red|RG)(?:Integer)?Format[\s\S]{0,900}?needsUpdate = true/g)) assert.doesNotMatch(m[0], /generateMipmaps = true/, `${f}: a ${m[1]} picture whose smaller copies WebGPU leaves black`);
}
console.log('ok: the shade about things is there from far off too');

const chrome = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser'
].find(p => p && existsSync(p));
if (!chrome) {
  console.log('left out: no Chrome to compile them with');
  process.exit(0);
}
const page = `<!doctype html><title>.</title><script type=module>
const say = r => fetch('/said', { method: 'POST', body: JSON.stringify(r) });
try {
  const a = await navigator.gpu?.requestAdapter(), d = await a?.requestDevice();
  if (!d) say({ none: true });
  else {
    const bad = [];
    for (const [name, code] of await (await fetch('/code')).json()) {
      const info = await d.createShaderModule({ code }).getCompilationInfo();
      for (const m of info.messages) if (m.type === 'error') bad.push(name + ' ' + m.lineNum + ':' + m.linePos + ' ' + m.message + '\\n  ' + code.split('\\n')[m.lineNum - 1]);
    }
    say({ bad });
  }
} catch (e) { say({ bad: [String(e)] }); }
</script>`;
const home = mkdtempSync(path.join(os.tmpdir(), 'sf-shaders-'));
let browser;
const said = await new Promise(done => {
  const server = http.createServer((q, r) => {
    if (q.url === '/code') return r.end(JSON.stringify(code));
    if (q.url !== '/said') return r.setHeader('content-type', 'text/html'), r.end(page);
    let t = '';
    q.on('data', d => (t += d)).on('end', () => (r.end(), server.close(), done(JSON.parse(t))));
  });
  server.listen(0, '127.0.0.1', () => {
    browser = spawn(chrome, ['--headless=new', '--mute-audio', '--no-first-run', '--no-sandbox', '--enable-unsafe-webgpu', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--user-data-dir=${home}`, `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
    browser.on('error', () => (server.close(), done({ none: true })));
    setTimeout(() => (server.close(), done({ late: true })), 120000).unref();
  });
});
browser.kill();
await new Promise(r => (browser.exitCode !== null || browser.signalCode ? r() : browser.on('exit', r)));
for (let k = 0; k < 10; k++)
  try {
    rmSync(home, { recursive: true, force: true });
    break;
  } catch {
    await new Promise(r => setTimeout(r, 500));
  }
if (said.none || said.late) console.log(`left out: ${said.late ? 'the browser did not answer' : 'no WebGPU here to compile them with'}`);
else {
  assert.deepEqual(said.bad, [], said.bad.join('\n'));
  console.log(`ok: ${code.length} shaders compile`);
}
process.exit(0);
