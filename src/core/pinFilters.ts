// The Map's Display Filters: which kinds of pin are shown on the map, as the app's Display Filters do. A filter here
// is the set of kinds the player has hidden: every kind not in it shows (a kind the area gains later is not
// silently hidden). Hiding a kind only changes what is drawn and listed: the area's tallies and percent still count
// every pin, as they do in the app.

import type { AreaResult } from "./evaluate.ts";

/** The pin kinds the player has chosen not to show, by their type (chest, skulltula, ...: Pin.type). */
export type HiddenKinds = ReadonlySet<string>;

/** Whether pins of a kind are shown under the filters. */
export function kindShown(hidden: HiddenKinds, kind: string): boolean {
  return !hidden.has(kind);
}

/** The filters with a kind's showing flipped: hidden when it was shown, shown when it was hidden. The set given is
 *  left as it was (the Map's state is replaced, never mutated). */
export function toggleKind(hidden: HiddenKinds, kind: string): Set<string> {
  const out = new Set(hidden);
  if (out.has(kind)) out.delete(kind);
  else out.add(kind);
  return out;
}

/** An area result's pins as the filters show them: the pins of hidden kinds left out, in their order. */
export function visiblePins<T extends { pin: { type: string } }>(pins: readonly T[], hidden: HiddenKinds): T[] {
  return pins.filter((p) => kindShown(hidden, p.pin.type));
}

/** The area as the Map draws and lists it under the filters. Tallies, done count and percent are the full area's (the
 *  argument's own), unchanged: a hidden kind still counts toward what there is to get. With nothing hidden the result
 *  is the argument itself. */
export function visibleResult(r: AreaResult, hidden: HiddenKinds): AreaResult {
  return hidden.size === 0 ? r : { ...r, pins: visiblePins(r.pins, hidden) };
}
