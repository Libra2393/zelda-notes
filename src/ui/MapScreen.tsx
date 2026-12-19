// The Map screen: a list of every area with its completion, and each area with a tally per pin type and every pin
// with its state. Skeleton look: the phone app's layout and art come in the polish pass (Mark's rule 1), on top of
// this data path.

import { Text, styles, useEffect, useGame, useSetting, useState, useSyncExternalStore } from "longshot/ui";
import { MapCanvas, placePins } from "./MapCanvas.tsx";
import { areaOf, hasParam, loadMapInfo, type MapInfo } from "../core/mapinfo.ts";
import { state } from "longshot/game";
import { Button, Card, Column, Divider, Grid, PageBody, Progress, Row } from "longshot/ui/kit";
import { Pressable } from "longshot/ui";
import type { AreaSpec, ShippedSpec } from "../core/spec.ts";
import { evaluateArea, type AreaResult, type PinState } from "../core/evaluate.ts";
import { gameReader } from "../core/gameReader.ts";
import { areaStore, shown } from "../core/areas.ts";
import { kindShown, toggleKind, visibleResult, type HiddenKinds } from "../core/pinFilters.ts";

export const s = styles({
  // rounded as the game's own panels are
  body: { padding: "$space.4", gap: "$space.3", background: "$surface", borderRadius: "$radius.card",
    size: { width: "100%", height: "100%" } },
  // the lines above a screen's list keep their height; the list (a scroll area) takes what's left
  head: { gap: "$space.3", flexShrink: 0 },
  list: { flexGrow: 1, minSize: { height: 0 } },
  // a row in a list keeps its height: one whose text wraps (a narrow window, a long reason) grows, never overlaps
  item: { flexShrink: 0 },
  // a pin's line is one line: it never wraps (a wrapped line was given one line's height and overdrew the next)
  line: { flexShrink: 0 },
  small: { fontSize: "$text.small" },
  split: { gap: "$space.4", flexGrow: 1, minSize: { height: 0 } },
  side: { flexGrow: 1, minSize: { height: 0, width: 360 } },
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

// the game's map data, read once (null: this Longshot can't, or the files aren't as expected)
let mapInfo: Promise<MapInfo | null> | null = null;
function useMapInfo(): MapInfo | null {
  const [info, setInfo] = useState<MapInfo | null>(null);
  useEffect(() => {
    if (!hasParam()) return;
    mapInfo ??= loadMapInfo().catch(() => null);
    let live = true;
    mapInfo.then((i) => { if (live) setInfo(i); });
    return () => { live = false; };
  }, []);
  return info;
}

type Era = "child" | "adult";

/** The area's map for an era: the game's own pairing (its map screen lists each area's child map, then its adult
 *  one: Hyrule Castle's adult map is GanonCastle), else the _Child / _Adult name, else the area's first map. */
function eraMap(area: AreaSpec, era: Era, info: MapInfo | null): string | undefined {
  const maps = area.maps ?? [];
  const pair = info ? areaOf(info, maps[0] ?? "")?.maps : undefined;
  const paired = pair?.[era === "adult" ? 1 : 0];
  if (paired && maps.includes(paired)) return paired;
  const want = era === "adult" ? "_Adult" : "_Child";
  return maps.find((m) => m.endsWith(want)) ?? maps[0];
}

/** Whether the area has a different map in each era (the switch shows only then). */
function bothEras(area: AreaSpec, info: MapInfo | null): boolean {
  const child = eraMap(area, "child", info), adult = eraMap(area, "adult", info);
  return !!child && !!adult && child !== adult;
}

/** Child / Adult: which era's picture the map shows. It opens on Link's own; the one shown is marked. */
function EraSwitch(props: { era: Era; onChange: (era: Era) => void }) {
  return (
    <Row gap="$space.2">
      {(["child", "adult"] as const).map((e) => (
        <Button key={e} onPress={() => props.onChange(e)}>
          {`${props.era === e ? "● " : ""}${e === "child" ? "Child" : "Adult"}`}
        </Button>
      ))}
    </Row>
  );
}

function AreaView(props: { area: AreaSpec; loading: boolean; failed?: string; onBack: () => void;
  hidden: HiddenKinds; onToggleKind: (kind: string) => void; debug?: (line: string) => void }) {
  const r = useGame(() => evaluateArea(props.area, gameReader), same);
  const [show] = useSetting("mapArt");
  const info = useMapInfo();
  const age = useGame(() => state().age);
  const [picked, setPicked] = useState<Era | null>(null);   // (null: Link's own era)
  const era: Era = picked ?? (age === "adult" ? "adult" : "child");
  const [selected, setSelected] = useState<string | null>(null);
  const map = eraMap(props.area, era, info);
  // the Display Filters (props.hidden, held by the Map so they stay across areas): hidden kinds leave the map, the
  // list and the stick's walk, but not the tallies or the percent above (visibleResult keeps the full counts)
  const filtered = visibleResult(r, props.hidden);
  // a pin whose kind is hidden now is no longer selected: not ringed on the map, and its card clears
  const shownSelected = filtered.pins.some((p) => p.pin.id === selected) ? selected : null;
  const placed = show && info && map ? placePins(info, filtered, map, props.debug) : null;
  const pinList = <PinList r={filtered} onSelect={setSelected} />;
  return (
    <Column style={s.body}>
      <Column style={s.head}>
      <Row justify="between">
        <Button onPress={props.onBack} autoFocus>◀ All areas</Button>
        {placed && bothEras(props.area, info) ? <EraSwitch era={era} onChange={setPicked} /> : null}
      </Row>
      <Row justify="between">
        <Text style={s.title}>{r.name}</Text>
        <Text style={s.percent}>{props.loading ? "…" : `${r.percent}%`}</Text>
      </Row>
      <Progress value={r.done} max={Math.max(1, r.total)} />
      {props.loading ? <Text style={s.dim}>Reading this area from your game…</Text> : null}
      {props.failed ? <Text style={s.draft}>Couldn't read this area from your game (it's tried again next time the Map opens): {props.failed}</Text> : null}
      {r.draft ? <Text style={s.draft}>Draft pin list — not the app's yet</Text> : null}
      {unreadable(r).map((line) => <Text key={line} style={s.dim}>{line}</Text>)}
      <Text style={[s.dim, s.small]}>Display filters: tap a kind to show or hide its pins</Text>
      <Card>
        {r.byType.map((t) => {
          const shown = kindShown(props.hidden, t.type);
          return (
            <Button key={t.type} onPress={() => props.onToggleKind(t.type)}>
              <Row justify="between" style={s.row}>
                <Text style={shown ? s.type : [s.type, s.dim]}>{`${shown ? "● " : "○ "}${t.label ?? t.type}`}</Text>
                <Text>{t.done} / {t.total}</Text>
              </Row>
            </Button>
          );
        })}
      </Card>
      <Divider />
      </Column>
      {placed ? (
        <Row style={s.split}>
          <MapCanvas picture={placed.picture} pins={placed.pins} selected={shownSelected} onSelect={setSelected}
            debug={props.debug} />
          <Column style={s.side}>
            <PinCard r={r} id={shownSelected} />
            {pinList}
          </Column>
        </Row>
      ) : (
        // (no picture: the card above the list, so a pin chosen in the list still says what it is)
        <Column style={s.split}>
          <PinCard r={r} id={shownSelected} />
          {pinList}
        </Column>
      )}
    </Column>
  );
}

const STATE_TEXT: Record<PinState, string> = { done: "Collected", open: "Not collected yet", unknown: "Can't be read yet" };
// (the catalogue's word on an open pin: whether everything it takes is in hand)
const LINE_TEXT: Record<"available" | "locked" | "done", string> = { available: "you can get it now", locked: "not yet", done: "" };

/** The selected pin: what it is and whether it's done (the app's tap on a pin). */
function PinCard(props: { r: AreaResult; id: string | null }) {
  const it = props.id ? props.r.pins.find((p) => p.pin.id === props.id) : undefined;
  return (
    <Card style={s.head}>
      {it ? (
        <Column gap="$space.1">
          <Text style={s.title}>{it.pin.label}</Text>
          <Text>{MARK[it.state]} {STATE_TEXT[it.state]}{it.state === "open" && it.line ? ` — ${LINE_TEXT[it.line]}` : ""}{it.state === "unknown" && it.pin.why ? ` — ${it.pin.why}` : ""}</Text>
          {it.pin.reward ? <Text>Gives: {it.pin.reward}</Text> : null}
          {it.pin.needs ? <Text>Needs: {it.pin.needs}</Text> : null}
          {it.pin.detail ? <Text style={s.dim}>{it.pin.detail}</Text> : null}
          <Text style={s.dim}>{it.pin.typeLabel ?? it.pin.type}</Text>
        </Column>
      ) : (
        <Text style={s.dim}>Move to a pin on the map to see what it is.</Text>
      )}
    </Card>
  );
}

function PinList(props: { r: AreaResult; onSelect: (id: string) => void }) {
  const r = props.r;
  return (
      <PageBody page="pins" style={s.list}>
        {r.pins.map(({ pin, state }) => (
          <Pressable key={pin.id} focusRow style={s.item} onFocus={() => props.onSelect(pin.id)}>
            {/* (the name on its line and what it holds on the next, each one line: a row grows by lines, never wraps
                 one over the next) */}
            <Row gap="$space.2">
              <Text style={s.line}>{MARK[state]}</Text>
              <Column style={s.line}>
                <Text style={state === "done" ? [s.line, s.dim] : s.line}>{pin.label}</Text>
                {pin.reward ? <Text style={[s.line, s.dim, s.small]}>{pin.reward}</Text> : null}
              </Column>
            </Row>
          </Pressable>
        ))}
      </PageBody>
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
  // the Display Filters: the kinds hidden on the map, held here so the choice stays while areas are switched
  const [hidden, setHidden] = useState<HiddenKinds>(new Set<string>());
  const [last, setLast] = useState(Math.max(0, props.start));
  useSyncExternalStore(areaStore.subscribe, areaStore.version);
  const at = open === null ? null : Math.min(open, props.areas.length - 1);
  const current = at !== null && at >= 0 ? shown(props.areas[at], props.debug) : null;
  if (props.areas.length === 0) return <Text>Reading the areas…</Text>;
  return current !== null && at !== null ? (
    <AreaView key={props.areas[at].id} area={current.area} loading={current.loading} failed={current.failed}
      hidden={hidden} onToggleKind={(kind) => setHidden(toggleKind(hidden, kind))}
      debug={props.debug}
      onBack={() => { setLast(at); setOpen(null); }} />
  ) : (
    <AreaList areas={props.areas} focus={last} debug={props.debug} onPick={(i) => { setLast(i); setOpen(i); }} />
  );
}
