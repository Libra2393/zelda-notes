// The sticks as the player holds them, for the map's pin walk: either stick walks the pins (Mark: Longshot's own menus
// take the stick, so players reach for it). While Hero's Field Notes holds the controller, the filter that keeps it from
// the game sees them first, each game frame, and notes them here; pad.state() is the other way to read them (and the
// only one when the filter isn't on).

import { pad } from "longshot/input";

type Axes = { x: number; y: number };
let seen: { left: Axes; right: Axes; at: number } | null = null;
/** For the dev log: how often the filter has noted the sticks, and why pad.state() last gave nothing. */
export const stickDiag = { filterCalls: 0, stateWhy: "" };

/** The filter's view of both sticks this game frame. */
export function noteSticks(left: Axes, right: Axes): void {
  stickDiag.filterCalls++;
  seen = { left: { x: left.x, y: left.y }, right: { x: right.x, y: right.y }, at: Date.now() };
}

/** Forget the filter's view (the filter is off). */
export function clearSticks(): void {
  seen = null;
}

/** The stick pushed further, up positive: the filter's view while it is recent, else pad.state()'s; null with no
 *  controller. */
export function walkStick(): { x: number; y: number; from: "filter" | "state"; which: "left" | "right" } | null {
  // pad.state() first: the controller as the player holds it. The filter's draft read at rest while the window was
  // open on Mark's real pad (Dec 26: the walk saw a stick every frame, never pushed), so it is only the fallback.
  let left: Axes, right: Axes, from: "filter" | "state";
  let s: ReturnType<typeof pad.state> | null = null;
  try {
    s = pad.state();
    if (!s.connected) { stickDiag.stateWhy = "no controller connected"; s = null; }
  } catch (e) {
    stickDiag.stateWhy = `pad.state() threw: ${String(e)}`;
  }
  if (s) { left = s.left; right = s.right; from = "state"; }
  else if (seen && Date.now() - seen.at < 250) { left = seen.left; right = seen.right; from = "filter"; }
  else return null;
  const l = Math.hypot(left.x, left.y), r = Math.hypot(right.x, right.y);
  return l > r ? { x: left.x, y: left.y, from, which: "left" } : { x: right.x, y: right.y, from, which: "right" };
}
