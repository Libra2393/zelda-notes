// The Zelda Notes window: its screens as tabs (L and R switch them), the Map first.

import { Window, useState } from "longshot/ui";
import { Tabs } from "longshot/ui/kit";
import type { ShippedSpec } from "../core/spec.ts";
import type { PlayDataFiles } from "../core/playdataFiles.ts";
import { gameReader } from "../core/gameReader.ts";
import { nextFrame } from "../core/resolve.ts";
import { MapScreen } from "./MapScreen.tsx";
import { PlayDataScreen } from "./PlayDataScreen.tsx";
import { held } from "longshot/items";

const SCREENS = ["Map", "My Play Data"];

export function NotesWindow(props: {
  areas: readonly ShippedSpec[];
  start: number;
  playData: PlayDataFiles | null;
  debug?: (line: string) => void;
  closeOn: string;
  onClose: () => void;
}) {
  const [screen, setScreen] = useState(0);
  return (
    <Window title="Zelda Notes" fullscreen closeOn={props.closeOn} onClose={props.onClose}>
      <Tabs titles={SCREENS} selected={screen} onChange={setScreen}>
        {screen === 0 ? <MapScreen areas={props.areas} start={props.start} debug={props.debug} /> : <></>}
        {screen === 1 ? <PlayDataScreen files={props.playData} read={gameReader} pause={nextFrame} held={held} /> : <></>}
      </Tabs>
    </Window>
  );
}
