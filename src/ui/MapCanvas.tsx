// An area's map as the game draws it: its own picture for one era (read from the player's game), the area's pins on it
// at their places, done / open / unknown. Each pin is also a control of its own over the picture, so the D-pad and the
// stick walk the map from pin to pin (the UI's focus moves to the nearest control in that direction), the selected one
// ringed; the mouse over a pin selects it too.

import { Box, Canvas, Pressable, styles, useFrame, useRef } from "longshot/ui";
import { rightStick } from "./stick.ts";
import type { AreaResult, PinState } from "../core/evaluate.ts";
import { areaOf, pictureOf, project, FIELD_ASPECT, type MapInfo } from "../core/mapinfo.ts";

const HIT = 28;
const s = styles({
  map: { position: "relative", size: { width: 960, height: 960 / FIELD_ASPECT }, flexShrink: 0 },
  art: { position: "absolute", inset: { left: 0, top: 0 }, size: { width: "100%", height: "100%" } },
  // a pin's control: an empty ring over its mark, lit when the cursor is on it
  hit: {
    position: "absolute", size: { width: HIT, height: HIT }, borderRadius: HIT / 2, border: 3,
    borderColor: "transparent", focus: { borderColor: "$accent" }, hover: { borderColor: "$accent" },
  },
});
const W = 960;
const H = 960 / FIELD_ASPECT;

const FILL: Record<PinState, string> = { done: "$good", open: "#ffffff", unknown: "$muted" };
const LOCKED = "#b8ad99";
const MARK: Record<PinState, string> = { done: "✓", open: "", unknown: "?" };

type Draw = { circle(o: { x: number; y: number; r: number; fill?: string }): void; text(s: string, o: { x: number; y: number; size?: number; color?: string; align?: string }): void; image(src: string, o: { x: number; y: number; w: number; h: number; fit?: string }): void };

/** The marker shape name for a pin kind (drawn by the mod, no pictures shipped). */
export function markerShape(kind: string): "chest" | "heart" | "skulltula" | "bean" | "poe" | "fairy" | "circle" {
  if (kind === "heart") return "heart";
  if (kind === "skulltula") return "skulltula";
  if (kind === "bean") return "bean";
  if (kind === "poe") return "poe";
  if (kind === "fairy") return "fairy";
  if (kind === "chest") return "chest";
  return "circle";
}

function drawShape(d: Draw, kind: string, x: number, y: number, r: number, fill: string) {
  const shape = markerShape(kind);
  if (shape === "heart") {
    const s = r * 0.55;
    d.circle({ x: x - s, y: y - s * 0.35, r: r * 0.55, fill });
    d.circle({ x: x + s, y: y - s * 0.35, r: r * 0.55, fill });
    d.circle({ x, y: y + s * 0.55, r: r * 0.6, fill });
    return;
  }
  if (shape === "skulltula") {
    d.circle({ x, y, r: r * 0.72, fill });
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) d.circle({ x: x + sx * r * 0.78, y: y + sy * r * 0.55, r: r * 0.24, fill });
    }
    return;
  }
  if (shape === "bean") {
    d.circle({ x: x - r * 0.2, y: y + r * 0.05, r: r * 0.75, fill });
    d.circle({ x: x + r * 0.35, y: y - r * 0.15, r: r * 0.55, fill });
    return;
  }
  if (shape === "poe") {
    d.circle({ x, y: y - r * 0.15, r: r * 0.82, fill });
    d.circle({ x, y: y + r * 0.72, r: r * 0.32, fill });
    return;
  }
  if (shape === "fairy") {
    d.circle({ x, y, r: r * 0.52, fill });
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      d.circle({ x: x + dx * r * 0.78, y: y + dy * r * 0.78, r: r * 0.28, fill });
    }
    return;
  }
  if (shape === "chest") {
    d.circle({ x, y, r, fill });
    d.circle({ x, y: y + r * 0.15, r: r * 0.22, fill: "#3a2a1a" });
    return;
  }
  d.circle({ x, y, r, fill });
}

/** Draw one pin marker: a kind-specific shape in the state color, with a state mark when needed. */
export function drawPin(d: Draw, kind: string, state: PinState, x: number, y: number, selected: boolean, locked: boolean) {
  if (selected) d.circle({ x, y, r: 17, fill: "$accent" });
  drawShape(d, kind, x, y, 11, "#3a2a1a");
  drawShape(d, kind, x, y, 9, locked && state === "open" ? LOCKED : FILL[state]);
  if (MARK[state]) d.text(MARK[state], { x, y: y - 9, size: 14, color: "#1a1208", align: "center" });
}

export interface Placed { id: string; label: string; state: PinState; kind: string; x: number; y: number; locked?: boolean }

/** The area's pins placed on `map`'s picture: the pins found on that map (an era's: a pin in both eras is on both),
 *  as the app's map shows each era's own. Null when the game has no picture or no camera for it. */
const logged = new Set<string>();

export function placePins(info: MapInfo, r: AreaResult, map: string, debug?: (line: string) => void):
  { picture: string; pins: Placed[] } | null {
  const picture = pictureOf(info, map);
  const area = areaOf(info, map);
  const capture = area?.capture;
  if (!picture || !area || !capture) return null;
  // (an era's alternative map, Kakariko's or Zora's Domain's later state, is drawn on that era's picture)
  const onMap = (m: string) => m === map || m === `${map}_Alternative`;
  const on = r.pins.filter((p) => p.pin.at && (p.pin.maps ?? (p.pin.map ? [p.pin.map] : [])).some(onMap));
  const pins = on.map(({ pin, state, line }) => {
    const { u, v } = project(capture, pin.at![0], pin.at![2]);
    return { id: pin.id, label: pin.label, state, kind: pin.type, x: u * W, y: v * H, ...(line === "locked" ? { locked: true } : {}) };
  });
  if (debug && !logged.has(map)) {   // (once a map a run: what the projection made of it, for a check by eye)
    logged.add(map);
    debug(`map ${map}: picture ${picture}, capture of ${area.location} at (${capture.x}, ${capture.z}) `
      + `height ${capture.height}; ${pins.length} pins`);
    for (const p of on.slice(0, 12)) {
      const { u, v } = project(capture, p.pin.at![0], p.pin.at![2]);
      debug(`  ${p.pin.label}: world (${p.pin.at![0].toFixed(1)}, ${p.pin.at![2].toFixed(1)}) -> u ${u.toFixed(3)} v ${v.toFixed(3)}`);
    }
  }
  return { picture, pins };
}

/** The pin a push of the stick goes to from `from` (none: from the map's middle): the nearest one within about 37
 *  degrees of the push, else within 60 (so no pin is out of reach), nearness weighted against the angle so a pin
 *  straight ahead beats a closer one off to the side. Null when there is none that way. `dx`, `dy` in screen terms
 *  (right and down positive). */
export function nextPin(pins: readonly Placed[], from: Placed | null, dx: number, dy: number,
  w = W, h = H): Placed | null {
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

export function MapCanvas(props: { picture: string; pins: Placed[]; selected: string | null;
  onSelect: (id: string | null) => void; debug?: (line: string) => void }) {
  const shown = props.pins.filter((p) => p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H);
  useStickWalk(shown, props.selected, props.onSelect, props.debug);
  return (
    <Box style={s.map}>
      <Canvas
        style={s.art}
        onDraw={(d) => {
          d.image(`game:${props.picture}`, { x: 0, y: 0, w: W, h: H, fit: "fill" });
          for (const p of shown) {
            // (an open pin the save can't get yet: a dimmer white, as the app greys what is out of reach)
            drawPin(d, p.kind, p.state, p.x, p.y, p.id === props.selected, !!p.locked);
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
