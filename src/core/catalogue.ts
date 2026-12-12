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
  lines.forEach((line, index) => {
    if (!PIN_KINDS.includes(line.kind)) return;
    if (!places.includes(line.place) && !places.includes(line.area)) return;
    const found = line.placements.flatMap((id) => byId.get(id) ?? []);
    const first = found.find((p) => p.position);
    const own = (key: string) => text(key) ?? undefined;
    const inside = line.placements.map(fallback).find(Boolean);   // (what the game says the chest holds: its drop)
    const label = own(line.id) ?? inside ?? own(`kind.${line.kind}`) ?? line.kind;
    // what it gives: the catalogue's word, else the game's own name for what is in it (a chest's drop)
    const reward = own(`${line.id}.reward`) ?? (inside && inside !== label ? inside : undefined);
    const maps = [...new Set(found.map((p) => p.map))];
    pins.push({
      id: line.id,
      type: line.kind,
      label,
      requires: [{ line: index }],
      ...(first ? { at: first.position, map: first.map, maps } : {}),
      ...(reward ? { reward } : {}),
      ...(own(`${line.id}.needs`) ? { needs: own(`${line.id}.needs`) } : {}),
      ...(own(`${line.id}.detail`) ? { detail: own(`${line.id}.detail`) } : {}),
      ...(own(`kind.${line.kind}`) ? { typeLabel: own(`kind.${line.kind}`) } : {}),
    });
  });
  return pins;
}
