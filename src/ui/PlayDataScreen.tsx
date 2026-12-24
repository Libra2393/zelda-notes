// My Play Data: the save's numbers by section, and the medals they earn. Read from the save each time the screen opens
// (thousands of flags: in chunks, a frame given back between them), never every frame.

import { Pressable, Text, styles, useEffect, useState } from "longshot/ui";
import { Card, Column, PageBody, Row } from "longshot/ui/kit";
import type { FlagReader } from "../core/evaluate.ts";
import { evaluatePlayData, TIERS, type MedalValue, type PlayData } from "../core/playdata.ts";
import type { PlayDataFiles } from "../core/playdataFiles.ts";
import { BOSS_RUSHES, clock, TIME_TRIALS, trialTime } from "../core/medals.ts";
import { s as base } from "./MapScreen.tsx";

const s = styles({
  section: { fontWeight: "bold", color: "$accent" },
  row: { gap: "$space.4" },
});

function number(v: number | null): string {
  return v === null ? "?" : v.toLocaleString("en-US");
}

function medalLine(m: MedalValue): string {
  if (m.tier === null) return m.spec.tiers?.length ? "—" : "thresholds not known yet";
  const at = m.tier === 0 ? "not yet" : TIERS[m.tier - 1];
  return m.next === null ? at : `${at} · ${number(m.value)} / ${number(m.next)}`;
}

export function PlayDataScreen(props: { files: PlayDataFiles | null; read: FlagReader; pause: () => Promise<void>;
  held: (item: string) => number | null }) {
  const [data, setData] = useState<PlayData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const spec = props.files?.spec;
    if (!spec) return;
    let live = true;
    evaluatePlayData(spec, props.files!.families, props.read, props.pause, props.held).then(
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
  const earned = data.medals.filter((m) => (m.tier ?? 0) > 0).length;
  // (a medal whose number or tiers aren't known yet can't be earned: the count says how many can be told)
  const told = data.medals.filter((m) => m.tier !== null).length;
  return (
    <Column style={base.body}>
      <Column style={base.head}>
        <Row justify="between">
          <Text style={base.title}>My Play Data</Text>
          <Text style={base.percent}>{earned} / {told} medals{told < data.medals.length ? ` (${data.medals.length - told} not known yet)` : ""}</Text>
        </Row>
        {data.draft ? <Text style={base.draft}>Draft — not checked against the app yet</Text> : null}
      </Column>
      <PageBody page="playdata" style={base.list}>
        {sections.map((sec) => (
          <Column key={sec} gap="$space.1" style={base.item}>
            <Text style={s.section}>{sec}</Text>
            <Card>
              {data.stats.filter((st) => st.spec.section === sec).map((st) => (
                <Pressable key={st.spec.id} focusRow style={base.item}>
                <Row justify="between" style={s.row}>
                  <Text>{st.spec.label}</Text>
                  <Text style={st.value === null ? base.dim : base.type}>
                    {st.value === null ? (st.why ?? "?")
                      : `${number(st.value)}${st.unreadable ? ` (+${st.unreadable} unreadable)` : ""}`}
                  </Text>
                </Row>
                </Pressable>
              ))}
            </Card>
          </Column>
        ))}
        <Text style={s.section}>Hall of Fallen Foes</Text>
        <Card style={base.item}>
          {(() => {
            const times = [...TIME_TRIALS, ...BOSS_RUSHES].map((k) => trialTime(k, props.read.float, props.read.flag));
            if (!times.some((t) => t.read)) {
              return <Text style={base.dim}>Best times need Longshot 4.3 or later (float flags).</Text>;
            }
            return [
              <Text key="note" style={base.dim}>Times assume 60 frames a second (not yet checked against a recorded time).</Text>,
              ...times.map((t) => (
                <Pressable key={t.key} focusRow style={base.item}>
                  <Row justify="between" style={s.row}>
                    <Text>{t.medal ? "✓ " : ""}{t.name}</Text>
                    <Text style={t.seconds === null ? base.dim : base.type}>
                      {t.seconds === null ? (t.read ? "no time yet" : "?")
                        : `${clock(t.seconds)}${t.medal ? ` · ${t.medal}` : ""}`}
                    </Text>
                  </Row>
                </Pressable>
              )),
            ];
          })()}
        </Card>
        <Text style={s.section}>Medals</Text>
        <Card style={base.item}>
          {data.medals.map((m) => (
            <Pressable key={m.spec.id} focusRow style={base.item}>
              <Row justify="between" style={s.row}>
                <Text>{(m.tier ?? 0) > 0 ? "✓ " : ""}{m.spec.label}</Text>
                <Text style={(m.tier ?? 0) > 0 ? base.type : base.dim}>{medalLine(m)}</Text>
              </Row>
            </Pressable>
          ))}
        </Card>
      </PageBody>
    </Column>
  );
}
