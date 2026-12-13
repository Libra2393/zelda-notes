// Zelda Notes Warp (dev): takes Link to a pin, for whoever maps or checks Zelda Notes' pins. Two ways:
// - the pin selected in Zelda Notes' Map (its "selected" event: map, position, label): close the window, press Warp;
// - a route, route.json in this folder ([{ "label", "map", "at": [x, y, z] }]), walked stop by stop: Next and Back.
// A different map is reached through the game's own map change (world.travel: Link arrives at its first entrance),
// then Link is put at the point, a little above it so he lands on the ground there. Every warp is logged
// ("warp: ...") so a checker reading the log knows where Link was sent and whether he got there.

import { action } from "longshot/input";
import log from "longshot/log";
import { json } from "longshot/files";
import { event } from "longshot/mods";
import { state } from "longshot/game";
import { setPosition, state as link } from "longshot/player";
import { travel } from "longshot/world";
import { after } from "longshot/time";

interface Stop { label: string; map: string; at: [number, number, number] }

const LIFT = 1;   // (above the point: a pin's position is on the ground or in a wall)

let picked: Stop | null = null;
let route: Stop[] = [];
let at = -1;
let busy = false;

event<{ id: string; label: string; map: string; at: [number, number, number] } | null>("libra2393/zelda-notes:selected")
  .on((e) => { picked = e && e.map && e.at ? { label: e.label, map: e.map, at: e.at } : null; });

void json("route.json").then((r) => {
  if (Array.isArray(r)) route = (r as unknown as Stop[]).filter((s) => s && s.map && Array.isArray(s.at));
  log.info(`warp: route of ${route.length} stops`);
}, () => log.info("warp: no route.json (Next/Back have no stops; Warp to the selected pin still works)"));

const wait = (s: number) => new Promise<void>((done) => { after(s, done); });

/** Until Link is in play on `map` (or `seconds` pass): true when he is. */
async function inPlay(map: string | null, seconds: number): Promise<boolean> {
  for (let t = 0; t < seconds * 4; t++) {
    const g = state();
    if (link() && g.mode === "play" && (!map || g.map === map)) return true;
    await wait(0.25);
  }
  return false;
}

async function go(stop: Stop, why: string): Promise<void> {
  if (busy) { log.info("warp: still on the last warp"); return; }
  busy = true;
  try {
    log.info(`warp: ${why} "${stop.label}" -> ${stop.map} (${stop.at.map((v) => v.toFixed(1)).join(", ")})`);
    let map = state().map;
    if (map !== stop.map) {
      const r = await travel(stop.map);
      if (!r.done) { log.warn(`warp: no travel to ${stop.map}: ${r.why ?? "refused"}`); return; }
      map = r.map ?? stop.map;
      if (map !== stop.map) log.info(`warp: arrived on ${map} (Link's age has that map, not ${stop.map})`);
    }
    if (!(await inPlay(map, 30))) { log.warn(`warp: Link not in play on ${map} within 30 s`); return; }
    const [x, y, z] = stop.at;
    if (!setPosition({ x, y: y + LIFT, z })) { log.warn("warp: the game took no position (not in play?)"); return; }
    await wait(0.5);
    const p = link()?.position;
    log.info(p ? `warp: Link at (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}) on ${state().map}`
      : "warp: Link not seen after the move");
  } catch (e) {
    log.warn(`warp: failed: ${String(e)}`);
  } finally {
    busy = false;
  }
}

action("toPin").pressed.on(() => {
  if (picked) void go(picked, "pin");
  else log.info("warp: no pin selected in Zelda Notes (open its Map and select one first)");
});
const step = (by: number) => () => {
  if (!route.length) { log.info("warp: no route"); return; }
  at = (at + by + route.length) % route.length;
  void go(route[at], `stop ${at + 1}/${route.length}`);
};
action("next").pressed.on(step(1));
action("back").pressed.on(step(-1));
