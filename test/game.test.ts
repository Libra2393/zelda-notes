// The real game's checks (Longshot's test mode: `Longshot.exe mod test --game --save NAME`, or `dev.py game-tests`):
// what the Map shows, worked out from the player's own game and save, as the mod works it out, and checked here
// rather than by eye. Each line of the census is logged ("census: ..."), so a run's log is also the area list's
// report. Only the layout (what a picture looks like) is left to screenshots.
//
// The tests run in name order and share one playthrough: the numbers keep that order; each reads what it needs
// itself (the areas are resolved once and kept for the run). Use a save you can lose: the tests teleport Link and
// read, and save nothing, but a test run is a playthrough.

import type { Tests } from "longshot/testing";
import log from "longshot/log";
import { areaOfMap, loadAreas } from "../src/core/areas.ts";
import { gameContent, resolveArea } from "../src/core/resolve.ts";
import { gameCatalogue, lineState } from "../src/core/progressGame.ts";
import { gameReader } from "../src/core/gameReader.ts";
import { evaluateArea } from "../src/core/evaluate.ts";
import { gameFrame } from "../src/core/mapinfo.ts";
import { isRuleSpec, type AreaSpec, type ShippedSpec } from "../src/core/spec.ts";

const LONG = 60 * 60 * 10;   // (frames: ten minutes, for a test that reads every area)

let specs: ShippedSpec[] | null = null;
let resolved: Promise<AreaSpec[]> | null = null;

/** Every area, as the Map resolves it in this game (once for the run). */
function areas(frames: (n: number) => Promise<unknown>): Promise<AreaSpec[]> {
  return (resolved ??= (async () => {
    specs = await loadAreas();
    const out: AreaSpec[] = [];
    for (const s of specs) {
      out.push(isRuleSpec(s) ? await resolveArea(s, gameContent, undefined, async () => { await frames(1); }, gameCatalogue) : s);
      await frames(1);
    }
    return out;
  })());
}

const byKind = (a: AreaSpec) => {
  const n: Record<string, number> = {};
  for (const p of a.pins) n[p.type] = (n[p.type] ?? 0) + 1;
  return Object.entries(n).map(([k, v]) => `${k} ${v}`).join(", ");
};

export default {
  "1 areas: every area resolves from the player's game, with pins": { game: true, timeout: LONG, run: async (game, assert) => {
    const all = await areas((n) => game.frames(n));
    assert.ok(all.length >= 32, `${all.length} areas`);
    for (const a of all) {
      const placed = a.pins.filter((p) => p.at).length;
      log.info(`census: ${a.id}: ${a.pins.length} pins, ${placed} on the map (${byKind(a) || "none"})`);
      assert.ok(a.pins.length > 0, `${a.id}: no pins`);
    }
  } },

  "2 states: the catalogue's states arrive after every area was read": { game: true, timeout: LONG, run: async (game, assert) => {
    await areas((n) => game.frames(n));
    // (the quiet channel: both times it went quiet just after this read burst; a fail here is that bug, reproduced)
    const got = await game.waitFor(() => lineState(0) !== null, 60 * 15).then(() => true, () => false);
    log.info(`census: states ${got ? "arrived" : "never came within 15 s"} after the read of every area`);
    assert.ok(got, "progress states() quiet after the window's read burst");
  } },

  "3 fairy thoughts: 23 spots, each named in the game's words and placed": { game: true, timeout: LONG, run: async (game, assert) => {
    const all = await areas((n) => game.frames(n));
    const seen = new Map<string, { label: string; at: boolean; area: string }>();
    for (const a of all) for (const p of a.pins) if (p.type === "thought" && !seen.has(p.id))
      seen.set(p.id, { label: p.label, at: !!p.at, area: a.id });
    for (const [id, t] of seen) log.info(`census: thought ${id} in ${t.area}: ${t.at ? "placed" : "NO PLACE"}: ${t.label}`);
    assert.equal(seen.size, 23, "Fairy Thought spots found");
    for (const [id, t] of seen) {
      assert.ok(t.at, `${id}: no position`);
      assert.ok(!/^thought \d+$/.test(t.label), `${id}: no text from the game (${t.label})`);
    }
    // the two on the maps' Dynamic layer (the field's grotto, the Ice Cavern's)
    assert.ok(all.find((a) => a.id === "IceCavern")?.pins.some((p) => p.type === "thought"),
      "Ice Cavern's thought (Dynamic layer)");
  } },

  "4 fairies: each Great Fairy's gift at its fountain": { game: true, timeout: LONG, run: async (game, assert) => {
    const all = await areas((n) => game.frames(n));
    const gifts = all.flatMap((a) => a.pins.filter((p) => p.type === "fairy").map((p) => ({ a: a.id, p })));
    for (const { a, p } of gifts) log.info(`census: fairy ${p.id} in ${a}: ${p.at ? `on ${p.map}` : "NO PLACE"}`);
    assert.ok(gifts.length >= 6, `${gifts.length} gifts`);
    for (const { p } of gifts) assert.ok(p.at, `${p.id}: not placed at a fountain`);
  } },

  "5 states: what has a placement is never unknown (the save's own word)": { game: true, timeout: LONG, run: async (game, assert) => {
    const all = await areas((n) => game.frames(n));
    let unknown = 0;
    for (const a of all) {
      const r = evaluateArea(a, gameReader);
      const lost = r.pins.filter((x) => x.state === "unknown" && x.pin.placements?.length);
      for (const x of lost) log.info(`census: unknown ${a.id} ${x.pin.type} ${x.pin.id}`);
      log.info(`census: ${a.id}: ${r.done} of ${r.total} done, ${r.unknown} unknown`);
      unknown += lost.length;
    }
    assert.equal(unknown, 0, "pins with a placement whose state the save could not tell");
  } },

  "6 maps: every area's maps answer for their picture and floors": { game: true, timeout: LONG, run: async (game, assert) => {
    const all = await areas((n) => game.frames(n));
    for (const a of all) for (const map of a.maps ?? []) {
      const f = await gameFrame(map).catch((e) => { assert.fail(`${map}: ${String(e)}`); return null; });
      log.info(`census: map ${a.id} ${map}: ${f ? `${f.picture ? "picture" : "no picture"}, ${f.floors.length} floors` : "none (our own ground)"}`);
      await game.frames(1);
    }
    const spirit = all.find((a) => /spirit/i.test(a.id));
    const sf = spirit?.maps?.[0] ? await gameFrame(spirit.maps[0]) : null;
    assert.ok(sf && sf.floors.length > 0, "Spirit Temple: its floors");
  } },

  "7 window: opens on the area Link stands in": { game: true, timeout: LONG, run: async (game, assert) => {
    if (!specs) specs = await loadAreas();
    // (the maps of Link's age: a teleport to the other age's map loads this age's, and a wait for the other never ends)
    const era = game.state().age === "adult" ? "Adult" : "Child";
    for (const map of ["KokiriForest", "HyruleField", "KakarikoVillage"].map((m) => `${m}_${era}`)) {
      await game.teleport(map);
      const here = game.state().map;
      const i = areaOfMap(specs, here);
      log.info(`census: on ${here}: the Map opens on ${i >= 0 ? specs[i].id : "the list"}`);
      assert.ok(i >= 0, `${here}: no area`);
    }
  } },
} satisfies Tests;
