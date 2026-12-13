// An area's map as the game draws it: its own picture for one era (read from the player's game), the area's pins on it
// at their places, done / open / unknown. Each pin is also a control of its own over the picture, so the D-pad and the
// stick walk the map from pin to pin (the UI's focus moves to the nearest control in that direction), the selected one
// ringed; the mouse over a pin selects it too.

import { Box, Canvas, Pressable, styles, useFrame, useRef, useState } from "longshot/ui";
import { rightStick } from "./stick.ts";
import type { AreaResult, PinState } from "../core/evaluate.ts";
import { fitPicture, floorOf, project, type Floor, type MapFrame } from "../core/mapinfo.ts";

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
  id: string; label: string; type: string; state: PinState; x: number; y: number; locked?: boolean;
}

/** The area's pins placed on a map's picture (or one of its dungeon's floors): the pins found on that map (an era's: a
 *  pin in both eras is on both; an era's _Alternative map is drawn on its picture), on the floor when one is chosen
 *  (the placements the game's map screen shows on it). In a box of w x h, the picture's drawn part filling it; a pin
 *  whose place is outside the box (a grotto's chest under the map) is kept just inside its edge, so it can be seen and
 *  chosen. */
export function placePins(frame: MapFrame, r: AreaResult, map: string, floor: Floor | null, w: number, h: number):
  Placed[] {
  const fit = fitPicture(frame, w, h);
  // (on a floor: the pins whose own floor it is, one floor each)
  const shown = floor ? frame.floors.indexOf(floor) : -1;
  const onFloor = (pin: AreaResult["pins"][number]["pin"]) => !floor || floorOf(frame.floors, pin) === shown;
  const edge = ICON / 2 + 2;
  const inside = (v: number, max: number) => Math.min(max - edge, Math.max(edge, v));
  return r.pins
    .filter((p) => p.pin.at && onMap(p.pin, map) && onFloor(p.pin))
    .map(({ pin, state, line }) => {
      const { u, v } = project(frame, pin.at![0], pin.at![2]);
      return { id: pin.id, label: pin.label, type: pin.type, state,
        x: inside(fit.x + u * fit.w, w), y: inside(fit.y + v * fit.h, h), ...(line === "locked" ? { locked: true } : {}) };
    });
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

/** The right stick walks the pins (as it will on the game's own map, where the left stick pans): a push past half
 *  moves to the next pin that way, held it moves again every quarter second. */
function useStickWalk(pins: readonly Placed[], selected: string | null, onSelect: (id: string) => void,
  debug?: (line: string) => void) {
  const held = useRef({ on: false, wait: 0, told: 0 });
  useFrame((f) => {
    const st = rightStick();
    if (!st) return;
    const x = st.x, y = -st.y;   // (the stick's up is positive; the screen's down is)
    const far = Math.hypot(x, y) > 0.5;
    if (debug && far && Date.now() - held.current.told > 1000) {   // (dev: what the walk sees, once a second at most)
      held.current.told = Date.now();
      debug(`stick walk: right (${st.x.toFixed(2)}, ${st.y.toFixed(2)}) from ${st.from}; ${pins.length} pins to walk`);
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
  useStickWalk(pins, props.selected, props.onSelect, props.debug);
  if (props.debug && props.r.pins.length && !logged.has(props.map)) {   // (dev: once a map a run, what was placed)
    logged.add(props.map);
    props.debug(`map ${props.map}: picture ${props.frame.picture ?? "none"}, ${props.frame.floors.length} floors, `
      + `${pins.length} of ${props.r.pins.length} pins on it; box ${Math.round(size.w)}x${Math.round(size.h)}`);
  }
  const fit = fitPicture(props.frame, size.w, size.h);
  return (
    <Box style={s.map} onLayout={(l) => {
      if (l.width > 0 && l.height > 0 && (Math.abs(l.width - size.w) > 1 || Math.abs(l.height - size.h) > 1))
        setSize({ w: l.width, h: l.height });
    }}>
      <Canvas
        style={s.art}
        onDraw={(d) => {
          d.clip({ x: 0, y: 0, w: size.w, h: size.h }, (c) => {
            const f = props.floor;
            // (no picture of the game's: a plain parchment ground with a faint grid, the pins' places kept)
            if (!props.frame.picture && !props.frame.floors.length) {
              c.rect({ x: 0, y: 0, w: size.w, h: size.h, fill: "#e9dcb9" });
              for (let i = 1; i < 8; i++) {
                c.rect({ x: (size.w * i) / 8, y: 0, w: 1, h: size.h, fill: "#cdbb90" });
                c.rect({ x: 0, y: (size.h * i) / 8, w: size.w, h: 1, fill: "#cdbb90" });
              }
            }
            // (a floor: the whole dungeon faint under it, then the floor's ground and rooms, as the game shows one)
            // (a dungeon's whole picture is a black silhouette of its rooms: faint, as ground under a floor or alone)
            const silhouette = props.frame.floors.length > 0;
            if (props.frame.picture) c.image(`map:${props.frame.picture}`, { ...fit, fit: "fill",
              ...(f ? { tint: "#ffffff40" } : silhouette ? { tint: "#ffffff70" } : {}) });
            if (f?.back) c.image(`map:${f.back}`, { ...fit, fit: "fill" });
            if (f?.main) c.image(`map:${f.main}`, { ...fit, fit: "fill" });
          });
          for (const p of pins) {
            if (p.id === props.selected) d.circle({ x: p.x, y: p.y, r: ICON / 2 + 5, fill: "$accent" });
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
            d.circle({ x: p.x, y: p.y, r: 9, fill: FILL[p.state] });
            if (MARK[p.state]) d.text(MARK[p.state], { x: p.x, y: p.y - 9, size: 14, color: "#1a1208", align: "center" });
          }
        }}
      />
      {pins.map((p) => (
        <Pressable key={p.id} label={clip(p.label)} style={[s.hit, { inset: { left: p.x - HIT / 2, top: p.y - HIT / 2 } }]}
          onFocus={() => props.onSelect(p.id)} />
      ))}
    </Box>
  );
}
