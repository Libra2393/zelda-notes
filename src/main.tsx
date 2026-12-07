// Zelda Notes for Longshot: the ZELDA NOTES companion, inside the game. Opened from the pause menu's button or the
// "Open Zelda Notes" key (N, or Minus + right stick); the same key, B or Esc closes it.

import longshot from "longshot";
import dev from "longshot/dev";
import { pauseMenu } from "longshot/game";
import { action } from "longshot/input";
import { checked } from "longshot/items";
import { mount } from "longshot/ui";
import log from "longshot/log";
import kokiri from "../data/areas/kokiri-forest.json" with { type: "json" };
import { isRuleSpec, type AreaSpec, type ShippedSpec } from "./core/spec.ts";
import { resolveArea } from "./core/resolve.ts";
import { MapWindow } from "./ui/MapWindow.tsx";

const shipped = kokiri as ShippedSpec;
// A rule spec is read from the player's game the first time the Map opens; until then it shows no pins.
let area: AreaSpec = isRuleSpec(shipped)
  ? { id: shipped.id, name: shipped.name, source: shipped.source, draft: shipped.draft, pins: [] }
  : shipped;

let open = false;
const view = () => <MapWindow area={area} closeOn="open" onClose={() => { open = false; }} />;
const win = mount(view(), { focus: true });
let asked = false;
function readArea(): void {
  if (asked || !isRuleSpec(shipped)) return;
  asked = true;
  resolveArea(shipped, undefined, dev.enabled() ? (l) => log.info(`read: ${l}`) : undefined).then(
    (a) => { area = a; win.update(view()); log.info(`${a.name}: ${a.pins.length} pins read from the game`); },
    (e) => { asked = false; log.warn(`could not read ${shipped.id} from the game: ${String(e)}`); },
  );
}

function toggle(): void {
  if (win.isOpen) win.close();
  else { readArea(); win.open(); }
  open = win.isOpen;
}

action("open").pressed.on(toggle);

if (longshot.has("game.pauseMenu.addButton")) {
  try {
    pauseMenu.addButton({ label: "ZELDA NOTES" }).pressed.on(toggle);
  } catch (e) {
    log.warn(`no room on the pause menu for Zelda Notes (${String(e)}); the key still opens it`);
  }
}

// Verification aid while the area specs are drafts: each place the player checks is logged with whether the spec knows
// its placement id, so a spec id that does not match the game's shows up the first time that chest is opened.
const known = new Set(area.pins.flatMap((p) => p.requires.flatMap((r) => ("placement" in r ? [r.placement.replace(/^0x/i, "").toLowerCase()] : []))));
if (longshot.has("items.checked")) {
  checked.on((e) => {
    if (e.resets) return;
    log.info(`checked ${e.location}: ${known.has(e.id) ? "in the spec" : "NOT in the spec"}`);
  });
}
