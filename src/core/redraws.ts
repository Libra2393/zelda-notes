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
}

const floors = (prefix: string, list: readonly [string, number, (readonly number[])?][]): RedrawFloor[] =>
  list.map(([name, y, rooms]) => ({ name, image: `images/maps/${prefix}-${name.toLowerCase()}.png`,
    small: `images/maps/${prefix}-${name.toLowerCase()}-small.png`, y, ...(rooms ? { rooms } : {}) }));

/** By the map's name, as the areas' data name them (both eras of an area share one drawing where the app does). */
// (registered 2026-12-17 from Mark's dev run, .dev/tools/redraw/register.py; pins off their places in world units, rms:
//  GTG 0.36 over 23 chests, Ganon's Castle 1.8 over 11, the Lost Woods 1.1 over 7, the Haunted Wasteland 3.8 over 4.
//  GTG's 2F is its ledge over the maze, set just under its lowest pin and over 1F's highest. Ganon's tower overlaps
//  in height, so its floors go by room, as the app shows them; heights only as a fallback. The Fire Keese stairwell
//  (room 19) is drawn on 3F, not 2F: checked in-game 2026-12-17)
const LOST_WOODS: Registration = { left: -58.4, right: 73.8, top: -105.5, bottom: 82.4 };
const WASTELAND: Registration = { left: -197.5, right: 199.6, top: -154.4, bottom: 77.2 };
export const REDRAWS: Readonly<Record<string, Redraw>> = {
  GerudoTrainingGround: { floors: floors("gtg", [["2F", 104.85], ["1F", -1000]]),
    at: { left: -66.2, right: 87.7, top: -152.8, bottom: 31.9 } },
  InsideGanonCastle: { floors: floors("igc", [["7F", 160, [26]], ["6F", 153, [25]], ["5F", 147, [23, 24]], ["4F", 142.5, [22]],
    ["3F", 139, [19, 21]], ["2F", 125, [20]], ["1F", -1000]]),
    at: { left: -119.4, right: 116.6, top: -154.3, bottom: 105.6 } },
  LostWood_Child: { image: "images/maps/lost-woods.png", at: LOST_WOODS },
  LostWood_Adult: { image: "images/maps/lost-woods.png", at: LOST_WOODS },
  HountedWasteland_Child: { image: "images/maps/haunted-wasteland.png", at: WASTELAND },
  HountedWasteland_Adult: { image: "images/maps/haunted-wasteland.png", at: WASTELAND },
};

/** A map's drawing as a frame the map screen draws (own: its pictures are the mod's files, not the game's), or null
 *  when there is none or it is not registered yet. A drawing by floors needs every floor's height too, or its pins
 *  could not be put on their floors. */
export function redrawFrame(map: string, table: Readonly<Record<string, Redraw>> = REDRAWS): MapFrame | null {
  const r = table[map];
  if (!r?.at) return null;
  if (r.floors && r.floors.some((f) => f.y === null)) return null;
  const fl: Floor[] = (r.floors ?? []).map((f) => ({ name: f.name, back: null, main: f.image, small: f.small,
    places: [], y: f.y, ...(f.rooms ? { rooms: f.rooms } : {}) }));
  return { location: "", picture: r.floors ? null : r.image ?? null, ...r.at,
    drawn: { left: 0, top: 0, right: 1, bottom: 1 }, floors: fl, own: true };
}
