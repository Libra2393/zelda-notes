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

/** A picture's camera: looking straight down from (x, z); `height` world units across the picture (see project). */
export interface Capture { x: number; z: number; height: number }
/** One of the game's map screen areas: its maps and picture in each era, and the camera its pictures were made with
 *  (the capture at the same place in MapCaptureInfo's list as the area in MapMenuInfo's: the game pairs them by
 *  order, which the files bear out: Kokiri's capture lights by a Kokiri event, the Graveyard's by the royal tomb,
 *  the dungeons' are the ones marked as dungeons). */
export interface MenuArea { location: string; maps: (string | undefined)[]; textures: (string | undefined)[];
  capture: Capture | null }

export interface MapInfo { areas: MenuArea[] }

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
  const captures = arr(cap.MapCaptureParamArray).map((e): Capture | null => {
    const o = e as { CameraPos?: { X?: unknown; Z?: unknown }; Height?: unknown };
    const x = num(o?.CameraPos?.X), z = num(o?.CameraPos?.Z), height = num(o?.Height);
    return x !== null && z !== null && height !== null && height > 0 ? { x, z, height } : null;
  });
  const areas: MenuArea[] = [];
  arr(menu.MapMenuParamArray).forEach((e, i) => {
    const o = e as Record<string, unknown>;
    const location = str(o?.LocationName);
    const maps = arr(o?.BancName).map(str);
    if (!location || !maps.some(Boolean)) return;   // (an entry with no map gives nothing to look up)
    areas.push({ location, maps, textures: arr(o.TextureName).map(str), capture: captures[i] ?? null });
  });
  return { areas };
}

/** The game's map screen area a map is in (both eras' maps are one area, one camera). */
export function areaOf(info: MapInfo, map: string): MenuArea | null {
  return info.areas.find((a) => a.maps.includes(map)) ?? null;
}

/** The picture of one of the area's maps (an era's), as <Image game> / a Canvas's "game:" src take it. */
export function pictureOf(info: MapInfo, map: string): string | null {
  for (const a of info.areas) {
    const i = a.maps.indexOf(map);
    const t = i >= 0 ? a.textures[i] : undefined;
    // (a field map's picture is <Name>_NN; a dungeon's entry names no picture of the field kind: its floors are
    // layered pictures of their own, not drawn here yet)
    if (t && /_\d\d$/.test(t)) return FIELD + t;
  }
  return null;
}

/** Where a world point falls on a capture's picture, from 0 to 1 across and down (outside: off the picture). The
 *  picture looks straight down: x to the right, z down the picture (north up). The capture's `height` is the world
 *  span the picture's WIDTH covers (its height covers that over the aspect): measured on Kokiri, whose art spans
 *  about 290 world units across against a capture of 300, centred on the capture's point, where the other reading
 *  (300 top to bottom) put every pin a quarter too close to the middle. */
export function project(c: Capture, x: number, z: number, aspect = FIELD_ASPECT): { u: number; v: number } {
  const across = c.height, down = c.height / aspect;
  return { u: (x - c.x) / across + 0.5, v: (z - c.z) / down + 0.5 };
}
