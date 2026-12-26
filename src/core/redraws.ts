// Our own drawings of the maps the app draws in its own style (docs/roadmap: "Redrawn maps"): Gerudo Training Ground
// and Inside Ganon's Castle, which the game has no picture of, and the Lost Woods and the Haunted Wasteland as route
// maps, which show the way through where the game's picture does not. Each is drawn from scratch, measured against
// the app's render (reference only: .dev/tools/redraw/ and docs/redrawn-maps.md); nothing of the game's is in them.
//
// A drawing is placed over the world by its registration: the world's X at its left and right edges and its Z at
// its top and bottom (as a MapFrame's), and for a drawing by floors each floor's starting height. These are our own
// measurement of our own drawings, fitted to the pins' places in the player's game (.dev/tools/redraw/register.py); a
// drawing not yet registered is not shown, and the map falls back to the game's picture or the plain ground.

import type { Floor, MapFrame } from "./mapinfo.ts";

export interface Registration {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface RedrawFloor {
  /** As the map screen names it: `1F`, `2F`. */
  name: string;
  /** The drawing, and its small copy for All (every floor drawn out at once: the small copies keep them all in the
   *  decoded-image budget). */
  image: string;
  small: string;
  /** The height the floor starts at, registered with the drawing; null until then. */
  y: number | null;
  /** The dungeon's rooms drawn on it, where height alone can't tell (a tower's floors overlap in height): a pin's
   *  room settles its floor before its height does. */
  rooms?: readonly number[];
}

export interface Redraw {
  /** An area's single drawing; a dungeon's are its floors, top to bottom. */
  image?: string;
  floors?: readonly RedrawFloor[];
  /** Null until registered: then not shown. */
  at: Registration | null;
  /** Where the drawing carries its own exit names and chevrons (Mark's drawings bake them in), as fractions of the
   *  picture: an exit there is not drawn again over it. */
  baked?: readonly Registration[];
}

const floors = (prefix: string, list: readonly [string, number, (readonly number[])?][]): RedrawFloor[] =>
  list.map(([name, y, rooms]) => ({ name, image: `images/maps/${prefix}-${name.toLowerCase()}.png`,
    small: `images/maps/${prefix}-${name.toLowerCase()}-small.png`, y, ...(rooms ? { rooms } : {}) }));

/** By the map's name, as the areas' data name them (both eras of an area share one drawing where the app does). */
// (registered 2026-12-17 from Mark's dev run, .dev/tools/redraw/register.py; pins off their places in world units, rms:
//  GTG 0.36 over 23 chests, Ganon's Castle 1.8 over 11, the Lost Woods 1.1 over 7, the Haunted Wasteland 3.8 over 4 (its first drawing; now Mark's, below).
//  GTG's 2F is its ledge over the maze, set just under its lowest pin and over 1F's highest. Ganon's tower overlaps
//  in height, so its floors go by room, as the app shows them; heights only as a fallback. The Fire Keese stairwell
//  (room 19) is drawn on 3F, not 2F: checked in-game 2026-12-17)
// Mark's own drawings (2026-12-19), cropped of parchment for fit (his ruling: full resolution, maps fit), their
// originals in .dev/art/maps/mark/. Registered from the game's own places (tools: .dev/tools/redraw/), world units:
//  the Lost Woods, lost-woods-mark-final-1013.jpg cropped (180, 290)-(780, 960): rms 2.2 over 11 points (its
//   junctions and its four exits' anchors), worst 4.3 (Kokiri Forest's chevron, drawn a little south); every pin on
//   the paths but the Sacred Grove stage's two Business Scrubs, just past the drawn corridor's end, as in the app's;
//  Lake Hylia, both eras the same framing, cropped (30, 320)-(864, 940): rms 0.6 over 3 (the way to Hyrule Field's
//   anchor, the west tip's Gossip Stone, the central island's Gold Skulltula); every pin of both eras within the
//   shore, the southwest islet's pipe on its edge;
//  Lon Lon Ranch, each era its own framing: Child cropped (60, 210)-(800, 910), rms 1.0 over 3 (its gate, the
//   Super Cuccos' tree, the tower); Adult cropped (90, 260)-(760, 900), rms 2.0 over the same 3; every pin on its
//   building, tree or tower (the silo's heart at the tower's west end).
//   (its pins from a dev run's lines, 2026-12-19)
// Their exit names are drawn in: the mod's own are not drawn over them (baked).
const LOST_WOODS: Registration = { left: -66.79, right: 107.02, top: -102.28, bottom: 91.81 };
const LAKE: Registration = { left: -344.03, right: -30.9, top: 380.35, bottom: 613.13 };
const RANCH_CHILD: Registration = { left: -165.22, right: -12.23, top: 161.95, bottom: 306.67 };
const RANCH_ADULT: Registration = { left: -166.09, right: -7.24, top: 155.28, bottom: 307.02 };
const RANCH_GATE: readonly Registration[] = [{ left: 0.5, top: 0, right: 0.85, bottom: 0.24 }];
const ALL: readonly Registration[] = [{ left: 0, top: 0, right: 1, bottom: 1 }];
const LAKE_FIELD_WAY: readonly Registration[] = [{ left: 0.7, top: 0, right: 1, bottom: 0.16 }];
// Mirage Desert (the Haunted Wasteland), Mark's drawing with Muse's 36 px move of the building (approved Dec 20), the
//  whole frame, uncropped, shipped at 1200x670 (drawn at 1376x768, over Longshot's 4 MiB decoded cap for an image;
//  the full size is kept in .dev/art): 3.1753 px per unit at full size through both gates (the west at 348,339, the Gerudo one at
//  1079,699), the chest and the Skulltula on the drawn building. Its "Desert Colossus" name and chevron are drawn in
//  on the west; the Gerudo gate in the south-east is not, so that exit stays the mod's.
const WASTELAND: Registration = { left: -216.85, right: 216.49, top: -162.45, bottom: 79.42 };
// The Temple of Time's inside (our own drawing, Mark approved Dec 25): 12 px a unit, framed on the Temple's area volume
// (its TimeTemple LocationArea). The child era's volume sits 3.16 west and 7.13 south of the adult's: the same drawing,
// moved with it.
const TEMPLE_ADULT: Registration = { left: 60, right: 160, top: -55, bottom: -5 };
const TEMPLE_CHILD: Registration = { left: 56.84, right: 156.84, top: -47.87, bottom: 2.13 };
const COLOSSUS_WAY: readonly Registration[] = [{ left: 0, top: 0.36, right: 0.3, bottom: 0.52 }];
export const REDRAWS: Readonly<Record<string, Redraw>> = {
  GerudoTrainingGround: { floors: floors("gtg", [["2F", 104.85], ["1F", -1000]]),
    at: { left: -66.2, right: 87.7, top: -152.8, bottom: 31.9 } },
  InsideGanonCastle: { floors: floors("igc", [["7F", 160, [26]], ["6F", 153, [25]], ["5F", 147, [23, 24]], ["4F", 142.5, [22]],
    ["3F", 139, [19, 21]], ["2F", 125, [20]], ["1F", -1000]]),
    at: { left: -119.4, right: 116.6, top: -154.3, bottom: 105.6 } },
  LostWood_Child: { image: "images/maps/lost-woods.png", at: LOST_WOODS, baked: ALL },
  LostWood_Adult: { image: "images/maps/lost-woods.png", at: LOST_WOODS, baked: ALL },
  // (an area drawn on another's map, by area and map: Lake Hylia on Hyrule Field's)
  "LakeHylia/HyruleField_Child": { image: "images/maps/lake-hylia-child.png", at: LAKE, baked: LAKE_FIELD_WAY },
  "LakeHylia/HyruleField_Adult": { image: "images/maps/lake-hylia-adult.png", at: LAKE, baked: LAKE_FIELD_WAY },
  "LonLonRanch/HyruleField_Child": { image: "images/maps/lon-lon-ranch-child.png", at: RANCH_CHILD, baked: RANCH_GATE },
  "LonLonRanch/HyruleField_Adult": { image: "images/maps/lon-lon-ranch-adult.png", at: RANCH_ADULT, baked: RANCH_GATE },
  "TempleOfTime/Market_Child": { image: "images/maps/temple-of-time.png", at: TEMPLE_CHILD },
  "TempleOfTime/Market_Adult": { image: "images/maps/temple-of-time.png", at: TEMPLE_ADULT },
  HountedWasteland_Child: { image: "images/maps/haunted-wasteland.png", at: WASTELAND, baked: COLOSSUS_WAY },
  HountedWasteland_Adult: { image: "images/maps/haunted-wasteland.png", at: WASTELAND, baked: COLOSSUS_WAY },
};

/** A map's drawing as a frame the map screen draws (own: its pictures are the mod's files, not the game's), or null
 *  when there is none or it is not registered yet. A drawing by floors needs every floor's height too, or its pins
 *  could not be put on their floors. */
export function redrawFrame(map: string, table: Readonly<Record<string, Redraw>> = REDRAWS, area?: string): MapFrame | null {
  const r = (area ? table[`${area}/${map}`] : undefined) ?? table[map];
  if (!r?.at) return null;
  if (r.floors && r.floors.some((f) => f.y === null)) return null;
  const fl: Floor[] = (r.floors ?? []).map((f) => ({ name: f.name, back: null, main: f.image, small: f.small,
    places: [], y: f.y, ...(f.rooms ? { rooms: f.rooms } : {}) }));
  return { location: "", picture: r.floors ? null : r.image ?? null, ...r.at,
    drawn: { left: 0, top: 0, right: 1, bottom: 1 }, floors: fl, own: true, ...(r.baked ? { baked: r.baked } : {}) };
}
