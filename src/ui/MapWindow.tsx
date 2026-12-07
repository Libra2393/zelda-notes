// The Map screen: one tab per area (L and R switch them), each with its completion, a tally per pin type, and every
// pin with its state. Skeleton look: the phone app's layout and art come in the polish pass (Mark's rule 1), on top of
// this data path.

import { Text, Window, styles, useGame, useState, useSyncExternalStore } from "longshot/ui";
import { Card, Column, Divider, Progress, Row, Tabs } from "longshot/ui/kit";
import type { AreaSpec, ShippedSpec } from "../core/spec.ts";
import { evaluateArea, type AreaResult, type PinState } from "../core/evaluate.ts";
import { gameReader } from "../core/gameReader.ts";
import { areaStore, shown } from "../core/areas.ts";

const s = styles({
  body: { padding: "$space.4", gap: "$space.3", background: "$surface", flexGrow: 1 },
  title: { fontSize: "$text.large", fontWeight: "bold" },
  percent: { fontSize: "$text.large", fontWeight: "bold" },
  draft: { color: "$warn" },
  type: { fontWeight: "bold" },
  dim: { color: "$muted" },
});

const MARK: Record<PinState, string> = { done: "✓", open: "○", unknown: "?" };

/** One line per reason the area's "?" pins can't be read: the rule's own reason, else the build's. */
function unreadable(r: AreaResult): string[] {
  const by = new Map<string, number>();
  for (const { pin, state } of r.pins)
    if (state === "unknown") {
      const why = pin.why ?? "this build can't read them";
      by.set(why, (by.get(why) ?? 0) + 1);
    }
  return [...by].map(([why, n]) => `? ${n} pin${n === 1 ? "" : "s"}: ${why}`);
}

function same(a: AreaResult, b: AreaResult): boolean {
  return a.id === b.id && a.key === b.key && a.name === b.name;
}

function AreaView(props: { area: AreaSpec; loading: boolean; failed?: string }) {
  const r = useGame(() => evaluateArea(props.area, gameReader), same);
  return (
    <Column style={s.body}>
      <Row justify="between">
        <Text style={s.title}>{r.name}</Text>
        <Text style={s.percent}>{props.loading ? "…" : `${r.percent}%`}</Text>
      </Row>
      <Progress value={r.done} max={Math.max(1, r.total)} />
      {props.loading ? <Text style={s.dim}>Reading this area from your game…</Text> : null}
      {props.failed ? <Text style={s.draft}>Couldn't read this area from your game (it's tried again next time the Map opens): {props.failed}</Text> : null}
      {r.draft ? <Text style={s.draft}>Draft pin list — not the app's yet</Text> : null}
      {unreadable(r).map((line) => <Text key={line} style={s.dim}>{line}</Text>)}
      <Card>
        {r.byType.map((t) => (
          <Row key={t.type} justify="between">
            <Text style={s.type}>{t.type}</Text>
            <Text>{t.done} / {t.total}</Text>
          </Row>
        ))}
      </Card>
      <Divider />
      <Column gap="$space.1">
        {r.pins.map(({ pin, state }) => (
          <Row key={pin.id} gap="$space.2">
            <Text>{MARK[state]}</Text>
            <Text style={state === "done" ? s.dim : undefined}>{pin.label}</Text>
          </Row>
        ))}
      </Column>
    </Column>
  );
}

export function MapWindow(props: {
  areas: readonly ShippedSpec[];
  start: number;
  debug?: (line: string) => void;
  closeOn: string;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(Math.max(0, props.start));
  useSyncExternalStore(areaStore.subscribe, areaStore.version);
  const at = Math.min(index, Math.max(0, props.areas.length - 1));
  const current = props.areas.length ? shown(props.areas[at], props.debug) : null;
  return (
    <Window title="Map" fullscreen closeOn={props.closeOn} onClose={props.onClose}>
      {current === null ? (
        <Text>No areas yet.</Text>
      ) : (
        <Tabs titles={props.areas.map((a) => a.name)} selected={at} onChange={setIndex}>
          {props.areas.map((a, i) =>
            i === at ? <AreaView key={a.id} area={current.area} loading={current.loading} failed={current.failed} /> : <Text key={a.id}> </Text>,
          )}
        </Tabs>
      )}
    </Window>
  );
}
