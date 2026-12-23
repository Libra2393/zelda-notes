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

export interface Shown { area: AreaSpec; loading: boolean; failed?: string; quick?: boolean }

const read = new Map<string, AreaSpec>();
const asked = new Set<string>();
const failed = new Map<string, string>();
const quickRead = new Map<string, AreaSpec>();
const quickAsked = new Set<string>();

/** Areas that failed to read are tried again: called as the Map opens, never every frame. */
export function retryFailed(): void {
  for (const id of failed.keys()) asked.delete(id);
  failed.clear();
}
const listeners = new Set<() => void>();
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

// The reads, one at a time (each spreads itself over frames): the area opened first, then every area's quick read for
// the list's percentages, then the rest of each area (its map's pins) in the background, so an area opens at once
// later. An area opened while its read waits moves to the front.
type Job = { id: string; run: () => Promise<void> };
const urgent: Job[] = [], quick: Job[] = [], later: Job[] = [];
let running = false;
async function runJobs(): Promise<void> {
  if (running) return;
  running = true;
  try {
    for (;;) {
      const job = urgent.shift() ?? quick.shift() ?? later.shift();
      if (!job) break;
      await job.run();
    }
  } finally { running = false; }
}

function fullJob(spec: ShippedSpec & { groups: unknown }, debug?: (line: string) => void): Job {
  return { id: spec.id, run: () => resolveArea(spec as never, gameContent, debug, nextFrame, gameCatalogue).then(
    (a) => { read.set(spec.id, a); log.info(`${a.name}: ${a.pins.length} pins read from the game`); changed(); },
    (e) => { failed.set(spec.id, String(e)); log.warn(`could not read ${spec.id} from the game: ${String(e)}`); changed(); },
  ) };
}

/** An area as it can be shown now: read already, or its placeholder while it is read (the read starts here). `first`:
 *  the area is open, so its read goes before every other. */
export function shown(spec: ShippedSpec, debug?: (line: string) => void, first = false): Shown {
  if (!isRuleSpec(spec)) return { area: spec, loading: false };
  const done = read.get(spec.id);
  if (done) return { area: done, loading: false };
  if (!asked.has(spec.id)) {
    asked.add(spec.id);
    (first ? urgent : later).push(fullJob(spec, debug));
    void runJobs();
  } else if (first) {
    const i = later.findIndex((j) => j.id === spec.id);
    if (i >= 0) { urgent.push(...later.splice(i, 1)); void runJobs(); }
  }
  return {
    area: { id: spec.id, order: spec.order, maps: spec.maps, name: spec.name, source: spec.source, draft: spec.draft, pins: [] },
    loading: asked.has(spec.id) && !failed.has(spec.id),
    failed: failed.get(spec.id),
  };
}

/** An area for the list's percentage: the whole read when there is one, else its quick read, the catalogue's lines
 *  and the few kinds counted beside them (Fairy Thoughts, Scarecrow spots), none of the map's other pins (exits,
 *  enemies, places): the same completion, in a fraction of the reading. The whole read follows in the background. */
export function shownForList(spec: ShippedSpec, debug?: (line: string) => void): Shown {
  if (!isRuleSpec(spec)) return { area: spec, loading: false };
  const done = read.get(spec.id);
  if (done) return { area: done, loading: false };
  const q = quickRead.get(spec.id);
  if (!asked.has(spec.id)) shown(spec, debug);   // (the whole read, queued behind the quick ones)
  if (q) return { area: q, loading: false, quick: true, failed: failed.get(spec.id) };
  if (!quickAsked.has(spec.id)) {
    quickAsked.add(spec.id);
    const groups = spec.groups.filter((g) => g.besideCatalogue && !g.uncounted && !g.info && !g.mapLabel);
    quick.push({ id: spec.id, run: () => resolveArea({ ...spec, groups }, gameContent, undefined, nextFrame, gameCatalogue).then(
      (a) => { quickRead.set(spec.id, a); changed(); },
      () => { /* (the whole read will say why) */ },
    ) });
    void runJobs();
  }
  return shown(spec, debug);
}
