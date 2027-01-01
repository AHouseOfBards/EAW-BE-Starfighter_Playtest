# Empire at War Browser Edition, Starfighter Playtest

**Play here: [ahouseofbards.github.io/EAW-BE-Starfighter_Playtest](https://ahouseofbards.github.io/EAW-BE-Starfighter_Playtest/)**

Fly starfighters in the battles of *Star Wars: Empire at War*, solo or online, in your browser using your own copy of the game.

## What's in this playtest

- Three combat modes — Flash Action, Fleet Battle, and Deep Strike — plus Free Flight, solo or online, in the base game and ten mods (see [Mod support](#mod-support)).
- Flight Academy: three tutorial lessons and Target Practice against drones.
- Four AI difficulties. Hardcore drops craft in a few hits, makes crashes deadlier, and strips down the HUD.
- Chase and cockpit views, plus eight cinematic cameras.
- Charged linked/ion shots for craft without torpedoes or missiles (hold to charge, release to fire), and a violet missile lead marker for craft with missiles.
- Windows desktop app (see [Desktop app](#desktop-app)).

## What's new in 0.5.4

- **New minimap over land.** It turns with your craft. Solid ground is as high as you are or higher; black is free to fly through. In Coruscant's lowest levels it shows only the ways you can fly.
- **Coruscant (Beta):** drawn much faster, with ribbed tunnels, a rebuilt lowest level, avenues and large landmark buildings, and clouds that hang above the roofs.
- **Endor (Beta):** the forest is closed when seen from above and from outside, the stream and lake are one water, and trees change more smoothly with distance. It also asks less of the graphics card.
- Clouds differ from battle to battle. You can turn them off in Flight Settings, under Comfort.
- Ground Base: raiders start with 28 tickets (42 in *Humanity's Retaliation*). Running out of time in a phase costs them 9.
- *Remake*, all versions: AI craft no longer fly into a corner of the map when they have to turn around.
- Craft take the shade of trees and buildings, water reflects more truly, engines light up what is near them, and targets carry their side's color.
- *Remake* 3.5: the Starfighter Command button was missing from the main menu. It's there now, under Single Player.
- A map that can't load takes you back to the set-up screen and tells you why.

### Earlier in 0.5.3

- **Coruscant (Beta):** our remade Coruscant is playable in Free Flight under Ground (day, dusk, and night), with faster city rendering and sky-high starts.
- Beta maps (Endor and Coruscant) load across all supported mods, including *Humanity's Retaliation*, and in WebGL. Each map is downloaded once and kept locally.
- Shorter wait in the clouds before a land battle, varied starting positions, and other pilots arriving out of a small cloud.
- Bombers fly about 30% faster (cruise included).
- Land maps: higher ceiling (1,320), 15% more room past the edge, cleaner water/cliff border expansion without edge dikes, better texture slot budgeting on dense maps, fewer floating props, and larger play area on small maps like Hoth.
- Endor: trees keep their detail further out, and the lake no longer smears and shows ripples again.
- Choosing a beta map opens the set-up screen instead of launching immediately, with plainer loading texts.
- No pop-in when switching to cockpit view.
- Free Flight shows your craft's crash before returning to the Hangar. Less memory is kept after leaving a battle. Softer cloud edges.

### Earlier in 0.5.2

- Fixed the desktop app failing to load bundled binary map files such as Beta Endor (`MAP.TED`), which Tauri's asset resolver labeled as `text/html` and filtered out.

### Earlier in 0.5.1

- Fixed Free Flight Beta Endor failing with `map not found` in mods without `_MP_LAND_ENDOR.TED`.
- Improved controller navigation on Starfighter Command menus: faster repeat, column-aware grid stepping, `LB`/`RB` tab switching, right-stick scrolling, `X`/`Y` map & start shortcuts, auto-jump to setup on map select, `B` closing the faction picker, and direct D-pad slider control.

### Earlier in 0.5.0

- New **Starfighter Command** menu, logo, loading screen, and single set-up screen. All flying options now live under **Flight Settings** (including controller vibration, camera shake, flash strength, and colorblind-safe markers).
- **Free Flight:** fly any craft on any map with no enemies or timer.
- **Beta map:** our remade Endor is playable in Free Flight under Ground (work in progress).
- **Republic at War** and **Age of Legends** are playable in all modes (not balanced yet), and Remake 5.0's three land maps are in.
- Every craft has its own 3D cockpit with working instruments. In-world signs use Aurebesh and other Star Wars scripts; combat labels stay in English.
- Weather and cloud layers over Ground Base maps. Rain, snow, and sandstorms hit your canopy, hide AI pilots from each other, and shorten torpedo locks and AA range. The host can turn clouds off for the whole match; while they're on, torpedoes take longer to lock on through them. You start Ground Base raids by diving through the clouds.
- Engine flames track your throttle, flare on afterburner, and light the hull. Low-flying craft kick up water wakes, dust, and snow. Destroyed craft burn, break apart, scorch the ground, or throw up steam in water.
- Ground Base attackers have a pool of tickets, refilled after each phase win. Nine AA guns guard the base-game generators and command center.
- AI pilots fly lower through canyons and valleys, spread into pairs on approach, and handle terrain better on Hard.
- Hero Abilities have new effects and sounds, hit harder, and give targets a way to counter them.
- Flash Action ends with both Flagships arriving at 12 minutes alongside bomber waves.
- Deep Strike shows banners when cruisers, systems, or guns fall, with an edge arrow to the nearest target. Halo Flagships now have destroyable engines and MAC guns.
- Tighter banking, 10% higher speed over land, smoother camera turns, and higher-contrast HUD marks that stay readable over snow and bright skies. Death screens show who shot you down.
- Louder, cleaner audio without clipping, plus near-miss sounds.
- Hosted online battles run in a background worker thread so your frame rate slows the match down less.

Still in work: remade Endor, Hoth, and Coruscant, plus more city maps.

<details>
<summary>Earlier versions (0.4.x / 0.3.1)</summary>

**0.4.1:** Fixed online joins in mods where players got stuck loading, and stopped slow hosts from stalling other players.

**0.4.0:** Added Deep Strike Ground Base raids, low-altitude AI dogfighting, Hero Abilities with new effects/sounds, separate hit sounds for shields/hulls/torpedoes/kills, Hardcore 5-hit shields, Easy accuracy bump, balanced Deep Strike, Heroes and Villains in Flight Academy, and fixes for map-edge disappearance, Rapid Fire, and chat freezing the view.

**0.3.1:** Added Remake 3.5 and Clone Wars Holdout Factions, updated hyperspace visuals, and tracer rounds in *Humanity's Retaliation*.

</details>

## Coming next

Five updates are planned after launch (order may change). Done items are crossed out.

**Update 1**
- ~~Eight cinematic cameras.~~
- ~~Hardcore difficulty.~~
- ~~A lead marker for missiles.~~
- ~~Every controller button can be remapped.~~
- ~~A desktop app for the browser edition.~~

**Update 2**
- New Mode: Aces (1v1 duel against another player or an AI of your choice).
- Pilot stats.
- ~~New Flight Academy lessons.~~

**Update 3**
- New Mode: Last Stand (one squadron against endless waves).
- More scripted events in Fleet Battle.
- ~~Ships take visible damage as the battle goes on.~~
- Spectator mode and replays.
- Host Configurable Ships used in battles.

**Update 4**
- New Mode: Racing.
- Larger multiplayer battles.

**Update 5**
- Starfighter modes in *Empire at War: Revised*.
- New Mode: Story Campaign (ten missions across the base game and supported mods).

## What you need

- Your own copy of *Star Wars: Empire at War Gold Pack* (with *Forces of Corruption*), e.g. on Steam. No game files are hosted here.
- Chrome, Edge, Brave, or Firefox.
- Mouse and keyboard, or a controller.

## Desktop app

On Windows, the start page includes a desktop app download. It runs in its own window and auto-updates.

## Link your game

1. Open the playtest link above.
2. Click **Choose your game folder** and select your install directory (on Steam, usually `C:\Program Files (x86)\Steam\steamapps\common\Star Wars Empire at War`).
3. If your browser blocks folder access, the start page walks through two fallback options.

## Mod support

### Supported

| Mod | Steam Workshop folder |
| --- | --- |
| Thrawn's Revenge | `...\steamapps\workshop\content\32470\1125571106` |
| Fall of the Republic | `...\steamapps\workshop\content\32470\1976399102` |
| Empire at War Remake 4.0 | `...\steamapps\workshop\content\32470\1770851727` |
| Empire at War Remake 3.5 | `...\steamapps\workshop\content\32470\2894927178` |
| Clone Wars Holdout Factions, over Remake 4.0 | `...\steamapps\workshop\content\32470\2794270450` |
| Star Wars Battlefront Commander GCW | `...\steamapps\workshop\content\32470\2712013423` |
| Awakening of the Rebellion | `...\steamapps\workshop\content\32470\1397421866` |
| Humanity's Retaliation (UNSC and Covenant) | `...\steamapps\workshop\content\32470\1886416517` |
| Republic at War (not balanced yet) | `...\steamapps\workshop\content\32470\1129810972` |
| Age of Legends (not balanced yet) | `...\steamapps\workshop\content\32470\1463042552` |

### In progress

- *Empire at War Remake 5.0*
- *Revan's Revenge*
- *Phoenix Rising*
- *Star Wars Alliance Rebellion*
- *Awakening of the Clone Wars*

### Add a mod

Subscribe to the mod on Steam, click **Add a mod folder** on the start page, pick the mod's folder, and enable it. For Clone Wars Holdout Factions, enable Remake 4.0 first, then the submod. Only factions with a full starfighter roster appear in the menus.

Firefox doesn't support folder picking, so use Chrome, Edge, or Brave for mods.

## How to play

Open **Starfighter Command** from the main menu:

- **Single Player:** pick Flash Action, Fleet Battle, Deep Strike, or Free Flight, then choose a map and faction.
- **Flight Academy:** four parts, playable in any order:
  - **Basic Training:** controls, target ship, and a drone fighter.
  - **Heroes and Villains:** fly a Hero, then shoot down an enemy Hero.
  - **Fighter Types:** interceptor, multirole fighter, and bomber roles.
  - **Target Practice:** pick any craft against four drones (Easy through Hardcore). Tracks kills and accuracy.
- **Multiplayer:** host or join a battle (see below).

Before launching, pick a craft in the **Hangar**: four free craft, two Elites (500 BP), and two Heroes (2,200 or 2,800 BP).

### The three modes

- **Flash Action** (up to 10 squadrons a side): win the opening dogfight to take offense, then destroy enemy frigates and the flagship. Kills and damage swing morale and flip offense/defense. At 12 minutes both flagships arrive — weakened for each frigate lost — and the first flagship destroyed loses.
- **Fleet Battle** (large maps only): dogfight between two full fleets (default 30 ships and 64 squadrons a side; up to 60 ships and 96 squadrons a side, plus up to 2,200 ships and 4,200 starfighters in the background battle). Destroy enemy fighters and corvettes to drain their tickets, or hold more tickets at time-up.
- **Deep Strike** (up to 5 squadrons a side): attack or defend a flagship, starbase, six-transport convoy, or ground base. Attackers have limited tickets before the target escapes or reinforcements arrive. Protect your bomber strikes and intercept enemy bombers; in convoy raids, one escaped transport wins for the defenders. On ground bases, destroy the first four targets (AA guns, power cells, comms stations, or fuel tanks, at random or as you set), then the shield generators, then the command center (flying into the shield destroys your craft).

### Controls

| Action | Keyboard and mouse | Controller |
| --- | --- | --- |
| Aim | Mouse | Right stick |
| Fire blasters | Left mouse button | RT |
| Fire torpedo or missile (or hold and release for charged linked/ion shot) | Right mouse button | RB |
| Throttle up / down | W / S | Left stick up / down |
| Roll left / right | A / D | Left stick left / right |
| Afterburner boost | Shift | L3 (hold) |
| Level out | R | B |
| Target ahead / nearest enemy | T / E | LT / LB + LT |
| Target my attacker / cycle targets | G / F | Unbound by default |
| Cycle target hardpoints | Q | A |
| Toggle S-foils | X | X |
| Camera view: chase, cockpit | C | Y |
| Cinematic cameras | Hold N, then 0-9 | LB + D-pad left / right |
| Look behind (hold) | B | R3 |
| Look around (hold) | - | LB + right stick |
| Speed preset | - | LB + A |
| Wingmen: attack my target, cover me, form up | 1, 2, 3 | D-pad up, down, left |
| Wingmen: cycle spacing, cycle formation | 4, 5 | LB + D-pad up or down, D-pad right |
| Hero ability (Hero craft) | Z | LB + RB |
| Invert pitch | I | LB + X |
| Hide / show HUD | H | LB + Y |
| Show all controls | K | View |
| Pause (solo) | P or Space | Menu |
| Scoreboard, online (hold) | P | Menu, or LB + View |
| Options menu | Esc | LB + Menu |
| Chat (multiplayer) | Enter (Num Enter in Hangar) | Y in Hangar |

Controller labels match an Xbox controller. All bindings, sensitivity, vibration, camera shake, flash strength, minimap, colorblind-safe markers, and audio options are in **Flight Settings**.

## Multiplayer

1. Open **Starfighter Command → Multiplayer**.
2. **Join:** pick a battle from the list and click **Join** (join-in-progress is supported).
3. **Host:** click **Host a Battle**, pick mode, map, and faction, and start.
4. Up to 16 players per match (8 a side in Flash Action / Fleet Battle, 5 a side in Deep Strike). Enable the same mod and load order as the host.

Reload the page after an update so everyone is on the same version. Spectating without flying isn't supported yet.

## Known issues

- In *Humanity's Retaliation*, the Sabre can look washed out from behind under a bright sun.
- Firefox can't load mod folders (the base game works fine).

## Report a problem

[Open an issue](https://github.com/AHouseOfBards/EAW-BE-Starfighter_Playtest/issues/new) with the mode, faction, craft, solo or online, and any mod you had enabled.

## The full game

The full *Empire at War: Browser Edition* (space/land skirmish, galactic conquest, and multiplayer) is at [playeaw.com](https://playeaw.com).
