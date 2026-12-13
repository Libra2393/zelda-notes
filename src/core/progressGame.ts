// Longshot's Progress catalogue in the game (longshot/progress): the lines once for the run, their texts, and their
// states in the save, which the game works out for every mod.
//
// The states are kept here: read with states() twice a second, and changed as `changed` tells. An answer of null (a
// load, the game reading its placements again) keeps the last known states rather than turning every pin to "?":
// on Mark's TV every pin flipped to unknown and stayed so after a flicker, when the states were thrown away on a
// null and the next read was never asked for.

import log from "longshot/log";
import { catalogue, changed, details, states, text } from "longshot/progress";
import { every } from "longshot/time";
import type { CatalogueLine, CatalogueReader, LineState } from "./catalogue.ts";

let lines: Promise<readonly CatalogueLine[] | null> | null = null;
let tests: Promise<readonly string[] | null> | null = null;
let known: LineState[] | null = null;
let started = false;
let nullSince = 0;   // (polls in a row that answered null: told once in the log, as a clue)

function poll(): void {
  let now: readonly LineState[] | null = null;
  try { now = states(); } catch (e) { if (nullSince === 0) log.warn(`progress: states() failed: ${String(e)}`); }
  if (now) {
    // (told when they come back after the quiet was logged: whether the channel ever recovers in a session)
    if (nullSince >= 10) log.info(`progress: states back after ${(nullSince / 2).toFixed(1)} s`);
    known = [...now]; nullSince = 0; return;
  }
  if (++nullSince === 10) log.info(`progress: no states for 5 s (a save loading, or the catalogue being read); keeping the last ones`);
}

function start(): void {
  if (started) return;
  started = true;
  poll();
  every(0.5, poll);
  void gameCatalogue.lines().then((all) => {
    if (!all) return;
    const index = new Map(all.map((l, i) => [l.id, i]));
    changed.on((e) => {
      if (!known) known = new Array<LineState>(all.length);
      for (const l of e.lines) {
        const i = index.get(l.id);
        if (i !== undefined) known[i] = l.state;
      }
    });
  });
}

export const gameCatalogue: CatalogueReader = {
  lines: () => (lines ??= catalogue().then((l) => l, () => null)),
  tests: () => (tests ??= details().then((d) => d.map((x) => x.test), () => null)),
  text: (key) => {
    try { return text(key); } catch { return null; }
  },
};

/** A catalogue line's state in the save being played; null until the game has given any (no save, a first read). */
export function lineState(index: number): LineState | null {
  start();
  return known?.[index] ?? null;
}
