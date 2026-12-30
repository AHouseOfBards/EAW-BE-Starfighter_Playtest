// Watches a Starfighter battle while it loads. One that fails, or stands still, is not left on its loading screen: the page
// is loaded again, which lets go of all the battle held, and opens the screen the battle came from with a message over it
// (frontend.js open). Escape and B leave a battle that is loading.
import { pendingFiles } from '../vfs.js';
import { gpuFallbackReason, lastGpuLoss } from '../gpu/env.js';
import { beatsNow, forgetTrouble, troubleNow } from './sfalive.js';
import { betaOf } from './sfbetamaps.js';
import { sfMapName } from './sfmapnames.js';
import { SF_MODES, sfModeKey } from './sfmodes.js';
import { padButtonName } from './sfpadbinds.js';
import { esc, openAsk, openScreen } from './sfscreen.js';

const KEY = 'sf-after-load',
  // How long nothing may come in or get done (ms, while the page is seen and runs): longer than a battle's thread is waited
  // for (sfbattlelink.js START_WAIT), after which the battle loads again without it.
  STALL = 200000,
  // How long a lost WebGL picture has to come back.
  GPU_WAIT = 15000;

export const isWatched = setup => !!setup?.starfighterMode && !setup.attract && !setup.benchmark;

// The screen a battle was set up on.
export function cameFrom(setup) {
  if (setup.sfNet) return setup.sfNet.role === 'host' ? 'host' : 'join';
  const mode = sfModeKey(setup.starfighterMode);
  return mode === 'free_flight' ? 'free' : SF_MODES[mode]?.solo ? 'academy' : 'setup';
}

const WHAT = {
  file: 'A file of this map is missing or damaged.',
  error: 'There was an error while loading.',
  stall: 'Loading stopped.',
  gpu: 'The graphics card stopped responding.',
  crash: 'The browser closed the page while it was loading.',
  host: "The host's battle did not load.",
  lost: 'The connection to the host was lost.'
};
const THEN = { join: 'Join again, or pick another battle.', academy: 'Try again.' };
export function failText({ kind, map }, from) {
  return {
    title: map && from !== 'academy' ? `${map} did not load` : 'The battle did not load',
    text: `${WHAT[kind] || WHAT.error}\n${THEN[from] || 'Try again, or pick another map.'}`
  };
}

// Why loading stands still, for the details.
const waitingOn = () => {
  const { reading = [], ...rest } = pendingFiles();
  return `at "${window.loadLog?.at(-1)?.[1] || 'start'}", reading ${reading.join(', ') || 'nothing'}, ${JSON.stringify(rest)}`;
};

// Runs `run`, which loads the battle of `game`; `leave` loads the page again. Resolves once the battle is up or was left.
export function watchLoad(game, run, leave, { stall = STALL, tick = 1000 } = {}) {
  const { setup } = game,
    from = cameFrom(setup),
    net = setup.sfNet,
    hadGpu = !gpuFallbackReason(),
    seen = [];
  let over = false,
    gone = false,
    ask = null,
    gpuTimer = 0;
  forgetTrouble();

  const hint = document.createElement('div');
  hint.className = 'sf-leave';
  hint.style.cssText = 'position:fixed;left:2.2vh;bottom:1.6vh;z-index:320;font:1.7vh Tahoma,"DejaVu Sans",sans-serif;color:#c8b46a;text-shadow:0 0 3px #000;pointer-events:none';
  document.body.append(hint);

  const record = fail => ({ from, fail, ...(net?.role === 'host' && { host: { title: net.title || '', password: net.password || '' } }) });
  const keep = fail => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(record(fail)));
    } catch {}
  };
  const problem = (kind, e) => ({
    kind,
    map: betaOf(setup)?.name || sfMapName(setup.sfOptions?.variant === 'ground' && setup.sfOptions.landMap ? setup.sfOptions.landMap : setup.mapFile) || '',
    line: [setup.mapFile, setup.starfighterMode, kind, ...new Set([String(e?.message || e || ''), e?.message === troubleNow() ? '' : troubleNow() || '', ...seen])].filter(Boolean).join(' | ').slice(0, 1500)
  });

  function end() {
    if (over) return false;
    over = true;
    clearInterval(timer);
    clearInterval(pads);
    clearTimeout(gpuTimer);
    for (const off of offs) off();
    ask?.close();
    hint.remove();
    if (!gone) drop();
    if (game.loadGuard === guard) game.loadGuard = null;
    return true;
  }
  // (the others in the battle of a host who does not get into it are told, and it needs a moment to go out)
  function away(fail) {
    if (!end()) return;
    keep(fail);
    const session = net?.session;
    if (net?.role === 'host') session?.broadcast?.({ k: 'sf-end', why: fail ? 'host' : 'lost' });
    setTimeout(
      () => {
        try {
          session?.close?.();
        } catch {}
        leave();
      },
      session ? 300 : 0
    );
  }
  function fail(kind, e) {
    if (over) return;
    const p = problem(kind, e);
    console.error('The battle did not load:', p.line, e);
    window.loadFailed = String(e?.message || e || kind);
    away(p);
  }
  const guard = (game.loadGuard = { fail, done: end });

  const offs = [];
  const listen = (to, type, fn, capture) => {
    to.addEventListener(type, fn, capture);
    offs.push(() => to.removeEventListener(type, fn, capture));
  };
  const question = () => {
    if (ask || over) return;
    ask = openAsk('Leave this battle?', yes => {
      ask = null;
      if (yes) away(null);
    }, { over: true });
  };
  listen(window, 'keydown', e => {
    if (e.code !== 'Escape' || ask) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    question();
  }, true);
  // (an error in a callback does not reach the loading, which may then wait for good: it is in the details)
  const note = e => seen.length < 3 && seen.push(String(e.reason?.message || e.message || e.reason || 'error'));
  listen(window, 'error', note);
  listen(window, 'unhandledrejection', note);
  listen(window, 'webglcontextlost', () => {
    gpuTimer ||= setTimeout(() => fail('gpu', 'the WebGL context was lost'), GPU_WAIT);
  }, true);
  listen(window, 'webglcontextrestored', () => {
    clearTimeout(gpuTimer);
    gpuTimer = 0;
  }, true);
  // (a graphics device that keeps failing loads the page again itself: gpu/env.js dropGPU)
  const drop = () => {
    try {
      sessionStorage.removeItem(KEY);
    } catch {}
  };
  listen(window, 'pagehide', () => {
    if (hadGpu && gpuFallbackReason()) keep(problem('gpu', lastGpuLoss())), (gone = true);
    else drop();
  });
  // (a browser that ends the page itself, mostly for want of memory, says nothing: what is kept from the start is still
  // there when the page is loaded again)
  keep(problem('crash', 'the page ended'));
  if (net?.role === 'client') {
    const on = (what, fn) => offs.push(net.session.on(what, fn) || (() => {}));
    on('closed', why => fail('lost', why));
    on('message', (peer, m) => peer === 0 && m?.k === 'sf-end' && fail(m.why === 'host' ? 'host' : 'lost', 'the host ended the battle'));
  }

  let last = '',
    still = 0,
    at = performance.now();
  const timer = setInterval(() => {
    const now = performance.now(),
      sign = `${beatsNow()} ${window.loadLog?.length} ${JSON.stringify(pendingFiles())}`;
    // (one long step of work is not a halt: time counts only while the page runs, and is seen)
    still = sign === last ? still + (document.hidden ? 0 : Math.min(now - at, 2 * tick)) : 0;
    last = sign;
    at = now;
    if (still >= stall) fail('stall', waitingOn());
  }, tick);
  // (what is held as the battle starts to load is not pressed in it)
  let held = { a: true, b: true, x: true };
  const pads = setInterval(() => {
    const all = [...(navigator.getGamepads?.() || [])].filter(Boolean),
      on = n => all.some(p => p.buttons[n]?.pressed),
      axis = all.reduce((x, p) => x || (Math.abs(p.axes?.[0] || 0) > 0.6 ? p.axes[0] : 0), 0),
      now = { a: on(0), b: on(1), x: on(14) || on(15) || !!axis },
      just = k => now[k] && !held[k],
      button = what => ask.el.querySelector(`[data-do="${what}"]`);
    hint.textContent = all.length ? `Esc / ${padButtonName('B')}  Leave` : 'Esc  Leave';
    if (!ask) just('b') && question();
    else if (just('b')) button('back').click();
    else if (just('a')) button(button('yes') === document.activeElement ? 'yes' : 'back').click();
    else if (just('x')) button(on(14) || axis < 0 ? 'yes' : 'back').focus({ focusVisible: true });
    held = now;
  }, 60);

  return Promise.resolve()
    .then(run)
    .then(end, e => {
      // (a battle that was left stops on what it no longer has)
      if (over || game.ended) return void end();
      fail(e?.kind || (game.map ? 'error' : 'file'), e);
    });
}

// What the last page left to be shown: { from, fail, host }, or null.
export function takeAfter() {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    sessionStorage.removeItem(KEY);
    if (kept) before = kept.host || null;
    return kept;
  } catch {
    return null;
  }
}
// The host's battle name and password from before, once.
let before = null;
export function hostBefore() {
  const was = before;
  before = null;
  return was || {};
}

export function openLoadFail(fail, from) {
  const { title, text } = failText(fail, from);
  const screen = openScreen({
    id: 'sf-load-fail',
    html: `<div class="pl ask-box" role="alertdialog"><h2>${esc(title)}</h2><p style="margin:calc(1.4 * var(--u)) 0 0;line-height:1.5;white-space:pre-line;font-size:calc(2.1 * var(--u))">${esc(text)}</p>
      <div class="more" hidden><p style="margin:calc(2 * var(--u)) 0;font-size:calc(1.6 * var(--u));text-align:left;overflow-wrap:anywhere;user-select:text;color:var(--dim)">${esc(fail.line)}</p></div>
      <div class="row"><button class="pl sfb tall" data-do="back"><span>OK</span></button><button class="pl sfb tall" data-do="details"><span>Details</span></button><button class="pl sfb tall" data-do="copy" hidden><span>Copy</span></button></div></div>`,
    acts: {
      details(b) {
        screen.$('.more').hidden = false;
        b.hidden = true;
        const copy = screen.$('[data-do="copy"]');
        copy.hidden = false;
        copy.focus({ focusVisible: true });
      },
      async copy(b) {
        const done = await navigator.clipboard?.writeText(fail.line).then(() => true, () => false);
        b.firstElementChild.textContent = done ? 'Copied' : 'Not copied';
      }
    }
  });
  screen.$('[data-do="back"]').focus({ focusVisible: true });
  return screen;
}
