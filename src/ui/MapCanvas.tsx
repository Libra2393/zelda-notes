// An area's map as the game draws it: its own picture for one era (read from the player's game), the area's pins on it
// at their places, done / open / unknown. Each pin is also a control of its own over the picture, so the D-pad and the
// stick walk the map from pin to pin (the UI's focus moves to the nearest control in that direction), the selected one
// ringed; the mouse over a pin selects it too.

import { Box, Canvas, Pressable, styles, useFrame, useRef } from "longshot/ui";
import { rightStick } from "./stick.ts";
import type { AreaResult, PinState } from "../core/evaluate.ts";
import { fitPicture, project, type Floor, type MapFrame } from "../core/mapinfo.ts";

const HIT = 32;
export const W = 960;
export const H = 600;
const ICON = 30;
const s = styles({
  map: { position: "relative", size: { width: W, height: H }, flexShrink: 0 },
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

const FILL: Record<PinState, string> = { done: "$good", open: "#ffffff", unknown: "$muted" };
const MARK: Record<PinState, string> = { done: "✓", open: "", unknown: "?" };

export interface Placed {
  id: string; label: string; type: string; state: PinState; x: number; y: number; locked?: boolean;
}

/** The area's pins placed on a map's picture (or one of its dungeon's floors): the pins found on that map (an era's: a
 *  pin in both eras is on both; an era's _Alternative map is drawn on its picture), on the floor when one is chosen
 *  (the placements the game's map screen shows on it). In a box of W x H, the picture's drawn part filling it. */
export function placePins(frame: MapFrame, r: AreaResult, map: string, floor: Floor | null): Placed[] {
  const fit = fitPicture(frame, W, H);
  const onMap = (m: string) => m === map || m === `${map}_Alternative`;
  const onFloor = (ids: readonly string[] | undefined) => !floor || (ids ?? []).some((id) => floor.places.includes(id));
  return r.pins
    .filter((p) => p.pin.at && (p.pin.maps ?? (p.pin.map ? [p.pin.map] : [])).some(onMap) && onFloor(p.pin.placements))
    .map(({ pin, state, line }) => {
      const { u, v } = project(frame, pin.at![0], pin.at![2]);
      return { id: pin.id, label: pin.label, type: pin.type, state, x: fit.x + u * fit.w, y: fit.y + v * fit.h,
        ...(line === "locked" ? { locked: true } : {}) };
    });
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

export function MapCanvas(props: { frame: MapFrame; floor: Floor | null; pins: Placed[]; selected: string | null;
  onSelect: (id: string | null) => void; debug?: (line: string) => void }) {
  const shown = props.pins.filter((p) => p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H);
  useStickWalk(shown, props.selected, props.onSelect, props.debug);
  const fit = fitPicture(props.frame, W, H);
  return (
    <Box style={s.map}>
      <Canvas
        style={s.art}
        onDraw={(d) => {
          d.clip({ x: 0, y: 0, w: W, h: H }, (c) => {
            const f = props.floor;
            // (a floor: the whole dungeon faint under it, then the floor's ground and rooms, as the game shows one)
            if (props.frame.picture) c.image(`map:${props.frame.picture}`, { ...fit, fit: "fill", ...(f ? { tint: "#ffffff40" } : {}) });
            if (f?.back) c.image(`map:${f.back}`, { ...fit, fit: "fill" });
            if (f?.main) c.image(`map:${f.main}`, { ...fit, fit: "fill" });
          });
          for (const p of shown) {
            if (p.id === props.selected) d.circle({ x: p.x, y: p.y, r: ICON / 2 + 5, fill: "$accent" });
            const src = iconSrc(p.type, p.state, !!p.locked);
            if (src) {
              d.image(src, { x: p.x, y: p.y, size: ICON });
              continue;
            }
            d.circle({ x: p.x, y: p.y, r: 11, fill: "#3a2a1a" });
            d.circle({ x: p.x, y: p.y, r: 9, fill: FILL[p.state] });
            if (MARK[p.state]) d.text(MARK[p.state], { x: p.x, y: p.y - 9, size: 14, color: "#1a1208", align: "center" });
          }
        }}
      />
      {shown.map((p) => (
        <Pressable key={p.id} label={p.label} style={[s.hit, { inset: { left: p.x - HIT / 2, top: p.y - HIT / 2 } }]}
          onFocus={() => props.onSelect(p.id)} />
      ))}
    </Box>
  );
}
