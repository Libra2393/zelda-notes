// The area's pins from Longshot's Progress catalogue (longshot/progress): what there is to get in each area, named
// as the catalogue names it ("Mido's Chest, Top Left"), with what it gives and needs, and its state in the save as the
// game works it out once for every mod. The catalogue ships with Longshot: the mod holds no list of its own. Each
// line's placements are found among the placements the area's rules read, which give its place on the map; a line
// without one (a Big Poe, a fairy) is listed without a mark on the map.

import type { Pin } from "./spec.ts";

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
}

/** The catalogue's lines for an area (its place keys, as the catalogue lists areas: `KokiriForest`, `LostWood`), as
 *  pins: in the catalogue's order, each requiring its own line's state. A line whose placement the rules read takes
 *  that placement's position and every map it was found on; `fallback` names a line the catalogue has no text for
 *  (a placement's own label from the rules). */
export function cataloguePins(lines: readonly CatalogueLine[], places: readonly string[],
  placed: readonly Placed[], text: (key: string) => string | null,
  fallback: (placementId: string) => string | undefined = () => undefined): Pin[] {
  const byId = new Map<string, Placed[]>();
  for (const p of placed) {
    const all = byId.get(p.id);
    if (all) all.push(p);
    else byId.set(p.id, [p]);
  }
  const pins: Pin[] = [];
  let poes = 0;
  const ages = linkWords(text);
  lines.forEach((line, index) => {
    if (!PIN_KINDS.includes(line.kind)) return;
    if (!places.includes(line.place) && !places.includes(line.area)) return;
    const found = line.placements.flatMap((id) => byId.get(id) ?? []);
    const first = found.find((p) => p.position);
    const own = (key: string) => text(key) ?? undefined;
    const inside = line.placements.map(fallback).find(Boolean);   // (what the game says the chest holds: its drop)
    const label = linked(own(line.id) ?? inside ?? own(`kind.${line.kind}`) ?? line.kind, ages)!;
    // what it gives: the catalogue's word, else the game's own name for what is in it (a chest's drop)
    const rewardText = own(`${line.id}.reward`) ?? (inside && inside !== label ? inside : undefined);
    const reward = rewardText ? linked(capital(rewardText), ages) : undefined;
    const needs = linked(own(`${line.id}.needs`), ages);
    const requires: Pin["requires"] = line.kind === "poe"
      ? [{ anyOf: [{ line: index }, { counterAtLeast: { flag: POE_COUNTER, value: ++poes * 100 } }] }]
      : [{ line: index }];
    const maps = [...new Set(found.map((p) => p.map))];
    pins.push({
      id: line.id,
      type: line.kind,
      label,
      requires,
      placements: [...line.placements],
      ...(first ? { at: first.position, map: first.map, maps } : {}),
      ...(reward ? { reward } : {}),
      ...(needs ? { needs } : {}),
      ...(own(`${line.id}.detail`) ? { detail: linked(own(`${line.id}.detail`), ages) } : {}),
      ...(own(`kind.${line.kind}`) ? { typeLabel: own(`kind.${line.kind}`) } : {}),
    });
  });
  return pins;
}
