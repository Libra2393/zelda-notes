// The areas the Map knows: every spec in data/areas/ (a new area is a new file), each read from the player's game the
// first time it is shown, kept for the rest of the run.

import { list } from "longshot/files";
import log from "longshot/log";
import { isRuleSpec, type AreaSpec, type ShippedSpec } from "./spec.ts";
import { nextFrame, resolveArea, gameContent } from "./resolve.ts";
import { gameCatalogue } from "./progressGame.ts";
import { AREA_FILES } from "./areaIndex.ts";

/** Every area spec the mod ships (areaIndex.ts), in the Map's order. A file that is not a spec is logged and left
 *  out. In the mod's own runtime, a file of data/areas/ the index lacks is told in the log (in the test mode's
 *  runner, which can't list the folder, nothing is). */
export async function loadAreas(): Promise<ShippedSpec[]> {
  try {
    const missing = list("data/areas").filter((p) => p.endsWith(".json") && !(p in AREA_FILES));
    for (const path of missing) log.warn(`${path}: not in src/core/areaIndex.ts, so the Map leaves it out`);
  } catch { /* (the test mode's runner: no folder to list) */ }
  const out: ShippedSpec[] = [];
  for (const [path, value] of Object.entries(AREA_FILES)) {
    const spec = value as ShippedSpec;
    if (spec && typeof spec.id === "string") out.push(spec);
    else log.warn(`${path}: no area spec (no id)`);
  }
  return out.sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9) || a.name.localeCompare(b.name));
}

/** The area whose maps include the map Link is in (state().map), or -1. */
export function areaOfMap(areas: readonly ShippedSpec[], map: string | null | undefined): number {
  if (!map) return -1;
  return areas.findIndex((a) => a.maps?.includes(map));
}

export interface Shown { area: AreaSpec; loading: boolean; failed?: string }

const read = new Map<string, AreaSpec>();
const asked = new Set<string>();
const failed = new Map<string, string>();

/** Areas that failed to read are tried again: called as the Map opens, never every frame. */
export function retryFailed(): void {
  for (const id of failed.keys()) asked.delete(id);
  failed.clear();
}
const listeners = new Set<() => void>();
let queue: Promise<void> = Promise.resolve();
let version = 0;

function changed(): void {
  version++;
  for (const f of listeners) f();
}

/** The store the Map's screens draw from (useSyncExternalStore): it changes when an area finishes reading. */
export const areaStore = {
  subscribe(notify: () => void): () => void {
    listeners.add(notify);
    return () => listeners.delete(notify);
  },
  version: (): number => version,
};

/** An area as it can be shown now: read already, or its placeholder while it is read (the read starts here). */
export function shown(spec: ShippedSpec, debug?: (line: string) => void): Shown {
  if (!isRuleSpec(spec)) return { area: spec, loading: false };
  const done = read.get(spec.id);
  if (done) return { area: done, loading: false };
  if (!asked.has(spec.id)) {
    asked.add(spec.id);
    // one area read at a time: the list asks for all of them at once
    queue = queue.then(() => resolveArea(spec, gameContent, debug, nextFrame, gameCatalogue).then(
      (a) => { read.set(spec.id, a); log.info(`${a.name}: ${a.pins.length} pins read from the game`); changed(); },
      (e) => { failed.set(spec.id, String(e)); log.warn(`could not read ${spec.id} from the game: ${String(e)}`); changed(); },
    ));
  }
  return {
    area: { id: spec.id, order: spec.order, maps: spec.maps, name: spec.name, source: spec.source, draft: spec.draft, pins: [] },
    loading: asked.has(spec.id) && !failed.has(spec.id),
    failed: failed.get(spec.id),
  };
}
