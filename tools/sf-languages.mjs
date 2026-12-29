// Writes starfighter-languages.md and the picture of the signs in it, starfighter-languages.svg, from what the cockpits
// themselves say: node tools/sf-languages.mjs. Run it after changing a word in a cabin or a sign in sfletters.js:
// tools/test-sf-letters.mjs fails while the guide is behind. (What it says besides the lists is written here.)
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { wordsOf } from './sf-cabin-words.mjs';
import { CABINS } from '../public/js/game/sfcockpitcabins.js';
import { WORDS, printOf } from '../public/js/game/sfcabinwords.js';
import { SCRIPTS, lettersWide, strokesOf } from '../public/js/game/sfletters.js';

const ROOT = new URL('../', import.meta.url),
  GUIDE = new URL('starfighter-languages.md', ROOT),
  PICTURE = new URL('starfighter-languages.svg', ROOT);

// The craft each cabin is made for (others may borrow it: sfcockpitvariants.js).
export const CRAFT = {
  rebel_xwing: 'T-65B X-wing', rebel_ywing: 'Y-wing', rebel_bwing: 'B-wing', rebel_awing: 'RZ-1 A-wing', rebel_vwing: 'V-wing', rebel_z95: 'Z-95 Headhunter',
  rebel_falcon: 'Millennium Falcon', rebel_ewing: 'E-wing', a9: 'A-9 Vigilance interceptor', tie_standard: 'TIE Fighter', tie_interceptor: 'TIE Interceptor',
  tie_bomber: 'TIE Bomber', tie_defender: 'TIE Defender', tie_advanced: 'TIE Advanced', tie_phantom: 'TIE Phantom', tie_v38: 'V38 assault fighter',
  scimitar: 'Scimitar assault bomber', gen_gunboat: 'Star Wing assault gunboat', missile_boat: 'Missile Boat', slave1: 'Slave I', zann_starviper: 'StarViper',
  zann_houndstooth: "Hound's Tooth", zann_pirate: 'Pirate fighter', zann_ig2000: 'IG-2000', zann_skipray: 'Skipray Blastboat', gen_republic: 'ARC-170',
  torrent: 'V-19 Torrent', ntb: 'NTB-630 bomber', ntb_wedge: 'NTB-630 bomber (the other model)', actis: 'Eta-2 Actis', gen_royal: 'N-1 starfighter',
  gen_separatist: 'Belbullab-22', ginivex: 'Ginivex fighter', porax: 'Porax-38', hex_bomber: 'Sabaoth bomber', gen_droid: 'Vulture droid', umbaran: 'Umbaran starfighter',
  gen_chiss: 'Clawcraft', janah: 'Janah bomber', gen_veteran: 'Preybird', morning_star: 'MorningStar-A', gen_hutt: 'Dunelizard', scyk: 'M3-A Scyk',
  kimogila: 'M12-L Kimogila', gen_corporate: 'IRDA fighter', t_wing: 'T-wing', h_wing: 'H-wing', cutlass: 'Cutlass-9', k_wing: 'K-wing',
  pursuer: 'Pursuer enforcement ship', fang: 'Fang Fighter', gauntlet: 'Gauntlet', gen_mandalorian: 'Cabur', davaab: 'Davaab fighter', besuliik: "Bes'uliik",
  halo_broadsword: 'F-41 Broadsword', halo_sabre: 'Sabre', halo_longsword: 'Longsword, Shortsword', halo_banshee: 'Banshee', halo_seraph: 'Seraph',
  halo_cov_heavy: 'Cerastes', vong_skipper: 'Coralskipper', vong_chamber: 'Yorik Grutta', sekotan: 'Sekotan fighter'
};

// What the short words are short for. (Every word of one to three letters must be here or among the plain ones below.)
const SHORT = {
  AFT: 'the rear', ADV: 'advanced (warheads)', APU: 'auxiliary power unit', AUX: 'auxiliary', BATT: 'battery', BRK: 'brake', BUS: 'main power line', CGE: 'prisoner cages', CH: 'channel',
  COM: 'comms', COMM: 'comms', COMP: 'computer', DN: 'down', DOR: 'doors', DR: 'bay doors', DRD: 'the astromech droid', DRV: 'drive: how hard the engines run',
  EJC: 'ejection seat', EMP: 'hit by an electromagnetic pulse: the engines are weak', ENG: 'engine', FLT: 'flight', FWD: 'forward', FZ: 'bomb fuzes', GEN: 'generator',
  GRV: 'gravity on board', HT: 'heater', HTR: 'heater', HYD: 'hydraulics', HYP: 'hyperdrive', IFF: 'identification, friend or foe', IGN: 'ignition', INT: 'intercom', ION: 'ion cannons; on a lamp: hit by an ion shot, the craft is slow',
  JETT: 'jettison', KAJIDIC: 'a Hutt crime family: its open channel', LT: 'lights', LTS: 'lights', LVL: 'the level drive, which keeps the cockpit upright', MAG: 'magnetic seal', MSL: 'missiles', NAV: 'navigation',
  O2: 'oxygen', PUP: "the Nashtah Pup, the Hound's Tooth's escape craft", PWR: 'power', QL: 'quad guns, lower', QU: 'quad guns, upper', RCS: 'reaction control system: the small jets that turn a craft',
  REC: 'recorder', RMP: 'ramp', 'S-F': 'S-foils', SHD: 'shield', SHLD: 'shield', SPD: 'speed', SQD: 'squadron', STBD: 'starboard, right', TB1: 'torpedo tube 1', TB2: 'torpedo tube 2',
  TGT: 'targeting computer', THR: 'throttle', TORP: 'torpedoes', TRK: 'target tracking', TRN: 'turning of the wings between landing and flight', TRP: 'torpedoes', TUR: 'turret',
  TX: 'transmit', UNSC: 'United Nations Space Command', VNS: 'thrust vanes', VOL: 'volume', WSO: 'weapon systems officer', XFEED: 'cross feed: fuel from one side to the other', ALT: 'alternate fire is ready',
  L1: 'lasers, by number (L2, L3 ...)', G1: 'guns, by number', E1: 'engines, by number', D1: 'drives, by number', I1: 'ion cannons, by number', R1: 'bomb racks, by number', W1: 'wings, by number', S1: 'sublight engines, by number', L: 'left', R: 'right'
};
const PLAIN = new Set('AIM AID AIR ALL AN AND F RZ ARM AT BAY BE BOX BY CUT FAN FAR FIT FLY FOR FOLD GAS GO GUN HIT HOT IN IS JAM KIT LOW MAX MIN MIX MUST NET NO NOT OFF OIL OK ON ONE OUT POD RUN SET THE TO TOP TOW TWO UP USE WEB YOU A B C D II III'.split(' '));

const SOURCES = [
  ['Aurebesh', 'https://starwars.fandom.com/wiki/Aurebesh', 'its history: a prop alphabet by Joe Johnston, made into letters by Stephen Crane in 1993, with West End Games'],
  ['Aurebesh, an encyclopedia page', 'https://starwars.archivum.wiki/article/aurebesh', ''],
  ['Alternative Aurebesh numerals', 'https://starwars.archivum.wiki/article/alternative_aurebesh_numerals', 'the numbers of dots and bars, and where they are seen'],
  ['Omniglot: Aurek-Besh', 'https://www.omniglot.com/conscripts/aurekbesh.htm', 'a chart of all signs'],
  ['ConScript registry chart UE890', 'https://www.kreativekorp.com/ucsur/charts/PDF/UE890.pdf', 'a second chart, with punctuation'],
  ['Wikimedia: Aurek-Besh chart', 'https://commons.wikimedia.org/wiki/File:Star-Wars-aurek-besh-alphabet-chart.svg', 'a third'],
  ['Mandalorian writing', 'https://starwars.archivum.wiki/article/mandalorian_(writing_system)', 'where it is seen: a Fang Fighter\'s screens, Slave I'],
  ['Philip Metschan', 'https://www.bobafettfanclub.com/fettpedia/philip-metschan', 'who drew it for the screens of Slave I in *Attack of the Clones*'],
  ['Mandalorian letters', 'https://www.fontspace.com/mandalorian-font-f14708', 'a chart (only looked at)'],
  ['Outer Rim Basic', 'https://starwars.archivum.wiki/article/outer_rim_basic', 'the letters on Hutt and Tatooine signs'],
  ['Cheunh script', 'https://starwars.archivum.wiki/article/cheunh_script', 'named in the novels, never shown'],
  ['Star Wars writing, an overview', 'https://gizmodo.com/star-wars-writing-font-languages-explained-2000676430', 'which writing is in which film and series']
];

// ---- the picture: every sign, drawn from the game's own strokes
export function picture() {
  const U = 34, // points to one height of a letter
    W = 980,
    out = [];
  let y = 0;
  const n = v => +v.toFixed(1),
    draw = (c, s, x, y0) => {
      const { lines, shapes } = strokesOf(c, s),
        d = l => l.map(([a, b], i) => `${i ? 'L' : 'M'}${n(x + a * U)} ${n(y0 - b * U)}`).join('');
      for (const l of lines) {
        const ring = l.length > 3 && l[0][0] === l[l.length - 1][0] && l[0][1] === l[l.length - 1][1];
        out.push(`<path d="${d(ring ? l.slice(0, -1) : l)}${ring ? 'Z' : ''}" stroke-width="${n(SCRIPTS[s].weight * U)}"/>`);
      }
      for (const l of shapes) out.push(`<path d="${d(l)}Z" class="f"/>`);
    };
  for (const [s, S] of Object.entries(SCRIPTS)) {
    out.push(`<text x="20" y="${y + 40}" class="h">${S.name}</text>`);
    y += 62;
    const signs = Object.keys(S.signs).sort((a, b) => (/^\d$/.test(a) ? 1 : /^\w+$/.test(a) ? 0 : 2) - (/^\d$/.test(b) ? 1 : /^\w+$/.test(b) ? 0 : 2)),
      at = 72;
    let x = 0;
    signs.forEach((c, i) => {
      // (numbers and marks start a row of their own)
      if (x + at > W - 20 || (i && /^\d$/.test(c) !== /^\d$/.test(signs[i - 1]))) (x = 0), (y += 84);
      draw(c, s, 20 + x + (at - S.signs[c][0] * S.wide * U) / 2, y + U);
      out.push(`<text x="${20 + x + at / 2}" y="${y + U + 24}" class="l">${{ '<': '&lt;', '&': '&amp;' }[c] ?? c}</text>`);
      x += at;
    });
    y += 96;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${y}" width="${W}" height="${y}">
<style>path{fill:none;stroke:#e8e2cc;stroke-miterlimit:3}.f{fill:#e8e2cc;stroke:none}text{fill:#9fb4c8;font:15px sans-serif;text-anchor:middle}.h{font-size:20px;text-anchor:start;fill:#fff}</style>
<rect width="100%" height="100%" fill="#1b1f24"/>
${out.join('\n')}
</svg>
`;
}

// ---- the lists
const ORDER = ['ahead, left', 'ahead, middle', 'ahead, right', 'left side', 'left side console', 'middle, low', 'right side', 'right side console', 'overhead, left', 'overhead, middle', 'overhead, right', 'behind, left', 'behind, middle', 'behind, right'];
const unknown = new Set();
function known(text) {
  for (const t of text.split(/[\s]+|-(?=\d)/)) if (/^[A-Z]{1,3}$/.test(t) && !SHORT[t] && !PLAIN.has(t)) unknown.add(t);
}
function cabinList(id) {
  const { script, lines } = printOf(id),
    all = wordsOf(id),
    said = new Set(),
    places = new Map();
  for (const w of all) {
    known(w.text);
    if (w.kind === 'readout' || w.kind === 'tell') {
      said.add(w.at);
      continue;
    }
    const p = places.get(w.at) ?? places.set(w.at, { theirs: new Set(), ours: new Set() }).get(w.at);
    p[w.script ? 'theirs' : 'ours'].add(w.text.replace(/\s+/g, ' '));
  }
  // (rows of numbers say it once)
  const list = set => {
    const nums = [...set].filter(t => /^\d+$/.test(t)).map(Number).sort((a, b) => a - b),
      words = [...set].filter(t => !/^\d+$/.test(t));
    return [...words, ...(nums.length ? [nums.length > 2 ? `numbers ${nums[0]} to ${nums[nums.length - 1]}` : nums.join(', ')] : [])].join(', ') || '';
  };
  const out = [`### ${CRAFT[id]}`, '', `\`${id}\`, ${script ? SCRIPTS[script].name : 'our own letters'}`, ''];
  if (places.size) {
    out.push(script ? `| Where | In ${SCRIPTS[script].name} | In our letters |` : '| Where | In our letters |', script ? '| --- | --- | --- |' : '| --- | --- |');
    for (const at of [...places.keys()].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))) {
      const p = places.get(at);
      out.push(script ? `| ${at} | ${list(p.theirs)} | ${list(p.ours)} |` : `| ${at} | ${list(p.ours)} |`);
    }
    out.push('');
  } else out.push('Nothing is written here: its signs are part of the drawing, and mean nothing.', '');
  const L = Object.entries(lines);
  if (L.length) {
    out.push('Readouts:', '');
    for (const [label, l] of L) out.push(`- ${/^\d+$/.test(label) ? 'one without a label' : label}: ${l.map(t => t[0] + t.slice(1).toLowerCase()).join('. ').replace(/\b(jedi|theed|republic|ascendancy)\b/gi, q => q[0].toUpperCase() + q.slice(1).toLowerCase())}.`);
    out.push('');
  }
  return out.join('\n');
}

const cabinsIn = s => Object.keys(CABINS).filter(id => printOf(id).script === s).map(id => CRAFT[id]);
export function guide() {
  const lists = Object.keys(CABINS).map(cabinList).join('\n');
  if (unknown.size) throw new Error(`say what these are short for (SHORT, tools/sf-languages.mjs), or that they are plain words: ${[...unknown].join(' ')}`);
  const missing = Object.keys(CABINS).filter(id => !CRAFT[id]);
  if (missing.length) throw new Error(`no craft's name for ${missing} (CRAFT, tools/sf-languages.mjs)`);
  return `# Starfighter modes: what is written in the cockpits

Which people use which letters, how every sign looks, and every word in every cockpit. For whoever adds a cockpit or a mod.
How to write for the player on screen is in \`starfighter-hud.md\`, names are in \`starfighter-names.md\`, and how to build a
cockpit is in \`starfighter-mods.md\`, section 12.

The alphabet and the lists are made from the code by \`node tools/sf-languages.mjs\`. Don't edit this file: change the code or
the text in that tool, and run it.

## The rule in short

- **Everything printed in a cockpit is real English about that craft**, one sign for one letter. Whoever can read the
  signs gets a sentence that makes sense.
- **What a pilot needs in a fight is in our letters**, in every craft: the lamps \`LOCK\`, \`MISSILE\`, \`HEAT\`, \`GUNS OUT\`,
  \`SHIELD\`, \`LOW\`, \`HULL\`, \`FIRE\`, \`POWER\`, \`ION\`, the bars and the ammunition, the three screens and the targeting computer.
- **Everything else is in the letters of the people who built the craft**: labels of switches and dials, plates, cards,
  readouts.

## Who writes how

| People | Letters | Why |
| --- | --- | --- |
| Rebel Alliance, Empire, Republic, Separatists, Corporate Sector, most others | Aurebesh | Galactic Basic is the language everyone speaks, which we hear as English. Aurebesh is its alphabet |
| Naboo | Aurebesh | An N-1's screen in *The Phantom Menace* has a form of Aurebesh. Naboo's own Futhork is for art and buildings |
| Chiss | Aurebesh | The novels name a Chiss script, Cheunh, but no sign of it was ever shown. We don't invent one |
| Umbarans | Aurebesh | Their round signs are seen, but no chart says which is which letter |
| Mandalorians | Mandalorian | They have letters of their own; a Fang Fighter's screens use them. Craft: ${cabinsIn('mandalorian').join(', ')} |
| Slave I | Mandalorian | The letters were first drawn for this very cockpit, in *Attack of the Clones* |
| Hutts | Outer Rim Basic | The letters on Hutt and Tatooine signs, often just called Huttese. Craft: ${cabinsIn('huttese').join(', ')} |
| UNSC (Halo) | English | They are humans from Earth |
| Covenant, Yuuzhan Vong, Zonama Sekot | none | Nobody has a chart of their letters, so nothing is written in their cabins, and no pattern in them may look like writing |

## The signs

![Every sign of the three scripts, with the letter it stands for](starfighter-languages.svg)

- **They are our own drawings.** Each sign is a few strokes in \`sfletters.js\`; no font or picture is used, and none may be
  added. We learned the shapes from the charts under Sources. Each sign of Aurebesh and Outer Rim Basic was held against
  two charts. For Mandalorian we have one, and one filmed screen (CONTROL OVERRIDE).
- **Double letters** (${Object.keys(SCRIPTS.aurebesh.signs).filter(c => c.length > 1).join(', ')}) exist in Aurebesh for two letters at once. We don't use them: the
  writing in the films and series spells them out, and so do we.
- **Numbers**: Aurebesh as first published had none. Films and series use either ordinary numbers or the ones made of dots
  and bars. We use the dots and bars.
- **Marks**: Aurebesh has ${Object.keys(SCRIPTS.aurebesh.signs).filter(c => /^[^\w]$/.test(c)).map(c => `\`${c}\``).join(' ')}. The others have only ${Object.keys(SCRIPTS.huttese.signs).filter(c => /^[^\w]$/.test(c)).map(c => `\`${c}\``).join(' ')}. No script has \`%\`: write
  it another way.
- Mandalorian has two forms. The newer one, in *The Mandalorian*, has other signs for C, D, E and V. We use the older one,
  which is Slave I's and *The Clone Wars*'.

## Writing something new

1. **A label** goes in the cabin's own list, in English capitals. The Kit writes it in the right letters by itself.
2. **A readout** has a label or a number in that list. What it says goes in \`WORDS\` in \`sfcabinwords.js\`, under the cabin's
   ID: two to five lines, each a short sentence. The readout makes them as large as they all fit.
3. **A new cabin** writes Aurebesh. If its people don't, put its ID in \`OTHERS\` in the same file.
4. **A panel shared by several craft** can say something else in one of them: \`words\` in \`WORDS\`.
5. **A lamp for the fight** has its name in \`TOLD\` in \`sfcockpitkit.js\`, and is then in our letters everywhere.
6. Run \`node tools/sf-languages.mjs\`, then \`node tools/test-sf-letters.mjs\`. The test fails if a word has no sign, is too
   small or too wide, runs into another, or is dropped from a readout.

**What to write**

- One to four words, about this craft or this system. Check what the craft has: no hyperdrive light in a craft without one,
  no astromech in an A-wing, no solar panels on a Scimitar.
- No jokes, no names of real people, nothing from our own world in a Star Wars cockpit.
- A warning says what to do: \`KEEP HATCH CLEAR\`, not \`WARNING\`.
- American spelling.

**Sizes**

- Signs are up to half as large again as our letters would be, since they are read by their corners.
- At 3440x1440 a sign in reach is 11 pixels high or more. The least the test allows anywhere is 8.
- A line may be about as long as its English was. If it is longer, find a shorter word: \`SENT\`, not \`ORDER SENT\`.

## Short words

| Written | Means |
| --- | --- |
${Object.entries(SHORT).sort(([a], [b]) => (a < b ? -1 : 1)).map(([a, b]) => `| ${a} | ${b[0].toUpperCase() + b.slice(1)} |`).join('\n')}

## Every word, craft by craft

\`ORDNANCE\` on a rack or a covered switch is written here as the cabin's plan has it. On the craft it reads \`MISSILES\` or
\`TORPEDOES\`, whichever that craft carries, because several craft share a cabin. Never write \`ROCKETS\` or \`WARHEADS\` there.

Places are as the pilot sees them. The words on the three screens and the targeting computer are not listed: they are the
same in every craft, and in our letters.

${lists}
## Sources

${SOURCES.map(([t, l, why]) => `- [${t}](${l})${why ? `: ${why}` : ''}`).join('\n')}
`;
}

const now = u => {
  try {
    return readFileSync(u, 'utf8').replace(/\r\n/g, '\n');
  } catch {
    return '';
  }
};
export const upToDate = () => now(GUIDE) === guide() && now(PICTURE) === picture();
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const eol = now(new URL('starfighter-names.md', ROOT)) && readFileSync(new URL('starfighter-names.md', ROOT), 'utf8').includes('\r\n') ? '\r\n' : '\n';
  writeFileSync(GUIDE, guide().replace(/\n/g, eol));
  writeFileSync(PICTURE, picture().replace(/\n/g, eol));
  console.log(`starfighter-languages.md: ${Object.keys(CABINS).length} cabins`);
}
