// The game's own picture of a map, as Longshot reads it from the player's game (content.read.mapFrame): the picture's
// name, which a Canvas draws as "map:<name>", where it lies over the world (the world's X at its left and right
// edges, its Z at its top and bottom), the part of it the map is drawn on, and a dungeon's floors (each with its own
// pictures and the placements its map screen shows on it). Nothing of it is shipped: names and numbers come from the
// player's files at run time.

import longshot from "longshot";
import { read } from "longshot/content";

export interface Floor {
  /** As the map screen names it: `3F`, `B1`. */
  name: string;
  /** Its ground and its rooms, pictures drawn as "map:<name>"; null when the game has none. */
  back: string | null;
  main: string | null;
  /** The ids of the placements the map screen shows on it (chests, Gold Skulltulas, doors). */
  places: readonly string[];
}

export interface MapFrame {
  location: string;
  /** The whole map's picture (a dungeon's: all its floors); null when the game has none. */
  picture: string | null;
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** The part of the picture the map is drawn on, as fractions of its width and height. */
  drawn: { left: number; top: number; right: number; bottom: number };
  /** A dungeon's floors, top to bottom; an area's: none. */
  floors: readonly Floor[];
}

/** How a map's frame is read: content.read.mapFrame in the game, a fake in tests. */
export type FrameReader = (map: string) => Promise<MapFrame | null>;

export function hasMapFrame(): boolean {
  return longshot.has("content.read.mapFrame" as Parameters<typeof longshot.has>[0]);
}

export const gameFrame: FrameReader = (map) =>
  (read as unknown as { mapFrame(m: string): Promise<MapFrame | null> }).mapFrame(map);

/** Where a world point is on the picture, from 0 to 1 across and down (outside: off it), whichever way it lies. */
export function project(f: MapFrame, x: number, z: number): { u: number; v: number } {
  return { u: (x - f.left) / (f.right - f.left), v: (z - f.top) / (f.bottom - f.top) };
}

/** Where to draw the whole picture in a box of `w` x `h` so that its drawn part fills the box, centred, its
 *  proportions kept (the picture's are the world's it shows): the picture's own box, which may reach past the box's
 *  edges. */
export function fitPicture(f: MapFrame, w: number, h: number): { x: number; y: number; w: number; h: number } {
  const pw = Math.abs(f.right - f.left), ph = Math.abs(f.bottom - f.top);
  const d = f.drawn;
  const dw = Math.max(1e-6, (d.right - d.left) * pw), dh = Math.max(1e-6, (d.bottom - d.top) * ph);
  const scale = Math.min(w / dw, h / dh);
  const fw = pw * scale, fh = ph * scale;
  return { x: (w - dw * scale) / 2 - d.left * fw, y: (h - dh * scale) / 2 - d.top * fh, w: fw, h: fh };
}

/** A frame of our own for a map the game draws no picture of (Gerudo Training Ground, inside Ganondorf's castle): the
 *  box round its pins' places, a tenth wider each way, north up, so the pins keep their places to each other on a
 *  plain ground. Null with fewer than two places. */
export function framePins(points: readonly (readonly [number, number, number])[]): MapFrame | null {
  if (points.length < 2) return null;
  const xs = points.map((p) => p[0]), zs = points.map((p) => p[2]);
  let left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...zs), bottom = Math.max(...zs);
  const span = Math.max(right - left, bottom - top, 10);
  const padX = (span - (right - left)) / 2 + span / 10, padZ = (span - (bottom - top)) / 2 + span / 10;
  left -= padX; right += padX; top -= padZ; bottom += padZ;
  return { location: "", picture: null, left, right, top, bottom, drawn: { left: 0, top: 0, right: 1, bottom: 1 }, floors: [] };
}
