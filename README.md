# Zelda Notes for Longshot

A companion inside the game for Longshot (Ocarina of Time): the ZELDA NOTES app's screens drawn over the game,
read live from your own save. Work in progress: the Map screen is first.

- **Opens** from the pause menu's System page (ZELDA NOTES) or the `N` key (Minus + right stick); `N`, B or Esc close it.
- **Reads only your own game.** Each area's pins are found in your game's map data when the Map opens, named with the
  game's own texts in your language, and marked done from your save. The mod ships rules (which actors make which pins),
  never game data: no texts, no id tables.
- **Honest about what it can't read:** a pin whose state can't be read shows `?` with the reason, never a guess.

## Status

All 22 of the app's Map areas, as drafts: chests, Gold Skulltulas and placed heart pieces, found by rules in the
player's own game (the Gold Skulltula rule finds all 100 across the game). Chests show `?`: their open state has no
readable flag yet. Hyrule Field, Lake Hylia and Lon Lon Ranch share one map and are split by the game's own zones
(LocationArea placements), which needs a Longshot whose `read.placements` gives each placement's scale (Longshot
branch `feat/placements-scale`); without it those three areas say they can't be read. Heart pieces earned from events
and minigames aren't placements, so they aren't counted yet. People, story and Gossip Stone pins wait on the app's
own lists.

## Layout

- `data/areas/*.json`: one rule spec per area (`src/core/spec.ts` describes the format)
- `src/core/resolve.ts`: finds and names an area's pins from the player's game (`longshot/content` read)
- `src/core/evaluate.ts`: works out done / open / unknown per pin from the game's flags
- `src/ui/`: the screens
- `test/`: `Longshot mod test` (a fake game; tests hold no game data)

## Developing

`./play-dev.sh [profile folder]` plays with this folder linked in: saving a file reloads the mod in a couple of
seconds. Remove any copy of the mod from the profile's own `mods/` folder first (two copies block each other); the
script checks. In dev runs the log shows what the game returned for each area (`read:` lines).

## Licence

MIT.
