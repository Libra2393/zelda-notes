// The data core: an area spec worked out against the game's flags. Pure: it reads through a FlagReader, so the same
// code runs in the game, in the fake game and over a save fixture.

import type { AreaSpec, Pin, Requirement } from "./spec.ts";
import type { LineState } from "./catalogue.ts";

/** How the core reads the game. Each read answers null when it cannot tell (a name the build does not know, no game
 *  data yet): the core then says "unknown", never a guessed done or not done. */
export interface FlagReader {
  flag(name: string): number | null;
  exp(name: string): boolean | null;
  enumValue(name: string): string | null;
  enumValues(name: string): readonly string[];
  placement(id: string): boolean | null;
  /** A line of the Progress catalogue: its state, null when not known (no catalogue, no save). */
  line?(index: number): LineState | null;
  /** An array flag's values (Longshot 4.3's game.flags.getArray), null when it can't be read. */
  array?(name: string): readonly number[] | null;
  /** A float flag (4.3's game.flags.getFloat), in the game's own units; null when it can't be read. */
  float?(name: string): number | null;
}

export type PinState = "done" | "open" | "unknown";

export interface TypeTally { type: string; label?: string; done: number; total: number; info?: boolean }

export interface AreaResult {
  id: string;
  name: string;
  draft: boolean;
  /** Each pin and its state; `line` the catalogue's state for a catalogue pin (an open one available now or not). */
  pins: { pin: Pin; state: PinState; line?: LineState }[];
  done: number;
  unknown: number;
  total: number;
  /** Whole percent done, as the app shows it; unknown pins count as not done. */
  percent: number;
  byType: TypeTally[];
  /** One string of every pin's state: two results with the same key draw the same. */
  key: string;
}

/** The Big Poes the save keeps: ten slots in catch order, each the Hyrule Field spot (1 to 10) its Poe came from, -1
 *  for an empty slot, and whether it was sold (Longshot 4.3's types name them). */
export const BIG_POE_SPOTS = "PoeBigInfoData.FenceId";
export const BIG_POE_SOLD = "PoeBigInfoData.IsCompleted";

/** Whether the Big Poe of a spot was sold: its slot's sold mark. Null when the arrays can't be read, or when they
 *  account for fewer sold Poes than the Poe Collector's counter (100 a Poe) does: then the slots don't keep every sold
 *  Poe and only the count can be trusted. */
function bigPoeSold(spot: number, read: FlagReader): boolean | null {
  const spots = read.array?.(BIG_POE_SPOTS) ?? null;
  const sold = read.array?.(BIG_POE_SOLD) ?? null;
  if (!spots || !sold) return null;
  const slot = spots.indexOf(spot);
  if (slot >= 0 && sold[slot] > 0) return true;
  const soldSlots = spots.filter((s, i) => s > 0 && sold[i] > 0).length;
  const counter = read.flag("GhostShop_CouponNum");
  if (counter !== null && Math.floor(counter / 100) > soldSlots) return null;
  return false;
}

function requirement(r: Requirement, read: FlagReader): boolean | null {
  if ("flag" in r) {
    const v = read.flag(r.flag);
    return v === null ? null : v > 0;
  }
  if ("counterAtLeast" in r) {
    const v = read.flag(r.counterAtLeast.flag);
    return v === null ? null : v >= r.counterAtLeast.value;
  }
  if ("exp" in r) return read.exp(r.exp);
  if ("placement" in r) return read.placement(r.placement);
  if ("orElse" in r) {
    const first = requirement(r.orElse[0], read);
    return first !== null ? first : requirement(r.orElse[1], read);
  }
  if ("anyOf" in r) {
    let unknown = false;
    for (const one of r.anyOf) {
      const met = requirement(one, read);
      if (met === true) return true;
      if (met === null) unknown = true;
    }
    return unknown ? null : false;
  }
  if ("bigPoe" in r) return bigPoeSold(r.bigPoe, read);
  if ("line" in r) {
    const st = read.line ? read.line(r.line) : null;
    return st === null ? null : st === "done";
  }
  if ("flagOrPlacement" in r) {
    const v = read.flag(r.flagOrPlacement.flag);
    return v !== null ? v > 0 : read.placement(r.flagOrPlacement.id);
  }
  const now = read.enumValue(r.enumAtLeast.flag);
  const order = read.enumValues(r.enumAtLeast.flag);
  const want = order.indexOf(r.enumAtLeast.value);
  if (now === null || want < 0) return null;
  const at = order.indexOf(now);
  return at < 0 ? null : at >= want;
}

export function pinState(pin: Pin, read: FlagReader): PinState {
  let unknown = false;
  for (const r of pin.requires) {
    const met = requirement(r, read);
    if (met === false) return "open";
    if (met === null) unknown = true;
  }
  return unknown || pin.requires.length === 0 ? "unknown" : "done";
}

export function evaluateArea(spec: AreaSpec, read: FlagReader): AreaResult {
  const pins = spec.pins.map((pin) => {
    const state = pinState(pin, read);
    const r = pin.requires[0];
    const inner = r && "orElse" in r ? r.orElse[0] : r;
    const lineOf = inner && "anyOf" in inner ? inner.anyOf.find((x) => "line" in x) : inner;
    const line = lineOf && "line" in lineOf && read.line ? read.line(lineOf.line) : null;
    return line ? { pin, state, line } : { pin, state };
  });
  const types = new Map<string, TypeTally>();
  let done = 0;
  let unknown = 0;
  for (const { pin, state } of pins) {
    if (pin.mapLabel) continue;   // (a place's name on the map, an exit: no kind of thing to tally)
    const t = types.get(pin.type) ?? { type: pin.type, ...(pin.typeLabel ? { label: pin.typeLabel } : {}), done: 0, total: 0,
      ...(pin.info ? { info: true } : {}) };
    t.total++;
    if (pin.info) { types.set(pin.type, t); continue; }   // (to find, not to collect: no part of the completion)
    if (pin.uncounted) {   // (done or not, tallied by kind, but no part of the area's completion: an enemy)
      if (state === "done") t.done++;
      types.set(pin.type, t);
      continue;
    }
    if (state === "done") { t.done++; done++; }
    if (state === "unknown") unknown++;
    types.set(pin.type, t);
  }
  const total = pins.filter((p) => !p.pin.info && !p.pin.uncounted).length;
  return {
    id: spec.id,
    name: spec.name,
    draft: spec.draft ?? false,
    pins,
    done,
    unknown,
    total,
    percent: total ? Math.floor((done * 100) / total) : 0,
    byType: [...types.values()],
    key: pins.map((p) => p.state[0] + (p.line?.[0] ?? "")).join(""),
  };
}
