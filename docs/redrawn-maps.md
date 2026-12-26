# Redrawn maps

Hero's Field Notes draws some maps in our own hand, where the app draws its own and the game's picture can't stand in:

| Map | Drawing | Why |
| --- | --- | --- |
| Gerudo Training Ground (2F, 1F) | `.dev/art/maps/gtg-*.svg` | the game has no picture of it |
| Inside Ganon's Castle (7F to 1F) | `.dev/art/maps/igc-*.svg` | the game has no picture of it |
| Lost Woods (both eras) | `.dev/art/maps/mark/lost-woods-mark-final-1013.jpg` (Mark's drawing; the earlier `lost-woods.svg` is superseded) | a route map: it shows the way through |
| Lake Hylia (Child: full; Adult: drained) | `.dev/art/maps/mark/lake-hylia-*-mark.jpg` (Mark's drawings) | the lake's own page, as the app draws it, over Hyrule Field's map |
| Lon Lon Ranch (both eras) | `.dev/art/maps/mark/lon-lon-ranch-*-mark.jpg` (Mark's drawings) | the ranch's own page, as the app draws it, over Hyrule Field's map |
| Temple of Time, inside (both eras) | `.dev/art/maps/temple-of-time.py` (drawn from Mark's video of the game; Mark approved) | the game has no picture of it: the Prelude of Light is taught inside |
| Haunted Wasteland (both eras) | `.dev/art/maps/haunted-wasteland.svg` | a route map: the flags to follow |

Each was drawn from scratch and measured against the app's render, which was a reference only. Nothing of the
game's or the app's is in the drawings or in this repository: no pictures, names or positions. The SVGs are the
source, kept on GitHub (`.dev/` is not in the mod's package); `images/maps/*.png` are rendered from them (the mod draws PNGs), with no text and no exit chevrons, because
the mod draws exits live, as it draws pins.

## Registration

A drawing is shown only once it is registered: where it lies over the world (the game's X at its left and right
edges, Z at its top and bottom), and for a drawing by floors each floor's starting height
(`src/core/redraws.ts`). Until then the map falls back to the game's picture, or to the plain ground.

To register one:

1. Play a dev run (`./.dev/play-dev.sh`, its output kept: `./.dev/play-dev.sh 2>&1 | tee run.log`) and open the map in Zelda
   Notes. The dev log writes a `pin <map> ...` line for every pin, with its place in the world.
2. Write a points file: one line a pin, `<type> <u> <v> [floor]`, where the pin sits on our drawing (its SVG's own
   units), read off your own reference.
3. `python3 .dev/tools/redraw/register.py run.log <map> points.txt <width> <height>` prints the numbers for
   `redraws.ts`, and how far each pin lands from its place (rms in world units).
4. Open the map again and check the pins sit on the drawing as they do in the app.
