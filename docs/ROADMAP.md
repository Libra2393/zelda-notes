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

- **Events.** The app's red-diamond category (a small, curated set: the Happy Mask Shopkeeper on the Field road,
  the frogs with their own icon). What an Event is in the game's data waits on a few card taps in the app.
- **Hall of Fallen Foes** (groundwork only, not shipped). The 25 foes and 3 trials, recorded or not, and in the Hall or not, from the save. Best
  times wait on Longshot reading float flags. Medals wait on Mark's ruling on the app's thresholds.
- **Longshot issues.** #4012 (floor state layers): the mod picks up its fix as it lands.
- **My Play Data:** more of the app's stats and medals.
- **Translations.** The catalogue's texts are in English and French; the mod's own words are English only so far.

## Planned later

- **A Lon Lon Ranch map of its own (Mark, 2026-12-19).** The app draws the ranch on a page of its own; ours shows
  the ranch's pins on the whole Hyrule Field picture (its way out, Hyrule Field at the north gate, is drawn). A ranch
  view or redraw is planned; it becomes active if the collaboration with Zelda Notes Native goes ahead.

- **Hall of Fallen Foes leaderboard (Mark, 2026-12-13).** The app's Rankings tab is Nintendo's online board and
  stays out of scope. Instead: a leaderboard of the community's own for the Dream World time trials, as a feature
  of its own. Players would opt in to share their best times. It needs a place to keep the times (Longshot-side or a
  small service of the project's), a way to keep the board honest, and a privacy note. It is planned once the Hall's
  Records (best times from the save) are in, and they wait on Longshot reading float flags.

## Known differences from the classic names

This version of the game calls the Haunted Wasteland **Mirage Desert** and the Desert Colossus **Evil Desert
Colossus**; the mod uses the game's own names.

## Done (December 2026)

- Redrawn maps: Gerudo Training Ground, Inside Ganon's Castle, and the Lost Woods and Mirage Desert as route maps,
  registered over the world (docs/redrawn-maps.md).
- Exit names with their arrows, from the game's own anchors (a link over a place's own name, the arrival point
  beside a bare one; the Lost Woods' loops left out).
- Longshot #4011 (map frames) fixed upstream; the mod lands right with no change.

- Display Filters (the app's Completion Progress and categories), kept as the mod's settings.
- Gossip Stones (rumor-first, a pin to find), Hidden Holes (covered ones marked), Fairy Thoughts, Scarecrow Spots,
  Business Scrubs (what they sell), Enemies (done by kind, out of the completion), exit names.
- Our own clean-room icons for the kinds the game has none of.

- Every area's map from Longshot's `mapFrame` and `<Image map>`, the game's own map icons on the pins, dungeons whole and
  floor by floor.

- All 32 areas from Longshot's Progress catalogue: names, contents, needs, states (done / available / locked).
- Chests read by their flags (`IsTreasureBoxOpen.<id>`, and the placement key for the few chests kept that way).
- Sold Big Poes counted by the Poe Collector's counter (Longshot's catalogue misses them: upstream issue #3912).
- The game's map pictures per area and era, with each area's own camera.
- My Play Data: 21 stats, 14 medals.
