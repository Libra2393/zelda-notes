// The Hero's Field Notes window: its screens as tabs (L and R switch them), the Map first.

import { Text, Window, styles, useState } from "longshot/ui";
import { Tabs } from "longshot/ui/kit";
import type { ShippedSpec } from "../core/spec.ts";
import type { PlayDataFiles } from "../core/playdataFiles.ts";
import { gameReader } from "../core/gameReader.ts";
import { nextFrame } from "../core/resolve.ts";
import { MapScreen } from "./MapScreen.tsx";
import { PlayDataScreen } from "./PlayDataScreen.tsx";
import { held } from "longshot/items";

const SCREENS = ["Map", "My Play Data"];

// the tabs are the window's height and no more (height only: a flexGrow here also stretched or squeezed widths in the
// game), so their panel's scroll area has the window's height to scroll in. Backed as the pages are (their panel's
// colour, a shade sunken, so the tab strip reads as its own band): the tab titles drew straight over the game's hearts
// and were hard to read (Mark's photo).
const s = styles({ tabs: { size: { width: "100%", height: "100%" }, background: "$surfaceSunken",
  borderRadius: "$radius.card" } });

export function NotesWindow(props: {
  areas: readonly ShippedSpec[];
  start: number;
  playData: PlayDataFiles | null;
  debug?: (line: string) => void;
  closeOn: string;
  onClose: () => void;
}) {
  const [screen, setScreen] = useState(0);
  // (no title: Longshot names a window by its mod, "<name>: <title>" with one, the name alone without)
  return (
    <Window fullscreen closeOn={props.closeOn} onClose={props.onClose}>
      <Tabs titles={SCREENS} selected={screen} onChange={setScreen} style={s.tabs}>
        {/* one child per tab, always: an empty fragment is dropped, and the tabs after it would find no panel */}
        {screen === 0 ? <MapScreen areas={props.areas} start={props.start} debug={props.debug} /> : <Text key="map"> </Text>}
        {screen === 1 ? <PlayDataScreen files={props.playData} read={gameReader} pause={nextFrame} held={held} />
          : <Text key="playdata"> </Text>}
      </Tabs>
    </Window>
  );
}
