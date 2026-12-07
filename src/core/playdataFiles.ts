// The Play Data files the mod ships: the stat rules (data/playdata/my-play-data.json) and the flag-name families
// (data/names/*.json), read once.

import { exists, json, list } from "longshot/files";
import log from "longshot/log";
import type { Families, PlayDataSpec } from "./playdata.ts";

export interface PlayDataFiles { spec: PlayDataSpec | null; families: Families }

export async function loadPlayData(): Promise<PlayDataFiles> {
  const families: Families = {};
  // (no exists() gate: it answers for files, not folders, and a false there skipped every list without a word)
  let paths: readonly string[] = [];
  try { paths = list("data/names").filter((p) => p.endsWith(".json")); } catch (e) { log.warn(`data/names: ${String(e)}`); }
  for (const path of paths) {
    try {
      const f = (await json(path)) as { family?: unknown; names?: unknown };
      if (typeof f.family === "string" && Array.isArray(f.names)) families[f.family] = f.names.filter((n): n is string => typeof n === "string");
      else log.warn(`${path}: no family and names`);
    } catch (e) {
      log.warn(`${path}: ${String(e)}`);
    }
  }
  let spec: PlayDataSpec | null = null;
  const path = "data/playdata/my-play-data.json";
  if (exists(path)) {
    try { spec = (await json(path)) as PlayDataSpec; } catch (e) { log.warn(`${path}: ${String(e)}`); }
  }
  return { spec, families };
}
