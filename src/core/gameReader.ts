// The FlagReader over the running game (longshot/game's flags). A name the build's name list lacks, or a read before
// the game's flags exist, answers null: the core shows it as unknown.

import { flags } from "longshot/game";
import type { FlagReader } from "./evaluate.ts";
import { lineState } from "./progressGame.ts";

function safe<T>(read: () => T, none: T): T {
  try {
    return read();
  } catch {
    return none;
  }
}

// A placement's done flag is cheap once the game has it, but one it has no flag for (a chest never opened, a piece
// never loaded) is looked for through the whole list at every read: a few ms each, too many for one frame's budget
// once 32 areas' pins are read together. So each answer is kept (until the place is checked, or the window opens
// again on what may be another save), and the first reads are spread out: past a share of a frame's time the rest
// answer "not known yet" and are read on later updates.
const placements = new Map<string, boolean | null>();
const SHARE_MS = 1.5;
let windowStart = 0;
let spent = 0;

function now(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

function placement(id: string): boolean | null {
  const known = placements.get(id);
  if (known !== undefined) return known;
  const t = now();
  if (t - windowStart > 8) { windowStart = t; spent = 0; }   // (a new frame, near enough)
  if (spent > SHARE_MS) return null;
  const done = safe<boolean | null>(() => flags.placement(id), null);
  spent += now() - t;
  placements.set(id, done);
  return done;
}

/** A place just became done (items.checked): read it again. */
export function placementChanged(id: string): void {
  placements.delete(id);
}

/** Forget every kept answer (the window opens: the save may be another). */
export function forgetPlacements(): void {
  placements.clear();
}

export const gameReader: FlagReader = {
  flag: (name) => safe<number | null>(() => (flags.has(name) ? flags.get(name) : null), null),
  exp: (name) => safe<boolean | null>(() => flags.evaluate(name), null),
  enumValue: (name) => safe<string | null>(() => flags.enumValue(name), null),
  enumValues: (name) => safe<readonly string[]>(() => flags.enumValues(name), []),
  placement,
  line: lineState,
  array: (name) => safe<readonly number[] | null>(() => flags.getArray(name), null),
  float: (name) => safe<number | null>(() => flags.getFloat(name), null),
};
