// Our own drawings of the maps the app draws in its own style (docs/roadmap: "Redrawn maps"): Gerudo Training Ground
// and Inside Ganon's Castle, which the game has no picture of, and the Lost Woods and the Haunted Wasteland as route
// maps, which show the way through where the game's picture does not. Each is drawn from scratch, measured against
// the app's render (reference only: tools/redraw/ and docs/redrawn-maps.md); nothing of the game's is in them.
//
// A drawing is placed over the world by its registration: the world's X at its left and right edges and its Z at
// its top and bottom (as a MapFrame's), and for a drawing by floors each floor's starting height. These are our own
// measurement of our own drawings, fitted to the pins' places in the player's game (tools/redraw/register.py); a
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
}

export interface Redraw {
  /** An area's single drawing; a dungeon's are its floors, top to bottom. */
  image?: string;
  floors?: readonly RedrawFloor[];
  /** Null until registered: then not shown. */
  at: Registration | null;
}

const floors = (prefix: string, names: readonly string[]): RedrawFloor[] =>
  names.map((name) => ({ name, image: `images/maps/${prefix}-${name.toLowerCase()}.png`,
    small: `images/maps/${prefix}-${name.toLowerCase()}-small.png`, y: null }));

/** By the map's name, as the areas' data name them (both eras of an area share one drawing where the app does). */
export const REDRAWS: Readonly<Record<string, Redraw>> = {
  GerudoTrainingGround: { floors: floors("gtg", ["2F", "1F"]), at: null },
  InsideGanonCastle: { floors: floors("igc", ["7F", "6F", "5F", "4F", "3F", "2F", "1F"]), at: null },
  LostWood_Child: { image: "images/maps/lost-woods.png", at: null },
  LostWood_Adult: { image: "images/maps/lost-woods.png", at: null },
  HountedWasteland_Child: { image: "images/maps/haunted-wasteland.png", at: null },
  HountedWasteland_Adult: { image: "images/maps/haunted-wasteland.png", at: null },
};

/** A map's drawing as a frame the map screen draws (own: its pictures are the mod's files, not the game's), or null
 *  when there is none or it is not registered yet. A drawing by floors needs every floor's height too, or its pins
 *  could not be put on their floors. */
export function redrawFrame(map: string, table: Readonly<Record<string, Redraw>> = REDRAWS): MapFrame | null {
  const r = table[map];
  if (!r?.at) return null;
  if (r.floors && r.floors.some((f) => f.y === null)) return null;
  const fl: Floor[] = (r.floors ?? []).map((f) => ({ name: f.name, back: null, main: f.image, small: f.small,
    places: [], y: f.y }));
  return { location: "", picture: r.floors ? null : r.image ?? null, ...r.at,
    drawn: { left: 0, top: 0, right: 1, bottom: 1 }, floors: fl, own: true };
}
