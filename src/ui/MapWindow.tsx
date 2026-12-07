// The Map screen for one area: its completion, a tally per pin type, and every pin with its state. Skeleton look: the
// phone app's layout and art come in the polish pass (Mark's rule 1), on top of this data path.

import { Text, Window, styles, useGame } from "longshot/ui";
import { Card, Column, Divider, Progress, Row } from "longshot/ui/kit";
import type { AreaSpec } from "../core/spec.ts";
import { evaluateArea, type AreaResult, type PinState } from "../core/evaluate.ts";
import { gameReader } from "../core/gameReader.ts";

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
  return a.key === b.key;
}

export function MapWindow(props: { area: AreaSpec; closeOn: string; onClose: () => void }) {
  const r = useGame(() => evaluateArea(props.area, gameReader), same);
  return (
    <Window title="Map" fullscreen closeOn={props.closeOn} onClose={props.onClose}>
      <Column style={s.body}>
        <Row justify="between">
          <Text style={s.title}>{r.name}</Text>
          <Text style={s.percent}>{r.percent}%</Text>
        </Row>
        <Progress value={r.done} max={Math.max(1, r.total)} />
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
    </Window>
  );
}
