# Hero's Field Notes for Longshot

*(formerly Zelda Notes; renamed to keep Nintendo's trademarks out of the name. The mod's id stays `markt93/zelda-notes`, so installs keep updating.)*

A companion inside the game for [Longshot](https://git.magicbean.dev/MagicBeanDev/Longshot) (Ocarina of Time): every
area's map and your play data, read live from your own save. It started from the official companion app's Map and My
Play Data screens, but it isn't a copy of them: where the game has more to tell, the mod shows it, aiming for the most
complete picture of what there is to find.

- **Opens** from the pause menu's System page (FIELD NOTES) or the `N` key (Minus + right stick); `N`, B or Esc close it.
- **Every area's map**, with the game's own map picture: chests, Pieces of Heart, Gold Skulltulas, magic bean spots,
  Big Poes and fairies, each with its name, what it holds, what it needs ("Hookshot - Adult Link") and whether you can
  get it now. The D-pad walks the pins; the Child / Adult buttons switch an area's era. Browse any
  area from anywhere, not just the one Link is in.
- **Redrawn maps where the game has none:** Gerudo Training Ground, Inside Ganon's Castle, the Temple of Time's
  inside, and the Lost Woods and the Mirage Desert as route maps that show the way through, drawn from scratch in the app's style, plus Lake Hylia and
  Lon Lon Ranch drawn closer up ([docs/redrawn-maps.md](docs/redrawn-maps.md)).
- **Exits** named and pointed the way out, **Gossip Stones** with their rumors (read from your own game), hidden
  holes, Fairy Thoughts, Scarecrow spots, Business Scrubs and what they sell, and enemies.
- **Shops and places:** every shop, minigame, Great Fairy fountain and Gerudo cell the game marks on its maps, found
  once the game would show its icon, with what each shop sells, read from your game.
- **Beyond the app:** silver rupees, each one in the six dungeons
  that have them, the six loose small keys (Bottom of the Well, Shadow Temple, Gerudo Fortress's four), and the 13
  songs where they're taught (at the teacher, or at the spot the game names for the song's scene; the Nocturne of
  Shadow, which has none, in Kakariko's list), tallied beside the area's completion.
- **Nearest not yet got:** the closest few things Link still hasn't collected, on his map and floor, gettable ones
  first; choosing one selects its pin.
- **Filters:** the app's categories, each on or off, including Exits, Great Fairies and Big Poes.
- **My Play Data:** the app's play stats and medals, from your save.
- **Reads only your own game.** The list of what there is to get is Longshot's own Progress catalogue
  (`longshot/progress`); where each thing is comes from your game's map files, and whether it is done from your save.
  The mod ships no game data: no texts, no ids, no pictures.
- **Honest about what it can't read:** a pin whose state can't be read shows `?` with the reason, never a guess.

## Status

Beta (0.4.0). All 33 areas (the Temple of Time its own), field and dungeon, read from the Progress catalogue. Every area shows the game's map
picture, or our redraw, with the pins on it in the game's own map icons; dungeons whole or floor by floor. Checked
live on a 100% save and an in-progress save (December 2026).

The Hall of Fallen Foes is in My Play Data: each trial's and boss rush's best time and the medal it earns, by the
app's own medal times. Each Big Poe is tracked by its own spot where the save's Big Poe slots can be read, otherwise by
how many the Poe Collector has bought.

Not in yet, plainly: Master Quest; My Play Data's hearts lost and game overs (Longshot doesn't give mods those
counters yet).

Known issues in this beta:
- Some exits outside Hyrule Field and Sacred Grove sit a little inside the area rather than at the way out
  (Kakariko Village and Kokiri Forest among them). Kokiri Forest's arrow on Hyrule Field points north-east where the
  app's points east, and Gerudo Valley's is placed at the canyon's mouth (the app captures we measured from end before
  it).
- Lake Hylia shows 2 Scarecrow Spots this Longshot can't read ("?").
- Which boss rush keeps the adult era's best time and which the whole gauntlet's isn't proven by a recorded run yet
  (the child era's is).
- The sticks don't yet walk the pins on a real controller; the D-pad does.
- Stacked enemy dots can select the wrong one.
- Gerudo Fortress's four loose keys are matched to their "key taken" flags by number. That's very likely right but not
  yet proven; if it's off, a key by the wrong cell would tick while you're partway through the fortress.
- The Gerudo Fortress exit arrows sit inside the fortress, not at the gates.
- The areas are read in the background once a save is in; on a busy PC the list's last percentages can take a few
  minutes to fill in.

Being worked on: [docs/ROADMAP.md](docs/ROADMAP.md). The big one is the **live map**: our pins drawn on the game's own
map screen for the area Link is in.

## How it differs from Longshot's own Progress window

Longshot 4.2 has a Progress window of its own. Hero's Field Notes is maps instead: each area's map with the pins
where they really are (never moved to declutter), redraws of the maps the game never drew, rumors and exit names read
from your own game at runtime, and any area browsable from anywhere. It needs no extracted game files (no romfs), and
ships none.

## Permissions

- `state.read`, `content.read`, `items.read`: your save's progress and your game's map files, read only.
- `input.read`, `input.write` (medium): only while the Field Notes window is open, the controller drives the window and
  Link stands still. It never presses buttons for you or rumbles.
- `ui.window`, `ui.pausemenu`: the window, and its button on the pause menu's System page.

See also nicuvam's Hero's Chronicle, the live map on the game's own map screen; the two
are separate projects, working towards linking up. They share no code, data or art; with nicuvam's permission, this
mod is moving to Hero's Chronicle's row ids, so the two line up (silver rupees use them already).

## What it needs

Longshot 4.3 or later (its `longshot/progress`, the map screen's pictures and icons, and float and array flag reads),
and your own legal copy of the game. Tested live on Longshot 4.3.

## Layout

| Path | What it is |
|---|---|
| `src/main.tsx` | the entry: the key, the pause-menu button, the window, the controller while it is open |
| `src/core/catalogue.ts` | an area's pins from the Progress catalogue: names, rewards, needs, the Child Link / Adult Link wording |
| `src/core/progressGame.ts` | `longshot/progress` in the game: the lines, their texts, their states kept through loads |
| `src/core/resolve.ts` | reads an area's placements from the player's game (`content.read.placements`): where each pin is |
| `src/core/evaluate.ts` | done / open / unknown per pin, pure (tested over made-up readers) |
| `src/core/mapinfo.ts` | each map's picture and where it lies over the world (`content.read.mapFrame`), a dungeon's floors, the projection |
| `src/core/areas.ts` | the area specs, read one at a time as the Map asks |
| `src/core/playdata*.ts` | My Play Data: the stats and medals |
| `src/ui/` | the screens: the window, the area list, the map canvas, the pin list and card |
| `data/areas/*.json` | one spec per area: its maps, its catalogue places, the actors whose placements give positions |
| `data/playdata/`, `data/names/` | My Play Data's stats, and flag *names* (identifiers only, never values) |
| `test/` | `Longshot mod test`: a fake game; the tests hold no game data |
| `.dev/` | not in the package: the dev script, the redraws' SVG sources (`.dev/art/`) and the registration tool |

## Developing

1. Build or install a Longshot with the features above, and own a legal dump of the game it runs.
2. `Longshot mod test .` and `Longshot mod check .` in this folder: both must pass.
3. `./.dev/play-dev.sh [profile folder]` plays with this folder linked in: saving a file reloads the mod in a couple of
   seconds. Remove any copy of the mod from the profile's own `mods/` folder first (two copies block each other); the
   script checks. In dev runs (`dev.enabled()`) the log shows what the game returned for each area (`read:` lines).

Read [CONTRIBUTING.md](CONTRIBUTING.md) before your first change.

## Licence

MIT.
