// A rule spec resolved against the player's own game: its pins found with read.placements, named with the game's own
// texts in the player's language, keyed by the placement ids the save keeps. Nothing of the game's is shipped: the
// rules name actors and parameter keys, and every id and word comes from the player's files at run time.

import { read } from "longshot/content";
import type { AreaSpec, Pin, PinGroup, RuleSpec } from "./spec.ts";

/** How the resolver reads the game: longshot/content's read in the game (gameContent), a fake of its own in tests. */
export interface ContentReader {
  placements(map: string): Promise<unknown>;
  actorName(actor: string): Promise<string | null>;
  text(file: string, label: string): Promise<string | null>;
  mapName(map: string): Promise<string | null>;
  /** A row of one of the game's tables (ActorInfo, GameActorInfo...), for the dev log's look at an unnamed drop. */
  row(table: string, key: string): Promise<unknown>;
}

export const gameContent: ContentReader = {
  placements: (map) => read.placements(map),
  actorName: (actor) => read.actorName(actor),
  text: (file, label) => read.text(file, label),
  mapName: (map) => read.mapName(map),
  row: (table, key) => read.row(table, key),
};

interface Placement {
  id: string;
  map: string;
  actor: string;
  name?: string;
  params?: Record<string, unknown>;
}

async function name(p: Placement, g: PinGroup, read: ContentReader): Promise<string | null> {
  const l = g.label;
  if (!l) return null;
  if ("dropOf" in l) {
    const drop = p.params?.[l.dropOf];
    if (typeof drop !== "string" || !drop) return null;
    // A chest's contents are often an actor of its own with no name (TBox_Rupee_Purple): the game's ActorInfo row
    // names the item actor it stands for (Obj_Rupee_Purple), whose name the game has.
    const own = await read.actorName(drop);
    if (own !== null) return own;
    const row = await read.row("ActorInfo", drop).catch(() => null);
    const item = row && typeof row === "object" ? (row as Record<string, unknown>).ActorName : null;
    return typeof item === "string" && item && item !== drop ? read.actorName(item) : null;
  }
  if ("actor" in l) return read.actorName(p.actor);
  return p.name ? read.text(l.message, p.name) : null;
}

/** A placement's parameter by its key, or by the end of its key: the game prefixes some with the actor's name
 *  (Enemy_Skulltula_Gold_IsMagicBeanSoil), so a rule may say IsMagicBeanSoil. */
function param(p: Placement, key: string): unknown {
  const all = p.params ?? {};
  if (key in all) return all[key];
  const end = `_${key}`;
  for (const k of Object.keys(all)) if (k.endsWith(end)) return all[k];
  return undefined;
}

/** A parameter that is on: true, or a number or text of it (the game's data keeps some flags as 1/0). */
function isSet(v: unknown): boolean {
  return v === true || v === 1 || v === "true";
}

function withNotes(label: string, p: Placement, g: PinGroup): string {
  const words: string[] = [];
  for (const [key, word] of Object.entries(g.notes?.params ?? {})) if (isSet(param(p, key))) words.push(word);
  if (g.notes?.era) {
    if (p.map.endsWith("_Child")) words.push("child");
    else if (p.map.endsWith("_Adult")) words.push("adult");
  }
  return words.length ? `${label} (${words.join(", ")})` : label;
}

/** The area's pins from the player's game. A map the game does not have is left out; a group that finds nothing
 *  gives no pins (the source note says what was expected). */
export async function resolveArea(spec: RuleSpec, read: ContentReader = gameContent,
  debug?: (line: string) => void): Promise<AreaSpec> {
  const placed: Placement[] = [];
  for (const map of spec.maps) {
    const got = (await read.placements(map)) as Omit<Placement, "map">[] | null;
    if (got) for (const p of got) placed.push({ ...p, map });
    if (debug) debug(`${spec.id} ${map}: ${got ? got.length : "no such map"} placements${got?.length ? `, e.g. ${JSON.stringify(got[0])}` : ""}`);
  }
  const pins: Pin[] = [];
  const seen = new Set<string>();
  const looked = new Set<string>();
  for (const g of spec.groups) {
    let n = 0;
    for (const p of placed) {
      if (g.select.actor && p.actor !== g.select.actor) continue;
      if (g.select.actorPrefix && !p.actor.startsWith(g.select.actorPrefix)) continue;
      if (g.select.param && !(p.params && g.select.param in p.params)) continue;
      if (seen.has(p.id)) continue;
      seen.add(p.id);
      n++;
      // a name the game can't give (no text archive for the language, a broken row) leaves the type's own label: a
      // label never costs the area its pins
      let named: string | null = null;
      try { named = await name(p, g, read); } catch (e) { if (debug) debug(`${spec.id} ${g.type}: no label for ${p.id}: ${String(e)}`); }
      if (debug && n === 1)   // what the game gave for this group's first pin, as it gave it (dev runs only)
        debug(`${spec.id} ${g.type}: ${p.actor} name=${p.name ?? "-"} params=${JSON.stringify(p.params ?? {})} -> label ${JSON.stringify(named)}`);
      if (debug && named === null && g.label && "dropOf" in g.label) {
        const drop = p.params?.[g.label.dropOf];
        if (typeof drop === "string" && !looked.has(drop)) {   // what the game's tables say of an unnamed drop, once each
          looked.add(drop);
          for (const t of ["ActorInfo", "GameActorInfo", "PouchActorInfo"]) {
            let row: unknown;
            try { row = await read.row(t, drop); } catch (e) { row = `(${String(e)})`; }
            debug(`${spec.id} drop ${drop} ${t}: ${JSON.stringify(row)?.slice(0, 700)}`);
          }
        }
      }
      const label = withNotes(named ?? `${g.type} ${n}`, p, g);
      pins.push({
        id: p.id,
        type: g.type,
        label,
        requires: "placement" in g.done ? [{ placement: p.id }] : [],
        ...("unreadable" in g.done ? { why: g.done.unreadable } : {}),
      });
    }
  }
  const place = spec.maps.length ? await read.mapName(spec.maps[0]).catch(() => null) : null;
  return { id: spec.id, order: spec.order, maps: spec.maps, name: place ?? spec.name, source: spec.source, draft: spec.draft, pins };
}
