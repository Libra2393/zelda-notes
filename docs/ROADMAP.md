# Roadmap

What's being built, what's open, and what each piece needs. Take an open item by saying so in its issue.

## Being built

### The live map (owner: Libra2393 with Claude and Muse)
Our pins on the game's own map screen, for the area Link is in; the Zelda Notes window stays for browsing other
areas. The game already marks what's collected with a check; the live map adds what isn't (behind a "show
uncollected" setting, off by default, for spoilers). The right stick walks the pins; a small card names the selected
one.

- **Longshot side:** a read-only `game.mapMenu` feature: whether the map screen is open (and not the minimap), which
  map, era and floor it shows, where the picture is on screen, its pan and zoom, opened/closed events. Needs the map
  screen's sites pinned in the game (in progress).
- **Zelda Notes side:** a HUD layer over the game's picture, projected as the window's map is, then through the pane
  and the pan/zoom.

## Open

- **Dungeon floor maps.** Dungeons show a pin list; their pictures are layered per floor in
  `UI/CustomTex/Map/Dungeon/` (Main, Back, Alpha, Grad; some with State00/State01). Draw a floor's layers, put its pins
  on it, and add a floor switch. Needs: how the layers combine (read the game's map screen), and each floor's camera.
- **People, story and Gossip Stone pins.** The catalogue's story, quest, trade and minigame lines, placed where their
  people are.
- **The app's icons.** Marker shapes like the app's for each kind, drawn by the mod (no app or game pictures shipped).
- **My Play Data:** more of the app's stats and medals.
- **Translations.** The catalogue's texts are in English and French; the mod's own words are English only so far.

## Known differences from the classic names

This version of the game calls the Haunted Wasteland **Mirage Desert** and the Desert Colossus **Evil Desert
Colossus**; the mod uses the game's own names.

## Done (December 2026)

- All 32 areas from Longshot's Progress catalogue: names, contents, needs, states (done / available / locked).
- Chests read by their flags (`IsTreasureBoxOpen.<id>`, and the placement key for the few chests kept that way).
- Sold Big Poes counted by the Poe Collector's counter (Longshot's catalogue misses them: upstream issue #3912).
- The game's map pictures per area and era, with each area's own camera.
- My Play Data: 21 stats, 14 medals.
- Pin filters: each kind's tally row shows or hides that kind on the map and in its list (the app's Display Filters).
