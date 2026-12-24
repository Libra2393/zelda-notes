// A rule spec resolved against the player's own game: its pins found with read.placements, named with the game's own
// texts in the player's language, keyed by the placement ids the save keeps. Nothing of the game's is shipped: the
// rules name actors and parameter keys, and every id and word comes from the player's files at run time.

import { read } from "longshot/content";
import { after } from "longshot/game";
import type { ActorMessage, AreaSpec, Pin, PinGroup, RuleSpec } from "./spec.ts";
import { cataloguePins, FACILITY, roomOf, type CatalogueReader } from "./catalogue.ts";
import { REDRAWS } from "./redraws.ts";
import { goodsOf, PLACE_KINDS, SHOP_KEEPERS, SHOP_KINDS } from "./places.ts";

/** How the resolver reads the game: longshot/content's read in the game (gameContent), a fake of its own in tests. */
export interface ContentReader {
  /** A map's placements, or only one actor's (the game filters them: a dungeon has thousands). */
  placements(map: string, actor?: string): Promise<unknown>;
  actorName(actor: string): Promise<string | null>;
  text(file: string, label: string): Promise<string | null>;
  mapName(map: string): Promise<string | null>;
  /** A row of one of the game's tables (ActorInfo, GameActorInfo...), for the dev log's look at an unnamed drop. */
  row(table: string, key: string): Promise<unknown>;
  /** An actor's component parameters (a shop keeper's "Shop": its goods), where the reader has them. */
  component?(actor: string, name: string): Promise<unknown>;
}

export const gameContent: ContentReader = {
  placements: (map, actor) => read.placements(map, actor ? { actor } : {}),
  actorName: (actor) => read.actorName(actor),
  text: (file, label) => read.text(file, label),
  mapName: (map) => read.mapName(map),
  component: (actor, name) => read.component(actor, name),
  row: (table, key) => read.row(table, key),
};

interface Placement {
  id: string;
  map: string;
  position?: [number, number, number];
  scale?: [number, number, number];
  rotation?: [number, number, number];
  actor: string;
  name?: string;
  params?: Record<string, unknown>;
  /** The placements it points to (an exit's anchor: its way out), by id. */
  links?: string[];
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
  if ("text" in l) return l.text;
  if ("placeKind" in l) {
    const t = param(p, l.placeKind);
    return typeof t === "number" ? PLACE_KINDS[t] ?? "Place" : "Place";
  }
  if ("placeOfParam" in l) {
    const given = param(p, l.placeOfParam);
    const key = typeof given === "string" ? g.mapLabel?.leadsTo?.[given] ?? given : given;
    return typeof key === "string" && key ? read.text("LocationMsg/Location.msbt", key) : null;
  }
  if ("messageOfName" in l) {
    const t = p.name ? await read.text(l.messageOfName, p.name) : null;
    return t ? shortName(t) : null;
  }
  if ("messageOfActor" in l) {
    const first = (await actorLines(p, l.messageOfActor, read))[0];
    return first ? shortName(first) : null;
  }
  return p.name ? read.text(l.message, p.name) : null;
}

/** A place's name in a placement's parameters: the first text of them that is a place of the game's place names, or
 *  a map's name (LonLonRanch, HyruleField_Child), read from the player's own game. */
async function placeIn(q: Placement, read: ContentReader): Promise<string | null> {
  for (const v of [...Object.values(q.params ?? {}), q.name]) {
    if (typeof v !== "string" || !v || v.length > 64) continue;
    const t = await placeNamed(v, read);
    if (t) return t;
  }
  return null;
}

/** What an exit's linked placements name (Hyrule Field's anchors to Lon Lon Ranch and Lake Hylia: their own Location
 *  is the field, their link's the place they lead to). */
async function linkedPlace(p: Placement, read: ContentReader, all: () => Promise<Placement[]>): Promise<string | null> {
  if (!p.links?.length) return null;
  const every = await all();
  for (const id of p.links) {
    const q = every.find((x) => x.id === id);
    const t = q ? await placeIn(q, read) : null;
    if (t) return t;
  }
  return null;
}

/** How near an arrival point must be to an exit's anchor to name it, in world units across and up. */
export const NEAR = { across: 15, up: 25 };

/** An arrival point's name, `<map>_From<place>`, its place's key (GerudoFortress, or one era's map: Fort_Adult). */
const FROM = /_From([A-Za-z0-9]+(?:_(?:Child|Adult))?)$/;

/** Where an anchor with no parameters and no links leads (the Lost Woods', the Haunted Wasteland's): the arrival
 *  point beside it, the game's StartPos named `<this map>_From<place>` (HountedWasteland_FromDesertColossus), where
 *  one comes in from that place: so a real way out. A loop of the Lost Woods sends one off to Kokiri Forest but has
 *  nobody arriving through it, no such point: not a way out, not drawn. The place is the name's end, as the game's
 *  place names have it (DesertColossus: "Evil Desert Colossus"), else a map of it. */
async function arrivalBeside(p: Placement, read: ContentReader, all: () => Promise<Placement[]>):
    Promise<{ place: string; at: [number, number, number] } | null> {
  if (!p.position) return null;
  const [x, y, z] = p.position;
  const near = (await all()).filter((q) => q.id !== p.id && q.position && q.name && FROM.test(q.name)
    && Math.abs(q.position[1] - y) <= NEAR.up && Math.hypot(q.position[0] - x, q.position[2] - z) <= NEAR.across)
    .sort((a, b) => Math.hypot(a.position![0] - x, a.position![2] - z) - Math.hypot(b.position![0] - x, b.position![2] - z));
  for (const q of near) {
    const key = FROM.exec(q.name!)![1];
    const t = await placeNamed(key, read);
    if (t) return { place: t, at: q.position! };
  }
  return null;
}

/** The way-out actor over an anchor (the game's FieldAndDungeonEntranceEventRequestActor, within NEAR): the map it
 *  sends one to in the anchor's map's era (NextBancParamNameChild / ...Adult), and whether it is a loop of the area's
 *  own: its FirstEventName ends in the map's own name (the Lost Woods' wrong turns, Dm_SY_BancChangeGo_LostWood,
 *  which warp one back to where one came from, so no fixed place: Mark), not a way out. */
async function wayOutBeside(p: Placement, read: ContentReader, all: () => Promise<Placement[]>):
    Promise<{ place: string | null; loop: boolean } | null> {
  if (!p.position) return null;
  const [x, y, z] = p.position;
  const gap = (q: Placement) => Math.hypot(q.position![0] - x, q.position![2] - z);
  const q = (await all()).filter((q) => q.id !== p.id && q.position && Math.abs(q.position[1] - y) <= NEAR.up
    && gap(q) <= NEAR.across && Object.keys(q.params ?? {}).some((k) => k.startsWith("NextBancParamName")))
    .sort((a, b) => gap(a) - gap(b))[0];
  if (!q) return null;
  const own = p.map.replace(/_(Child|Adult)$/, "");
  const first = q.params?.FirstEventName;
  if (typeof first === "string" && first.endsWith(`_${own}`)) return { place: null, loop: true };
  const era = /_(Child|Adult)$/.exec(p.map)?.[1];
  const keys = Object.keys(q.params!).filter((k) => k.startsWith("NextBancParamName"))
    .sort((a, b) => Number(!!era && b.endsWith(era)) - Number(!!era && a.endsWith(era)));
  for (const k of keys) {
    const v = q.params![k];
    const t = typeof v === "string" && v ? await placeNamed(v, read) : null;
    if (t) return { place: t, loop: false };
  }
  return { place: null, loop: false };
}

/** Where the app draws an exit, measured by us where neither of the game's sources stands at it (its map anchors and
 *  its way-out actors both stand inside the area): world X and Z, by area and the Location key the exit leads to (its
 *  own, or its link's). Each measured on Mark's captures of the app (handoffs/zelda-notes/app-maps/), registered to our
 *  own render of the same map picture (SIFT, a similarity: Hyrule Field 245 points at 0.3 px, Sacred Grove 59 at
 *  0.4 px), and that render to the world by the anchors it drew (Hyrule Field rms 2.0 u over 7). Our observation of
 *  where the app puts it, no table of the game's; the names still come from the game at run time. Kept short: an exit
 *  the game's data puts right stays the game's.
 *   HyruleField-adult.jpg px: Market (511.7, 785), KakarikoVillage (836.7, 781.7), ZoraRiver (846.7, 1003.3),
 *   KokiriForest (828.3, 1225), LakeHylia (361.7, 1380), LonLonRanch (421.7, 1038.3), GerudoValley (30, 1012: no
 *   chevron there in the captures, which end at the screen's edge: the canyon's mouth, where its path leaves the map);
 *   SacredGrove-adult.jpg px: ForestTemple (462, 540), LostWood (460, 1690). The child captures put them the same. */
//  A third number, where measured, is the app's arrow too: degrees clockwise from north, as a mapLabel's turn (where
//  the anchor's own IconRotate disagrees with the app).
export const APP_EXITS: Readonly<Record<string, readonly [number, number] | readonly [number, number, number]>> = {
  "HyruleField/Market": [8.5, -61.6],
  "HyruleField/KakarikoVillage": [305.0, -64.6],
  "HyruleField/ZoraRiver": [314.1, 137.6],
  "HyruleField/KokiriForest": [297.3, 339.9],
  "HyruleField/LakeHylia": [-128.5, 481.3],
  "HyruleField/LonLonRanch": [-73.7, 169.5],
  "HyruleField/GerudoValley": [-431.1, 145.5],
  "SacredGrove/ForestTemple": [-5.1, -156.9],
  "SacredGrove/LostWood": [-5.6, 121.3],
  // Dec 22: Muse's app-capture chevron pixels and arrows (handoffs/zelda-notes/places-live-2026-12-22/MEASUREMENTS.md),
  // each capture registered to our own dev screenshot of the same map art (SIFT, a similarity: 169 to 758 inliers at
  // 0.4 to 0.6 px), that screenshot to the world by its picture's box (fitted to 5 drawn pins, within 4.2 px) and the
  // map's frame. Kakariko's two eras agree within 0.6 u; Castle Town's Hyrule Field way within 0.2. Graveyard's
  // Kakariko way sits just off the picture's west edge in the app, so at the drawn map's west edge here.
  "KakarikoVillage/DeathMountainTrail": [-26.0, -75.0, 0],
  "KakarikoVillage/HyruleField": [-167.9, 46.4, 270],
  "KakarikoVillage/Graveyard": [65.5, 47.8, 90],
  "KokiriForest/HyruleField": [-187.1, -48.1, 270],
  "KokiriForest/LostWood": [-39.1, -106.9, 45],
  "HyruleCastleTown/HyruleCastle": [-6.3, -63.5, 0],
  "HyruleCastleTown/HyruleField": [-6.3, 95.5, 180],
  "Graveyard/KakarikoVillage": [-64.8, -6.1, 270],
  // Dec 24, the second batch the same way (228 to 724 inliers at 0.3 to 0.7 px; both eras agree within 0.2 u where both
  // were captured, the Crater's way down within 9 u, its mean here). Death Mountain Trail's captures still don't
  // register, and Kokiri's adult capture (a filters panel over it) disagrees with its child one, so neither is used.
  "DeathMountainCrater/FireTemple": [-3.0, -61.8, 0],
  "DeathMountainCrater/GoronCity": [-88.9, -38.6, 270],
  "DeathMountainCrater/DeathMountainTrail": [36.3, 87.3, 135],
  "ZoraDomain/ZoraRiver": [-21.0, -60.5, 0],
  "ZoraDomain/ZoraFountain": [120.8, 23.9, 90],
  "ZoraDomain/LakeHylia": [-13.1, 2.4, 270],
  "ZoraFountain/ZoraDomain": [-46.3, -30.6, 270],
  "ZoraRiver/KokiriForest": [162.6, -6.3, 180],
  "ZoraRiver/ZoraDomain": [201.5, -54.2, 90],
  "HyruleCastle/Market": [14.0, 22.8, 225],
};

/** The Location key an exit's link names (its LocationArea's): where it leads, for APP_EXITS. */
function linkedKey(p: Placement, every: readonly Placement[]): string | undefined {
  for (const id of p.links ?? []) {
    const q = every.find((x) => x.id === id);
    const v = q?.params?.Location;
    if (typeof v === "string" && v) return v;
  }
  return undefined;
}

/** The game's way-out actor: where a scene change is set off (the edge of the field, a dungeon's door). */
export const WAY_OUT_ACTOR = "FieldAndDungeonEntranceEventRequestActor";

/** How far from its anchor an exit's way-out actor may be, in world units across (Hyrule Field's anchors stand well
 *  inside the field, its ways out at the edge). */
export const WAY_OUT_NEAR = 160;

/** Where an exit really is: the way-out actor of its map that sends one to the place it is named for, the nearest
 *  within WAY_OUT_NEAR, or null (a way within one map, to a zone of it: Lake Hylia, Lon Lon Ranch). The game's map
 *  anchors stand inside the area, where its own map screen draws them; the app draws an exit at the way out. */
async function wayOutOf(p: Placement, name: string, read: ContentReader, ways: () => Promise<Placement[]>):
    Promise<[number, number, number] | null> {
  if (!p.position) return null;
  const [x, , z] = p.position;
  let best: [number, number, number] | null = null, gap = WAY_OUT_NEAR;
  for (const q of await ways()) {
    if (!q.position) continue;
    const d = Math.hypot(q.position[0] - x, q.position[2] - z);
    if (d > gap) continue;
    const keys = Object.keys(q.params ?? {}).filter((k) => k.startsWith("NextBancParamName"));
    for (const k of keys) {
      const v = q.params![k];
      if (typeof v === "string" && v && (await placeNamed(v, read)) === name) { best = q.position; gap = d; break; }
    }
  }
  return best;
}

/** Where one comes in beside an anchor, within NEAR: the nearest named StartPos (an arrival point:
 *  HountedWasteland_FromGerudoFortress, LostWood_Entrance), else the horse's (DestinationAnchor HorsePos), else any
 *  StartPos (an EntrancePos can stand outside, past the anchor: the Wasteland's east one); the arrow points from it
 *  out through the anchor. */
async function comingInBeside(p: Placement, all: () => Promise<Placement[]>): Promise<[number, number, number] | null> {
  if (!p.position) return null;
  const [x, y, z] = p.position;
  const gap = (q: Placement) => Math.hypot(q.position![0] - x, q.position![2] - z);
  const near = (await all()).filter((q) => q.position && Math.abs(q.position[1] - y) <= NEAR.up && gap(q) <= NEAR.across
    && gap(q) > 0.5).sort((a, b) => gap(a) - gap(b));
  const q = near.find((q) => q.actor === "StartPos" && q.name && q.name !== "EntrancePos")
    ?? near.find((q) => q.actor === "DestinationAnchor" && q.name === "HorsePos") ?? near.find((q) => q.actor === "StartPos");
  return q ? q.position! : null;
}

/** A place by its key (DesertColossus, GerudoFortress_Adult): the game's place names, else its map's name in either
 *  era. */
async function placeNamed(key: string, read: ContentReader): Promise<string | null> {
  const base = key.replace(/_(Child|Adult)$/, "");
  for (const k of [key, base]) { const t = await read.text("LocationMsg/Location.msbt", k).catch(() => null); if (t) return t; }
  for (const k of [key, `${base}_Child`, `${base}_Adult`, base]) { const t = await read.mapName(k).catch(() => null); if (t) return t; }
  return null;
}

/** An exit's arrow, in degrees clockwise from the map's north (up, -z): its IconRotate when the game gives one; else
 *  the way measured (from its arrival point out through the anchor, or from the middle of its map's pins), to the
 *  nearest quarter, an exit being at the edge of where one goes (the anchors' own
 *  turns don't say it: the Haunted Wasteland's two face opposite ways to the named exits elsewhere); else the
 *  anchor's turn, read as the game's IconRotates are (they match it for 42 of the 51 anchors that have both). Out in
 *  the map's way, clockwise: the game's IconRotate is counter-clockwise. */
export function exitTurn(given: unknown, rotation?: readonly number[], away?: readonly [number, number] | null): number {
  const deg = (r: number) => ((r % 360) + 360) % 360;
  // (the game's IconRotate turns the other way, counter-clockwise: Kokiri Forest's way to Hyrule Field, at its west
  //  edge, is 90; Kakariko's to the Graveyard, at its east, 270; its north way up the mountain 355)
  const n = Number(given);
  if (given !== undefined && given !== null && given !== "" && Number.isFinite(n)) return deg(360 - n);
  // (a way measured, not given: to the nearest quarter, as the app draws those (the Lost Woods' up, right and down))
  if (away && Math.hypot(away[0], away[1]) > 1e-6) return deg(Math.round(Math.atan2(away[0], -away[1]) * 2 / Math.PI) * 90);
  // (the anchor's +z turned by x, then y, then z, seen from above)
  const [a, b] = (rotation ?? [0, 0, 0]).map((v) => (v * Math.PI) / 180);
  const fx = Math.sin(b), fz = Math.cos(a) * Math.cos(b);   // (Rx·Ry·Rz·(0,0,1), its x and z: its turn about z leaves +z be)
  return Math.hypot(fx, fz) < 1e-6 ? 0 : deg(360 - (Math.atan2(fx, fz) * 180) / Math.PI);
}

/** From the middle of an exit's map's pins out to the exit, across (x, z); null with nothing to measure from. */
function awayFrom(p: Placement, inArea: readonly Placement[]): [number, number] | null {
  if (!p.position) return null;
  const others = inArea.filter((q) => q.map === p.map && q.position && q.id !== p.id);
  if (others.length < 3) return null;
  const mx = others.reduce((t, q) => t + q.position![0], 0) / others.length;
  const mz = others.reduce((t, q) => t + q.position![2], 0) / others.length;
  return [p.position[0] - mx, p.position[2] - mz];
}

/** A parameter that is off: false, or 0 or "false" (the game's data keeps some flags as 1/0). */
function isOff(v: unknown): boolean {
  return v === false || v === 0 || v === "false";
}

/** A list row's name from a long text: its first sentence, cut at a word past 48 characters. */
export function shortName(text: string): string {
  const one = text.replace(/\s+/g, " ").trim();
  const sentence = /^(.+?[.!?])(\s|$)/.exec(one)?.[1] ?? one;
  if (sentence.length <= 48) return sentence;
  const cut = sentence.slice(0, 48);
  const space = cut.lastIndexOf(" ");
  return (space > 24 ? cut.slice(0, space) : cut).replace(/[,;:]$/, "") + "…";
}

/** The lines of a message named after the placement's actor (see ActorMessage), in order, up to the first the game
 *  lacks; at most eight. */
async function actorLines(p: Placement, m: ActorMessage, read: ContentReader): Promise<string[]> {
  const base = p.actor.replace(m.from, m.to);
  const out: string[] = [];
  for (let i = 0; i < 8; i++) {
    const t = await read.text(m.file, `${base}_${String(i).padStart(2, "0")}`).catch(() => null);
    if (!t) break;
    out.push(t);
  }
  return out;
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

/** One of the game's zones (a LocationArea placement): its name, where it is and its volume. */
interface Zone {
  name: string;
  shape: number;
  at: [number, number, number];
  size: [number, number, number];
  turn: number;
}

/** The zones of the maps: LocationArea placements with a Location name and a volume. A Longshot whose read.placements
 *  gives no scale has none, and an area that needs one fails saying so. */
function zonesOf(placed: Placement[]): Zone[] {
  const out: Zone[] = [];
  for (const p of placed) {
    if (p.actor !== "LocationArea") continue;
    const name = p.params?.Location;
    if (typeof name !== "string" || !p.position || !p.scale) continue;
    const shape = typeof p.params?.RigidBodyShapeType === "number" ? p.params.RigidBodyShapeType : 1;
    // (read.placements gives a Rotate in degrees, as Longshot's #3796 does; the turn is kept in radians)
    out.push({ name, shape, at: p.position, size: p.scale, turn: ((p.rotation?.[1] ?? 0) * Math.PI) / 180 });
  }
  return out;
}

/** Whether a point is in a zone: shape 1 (the actor's default) a box whose scale is its half-size, turned about Y
 *  (radians); shape 3 a cylinder about Y of radius scale.x, its height not tested (the lake's: as a sphere or a short
 *  cylinder it misses the pins about the lake, as a column it holds them). Another shape: null, not known. */
function inZone(z: Zone, pos: [number, number, number], anyHeight = false): boolean | null {
  const dx = pos[0] - z.at[0], dy = pos[1] - z.at[1], dz = pos[2] - z.at[2];
  if (z.shape === 3) return dx * dx + dz * dz <= z.size[0] * z.size[0];
  if (z.shape !== 1) return null;
  const c = Math.cos(-z.turn), s = Math.sin(-z.turn);
  const lx = c * dx + s * dz, lz = -s * dx + c * dz;
  return Math.abs(lx) <= z.size[0] && (anyHeight || Math.abs(dy) <= z.size[1]) && Math.abs(lz) <= z.size[2];
}

/** The placements of the spec's zone (all of them when it has none). A zone it names that the game does not have, or
 *  of a shape not known, fails the area: an honest error, never pins from the wrong zone. */
function inSpecZone(spec: RuleSpec, placed: Placement[], anyHeight = false): Placement[] {
  if (!spec.zone) return placed;
  const zones = zonesOf(placed);
  const want = "in" in spec.zone ? [spec.zone.in] : spec.zone.notIn;
  // (every volume of the name, not the first: a place the game makes of several, each map's and more than one on a
  //  map, Lon Lon Ranch's corral among them)
  const named = want.map((n) => {
    const all = zones.filter((x) => x.name === n);
    if (!all.length) throw new Error(`no zone ${n} in ${spec.maps.join(", ")} (it needs a Longshot whose read.placements gives scale)`);
    for (const z of all) if (inZone(z, z.at) === null) throw new Error(`zone ${n} has a shape not known (${z.shape})`);
    return all;
  });
  return placed.filter((p) => {
    if (!p.position) return false;
    const hits = named.map((all) => all.some((z) => inZone(z, p.position!, anyHeight) === true));
    return "in" in spec.zone! ? hits[0] : !hits.some(Boolean);
  });
}

/** The area's pins from the player's game. A map the game does not have is left out; a group that finds nothing
 *  gives no pins (the source note says what was expected). */
/** A frame's pause: a script callback has a few milliseconds a frame, so a long loop gives the frame back now and then. */
export const nextFrame = (): Promise<void> => new Promise((done) => { after(0, done); });

/** The actors the spec's rules need, or null when one rule takes a prefix alone (then every placement is read). */
function actorsWanted(spec: RuleSpec): string[] | null {
  const out = new Set<string>();
  for (const g of spec.groups) {
    if (g.select.actor) out.add(g.select.actor);
    else if (g.select.actors) for (const a of g.select.actors) out.add(a);
    else return null;
    for (const a of g.coveredBy ?? []) out.add(a);
    for (const a of g.sellsFrom?.actors ?? []) out.add(a);
  }
  if (spec.zone) out.add("LocationArea");
  return [...out];
}

/** A placement's id (16 hex digits, "0x" or not) in decimal, as the game's flags name a placement. */
export function idDecimal(id: string): string {
  return BigInt(id.startsWith("0x") ? id : "0x" + id).toString();
}

export async function resolveArea(spec: RuleSpec, read: ContentReader = gameContent,
  debug?: (line: string) => void, pause: () => Promise<void> = nextFrame,
  catalogue?: CatalogueReader | null): Promise<AreaSpec> {
  const placed: Placement[] = [];
  // (with the catalogue, the facility anchors too: where a line with no placement of its own is done)
  const rules = actorsWanted(spec);
  const wanted = rules && spec.catalogue && catalogue ? [...rules, FACILITY] : rules;
  const existing: string[] = [];   // (the spec's maps the game has: Gerudo's Fortress has no child map)
  for (const map of spec.maps) {
    let found = 0;
    for (const actor of wanted ?? [undefined]) {
      const got = (await read.placements(map, actor)) as Omit<Placement, "map">[] | null;
      if (!got) continue;
      if (!existing.includes(map)) existing.push(map);
      found += got.length;
      for (let i = 0; i < got.length; i++) {
        placed.push({ ...got[i], map });
        if (i % 100 === 99) await pause();
      }
    }
    if (debug) debug(`${spec.id} ${map}: ${found} placements${wanted ? ` of ${wanted.length} actors` : " (every actor: a rule names none)"}`);
  }
  const inArea = inSpecZone(spec, placed);
  // the place's name as the game shows it: a zone's own (its Location's label in the game's place names, as
  // read.mapName finds a map's), else the map's
  const zoneName = spec.zone && "in" in spec.zone
    ? await read.text("LocationMsg/Location.msbt", spec.zone.in).catch(() => null)
    : null;
  const place = zoneName ?? (spec.maps.length ? await read.mapName(spec.maps[0]).catch(() => null) : null);
  // (an exit named after the area itself leads back into it: not a way out, not drawn. Its maps' names are its own only
  //  when the area is its maps: an area that is a zone of another's map (Lake Hylia, of Hyrule Field's) keeps the
  //  zone's name, so its way up to Hyrule Field, named by that map, is drawn; by its spec, not by whether the zone's
  //  name could be read)
  const selfNames = new Set<string>([spec.name, ...(place ? [place] : [])]);
  if (!(spec.zone && "in" in spec.zone)) for (const m of spec.maps) { const t = await read.mapName(m).catch(() => null); if (t) selfNames.add(t); }
  // (every placement of a map, read only when an exit has to follow its links)
  const everyOf = new Map<string, Promise<Placement[]>>();
  const every = (map: string) => () => {
    // (a whole field map is thousands of placements: copied a few hundred a frame)
    if (!everyOf.has(map)) everyOf.set(map, Promise.resolve(read.placements(map)).then(async (got) => {
      const all = (got as Omit<Placement, "map">[] | null) ?? [];
      const out: Placement[] = [];
      for (let i = 0; i < all.length; i++) { out.push({ ...all[i], map }); if (i % 300 === 299) await pause(); }
      return out;
    }, () => []));
    return everyOf.get(map)!;
  };
  // (a zone's ways in from outside it: an exit anchor just outside the zone whose link is the zone itself (Hyrule
  //  Field's anchor at Lon Lon Ranch's north gate, linked to LocationArea_LonLonRanch). The ranch has no anchor of its
  //  own, but the app draws its way out there: this one, at its own place, named by its own Location (Hyrule Field)
  //  and pointing as its IconRotate does, toward that Location. Kept only where the zone has no exit of that name of
  //  its own (the lake has one, f59412, beside the field's))
  //  (only the exit groups' own actors are looked at, each map's placements indexed once, and a pause every 100: a
  //  zone area's map is the whole field, thousands of placements, and a frame has 8 ms)
  const waysIn: Placement[] = [];
  if (spec.zone && "in" in spec.zone) {
    const zone = spec.zone.in;
    const exitActors = new Set(spec.groups.filter((g) => g.mapLabel).flatMap((g) => [
      ...(g.select.actor ? [g.select.actor] : []), ...(g.select.actors ?? [])]));
    const inside = new Set(inArea.map((p) => p.id + "@" + p.map));
    const byId = new Map<string, Map<string, Placement>>();
    let looked = 0;
    for (const p of placed) {
      if (++looked % 100 === 0) await pause();
      if (!p.links?.length || !exitActors.has(p.actor) || inside.has(p.id + "@" + p.map)) continue;
      if (!byId.has(p.map)) {
        const index = new Map<string, Placement>();
        let n = 0;
        for (const q of await every(p.map)()) { index.set(q.id, q); if (++n % 300 === 0) await pause(); }
        byId.set(p.map, index);
      }
      const index = byId.get(p.map)!;
      if (p.links.some((id) => { const q = index.get(id); return !!q && q.actor.startsWith("LocationArea") && q.params?.Location === zone; }))
        waysIn.push(p);
    }
  }
  const fromOutside = new Set<string>();
  // (each map's way-out actors, read by that actor alone: a few a map)
  const waysOf = new Map<string, Promise<Placement[]>>();
  const ways = (map: string) => () => {
    if (!waysOf.has(map)) waysOf.set(map, Promise.resolve(read.placements(map, WAY_OUT_ACTOR)).then(
      (got) => ((got as Omit<Placement, "map">[] | null) ?? []).map((q) => ({ ...q, map })), () => []));
    return waysOf.get(map)!;
  };
  const pins: Pin[] = [];
  const actorOf = new Map<string, string>();   // (a pin's actor, for one pin per actor)
  const nameOf = new Map<string, string>();    // (a pin's placement Name, for one pin per name)
  const spotOf = new Map<string, string>();    // (a pin's rounded spot, for one pin per place)
  const beside = new Set<string>();   // (pins of groups kept beside the catalogue: a Fairy Thought)
  const hiddenExits = new Set<string>();   // (exits the game hides on its own map, drawn as a guide would)
  const seen = new Set<string>();
  const dropsLooked = new Set<string>();
  for (const g of spec.groups) {
    let n = 0;
    let looked = 0;
    const before = pins.length;
    // (Hero's Chronicle's ids, by its rule: the n-th of the group's placements on a map, by id, smallest first)
    const shareOf = new Map<string, string>();
    for (const [map, names] of Object.entries(g.shareIds ?? {})) {
      const ids = inArea.filter((p) => p.map === map && (!g.select.actor || p.actor === g.select.actor)
        && (!g.select.actors || g.select.actors.includes(p.actor))).map((p) => p.id)
        .sort((a, b) => { const x = BigInt(`0x${a}`), y = BigInt(`0x${b}`); return x < y ? -1 : x > y ? 1 : 0; });
      if (debug && ids.length !== names.length) debug(`${spec.id} ${g.type}: ${ids.length} on ${map}, ${names.length} shared ids`);
      ids.forEach((id, i) => { if (names[i]) shareOf.set(id, names[i]); });
    }
    for (const p of g.mapLabel ? [...inArea, ...waysIn] : inArea) {
      if (g.mapLabel && waysIn.length && waysIn.includes(p)) fromOutside.add(p.id);
      if (++looked % 100 === 0) await pause();
      if (g.select.actor && p.actor !== g.select.actor) continue;
      if (g.select.actors && !g.select.actors.includes(p.actor)) continue;
      if (g.select.actorPrefix && !p.actor.startsWith(g.select.actorPrefix)) continue;
      if (g.select.param && !(p.params && g.select.param in p.params)) continue;
      if (g.select.unnamed && p.name) continue;
      if (g.select.name && p.name !== g.select.name) continue;
      if (g.select.paramIs && param(p, g.select.paramIs.key) !== g.select.paramIs.value) continue;
      // (an exit the game keeps off its map: IsVisible false)
      // (an exit the game keeps off its own map, IsVisible false: drawn all the same when it names where it goes, as a
      //  field guide lists every way out (Mark, Dec 22: Zora River's dive to the Lost Woods); one naming nowhere, or
      //  the same way out as one the map draws, still isn't)
      const hidden = !!g.mapLabel && isOff(param(p, "IsVisible"));
      if (hidden && typeof param(p, "Location") !== "string") {
        if (debug) debug(`${spec.id} ${g.type}: ${p.id} not drawn: IsVisible false, and it names no place`);
        continue;
      }
      if (hidden && g.mapLabel?.hiddenNotTo?.includes(String(param(p, "Location")))) {
        if (debug) debug(`${spec.id} ${g.type}: ${p.id} not drawn: hidden, to ${String(param(p, "Location"))}, which this area's spec leaves out`);
        continue;
      }
      if (hidden) hiddenExits.add(p.id);
      // (found again on another era's map, or the same actor again in a group of one pin per actor: the same pin,
      //  there too)
      const spot = p.position ? `${Math.round(p.position[0])},${Math.round(p.position[2])}` : null;
      const key = g.onePerActor ? `${g.type}:${p.actor}` : g.onePerName && p.name ? `${g.type}#${p.name}`
        : g.onePerPlace && spot ? `${g.type}@${spot}` : p.id;
      // (a group of one thing, a song at a chest, takes its placement even when another group has it as a pin)
      if (seen.has(key) && !g.one) {
        const again = pins.find((q) => (g.onePerActor ? q.type === g.type && actorOf.get(q.id) === p.actor
          : g.onePerName && p.name ? q.type === g.type && nameOf.get(q.id) === p.name
          : g.onePerPlace && spot ? q.type === g.type && spotOf.get(q.id) === spot : q.id === p.id));
        if (again?.maps && !again.maps.includes(p.map)) again.maps.push(p.map);
        continue;
      }
      seen.add(key);
      actorOf.set(p.id, p.actor);
      if (p.name) nameOf.set(p.id, p.name);
      if (spot) spotOf.set(p.id, spot);
      n++;
      // a name the game can't give (no text archive for the language, a broken row) leaves the type's own label: a
      // label never costs the area its pins
      let named: string | null = null;
      try { named = await name(p, g, read); } catch (e) { if (debug) debug(`${spec.id} ${g.type}: no label for ${p.id}: ${String(e)}`); }
      let arrival: [number, number, number] | null = null;   // (an exit's arrival point: its arrow's way)
      let reversed = false;   // (named by its link over its own Location: its IconRotate faces that Location, back in)
      if (g.mapLabel) {
        // an exit is the place it leads to: its Location, unless that is the area itself and its links name another
        // (Hyrule Field's to Lon Lon Ranch); else its links'; else, an anchor with neither (the Lost Woods', the
        // Haunted Wasteland's), the nearest way out beside it. One with no name, or that leads back into the area (a
        // loop of the Lost Woods), is not drawn: never a bare "exit 3" on the map
        if (named === null || selfNames.has(named)) {
          const linked = await linkedPlace(p, read, every(p.map)).catch(() => null);
          if (linked !== null) {
            // (an anchor's IconRotate points to its own Location: Hyrule Field's anchor at the Lake Hylia path, its
            //  Location the field, 325, back up into it; the lake side's own anchor, 150, down the path. Named for
            //  where its link leads, it points the other way)
            reversed = named !== null && selfNames.has(named);
            named = linked;
          }
        }
        let by = named === null ? "" : "own";
        // (a bare anchor, nothing named of its own: the way-out actor over it, else its arrival point; never in an
        //  area whose spec says the app draws only exits that name themselves: Gerudo Training Ground's)
        const bare = named === null && !p.links?.length && !Object.keys(p.params ?? {}).some((k) => k === "Location");
        if (bare && !g.mapLabel.ownOnly) {
          const w = await wayOutBeside(p, read, every(p.map)).catch(() => null);
          if (w?.loop) by = "loop";
          else {
            if (w?.place) { named = w.place; by = "way out"; }
            else {
              const a = await arrivalBeside(p, read, every(p.map)).catch(() => null);
              if (a) { named = a.place; arrival = a.at; by = "arrival"; }
            }
            if (named !== null && !arrival) arrival = await comingInBeside(p, every(p.map)).catch(() => null);
          }
        }
        if (bare && g.mapLabel.ownOnly) by = "own names only";
        if (debug) {   // (every exit, as the game has it, and what is beside a nameless one: dev runs only)
          const all = await every(p.map)();
          const linked = p.links?.length ? all.filter((q) => p.links!.includes(q.id))
            .map((q) => `${q.actor}${q.name ? `/${q.name}` : ""} ${JSON.stringify(q.params ?? {}).slice(0, 300)}`) : [];
          const gap = (q: Placement) => Math.hypot(q.position![0] - p.position![0], q.position![2] - p.position![2]);
          const beside = by === "own" || !p.position ? [] : all.filter((q) => q.id !== p.id && q.position
            && !q.actor.startsWith("Land_") && gap(q) <= 2 * NEAR.across).sort((a, b) => gap(a) - gap(b))
            .slice(0, 12).map((q) => `${q.actor}${q.name ? `/${q.name}` : ""}@${q.position!.map((v) => v.toFixed(1)).join(",")} ${JSON.stringify(q.params ?? {}).slice(0, 160)}`);
          debug(`${spec.id} exit ${p.map} ${p.id} at ${JSON.stringify(p.position ?? null)} rot ${JSON.stringify(p.rotation ?? null)} params=${JSON.stringify(p.params ?? {})} links=[${linked.join("; ")}] beside=[${beside.join("; ")}] -> ${JSON.stringify(named)}${by ? ` (${by})` : ""}`);
        }
        if (named === null || by === "loop" || selfNames.has(named)) continue;
      }
      if (debug && n === 1)   // what the game gave for this group's first pin, as it gave it (dev runs only)
        debug(`${spec.id} ${g.type}: ${p.actor} name=${p.name ?? "-"} params=${JSON.stringify(p.params ?? {})} -> label ${JSON.stringify(named)}`);
      if (debug && named === null && g.label && "dropOf" in g.label) {
        const drop = p.params?.[g.label.dropOf];
        if (typeof drop === "string" && !dropsLooked.has(drop)) {   // what the game's tables say of an unnamed drop, once each
          dropsLooked.add(drop);
          for (const t of ["ActorInfo", "GameActorInfo", "PouchActorInfo"]) {
            let row: unknown;
            try { row = await read.row(t, drop); } catch (e) { row = `(${String(e)})`; }
            debug(`${spec.id} drop ${drop} ${t}: ${JSON.stringify(row)?.slice(0, 700)}`);
          }
        }
      }
      const label = withNotes(named ?? `${g.type} ${n}`, p, g);
      // (a cover over the spot, within a step across: a grotto under a rock or a storm cover)
      const covered = g.coveredBy?.length && p.position && inArea.some((c) => g.coveredBy!.includes(c.actor) && c.position
        && Math.hypot(c.position[0] - p.position![0], c.position[2] - p.position![2]) < 1.5);
      // (what a scrub sells: its item actors, by the game's names)
      let sold = "";
      if (g.sells?.length) {
        const names: string[] = [];
        for (const key of g.sells) {
          const item = param(p, key);
          if (typeof item !== "string" || !item) continue;
          const n = await read.actorName(item).catch(() => null);
          if (n && !names.includes(n)) names.push(n);
        }
        if (names.length) sold = `Sells: ${names.join(", ")}`;
      }
      // (what the shop's keeper beside it sells: its Shop component's goods, by the game's names)
      const shopKind = g.sellsFrom?.onlyKinds ? param(p, g.sellsFrom.onlyKinds) : undefined;
      if (g.sellsFrom && p.position && read.component
        && (!g.sellsFrom.onlyKinds || (typeof shopKind === "number" && SHOP_KINDS.includes(shopKind)))) {
        // (the keeper: the one its own flag names (HaveTalked.Npc_Kokiri_001_Shop_Child), else its kind's, else the
        //  nearest on the map; a keeper inside, on an interior map the area doesn't read, is still read by name)
        const open = g.done && "flagOfParam" in g.done ? param(p, g.done.flagOfParam) : undefined;
        const byFlag = typeof open === "string" ? /Npc_[A-Za-z0-9]+_[0-9]+_Shop_(?:Child|Adult)/.exec(open)?.[0] : undefined;
        const byKind = typeof shopKind === "number" ? SHOP_KEEPERS[shopKind] : undefined;
        const named = byFlag ?? byKind;
        let best: Placement | null = named ? { id: "", map: p.map, actor: named, position: p.position } : null;
        let gap = named ? 0 : g.sellsFrom.near;
        if (!named) {
          for (const q of placed) {
            if (q.map !== p.map || !q.position || !g.sellsFrom.actors.includes(q.actor)) continue;
            const d = Math.hypot(q.position[0] - p.position[0], q.position[2] - p.position[2]);
            if (d <= gap) { best = q; gap = d; }
          }
        }
        if (best) {
          const shop = await read.component(best.actor, "Shop").catch(() => null);
          const names: string[] = [];
          for (const item of goodsOf(shop)) {
            const n = await read.actorName(item).catch(() => null);
            if (n && !names.includes(n)) names.push(n);
          }
          if (names.length) sold = `Sells: ${names.join(", ")}`;
          // (a keeper who buys what's in your bottles, the Poe Collector: his list is bottles, not goods)
          else if (shop && typeof shop === "object" && (shop as Record<string, unknown>).IsBottleShop === true)
            sold = "Buys what you bring in bottles";
          if (debug) debug(`${spec.id} ${g.type} ${p.id}: keeper ${best.actor} at ${gap.toFixed(1)}, ${names.length} goods`);
        }
      }
      const given = g.mapLabel?.turn ? param(p, g.mapLabel.turn) : undefined;
      const turnRaw = g.mapLabel ? exitTurn(given, p.rotation,
        arrival && p.position ? [p.position[0] - arrival[0], p.position[2] - arrival[2]] : awayFrom(p, inArea))
        + (reversed && given !== undefined ? 180 : 0) : 0;
      let turnOut = ((turnRaw % 360) + 360) % 360;
      // (an exit drawn where the app draws it: measured (APP_EXITS) by the place it leads to, else at its way out, else
      //  at its anchor; its arrow as its anchor's)
      let out: [number, number, number] | null = null;
      if (g.mapLabel && named !== null) {
        const key = reversed ? linkedKey(p, await every(p.map)()) : param(p, "Location");
        const app = typeof key === "string" ? APP_EXITS[`${spec.id}/${key}`] : undefined;
        if (app) {
          out = [app[0], p.position?.[1] ?? 0, app[1]];
          if (app.length === 3) turnOut = ((app[2] % 360) + 360) % 360;
        }
        else {
          // (at its way out across, at its anchor's height: its floor is the doorway's, not the stairs' top, as Gerudo
          //  Training Ground's way out stands on 2F's height above its 1F door)
          const w = await wayOutOf(p, named, read, ways(p.map)).catch(() => null);
          out = w ? [w[0], p.position?.[1] ?? w[1], w[2]] : null;
        }
      }
      if (debug && g.mapLabel && named !== null) debug(`${spec.id} exit ${p.id} "${named}": ${out ? `at ${JSON.stringify(out.map((n) => Math.round(n * 10) / 10))} (measured or its way out)` : "at its anchor (no way out of that name near)"}`);
      const more = sold ? sold : covered ? "Hidden: its entrance is covered until you open it."
        : g.label && "messageOfActor" in g.label
        ? (await actorLines(p, g.label.messageOfActor, read).catch(() => [])).join(" ")
        : g.label && "messageOfName" in g.label && p.name
          ? ((await read.text(g.label.messageOfName, p.name).catch(() => null)) ?? "") : "";
      if (g.besideCatalogue) beside.add(p.id);
      pins.push({
        id: p.id,
        type: g.type,
        label,
        requires: "placement" in g.done ? [{ placement: p.id }]
          : "flagOfId" in g.done ? [{ flagOrPlacement: { flag: g.done.flagOfId + idDecimal(p.id), id: p.id } }]
          : "flagOfActor" in g.done ? [{ flag: p.actor.replace(g.done.flagOfActor.from, g.done.flagOfActor.to) }]
          : "flagOfName" in g.done && p.name ? [{ flag: g.done.flagOfName + p.name }]
          : "flag" in g.done ? [{ flag: g.done.flag }]
          : "flagOfParam" in g.done && typeof param(p, g.done.flagOfParam) === "string"
            ? [{ flag: param(p, g.done.flagOfParam) as string }] : [],
        ...(more ? { detail: more } : {}),
        ...(g.typeLabel ? { typeLabel: g.typeLabel } : {}),
        ...(shareOf.has(p.id) ? { shareId: shareOf.get(p.id) } : {}),
        ...(g.info ? { info: true } : {}),
        ...(g.uncounted ? { uncounted: true } : {}),
        ...(covered ? { covered: true } : {}),
        ...(g.mapLabel ? { mapLabel: { turn: Number.isFinite(turnOut) ? turnOut : 0 }, info: true } : {}),
        ...("unreadable" in g.done ? { why: g.done.unreadable }
          : "flagOfId" in g.done && g.done.why ? { why: g.done.why } : {}),
        ...(out ? { at: out } : p.position ? { at: p.position } : {}),
        ...(roomOf(p) !== undefined ? { room: roomOf(p) } : {}),
        map: p.map,
        maps: [p.map],
      });
    }
    // (one thing named after an item, a song: at its teacher's placement when the area's maps have one, else listed
    //  on no map, done by its flag all the same)
    if (g.one) {
      const name = (await read.actorName(g.one.item).catch(() => null)) ?? g.typeLabel ?? g.type;
      let mine = pins.splice(before);
      // (a teacher outside the game's own volume of the place but within our drawing of it: Lon Lon Ranch's
      //  LocationArea is only its west buildings, while Malon teaches Epona's Song in the corral, east of it. Our
      //  drawing's registration is our own measure of the ranch, not the game's data)
      if (!mine.length) {
        const all = placed.filter((p) => (!g.select.actors || g.select.actors.includes(p.actor))
          && (!g.select.actor || p.actor === g.select.actor) && (!g.select.name || p.name === g.select.name));
        const drawn = all.filter((p) => {
          const r = p.position ? REDRAWS[`${spec.id}/${p.map}`]?.at : undefined;
          return !!r && p.position![0] >= r.left && p.position![0] <= r.right && p.position![2] >= r.top && p.position![2] <= r.bottom;
        });
        if (debug) debug(`${spec.id} ${g.one.item}: none in the zone; ${drawn.length} within our drawing of it; teachers: ${all.map((p) => `${p.map} ${JSON.stringify(p.position?.map(Math.round))}`).join("; ")}`);
        mine = drawn.map((q) => ({ id: q.id, type: g.type, label: name, requires: [], at: q.position, map: q.map, maps: [q.map] }));
      }
      const first = mine[0];
      // (on every map a placement of it is found on: Bonooru on both eras' Hyrule Field, at the first's spot)
      const maps = [...new Set(mine.flatMap((m) => m.maps ?? (m.map ? [m.map] : [])))];
      const pin: Pin = first ? { ...first, label: name, id: `${g.type}:${g.one.item}`, maps,
        requires: "flag" in g.done ? [{ flag: g.done.flag }] : first.requires } : {
        id: `${g.type}:${g.one.item}`, type: g.type, label: name,
        requires: "flag" in g.done ? [{ flag: g.done.flag }] : [],
        ...(g.typeLabel ? { typeLabel: g.typeLabel } : {}),
        ...(g.uncounted ? { uncounted: true } : {}),
        ...("unreadable" in g.done ? { why: g.done.unreadable } : {}),
        maps: [],
      };
      pins.push(pin);
      if (g.besideCatalogue) beside.add(pin.id);
    }
  }
  // (a hidden exit that only repeats one the map draws, by its name: the drawn one stands)
  for (let i = pins.length - 1; i >= 0; i--) {
    const q = pins[i];
    if (hiddenExits.has(q.id) && pins.some((o) => o !== q && o.type === q.type && !hiddenExits.has(o.id) && o.label === q.label)) {
      if (debug) debug(`${spec.id} exit ${q.id} "${q.label}": hidden by the game, and the same as one drawn; not drawn twice`);
      pins.splice(i, 1);
    }
  }
  // (a way in from outside the zone whose name the zone's own exits already draw: the zone's own stands, not both)
  for (let i = pins.length - 1; i >= 0; i--) {
    const q = pins[i];
    if (fromOutside.has(q.id) && pins.some((o) => o !== q && o.type === q.type && !fromOutside.has(o.id) && o.label === q.label)) {
      if (debug) debug(`${spec.id} exit ${q.id} "${q.label}": a way in from outside, the zone's own exit of that name drawn instead`);
      pins.splice(i, 1);
    }
  }
  const maps = existing.length ? existing : spec.maps;
  // with Longshot's Progress catalogue, the area's pins are its lines: the catalogue's names, needs and states, and
  // nothing it leaves out (a chest nobody can reach); the rules' placements give them their places on the map
  const lines = catalogue && spec.catalogue ? await catalogue.lines().catch(() => null) : null;
  if (lines && spec.catalogue) {
    const byPlacement = new Map(pins.map((p) => [p.id, p.label]));
    const tests = catalogue?.tests ? await catalogue.tests().catch(() => null) : null;
    const fromCatalogue = [
      ...cataloguePins(lines, spec.catalogue.places, placed, (k) => catalogue!.text(k), (id) => byPlacement.get(id),
        tests ?? undefined),
      ...pins.filter((p) => beside.has(p.id)),
    ];
    if (debug) debug(`${spec.id}: ${fromCatalogue.length} catalogue lines (${fromCatalogue.filter((p) => p.at).length} on the map); the rules found ${pins.length}`);
    return { id: spec.id, order: spec.order, maps, name: place ?? spec.name,
      source: "Longshot's Progress catalogue", draft: false, pins: fromCatalogue };
  }
  return { id: spec.id, order: spec.order, maps, name: place ?? spec.name, source: spec.source, draft: spec.draft, pins };
}
