// The browser tab's name, and Starfighter Command's icon and name on a battle's loading screen: at the right end of the title's own row, which every
// game's loading screen leaves free. A long title in a narrow window takes the room: then only the name stays, or neither.
const PICTURES = ['icons/starfighter/icon-192.png', 'icons/starfighter/name-edge.svg'];
const kept = [];
// Fetches its pictures ahead: once a battle loads, they would wait behind all of its files.
export function warmLoadLogo() {
  if (kept.length) return;
  for (const src of PICTURES) {
    const img = Object.assign(new Image(), { fetchPriority: 'high', src });
    img.decode?.().catch(() => {});
    kept.push(img);
  }
}

// Where the letters on canvas `c` end, in its own pixels: it can be a good deal wider than they are.
function inkEnd(c) {
  try {
    const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    for (let x = c.width - 1; x >= 0; x--) for (let y = 0; y < c.height; y++) if (data[(y * c.width + x) * 4 + 3] > 40) return x + 1;
  } catch {}
  return c.width;
}

// (a battle opened by a link has no menu before it to do so)
if (/[?&]sfmode=/.test(globalThis.location?.search || '')) warmLoadLogo();

// The browser tab's words: Starfighter Command's own while its menu or one of its battles is up, else the page's.
let page = null;
export function nameTab(ours) {
  page ??= document.title;
  document.title = ours ? 'Starfighter Command, Empire at War Browser Edition' : page;
}

export function loadLogo(dlg) {
  const title = dlg.ctl('IDC_STATIC_PLANET_NAME');
  if (!title) return;
  // (Awakening of the Rebellion draws a sign of its own at that end: its screen has the places for the facts but no headings)
  const own = dlg.ctl('IDC_STATIC_TERRAIN') && !dlg.ctl('IDC_STATIC_MED1'),
    logo = document.createElement('div');
  logo.className = 'sf-load-logo';
  logo.style.cssText = `position:absolute;right:${own ? 19.5 : 12.5}vw;display:flex;align-items:center;gap:1.4vh;transform:translateY(-50%);pointer-events:none`;
  // (the very pictures fetched ahead, so they are there with the screen)
  warmLoadLogo();
  kept[0].style.height = '9.4vh';
  kept[1].style.height = '6.2vh';
  kept[1].alt = 'Starfighter Command';
  logo.append(...kept);
  dlg.veil.append(logo);
  // (the title's own ends: its words are pictures of letters in some games and plain text in others)
  const words = () => {
    const drawn = title.querySelectorAll('canvas');
    if (drawn.length)
      return [...drawn].map(c => {
        const { left, top, bottom, width } = c.getBoundingClientRect();
        return { top, bottom, right: left + (width * inkEnd(c)) / (c.width || 1) };
      });
    const range = document.createRange();
    range.selectNodeContents(title);
    return [...range.getClientRects()];
  };
  const fit = () => {
    if (!logo.isConnected) {
      late.disconnect();
      return removeEventListener('resize', refit);
    }
    const lines = words(),
      [icon] = logo.children;
    if (!lines.length) return;
    logo.style.top = (Math.min(...lines.map(l => l.top)) + Math.max(...lines.map(l => l.bottom))) / 2 + 'px';
    const free = () => logo.getBoundingClientRect().left > Math.max(...lines.map(l => l.right)) + innerHeight * 0.03;
    icon.hidden = false;
    logo.style.visibility = '';
    if (free()) return;
    icon.hidden = true;
    if (!free()) logo.style.visibility = 'hidden';
  };
  const late = new MutationObserver(fit); // (the letters may still be loading)
  late.observe(title, { childList: true, subtree: true });
  const refit = () => requestAnimationFrame(fit); // (after the dialog has laid itself out again)
  addEventListener('resize', refit);
  for (const img of logo.children) img.onload = fit;
  fit();
}
