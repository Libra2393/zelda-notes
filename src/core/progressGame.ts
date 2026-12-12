// Longshot's Progress catalogue in the game (longshot/progress): the lines once for the run, their texts, and their
// states in the save, which the game works out for every mod (read again at most once a second, whatever the calls).

import { catalogue, states, text } from "longshot/progress";
import type { CatalogueLine, CatalogueReader, LineState } from "./catalogue.ts";

let lines: Promise<readonly CatalogueLine[] | null> | null = null;

export const gameCatalogue: CatalogueReader = {
  lines: () => (lines ??= catalogue().then((l) => l, () => null)),
  text: (key) => {
    try { return text(key); } catch { return null; }
  },
};

// (one states() a frame or so: an area's pins each ask for their line)
let last: { at: number; states: readonly LineState[] | null } = { at: -1, states: null };

/** A catalogue line's state in the save being played; null with no save loaded, or while the game reads it first. */
export function lineState(index: number): LineState | null {
  const now = Date.now();
  if (now - last.at > 100) {
    let s: readonly LineState[] | null = null;
    try { s = states(); } catch { s = null; }
    last = { at: now, states: s };
  }
  return last.states?.[index] ?? null;
}
