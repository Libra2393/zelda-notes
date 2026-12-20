// The right stick as the player holds it, for the map's pin walk. While Hero's Field Notes holds the controller, the
// filter that keeps it from the game sees it first, each game frame, and notes it here; pad.state() is the other way
// to read it (and the only one when the filter isn't on).

import { pad } from "longshot/input";

let seen: { x: number; y: number; at: number } | null = null;

/** The filter's view of the right stick this game frame. */
export function noteRightStick(x: number, y: number): void {
  seen = { x, y, at: Date.now() };
}

/** Forget the filter's view (the filter is off). */
export function clearRightStick(): void {
  seen = null;
}

/** The right stick, up positive: the filter's view while it is recent, else pad.state()'s; null with no
 *  controller. */
export function rightStick(): { x: number; y: number; from: "filter" | "state" } | null {
  if (seen && Date.now() - seen.at < 250) return { x: seen.x, y: seen.y, from: "filter" };
  try {
    const s = pad.state();
    return s.connected ? { x: s.right.x, y: s.right.y, from: "state" } : null;
  } catch {
    return null;
  }
}
