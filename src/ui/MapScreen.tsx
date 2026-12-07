// The Map screen: a list of every area with its completion, and each area with a tally per pin type and every pin
// with its state. Skeleton look: the phone app's layout and art come in the polish pass (Mark's rule 1), on top of
// this data path.

import { Image, Text, styles, useGame, useSetting, useState, useSyncExternalStore } from "longshot/ui";
import { state } from "longshot/game";
import { Button, Card, Column, Divider, Grid, PageBody, Progress, Row } from "longshot/ui/kit";
import { Pressable } from "longshot/ui";
import type { AreaSpec, ShippedSpec } from "../core/spec.ts";
import { evaluateArea, type AreaResult, type PinState } from "../core/evaluate.ts";
import { gameReader } from "../core/gameReader.ts";
import { areaStore, shown } from "../core/areas.ts";

export const s = styles({
  body: { padding: "$space.4", gap: "$space.3", background: "$surface", size: { width: "100%", height: "100%" } },
  // the lines above a screen's list keep their height; the list (a scroll area) takes what's left
  head: { gap: "$space.3", flexShrink: 0 },
  list: { flexGrow: 1, minSize: { height: 0 } },
  // a row in a list keeps its height: one whose text wraps (a narrow window, a long reason) grows, never overlaps
  item: { flexShrink: 0 },
  art: { size: { width: "100%", height: 420 }, flexShrink: 0 },
  title: { fontSize: "$text.large", fontWeight: "bold" },
  percent: { fontSize: "$text.large", fontWeight: "bold" },
  draft: { color: "$warn" },
  type: { fontWeight: "bold" },
  dim: { color: "$muted" },
  row: { flexGrow: 1, gap: "$space.4" },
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

/** The area's own map picture for the era Link is in (else the other era's), from the player's game. */
function AreaArtView(props: { area: AreaSpec }) {
  // (opt-in: a Longshot without <Image game> refuses the prop, which would stop the window drawing)
  const [on] = useSetting("mapArt");
  const age = useGame(() => state().age);
  if (!on) return null;
  const art = props.area.art;
  const path = art ? (age === "adult" ? art.adult ?? art.child : art.child ?? art.adult) : undefined;
  return path ? <Image game={path} fit="contain" style={s.art} /> : null;
}

function AreaView(props: { area: AreaSpec; loading: boolean; failed?: string; onBack: () => void }) {
  const r = useGame(() => evaluateArea(props.area, gameReader), same);
  return (
    <Column style={s.body}>
      <Column style={s.head}>
      <Row><Button onPress={props.onBack} autoFocus>◀ All areas</Button></Row>
      <Row justify="between">
        <Text style={s.title}>{r.name}</Text>
        <Text style={s.percent}>{props.loading ? "…" : `${r.percent}%`}</Text>
      </Row>
      <Progress value={r.done} max={Math.max(1, r.total)} />
      <AreaArtView area={props.area} />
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
      </Column>
      <PageBody page="pins" style={s.list}>
        {r.pins.map(({ pin, state }) => (
          <Pressable key={pin.id} focusRow style={s.item}>
            <Row gap="$space.2">
              <Text>{MARK[state]}</Text>
              <Text style={state === "done" ? s.dim : undefined}>{pin.label}</Text>
            </Row>
          </Pressable>
        ))}
      </PageBody>
    </Column>
  );
}

/** One area's line in the list: its name and completion, read from the game as the list shows it. */
function AreaRow(props: { spec: ShippedSpec; focus: boolean; debug?: (line: string) => void; onPress: () => void }) {
  const now = shown(props.spec, props.debug);
  const r = useGame(() => evaluateArea(now.area, gameReader), same);
  const value = now.failed ? "!" : now.loading ? "…" : `${r.percent}%`;
  return (
    <Button onPress={props.onPress} autoFocus={props.focus}>
      <Row justify="between" style={s.row}>
        <Text>{props.spec.name}</Text>
        <Text style={s.type}>{value}</Text>
      </Row>
    </Button>
  );
}

/** Every area with its completion, as the app's Map opens; choosing one opens it. */
function AreaList(props: { areas: readonly ShippedSpec[]; focus: number; debug?: (line: string) => void;
  onPick: (i: number) => void }) {
  return (
    <Column style={s.body}>
      <Column style={s.head}><Text style={s.title}>Areas</Text></Column>
      <PageBody page="areas" style={s.list}>
        <Grid columns={2} gap="$space.2">
          {props.areas.map((a, i) => (
            <AreaRow key={a.id} spec={a} focus={i === props.focus} debug={props.debug} onPress={() => props.onPick(i)} />
          ))}
        </Grid>
      </PageBody>
    </Column>
  );
}

/** The Map: the area Link is in as it opens (or the list of every area when he is in none); every area one press
 *  away. */
export function MapScreen(props: { areas: readonly ShippedSpec[]; start: number; debug?: (line: string) => void }) {
  // the area open (Link's, as the Map opens), or null for the list of every area
  const [open, setOpen] = useState<number | null>(props.start >= 0 ? props.start : null);
  const [last, setLast] = useState(Math.max(0, props.start));
  useSyncExternalStore(areaStore.subscribe, areaStore.version);
  const at = open === null ? null : Math.min(open, props.areas.length - 1);
  const current = at !== null && at >= 0 ? shown(props.areas[at], props.debug) : null;
  if (props.areas.length === 0) return <Text>Reading the areas…</Text>;
  return current !== null && at !== null ? (
    <AreaView key={props.areas[at].id} area={current.area} loading={current.loading} failed={current.failed}
      onBack={() => { setLast(at); setOpen(null); }} />
  ) : (
    <AreaList areas={props.areas} focus={last} debug={props.debug} onPick={(i) => { setLast(i); setOpen(i); }} />
  );
}
