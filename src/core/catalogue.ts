// The area's pins from Longshot's Progress catalogue (longshot/progress): what there is to get in each area, named
// as the catalogue names it ("Mido's Chest, Top Left"), with what it gives and needs, and its state in the save as the
// game works it out once for every mod. The catalogue ships with Longshot: the mod holds no list of its own. Each
// line's placements are found among the placements the area's rules read, which give its place on the map; a line
// without one (a Big Poe, a fairy) is listed without a mark on the map.

import type { Pin, Requirement } from "./spec.ts";

/** A placement's id (16 hex digits, "0x" or not) in decimal, as the game's flags name a placement. */
function decimal(id: string): string {
  return BigInt(id.startsWith("0x") ? id : "0x" + id).toString();
}

/** One line of the catalogue, as catalogue() gives it (the fields this mod uses). */
export interface CatalogueLine {
  id: string;
  kind: string;
  area: string;
  place: string;
  placements: readonly string[];
}

/** A line's state in the save: done, can be got now, or not yet. */
export type LineState = "done" | "available" | "locked";

/** How the catalogue is read: longshot/progress in the game, a fake in tests. */
export interface CatalogueReader {
  /** Every line, in the catalogue's order (the order of the states); null when this Longshot has no catalogue. */
  lines(): Promise<readonly CatalogueLine[] | null>;
  /** A text of the catalogue by key, in the menu's language; null when it has none. */
  text(key: string): string | null;
  /** Each line's test (how a save tells it is done, as the catalogue writes it), in the lines' order; absent or null
   *  where this Longshot can't give them. */
  tests?(): Promise<readonly string[] | null>;
}

/** A line's test the mod can read itself from the save, when the game's states go quiet: `bool F 0` (the flag is set),
 *  or either of several (`bool A 0/bool B 0`). Anything else (enums, counters, keys, `not`) is left to the states. */
export function testRequirement(test: string | undefined): Requirement | null {
  if (!test) return null;
  const parts = test.split("/").map((t) => /^bool (\S+) 0$/.exec(t.trim()));
  if (!parts.length || parts.some((m) => !m || /^\d+$/.test(m[1]))) return null;
  const flags = parts.map((m) => ({ flag: m![1] }));
  return flags.length === 1 ? flags[0] : { anyOf: flags };
}

/** A placement's dungeon room (its params.DefaultDungeonRoomIndex), when it has a whole number for one. */
export function roomOf(p: { params?: Record<string, unknown> } | undefined): number | undefined {
  const v = p?.params?.DefaultDungeonRoomIndex;
  return typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : undefined;
}

/** The kinds of line that are pins: things to get at a place. Story steps, quests, trades and minigames are not. */
export const PIN_KINDS: readonly string[] = ["chest", "heart", "skulltula", "bean", "poe", "fairy"];

/** The Poe Collector's counter: 100 points for each Big Poe sold. This version of the game keeps a sold Poe there
 *  (with the quest step), not in the HyruleField_Defeat_BigPoe_NN flags the catalogue tests, which stay 0 on a save
 *  that sold all ten (Muse read it, Dec 12). So the n-th Big Poe of an area is also done once the counter reaches
 *  n x 100: which Poe was sold is not kept, only how many. */
export const POE_COUNTER = "GhostShop_CouponNum";

/** The catalogue's words for an age ("as an adult", "adult"; its needs.adult / needs.child, | between them), each
 *  with the name Mark reads them as: Adult Link, Child Link. */
export function linkWords(text: (key: string) => string | null): [string, string][] {
  const out: [string, string][] = [];
  for (const [key, who, english] of [["needs.adult", "Adult Link", "as an adult"], ["needs.child", "Child Link", "as a child"]]) {
    const words = (text(key) ?? english).split("|").map((w) => w.trim()).filter(Boolean);
    if (!words.includes(english)) words.push(english);
    // (the longest first: "as an adult" before "adult")
    for (const w of words.sort((a, b) => b.length - a.length)) out.push([w, who]);
  }
  return out;
}

function escape(w: string): string {
  return w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Every "as an adult" / "as a child" in a text as Mark asked: "Hookshot · as an adult" is "Hookshot - Adult Link",
 *  "(as a child)" is "(Child Link)", "as an adult: bombs" is "Adult Link: bombs", and in a sentence "read the note
 *  as an adult" is "read the note as Adult Link". */
export function linked(t: string | undefined, ages: readonly [string, string][]): string | undefined {
  if (!t) return t;
  let out = t;
  for (const [word, who] of ages) {
    const w = escape(word);
    const bare = !/^as /i.test(word);   // ("adult" alone: only where it stands as the era, never inside a sentence)
    out = out.replace(new RegExp(` · ${w}\\b`, "gi"), ` - ${who}`);
    out = out.replace(new RegExp(`\\(${w}\\)`, "gi"), `(${who})`);
    if (bare) continue;
    out = out.replace(new RegExp(`\\b${w}:`, "gi"), `${who}:`);
    out = out.replace(new RegExp(`\\b${w}\\b`, "gi"), `as ${who}`);
  }
  return out;
}

function capital(t: string): string {
  return t ? t[0].toUpperCase() + t.slice(1) : t;
}

/** Where a placement the rules read is: its map and its position there. */
export interface Placed {
  id: string;
  map: string;
  position?: [number, number, number];
  actor?: string;
  params?: Record<string, unknown>;
}

/** The actor the game's map screen shows a facility's icon at (a shop's door, a game's, a fairy's fountain), with the
 *  flag that opens its icon in its parameters. */
export const FACILITY = "MapIconFacilityAnchor";

// (words of a line's name that say nothing of which facility it is)
const PLAIN = new Set(["the", "and", "for", "from", "with", "your", "visit", "gift", "level", "first", "second", "third",
  "trade", "quest", "game", "games", "heart", "piece", "chest", "great", "fairy", "fairys"]);

/** The facility a line with no placement of its own is done at (a minigame's heart, a Great Fairy's gift), among the
 *  area's facility anchors: the one whose flag's name holds the most of the words of the line's name (a word, or it
 *  without its plural "s": "frogs" finds "Frog"); a Great Fairy's gift goes to the fountain's. None on no match, or on a
 *  tie: a guess is no place (a tie between two anchors is broken by the one on the line's own area's map). Worked out here from the names the game and the catalogue give, at run time. */
export function facilityOf(line: { id: string; kind: string; area?: string }, facilities: readonly Placed[]):
  Placed | null {
  // (two fountains, one name: Hyrule Castle's and Ganon's Castle's both "fairy fountain"; the line's own area's map
  //  breaks the tie, never makes a match alone)
  const ownMap = (f: Placed) => !!line.area && f.map.startsWith(line.area);
  const name = (line.id.split(".")[2] ?? "").toLowerCase();
  const words = name.split("_").filter((w) => w.length >= 4 && !PLAIN.has(w) && !/^\d+$/.test(w));
  const flagOf = (f: Placed) => String(f.params?.MapIconFacilityIsOpen ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
  let best: Placed | null = null, bestScore = 0, tie = false;
  for (const f of facilities) {
    const flag = flagOf(f);
    if (!flag) continue;
    let score = 0;
    for (const w of words) if (flag.includes(w) || (w.endsWith("s") && flag.includes(w.slice(0, -1)))) score++;
    if (line.kind === "fairy" && flag.includes("fairyfountain")) score += 2;
    if (score > 0 && ownMap(f)) score += 0.5;
    if (score > bestScore) { best = f; bestScore = score; tie = false; }
    else if (score === bestScore && score > 0 && best && flagOf(best) !== flag) tie = true;
  }
  return bestScore > 0 && !tie ? best : null;
}

/** The catalogue's lines for an area (its place keys, as the catalogue lists areas: `KokiriForest`, `LostWood`), as
 *  pins: in the catalogue's order, each requiring its own line's state. A line whose placement the rules read takes
 *  that placement's position and every map it was found on; `fallback` names a line the catalogue has no text for
 *  (a placement's own label from the rules). */
export function cataloguePins(lines: readonly CatalogueLine[], places: readonly string[],
  placed: readonly Placed[], text: (key: string) => string | null,
  fallback: (placementId: string) => string | undefined = () => undefined,
  tests?: readonly string[]): Pin[] {
  const byId = new Map<string, Placed[]>();
  for (const p of placed) {
    const all = byId.get(p.id);
    if (all) all.push(p);
    else byId.set(p.id, [p]);
  }
  const pins: Pin[] = [];
  const facilities = placed.filter((p) => p.actor === FACILITY && p.position);
  let poes = 0;
  const ages = linkWords(text);
  lines.forEach((line, index) => {
    if (!PIN_KINDS.includes(line.kind)) return;
    if (!places.includes(line.place) && !places.includes(line.area)) return;
    let found = line.placements.flatMap((id) => byId.get(id) ?? []);
    // (none of its own: a facility's door, where the game's map screen shows that place's icon)
    if (!found.some((p) => p.position)) {
      const at = facilityOf(line, facilities);
      if (at) found = facilities.filter((f) => f.params?.MapIconFacilityIsOpen === at.params?.MapIconFacilityIsOpen);
    }
    const first = found.find((p) => p.position);
    const own = (key: string) => text(key) ?? undefined;
    const inside = line.placements.map(fallback).find(Boolean);   // (what the game says the chest holds: its drop)
    const label = linked(own(line.id) ?? inside ?? own(`kind.${line.kind}`) ?? line.kind, ages)!;
    // what it gives: the catalogue's word, else the game's own name for what is in it (a chest's drop)
    const rewardText = own(`${line.id}.reward`) ?? (inside && inside !== label ? inside : undefined);
    const reward = rewardText ? linked(capital(rewardText), ages) : undefined;
    const needs = linked(own(`${line.id}.needs`), ages);
    // the line's state as the game works it out; while it gives none (the channel can go quiet with no error, seen
    // after the mod reloads), what the save says of the line's own placements: a chest's flag or key, another
    // placement's key (a Gold Skulltula's either id)
    // (a line with no placement, a Great Fairy's gift: the flag its test reads, when that is a plain one)
    const ownState: Requirement | null = line.placements.length === 0 ? testRequirement(tests?.[index])
      : line.kind === "chest"
        ? { anyOf: line.placements.map((id) => ({ flagOrPlacement: { flag: `IsTreasureBoxOpen.${decimal(id)}`, id } })) }
        : { anyOf: line.placements.map((id) => ({ placement: id })) };
    const state: Requirement = ownState ? { orElse: [{ line: index }, ownState] } : { line: index };
    // (a Big Poe: its own spot's slot in the save's Big Poe arrays when they can be read, else the n-th by the count)
    const spot = line.kind === "poe" ? found.map((p) => p.params?.PoeBig_FenceID).find((v) => typeof v === "number" && v >= 1 && v <= 10) : undefined;
    let requires: Pin["requires"] = [state];
    if (line.kind === "poe") {
      const byCount: Requirement = { counterAtLeast: { flag: POE_COUNTER, value: ++poes * 100 } };
      requires = [{ anyOf: [{ line: index }, typeof spot === "number" ? { orElse: [{ bigPoe: spot }, byCount] } : byCount] }];
    }
    const maps = [...new Set(found.map((p) => p.map))];
    pins.push({
      id: line.id,
      type: line.kind,
      label,
      requires,
      placements: [...line.placements],
      ...(first ? { at: first.position, map: first.map, maps } : {}),
      ...(roomOf(first) !== undefined ? { room: roomOf(first) } : {}),
      ...(reward ? { reward } : {}),
      ...(needs ? { needs } : {}),
      ...(own(`${line.id}.detail`) ? { detail: linked(own(`${line.id}.detail`), ages) } : {}),
      ...(own(`kind.${line.kind}`) ? { typeLabel: own(`kind.${line.kind}`) } : {}),
    });
  });
  return pins;
}
