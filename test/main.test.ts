// Field Notes's tests: `Longshot mod test` runs them headless over a fake game. The pure core is tested with a reader
// of its own; the window over the fake game's flags.

import type { Tests } from "longshot/testing";
import { evaluateArea, type AreaResult, type FlagReader } from "../src/core/evaluate.ts";
import type { AreaSpec, RuleSpec } from "../src/core/spec.ts";
import { APP_EXITS, exitTurn, idDecimal, resolveArea, shortName, type ContentReader } from "../src/core/resolve.ts";
import { evaluatePlayData, type PlayDataSpec } from "../src/core/playdata.ts";
import { dungeonView, fitPicture, floorOf, floorView, framePins, project, type MapFrame } from "../src/core/mapinfo.ts";
import { clip, exitLabelAt, iconSrc, layoutCells, nextPin, ownIcon, placePins, utf8Bytes } from "../src/ui/MapCanvas.tsx";
import { filtered } from "../src/ui/Filters.tsx";
import { REDRAWS, redrawFrame, type Redraw } from "../src/core/redraws.ts";
import { nearestOpen, wayTo } from "../src/core/nearest.ts";
import { clock, foeClass, medalFor, trialName, trialTime } from "../src/core/medals.ts";
import { cataloguePins, facilityOf, linked, linkWords, testRequirement, type CatalogueLine } from "../src/core/catalogue.ts";

const spec: AreaSpec = {
  id: "Test", name: "Test Area", source: "test", pins: [
    { id: "a", type: "chest", label: "A", requires: [{ flag: "A" }] },
    { id: "b", type: "chest", label: "B", requires: [{ counterAtLeast: { flag: "N", value: 3 } }] },
    { id: "c", type: "story", label: "C", requires: [{ enumAtLeast: { flag: "Step", value: "Two" } }] },
    { id: "d", type: "story", label: "D", requires: [{ flag: "NotInThisBuild" }] },
  ],
};

function reader(flags: Record<string, number>, step: string): FlagReader {
  return {
    flag: (n) => (n in flags ? flags[n] : null),
    exp: () => null,
    enumValue: (n) => (n === "Step" ? step : null),
    enumValues: (n) => (n === "Step" ? ["One", "Two", "Three"] : []),
    placement: () => null,
  };
}

export default {
  "big poes: each spot by its own slot, else by the count": { fake: true, run: async (_game, assert) => {
    const pin = { id: "p", type: "poe", label: "P",
      requires: [{ anyOf: [{ line: 0 }, { orElse: [{ bigPoe: 7 }, { counterAtLeast: { flag: "GhostShop_CouponNum", value: 100 } }] }] }] } as const;
    const area = (over: Partial<FlagReader>, coupons: number) => evaluateArea({ ...spec, pins: [pin as never] },
      { ...reader({ GhostShop_CouponNum: coupons }, "One"), line: () => "available" as const, ...over }).pins[0].state;
    const arrays = (spots: number[], sold: number[]) => ({ array: (n: string) => n.endsWith("FenceId") ? spots : n.endsWith("IsCompleted") ? sold : null });
    assert.equal(area({}, 100), "done");                                            // no arrays: the count
    assert.equal(area(arrays([3, 7, -1], [1, 1, 0]), 200), "done");                  // its slot sold
    assert.equal(area(arrays([7, 3, -1], [0, 1, 0]), 100), "open");                  // caught, not sold (another was)
    assert.equal(area(arrays([-1, -1, -1], [0, 0, 0]), 300), "done");                // slots don't keep sold Poes: the count
  } },
  "hall of fallen foes: frames to times, no record kept as none": { fake: true, run: async (_game, assert) => {
    assert.equal(trialName("Enemy_MiddleBoss_IronKnuckle_Nabooru"), "Iron Knuckle Nabooru");
    assert.equal(trialName("DreamWorld_BossrushBestTime_01"), "Boss Rush: child era");
    const floats: Record<string, number> = { "DreamWorld_TimeTrial.Enemy_Wolfos.BestTimeFrame": 1500,
      "DreamWorld_TimeTrial.Enemy_Stalfos.BestTimeFrame": 0, DreamWorld_BossRushBestTime: 216000, DreamWorld_BossRushTimeLimit: 216000 };
    const float = (n: string) => (n in floats ? floats[n] : null);
    const flag = (n: string) => (n === "DreamWorld_TimeTrial.Enemy_Wolfos.HaveRecordedTime" ? 1 : 0);
    const w = trialTime("Enemy_Wolfos", float, flag);
    assert.deepEqual([w.seconds, w.medal, clock(w.seconds!)], [25, "Silver", "0:25.00"]);
    assert.deepEqual([trialTime("Enemy_Stalfos", float, flag).frames, trialTime("Enemy_Stalfos", float, flag).read], [null, true]);
    assert.equal(trialTime("DreamWorld_BossRushBestTime", float, flag).frames, null);
    // (Mark's recorded child-era rush, Dec 26: 16640.95 frames under _01, its own flag set)
    const rush = trialTime("DreamWorld_BossrushBestTime_01", (n) => (n === "DreamWorld_BossrushBestTime_01" ? 16640.95 : 216000),
      (n) => (n === "DreamBossStage_HaveRecordedTime_BossRush_01" ? 1 : 0));
    assert.deepEqual([clock(rush.seconds!), rush.medal], ["4:37.35", null]);
    assert.equal(trialTime("Enemy_Wolfos", undefined, flag).read, false);
  } },
  "the core: done, open and unknown, never a guess": { fake: true, run: async (_game, assert) => {
    const r = evaluateArea(spec, reader({ A: 1, N: 2 }, "Three"));
    assert.deepEqual(r.pins.map((p) => p.state), ["done", "open", "done", "unknown"]);
    assert.deepEqual([r.done, r.unknown, r.total, r.percent], [2, 1, 4, 50]);
    assert.deepEqual(r.byType, [{ type: "chest", done: 1, total: 2 }, { type: "story", done: 1, total: 2 }]);
  } },

  "the core: a counter reaching its value completes the pin": { fake: true, run: async (_game, assert) => {
    const r = evaluateArea(spec, reader({ A: 0, N: 3 }, "One"));
    assert.deepEqual(r.pins.map((p) => p.state), ["open", "done", "open", "unknown"]);
  } },

  // the window's path: the Map opens on the area of Link's map and its read finishes. (The fake game's
  // read.placements answers no map yet, whatever contentData gives it — reader.rs's ReadJob::Placements — so the pins
  // themselves are the pure test's below.)
  "the Map opens on the area Link is in and its read finishes": { fake: true, run: async (game, assert) => {
    game.enterMap("KokiriForest_Child");
    await game.frames(2); // the mod's first frames: its key is bound
    game.input.tapKey("N"); // the default "Open Hero's Field Notes" key, likely before the areas are read: the window catches up
    await game.waitFor(() => /\d+%/.test(game.ui.text()), 300);
    assert.match(game.ui.text(), /Kokiri Forest/);
    assert.equal(game.logs.filter((l) => l.text.startsWith("could not read")).length, 0);
    // (the fake game has no placements, but a Longshot with the Progress catalogue lists the area's lines anyway)
    assert.ok(game.logs.some((l) => /^Kokiri Forest: \d+ pins read from the game$/.test(l.text)),
      game.logs.map((l) => l.text).filter((t) => t.includes("pins read")).join(" | "));
  } },

  "outside every area the Map opens on the list, and an area opens from it": { fake: true, run: async (game, assert) => {
    game.enterMap("test-nowhere");
    await game.frames(2);
    game.input.tapKey("N");
    await game.waitFor(() => /Areas/.test(game.ui.text()) && /Kokiri Forest/.test(game.ui.text()), 300);
    game.ui.activate("Kokiri Forest");
    // (the list queues every area's read; this one's may come after a few others')
    await game.frames(300);
    assert.match(game.ui.text(), /Kokiri Forest \d+%/, game.ui.text().slice(0, 200) + " // " + game.logs.map((l) => l.text).filter((t) => !t.startsWith("read")).slice(-8).join(" | "));
    game.ui.activate("◀ All areas");
    await game.frames(30);
    assert.doesNotMatch(game.ui.text(), /All areas/, game.ui.text().slice(0, 300));
    assert.match(game.ui.text(), /Areas/);
  } },

  // the second tab: its files load (the shipped name lists and stats), and it draws its rows
  "the My Play Data tab opens and draws its stats": { fake: true, run: async (game, assert) => {
    game.enterMap("test-nowhere");
    await game.frames(2);
    game.input.tapKey("N");
    await game.waitFor(() => /Areas/.test(game.ui.text()), 300);
    game.ui.change(game.ui.find({ kind: "Tabs" }), 1);   // the player moves to the second tab (R)
    await game.frames(120);
    assert.match(game.ui.text(), /Enemies defeated/, "UI: " + game.ui.text().slice(0, 300) + " // " + game.logs.map((l) => l.text).slice(-6).join(" | "));
    assert.match(game.ui.text(), /My Play Data/);
    assert.match(game.ui.text(), /Places visited/);
    assert.ok(game.logs.some((l) => /play data: \d+ stats, 3 name lists/.test(l.text)),
      game.logs.map((l) => l.text).filter((t) => t.startsWith("play data")).join(" | "));
  } },

  // a long screen scrolls inside the window instead of running off its bottom; the window opens again after a close.
  // (The focus: a mount with focus asks for it, granted when the game paints the window, which the fake game does not
  // do — game.ui.windows() has it 0 wide — so the game run checks it: the sticks and D-pad move in the window, not Link.)
  "the screens fit in the window, and it opens again": { fake: true, run: async (game, assert) => {
    game.enterMap("test-nowhere");
    await game.frames(2);
    game.input.tapKey("N");
    await game.frames(60);
    assert.match(game.ui.text(), /Areas/, "first open: " + game.ui.text().slice(0, 200));
    game.ui.change(game.ui.find({ kind: "Tabs" }), 1);
    await game.frames(120);
    assert.match(game.ui.text(), /Enemies defeated/, "tab: " + game.ui.text().slice(0, 200));
    const win = game.ui.layout(game.ui.find({ kind: "Window" }));
    // the header's lines keep their room, one below the other, above the list
    const at = (q: string | RegExp) => game.ui.layout(game.ui.find({ kind: "Text", text: q }));
    const title = at("My Play Data"), draft = at(/^Draft/), scroll = game.ui.layout(game.ui.findAll({ kind: "Scroll" })[0]);
    assert.ok(title.y + title.height <= draft.y && draft.y + draft.height <= scroll.y,
      `title ${JSON.stringify(title)} draft ${JSON.stringify(draft)} scroll ${JSON.stringify(scroll)}`);
    assert.ok(title.width > 150, "the title on one line");
    // the D-pad and the stick reach every row: the list scrolls by the focus
    assert.ok(game.ui.reachable().reached.length >= 21 + 14, `rows reached: ${game.ui.reachable().reached.length}`);
    for (const n of game.ui.findAll({ kind: "Scroll" })) {
      const box = game.ui.layout(n);
      assert.ok(box.y + box.height <= win.y + win.height, `a scroll area ends inside the window: ${JSON.stringify(box)}`);
    }
    game.input.tapKey("N");
    await game.waitFor(() => game.ui.windows().length === 0, 120);
    await game.frames(2);
    game.input.tapKey("N");
    await game.frames(60);
    assert.match(game.ui.text(), /Areas/, JSON.stringify(game.ui.windows()) + " // " + game.logs.map((l) => l.text).slice(-4).join(" | "));
  } },

  // the window takes the controller: while it's open the game reads it at rest, after it closes the game has it again
  "while the window is open the game reads no controller": { fake: true, run: async (game, assert) => {
    game.enterMap("test-nowhere");
    game.input.setPad({ buttons: { a: true }, left: { x: 1, y: 0 } });
    await game.frames(3);
    assert.equal(game.input.gameReads.buttons.a, true, "closed: the game has A");
    game.input.tapKey("N");
    await game.frames(5);
    assert.equal(game.input.gameReads.buttons.a, false, "open: the game reads no A");
    assert.equal(game.input.gameReads.left.x, 0, "open: the stick at rest");
    game.input.tapKey("N");
    await game.frames(5);
    assert.equal(game.input.gameReads.buttons.a, true, "closed again: the game has A back");
  } },

  // made-up maps, actors and texts: tests hold no game data
  "rules: pins found, named and keyed from the game's own data": { fake: true, run: async (_game, assert) => {
    const maps: Record<string, unknown[]> = {
      TestWood_Child: [
        { id: "00000000000000a1", actor: "Obj_Box", params: { Drop: "Item_Sword" } },
        { id: "00000000000000a2", actor: "Obj_Box_Big", params: { Drop: "Item_Rupee" } },
        { id: "00000000000000a3", actor: "Obj_Box", params: { Drop: "Box_Gem" } },
        { id: "00000000000000b1", actor: "Enemy_Gold", params: { Enemy_Gold_Night: true, Enemy_Gold_Soil: false } },
        { id: "00000000000000e1", actor: "Obj_Boxy_Lid", params: {} },
        { id: "00000000000000c1", actor: "Obj_Stone", name: "Rumor_01" },
        { id: "00000000000000d1", actor: "Obj_Tree" },
      ],
      TestWood_Adult: [{ id: "00000000000000b2", actor: "Enemy_Gold" }, { id: "00000000000000a1", actor: "Obj_Box" }],
    };
    const names: Record<string, string> = { Item_Sword: "Sword", Item_Rupee: "Rupee", Item_Gem: "Gem" };
    const fake: ContentReader = {
      placements: async (m, a) => (maps[m] ? (maps[m] as { actor: string }[]).filter((p) => !a || p.actor === a) : null),
      actorName: async (a) => names[a] ?? null,
      text: async (f, l) => (f === "Msg/Stone.msbt" && l === "Rumor_01" ? "A rumor." : null),
      mapName: async (m) => (m === "TestWood_Child" ? "The Test Wood" : null),
      row: async (t, k) => (t === "ActorInfo" && k === "Box_Gem" ? { ActorName: "Item_Gem" } : null),
    };
    const rules: RuleSpec = {
      id: "TestWood", name: "Test Wood", maps: ["TestWood_Child", "TestWood_Adult", "NoSuchMap"], source: "test",
      groups: [
        { type: "chest", select: { actorPrefix: "Obj_Box", param: "Drop" }, label: { dropOf: "Drop" }, done: { unreadable: "test" } },
        { type: "skulltula", select: { actor: "Enemy_Gold" }, notes: { params: { Night: "night", Soil: "soil" }, era: true }, done: { placement: true } },
        { type: "gossipStone", select: { actor: "Obj_Stone" }, label: { message: "Msg/Stone.msbt" }, done: { placement: true } },
      ],
    };
    const area = await resolveArea(rules, fake);
    assert.equal(area.name, "The Test Wood");
    assert.deepEqual(area.pins.map((p) => [p.type, p.id, p.label]), [
      ["chest", "00000000000000a1", "Sword"], ["chest", "00000000000000a2", "Rupee"], ["chest", "00000000000000a3", "Gem"],
      ["skulltula", "00000000000000b1", "skulltula 1 (night, child)"], ["skulltula", "00000000000000b2", "skulltula 2 (adult)"],
      ["gossipStone", "00000000000000c1", "A rumor."],
    ]);
    assert.deepEqual(area.pins[0].requires, [], "an unreadable pin has no requirement: it shows as ?");
    assert.deepEqual(area.pins[3].requires, [{ placement: "00000000000000b1" }]);
    // a chest read by its flag's name: the prefix and the placement's id in decimal (0xa1 = 161)
    const byName = await resolveArea({ ...rules, groups: [{ ...rules.groups[0], done: { flagOfId: "IsTreasureBoxOpen.", why: "w" } }] }, fake);
    assert.deepEqual(byName.pins[0].requires, [{ flagOrPlacement: { flag: "IsTreasureBoxOpen.161", id: "00000000000000a1" } }]);
    assert.equal(idDecimal("0xffffffffffffffff"), "18446744073709551615", "the whole 64 bits");
  } },

  // made-up zones: a box (shape 1, scale its half-size) and a column (shape 3); a field area holds what is in neither
  "rules: zones split one map between areas": { fake: true, run: async (_game, assert) => {
    const field = [
      { id: "0000000000000001", actor: "LocationArea", position: [0, 0, 0], scale: [500, 100, 500], params: { Location: "Field" } },
      { id: "0000000000000002", actor: "LocationArea", position: [100, 0, 0], scale: [10, 10, 10], params: { Location: "Farm" } },
      { id: "0000000000000003", actor: "LocationArea", position: [-200, -50, 0], scale: [50, 50, 50], params: { Location: "Lake", RigidBodyShapeType: 3 } },
      { id: "00000000000000a1", actor: "Enemy_Gold", position: [105, 5, -8] },     // in the farm's box
      { id: "00000000000000a2", actor: "Enemy_Gold", position: [-210, 120, 20] },  // over the lake: the column holds it
      { id: "00000000000000a3", actor: "Enemy_Gold", position: [0, 0, 300] },      // the field
      { id: "00000000000000a4", actor: "Enemy_Gold", position: [115, 0, 0] },      // just past the farm's box
    ];
    const reader: ContentReader = {
      placements: async (m, a) => (m === "Field_Child" ? field.filter((p) => !a || p.actor === a) : null),
      actorName: async () => null, row: async () => null,
      text: async (f, l) => (f === "LocationMsg/Location.msbt" && l === "Farm" ? "The Farm" : null),
      mapName: async (m) => (m === "Field_Child" ? "The Field" : null),
    };
    const base = { name: "x", maps: ["Field_Child"], source: "test",
      groups: [{ type: "skulltula", select: { actor: "Enemy_Gold" }, done: { placement: true as const } }] };
    const ids = async (zone: RuleSpec["zone"]) =>
      (await resolveArea({ ...base, id: "t", zone }, reader)).pins.map((p) => p.id.slice(-2));
    assert.deepEqual(await ids({ in: "Farm" }), ["a1"]);
    const named = async (zone: RuleSpec["zone"]) => (await resolveArea({ ...base, id: "t", zone }, reader)).name;
    assert.equal(await named({ in: "Farm" }), "The Farm", "a zone area is titled by its zone's own name");
    assert.equal(await named({ in: "Lake" }), "The Field", "no name for the zone: the map's");
    assert.equal(await named({ notIn: ["Farm"] }), "The Field");
    assert.deepEqual(await ids({ in: "Lake" }), ["a2"]);
    assert.deepEqual(await ids({ notIn: ["Farm", "Lake"] }), ["a3", "a4"]);
    let failed = "";
    try { await ids({ in: "Nowhere" }); } catch (e) { failed = String(e); }
    assert.match(failed, /no zone Nowhere/);
  } },

  // a dungeon-sized map read whole (a prefix rule): the loops give frames back, so no callback runs past its budget
  "rules: a map of thousands of placements stays within the frame budget": { fake: true, run: async (game, assert) => {
    const many = Array.from({ length: 3000 }, (_, i) => ({
      id: i.toString(16).padStart(16, "0"), actor: i % 300 === 0 ? "Obj_Box_A" : "Obj_Grass", position: [i, 0, 0],
    }));
    const reader: ContentReader = {
      placements: async (m, a) => (m === "Big" ? many.filter((p) => !a || p.actor === a) : null),
      actorName: async () => null, text: async () => null, mapName: async () => null, row: async () => null,
    };
    const area = await resolveArea({ id: "Big", name: "Big", maps: ["Big"], source: "test",
      groups: [{ type: "chest", select: { actorPrefix: "Obj_Box_" }, done: { unreadable: "test" } }] }, reader,
      undefined, async () => { await game.frames(1); });
    assert.equal(area.pins.length, 10);
  } },

  // a made-up catalogue: an area's lines as pins, placed where the rules found their placements, a line with none
  // listed without a place, lines of other areas and kinds left out; their states from the catalogue
  "catalogue: an area's lines are its pins": { fake: true, run: async (_game, assert) => {
    const lines: CatalogueLine[] = [
      { id: "chest.wood.big", kind: "chest", area: "Wood", place: "Wood", placements: ["00000000000000a1"] },
      { id: "story.wood.talk", kind: "story", area: "Wood", place: "Story", placements: [] },
      { id: "poe.wood.ghost", kind: "poe", area: "Wood", place: "Wood", placements: [] },
      { id: "chest.lake.far", kind: "chest", area: "Lake", place: "Lake", placements: ["00000000000000b1"] },
      { id: "skulltula.wood.tree", kind: "skulltula", area: "Wood", place: "Wood", placements: ["00000000000000c1"] },
    ];
    const placed = [
      { id: "00000000000000a1", map: "Wood_Child", position: [1, 2, 3] as [number, number, number] },
      { id: "00000000000000a1", map: "Wood_Adult", position: [1, 2, 3] as [number, number, number] },
      { id: "00000000000000ee", map: "Wood_Child", position: [9, 9, 9] as [number, number, number] },
    ];
    const texts: Record<string, string> = { "chest.wood.big": "Big Chest", "chest.wood.big.needs": "Bombs · as an adult", "kind.chest": "Chests", "needs.adult": "as an adult" };
    const pins = cataloguePins(lines, ["Wood"], placed, (k) => texts[k] ?? null, (id) => (id === "00000000000000c1" ? "Gold Skulltula" : undefined));
    assert.deepEqual(pins.map((p) => [p.id, p.label, p.requires]), [
      ["chest.wood.big", "Big Chest", [{ orElse: [{ line: 0 }, { anyOf: [{ flagOrPlacement: { flag: "IsTreasureBoxOpen.161", id: "00000000000000a1" } }] }] }]],
      ["poe.wood.ghost", "poe", [{ anyOf: [{ line: 2 }, { counterAtLeast: { flag: "GhostShop_CouponNum", value: 100 } }] }]],
      ["skulltula.wood.tree", "Gold Skulltula", [{ orElse: [{ line: 4 }, { anyOf: [{ placement: "00000000000000c1" }] }] }]],
    ], "the area's pin kinds, in order; a placement the catalogue lacks (ee) is no pin");
    assert.deepEqual([pins[0].at, pins[0].map, pins[0].maps], [[1, 2, 3], "Wood_Child", ["Wood_Child", "Wood_Adult"]]);
    assert.equal(pins[0].needs, "Bombs - Adult Link");
    const ages = linkWords((k) => ({ "needs.adult": "adult|as an adult", "needs.child": "child|as a child" } as Record<string, string>)[k] ?? null);
    assert.equal(linked("Boomerang (as a child) or Hookshot (as an adult)", ages), "Boomerang (Child Link) or Hookshot (Adult Link)");
    assert.equal(linked("as a child: bombs, Boomerang; or as an adult: bombs", ages), "Child Link: bombs, Boomerang; or Adult Link: bombs");
    assert.equal(linked("read the note as an adult, then open the chest as a child", ages), "read the note as Adult Link, then open the chest as Child Link");
    assert.equal(linked("Hookshot · adult", ages), "Hookshot - Adult Link");
    assert.equal(linked("an adult tree", ages), "an adult tree", "a bare word inside a sentence stays");
    assert.equal(pins[0].reward, undefined, "no reward text and no drop name: none");
    const withDrop = cataloguePins(lines, ["Wood"], placed, (k) => texts[k] ?? null, (id) => (id === "00000000000000a1" ? "Ice Arrow" : undefined));
    assert.equal(withDrop[0].reward, "Ice Arrow", "what the chest holds, from the game's drop name");
    assert.equal(pins[0].typeLabel, "Chests");
    assert.equal(pins[1].at, undefined, "a line with no placement: listed, not on the map");
    const r = evaluateArea({ id: "Wood", name: "Wood", source: "t", pins }, {
      ...reader({ GhostShop_CouponNum: 0 }, "One"), line: (i) => (["done", "locked", "available", "done", null] as const)[i] ?? null,
    });
    assert.deepEqual(r.pins.map((p) => [p.state, p.line]), [["done", "done"], ["open", "available"], ["unknown", undefined]]);
    // the game's states quiet: the save's own word on the placements
    const quiet = evaluateArea({ id: "Wood", name: "Wood", source: "t", pins }, {
      ...reader({ GhostShop_CouponNum: 0, "IsTreasureBoxOpen.161": 1 }, "One"), line: () => null,
      placement: (id) => (id === "00000000000000c1" ? false : null),
    });
    assert.deepEqual(quiet.pins.map((p) => p.state), ["done", "unknown", "open"], "chest by its flag, Skulltula by its key, the Poe unknown");
    // a Big Poe sold: the Poe Collector's counter, as this game keeps it, though its line reads not done
    const sold = evaluateArea({ id: "Wood", name: "Wood", source: "t", pins }, {
      ...reader({ GhostShop_CouponNum: 100 }, "One"), line: (i) => (i === 2 ? "available" : "done"),
    });
    assert.equal(sold.pins[1].state, "done", "the first Big Poe: counter 100");
    // a line with no placement of its own goes to the facility its name speaks of (made-up flags)
    const fac = (flag: string) => ({ id: flag, map: "Wood_Child", position: [5, 0, 5] as [number, number, number],
      actor: "MapIconFacilityAnchor", params: { MapIconFacilityIsOpen: flag } });
    const doors = [fac("Wood_MiniGame_BombchuBowling_FirstTalk"), fac("HaveTalked_Animal_Frog_Blue"),
      fac("HavePlayedEvent.Dm_FairyFountain_Wood")];
    assert.equal(facilityOf({ id: "heart.wood.bombchu_bowling", kind: "heart" }, doors)?.id, doors[0].id);
    assert.equal(facilityOf({ id: "heart.wood.frogs_in_the_rain", kind: "heart" }, doors)?.id, doors[1].id, "frogs: Frog");
    assert.equal(facilityOf({ id: "fairy.wood.gift_of_improved_spin", kind: "fairy" }, doors)?.id, doors[2].id, "a fairy: the fountain");
    assert.equal(facilityOf({ id: "heart.wood.dampes_grave_visit", kind: "heart" }, doors), null, "no word in common: no place");
    // two fountains of one name on two maps (made-up): the line's own area's map breaks the tie
    const two = [{ ...fac("HavePlayedEvent.Dm_FairyFountain"), id: "f1", map: "Keep_Child" },
      { ...fac("HavePlayedEvent.Dm_FairyFountain_B"), id: "f2", map: "Tower" }];
    assert.equal(facilityOf({ id: "fairy.tower.gift_of_more", kind: "fairy", area: "Tower" }, two)?.id, "f2");
    assert.equal(facilityOf({ id: "fairy.keep.gift_of_less", kind: "fairy", area: "Keep" }, two)?.id, "f1");
    assert.equal(facilityOf({ id: "fairy.moat.gift_of_less", kind: "fairy", area: "Moat" }, two), null, "neither its map: still a tie");
    const withDoor = cataloguePins([{ id: "heart.wood.bombchu_bowling", kind: "heart", area: "Wood", place: "Wood", placements: [] }],
      ["Wood"], doors, () => null);
    assert.deepEqual([withDoor[0].at, withDoor[0].map], [[5, 0, 5], "Wood_Child"], "drawn at the facility's door");
    // a line with no placement reads its own test's flag while the states are quiet (made-up flags)
    assert.deepEqual(testRequirement("bool Got.Spin 0"), { flag: "Got.Spin" });
    assert.deepEqual(testRequirement("bool A 0/bool B 0"), { anyOf: [{ flag: "A" }, { flag: "B" }] });
    for (const t of ["enum Step D END", "bool A 1", "key 1234", "not bool A 0", "bool A 0/gs 12", "bool 12345 0", ""])
      assert.equal(testRequirement(t), null, `left to the states: ${t}`);
    const gift = cataloguePins([{ id: "fairy.wood.gift", kind: "fairy", area: "Wood", place: "Wood", placements: [] }],
      ["Wood"], doors, () => null, undefined, ["bool Got.Spin 0"]);
    const giftState = (save: Record<string, number>) => evaluateArea({ id: "Wood", name: "Wood", source: "t", pins: gift },
      { ...reader(save, "One"), line: () => null }).pins[0].state;
    assert.equal(giftState({ "Got.Spin": 1 }), "done", "the gift's flag set");
    assert.equal(giftState({ "Got.Spin": 0 }), "open", "not yet");
  } },

  // a kind the catalogue lacks, kept beside it: its pins named by the game's message after the actor, done by the
  // flag after the actor (made-up names)
  "catalogue: a group kept beside it makes pins of its own": { fake: true, run: async (_game, assert) => {
    const texts: Record<string, string> = { Thought_07_00: "A first line.", Thought_07_01: "A second." };
    const reader: ContentReader = {
      // (the same spot placed twice on the child's map and once on the adult's: one thought)
      placements: async (m, a) => (m === "Wood_Child"
        ? [{ id: "00000000000000f7", actor: "Spot_07", position: [1, 0, 1] },
          { id: "00000000000000f8", actor: "Spot_07", position: [1, 0, 1] }].filter((p) => !a || p.actor === a)
        : m === "Wood_Adult" ? [{ id: "00000000000000f9", actor: "Spot_07", position: [1, 0, 1] }].filter((p) => !a || p.actor === a)
        : null),
      actorName: async () => null, row: async () => null, mapName: async () => null,
      text: async (f, l) => (f === "Msg/Thoughts.msbt" ? texts[l] ?? null : null),
    };
    const area = await resolveArea({ id: "Wood", name: "Wood", maps: ["Wood_Child", "Wood_Adult"], source: "t",
      catalogue: { places: ["Wood"] },
      groups: [{ type: "thought", typeLabel: "Thought", select: { actors: ["Spot_07"] }, besideCatalogue: true, onePerActor: true,
        label: { messageOfActor: { file: "Msg/Thoughts.msbt", from: "Spot_", to: "Thought_" } },
        done: { flagOfActor: { from: "Spot_", to: "Read.Spot" } } }] },
      reader, undefined, async () => {}, { lines: async () => [], text: () => null });
    assert.equal(area.pins.length, 1, "one thought, though placed three times");
    const p = area.pins[0];
    assert.deepEqual([p.label, p.detail, p.typeLabel, p.requires, p.maps],
      ["A first line.", "A first line. A second.", "Thought", [{ flag: "Read.Spot07" }], ["Wood_Child", "Wood_Adult"]]);
    // a long first line: its first sentence, cut at a word
    assert.equal(shortName("Short and sweet. And more after it."), "Short and sweet.");
    const long = shortName("I ended up down in the depths of a place where a terrifying monster showed up out of nowhere");
    assert.ok(long.length <= 49 && long.endsWith("…") && !long.includes("  "), long);
    // a control's label: at most 256 bytes, whole characters (made-up text, two bytes a character)
    const cut = clip("é".repeat(300));
    assert.ok(utf8Bytes(cut) <= 240 && cut.endsWith("…"), `${cut.length}`);
    assert.equal(clip("short"), "short");
  } },

  // a shared id (Hero's Chronicle's rule): the n-th of the group's placements on a map, by id as a number, smallest first;
  // counted beside the area's completion; done by its placement (made-up ids and names)
  "pins: shared ids by placement rank": { fake: true, run: async (_game, assert) => {
    const reader: ContentReader = {
      placements: async (m, a) => (m === "Cave" ? [
        { id: "00000000000000a0", actor: "Token", position: [3, 0, 0] },
        { id: "000000000000000f", actor: "Token", position: [1, 0, 0] },
        { id: "0000000000000010", actor: "Other", position: [9, 0, 0] },
        { id: "00000000000000ff", actor: "Token", position: [2, 0, 0] }].filter((p) => !a || p.actor === a) : null),
      actorName: async () => null, row: async () => null, mapName: async () => null, text: async () => null,
    };
    const area = await resolveArea({ id: "Cave", name: "Cave", maps: ["Cave"], source: "t", catalogue: { places: ["Cave"] },
      groups: [{ type: "silver", typeLabel: "Silver", select: { actors: ["Token"] }, label: { text: "Silver" },
        done: { placement: true }, uncounted: true, besideCatalogue: true,
        shareIds: { Cave: ["s.cave.first", "s.cave.second", "s.cave.third"] } }] },
      reader, undefined, async () => {}, { lines: async () => [], text: () => null });
    const by = Object.fromEntries(area.pins.map((p) => [p.id, p.shareId]));
    assert.deepEqual(by, { "00000000000000a0": "s.cave.second", "000000000000000f": "s.cave.first",
      "00000000000000ff": "s.cave.third" }, "ranked by id, not by order or place");
    assert.ok(area.pins.every((p) => p.uncounted && p.requires[0] && "placement" in p.requires[0]));
  } },

  // one thing named after an item (a song): at its teacher's placement, or on no map when none is placed; done by its
  // flag (made-up names)
  "pins: one per item, placed or listed only": { fake: true, run: async (_game, assert) => {
    const reader: ContentReader = {
      placements: async (m) => (m === "Glade" ? [{ id: "00000000000000a1", actor: "Teacher", position: [5, 0, 7] }] : null),
      actorName: async (a) => (a === "Tune_A" ? "Tune A" : a === "Tune_B" ? "Tune B" : null),
      row: async () => null, mapName: async () => null, text: async () => null,
    };
    const area = await resolveArea({ id: "Glade", name: "Glade", maps: ["Glade"], source: "t", catalogue: { places: ["Glade"] },
      groups: [
        { type: "song", typeLabel: "Song", select: { actors: ["Teacher"] }, one: { item: "Tune_A" },
          done: { flag: "Got.Tune_A" }, uncounted: true, besideCatalogue: true },
        { type: "song", typeLabel: "Song", select: { actors: [] }, one: { item: "Tune_B" },
          done: { flag: "Got.Tune_B" }, uncounted: true, besideCatalogue: true }] },
      reader, undefined, async () => {}, { lines: async () => [], text: () => null });
    const [a, b] = area.pins;
    assert.deepEqual([a.id, a.label, a.at, a.requires], ["song:Tune_A", "Tune A", [5, 0, 7], [{ flag: "Got.Tune_A" }]], "at its teacher");
    assert.deepEqual([b.id, b.label, b.at, b.maps, b.requires], ["song:Tune_B", "Tune B", undefined, [], [{ flag: "Got.Tune_B" }]],
      "on no map, listed all the same");
    assert.ok(a.uncounted && b.uncounted);
  } },

  // a place the game marks with a facility anchor: its kind in the mod's words, done by the flag its anchor names, what
  // the keeper beside it sells (made-up names)
  "pins: places by their facility anchors, a shop's goods": { fake: true, run: async (_game, assert) => {
    const reader: ContentReader = {
      placements: async (m, a) => (m === "Town" ? [
        { id: "00000000000000b1", actor: "MapIconFacilityAnchor", position: [0, 0, 0],
          params: { MapIconAnchorType: 13, MapIconFacilityIsOpen: "Talked.Keeper" } },
        { id: "00000000000000b2", actor: "MapIconFacilityAnchor", position: [50, 0, 50], params: { MapIconAnchorType: 99 } },
        { id: "00000000000000b3", actor: "Keeper", position: [4, 0, 3] }].filter((p) => !a || p.actor === a) : null),
      actorName: async (a) => ({ Shop_Nut: "Deku Nuts", Shop_Seed: "Deku Seeds" } as Record<string, string>)[a] ?? null,
      row: async () => null, mapName: async () => null, text: async () => null,
      component: async (a, n) => (a === "Keeper" && n === "Shop" ? { GoodsList: [
        { Actor: "Work/Actor/Shop_Nut.engine__actor__ActorParam.gyml" }, { Actor: "Work/Actor/Shop_Seed.engine__actor__ActorParam.gyml" }] } : null),
    };
    const area = await resolveArea({ id: "Town", name: "Town", maps: ["Town"], source: "t", catalogue: { places: ["Town"] },
      groups: [{ type: "place", typeLabel: "Place", select: { actors: ["MapIconFacilityAnchor"], param: "MapIconFacilityIsOpen" },
        label: { placeKind: "MapIconAnchorType" }, done: { flagOfParam: "MapIconFacilityIsOpen" }, onePerPlace: true,
        uncounted: true, besideCatalogue: true, sellsFrom: { actors: ["Keeper"], near: 25 } }] },
      reader, undefined, async () => {}, { lines: async () => [], text: () => null });
    assert.equal(area.pins.length, 1, "an anchor naming no flag is not a place");
    const [p] = area.pins;
    assert.deepEqual([p.label, p.requires, p.detail], ["Kokiri Shop", [{ flag: "Talked.Keeper" }], "Sells: Deku Nuts, Deku Seeds"]);
  } },

  // made-up flags and families: the engine's rules, the unreadable ones shown rather than counted as 0, the medals
  "play data: sums, counts, single flags, rules and medals from the save": { fake: true, run: async (game, assert) => {
    const save: Record<string, number> = { "Kill.A": 3, "Kill.B": 0, "Kill.C": 12, "Met.X": 1, "Met.Y": 0, "Rupees": 250 };
    const big = Array.from({ length: 3000 }, (_, i) => `Seen.${i}`);
    for (let i = 0; i < 3000; i += 3) save[`Seen.${i}`] = 1;
    const read = {
      flag: (n: string) => (n in save ? save[n] : n.startsWith("Seen.") ? 0 : null),
      exp: (n: string) => (n === "Done_Exp" ? true : null),
      enumValue: () => null, enumValues: () => [], placement: () => null,
    };
    const spec: PlayDataSpec = {
      source: "test", stats: [
        { id: "kills", label: "Kills", section: "Battle", rule: { sum: "kills" } },
        { id: "kinds", label: "Kinds", section: "Battle", rule: { countSet: "kills" } },
        { id: "met", label: "Met", section: "People", rule: { countSet: "met" } },
        { id: "seen", label: "Seen", section: "Story", rule: { countSet: "seen" } },
        { id: "rupees", label: "Rupees", section: "Items", rule: { flag: "Rupees" } },
        { id: "done", label: "Done", section: "Story", rule: { exp: "Done_Exp" } },
        { id: "lost", label: "Lost", section: "Story", rule: { sum: "no-such-family" } },
        { id: "bag", label: "Bag", section: "Items", rule: { held: "Item_Bag" } },
        { id: "later", label: "Later", section: "Items", rule: { pending: "not found in the save yet" } },
      ],
      medals: [
        { id: "m1", label: "Kills", stat: "kills", tiers: [5, 10, 20, null] },
        { id: "m2", label: "Met", stat: "met", tiers: [2, 4, 6, 8] },
        { id: "m3", label: "Lost", stat: "lost", tiers: [1] },
        { id: "m4", label: "Unknown", stat: "kills" },
      ],
    };
    const families = { kills: ["Kill.A", "Kill.B", "Kill.C", "Kill.Gone"], met: ["Met.X", "Met.Y"], seen: big };
    const d = await evaluatePlayData(spec, families, read, async () => { await game.frames(1); },
      (item) => (item === "Item_Bag" ? 4 : null));
    const v = Object.fromEntries(d.stats.map((x) => [x.spec.id, [x.value, x.unreadable]]));
    assert.deepEqual(v.kills, [15, 1], "Kill.Gone can't be read: left out and counted as unreadable");
    assert.deepEqual(v.kinds, [2, 1]);
    assert.deepEqual(v.met, [1, 0]);
    assert.deepEqual(v.seen, [1000, 0]);
    assert.deepEqual(v.rupees, [250, 0]);
    assert.deepEqual(v.done, [1, 0]);
    assert.equal(v.lost[0], null);
    assert.deepEqual(v.bag, [4, 0]);
    assert.equal(v.later[0], null);
    assert.equal(d.stats.find((x) => x.spec.id === "later")!.why, "not found in the save yet");
    assert.deepEqual(d.medals.map((m) => [m.tier, m.next]), [[2, 20], [0, 2], [null, null], [null, null]]);
  } },

  // a made-up frame: a point on the picture whichever way it lies, the drawn part filling a box, the game's icons
  "map frame: the projection, the fit, the icons": { fake: true, run: async (_game, assert) => {
    const f: MapFrame = { location: "Wood", picture: "Wood_00", left: -100, right: 100, top: -50, bottom: 50,
      drawn: { left: 0.25, top: 0.25, right: 0.75, bottom: 0.75 }, floors: [] };
    assert.deepEqual(project(f, 0, 0), { u: 0.5, v: 0.5 }, "the middle");
    assert.deepEqual(project(f, 100, 50), { u: 1, v: 1 }, "the right and bottom edges");
    assert.deepEqual(project({ ...f, left: 100, right: -100 }, -100, 50), { u: 1, v: 1 }, "a picture lying the other way");
    // the drawn part (half of 200 x 100 world units: 100 x 50) fills a 400 x 400 box by its width: 4 px a unit
    const fit = fitPicture(f, 400, 400);
    assert.deepEqual(fit, { x: -200, y: 0, w: 800, h: 400 }, "the drawn part centred: 100 px above and below it");
    const p = project(f, -50, -25);   // (the drawn part's top left corner)
    assert.deepEqual([fit.x + p.u * fit.w, fit.y + p.v * fit.h], [0, 100]);
    assert.equal(iconSrc("chest", "open", false), "mapIcon:MapIconTreasure_00/MapIconTreasure_01");
    assert.equal(iconSrc("chest", "done", false), "mapIcon:MapIconTreasure_01/MapIconTreasure_00", "taken: the game's checked icon");
    assert.equal(iconSrc("skulltula", "open", true), "mapIcon:MapIconCollectSkullSign_00/MapIconCollectSkullSignCheck_00?grey", "not yet: grey");
    assert.equal(iconSrc("poe", "done", false), "mapIcon:MapIconGhostShop_00");
    assert.equal(iconSrc("chest", "unknown", false), null, "unknown: a dot, no icon");
    assert.equal(iconSrc("story", "open", false), null);
    // a map with no picture: our own frame round its pins, square, a tenth wider each way
    const own = framePins([[0, 0, 0], [100, 0, 50]])!;
    assert.deepEqual([own.left, own.right, own.top, own.bottom], [-10, 110, -35, 85]);
    assert.equal(framePins([[0, 0, 0]]), null, "one place: no frame");
  } },

  // our redrawn maps: shown only once registered (and, by floors, once every floor's height is), as frames of their own
  "map: a redrawn map is drawn only once it is registered": { fake: true, run: async (_game, assert) => {
    const at = { left: -100, right: 100, top: -50, bottom: 150 };
    const table: Record<string, Redraw> = {
      Area: { image: "images/maps/a.png", at },
      Unplaced: { image: "images/maps/b.png", at: null },
      Floors: { floors: [{ name: "2F", image: "f2.png", small: "f2s.png", y: 100 },
        { name: "1F", image: "f1.png", small: "f1s.png", y: 0 }], at },
      HalfFloors: { floors: [{ name: "2F", image: "f2.png", small: "f2s.png", y: null }], at },
    };
    const area = redrawFrame("Area", table)!;
    assert.equal(area.picture, "images/maps/a.png");
    assert.equal(area.own, true, "the mod's own picture, not the game's");
    assert.deepEqual([area.left, area.right, area.top, area.bottom], [-100, 100, -50, 150]);
    assert.equal(redrawFrame("Unplaced", table), null, "not registered: not shown");
    assert.equal(redrawFrame("HalfFloors", table), null, "a floor with no height: not shown");
    assert.equal(redrawFrame("Nothing", table), null);
    const fl = redrawFrame("Floors", table)!;
    assert.equal(fl.picture, null);
    assert.deepEqual(fl.floors.map((f) => [f.name, f.main, f.small]), [["2F", "f2.png", "f2s.png"], ["1F", "f1.png", "f1s.png"]]);
    assert.equal(floorOf(fl.floors, { at: [0, 120, 0] }), 0, "high up: the top floor, by height");
    assert.equal(floorOf(fl.floors, { at: [0, 20, 0] }), 1);
    for (const [map, r] of Object.entries(REDRAWS))
      for (const f of r.floors ?? []) assert.ok(f.image.startsWith("images/maps/") && f.small.startsWith("images/maps/"), map);
    // (a floor by room, before its height: a tower whose floors overlap in height)
    const tower = redrawFrame("Tower", { Tower: { at, floors: [
      { name: "3F", image: "a.png", small: "as.png", y: 50, rooms: [7] },
      { name: "2F", image: "b.png", small: "bs.png", y: 40, rooms: [6] },
      { name: "1F", image: "c.png", small: "cs.png", y: -1000 }] } })!;
    assert.equal(tower.floors[floorOf(tower.floors, { at: [0, 55, 0], room: 6 })].name, "2F", "its room, though higher");
    assert.equal(tower.floors[floorOf(tower.floors, { at: [0, 45, 0] })].name, "2F", "no room: by height");
    assert.equal(tower.floors[floorOf(tower.floors, { at: [0, 5, 0], room: 1 })].name, "1F");
    // (a pin with only its height takes the floor of a settled pin about it: a scarecrow at B3's height among B4's rooms)
    const temple = redrawFrame("Temple", { Temple: { at, floors: [
      { name: "B3", image: "a.png", small: "as.png", y: 45 },
      { name: "B4", image: "b.png", small: "bs.png", y: -1000, rooms: [18] }] } })!;
    const crow = { at: [-157.3, 52.5, -29.8] as [number, number, number] };
    const master = { at: [-171.8, 41.3, -38.3] as [number, number, number], room: 18 };
    const far = { at: [40, 52.5, 40] as [number, number, number] };
    assert.equal(temple.floors[floorOf(temple.floors, crow)].name, "B3", "alone: by height");
    assert.equal(temple.floors[floorOf(temple.floors, crow, [crow, master])].name, "B4", "by the settled pin beside it");
    assert.equal(temple.floors[floorOf(temple.floors, far, [far, master])].name, "B3", "none near: by height");
    const door = { ...crow, mapLabel: { turn: 0 } };
    assert.equal(temple.floors[floorOf(temple.floors, door, [door, master])].name, "B3", "an exit: by its height, never a neighbour's");
    // (an area drawn on another's map, by area and map; where the drawing names its exits itself, ours aren't drawn)
    const shared: Record<string, Redraw> = {
      Field: { image: "images/maps/field.png", at },
      "Lake/Field": { image: "images/maps/lake.png", at, baked: [{ left: 0.5, top: 0, right: 1, bottom: 0.5 }] },
    };
    assert.equal(redrawFrame("Field", shared)!.picture, "images/maps/field.png", "the map's own");
    assert.equal(redrawFrame("Field", shared, "Lake")!.picture, "images/maps/lake.png", "the area's, on that map");
    assert.equal(redrawFrame("Field", shared, "Other")!.picture, "images/maps/field.png", "another area: the map's");
    const lakeFrame = redrawFrame("Field", shared, "Lake")!;
    const exit = (id: string, x: number, z: number) => ({ pin: { id, type: "exit", label: id, requires: [], at: [x, 0, z] as [number, number, number],
      map: "Field", maps: ["Field"], mapLabel: { turn: 0 }, info: true }, state: "unknown" as const });
    const placedExits = placePins(lakeFrame, { id: "Lake", name: "Lake", draft: false, done: 0, unknown: 2, total: 0, byType: [],
      pins: [exit("baked", 50, 0), exit("ours", -50, 100)] } as unknown as AreaResult, "Field", null, 800, 800);
    assert.deepEqual(placedExits.map((p) => p.id), ["ours"], "the exit the drawing names (top right) not drawn again; the other drawn");
  } },

  // the right stick's walk: the nearest pin that way, straight ahead beating a closer one off to the side
  "map: a push of the stick goes to the pin that way": { fake: true, run: async (_game, assert) => {
    const pin = (id: string, x: number, y: number) => ({ id, label: id, type: "chest", state: "open" as const, x, y });
    const a = pin("a", 100, 100), right = pin("right", 300, 105), up = pin("up", 105, 20), offside = pin("off", 160, 160);
    const pins = [a, right, up, offside];
    assert.equal(nextPin(pins, a, 1, 0)?.id, "right", "straight right beats the closer pin down-right");
    assert.equal(nextPin(pins, a, 0, -1)?.id, "up");
    assert.equal(nextPin(pins, a, 1, 1)?.id, "off", "diagonal: the one on the diagonal");
    assert.equal(nextPin(pins, a, -1, 0), null, "nothing to the left");
    assert.equal(nextPin(pins, null, 1, 0, 200, 200)?.id, "right", "with none selected: from the middle");
    const lone = pin("lone", 150, 150);
    assert.equal(nextPin([a, lone], a, 1, 0.3)?.id, "lone", "only off to the side (about 45 degrees): still reached");
    assert.equal(nextPin(pins, a, 0, 0), null);
  } },
  // a dungeon's floors (made-up): one floor a pin, by its placements, else its room, else its height
  "map frame: each pin on one floor": { fake: true, run: async (_game, assert) => {
    const floors = [
      { name: "2F", back: null, main: null, places: ["a"], rooms: [3], y: 10 },
      { name: "1F", back: null, main: null, places: ["b"], rooms: [1, 3], y: 0 },
      { name: "B1", back: null, main: null, places: [], rooms: [7], y: -10 },
    ];
    assert.equal(floorOf(floors, { placements: ["b"], room: 7, at: [0, 20, 0] }), 1, "its placement's floor first");
    assert.equal(floorOf(floors, { placements: ["z"], room: 7 }), 2, "then its room");
    assert.equal(floorOf(floors, { room: 3 }), 0, "a room on two floors: the first");
    assert.equal(floorOf(floors, { at: [0, 4, 0] }), 1, "then its height: 1F starts at 0");
    assert.equal(floorOf(floors, { at: [0, -50, 0] }), -1, "below every floor: none");
    assert.equal(floorOf([{ name: "1F", back: null, main: null, places: [] }], { at: [0, 0, 0] }), -1, "nothing tells");
  } },
  // All in a dungeon (made-up frame): every floor drawn out, each its own cell, none overlapping, inside the box
  "map frame: All lays every floor out": { fake: true, run: async (_game, assert) => {
    const fl = (name: string) => ({ name, back: `${name}_b`, main: `${name}_m`, places: [] as string[] });
    const frame: MapFrame = { location: "D", picture: "D_all", left: 0, right: 100, top: 0, bottom: 100,
      drawn: { left: 0, top: 0, right: 1, bottom: 1 }, floors: [fl("2F"), fl("1F"), fl("B1"), fl("B2")] };
    const all = layoutCells(frame, null, 1000, 600);
    assert.deepEqual(all.map((c) => c.floor), [0, 1, 2, 3], "every floor, top first");
    for (const c of all) assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= 1000.5 && c.y + c.h <= 600.5 && c.w > 0 && c.h > 0, JSON.stringify(c));
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j];
      assert.ok(a.x + a.w <= b.x + 0.5 || b.x + b.w <= a.x + 0.5 || a.y + a.h <= b.y + 0.5 || b.y + b.h <= a.y + 0.5, `${i} and ${j} overlap`);
    }
    assert.deepEqual(layoutCells(frame, frame.floors[2], 1000, 600), [{ floor: 2, x: 0, y: 0, w: 1000, h: 600 }], "a floor: the whole box");
    assert.deepEqual(layoutCells({ ...frame, floors: [] }, null, 1000, 600), [{ floor: -1, x: 0, y: 0, w: 1000, h: 600 }], "an area: its map");
  } },
  // a small floor fills its box (made-up frame): the drawn part narrowed round its pins, never past the whole's
  "map frame: a floor's own view round its pins": { fake: true, run: async (_game, assert) => {
    const f: MapFrame = { location: "D", picture: null, left: 0, right: 100, top: 0, bottom: 100,
      drawn: { left: 0, top: 0, right: 1, bottom: 1 }, floors: [] };
    assert.deepEqual(floorView(f, []).drawn, f.drawn, "no pins: as it is");
    const v = floorView(f, [[40, 0, 40], [60, 0, 50]]).drawn;
    assert.ok(v.left <= 0.4 && v.right >= 0.6 && v.top <= 0.4 && v.bottom >= 0.5, JSON.stringify(v));
    assert.ok(v.right - v.left >= 0.35 - 1e-9 && v.bottom - v.top >= 0.35 - 1e-9, "at least 35% across and down");
    const edge = floorView(f, [[1, 0, 99]]).drawn;
    assert.ok(edge.left >= 0 && edge.bottom <= 1 && edge.right - edge.left >= 0.35 - 1e-9, `kept inside: ${JSON.stringify(edge)}`);
  } },
  // a dungeon's view (made-up frame): the game's box widened to the pins near it, never narrowed, a far place left out
  "map frame: a dungeon's view takes in its pins": { fake: true, run: async (_game, assert) => {
    const f: MapFrame = { location: "D", picture: "D_all", left: 0, right: 100, top: 0, bottom: 100,
      drawn: { left: 0.35, top: 0.07, right: 0.64, bottom: 0.59 }, floors: [] };
    assert.equal(dungeonView(f, [[50, 0, 30]]), f, "every pin inside: the game's box as it is");
    const none = dungeonView({ ...f, picture: null }, [[50, 0, 30]]).drawn;
    assert.ok(none.bottom > 0.59 + 0.05 && none.left < 0.35 - 0.03, `no whole picture: a wider margin ${JSON.stringify(none)}`);
    const v = dungeonView(f, [[28, 0, 30], [71, 0, 64], [49, 0, -17.6]]).drawn;
    assert.ok(v.left < 0.28 && v.right > 0.71 && v.bottom > 0.64, `widened: ${JSON.stringify(v)}`);
    assert.ok(v.top > 0, "the arena far above (v -0.176) left out");
    assert.ok(v.left <= 0.35 && v.right >= 0.64 && v.top <= 0.07 && v.bottom >= 0.59, "never narrower than the game's box");
  } },
  // Gossip Stones (made-up names): one pin a stone though each era places it, named by its rumor, never counted
  "gossip: one pin a stone, to find, not counted": { fake: true, run: async (_game, assert) => {
    const stone = (id: string, map: string) => ({ id, actor: "Stone_A", name: "RUMOR_WOOD_01", position: [3, 0, 4] });
    const reader: ContentReader = {
      placements: async (m, a) => (m === "Wood_Child" || m === "Wood_Adult"
        ? [stone(m === "Wood_Child" ? "00000000000000c1" : "00000000000000c2", m)].filter((p) => !a || p.actor === a) : null),
      actorName: async () => null, row: async () => null, mapName: async () => null,
      text: async (f, l) => (f === "Msg/Rumors.msbt" && l === "RUMOR_WOOD_01" ? "They say a mole digs here. Only at night, though." : null),
    };
    const area = await resolveArea({ id: "Wood", name: "Wood", maps: ["Wood_Child", "Wood_Adult"], source: "t",
      catalogue: { places: ["Wood"] },
      groups: [{ type: "gossip", typeLabel: "Gossip Stones", select: { actors: ["Stone_A"] }, label: { messageOfName: "Msg/Rumors.msbt" },
        done: { unreadable: "nothing in the save" }, onePerName: true, info: true, besideCatalogue: true }] },
      reader, undefined, async () => {}, { lines: async () => [], text: () => null });
    assert.equal(area.pins.length, 1, "one stone, though placed in both eras");
    const p = area.pins[0];
    assert.deepEqual([p.label, p.detail, p.info, p.maps], ["They say a mole digs here.", "They say a mole digs here. Only at night, though.", true, ["Wood_Child", "Wood_Adult"]]);
    const r = evaluateArea(area, { flag: () => 0, exp: () => null, enumValue: () => null, enumValues: () => [], placement: () => null });
    assert.deepEqual([r.total, r.unknown, r.percent, r.byType[0].total, r.byType[0].info], [0, 0, 0, 1, true], "found, never counted");
  } },
  // grottos (made-up names): one pin a spot though each era places it, "Grotto", hidden when a cover sits on it
  "grottos: one pin a spot, a covered one hidden": { fake: true, run: async (_game, assert) => {
    const all = [
      { id: "00000000000000d1", actor: "Hole", position: [10, 5, 10], map: "W_Child" },
      { id: "00000000000000d2", actor: "Hole", position: [10.2, 5, 9.9], map: "W_Adult" },
      { id: "00000000000000d3", actor: "Hole", position: [40, 5, 0], map: "W_Child" },
      { id: "00000000000000e1", actor: "Cover", position: [40.3, 5.5, 0.2], map: "W_Child" },
    ];
    const reader: ContentReader = {
      placements: async (m, a) => all.filter((p) => p.map === m && (!a || p.actor === a)).map(({ map: _m, ...p }) => p),
      actorName: async () => null, row: async () => null, mapName: async () => null, text: async () => null,
    };
    const area = await resolveArea({ id: "W", name: "W", maps: ["W_Child", "W_Adult"], source: "t",
      groups: [{ type: "grotto", typeLabel: "Grottos", select: { actors: ["Hole"] }, label: { text: "Hidden Hole" },
        done: { unreadable: "nothing in the save" }, onePerPlace: true, coveredBy: ["Cover"], info: true }] }, reader);
    assert.equal(area.pins.length, 2, "two spots, though three placements");
    assert.deepEqual(area.pins.map((p) => [p.label, !!p.detail, p.info, !!p.covered]), [["Hidden Hole", false, true, false], ["Hidden Hole", true, true, true]]);
    assert.deepEqual(area.pins[0].maps, ["W_Child", "W_Adult"], "the first on both eras' maps");
  } },
  // our own icons, for the kinds the game has none of: the read thought's check, a covered grotto's lid
  "map: our own icons": { fake: true, run: async (_game, assert) => {
    assert.equal(ownIcon("thought", "open", false), "images/icons/thought.png");
    assert.equal(ownIcon("thought", "done", false), "images/icons/thought-read.png");
    assert.equal(ownIcon("grotto", "unknown", true), "images/icons/grotto-covered.png");
    assert.equal(ownIcon("grotto", "unknown", false), "images/icons/grotto.png");
    assert.equal(ownIcon("chest", "open", false), null, "a kind the game has an icon of: the game's");
  } },
  // scarecrows, scrubs, exits (made-up names): done by the flag named after the spot, what a scrub sells, a place's name
  "scarecrows, scrubs and exits": { fake: true, run: async (_game, assert) => {
    const all = [
      { id: "00000000000000f1", actor: "Crow", name: "CROW_W_01", position: [1, 0, 1] },
      { id: "00000000000000f2", actor: "Scrub", position: [5, 0, 5], params: { ShopItemActorName0: "Nut", ShopItemActorName1: "Seed" } },
      { id: "00000000000000f3", actor: "Exit", position: [9, 0, 9], params: { Location: "Town", IconRotate: 90 } },
    ];
    const reader: ContentReader = {
      placements: async (m, a) => (m === "W" ? all.filter((p) => !a || p.actor === a) : null),
      actorName: async (a) => ({ Nut: "Deku Nuts", Seed: "Deku Seeds", Scrub: "Business Scrub" } as Record<string, string>)[a] ?? null,
      row: async () => null, mapName: async () => null,
      text: async (f, l) => (f === "LocationMsg/Location.msbt" && l === "Town" ? "Castle Town" : null),
    };
    const area = await resolveArea({ id: "W", name: "W", maps: ["W"], source: "t", groups: [
      { type: "scarecrow", select: { actors: ["Crow"] }, label: { text: "Scarecrow Spot" }, done: { flagOfName: "Appear_" } },
      { type: "scrub", select: { actors: ["Scrub"] }, label: { actor: true }, done: { unreadable: "-" }, info: true,
        sells: ["ShopItemActorName0", "ShopItemActorName1", "ShopItemActorName2"] },
      { type: "exit", select: { actors: ["Exit"] }, label: { placeOfParam: "Location" }, done: { unreadable: "-" },
        mapLabel: { turn: "IconRotate" }, info: true },
    ] }, reader);
    const [crow, scrub, exit] = area.pins;
    assert.deepEqual(crow.requires, [{ flag: "Appear_CROW_W_01" }]);
    assert.deepEqual([scrub.label, scrub.detail], ["Business Scrub", "Sells: Deku Nuts, Deku Seeds"]);
    assert.deepEqual([exit.label, exit.mapLabel, exit.info], ["Castle Town", { turn: 270 }, true], "IconRotate 90 is counter-clockwise: west");
    const r = evaluateArea(area, { flag: () => 0, exp: () => null, enumValue: () => null, enumValues: () => [], placement: () => null });
    assert.deepEqual(r.byType.map((t) => t.type), ["scarecrow", "scrub"], "an exit is no kind to tally");
  } },
  // exits (made-up anchors): a Location that is the area itself gives way to its link; an anchor with nothing named by
  // the arrival point beside it (`<map>_From<place>`); one with none (a loop: sends one off, nobody arrives) not
  // drawn, nor a hidden one; an arrow with no IconRotate measured, to the nearest quarter
  // the exits measured where the app draws them: every one of Hyrule Field's and Sacred Grove's, each inside its map
  "exits: measured where the app draws them": { fake: true, run: async (_game, assert) => {
    const field = ["Market", "KakarikoVillage", "ZoraRiver", "KokiriForest", "LakeHylia", "LonLonRanch", "GerudoValley"];
    for (const k of field) {
      const at = APP_EXITS[`HyruleField/${k}`];
      assert.ok(at, `Hyrule Field's way to ${k}`);
      // (inside Hyrule Field's map picture: x -534 to 488, z -171 to 565)
      assert.ok(at[0] > -534 && at[0] < 488 && at[1] > -171 && at[1] < 565, `${k} inside the map`);
    }
    for (const k of ["ForestTemple", "LostWood"]) assert.ok(APP_EXITS[`SacredGrove/${k}`], `Sacred Grove's way to ${k}`);
    assert.equal(Object.keys(APP_EXITS).length, 27, "kept short: only where the game's data doesn't put it right");
  } },
  // the nearest not yet got from where Link stands (made-up pins): open ones on his map, gettable first, nearest first
  "nearest not yet got": { fake: true, run: async (_game, assert) => {
    const pin = (id: string, x: number, z: number, map = "M") => ({ id, type: "chest", label: id, requires: [], at: [x, 0, z] as [number, number, number], map, maps: [map] });
    const r = { id: "A", name: "A", draft: false, done: 1, unknown: 0, total: 5, percent: 20, byType: [], pins: [
      { pin: pin("far", 0, -100), state: "open" as const, line: "available" as const },
      { pin: pin("near", 10, 0), state: "open" as const, line: "available" as const },
      { pin: pin("locked", 1, 1), state: "open" as const, line: "locked" as const },
      { pin: pin("got", 2, 0), state: "done" as const },
      { pin: pin("elsewhere", 1, 0, "Other"), state: "open" as const },
    ] } as unknown as AreaResult;
    const n = nearestOpen(r, { map: "M", at: [0, 0, 0] }, "M");
    assert.deepEqual(n.map((x) => [x.id, x.way, Math.round(x.distance)]), [["near", "E", 10], ["far", "N", 100], ["locked", "SE", 1]],
      "gettable first, nearest first; the got one and the one on another map left out");
    assert.deepEqual(nearestOpen(r, { map: "Other", at: [0, 0, 0] }, "M"), [], "Link on another map: none");
    assert.deepEqual(nearestOpen(r, null, "M"), [], "Link not seen yet: none");
    assert.deepEqual([wayTo(0, 0, 0, -5), wayTo(0, 0, 5, 5), wayTo(0, 0, -5, 0)], ["N", "SE", "W"]);
  } },
  // an exit's name beyond its chevron's tip, out the way it points
  "exits: names set beyond the chevron": { fake: true, run: async (_game, assert) => {
    assert.deepEqual(exitLabelAt({ x: 100, y: 100 }, 270), { x: 82, y: 89, align: "end" }, "left: ends left of it");
    assert.deepEqual(exitLabelAt({ x: 100, y: 100 }, 90), { x: 118, y: 89, align: "start" }, "right: starts right of it");
    assert.deepEqual(exitLabelAt({ x: 100, y: 100 }, 0), { x: 100, y: 62, align: "center" }, "up: above it");
    assert.deepEqual(exitLabelAt({ x: 100, y: 100 }, 180).align, "center");
    assert.ok(exitLabelAt({ x: 100, y: 100 }, 180).y > 100, "down: below it");
    // (at the canvas's edge: the name on the chevron's other side, the chevron where it is)
    const box = { w: 800, h: 600 };
    assert.deepEqual(exitLabelAt({ x: 400, y: 16 }, 30, box, "Hyrule Field"), { x: 409, y: 32, align: "center" }, "up at the top: below it");
    assert.equal(exitLabelAt({ x: 400, y: 590 }, 180, box, "Kokiri Forest").y, 590 - 38, "down at the bottom: above it");
    assert.deepEqual(exitLabelAt({ x: 790, y: 300 }, 90, box, "Gerudo Fortress"), { x: 772, y: 289, align: "end" }, "right at the right edge: left of it");
    assert.deepEqual(exitLabelAt({ x: 10, y: 300 }, 270, box, "Evil Desert Colossus"), { x: 28, y: 289, align: "start" }, "left at the left edge: right of it");
    assert.deepEqual(exitLabelAt({ x: 400, y: 300 }, 90, box, "Gerudo Fortress"), { x: 418, y: 289, align: "start" }, "room enough: as before");
  } },
  "exits: links, arrivals, hidden, loops": { fake: true, run: async (_game, assert) => {
    const all = [
      { id: "00000000000000e1", actor: "Exit", position: [-40, 0, 0], rotation: [0, 90, 0], params: {} },
      { id: "00000000000000e2", actor: "Exit", position: [40, 0, 0], params: { Location: "Woods", IconRotate: 90 }, links: ["00000000000000d2"] },
      { id: "00000000000000e3", actor: "Exit", position: [0, 0, 40], params: {} },
      { id: "00000000000000e4", actor: "Exit", position: [0, 0, -40], params: { Location: "Town", IsVisible: false } },
      { id: "00000000000000e5", actor: "Exit", position: [20, 0, -20], params: {} },
      { id: "00000000000000e6", actor: "Exit", position: [20, 0, 20], params: { Location: "Town", IconRotate: 135 } },
      // (its way out: the scene change to Town, out at the edge; another to elsewhere, nearer, not taken)
      { id: "00000000000000c1", actor: "FieldAndDungeonEntranceEventRequestActor", position: [34, 0, 44], params: { NextBancParamNameChild: "Town" } },
      { id: "00000000000000c2", actor: "FieldAndDungeonEntranceEventRequestActor", position: [22, 0, 22], params: { NextBancParamNameChild: "Elsewhere" } },
      { id: "00000000000000e7", actor: "Exit", position: [-20, 0, -30], rotation: [90, 0, 0], params: {} },
      { id: "00000000000000d1", actor: "StartPos", name: "W_FromColossus", position: [-36, 0, 1.5] },
      { id: "00000000000000d2", actor: "Area", position: [90, 0, 0], params: { Where: "Fort" } },
      { id: "00000000000000d3", actor: "Gate", position: [0, 0, 44], params: { Next: "Colossus_Child" } },
      { id: "00000000000000d4", actor: "StartPos", name: "W_FromFort_Adult", position: [-20, 0, -26] },
      // (a way-out actor over a bare anchor: where it sends one, its arrow from the StartPos inside; and a loop's)
      { id: "00000000000000e8", actor: "Exit", position: [60, 0, 60], params: {} },
      { id: "00000000000000d5", actor: "Go", position: [60, 12, 60], params: { FirstEventName: "Go", NextBancParamNameChild: "Fort" } },
      { id: "00000000000000d6", actor: "StartPos", position: [60, 0, 55] },
      { id: "00000000000000e9", actor: "Exit", position: [-60, 0, 60], params: {} },
      { id: "00000000000000d7", actor: "Go", position: [-60, 12, 60], params: { FirstEventName: "Go_W", NextBancParamNameChild: "Fort" } },
      { id: "00000000000000d8", actor: "StartPos", name: "W_FromColossus", position: [-60, 0, 56] },
    ];
    const reader: ContentReader = {
      placements: async (m, a) => (m === "W" ? all.filter((p) => !a || p.actor === a) : null),
      actorName: async () => null, row: async () => null,
      mapName: async (m) => ({ Colossus_Child: "Colossus", W: "Woods" } as Record<string, string>)[m] ?? null,
      text: async (f, l) => (f === "LocationMsg/Location.msbt" ? ({ Town: "Castle Town", Fort: "Fortress", Woods: "Woods" } as
        Record<string, string>)[l] ?? null : null),
    };
    const area = await resolveArea({ id: "W", name: "W", maps: ["W"], source: "t", groups: [
      { type: "exit", select: { actors: ["Exit"] }, label: { placeOfParam: "Location" }, done: { unreadable: "-" },
        mapLabel: { turn: "IconRotate" }, info: true },
    ] }, reader);
    assert.deepEqual(area.pins.map((p) => [p.label, p.mapLabel!.turn]),
      [["Colossus", 270], ["Fortress", 90], ["Castle Town", 225], ["Fortress", 0], ["Fortress", 180]],
      "by arrival (its map in an era; its place names' key, era cut off), by link over its own name (its IconRotate, facing its own name, turned round: east), IconRotate kept, by the way-out actor over it; the loops (its event the map's own) and the hidden one not drawn");
    // (an area that is a zone of another's map: the map's name is not its own, so its way back to that map is drawn)
    const lake = await resolveArea({ id: "L", name: "Lake", maps: ["F"], zone: { in: "Lake" }, source: "t", groups: [
      { type: "exit", select: { actors: ["Exit"] }, label: { placeOfParam: "Location" }, done: { unreadable: "-" },
        mapLabel: { turn: "IconRotate" }, info: true },
    ] }, {
      placements: async (m, a) => (m === "F" ? [
        { id: "00000000000000f1", actor: "Exit", position: [0, 0, 0], params: { Location: "Lake", IconRotate: 150 }, links: ["00000000000000f2"] },
        { id: "00000000000000f2", actor: "Area", position: [0, 0, 5], params: { Location: "Field" } },
        { id: "00000000000000f3", actor: "LocationArea", position: [0, 0, 0], scale: [20, 20, 20], params: { Location: "Lake" } },
        // (the field's own anchor just outside the lake, linked to the lake's zone: a way in, but the lake draws its own)
        { id: "00000000000000f4", actor: "Exit", position: [0, 0, -25], params: { Location: "Field", IconRotate: 325 }, links: ["00000000000000f3"] },
      ].filter((p) => !a || p.actor === a) : null),
      actorName: async () => null, row: async () => null,
      mapName: async (m) => (m === "F" ? "Field" : null),
      text: async (f, l) => (f === "LocationMsg/Location.msbt" ? ({ Lake: "Lake", Field: "Field" } as Record<string, string>)[l] ?? null : null),
    });
    assert.deepEqual(lake.pins.map((p) => [p.label, p.mapLabel!.turn]), [["Field", 30]],
      "a zone's way back to the map it is drawn on: named by its link, its IconRotate turned round; the field's anchor outside, of the same name, not drawn twice");
    // (a zone with no anchor of its own: the anchor just outside it, linked to its zone, is its way out, at its own place)
    const ranch = await resolveArea({ id: "R", name: "Ranch", maps: ["F"], zone: { in: "Ranch" }, source: "t", groups: [
      { type: "exit", select: { actors: ["Exit"] }, label: { placeOfParam: "Location" }, done: { unreadable: "-" },
        mapLabel: { turn: "IconRotate" }, info: true },
    ] }, {
      placements: async (m, a) => (m === "F" ? [
        { id: "00000000000000a1", actor: "LocationArea_Ranch", position: [0, 0, 0], scale: [10, 10, 10], params: { Location: "Ranch" } },
        { id: "00000000000000a2", actor: "LocationArea", position: [0, 0, 0], scale: [10, 10, 10], params: { Location: "Ranch" } },
        { id: "00000000000000a3", actor: "Exit", position: [0, 0, -15], params: { Location: "Field", IconRotate: 350 }, links: ["00000000000000a1"] },
        { id: "00000000000000a4", actor: "Exit", position: [40, 0, 0], params: { Location: "Town", IconRotate: 90 } },
      ].filter((p) => !a || p.actor === a) : null),
      actorName: async () => null, row: async () => null, mapName: async (m) => (m === "F" ? "Field" : null),
      text: async (f, l) => (f === "LocationMsg/Location.msbt" ? ({ Ranch: "Ranch", Field: "Field", Town: "Town" } as Record<string, string>)[l] ?? null : null),
    });
    assert.deepEqual(ranch.pins.map((p) => [p.label, p.mapLabel!.turn, p.at]), [["Field", 10, [0, 0, -15]]],
      "the ranch's way out: the field's anchor at its gate, linked to its zone, named by its own Location, at its own place; an exit elsewhere on the map not taken");
    assert.deepEqual(area.pins.find((p) => p.label === "Castle Town")!.at, [34, 0, 44], "drawn at its way out, not its anchor");
    assert.deepEqual(area.pins.find((p) => p.label === "Colossus")!.at, [-40, 0, 0], "no way out of its name near: its anchor");
    const own = await resolveArea({ id: "W", name: "W", maps: ["W"], source: "t", groups: [
      { type: "exit", select: { actors: ["Exit"] }, label: { placeOfParam: "Location" }, done: { unreadable: "-" },
        mapLabel: { turn: "IconRotate", ownOnly: true }, info: true },
    ] }, reader);
    assert.deepEqual(own.pins.map((p) => p.label), ["Fortress", "Castle Town"], "own names only: no bare anchor");
    assert.equal(exitTurn(undefined, [0, 69, 0]), 291, "no IconRotate, nothing to measure from: the anchor's turn, read as an IconRotate");
    assert.equal(Math.round(exitTurn(undefined, [-180, 18.7894, -180])), 199, "a turned-over anchor read as the game's IconRotate is");
    assert.equal(exitTurn(undefined, [0, 0, 0], [7.1, 4.2]), 90, "measured: to the nearest quarter");
    assert.equal(exitTurn(45, [0, 90, 0], [1, 0]), 315, "IconRotate first, counter-clockwise");
    assert.deepEqual([exitTurn(90), exitTurn(270), exitTurn(355), exitTurn(180)], [270, 90, 5, 180], "Kokiri Forest's west way out, Kakariko's east and north ones, a dungeon's door");
  } },
  // the Display Filters (made-up pins): a hidden kind out, done ones out when Incomplete only, a pin to find kept
  "filters: kinds hidden, incomplete only": { fake: true, run: async (_game, assert) => {
    const pin = (id: string, type: string, info = false) => ({ id, type, label: id, requires: [], ...(info ? { info: true } : {}) });
    const r = { id: "A", name: "A", draft: false, done: 1, unknown: 0, total: 2, percent: 50, byType: [], key: "",
      pins: [{ pin: pin("c1", "chest"), state: "done" as const }, { pin: pin("c2", "chest"), state: "open" as const },
        { pin: pin("g1", "gossip", true), state: "unknown" as const }, { pin: pin("h1", "heart"), state: "open" as const }] };
    const ids = (f: Parameters<typeof filtered>[1]) => filtered(r, f).pins.map((p) => p.pin.id);
    assert.deepEqual(ids({ hidden: new Set(), incompleteOnly: false }), ["c1", "c2", "g1", "h1"]);
    assert.deepEqual(ids({ hidden: new Set(["heart"]), incompleteOnly: false }), ["c1", "c2", "g1"]);
    assert.deepEqual(ids({ hidden: new Set(), incompleteOnly: true }), ["c2", "g1", "h1"], "the done chest out, the stone kept");
  } },
  // enemies (made-up pins): done by their kind's defeat count, tallied, but no part of the area's completion
  "enemies: done by kind, out of the completion": { fake: true, run: async (_game, assert) => {
    const enemy = (id: string) => ({ id, type: "enemy", label: "Blob", uncounted: true,
      requires: [{ flag: "DefeatedEnemyNum.Enemy_Blob" }] });
    const area = { id: "A", name: "A", source: "t", pins: [enemy("e1"), enemy("e2"),
      { id: "c", type: "chest", label: "c", requires: [{ flag: "Open.c" }] }] };
    const r = evaluateArea(area, { flag: (n) => (n === "DefeatedEnemyNum.Enemy_Blob" ? 2 : 0), exp: () => null, enumValue: () => null, enumValues: () => [], placement: () => null });
    assert.deepEqual(r.pins.map((p) => p.state), ["done", "done", "open"], "every pin of a kind done together");
    assert.deepEqual([r.done, r.total, r.percent], [0, 1, 0], "the enemies out of the area's completion");
    assert.deepEqual(r.byType.find((t) => t.type === "enemy"), { type: "enemy", done: 2, total: 2 });
  } },
  // the Hall's medals, our own rules: a class from the trial's key, a tier from the time
  "medals: our own rules": { fake: true, run: async (_game, assert) => {
    assert.equal(foeClass("Enemy_Wolfos"), "foe");
    assert.equal(foeClass("Enemy_MiddleBoss_Poe_Meg"), "miniboss");
    assert.equal(foeClass("Enemy_DeadHand"), "miniboss");
    assert.equal(foeClass("Enemy_DungeonBoss_Gohma"), "boss");
    assert.equal(foeClass("EnemyTeam_Twinrova"), "boss");
    assert.equal(foeClass("Enemy_DungeonBoss_Ganon"), "final");
    assert.equal(foeClass("DreamWorld_BossrushBestTime_01"), "trial");
    assert.deepEqual([medalFor("Enemy_Wolfos", 10), medalFor("Enemy_Wolfos", 20), medalFor("Enemy_Wolfos", 40),
      medalFor("Enemy_Wolfos", 60), medalFor("Enemy_Wolfos", 61), medalFor("Enemy_Wolfos", null)],
      ["Master", "Gold", "Silver", "Bronze", null, null]);
    assert.deepEqual([medalFor("Enemy_MiddleBoss_DarkLink", 29.5), medalFor("Enemy_Stalfos", 24.68)], ["Master", "Master"]);
    assert.deepEqual([medalFor("Enemy_DungeonBoss_Gohma", 20), medalFor("Enemy_DungeonBoss_Gohma", 80), medalFor("Enemy_DungeonBoss_Gohma", 91)],
      ["Master", "Bronze", null]);   // the app's own times where published, not the class's
  } },
} satisfies Tests;
