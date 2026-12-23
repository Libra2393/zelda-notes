// Hero's Field Notes for Longshot: a companion to the game's own companion app, inside the game. Opened from the pause
// menu's button or the "Open Hero's Field Notes" key (N, or Minus + right stick); the same key, B or Esc closes it. The Map opens on the area Link
// is in, with every area one press away (their list, each with its completion).

import longshot from "longshot";
import dev from "longshot/dev";
import { after, pauseMenu, state } from "longshot/game";
import { action, pad } from "longshot/input";
import { checked } from "longshot/items";
import { mount, type Mounted } from "longshot/ui";
import log from "longshot/log";
import type { ShippedSpec } from "./core/spec.ts";
import { areaOfMap, loadAreas, retryFailed, shownForList } from "./core/areas.ts";
import { watchLink } from "./core/linkPlace.ts";
import { NotesWindow } from "./ui/NotesWindow.tsx";
import { forgetPlacements, placementChanged } from "./core/gameReader.ts";
import { clearRightStick, noteRightStick } from "./ui/stick.ts";
import { loadPlayData, type PlayDataFiles } from "./core/playdataFiles.ts";

let areas: ShippedSpec[] = [];
let playData: PlayDataFiles | null = null;
let opens = 0;
const debug = dev.enabled() ? (l: string) => log.info(`read: ${l}`) : undefined;

function view() {
  const start = areaOfMap(areas, state().map);   // -1: Link is in no area the Map knows, so it opens on the list
  // a new key each time it opens: the Map starts again on the area Link is in
  return <NotesWindow key={opens} areas={areas} start={start} playData={playData} debug={debug} closeOn="open"
    onClose={close} />;
}

// Mounted at each open, with the focus (a window has the input only while it has the focus, and only a mount can give
// it), unmounted at each close.
let win: Mounted | null = null;

// While the window is open the game reads a controller at rest: the player's controller is the window's (the right
// stick walking the map's pins reads it before this filter). Live check, 2026-12-07: without it the pad kept driving
// the game under the window.
let capture: { off(): void } | null = null;

function takeController(): void {
  if (capture) return;
  try {
    capture = pad.intercept((draft) => {
      noteRightStick(draft.right.x, draft.right.y);   // (the map's pin walk reads it from here)
      draft.cancel();
    }, { exclusive: true });
  } catch (e) {
    log.warn(`the controller stays the game's while Hero's Field Notes is open (${String(e)})`);
  }
}

function giveControllerBack(): void {
  capture?.off();
  capture = null;
}

function close(): void {
  win?.unmount();
  win = null;
  giveControllerBack();
}

function toggle(): void {
  if (win?.isOpen) { close(); return; }
  opens++;
  retryFailed();
  forgetPlacements();   // (read again: the save may be another one now)
  win?.unmount();
  win = mount(view(), { focus: true, open: true });
  takeController();
}

watchLink();
loadAreas().then(
  (a) => {
    areas = a;
    log.info(`${a.length} area(s): ${a.map((x) => x.id).join(", ")}`);
    if (win?.isOpen) win.update(view());   // opened before the areas were read: show them now
    readAhead();
  },
  (e) => log.warn(`no areas: ${String(e)}`),
);

// The areas read while the game runs, before the window first opens (Mark, Dec 23: the list ready when it opens): once a
// save is in (Link on a map), every area's quick read for its completion, then its whole read, one at a time and each
// spread over frames, as the list would ask for them.
function readAhead(): void {
  if (!state().map) { after(2, readAhead); return; }
  for (const a of areas) shownForList(a, debug);
  log.info(`reading the ${areas.length} areas ahead, while the game runs`);
}

loadPlayData().then(
  (p) => { playData = p; log.info(`play data: ${p.spec ? p.spec.stats.length : 0} stats, ${Object.keys(p.families).length} name lists`); if (win?.isOpen) win.update(view()); },
  (e) => log.warn(`no play data: ${String(e)}`),
);

action("open").pressed.on(toggle);

if (longshot.has("game.pauseMenu.addButton")) {
  try {
    pauseMenu.addButton({ label: "FIELD NOTES" }).pressed.on(toggle);
  } catch (e) {
    log.warn(`no room on the pause menu for Hero's Field Notes (${String(e)}); the key still opens it`);
  }
}

// Verification aid while the area specs are drafts: each place the player checks is logged, so a pin a spec misses
// shows up the first time it is taken.
if (longshot.has("items.checked")) {
  checked.on((e) => {
    placementChanged(e.id);
    if (e.resets) return;
    log.info(`checked ${e.location}`);
  });
}
