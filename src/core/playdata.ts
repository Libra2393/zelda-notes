// My Play Data: the app's numbers worked out from the player's own save. The mod ships the flag NAMES each number is
// made of (data/names/: identifiers only, never values or the game's text) and the rules that combine them
// (data/playdata/); every value is read live from the save.

import type { FlagReader } from "./evaluate.ts";

/** How a number is made: the total of a family's counters, how many of a family are set, one counter, one of the
 *  game's BoolExp rules (1 or 0), how many of an item Link holds (items.held), or not yet: where the number lives in
 *  the save isn't known, and the screen says why. */
export type StatRule =
  | { sum: string } | { countSet: string } | { flag: string } | { exp: string } | { held: string } | { pending: string };

export interface StatSpec { id: string; label: string; section: string; rule: StatRule }
/** A medal: the stat it follows and its tiers' thresholds, Bronze, Silver, Gold, Master in order (null: a tier whose
 *  threshold isn't known). Without a stat or tiers it shows as not known yet. */
export interface MedalSpec { id: string; label: string; stat?: string; tiers?: (number | null)[] }
export interface PlayDataSpec { source: string; draft?: boolean; stats: StatSpec[]; medals: MedalSpec[] }

/** Flag families by id: the names each is made of. */
export type Families = Record<string, readonly string[]>;

export interface StatValue {
  spec: StatSpec;
  /** The number; null when none of its flags can be read (or its family is not shipped). */
  value: number | null;
  /** How many of its flags this build could not read: the number leaves them out, and the screen says so. */
  unreadable: number;
  /** Why it has no number, when it has none. */
  why?: string;
}

export const TIERS = ["Bronze", "Silver", "Gold", "Master"];

export interface MedalValue {
  spec: MedalSpec;
  value: number | null;
  /** How many tiers are reached (0: none yet); null when it can't be told (no value, or no thresholds known). */
  tier: number | null;
  /** The next tier's threshold, when known. */
  next: number | null;
}

export interface PlayData { stats: StatValue[]; medals: MedalValue[]; draft: boolean }

/** Reads give the frame back every this many flags: a family can be thousands of names. */
const CHUNK = 200;

async function family(names: readonly string[], read: FlagReader, pause: () => Promise<void>,
  each: (v: number) => void): Promise<number> {
  let unreadable = 0;
  for (let i = 0; i < names.length; i++) {
    const v = read.flag(names[i]);
    if (v === null) unreadable++;
    else each(v);
    if (i % CHUNK === CHUNK - 1) await pause();
  }
  return unreadable;
}

export async function evaluatePlayData(spec: PlayDataSpec, families: Families, read: FlagReader,
  pause: () => Promise<void>, held: (item: string) => number | null = () => null): Promise<PlayData> {
  const stats: StatValue[] = [];
  for (const st of spec.stats) {
    const r = st.rule;
    if ("pending" in r) {
      stats.push({ spec: st, value: null, unreadable: 0, why: r.pending });
      continue;
    }
    if ("held" in r) {
      let v: number | null = null;
      try { v = held(r.held); } catch { v = null; }
      stats.push({ spec: st, value: v, unreadable: v === null ? 1 : 0, ...(v === null ? { why: "not readable here" } : {}) });
      continue;
    }
    if ("flag" in r) {
      const v = read.flag(r.flag);
      stats.push({ spec: st, value: v, unreadable: v === null ? 1 : 0, ...(v === null ? { why: "not readable here" } : {}) });
      continue;
    }
    if ("exp" in r) {
      const v = read.exp(r.exp);
      stats.push({ spec: st, value: v === null ? null : v ? 1 : 0, unreadable: v === null ? 1 : 0 });
      continue;
    }
    const id = "sum" in r ? r.sum : r.countSet;
    const names = families[id];
    if (!names) {
      stats.push({ spec: st, value: null, unreadable: 0, why: `no name list "${id}" in the mod` });
      continue;
    }
    let total = 0;
    const unreadable = await family(names, read, pause, "sum" in r ? (v) => { total += v; } : (v) => { if (v > 0) total++; });
    const none = names.length > 0 && unreadable === names.length;
    stats.push({ spec: st, value: none ? null : total, unreadable, ...(none ? { why: "none of its flags can be read here" } : {}) });
  }
  const byId = new Map(stats.map((s) => [s.spec.id, s.value]));
  const medals = spec.medals.map((m): MedalValue => {
    const value = m.stat ? byId.get(m.stat) ?? null : null;
    if (value === null || !m.tiers?.length) return { spec: m, value, tier: null, next: null };
    let tier = 0;
    for (const t of m.tiers) {
      if (t === null) return { spec: m, value, tier: tier, next: null };   // past a threshold not known: as far as known
      if (value >= t) tier++;
      else return { spec: m, value, tier, next: t };
    }
    return { spec: m, value, tier, next: null };
  });
  return { stats, medals, draft: spec.draft ?? false };
}
