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
  /** The dungeon's rooms on it (a placement's room: its params.DefaultDungeonRoomIndex; a room may be on several). */
  rooms?: readonly number[];
  /** The height the floor starts at; null when the game's file says nothing of it. */
  y?: number | null;
  /** (our own drawings: a small copy of `main`, drawn when every floor is drawn out at once) */
  small?: string;
}

/** The floor a pin is on, as the game's map screen would put it (an index into `floors`, top to bottom), or -1 when
 *  nothing tells: first by its placements (the floor that shows one of them), then by its room (the first floor that
 *  has it), then by its height (the highest floor it stands at or above the start of). One floor only: a pin drawn on
 *  every floor sat in the black between other floors' rooms (Mark's Spirit Temple photos). */
export function floorOf(floors: readonly Floor[], pin: FloorPin, others?: readonly FloorPin[]): number {
  return floorWhy(floors, pin, others).floor;
}

type FloorPin = { placements?: readonly string[]; room?: number; at?: readonly [number, number, number]; mapLabel?: unknown };

/** How near a pin settled by places or room must be for a pin with only its height to share its floor: across, and in
 *  height (Shadow Temple's scarecrows, at B3's height over B4's rooms: Mark, pins only on their own floor). */
export const NEIGHBOUR = { across: 20, up: 15 };

/** floorOf, and which of its rules settled it (for the dev log's pin sweep). */
export function floorWhy(floors: readonly Floor[], pin: FloorPin, others?: readonly FloorPin[]):
    { floor: number; by: "places" | "room" | "neighbour" | "height" | "nothing" } {
  const settled = settledFloor(floors, pin);
  if (settled) return settled;
  // (only its height: the floor of the nearest pin about it that its places or room settle, when there is one near
  //  enough; height alone put a scarecrow standing among B4's rooms on B3)
  // (not an exit: it is at its doorway, on the floor its height says; a settled pin a floor above it, near across, put
  //  the Deku Tree's and the Forest Temple's on the wrong floor)
  if (pin.at && others?.length && !pin.mapLabel) {
    let best = -1, score = Infinity;
    for (const o of others) {
      if (o === pin || !o.at) continue;
      const across = Math.hypot(o.at[0] - pin.at[0], o.at[2] - pin.at[2]), up = Math.abs(o.at[1] - pin.at[1]);
      if (across > NEIGHBOUR.across || up > NEIGHBOUR.up) continue;
      const s = Math.hypot(across, 2 * up);
      if (s >= score) continue;
      const f = settledFloor(floors, o);
      if (f) { best = f.floor; score = s; }
    }
    if (best >= 0) return { floor: best, by: "neighbour" };
  }
  if (pin.at) {
    const y = pin.at[1];
    const i = floors.findIndex((f) => typeof f.y === "number" && y >= f.y);
    if (i >= 0) return { floor: i, by: "height" };
  }
  return { floor: -1, by: "nothing" };
}

/** A pin's floor by its placements or its room, or null. */
function settledFloor(floors: readonly Floor[], pin: FloorPin): { floor: number; by: "places" | "room" } | null {
  const ids = pin.placements ?? [];
  let i = floors.findIndex((f) => ids.some((id) => f.places.includes(id)));
  if (i >= 0) return { floor: i, by: "places" };
  if (pin.room !== undefined) {
    i = floors.findIndex((f) => f.rooms?.includes(pin.room!));
    if (i >= 0) return { floor: i, by: "room" };
  }
  return null;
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
  /** Its pictures are the mod's own files (our redrawn maps, core/redraws.ts), not the game's "map:" pictures. */
  own?: true;
  /** (our own drawings) where the picture draws exits itself, as fractions of it: those are not drawn again */
  baked?: readonly { left: number; top: number; right: number; bottom: number }[];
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

/** A dungeon's view: the drawn part the game gives, widened to take in every pin near the picture (within a tenth of
 *  its size past each edge), padded 4%. The game's drawn box is its whole-dungeon picture's, and some dungeons' floors
 *  reach past it (Spirit Temple: no whole picture, its box 0.35-0.64 across while its floors' rooms and chests run from
 *  0.28 to 0.71), so the box alone cut the floors and left their pins off them. A place far off the picture (a boss's
 *  arena, drawn on no map) stays out of it. Never narrower than the game's box: no crop. */
export function dungeonView(f: MapFrame, points: readonly (readonly [number, number, number])[]): MapFrame {
  const d = f.drawn;
  let { left, right, top, bottom } = d;
  for (const p of points) {
    const { u, v } = project(f, p[0], p[2]);
    if (u < -0.1 || u > 1.1 || v < -0.1 || v > 1.1) continue;
    left = Math.min(left, u); right = Math.max(right, u); top = Math.min(top, v); bottom = Math.max(bottom, v);
  }
  // (with no whole picture (Spirit Temple) the game's box describes no drawing at all, and rooms with no pin reach past
  //  the pins (Spirit 1F's entrance): a wider margin, an eighth each way)
  const margin = f.picture ? 0.04 : 0.125;
  if (f.picture && left === d.left && right === d.right && top === d.top && bottom === d.bottom) return f;
  const pu = (right - left) * margin, pv = (bottom - top) * margin;
  return { ...f, drawn: { left: left - pu, right: right + pu, top: top - pv, bottom: bottom + pv } };
}

/** A dungeon floor's own view: the frame with its drawn part narrowed to the floor's pins (their box, padded a fifth
 *  of its size each way, at least 35% of the drawn part across and down, kept inside it), so a small floor fills its
 *  box rather than sitting tiny at the whole dungeon's scale (Shadow's B4). Every floor's pictures share the whole
 *  dungeon's edges, so the narrowed frame places them and the pins alike. The frame as it is with no pins. */
export function floorView(f: MapFrame, points: readonly (readonly [number, number, number])[]): MapFrame {
  if (!points.length) return f;
  const d = f.drawn;
  const us = points.map((p) => project(f, p[0], p[2]).u), vs = points.map((p) => project(f, p[0], p[2]).v);
  const span = (lo: number, hi: number, min: number, max: number) => {
    const pad = (hi - lo) / 5;
    let a = lo - pad, b = hi + pad;
    const need = (max - min) * 0.35;
    if (b - a < need) { const c = (a + b) / 2; a = c - need / 2; b = c + need / 2; }
    if (a < min) { b += min - a; a = min; }
    if (b > max) { a -= b - max; b = max; }
    return [Math.max(min, a), Math.min(max, b)] as const;
  };
  const [left, right] = span(Math.min(...us), Math.max(...us), d.left, d.right);
  const [top, bottom] = span(Math.min(...vs), Math.max(...vs), d.top, d.bottom);
  return { ...f, drawn: { left, top, right, bottom } };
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
