# Zelda Notes for Longshot

A companion inside the game for [Longshot](https://git.magicbean.dev/MagicBeanDev/Longshot) (Ocarina of Time): the
ZELDA NOTES app's Map and My Play Data screens drawn over the game, read live from your own save.

- **Opens** from the pause menu's System page (ZELDA NOTES) or the `N` key (Minus + right stick); `N`, B or Esc close it.
- **Every area's map**, with the game's own map picture: chests, Pieces of Heart, Gold Skulltulas, magic bean spots,
  Big Poes and fairies, each with its name, what it holds, what it needs ("Hookshot - Adult Link") and whether you can
  get it now. The D-pad or the right stick walks the pins; the Child / Adult buttons switch an area's era.
- **Reads only your own game.** The list of what there is to get is Longshot's own Progress catalogue
  (`longshot/progress`); where each thing is comes from your game's map files, and whether it is done from your save.
  The mod ships no game data: no texts, no ids, no pictures.
- **Honest about what it can't read:** a pin whose state can't be read shows `?` with the reason, never a guess.

## Status

All 32 areas, field and dungeon, read from the Progress catalogue. Field areas show the game's map picture with the
pins on it; dungeons show their pin list (their floor maps are next). Checked live on a 100% save and an in-progress
save (December 2026).

Being worked on: [docs/ROADMAP.md](docs/ROADMAP.md). The big one is the **live map**: our pins drawn on the game's own
map screen for the area Link is in.

## What it needs

A Longshot nightly with:

- `longshot/progress` (upstream main, December 2026 on);
- `content.read.param`, `<Image game>` textures and `read.placements`' scale and rotation. These are in Libra2393's
  Longshot branches (`feat/content-read-param`, `feat/ui-game-textures`, `feat/placements-scale`) and are being
  proposed upstream; until they land, build Longshot from those branches. Without them the Map still works, but as
  lists without pictures, and Hyrule Field, Lake Hylia and Lon Lon Ranch can't be told apart.

## Layout

| Path | What it is |
|---|---|
| `src/main.tsx` | the entry: the key, the pause-menu button, the window, the controller while it is open |
| `src/core/catalogue.ts` | an area's pins from the Progress catalogue: names, rewards, needs, the Child Link / Adult Link wording |
| `src/core/progressGame.ts` | `longshot/progress` in the game: the lines, their texts, their states kept through loads |
| `src/core/resolve.ts` | reads an area's placements from the player's game (`content.read.placements`): where each pin is |
| `src/core/evaluate.ts` | done / open / unknown per pin, pure (tested over made-up readers) |
| `src/core/mapinfo.ts` | the game's map screen data (`content.read.param`): each area's picture and camera, the projection |
| `src/core/areas.ts` | the area specs, read one at a time as the Map asks |
| `src/core/playdata*.ts` | My Play Data: the stats and medals |
| `src/ui/` | the screens: the window, the area list, the map canvas, the pin list and card |
| `data/areas/*.json` | one spec per area: its maps, its catalogue places, the actors whose placements give positions |
| `data/playdata/`, `data/names/` | My Play Data's stats, and flag *names* (identifiers only, never values) |
| `test/` | `Longshot mod test`: a fake game; the tests hold no game data |

## Developing

1. Build or install a Longshot with the features above, and own a legal dump of the game it runs.
2. `Longshot mod test .` and `Longshot mod check .` in this folder: both must pass.
3. `./play-dev.sh [profile folder]` plays with this folder linked in: saving a file reloads the mod in a couple of
   seconds. Remove any copy of the mod from the profile's own `mods/` folder first (two copies block each other); the
   script checks. In dev runs (`dev.enabled()`) the log shows what the game returned for each area (`read:` lines).

Read [CONTRIBUTING.md](CONTRIBUTING.md) before your first change.

## Licence

MIT.
