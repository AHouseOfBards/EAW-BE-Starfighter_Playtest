// Starfighter Command's own screens (Free Flight's map choice, sffreemenu.js): their look, and how they open, close and are
// worked by mouse, keyboard and controller. A screen fills the window; its sizes are in shares of the window's height.
import { padStep, registerPadDialog, unregisterPadDialog } from './menupad.js';

export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const CSS = `
.sf-screen{--u:min(100vh / 108,100vw / 150);--gold:#d8ba56;--line:#8d7731;--dim:#b3a985;--lit:#ffd968;
position:fixed;inset:0;z-index:330;background:rgba(7,8,10,.9);color:#f3ecd2;user-select:none;letter-spacing:.02em;
font:calc(2 * var(--u))/1.25 'EmpireAtWar-Medium','EmpireAtWar','Eurostile','Segoe UI',Tahoma,'DejaVu Sans',sans-serif}
#sf-setup{--u:min(100vh / 108,100vw / 185)}
.sf-screen *{box-sizing:border-box}
.sf-screen h1,.sf-screen h2{margin:0;font-family:'EmpireAtWar-Bold','EmpireAtWar-Medium','EmpireAtWar','Eurostile','Segoe UI',sans-serif;font-weight:400;line-height:1;color:var(--gold);letter-spacing:.03em}
.sf-screen h1{font-size:calc(4.2 * var(--u))}.sf-screen h2{font-size:calc(2.3 * var(--u))}
.sf-screen .dim{color:var(--dim)}.sf-screen .sp{flex:1}.sf-screen .row{display:flex;align-items:center;gap:calc(1.2 * var(--u))}
.sf-screen .pl{--c:calc(1.3 * var(--u));--f:rgba(15,14,9,.93);position:relative;background:var(--line);clip-path:polygon(var(--c) 0,100% 0,100% calc(100% - var(--c)),calc(100% - var(--c)) 100%,0 100%,0 var(--c))}
.sf-screen .pl::before{content:'';position:absolute;inset:max(1px,calc(.17 * var(--u)));background:var(--f);clip-path:polygon(var(--c) 0,100% 0,100% calc(100% - var(--c)),calc(100% - var(--c)) 100%,0 100%,0 var(--c))}
.sf-screen .pl>*{position:relative}.sf-screen .pad{padding:calc(1.9 * var(--u)) calc(2.1 * var(--u))}
.sf-screen button{font:inherit;color:inherit;letter-spacing:inherit;border:0;cursor:pointer;text-align:left}
.sf-screen .sfb{--c:calc(.7 * var(--u));--f:#22211b;display:flex;align-items:center;justify-content:center;gap:calc(.9 * var(--u));height:calc(3.9 * var(--u));padding:0 calc(1.3 * var(--u));font-size:calc(1.85 * var(--u));line-height:1;white-space:nowrap}
.sf-screen .sfb.tall{height:calc(5.4 * var(--u));padding:0 calc(2.2 * var(--u));font-size:calc(2.1 * var(--u))}
.sf-screen .sfb i{font-style:normal;color:var(--dim)}
.sf-screen .sfb:hover{--f:#37321f;color:#fff6d6}
.sf-screen .sfb.on{background:var(--lit);color:#1a1503;--f:#d9b44a}.sf-screen .sfb.on i{color:#4d3f10}
.sf-screen .sfb.go{height:calc(8 * var(--u));justify-content:center;font:calc(3.6 * var(--u))/1 'EmpireAtWar-Bold','EmpireAtWar-Medium',sans-serif;letter-spacing:.06em}
.sf-screen .sfb.go:hover{--f:#f0cd62;color:#1a1503}
.sf-screen :is(button,input):is(:focus-visible,.eaw-gp-focus){outline:none!important;box-shadow:0 0 0 3px #ffd968,0 0 18px rgba(255,217,104,.65)!important;background:#fff6d6;color:#1a1503;z-index:2}
.sf-screen .sfb:is(:focus-visible,.eaw-gp-focus){--f:#fff0c4;color:#1a1503}.sf-screen .sfb:is(:focus-visible,.eaw-gp-focus) i{color:#4d3f10}
.sf-screen .card:is(:focus-visible,.eaw-gp-focus){color:var(--lit);--f:#3b3110}
.sf-screen .top{position:absolute;left:calc(4 * var(--u));right:calc(4 * var(--u));top:calc(3 * var(--u));height:calc(6.4 * var(--u));display:flex;align-items:center;gap:calc(2.6 * var(--u));white-space:nowrap}
.sf-screen .cols{position:absolute;left:calc(4 * var(--u));right:calc(4 * var(--u));top:calc(11.4 * var(--u));bottom:calc(4 * var(--u));display:grid;gap:calc(2.2 * var(--u))}
.sf-screen .col{min-height:0;min-width:0;display:flex;flex-direction:column;gap:calc(1.8 * var(--u))}
.sf-screen .set{display:flex;flex-wrap:wrap;gap:calc(.7 * var(--u))}
.sf-screen .opt{display:grid;grid-template-columns:auto 1fr;gap:calc(1 * var(--u)) calc(1.8 * var(--u));align-items:center}.sf-screen .opt>span{color:var(--dim)}
.sf-screen input.find{width:calc(26 * var(--u));height:calc(3.9 * var(--u));padding:0 calc(1.3 * var(--u));font:inherit;font-size:calc(1.85 * var(--u));color:#f3ecd2;background:#16140d;border:max(1px,calc(.17 * var(--u))) solid var(--line);border-radius:0;outline:none}
.sf-screen input.find::placeholder{color:#8f8664}.sf-screen input.find:is(:focus-visible,.eaw-gp-focus){background:#16140d;border-color:#fff6d6}
.sf-screen .grid{flex:1;min-height:0;overflow:hidden auto;scrollbar-width:thin;scrollbar-color:var(--gold) #26231a;display:grid;grid-auto-rows:max-content;gap:calc(1.2 * var(--u));padding-right:calc(1 * var(--u));align-content:start}
.sf-screen .card{--c:calc(.9 * var(--u));display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;padding:0}
.sf-screen .im{display:block;margin:max(1px,calc(.17 * var(--u)));aspect-ratio:16/9;background:#05060a;overflow:hidden}
.sf-screen :is(.im,.big){clip-path:polygon(var(--c) 0,100% 0,100% 100%,0 100%,0 var(--c))}
.sf-screen .im canvas,.sf-screen .big canvas{display:block;width:100%;height:100%;object-fit:cover}
.sf-screen .card .nm{display:block;padding:calc(.6 * var(--u)) calc(.9 * var(--u)) calc(.8 * var(--u));font-size:calc(1.85 * var(--u));line-height:1.15}
.sf-screen .card .nm span{color:var(--dim);font-size:calc(1.75 * var(--u));display:block;margin-top:calc(.3 * var(--u));min-height:1.15em}
.sf-screen .ours{position:absolute;right:calc(.8 * var(--u));top:calc(.8 * var(--u));padding:calc(.35 * var(--u)) calc(.8 * var(--u));background:var(--lit);color:#1a1503;font-size:calc(1.75 * var(--u));line-height:1}
.sf-screen .grid .sec{grid-column:1/-1;display:flex;align-items:baseline;gap:calc(1.6 * var(--u));margin-top:calc(1 * var(--u))}.sf-screen .grid .sec:first-child{margin-top:0}.sf-screen .grid .sec p{margin:0;color:var(--dim);font-size:calc(1.85 * var(--u))}
.sf-screen .card:hover{--f:#2a2616}.sf-screen .card.on{background:var(--lit);--f:#43370f;color:var(--lit)}
/* (the ring lies over the picture: a shadow outside the card would be cut off with its corners) */
.sf-screen .card:is(.on,:focus-visible,.eaw-gp-focus)::after{--w:max(3px,calc(.4 * var(--u)));content:'';position:absolute;inset:0;z-index:1;pointer-events:none;background:var(--lit);clip-path:polygon(evenodd,var(--c) 0,100% 0,100% calc(100% - var(--c)),calc(100% - var(--c)) 100%,0 100%,0 var(--c),var(--c) 0,calc(var(--c) + .4 * var(--w)) var(--w),calc(100% - var(--w)) var(--w),calc(100% - var(--w)) calc(100% - var(--c) - .4 * var(--w)),calc(100% - var(--c) - .4 * var(--w)) calc(100% - var(--w)),var(--w) calc(100% - var(--w)),var(--w) calc(var(--c) + .4 * var(--w)),calc(var(--c) + .4 * var(--w)) var(--w))}
.sf-screen .card:is(:focus-visible,.eaw-gp-focus)::after{background:#fff6d6}
.sf-screen .big{flex:1;min-height:0;background:#05060a;margin:max(1px,calc(.17 * var(--u)));margin-bottom:0;overflow:hidden}
.sf-screen .target{display:grid;gap:calc(1 * var(--u))}.sf-screen .target[hidden]{display:none}.sf-screen .target .sfb{flex:1 0 30%;padding:0 calc(1.1 * var(--u))}
.sf-screen .host{display:flex;flex-direction:column;align-items:flex-start;gap:calc(1.1 * var(--u))}.sf-screen .host .row{align-self:stretch}.sf-screen .code{flex:1;font-size:calc(2 * var(--u));color:var(--dim)}.sf-screen .code b{color:var(--lit);user-select:text;font-weight:400}
.sf-screen .fields{align-self:stretch;display:grid;grid-template-columns:5fr 8fr 4fr;gap:calc(1.2 * var(--u))}.sf-screen .fields label{display:grid;gap:calc(.5 * var(--u));color:var(--dim);font-size:calc(1.7 * var(--u))}.sf-screen .fields input.find{width:100%;text-overflow:ellipsis;box-sizing:border-box}
.sf-screen .teams{flex:1;min-height:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:calc(1.8 * var(--u))}
.sf-screen .team{display:flex;flex-direction:column;align-items:center;gap:calc(1.2 * var(--u));min-height:0;padding-inline:calc(1.1 * var(--u));text-align:center}.sf-screen .us{--line:#2f6f85}.sf-screen .them{--line:#8a4030}
.sf-screen .us h2{color:#55c3ea}.sf-screen .them h2{color:#f2643f}
.sf-screen .team .list{align-self:stretch;min-height:0;overflow:hidden auto;scrollbar-width:thin;scrollbar-color:var(--gold) #26231a;display:flex;flex-direction:column;gap:calc(.7 * var(--u));margin-top:calc(.8 * var(--u))}
.sf-screen .team .list .sfb{flex:none}.sf-screen .team h3{margin:0;padding:0 calc(1 * var(--u));text-align:left;font-size:calc(1.85 * var(--u));font-weight:normal;color:var(--gold)}.sf-screen .craft{padding:calc(.35 * var(--u)) calc(1 * var(--u));text-align:left;font-size:calc(1.85 * var(--u));color:#d9d0b0}
.sf-screen .nav{justify-content:flex-start;width:100%}.sf-screen .page{position:absolute;inset:calc(1.9 * var(--u)) calc(2.1 * var(--u));display:flex;flex-direction:column;gap:calc(1.4 * var(--u))}
.sf-screen .body{flex:1;min-height:0;overflow:hidden auto;scrollbar-width:thin;scrollbar-color:var(--gold) #26231a;padding-right:calc(1 * var(--u))}
.sf-screen .st{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:calc(2 * var(--u));align-items:center;min-height:calc(7 * var(--u));border-bottom:1px solid #3a3420}
.sf-screen .st small{display:block;color:var(--dim);font-size:calc(1.75 * var(--u));margin-top:calc(.4 * var(--u))}.sf-screen .val{flex:none;width:calc(10.5 * var(--u));text-align:right}
.sf-screen .sl{position:relative;flex:1;height:calc(3 * var(--u));cursor:pointer;touch-action:none}.sf-screen .sl::before,.sf-screen .sl b{content:'';position:absolute;left:0;top:50%;height:calc(.6 * var(--u));margin-top:calc(-.3 * var(--u));background:var(--gold)}.sf-screen .sl::before{right:0;background:#3a3420}
.sf-screen .sl i{position:absolute;top:50%;width:calc(1.4 * var(--u));height:calc(2.6 * var(--u));margin:calc(-1.3 * var(--u)) 0 0 calc(-.7 * var(--u));background:#f3ecd2}
.sf-screen .st+.ask{margin-top:calc(2.4 * var(--u))}.sf-screen .binds{columns:calc(56 * var(--u));column-gap:calc(2.4 * var(--u));margin-top:calc(1.4 * var(--u))}.sf-screen .bind{display:flex;gap:calc(.6 * var(--u));break-inside:avoid;margin-bottom:calc(.7 * var(--u))}.sf-screen .bind [data-do="bind"]{flex:1;min-width:0}.sf-screen button:disabled{visibility:hidden}.sf-screen [data-do][hidden]{display:none}
.sf-screen.open{background:linear-gradient(90deg,transparent 45%,rgba(5,5,6,.55) 66%,rgba(5,5,6,.86) 80%,rgba(5,5,6,.9))}
.sf-screen .menu{position:absolute;right:calc(7 * var(--u));top:0;bottom:0;width:calc(64 * var(--u));display:flex;flex-direction:column;justify-content:center;gap:calc(3 * var(--u))}
.sf-screen .menu .name{font:calc(4.3 * var(--u))/1 'EmpireAtWar-Bold','EmpireAtWar-Medium',sans-serif;text-align:center;white-space:nowrap}
.sf-screen .menu .name img{display:block;width:100%;margin-bottom:calc(-1.9 * var(--u))}
.sf-screen .ask-box{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(calc(76 * var(--u)),92vw);padding:calc(4 * var(--u));text-align:center}.sf-screen .ask-box h2{line-height:1.25;font-size:calc(2.9 * var(--u))}.sf-screen .ask-box .row{justify-content:center;margin-top:calc(3.4 * var(--u))}.sf-screen .ask-box .sfb{width:calc(18 * var(--u))}
.sf-screen .mi{width:100%;height:calc(6 * var(--u));margin-top:calc(1.15 * var(--u));font-size:calc(2.4 * var(--u));justify-content:flex-start;padding:0 calc(2.6 * var(--u));letter-spacing:.04em}
.sf-screen .mi:is(:focus,.eaw-gp-focus){background:var(--lit)!important;--f:#d9b44a!important;color:#1a1503}
.sf-screen .mi .done{color:#9fd68a;font:bold calc(2.2 * var(--u)) Tahoma,'DejaVu Sans',sans-serif}.sf-screen .mi:is(:focus,.eaw-gp-focus) .done{color:#1a1503}
`;

const ARROWS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] };

// Puts the look on the page (the Hangar, sfhangar.js, has it too).
export function screenStyle() {
  if (document.getElementById('sf-screen-style')) return;
  const style = document.createElement('style');
  style.id = 'sf-screen-style';
  style.textContent = CSS;
  document.head.append(style);
}

// Opens a screen with the page `html`: { el, $, close }. `over`: it lies over the game's own dialogs. `acts`: what a button's data-do does, given the button (its `back`
// is Escape and B too, and its `start` the controller's Menu button).
export function openScreen({ id, html, acts, onClose, over = false }) {
  screenStyle();
  const el = document.createElement('div');
  el.className = 'sf-screen';
  el.id = id;
  el.innerHTML = html;
  const $ = sel => el.querySelector(sel),
    close = () => {
      removeEventListener('keydown', onKey, true);
      unregisterPadDialog(el);
      el.remove();
      onClose?.();
    };
  acts.back ||= close;
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-do]');
    if (!b || !el.contains(b)) return;
    window.game?.audio?.play?.('GUI_Button_Press_1_SFX');
    acts[b.dataset.do]?.(b, e);
  });
  const onKey = e => {
    // (hidden, another screen lies over it, or a dialog of the game's own is asking something)
    if ([...document.querySelectorAll('.sf-screen')].filter(s => s.style.display !== 'none').at(-1) !== el) return;
    if (!over && [...document.querySelectorAll('.dlg-veil')].some(v => v.style.display !== 'none')) return;
    if (acts.key?.(e)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    const at = document.activeElement,
      typing = at?.tagName === 'INPUT' && el.contains(at);
    // (held down, Enter would go on to press whatever the first press put the focus on)
    if (e.repeat && /^(Numpad)?Enter$/.test(e.code)) return e.preventDefault();
    if (e.code === 'Escape') typing ? at.blur() : acts.back();
    else if (ARROWS[e.code] && !(typing && ARROWS[e.code][0])) {
      const seen = [...el.querySelectorAll('button,input')].filter(b => b.offsetWidth && !b.disabled),
        to = padStep(seen, at, ...ARROWS[e.code]);
      to?.focus({ focusVisible: true });
      to?.scrollIntoView?.({ block: 'nearest' });
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  addEventListener('keydown', onKey, true);
  document.body.append(el);
  registerPadDialog({
    id,
    veil: el,
    page: true,
    ctls: { get: k => (k === 'IDC_BACK_BUTTON' ? $('[data-do="back"]') : k === 'IDC_START_BUTTON' ? $('[data-do="start"],.start') : undefined) },
    api: { padScope: () => acts.scope?.() ?? true }
  });
  return { el, $, close };
}

// Asks a question with Yes and No, No chosen first (and Escape and B are No): `done` is told which, once it has closed.
export function openAsk(question, done, { over = false } = {}) {
  const answer = yes => () => {
    screen.close();
    done(yes);
  };
  const screen = openScreen({
    id: 'sf-ask',
    over,
    html: `<div class="pl ask-box" role="dialog"><h2>${esc(question)}</h2><div class="row"><button class="pl sfb tall" data-do="yes"><span>Yes</span></button><button class="pl sfb tall" data-do="back"><span>No</span></button></div></div>`,
    // (over a battle that loads, frames are too far apart for a button: sfloadguard.js reads the controller itself)
    acts: { yes: answer(true), back: answer(false), ...(over && { scope: () => false }) }
  });
  screen.$('[data-do="back"]').focus({ focusVisible: true });
  return screen;
}
