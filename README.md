# Empire at War Browser Edition, Starfighter Playtest

**Play it here: [ahouseofbards.github.io/EAW-BE-Starfighter_Playtest](https://ahouseofbards.github.io/EAW-BE-Starfighter_Playtest/)**

Fly starfighters in the space battles of *Star Wars: Empire at War*, alone or online. It runs in your browser on your
own copy of the game.

## What's new in this playtest

- **Three Starfighter modes:** **Flash Action**, **Fleet Battle** and **Deep Strike**, playable in Skirmish and
  Multiplayer with the base game, *Thrawn's Revenge* or *Fall of the Republic*.
- **Fleet Battle:** starfighters fight between two full-size fleets of capital ships, cruisers, frigates and corvettes
  stacked across 3D lanes, with up to 16 squadrons a side.
- **Battle thread:** solo Starfighter battles now run their simulation on a background worker thread by default, keeping
  frame rates smoother in large fights. To turn it off and run on the main thread instead, add `?nosfthread` to the page
  address.

## What you need

- Your own copy of *Star Wars: Empire at War - Gold Pack* (Forces of Corruption), for example from Steam. Nothing from
  the game is hosted here.
- A computer with Chrome, Edge, Brave or Firefox.
- A mouse and keyboard, or a controller.

## Link your game

1. Open the link above.
2. Click **Choose your game folder** and pick the folder the game is installed in. On Steam it is usually
   `C:\Program Files (x86)\Steam\steamapps\common\Star Wars Empire at War`.
3. If your browser can't open that folder, the start page shows two other ways in, step by step.

## Add a mod

You can play the Starfighter modes with the base game or with one of these mods:

| Mod | Steam Workshop folder |
| --- | --- |
| Thrawn's Revenge | `...\steamapps\workshop\content\32470\1125571106` |
| Fall of the Republic | `...\steamapps\workshop\content\32470\1976399102` |

Subscribe to the mod on Steam. On the start page, click **Add a mod folder**, pick the mod's folder and turn the mod
on. Only factions with a full Starfighter roster are offered in the Starfighter menus.

## How to play

Under **Skirmish**, pick a mode from the game type list, then choose a map and your faction. Before each launch, pick
your craft in the **Hangar** (four free craft, two Elite craft for 500 Battle Points, and two Heroes for 2,200 or 2,800
BP).

### The three modes

- **Flash Action.** Two fleets fight with up to 10 squadrons a side. Win the opening dogfight to take the offense first,
  then destroy the enemy frigates and their flagship. Kills and damage raise your side's morale, and enough of it takes
  the offense. A battle lasts up to 20 minutes.
- **Fleet Battle.** Starfighters fight between two fleets of full-size capital ships, with up to 16 squadrons a side.
  Shoot down fighters and corvettes to drain the enemy's tickets, and spend BP on Elite craft and Heroes. Needs a large
  map.
- **Deep Strike.** A raid on one target with up to 5 squadrons a side: a lone flagship, a Starbase or a convoy of six
  transports. The attackers have limited tickets to break through the escorts and destroy the target before it escapes
  or help arrives. Bomber strikes do most of the damage: protect your side's strikes and intercept the enemy's. In a
  convoy raid, the defenders win if one transport escapes.

### Controls

| Action | Default |
| --- | --- |
| Aim | Mouse |
| Fire blasters | Left mouse button |
| Fire torpedo or missile (or a linked shot / ion shot on craft without them) | Right mouse button |
| Throttle up / down | W / S |
| Roll left / right | A / D |
| Afterburner boost | Shift |
| Lock target / lock nearest enemy | T / E |
| Cycle target hardpoints | Q |
| Toggle S-foils | X |
| First / third person | C |
| Look behind (hold) | B |
| Wingmen: attack my target, cover me, form up | 1, 2, 3 |
| Show all controls | K |
| Scoreboard, online (hold) | P |
| Chat (multiplayer) | Enter |

You can change the flying keys in the keyboard options, on the **Flight Controls** page.

## Join a battle (multiplayer)

1. Open **Multiplayer** from the main menu.
2. **To join a battle:** pick any open Starfighter battle in the game list and click **Join**. You can join a battle
   while it is already being fought, pick your craft in the Hangar and jump straight in.
3. **To host a battle:** click **Host**, choose a Starfighter mode, a map and your faction, and start. The battle begins
   at once and appears in the game list for other pilots to join.
4. Up to 16 pilots can fly in one battle (up to 8 a side in Flash Action and Fleet Battle, or 5 a side in Deep Strike).
   Make sure you have the same mod and load order active as the host.

You can't watch a Starfighter battle as a spectator without flying in it.

## Battle thread and troubleshooting

Solo Starfighter battles run on a background battle thread by default. If you run into a freeze, a missing HUD update
or want to compare performance on the main thread, open the site with `?nosfthread` at the end of the URL:

`https://ahouseofbards.github.io/EAW-BE-Starfighter_Playtest/?nosfthread`

Multiplayer battles always run on the host's main thread.

## Report a problem

Found a bug, or something that feels wrong in a battle?
[Open an issue](https://github.com/AHouseOfBards/EAW-BE-Starfighter_Playtest/issues/new) and say which mode, faction
and craft you were flying, whether you were solo or online, and which mod you had on (if any).

## The full game

The full *Empire at War: Browser Edition*, with space and land skirmish, galactic conquest and multiplayer, is at
[playeaw.com](https://playeaw.com).
