// The FlagReader over the running game (longshot/game's flags). A name the build's name list lacks, or a read before
// the game's flags exist, answers null: the core shows it as unknown.

import { flags } from "longshot/game";
import type { FlagReader } from "./evaluate.ts";

function safe<T>(read: () => T, none: T): T {
  try {
    return read();
  } catch {
    return none;
  }
}

export const gameReader: FlagReader = {
  flag: (name) => safe<number | null>(() => (flags.has(name) ? flags.get(name) : null), null),
  exp: (name) => safe<boolean | null>(() => flags.evaluate(name), null),
  enumValue: (name) => safe<string | null>(() => flags.enumValue(name), null),
  enumValues: (name) => safe<readonly string[]>(() => flags.enumValues(name), []),
  placement: (id) => safe<boolean | null>(() => flags.placement(id), null),
};
