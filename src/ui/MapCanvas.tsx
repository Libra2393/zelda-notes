// An area's map as the game draws it: its own picture for one era (read from the player's game), the area's pins on it
// at their places, done / open / unknown. Each pin is also a control of its own over the picture, so the D-pad and the
// stick walk the map from pin to pin (the UI's focus moves to the nearest control in that direction), the selected one
// ringed; the mouse over a pin selects it too.

import { Box, Canvas, Pressable, styles } from "longshot/ui";
import type { AreaResult, PinState } from "../core/evaluate.ts";
import { captureFor, pictureOf, project, FIELD_ASPECT, type MapInfo } from "../core/mapinfo.ts";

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
const MARK: Record<PinState, string> = { done: "✓", open: "", unknown: "?" };

export interface Placed { id: string; label: string; state: PinState; x: number; y: number }

/** The pins of `map` placed on its picture: null when the game has no picture of it or no capture fits its pins. */
export function placePins(info: MapInfo, r: AreaResult, map: string): { picture: string; pins: Placed[] } | null {
  const picture = pictureOf(info, map);
  const on = r.pins.filter((p) => p.pin.map === map && p.pin.at);
  const capture = captureFor(info, on.map((p) => p.pin.at!));
  if (!picture || !capture) return null;
  const pins = on.map(({ pin, state }) => {
    const { u, v } = project(capture, pin.at![0], pin.at![2]);
    return { id: pin.id, label: pin.label, state, x: u * W, y: v * H };
  });
  return { picture, pins };
}

export function MapCanvas(props: { picture: string; pins: Placed[]; selected: string | null;
  onSelect: (id: string | null) => void }) {
  const shown = props.pins.filter((p) => p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H);
  return (
    <Box style={s.map}>
      <Canvas
        style={s.art}
        onDraw={(d) => {
          d.image(`game:${props.picture}`, { x: 0, y: 0, w: W, h: H, fit: "fill" });
          for (const p of shown) {
            if (p.id === props.selected) d.circle({ x: p.x, y: p.y, r: 17, fill: "$accent" });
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
