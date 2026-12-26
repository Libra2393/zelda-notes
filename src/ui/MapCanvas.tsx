// An area's map as the game draws it: its own picture for one era (read from the player's game), the area's pins on it
// at their places, done / open / unknown. Each pin is also a control of its own over the picture, so the D-pad and the
// stick walk the map from pin to pin (the UI's focus moves to the nearest control in that direction), the selected one
// ringed; the mouse over a pin selects it too.

import { Box, Canvas, Pressable, styles, useEffect, useFrame, useRef, useState } from "longshot/ui";
import { after } from "longshot/time";
import { stickDiag, walkStick } from "./stick.ts";
import type { AreaResult, PinState } from "../core/evaluate.ts";
import { dungeonView, fitPicture, floorOf, floorWhy, project, type Floor, type MapFrame } from "../core/mapinfo.ts";

const HIT = 32;
// (the box the map is drawn in until it has been laid out: then the space the screen gives it)
export const W = 960;
export const H = 600;
const ICON = 30;
const s = styles({
  // the map takes the space beside the list, whatever the window's size: the picture fits in it
  map: { position: "relative", flexGrow: 1, flexShrink: 1, minSize: { width: 0, height: 0 } },
  art: { position: "absolute", inset: { left: 0, top: 0 }, size: { width: "100%", height: "100%" } },
  // a pin's control: an empty ring over its mark, lit when the cursor is on it
  hit: {
    position: "absolute", size: { width: HIT, height: HIT }, borderRadius: HIT / 2, border: 3,
    borderColor: "transparent", focus: { borderColor: "$accent" }, hover: { borderColor: "$accent" },
  },
});

/** The game's map-screen icon of each kind of pin, and its taken variant (the game's own check mark in it): the
 *  names the game's layouts give them (as Longshot's Progress map uses them). */
const ICONS: Record<string, { icon: string; taken?: string }> = {
  chest: { icon: "MapIconTreasure_00", taken: "MapIconTreasure_01" },
  skulltula: { icon: "MapIconCollectSkullSign_00", taken: "MapIconCollectSkullSignCheck_00" },
  heart: { icon: "MapIconCollectHeartPiece_00", taken: "MapIconCollectHeartPieceCheck_00" },
  fairy: { icon: "MapIconGreatFairy_00" },
  bean: { icon: "MapIconMagicBean_00" },
  poe: { icon: "MapIconGhostShop_00" },
};

/** Our own icons, for the kinds the game's map screen has none of (redrawn in the app's style, clean-room: .dev/art/icons/ on GitHub
 *  holds their sources): a PNG of the mod's folder, its taken variant once done. A covered grotto has its own. */
const OWN: Record<string, { icon: string; taken?: string; covered?: string }> = {
  thought: { icon: "images/icons/thought.png", taken: "images/icons/thought-read.png" },
  scarecrow: { icon: "images/icons/scarecrow.png", taken: "images/icons/scarecrow-done.png" },
  scrub: { icon: "images/icons/scrub.png" },
  enemy: { icon: "images/icons/enemy.png", taken: "images/icons/enemy-done.png" },
  gossip: { icon: "images/icons/gossip.png" },
  grotto: { icon: "images/icons/grotto.png", covered: "images/icons/grotto-covered.png" },
  silver: { icon: "images/icons/silver.png", taken: "images/icons/silver-done.png" },
  key: { icon: "images/icons/key.png", taken: "images/icons/key-done.png" },
  song: { icon: "images/icons/song.png", taken: "images/icons/song-done.png" },
  place: { icon: "images/icons/place.png", taken: "images/icons/place-found.png" },
};

/** One of our own icons for a pin, or null for a kind that has none. */
export function ownIcon(type: string, state: PinState, covered: boolean): string | null {
  const i = OWN[type];
  if (!i) return null;
  if (covered && i.covered) return i.covered;
  return state === "done" && i.taken ? i.taken : i.icon;
}

/** A pin's icon as a Canvas draws it: the game's icon, its taken variant once done (both cut to one frame, so it stays
 *  put), grey while the save can't get it yet; null for a kind with no icon of the game's (a dot is drawn). */
export function iconSrc(type: string, state: PinState, locked: boolean): string | null {
  const i = ICONS[type];
  if (!i || state === "unknown") return null;
  const name = state === "done" && i.taken ? `${i.taken}/${i.icon}` : i.taken ? `${i.icon}/${i.taken}` : i.icon;
  return `mapIcon:${name}${locked && state === "open" ? "?grey" : ""}`;
}

// (the kinds whose icons were seen on the game's map: chest, Gold Skulltula, Piece of Heart)
const SURE = new Set(["chest", "skulltula", "heart"]);

const FILL: Record<PinState, string> = { done: "$good", open: "#ffffff", unknown: "$muted" };
const MARK: Record<PinState, string> = { done: "✓", open: "", unknown: "?" };

export interface Placed {
  /** A pin to find, not to collect (a Gossip Stone): drawn as a plain marker, no state. */
  info?: boolean;
  /** Hidden until opened (a covered grotto): its marker is drawn as a lid. */
  covered?: boolean;
  /** A place's name drawn on the map (an exit), its arrow's turn in degrees: no marker, no control. */
  mapLabel?: { turn: number };
  id: string; label: string; type: string; state: PinState; x: number; y: number; locked?: boolean;
}

/** A part of the box one map is drawn in: the whole box (an area, or the dungeon floor chosen), or one of the
 *  dungeon's floors side by side when All is chosen. `floor`: the floor's index, -1 for an area's whole map. */
export interface Cell { floor: number; x: number; y: number; w: number; h: number; view?: MapFrame }

/** Each cell's view: the whole map's drawn part, every floor alike. (A floor zoomed round its own pins, floorView,
 *  cut most floors' art at the edges, and a guide must show the way through, Mark's rule: never a crop. A floor's own
 *  drawn box would frame it closely without one, but the game's frame gives only the whole picture's.) */
export function cellViews(frame: MapFrame, cells: Cell[], r: AreaResult, map: string): Cell[] {
  // (a dungeon: one view for every floor, widened to its pins, so the floors keep one scale and nothing is cut)
  const view = frame.floors.length
    ? dungeonView(frame, r.pins.filter((p) => p.pin.at && onMap(p.pin, map)).map((p) => p.pin.at!)) : frame;
  return cells.map((c) => ({ ...c, view }));
}

const GAP = 12;
const LABEL = 26;   // (a floor's name above its picture, in All)

/** Where each map goes in a box of w x h. A floor chosen: that floor, the whole box. All, in a dungeon: every floor
 *  drawn out (Mark: "All should show each and every map drawn out"), in the grid of columns that gives each the most
 *  room for the picture's shape, top floor first; never the game's black whole-dungeon outline. An area: its map. */
export function layoutCells(frame: MapFrame, floor: Floor | null, w: number, h: number): Cell[] {
  const n = frame.floors.length;
  if (!n) return [{ floor: -1, x: 0, y: 0, w, h }];
  if (floor) return [{ floor: frame.floors.indexOf(floor), x: 0, y: 0, w, h }];
  const aspect = (() => {   // (the drawn part's width over its height, in the picture's own proportion)
    const f = fitPicture(frame, 1000, 1000);
    return f.w / Math.max(1, f.h);
  })();
  let best = { cols: 1, size: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cw = (w - GAP * (cols - 1)) / cols, ch = (h - GAP * (rows - 1)) / rows - LABEL;
    const size = Math.min(cw, ch * aspect);   // (the drawn picture's width in such a cell)
    if (size > best.size) best = { cols, size };
  }
  const cols = best.cols, rows = Math.ceil(n / cols);
  const cw = (w - GAP * (cols - 1)) / cols, ch = (h - GAP * (rows - 1)) / rows;
  return frame.floors.map((_, i) => ({ floor: i, x: (i % cols) * (cw + GAP), y: Math.floor(i / cols) * (ch + GAP) + LABEL,
    w: cw, h: ch - LABEL }));
}

/** The area's pins placed on a map's picture or its dungeon's floors (layoutCells): the pins found on that map (an
 *  era's: a pin in both eras is on both; an era's _Alternative map is drawn on its picture), each in the cell of its
 *  own floor (floorOf; a pin no floor claims is in the list only, while the dungeon is shown by floors). In each
 *  cell, the picture's drawn part fills it; a pin whose place is outside the cell (a grotto's chest under the map) is
 *  kept just inside its edge, so it can be seen and chosen. */
export function placePins(frame: MapFrame, r: AreaResult, map: string, floor: Floor | null, w: number, h: number):
  Placed[] {
  const cells = cellViews(frame, layoutCells(frame, floor, w, h), r, map);
  const edge = ICON / 2 + 2;
  const inside = (v: number, lo: number, size: number) => Math.min(lo + size - edge, Math.max(lo + edge, v));
  const out: Placed[] = [];
  const everyPin = r.pins.map((p) => p.pin);
  for (const { pin, state, line } of r.pins) {
    if (!pin.at || !onMap(pin, map)) continue;
    const own = frame.floors.length ? floorOf(frame.floors, pin, everyPin) : -1;
    const cell = cells.find((c) => c.floor === own);
    if (!cell) continue;
    const fit = fitPicture(cell.view ?? frame, cell.w, cell.h);
    const { u, v } = project(frame, pin.at[0], pin.at[2]);
    // (an exit our drawing names itself: not drawn again over it)
    if (pin.mapLabel && frame.baked?.some((b) => u >= b.left && u <= b.right && v >= b.top && v <= b.bottom)) continue;
    out.push({ id: pin.id, label: pin.label, type: pin.type, state,
      x: inside(cell.x + fit.x + u * fit.w, cell.x, cell.w), y: inside(cell.y + fit.y + v * fit.h, cell.y, cell.h),
      ...(line === "locked" ? { locked: true } : {}), ...(pin.info ? { info: true } : {}),
      ...(pin.covered ? { covered: true } : {}), ...(pin.mapLabel ? { mapLabel: pin.mapLabel } : {}) });
  }
  return out;
}

/** Whether a pin is on a map (an era's: a pin found in both eras is on both; the era's _Alternative map counts). A pin
 *  found on no map (a Big Poe, a fairy's fountain) is on none. */
export function onMap(pin: { map?: string; maps?: string[] }, map: string): boolean {
  return (pin.maps ?? (pin.map ? [pin.map] : [])).some((m) => m === map || m === `${map}_Alternative`);
}

/** The pin a push of the stick goes to from `from` (none: from the map's middle): the nearest one within about 37
 *  degrees of the push, else within 60 (so no pin is out of reach), nearness weighted against the angle so a pin
 *  straight ahead beats a closer one off to the side. Null when there is none that way. `dx`, `dy` in screen terms
 *  (right and down positive). */
export function nextPin(pins: readonly Placed[], from: Placed | null, dx: number, dy: number,
  w: number = W, h: number = H): Placed | null {
  const len = Math.hypot(dx, dy);
  if (len === 0) return null;
  const ux = dx / len, uy = dy / len;
  const ox = from ? from.x : w / 2, oy = from ? from.y : h / 2;
  for (const cone of [0.8, 0.5]) {
    let best: Placed | null = null;
    let bestScore = Infinity;
    for (const p of pins) {
      if (from && p.id === from.id) continue;
      const vx = p.x - ox, vy = p.y - oy;
      const d = Math.hypot(vx, vy);
      if (d === 0) continue;
      const cos = (vx * ux + vy * uy) / d;
      if (cos < cone) continue;
      const score = d * (2 - cos);
      if (score < bestScore) { best = p; bestScore = score; }
    }
    if (best) return best;
  }
  return null;
}

/** Either stick walks the pins, the one pushed further: a push past half
 *  moves to the next pin that way, held it moves again every quarter second. */
function useStickWalk(pins: readonly Placed[], selected: string | null, onSelect: (id: string) => void,
  debug?: (line: string) => void) {
  const held = useRef({ on: false, wait: 0, told: 0, started: false });
  useFrame((f) => {
    if (debug && !held.current.started) { held.current.started = true; debug(`stick walk: watching ${pins.length} pins`); }
    const st = walkStick();
    if (!st) {
      // (dev: why there is no stick to read, every 5 seconds at most)
      if (debug && Date.now() - held.current.told > 5000) {
        held.current.told = Date.now();
        debug(`stick walk: no stick (filter noted it ${stickDiag.filterCalls} times; ${stickDiag.stateWhy || "pad.state() not tried"})`);
      }
      return;
    }
    const x = st.x, y = -st.y;   // (the stick's up is positive; the screen's down is)
    const far = Math.hypot(x, y) > 0.5;
    if (debug && !far && Math.hypot(x, y) > 0.1 && Date.now() - held.current.told > 1000) {   // (dev: a small push)
      held.current.told = Date.now();
      debug(`stick walk: ${st.which} at (${st.x.toFixed(2)}, ${st.y.toFixed(2)}) from ${st.from}, under half`);
    }
    if (debug && far && Date.now() - held.current.told > 1000) {   // (dev: what the walk sees, once a second at most)
      held.current.told = Date.now();
      debug(`stick walk: ${st.which} (${st.x.toFixed(2)}, ${st.y.toFixed(2)}) from ${st.from}; ${pins.length} pins to walk`);
    }
    if (!far) { held.current.on = false; return; }
    if (held.current.on) {
      held.current.wait -= f.dt;
      if (held.current.wait > 0) return;
    }
    held.current.on = true;
    held.current.wait = 0.25;
    const from = pins.find((p) => p.id === selected) ?? null;
    const next = nextPin(pins, from, x, y);
    if (debug) debug(`stick walk: ${st.which} pushed; from ${from?.id ?? "the middle"} to ${next?.id ?? "nothing that way"}`);
    if (next) onSelect(next.id);
  });
}

/** A text's length in UTF-8 bytes (the game's scripts have no TextEncoder). */
export function utf8Bytes(text: string): number {
  let n = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return n;
}

/** A text cut to fit `bytes` of UTF-8 (longshot/ui's 256 for a control's label), at a word where it can be, with an
 *  ellipsis; whole characters only. */
/** Where an exit's name goes, from its chevron at (x, y) turned `turn` degrees clockwise from up: beyond the tip, out
 *  the way it points: ending left of a chevron pointing left, starting right of one pointing right, centred above one
 *  pointing up and below one pointing down. `y` is the text's top; 20 px text. Within `box` (the canvas): a name that
 *  would fall off it goes on the chevron's other side instead (an exit at the drawing's edge, its chevron kept just
 *  inside like any pin, pointing out: the Lake Hylia map's way up to Hyrule Field), the chevron left where it is. */
export function exitLabelAt(p: { x: number; y: number }, turn: number, box?: { w: number; h: number }, label = ""):
    { x: number; y: number; align: "start" | "center" | "end" } {
  const a = (turn * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a);
  const wide = label.length * 10, half = wide / 2;   // (the game font at 20 px: about 10 px a letter)
  if (Math.abs(dx) > 0.7) {
    let right = dx > 0;
    if (box && right && p.x + 18 + wide > box.w) right = false;
    else if (box && !right && p.x - 18 - wide < 0) right = true;
    return { x: p.x + (right ? 18 : -18), y: p.y - 11, align: right ? "start" : "end" };
  }
  let up = dy < 0;
  if (box && up && p.y - 38 < 0) up = false;
  else if (box && !up && p.y + 16 + 22 > box.h) up = true;
  const x = box ? Math.min(box.w - half, Math.max(half, p.x + dx * 18)) : p.x + dx * 18;
  return { x, y: up ? p.y - 16 - 22 : p.y + 16, align: "center" };
}

export function clip(text: string, bytes = 240): string {
  const size = utf8Bytes;
  if (size(text) <= bytes) return text;
  let out = "";
  for (const ch of text) {
    if (size(out + ch) > bytes - 3) break;
    out += ch;
  }
  const space = out.lastIndexOf(" ");
  return (space > out.length / 2 ? out.slice(0, space) : out).trimEnd() + "…";
}

const logged = new Set<string>();

export function MapCanvas(props: { frame: MapFrame; floor: Floor | null; r: AreaResult; map: string;
  selected: string | null; onSelect: (id: string | null) => void; debug?: (line: string) => void }) {
  const [size, setSize] = useState({ w: W, h: H });
  const pins = placePins(props.frame, props.r, props.map, props.floor, size.w, size.h);
  const cells = cellViews(props.frame, layoutCells(props.frame, props.floor, size.w, size.h), props.r, props.map);
  useStickWalk(pins, props.selected, props.onSelect, props.debug);
  if (props.debug && props.r.pins.length && !logged.has(`${props.r.id}|${props.map}|off`)) {
    // (dev, once a map a run: each pin whose place falls outside the picture's drawn part, with what placed it, for
    //  the pin sweep to settle against the game's own map: a wrong position, a wrong floor, or a frame that differs)
    logged.add(`${props.r.id}|${props.map}|off`);
    const d = (cells[0]?.view ?? props.frame).drawn;
    for (const { pin } of props.r.pins) {
      if (!pin.at || !onMap(pin, props.map)) continue;
      const { u, v } = project(props.frame, pin.at[0], pin.at[2]);
      if (u >= d.left && u <= d.right && v >= d.top && v <= d.bottom) continue;
      const fl = props.frame.floors.length ? floorWhy(props.frame.floors, pin, props.r.pins.map((q) => q.pin)) : null;
      props.debug(`off the drawing: ${props.map} ${pin.type} ${pin.id} "${clip(pin.label, 60)}" at (${pin.at.map((n) => n.toFixed(1)).join(", ")}) `
        + `u ${u.toFixed(3)} v ${v.toFixed(3)} (drawn ${d.left.toFixed(2)}-${d.right.toFixed(2)} x ${d.top.toFixed(2)}-${d.bottom.toFixed(2)})`
        + (fl ? `; floor ${fl.floor >= 0 ? props.frame.floors[fl.floor].name : "none"} by ${fl.by}` : "")
        + `; maps ${(pin.maps ?? []).join(",")}`);
    }
  }
  if (props.debug && props.r.pins.length && !logged.has(`${props.r.id}|${props.map}|pins`)) {
    // (dev, once a map a run: every pin with its place in the world, for registering a redrawn map of our own and
    //  for the pin sweep)
    logged.add(`${props.r.id}|${props.map}|pins`);
    for (const { pin } of props.r.pins) {
      if (!pin.at || !onMap(pin, props.map)) continue;
      const fl = props.frame.floors.length ? floorWhy(props.frame.floors, pin, props.r.pins.map((q) => q.pin)) : null;
      props.debug(`pin ${props.map} ${pin.type} ${pin.id} "${clip(pin.label, 60)}" at (${pin.at.map((n) => n.toFixed(1)).join(", ")})`
        + (pin.room !== undefined ? ` room ${pin.room}` : "")
        + (fl ? `; floor ${fl.floor >= 0 ? props.frame.floors[fl.floor].name : "none"} by ${fl.by}` : "")
        + `; maps ${(pin.maps ?? []).join(",")}`);
    }
  }
  if (props.debug && props.r.pins.length && props.frame.floors.length && !logged.has(`${props.map}|floors`)) {
    // (dev, once a dungeon map a run: each floor's pins and the rule that put each there)
    logged.add(`${props.map}|floors`);
    const by = new Map<string, string[]>();
    for (const { pin } of props.r.pins) {
      if (!pin.at || !onMap(pin, props.map)) continue;
      const fl = floorWhy(props.frame.floors, pin, props.r.pins.map((q) => q.pin));
      const name = fl.floor >= 0 ? props.frame.floors[fl.floor].name : "none";
      by.set(name, [...(by.get(name) ?? []), `${pin.type} "${clip(pin.label, 40)}" (${fl.by})`]);
    }
    for (const [name, list] of by) props.debug(`floor ${props.map} ${name}: ${list.join("; ")}`);
  }
  if (props.debug && props.r.pins.length && !logged.has(props.map)) {   // (dev: once a map a run, what was placed)
    logged.add(props.map);
    const fr = props.frame, dr = fr.drawn;
    props.debug(`frame ${props.map}: left ${fr.left} right ${fr.right} top ${fr.top} bottom ${fr.bottom}; drawn `
      + `${dr.left.toFixed(3)}-${dr.right.toFixed(3)} x ${dr.top.toFixed(3)}-${dr.bottom.toFixed(3)}`);
    props.debug(`map ${props.map}: picture ${props.frame.picture ?? "none"}, ${props.frame.floors.length} floors, `
      + `${pins.length} of ${props.r.pins.length} pins on it; box ${Math.round(size.w)}x${Math.round(size.h)}`);
  }
  // The game's pictures count against a mod's 16 MiB of decoded images (a floor's picture is up to 4 MiB), and one
  // refused stays refused while the window keeps asking for it: a floor went missing by what was browsed before. So
  // the pictures are few by design (a floor: the outline, its ground, its rooms; All: each floor's rooms alone), and a
  // new view draws one frame with no pictures at all, which lets every old one go (a refused one too) before the
  // view's own are asked for.
  const viewKey = `${props.map}|${props.floor?.name ?? (props.frame.floors.length ? "All" : "")}`;
  const [drawnKey, setDrawnKey] = useState(viewKey);
  useEffect(() => {
    if (drawnKey === viewKey) return;
    const t = after(0.05, () => setDrawnKey(viewKey));
    return () => t.off();
  }, [viewKey]);
  const pictures = drawnKey === viewKey;
  return (
    <Box style={s.map} onLayout={(l) => {
      if (l.width > 0 && l.height > 0 && (Math.abs(l.width - size.w) > 1 || Math.abs(l.height - size.h) > 1))
        setSize({ w: l.width, h: l.height });
    }}>
      <Canvas
        style={s.art}
        onDraw={(d) => {
          const pic = (name: string) => (props.frame.own ? name : `map:${name}`);
          for (const cell of cells) {
            const fit = fitPicture(cell.view ?? props.frame, cell.w, cell.h);
            const at = { x: cell.x + fit.x, y: cell.y + fit.y, w: fit.w, h: fit.h };
            const f = cell.floor >= 0 ? props.frame.floors[cell.floor] : null;
            if (f && cells.length > 1)   // (All: each floor's name above its map)
              d.text(f.name, { x: cell.x + cell.w / 2, y: cell.y - LABEL + 2, size: 18, color: "$ink", align: "center" });
            d.clip({ x: cell.x, y: cell.y, w: cell.w, h: cell.h }, (c) => {
              if (!pictures) return;
              if (f && cells.length > 1) {
                // (All: each floor's rooms, its ground only where it has no rooms picture: one picture a floor)
                const one = (props.frame.own && f.small) || f.main || f.back;
                if (one) c.image(pic(one), { ...at, fit: "fill" });
              } else if (f) {
                // (one floor chosen: the game's whole-dungeon outline under it, the floors not shown as its dark shape
                //  (Mark: they "can remain in the black outline"); then the floor's ground and rooms, as the game's map
                //  screen draws one. Never under All: there every floor is drawn out, not a black screen)
                if (cells.length === 1 && props.frame.picture) c.image(pic(props.frame.picture), { ...at, fit: "fill", tint: "#ffffff40" });
                if (f.back) c.image(pic(f.back), { ...at, fit: "fill" });
                if (f.main) c.image(pic(f.main), { ...at, fit: "fill" });
              } else if (props.frame.picture && !props.frame.floors.length) {
                c.image(pic(props.frame.picture), { ...at, fit: "fill" });
              } else {
                // (no picture of the game's: a plain parchment ground with a faint grid, the pins' places kept)
                c.rect({ x: cell.x, y: cell.y, w: cell.w, h: cell.h, fill: "#e9dcb9" });
                for (let i = 1; i < 8; i++) {
                  c.rect({ x: cell.x + (cell.w * i) / 8, y: cell.y, w: 1, h: cell.h, fill: "#cdbb90" });
                  c.rect({ x: cell.x, y: cell.y + (cell.h * i) / 8, w: cell.w, h: 1, fill: "#cdbb90" });
                }
              }
            });
          }
          for (const p of pins) {
            if (p.mapLabel) continue;
            if (p.id === props.selected) d.circle({ x: p.x, y: p.y, r: ICON / 2 + 5, fill: "$accent" });
            const own = ownIcon(p.type, p.state, !!p.covered);
            if (own) { d.image(own, { x: p.x, y: p.y, size: ICON }); continue; }
            const src = iconSrc(p.type, p.state, !!p.locked);
            if (src) {
              // (a kind whose icon the game may not hold in this version: our own disc under it, so a pin always shows)
              if (!SURE.has(p.type)) {
                d.circle({ x: p.x, y: p.y, r: ICON / 2 - 3, fill: "#3a2a1a" });
                d.circle({ x: p.x, y: p.y, r: ICON / 2 - 5, fill: p.state === "done" ? "$good" : p.locked ? "#b8ad99" : "#e8dcc0" });
              }
              d.image(src, { x: p.x, y: p.y, size: ICON });
              continue;
            }
            d.circle({ x: p.x, y: p.y, r: 11, fill: "#3a2a1a" });
            // (a pin to find: a plain stone-grey marker, no state to show)
            if (p.info) {
              // (a covered one, hidden until opened: a darker lid with a pale rim, as a stone over the hole)
              if (p.covered) {
                d.circle({ x: p.x, y: p.y, r: 9, fill: "#e8dcc0" });
                d.circle({ x: p.x, y: p.y, r: 6, fill: "#5d5448" });
              } else d.circle({ x: p.x, y: p.y, r: 9, fill: "#b9b3a6" });
              continue;
            }
            d.circle({ x: p.x, y: p.y, r: 9, fill: FILL[p.state] });
            if (MARK[p.state]) d.text(MARK[p.state], { x: p.x, y: p.y - 9, size: 14, color: "#1a1208", align: "center" });
          }
          // exits, over the pins (never buried under them): a chevron pointing the way out (the game's
          // MapIconEntranceAnchor turn) and the place's name beyond its tip, out the way it points, as the app sets
          // them ("Evil Desert Colossus «", "» Gerudo Fortress", a name above an arrow up and below one down)
          for (const p of pins) {
            if (!p.mapLabel) continue;
            const a = (p.mapLabel.turn * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a);
            // (a double chevron, «, as the app's, on a pale halo: readable over the drawing's brown outlines)
            for (const back of [0, 1]) for (const off of [-5, 5]) {
              const cx = p.x + dx * off, cy = p.y + dy * off;
              const tip = [cx + dx * 6, cy + dy * 6] as const;
              const side = (k: number) => [cx - dx * 4 + dy * k, cy - dy * 4 - dx * k] as const;
              d.path({ points: [side(-8), tip, side(8)], stroke: back ? "#6b3418" : "#f3e3bd", lineWidth: back ? 3.5 : 8 });
            }
            const at = exitLabelAt(p, p.mapLabel.turn, { w: size.w, h: size.h }, clip(p.label, 80));
            d.text(clip(p.label, 80), { x: at.x, y: at.y, size: 20, color: "#6b3418", align: at.align, shadow: "#f3e3bd", font: "game" });
          }
        }}
      />
      {pins.filter((p) => !p.mapLabel).map((p) => (
        <Pressable key={p.id} label={clip(p.label)} style={[s.hit, { inset: { left: p.x - HIT / 2, top: p.y - HIT / 2 } }]}
          onFocus={() => props.onSelect(p.id)} />
      ))}
    </Box>
  );
}
