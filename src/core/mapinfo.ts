// The game's own map screen data, read from the player's game with content.read.param (a Longshot that has it): which
// picture each area has in each era (MapMenuInfo), and the camera each picture was made with (MapCaptureInfo), from
// which a world position becomes a point on the picture. Nothing of it is shipped: paths and numbers come from the
// player's files at run time.

import longshot from "longshot";
import * as content from "longshot/content";

const MENU = "Game/MapMenuInfo/MapMenuInfo.game__ui__MapMenuInfo.bgyml";
const CAPTURE = "Game/MapCaptureInfo/MapCaptureInfo.game__MapCaptureInfo.bgyml";
/** Where the field maps' pictures are, as <Image game> takes a path. */
const FIELD = "UI/CustomTex/Map/Field/";
/** A field picture's width over its height (2000 x 1440: Kokiri's; the mod never sees a texture's size). */
export const FIELD_ASPECT = 2000 / 1440;

/** One of the game's field maps: its maps in each era and its picture in each. */
export interface MenuArea { location: string; maps: (string | undefined)[]; textures: (string | undefined)[] }
/** A picture's camera: looking straight down from (x, z), `height` world units from its top edge to its bottom. */
export interface Capture { x: number; z: number; height: number }

export interface MapInfo { areas: MenuArea[]; captures: Capture[] }

/** How the map data is read: content.read.param in the game, a fake in tests. */
export type ParamReader = (path: string) => Promise<unknown>;

export function hasParam(): boolean {
  return longshot.has("content.read.param" as Parameters<typeof longshot.has>[0]);
}

export const gameParam: ParamReader = (path) =>
  (content.read as unknown as { param(p: string): Promise<unknown> }).param(path);

function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}
function str(v: unknown): string | undefined {
  return typeof v === "string" && v ? v : undefined;
}
function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/** The game's map screen data, or null when this Longshot can't read it (no content.read.param) or the files are
 *  not as expected. */
export async function loadMapInfo(param: ParamReader = gameParam): Promise<MapInfo | null> {
  const menu = (await param(MENU)) as { MapMenuParamArray?: unknown } | null;
  const cap = (await param(CAPTURE)) as { MapCaptureParamArray?: unknown } | null;
  if (!menu || !cap) return null;
  const areas: MenuArea[] = [];
  for (const e of arr(menu.MapMenuParamArray)) {
    const o = e as Record<string, unknown>;
    const location = str(o.LocationName);
    const maps = arr(o.BancName).map(str);
    if (!location || !maps.some(Boolean)) continue;   // (an entry with no map gives nothing to look up)
    areas.push({ location, maps, textures: arr(o.TextureName).map(str) });
  }
  const captures: Capture[] = [];
  for (const e of arr(cap.MapCaptureParamArray)) {
    const o = e as { CameraPos?: { X?: unknown; Z?: unknown }; Height?: unknown };
    const x = num(o.CameraPos?.X), z = num(o.CameraPos?.Z), height = num(o.Height);
    if (x !== null && z !== null && height !== null && height > 0) captures.push({ x, z, height });
  }
  return { areas, captures };
}

/** The picture of one of the area's maps (an era's), as <Image game> / a Canvas's "game:" src take it. */
export function pictureOf(info: MapInfo, map: string): string | null {
  for (const a of info.areas) {
    const i = a.maps.indexOf(map);
    const t = i >= 0 ? a.textures[i] : undefined;
    if (t) return FIELD + t;
  }
  return null;
}

/** Where a world point falls on a capture's picture, from 0 to 1 across and down (outside: off the picture). The
 *  picture looks straight down: x to the right, z down the picture (north up). */
export function project(c: Capture, x: number, z: number, aspect = FIELD_ASPECT): { u: number; v: number } {
  const width = c.height * aspect;
  return { u: (x - c.x) / width + 0.5, v: (z - c.z) / c.height + 0.5 };
}

/** The capture a map's picture was made with: among the captures whose picture holds the most of the points (all of
 *  them, or all but one in ten), the smallest (a field-sized capture holds a village's pins too, but it is not the
 *  village's picture); the nearest centre breaks a tie. The captures aren't labelled in the game's file. */
export function captureFor(info: MapInfo, points: readonly [number, number, number][]): Capture | null {
  if (!points.length) return null;
  const cx = points.reduce((s, p) => s + p[0], 0) / points.length;
  const cz = points.reduce((s, p) => s + p[2], 0) / points.length;
  const counted = info.captures.map((c) => {
    let inside = 0;
    for (const p of points) {
      const { u, v } = project(c, p[0], p[2]);
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) inside++;
    }
    return { c, inside, d: (c.x - cx) ** 2 + (c.z - cz) ** 2 };
  });
  const most = Math.max(0, ...counted.map((k) => k.inside));
  if (most === 0) return null;
  const enough = most - Math.floor(most / 10);
  const fits = counted.filter((k) => k.inside >= enough);
  fits.sort((a, b) => a.c.height - b.c.height || a.d - b.d);
  return fits[0].c;
}
