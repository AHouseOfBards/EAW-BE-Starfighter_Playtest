// Starfighter Command's menu: its own column of entries over the battle behind the main menu.
import { ACADEMY_PARTS, finishedParts } from './sfacademyparts.js';
import { academyHas } from './sfacademy.js';
import { sfSoon } from './sffactions.js';
import { nameTab, warmLoadLogo } from './sfloadlogo.js';
import { openGameOptions } from './sfgameoptions.js';
import { openSettings } from './sfsettings.js';
import { showPilotStats } from './sfstatsui.js';
import { esc, openAsk, openScreen } from './sfscreen.js';

// Flight Academy's entries: the parts this game has, a finished one with its tick.
export function academyItems(start, has = academyHas) {
  const done = finishedParts();
  return ACADEMY_PARTS.filter(p => has(p.id)).map(p => ({ label: p.label, done: done.has(p.id), go: () => start(p.id) }));
}

// Opens it over `front` (frontend.js FrontEnd). In a mod folder (`host`) it is the first screen: it has Options and the game
// and mod page too, and Back leaves. `at`: the screen to go on to at once (sfloadguard.js cameFrom). Returns { close, ready }:
// ready resolves when that one is up.
export function openSfMenu(front, { host = false, at = '' } = {}) {
  warmLoadLogo();
  nameTab(true);
  const modes = front.starfighter,
    under = front.menus.stack.map(d => [d, d.veil.style.display]),
    art = document.getElementById('frontOverlay');
  for (const [d] of under) d.veil.style.display = 'none';
  if (art) art.style.display = 'none';

  const show = on => {
    screen.el.style.display = on ? '' : 'none';
    if (on) focus();
  };
  // Another screen in this one's place. `open` is given what brings the menu back, and returns false if it did not open.
  const run = open => () => front.runMode({ label: 'Starfighter Command', open }, show);
  // (a dialog of the game's own: the menu is back once it and those over it are closed)
  const dialog = open =>
    run(async back => {
      const depth = front.menus.stack.length;
      await open();
      if (front.menus.stack.length <= depth) return false;
      const timer = setInterval(() => {
        if (front.menus.stack.length > depth) return;
        clearInterval(timer);
        for (const [d] of under) d.veil.style.display = 'none';
        if (screen.el.isConnected) back();
      }, 60);
      return true;
    });
  // (a mod that is not supported yet says so first, once a visit)
  const ask = go => async () => {
    const mod = !front.askedSoon && sfSoon();
    if (mod) {
      show(false);
      const yes = await new Promise(done => openAsk(`${mod} is not supported yet. Play anyway?`, done));
      show(true);
      if (!yes) return;
    }
    front.askedSoon = true;
    go();
  };
  const to = page => () => {
    trail.push({ page, at: 0 });
    draw();
  };

  const options = run(async back => {
    let on = true;
    await openGameOptions({ options: () => ((on = false), dialog(() => front.options())()), onClose: () => on && back() });
    return true;
  });
  const main = () => ({
    title: 'Starfighter Command',
    logo: 'icons/starfighter/name.svg',
    items: [
      { label: 'Free Flight', go: ask(run(modes.free)) },
      { label: 'Single Player', go: ask(run(modes.setup)) },
      { label: 'Multiplayer', go: ask(to(multiplayer)) },
      { label: 'Flight Academy', go: ask(to(academy)) },
      {
        label: 'Pilot Stats',
        go: run(async back => {
          showPilotStats(back);
          return true;
        })
      },
      {
        label: 'Flight Settings',
        go: run(async back => {
          let on = true;
          openSettings({ options: () => ((on = false), options()), onClose: () => on && back() });
          return true;
        })
      },
      ...(host
        ? [
            { label: 'Options', go: options },
            { label: 'Game and Mods', go: () => front.leave('index.html') }
          ]
        : [])
    ]
  });
  const join = hosting =>
    run(async back => {
      front.game.audio.unlock();
      modes.multiplayer(hosting, back);
      return true;
    });
  const multiplayer = () => ({
    title: 'Multiplayer',
    items: [
      { label: 'Host a Battle', go: join(true) },
      { label: 'Join a Battle', go: join(false) }
    ]
  });
  // (a part starts at once: it needs no set-up)
  const academy = () => ({ title: 'Flight Academy', items: academyItems(modes.academy) });

  const trail = [{ page: main, at: 0 }];
  let items = [];
  const focus = () => screen.$(`[data-i="${trail.at(-1).at}"]`)?.focus();
  function draw() {
    const { title, logo, items: list } = trail.at(-1).page();
    items = list;
    screen.$('.name').innerHTML = logo ? `<img src="${logo}" alt="${esc(title)}" draggable="false">` : esc(title);
    screen.$('.list').innerHTML =
      list.map((item, i) => `<button class="pl sfb mi" data-do="item" data-i="${i}"><span>${esc(item.label)}</span>${item.done ? '<span class="sp"></span><span class="done" aria-label="Finished">✓</span>' : ''}</button>`).join('') +
      '<button class="pl sfb mi" data-do="back"><span>Back</span></button>';
    focus();
  }
  const screen = openScreen({
    id: 'sf-menu',
    html: '<div class="menu"><div class="name"></div><div class="list"></div></div>',
    acts: {
      item(b) {
        trail.at(-1).at = +b.dataset.i;
        items[+b.dataset.i].go();
      },
      back() {
        if (trail.length > 1) {
          trail.pop();
          draw();
        } else if (host) front.leave();
        else screen.close();
      }
    },
    onClose() {
      nameTab(false);
      for (const [d, was] of under) d.veil.style.display = was;
      if (art) art.style.display = '';
    }
  });
  screen.el.classList.add('open');
  // (the entry under the mouse is the one chosen, so only one is ever lit)
  screen.el.addEventListener('pointerover', e => e.target.closest('.mi')?.focus());
  if (at === 'join' || at === 'host') trail.push({ page: multiplayer, at: at === 'host' ? 0 : 1 });
  if (at === 'academy') trail.push({ page: academy, at: 0 });
  draw();
  const next = { free: run(modes.free), setup: run(modes.setup), join: join(false), host: join(true) }[at];
  screen.ready = Promise.resolve(next?.());
  return screen;
}
