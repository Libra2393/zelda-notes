// The nearest things not yet got, from where Link stands: in the area he is in, on its map (and in a dungeon, on his
// floor), by straight-line distance across the ground, the ones he can get now first. Straight lines, not paths: a
// thing behind a wall may be nearer than the way to it. Pins with no place are left out.

import type { AreaResult } from "./evaluate.ts";
import { floorOf, type Floor } from "./mapinfo.ts";

export interface Nearest {
  id: string;
  label: string;
  /** Across the ground, in the game's units. */
  distance: number;
  /** The way to it on the map: N, NE, E, SE, S, SW, W, NW (north is up the map: -z). */
  way: string;
  /** Not gettable yet (the catalogue's "locked"): listed after the ones he can get now. */
  locked: boolean;
}

const WAYS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

/** The way from (x, z) to (x2, z2), north up the map (-z). */
export function wayTo(x: number, z: number, x2: number, z2: number): string {
  const a = Math.atan2(x2 - x, -(z2 - z));   // (clockwise from north)
  return WAYS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

/** Up to `n` pins not yet got, nearest first (the gettable before the locked), on `map` (or its _Alternative) where
 *  Link stands; on `floors`, only his floor's. Empty when he is not on that map. */
export function nearestOpen(r: AreaResult, link: { map: string; at: readonly [number, number, number] } | null,
  map: string, floors: readonly Floor[] = [], n = 3): Nearest[] {
  if (!link || (link.map !== map && link.map !== `${map}_Alternative`)) return [];
  const [x, , z] = link.at;
  const everyPin = r.pins.map((p) => p.pin);
  const his = floors.length ? floorOf(floors, { at: link.at }) : -1;
  const out: Nearest[] = [];
  for (const { pin, state, line } of r.pins) {
    if (state !== "open" || pin.info || pin.mapLabel || !pin.at) continue;
    if (!(pin.maps ?? (pin.map ? [pin.map] : [])).some((m) => m === map || m === `${map}_Alternative`)) continue;
    if (floors.length && his >= 0 && floorOf(floors, pin, everyPin) !== his) continue;
    out.push({ id: pin.id, label: pin.label, distance: Math.hypot(pin.at[0] - x, pin.at[2] - z),
      way: wayTo(x, z, pin.at[0], pin.at[2]), locked: line === "locked" });
  }
  out.sort((a, b) => Number(a.locked) - Number(b.locked) || a.distance - b.distance);
  return out.slice(0, n);
}
