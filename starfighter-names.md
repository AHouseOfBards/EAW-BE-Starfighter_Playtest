# Starfighter modes: names and what they mean

One name for each thing. The first column is the name to use, in the game, in documents and when talking about it. "In the
code" is what the same thing is called there. How to write for players is in `starfighter-hud.md`; ships and craft by
faction are in `starfighter-factions.md`. What is written in the cockpits, and in whose letters, is in
`starfighter-languages.md`.

## The whole thing

| Name | What it is | In the code |
| --- | --- | --- |
| Starfighter Command | The part of the game this repository adds: its menu, modes, Flight Academy and Pilot Stats | files `sf*.js`, `pilotai/` |
| Browser Edition | *Empire at War: Browser Edition*, the game it is built on. Also "upstream" | everything else |
| the regular game | The Browser Edition's own modes: skirmish, galactic conquest and the rest. Nothing here may change them | `starfighterMode` is not set |
| the playtest | The public test site | branch `playtest` |
| the base game | *Forces of Corruption* with no mod | source `base` |

## Modes

| Name | What it is | In the code |
| --- | --- | --- |
| Flash Action | Win a dogfight, then destroy the enemy's frigates and flagship in turn. 10 squadrons a side | `flash_action` |
| Fleet Battle | Dogfight between two full fleets; tickets fall for fighters and corvettes only | `bf2_fleet_battle` |
| Deep Strike | One side attacks one target, the other defends it. 5 squadrons a side | `deep_strike` |
| Flight Academy | Lessons, alone: Basic Training, Heroes and Villains, Fighter Types | `flight_academy` |
| Free Flight | Any craft of any faction over any map, alone: no enemies, no cost, nothing counts | `free_flight`, `sffreeflight.js` |
| Target Practice | Any craft against four drones that don't shoot | a part of Flight Academy |

`fleet_battle` in an old link or setting means **Flash Action**, not Fleet Battle: the modes were renamed. `BF2`,
`starfighter_assault` and `classic` mean Fleet Battle. `sfModeKey()` in `sfmodes.js` reads all of them.

### Deep Strike's targets

| Name | What it is | In the code |
| --- | --- | --- |
| Flagship | A lone capital ship and its cruisers | variant `capital` |
| Starbase | A space station | variant `station` |
| Convoy Escort | Six transports and two escorts on their way to a jump point | variant `convoy` |
| Ground Base | A base on a planet, flown low over a land map. "Base Attack" and "ground raid" are the same thing | variant `ground`, files `sfland*.js` |

## The parts of a battle

| Name | Mode | What it is | In the code |
| --- | --- | --- | --- |
| opening dogfight | Flash Action | Fighters only, for the first offense | phase `dogfight` |
| offense, defense | Flash Action | Which side attacks now | `offense*` |
| morale | Flash Action | What kills and damage raise; enough of it takes the offense | `morale` |
| light frigates, heavy frigates, flagship | Flash Action | What the attackers must destroy, in that order | `tier` 1, 2, 3 |
| last fight | Flash Action | After 12 minutes: both flagships come in, and the first to fall loses | phase `last_fight` |
| tickets | Fleet Battle, Deep Strike | What a side can lose before it is out | `tickets` |
| phase 1, 2, 3 | Deep Strike | Its defenses, then its systems, then the target itself. At a Ground Base: the first objective, shield generators, command center. In a convoy, 2 and 3 are the rear and front transports. Never shown to players as "phase" | `dsPhase` |
| first objective | Ground Base | What phase 1 is about, one kind a battle: anti-aircraft guns, power cells, comms stations or fuel tanks. Always four | `raidSet`, `SETS` |
| anti-aircraft guns, small guns | Ground Base | The four large guns of phase 1, and those by the other buildings, which are never a target | `sfGround` 1 and 4, `SMALL_GUN` |
| bomber strike | all | A wave of AI bombers that the battle sends itself. "Strike" alone means this | `bomber_raid`, `sfEventBomber` |
| background battle | Fleet Battle | The ships far outside the map, only to be seen | `sfbackdrop*.js` |
| minimap | all | The battle's map, lower left. Over land it is the round **scope**, which takes the round radar's place too; in space the square map | `sfnavscope.js`, `sfmapland.js`, `sfmapwork.js`; in space `radar.js` |
| cutscene | all | The opening and ending scenes | `sfscene.js`, `sfshots.js` |
| corvette push | Fleet Battle | The scene where a corvette rams a capital ship into another | `sfpush.js` |

## Ships

| Name | What it is | In the code |
| --- | --- | --- |
| slot | A place a faction must fill: `capital`, `cruiser`, `corvette` and so on | `SF_FACTIONS` |
| command ship | The one giant that leads a Fleet Battle's fleet | `command` |
| capital ship | A battle-line ship, a Star Destroyer's class | `capital` |
| flagship | A capital ship that is the objective, in Flash Action and Deep Strike. Not the command ship | `sfRole` `flagship` |
| cruiser, frigate, corvette | Smaller classes, by size and role and not by what the mod calls them | the same |
| escort | A frigate that guards other ships from fighters | `escortFrigate` |
| Hangar ship | The ship behind each side that its pilots launch from. It can't be hit | `sfRole` `hangar` |
| hardpoint | A part of a ship that can be shot away: a gun, the engine, the shield generator | `hardpoints` |
| set piece | A Fleet Battle ship that flies and fights by script | `sfSetPiece` |

## Craft and pilots

| Name | What it is | In the code |
| --- | --- | --- |
| craft | Any one starfighter, bomber or Hero ship a pilot can fly. Not "ship" | `isFighter` |
| squadron | The craft that launch together: one to seven | `isSquad` |
| pilot | Whoever flies a craft, a person or the AI | `player` |
| wingmen | The other craft of your squadron | |
| interceptor, multirole, bomber | What a craft is for | `kind` |
| archetype | The set of numbers a craft gets for its role | `arch` |
| Elite, Hero | Craft that cost Battle Points | `kind` `hero` |
| Hero ability | What a Hero can do on its key | `sfheroabilities.js` |
| BP, Battle Points | What a pilot earns and spends on Elite craft and Heroes | `bp` |
| Hangar | The screen where a pilot picks a craft | `sfhangar.js` |
| Easy, Medium, Hard, Hardcore | How well the AI flies. Hardcore also changes the rules for everyone | `sfdifficulty.js`, `sfhardcore.js` |
| cruise | Flying faster than fighting speed, away from enemies | `sfcruise.js` |

### Weapons

| Name | What it is | Shields |
| --- | --- | --- |
| blasters | A craft's main guns, whatever they fire | stopped |
| torpedo | Tracks, slow, for ships. In every game, whatever a mod's own files say | goes through |
| bomb | Dropped by AI bombers, in some mods | goes through |
| missile | Fast and straight, follows only what is dead ahead | stopped |
| linked shot, ion shot | The second fire of a craft with no torpedoes or missiles | stopped; an ion shot also shuts a craft's engines down |

Over a land map a torpedo needs a clear line to lock on. The ground and buildings cut it after half a second, trees don't.
The same goes for AI pilots.

A torpedo that goes through the shield and lands on a hardpoint damages the hardpoint, not the hull.

### Key systems

What Deep Strike's second part is about: the parts of the target its attackers must destroy, two to nine of them. Each is
marked with one of these names, and a target lock on any part of any ship uses the same names (`systemName()` in
`sfsystems.js`). Never "system" or "subsystem" alone to a player.

| Name | What it is |
| --- | --- |
| ENGINES | Any engine. On an opened target one mark stands for all of them |
| SHIELDS | A shield generator |
| HANGAR | A fighter bay |
| GRAVITY WELL, TRACTOR BEAM | As they say |
| TURBOLASER, LASER CANNON, ION CANNON, MASS DRIVER, MEGAMASER, SUPERLASER, TORPEDOES, MISSILES | A gun or launcher, by the mod's own name for it, then by what it fires |
| MAC | A UNSC ship's main gun (Halo). The Covenant has none: its great gun is the ENERGY PROJECTOR, its others PLASMA CANNON |
| DOVIN BASAL | A Yuuzhan Vong ship's engine and shield in one |
| MAIN CANNON, SHIELD LEECH, COMMS ARRAY, BRIDGE | As they say, by the mod's own name for them |
| HULL | A part that is no gun and no system: some mods count a piece of the plating as one |
| GUN | A gun whose mod says nothing about what it is |

An **opened** target is one whose mod lets fewer than two of its parts be destroyed: three or four of them can be, for the
raid only (`sfsystems.js`).

## What a pilot sees

| Name | What it is | In the code |
| --- | --- | --- |
| cockpit view, chase view | From the seat; from behind the craft | `sfcockpit*.js`, `sfchase.js` |
| cabin | The inside of a cockpit as a model. Several craft can share one | `sfcabin*.js` |
| targeting computer, scope | The small screen that draws the target | `sfcockpitscopes.js` |
| HUD | Everything drawn over the view | `sfhud.js` |
| target arrow | The arrow at the edge that points to a target out of view | off-screen pointer |
| lead marker | Where to aim so a shot meets a moving target | lead pip |
| cinematic cameras | The views on hold N and a digit | `sfcinecams.js` |

## Land and space maps

A remaster and a remake are two different things. Never use one word for the other.

| Name | What it is | Which maps |
| --- | --- | --- |
| remaster | The map as it was, upgraded by the code as it loads. On land: sharper ground, better trees and plants, clouds, weather, shadows, water. In space: planets, nebulas, ion storms, asteroids. The layout stays the same | every land map the modes offer, in the base game and in mods; in the end every space map too |
| remake | A map modeled and laid out anew: Endor, Hoth, Coruscant. It replaces the old one for good | base game maps only |

`Remake` with a capital letter is the mod Empire at War Remake (see below). Say "the remake of Endor" for a map and "Remake 4.0" for the mod.

| Name | What it is | In the code |
| --- | --- | --- |
| raid map | A land map a Ground Base battle can be fought on | `LAND_MAPS`, `OWN_MAPS` |
| city map | A raid map with buildings to fly between | `sflandcity.js` |
| weather | Rain, snow or sand over a raid map. It affects both sides, and is random or chosen by the host | |
| clouds | Over a land map: on or off for the whole match, chosen by the host (in Free Flight by the pilot). How many there are differs by battle. A torpedo takes up to 2.5 times as long to lock on through them, and torpedoes and tracking missiles see less to the sides and look less often. Ranges and marks stay as they are. AI pilots have the same. While cloud slows a lock, `CLOUD` stands at the target's mark | `noClouds`, `sfcloudrule.js` |
| seating | Making everything on a land map meet the ground under it | `sflandseat.js` |
| low way | A path below the ground, roofs or treetops round it that an AI pilot can fly: a valley, a street, a gap between buildings, an arch | `sflowways.js`, `pilotai/lowflight.js` |
| look-ahead | What an AI pilot does over land before it turns: it checks that the way is clear, and takes the nearest clear one if not | `pilotai/foresight.js`, `sfforesee.js` |

## Factions, games and mods

| Name | What it is | In the code |
| --- | --- | --- |
| source | A game or mod the modes support | `SF_SOURCES` |
| row | One faction, the same in every source that has it | `SF_FACTIONS` |
| engine name | What a mod's files call a faction. It can mislead: Fall of the Republic's `Rebel` is the Confederacy | faction name in the XML |
| submod | A mod that needs another mod turned on first | |

| Short name | Mod |
| --- | --- |
| TR | Thrawn's Revenge |
| FotR | Fall of the Republic |
| Remake | Empire at War Remake 4.0, unless a number is given (3.5, 5.0) |
| CWH, or Holdouts | Clone Wars Holdout Factions, over Remake 4.0 |
| GCW, or BFC | Star Wars Battlefront Commander GCW |
| AotR | Awakening of the Rebellion |
| HR | Humanity's Retaliation, the Halo mod |
| RaW | Republic at War |
| AoL | Age of Legends |
| Revised | *Empire at War: Revised*, another project and not a mod |

### Halo's space maps

Most of them are the base game's. In Starfighter Command they go by names of ours, by what a pilot sees there (`sfmapnames.js`);
the strategy game keeps the old ones.

| Name | In the strategy game |
| --- | --- |
| Border Colony | Alderaan Defense |
| Amber Clouds | Bespin Beatdown |
| Twin Storms | Bothan Frenzy |
| Silver Moon | Coruscant Siege |
| Green Shroud | Dagobah Under Fire |
| Debris Trail | Dathomir Hostility |
| Giant's Shadow | Endor Ablaze |
| Eye of the Storm | High Point Felucia |
| Dust Ring | Battle Over Geonosis |
| Winter Watch | Hoth Conflict |
| Crimson Front | Hypori Heat |
| Ocean World | Kamino Storm |
| Storm Corridor | Chaos Above Kashyyyk |
| Red Rock | Kessel Run II |
| Orbital Shipyards | Shipyards of Kuat |
| Blue Haven | Naboo Blockade |
| Ice Moons | Peril above Polus |
| Copper Drift | Race for Ryloth |
| Violet Expanse | Saleucami Unseen |
| Ember Field | Resistance Over Shola |
| Nebula Gate | Tatooine Straits |
| Dark Station | The Maw Installation |
| Dusty Orbit | Utapau Insurgence |
| Distant Giant | Yavin Lost |
| Purple Nebula | _MP_SPACE_PURPLE_NEBULA.TED, the mod's own |
| Gas Giant | DEMO_SPACE_GAS_GIANT.TED, the mod's own |
| Blue Nebula | DEMO_PROMO.TED, the mod's own |
| Pink Nebula | DEMO_SCALE_TEST.TED, the mod's own |
| Shipyards | DEMO_SHIPYARDS.TED, the mod's own |
| Teal Nebula | DEMO_VIDEO_UPDATE_PREVIEW.TED, the mod's own |
| Firefight: Reach | FIREFIGHT_REACH.TED, the mod's own |
| Low Orbit | _MP_SPACE_FIREFIGHT_TEST.TED, the mod's own |
| Azure Veil | PLAYTESTER_MAP.TED, the mod's own |

## Online

| Name | What it is | In the code |
| --- | --- | --- |
| host | The page that runs the real battle | `sfnethost.js` |
| joined page | A page that shows a copy of the host's battle | `sfnetclient.js` |
| lobby | The server that lists games and passes messages on | `lobby/` |
| relay | The lobby carrying a battle's data when two pages can't connect directly | |
| hot-join | Joining a battle that is already being fought | |
| net format | A number that must be the same on both pages | `SF_NET_FORMAT` |

## Versions

`0.4.0` is a version of the playtest. The middle number goes up for new things, the last one for fixes. `1.0` is the first
full release. "Update 1" to "Update 5" in the README are plans for after that, not version numbers. The mod folder and the
desktop app are the same version in another form.
