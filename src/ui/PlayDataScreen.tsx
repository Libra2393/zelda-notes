// My Play Data: the save's numbers by section, and the medals they earn. Read from the save each time the screen opens
// (thousands of flags: in chunks, a frame given back between them), never every frame.

import { Text, styles, useEffect, useState } from "longshot/ui";
import { Card, Column, PageBody, Row } from "longshot/ui/kit";
import type { FlagReader } from "../core/evaluate.ts";
import { evaluatePlayData, type PlayData } from "../core/playdata.ts";
import type { PlayDataFiles } from "../core/playdataFiles.ts";
import { s as base } from "./MapScreen.tsx";

const s = styles({
  section: { fontWeight: "bold", color: "$accent" },
  row: { gap: "$space.4" },
});

function number(v: number | null): string {
  return v === null ? "?" : v.toLocaleString("en-US");
}

export function PlayDataScreen(props: { files: PlayDataFiles | null; read: FlagReader; pause: () => Promise<void> }) {
  const [data, setData] = useState<PlayData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const spec = props.files?.spec;
    if (!spec) return;
    let live = true;
    evaluatePlayData(spec, props.files!.families, props.read, props.pause).then(
      (d) => { if (live) setData(d); },
      (e) => { if (live) setError(String(e)); },
    );
    return () => { live = false; };
  }, [props.files]);

  if (!props.files) return <Text>Reading the Play Data files…</Text>;
  if (!props.files.spec) return <Text style={base.dim}>No Play Data in this version of the mod yet.</Text>;
  if (error) return <Text style={base.draft}>Couldn't read your Play Data: {error}</Text>;
  if (!data) return <Text style={base.dim}>Reading your save…</Text>;

  const sections: string[] = [];
  for (const st of data.stats) if (!sections.includes(st.spec.section)) sections.push(st.spec.section);
  const earned = data.medals.filter((m) => m.earned).length;
  return (
    <Column style={base.body}>
      <Row justify="between">
        <Text style={base.title}>My Play Data</Text>
        <Text style={base.percent}>{earned} / {data.medals.length} medals</Text>
      </Row>
      {data.draft ? <Text style={base.draft}>Draft — not checked against the app yet</Text> : null}
      <PageBody page="playdata">
        {sections.map((sec) => (
          <Column key={sec} gap="$space.1">
            <Text style={s.section}>{sec}</Text>
            <Card>
              {data.stats.filter((st) => st.spec.section === sec).map((st) => (
                <Row key={st.spec.id} justify="between" style={s.row}>
                  <Text>{st.spec.label}</Text>
                  <Text style={base.type}>
                    {number(st.value)}{st.unreadable && st.value !== null ? ` (+${st.unreadable} unreadable)` : ""}
                  </Text>
                </Row>
              ))}
            </Card>
          </Column>
        ))}
        <Text style={s.section}>Medals</Text>
        <Card>
          {data.medals.map((m) => (
            <Row key={m.spec.id} gap="$space.2">
              <Text>{m.earned === null ? "?" : m.earned ? "✓" : "○"}</Text>
              <Text style={m.earned ? base.dim : undefined}>{m.spec.label}</Text>
            </Row>
          ))}
        </Card>
      </PageBody>
    </Column>
  );
}
