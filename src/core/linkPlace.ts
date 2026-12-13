// Where Link was last seen in play: his map and position, noted twice a second. The game gives no Link while it is
// paused (its pause screen, a window that pauses it), so the Map, opened over a paused game, asks here: the floor a
// dungeon opens on is the one he stood on.

import { state } from "longshot/game";
import { state as player } from "longshot/player";
import { every } from "longshot/time";

let last: { map: string; at: [number, number, number] } | null = null;
let started = false;

function note(): void {
  const p = player();
  const map = state().map;
  if (p?.position && map) last = { map, at: [p.position.x, p.position.y, p.position.z] };
}

/** Starts noting (once a run; the mod's start calls it). */
export function watchLink(): void {
  if (started) return;
  started = true;
  note();
  every(0.5, note);
}

/** Link's map and position when last seen in play; null before he was. */
export function linkPlace(): { map: string; at: [number, number, number] } | null {
  return last;
}
