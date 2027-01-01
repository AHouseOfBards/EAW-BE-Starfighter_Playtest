# Starfighter notices and writing

How the Starfighter modes tell a pilot things: where each message goes, and how to write it. Use this for every banner,
marker, menu line and craft description. The code is `public/js/game/sfnotices.js`.

## Where a message goes

Ask what the pilot has to do about it.

| Place | Where it is | Use it for | How long | How many |
| --- | --- | --- | --- | --- |
| Banner | Large plaque, upper centre | Their side's orders have changed, or they were shot down | 4.8 s | 1 |
| Progress | The banner's place, edged in red for a loss of their own side's | A ship, building or key system that the phase counts was destroyed | 3 s | 1 |
| Reward | One line under the top bar | Points for an objective | 2.2 s | 1 |
| News | Small plates, top left | Something worth knowing that needs no action | 3.2 s | 2 |
| Feed | Small text beside the reticle | The pilot's own kills and assists | 2.6 s | 3 |

Examples:

- **Banner:** a new phase, a side going on offense, a bomber strike to protect or intercept, reinforcements arriving.
  When the pilot is lost: `SHOT DOWN` or `SQUADRON DESTROYED`, with who did it, `CRASHED` or `LEFT THE BATTLEFIELD`.
- **Progress:** `WE DESTROYED A CRUISER`, `2 LEFT` for the attackers, `WE LOST A CRUISER`, `2 LEFT` for the defenders. The
  last system of its kind on a ship is `THEIR SHIELDS ARE DOWN` or `WE LOST OUR SHIELDS`. Losses within about a second are
  one banner: `WE LOST 2 CRUISERS`. The words are in `sfraidnews.js`.
- **Reward:** `FRIGATE DESTROYED  +250 BP`. When there is no reward to show, this line shows the current event.
- **News:** a Hero arriving, or the last-minute warning on a clock. New contacts have their own plate just above.
- **Feed:** `KILL · TIE FIGHTER  +80 BP`, or a dimmer `ASSIST · TIE FIGHTER  +30 BP`.

Some things are not messages:

- **Warnings about the pilot's own craft** (missiles, an enemy behind them, leaving the battlefield) stay near the
  reticle. Nothing else may be drawn over them. Their words and plate stay solid: only the edge and the marks pulse.
- **The pilot's own shields and hull** are two short bars under the reticle in the chase view. They show for 3 seconds
  after a change, and stay while the hull is under half. The cockpit has them on its panel. Hardcore has none.
- **An enemy behind** is a mark on that side of the reticle, larger as it closes in. The words `ENEMY ON YOUR SIX` come
  with it only the first time in a battle.
- **What state the craft is in**, such as `PROTECTED`, stands over the craft's card in the corner, and under the reticle
  in the cockpit.
- **Why a torpedo does not lock:** over a land map, `BEHIND COVER` stands at the target's mark while the ground or a
  building is between it and the pilot. Trees don't count. A lock that was at least half made and is lost this way is
  also news, `LOCK LOST · TARGET BEHIND COVER`.
- **Why a torpedo locks slowly:** while cloud makes a lock that is being made take at least a quarter longer, `CLOUD`
  stands in the same place and in the cockpit's scope. `BEHIND COVER` goes before it; a finished lock says `LOCKED`.
- **The next step** in Flash Action stays under the morale bar, because it is true for the whole phase.
- **Markers** are one or two words on the thing itself: `PROTECT`, `INTERCEPT`, `RAIDER`. Their words are always on a dark
  plate. Aim marks have a dark edge. Both must read over snow and a bright sky. An enemy Hero's mark
  has a second outline.
  Names, ranges and feed lines have a dark outline instead. Bombers that fly close together share one mark, with the
  distance of the nearest. The Flagship and the Starbase have a larger mark than craft do.

Rules:

1. Show each thing in one place. A fighter kill goes in the feed. A ship or an intercepted bomber gets a reward line,
   so it isn't in the killer's feed as well. Pilots who assisted still see it in theirs.
2. A change that only moves a bar needs no message. Morale is an example.
3. Fleet Battle's scripted scenes are background. They get no messages.
4. Only a bomber in a strike event counts as `BOMBER INTERCEPT`. Any other bomber is an ordinary kill.
5. An assist means the pilot damaged something in the 10 seconds before someone else destroyed it.
6. If a message fits two places, use the quieter one.
7. Orders come before progress. A progress banner waits until the orders showing are gone, and is dropped if a new phase
   starts meanwhile. The last loss of a phase shows only the new phase's banner. Its sound is quieter too.
8. A ship, building or part that is no target of the phase has no mark and can't be locked on. It appears when its phase
   starts. Only marks and locks follow the phase: a shot at it does what it always did.
9. No mark is drawn behind the banner. One that would be has its words just under the banner, with a point up to it.
10. What a phase is about can be found from anywhere: an arrow at the screen's edge points to a cruiser to protect, a key
    system or the last target while it is out of view. Of several key systems out of view, only the nearest has one.
11. Over land the minimap is the scope: one round instrument, lower left, in place of the small map and the round radar. It
    turns with the craft and shows about ten seconds of flight ahead. Solid bronze is land as high as the craft, a quieter
    tone is rising ground under it, and hatching is past the battle's edge. Gold is the objective, with a wedge on the rim
    while it is out of range. With Hardcore, or with Minimap off, the round radar is there instead.
12. The scale at its side is the craft's height. On a city map one word names the level: ROOFTOPS, STREETS, TUNNEL,
    UNDERCITY or DEEP LEVEL, and blue arrowheads are the ways up and down. No other names, pictures or grid.

## Loading screens

The title is the mode, its target if it has one, and the place: `Deep Strike: Convoy Escort at Kamino`. The text is a
briefing for the pilot's own side. `sfbriefing.js` has three for every mode, target and side, and never shows the same
one twice running.

- Write normal sentences: who is there, what to do, and how it is won or lost.
- Name a side only as an adjective before a noun: `{An enemy} convoy` becomes "An Imperial convoy" or "A Rebel convoy".
  Each new faction needs an entry in `SF_ADJECTIVES`.
- Use `{near}` for the place (`{on}` for a ground base: "on Dantooine"). It becomes "near Kuat", or "in deep space" on a map with no planet. Where the title already has the map's own name ("Flash Action at Kuat Repair Yards"), it is left out, so every sentence has to read well without it.
- Next to it are the pilot's side and the enemy's, the squadrons a side and the map's picture (`sfloadfacts.js`), where the
  game tells of the planet's weather, terrain and people. A mod whose screen has no such places shows the title alone.

## Flight Academy cards

A lesson is a title and one line of text, in capitals like the rest of the flight HUD. The texts are in
`sfacademylessons.js`.

- The title is the thing to do: `CHANGE YOUR VIEW`. The text says how.
- Name a control by its ID in braces, such as `{FLIGHT_BOOST}`. The pilot sees their own key, or the button on a
  controller. Add `padText` where a controller works differently.
- Name the craft's weapon as it is. A craft with missiles is never told to fire a torpedo.
- The loading screen of each part but the first shows the part's `about` line (`sfacademyparts.js`), and names no place.

## Settings and set-up screens

- A label is the thing's name: `Camera shake`, `Near misses`. Sentence case, no full stop. A flight action keeps
  the form it has on the HUD: `Look Behind`.
- Add a note only for what the name does not tell: what gets slower, when to turn it off, what else it changes. One line,
  about eight words.
- Give a choice its real values: `30 a side`, `60 at most`, `1.5x`. A switch is `On` or `Off`.
- The same setting has the same name on every screen, in the lobby and in its list of the battle's settings. The
  set-up screen may leave out what the raid already tells (`Weather` for `Ground Base weather`) or add `a side`.
- When a key or button cannot be used, say why and what to do first.

## How to write it

1. **Start with the action or the result.** `DESTROY THE CRUISERS`, `FRIGATE DESTROYED`.
2. **Say what it means for the pilot.** `THE FLAGSHIP IS ABOUT TO JUMP` is better than
   `THE FLAGSHIP IS SPOOLING ITS HYPERDRIVE`.
3. **Keep it short.** Aim for 5 words or fewer in a title and 8 in a subtitle. Cut anything the title already says.
4. **Give the number.** Write `LOST 15 TICKETS`, not `HEAVY LOSSES`. Read it from the game's constants so it stays true
   when the balance changes.
5. **Use capitals on the flight HUD only.** Menus and descriptions use normal sentences.
6. **Use ` · ` between two facts on one HUD line.** Don't use dashes as separators.
7. **Don't use exclamation marks.** Size, colour and sound show how urgent something is.
8. **Use a ship's in-game name** (`displayName`) and a side's name from the faction table (`sideName`). Never show a
   type name such as `TIE_Fighter_Squadron`, or the engine's faction name.
9. **Only tell players what they can act on.** Say what to do and what is at stake. Leave out how the mode is built
   or what will not happen: a briefing should not say that the targets will not shoot back or that the craft cannot be
   destroyed.
10. **Cut what is implied.** On a menu or set-up screen a line is there only if the player needs it to choose or to act.
    Leave out what the screen already shows, what follows from the name, and what only reassures. A label with no line
    under it is the normal case.

### Words

Use one word for each thing, everywhere.

| Use | Don't use | For |
| --- | --- | --- |
| FRIENDLY / ENEMY | allied, hostile | The two sides, when they are not named. `HOSTILE` is only for a craft with no name. |
| OUR / THEIR, WE / THEY | friendly, enemy | The two sides in a banner about how the battle has changed, or its result: `WE LOST OUR SHIELDS` for one side, `THEIR SHIELDS ARE DOWN` for the other. Don't write `PHASE`. |
| PROTECT | escort, guard, defend | Keeping a ship or craft alive. `DEFEND` is for a side's whole fleet, its target or a place, but a convoy is ships, so it is `PROTECT` in its titles too. |
| ATTACK / DEFEND, then DESTROY / DEFEND | press on, push | A new phase's title is an order, one for each side: `ATTACK THE STARBASE SYSTEMS` and `DEFEND THE STARBASE SYSTEMS`. The last target is `DESTROY THE STARBASE`. What was lost goes in the subtitle. |
| INTERCEPT | stop, hunt | Attacking an enemy bomber strike |
| DESTROYED | eliminated, neutralised | Ships and hardpoints. Fighters in the feed are a `KILL`. |
| ARRIVING / ARRIVED, JUMP | warp, inbound | Hyperspace. Star Wars ships do not warp. |
| TRANSPORT / ESCORT | freighter, cargo ship, guard ship | A convoy's ships. Its escorts are the two warships with it. |
| JUMP POINT | exit, escape zone | Where a convoy is heading |
| LAUNCH | deploy, spawn | A pilot leaving the Hangar |
| WAITING FOR n PILOTS | loading, connecting | The countdown to launch, held for players who are still loading |
| OFFENSE / DEFENSE | assault phase, push | The two sides' roles in Flash Action |
| BP | credits, points | Battle Points: write them in full once in the Hangar, then use `BP` |
| LEFT | remaining | Time and counts |
| BACK TO n TICKETS | refilled, restored, reset | The attackers of a raid have all their tickets again. The defenders read `THEY ARE BACK TO n TICKETS`. |
| K/D | kills per loss, kill ratio | A pilot's kills for each death, in Pilot Stats: `2.40`. With no deaths it is the kills. Say `deaths`, not craft lost. |
| accuracy | hit rate, aim | The share of a pilot's blaster shots that hit. An auto-turret's kills are the pilot's, but its shots and hits are not in this: it aims itself. |
| Elite, Hero | ace, special | The two kinds of craft that cost BP |
| LINKED SHOT, `LINK` on the HUD | volley, burst, alt fire | The alternate fire of a craft with no torpedoes, missiles or ion cannons: all its guns at once. In a description, "a linked shot". |
| ION SHOT, `ION` on the HUD | ion blast, ion burst | The alternate fire of a craft with ion cannons and no torpedoes or missiles. In a description, "an ion shot". |
| blasters | lasers, cannons, guns | A craft's main guns, whatever they fire (a slugthrower too). How fast and how many differ by craft. |
| torpedo | rocket, warhead, ordnance | A craft's anti-ship weapon: it tracks its target, flies slower than a missile and goes through shields. Bombers carry the most; some fighters carry a few. In every game, including what the mods' data calls a proton rocket (`Proj_Ship_Proton_Rocket`). |
| missile | rocket | A concussion missile: it flies straight and fast, follows a craft or ship only while that is dead ahead, and is carried in numbers. |
| bomb | mine, charge | A proton bomb, in the mods only: dropped by AI bombers at close range, not tracking. |
| ship weapons | ship guns | What ships fire: turbolasers, ion cannons, flak, point defense. Not a craft's weapons. |

## Signs of AI writing

These make text sound generated. Most also make it longer or vaguer, which is reason enough to fix them. No single one
proves anything, and people write this way too. Fix the meaning first, because swapping out a word won't help a sentence
that says nothing.

| Sign | Example | Instead |
| --- | --- | --- |
| Inflated importance | "A pivotal clash that will shape the war" | Say what happens: "Destroy the flagship to win." |
| Stock words, especially several together | delve, tapestry, underscore, vibrant, seamless, unleash, epic, crucial, pivotal, testament, intricate, landscape; newer ones: leverage, multifaceted, prioritize, foster, quietly, steady, dependable | Use the plain word, or cut it |
| Avoiding "is" and "has" | "serves as", "stands as", "boasts", "features" | "is", "has" |
| Setting up a contrast | "Not just a fighter, but a legend", "It's not speed. It's control.", "control rather than speed" | Say only the second half, if it is true |
| Threes by habit | "fast, agile and deadly" | List what matters, however many there are |
| An "-ing" phrase added to explain | "…, showcasing its power", "highlighting", "ensuring", "reflecting", "enhancing" | End the sentence, or give the effect as a number |
| Vague links between things | "associated with", "connected to", "aligns with" | Say what the link is: "commands", "escorts", "is part of" |
| Stiff words for plain ones | utilize, attempt, relocate, commence, facilitate | use, try, move, start, help |
| Wordy phrases | "in order to", "the fact that", "as a result of", "all of the" | to, that, because, all |
| Vague sources | "Many pilots consider it the best" | Give the fact, or cut it |
| Filler and hedging | "It's important to note that", "may potentially" | Say it directly |
| Dashes joining everything | "Fast — deadly — and ready" | Use a full stop, comma or colon |
| Too many colons | "One goal: survive." | Use an ordinary sentence |
| A dramatic last line | "The galaxy will never be the same." | Stop after the last useful fact |
| A summary at the end | "In summary", "Overall", the first line said again | Stop; the reader has just read it |
| A "despite" formula | "Despite its strengths, it faces several challenges" | Name the weakness and its effect |
| Questions to the reader | "Ever wondered what it takes to fly a TIE?" | Say it |
| Always upbeat, never a position | "A great choice for any pilot" | Say what it is good and bad at |
| Sentences all one shape | Every line the same length and pattern | Mix short and long; let the content set the length |
| Decoration | Bold on every term, emoji, A Title Case Heading On Everything, curly quotes in code text | Use formatting only where it helps someone find something |
| Chat leftovers | "Here's your updated text", "I hope this helps", `[Name]` | Delete them |
| Changing the word for variety | frigate, then warship, then vessel | Repeat the same word |

Two more that turn up in code comments and design notes:

- **Writing about the edit.** "Now uses the new system" means nothing later. Describe how it works today.
- **Selling the code.** Leave out "robust", "comprehensive" and "authentic". Give the reason for the choice instead.

### Before and after

These are real changes made when this guide was written.

| Before | After |
| --- | --- |
| `OBJECTIVE TIME EXCEEDED` | `OUT OF TIME` |
| `THE RAID IS BEHIND` | `ATTACKERS OUT OF TIME` |
| `60s REMAINING` | `60 SECONDS LEFT` |
| `REBEL LIGHT FRIGATES WARPING IN` | `REBEL ALLIANCE LIGHT FRIGATES` (under `REINFORCEMENTS ARRIVING`) |
| `THE RAID HAS BEEN BEATEN` | `RAID DEFEATED` |
| `DESTROY FOR -15 ENEMY TICKETS` | `DESTROY THEM · 15 TICKETS EACH` |
| `AI fills the rest`, under a team's open places | (nothing) |
| "Asymmetric raid in three phases on a small map." | "A three-phase raid on a lone capital ship or starbase." |

## Before adding a message

1. Can the pilot already see this from a bar, marker or sound? If so, don't add one.
2. Which place does it belong in? Use the quieter one if it fits two.
3. Is every word in the table above, and every number read from the game?
4. Read it aloud. Would a wingman say it over the radio?
5. Test it with a long faction name, such as Pentastar Alignment, at the smallest HUD size.

## Sources

- Wikipedia, [Signs of AI writing](https://en.wikipedia.org/wiki/Wikipedia:Signs_of_AI_writing): the main source for
  the table of signs; its sections on content, language, style and syntax read directly on 2026-12-02. It calls them observations, not rules or proof, and notes that the
  overused words change from model to model.
- Also checked on 2026-12-02: [Dynatrace style guide](https://styleguide.dynatrace.com/docs/best-practices/remove-ai-writing-patterns-from-content)
  (filler transitions, not taking a position), [Grammarly](https://www.grammarly.com/blog/ai-writing/common-ai-words/)
  (stock phrases, hedges), [Fast Company](https://www.fastcompany.com/91469729/structure-sentence-dead-giveaway-that-ai-wrote-it)
  ("It's not X. It's Y."), [Tom's Guide](https://www.tomsguide.com/ai/how-to-spot-ai-writing-5-telltale-signs-to-look-for)
  (questions to the reader, always upbeat) and [CPA Australia](https://intheblack.cpaaustralia.com.au/technical-skills/why-human-editing-still-matters-ai-generated-content)
  (sentences all one shape).
- My own additions: the rows on colons and dramatic last lines, several of the example words, and the two notes on
  code comments.
- The place and wording rules are this project's own, from playtests of the Starfighter modes.
