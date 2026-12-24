// The Map screen: a list of every area with its completion, and each area with a tally per pin type and every pin
// with its state. Skeleton look: the phone app's layout and art come in the polish pass (Mark's rule 1), on top of
// this data path.

import { Text, styles, useEffect, useGame, useSetting, useState, useSyncExternalStore } from "longshot/ui";
import { MapCanvas, onMap } from "./MapCanvas.tsx";
import { FiltersPanel, filtered, useFilters } from "./Filters.tsx";
import { floorOf, framePins, gameFrame, hasMapFrame, type Floor, type MapFrame } from "../core/mapinfo.ts";
import { redrawFrame } from "../core/redraws.ts";
import { nearestOpen } from "../core/nearest.ts";
import { state } from "longshot/game";
import { linkPlace } from "../core/linkPlace.ts";
import { event } from "longshot/mods";
import { Badge, Button, Card, Column, Divider, Fact, Grid, HelpLine, PageBody, Progress, Row, SearchField, searchItems } from "longshot/ui/kit";
import { Pressable } from "longshot/ui";
import type { AreaSpec, ShippedSpec } from "../core/spec.ts";
import { evaluateArea, type AreaResult, type PinState } from "../core/evaluate.ts";
import { gameReader } from "../core/gameReader.ts";
import { areaStore, shown, shownForList } from "../core/areas.ts";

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
  // (stretched: the kit's Row centres its children, which left the map no height at all, drawing nothing, and the
  //  side column its content's height, spilling a long list over the panel's top and the floor buttons)
  split: { gap: "$space.4", flexGrow: 1, minSize: { height: 0 }, alignItems: "stretch" },
  // (the card and the list beside the map: a fixed width, the map takes the rest)
  side: { flexShrink: 0, size: { width: 440 }, minSize: { height: 0 } },
  title: { fontSize: "$text.large", fontWeight: "bold" },
  percent: { fontSize: "$text.large", fontWeight: "bold" },
  draft: { color: "$warn" },
  type: { fontWeight: "bold" },
  dim: { color: "$muted" },
  row: { flexGrow: 1, gap: "$space.4" },
});

/** The app's own names for its map's categories (its Display Filters: Locations, Characters, Treasures), for the kinds
 *  it has; a kind it has no category for keeps the catalogue's name. */
export const CATEGORY: Record<string, string> = {
  grotto: "Hidden Holes", gossip: "Gossip Stones", bean: "Fresh Soil", thought: "Fairy Thoughts", scarecrow: "Scarecrow Spots",
  scrub: "Business Scrubs", enemy: "Enemies",
  skulltula: "Gold Skulltulas", heart: "Pieces of Heart", chest: "Treasure Chests",
  silver: "Silver Rupees", key: "Small Keys", song: "Songs", place: "Shops & Places",
};

const MARK: Record<PinState, string> = { done: "✓", open: "○", unknown: "?" };

/** One line per kind and reason the area's "?" pins can't be read (the rule's own reason, else the build's), naming
 *  the kind so the line says which pins they are. */
function unreadable(r: AreaResult): string[] {
  const by = new Map<string, number>();
  for (const { pin, state } of r.pins)
    if (state === "unknown" && !pin.info) {
      const kind = pin.typeLabel ?? CATEGORY[pin.type] ?? pin.type;
      const line = `${kind}: ${pin.why ?? "this build can't read them"}`;
      by.set(line, (by.get(line) ?? 0) + 1);
    }
  return [...by].map(([line, n]) => `? ${n} × ${line}`);
}

function same(a: AreaResult, b: AreaResult): boolean {
  return a.id === b.id && a.key === b.key && a.name === b.name;
}

// each map's frame (its picture and where it lies over the world), read once a run; null: the game has no picture
const frames = new Map<string, Promise<MapFrame | null>>();
/** A map's frame: undefined while it is read, null when the game has none. */
function useMapFrame(map: string | undefined): MapFrame | null | undefined {
  const [frame, setFrame] = useState<{ map: string; frame: MapFrame | null } | null>(null);
  useEffect(() => {
    if (!map || !hasMapFrame()) return;
    let f = frames.get(map);
    if (!f) {
      f = gameFrame(map).catch(() => null);
      frames.set(map, f);
    }
    let live = true;
    f.then((got) => { if (live) setFrame({ map, frame: got }); });
    return () => { live = false; };
  }, [map]);
  if (!map || !hasMapFrame()) return null;
  return frame && frame.map === map ? frame.frame : undefined;
}

type Era = "child" | "adult";

/** The area's map for an era: its _Child / _Adult map, else (an area whose eras' maps are named otherwise: Hyrule
 *  Castle's adult map is GanonCastle) the first map for a child and the second for an adult, else its only map. */
function eraMap(area: AreaSpec, era: Era): string | undefined {
  const maps = area.maps ?? [];
  const want = era === "adult" ? "_Adult" : "_Child";
  const named = maps.find((m) => m.endsWith(want));
  if (named) return named;
  if (maps.some((m) => /_(Child|Adult)$/.test(m))) return maps[0];
  return (era === "adult" ? maps[1] : maps[0]) ?? maps[0];
}

/** Whether the area has a different map in each era (the switch shows only then). */
function bothEras(area: AreaSpec): boolean {
  const child = eraMap(area, "child"), adult = eraMap(area, "adult");
  return !!child && !!adult && child !== adult;
}

/** A dungeon's floors: "All" (the whole dungeon, when the game has a picture of it) and each floor, top to bottom; the
 *  one shown is marked. */
function FloorSwitch(props: { floors: readonly Floor[]; floor: number; all: boolean; onChange: (i: number) => void }) {
  return (
    <Row gap="$space.2" wrap>
      {props.all ? <Button onPress={() => props.onChange(-1)}>{`${props.floor === -1 ? "● " : ""}All`}</Button> : null}
      {props.floors.map((f, i) => (
        <Button key={f.name} onPress={() => props.onChange(i)}>{`${props.floor === i ? "● " : ""}${f.name}`}</Button>
      ))}
    </Row>
  );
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

const selectedEvent = event<{ id: string; label: string; map: string; at: number[] } | null>("selected");

function AreaView(props: { area: AreaSpec; loading: boolean; failed?: string; onBack: () => void;
  debug?: (line: string) => void }) {
  const r = useGame(() => evaluateArea(props.area, gameReader), same);
  const [show] = useSetting("mapArt");
  const age = useGame(() => state().age);
  const [picked, setPicked] = useState<Era | null>(null);   // (null: Link's own era)
  const era: Era = picked ?? (age === "adult" ? "adult" : "child");
  const [selected, setSelected] = useState<string | null>(null);
  const [floorIndex, setFloor] = useState<number | null>(null);   // (-1: the whole dungeon; null: not chosen yet)
  // (where Link was last in play, for the floor a dungeon opens on: the game's own map screen opens on his)
  const here = linkPlace();
  const map = eraMap(props.area, era);
  // the selected pin, told to any mod that listens (a developer's warp: tools/warp), on the era's map shown
  useEffect(() => {
    const pin = r.pins.find((p) => p.pin.id === selected)?.pin;
    const on = pin?.at ? (map && onMap(pin, map) ? map : pin.map) : undefined;
    try {
      selectedEvent.emit(pin?.at && on ? { id: pin.id, label: pin.label, map: on, at: [...pin.at] } : null);
    } catch { /* (an older Longshot with no events between mods) */ }
  }, [selected, map]);
  const frame = useMapFrame(show ? map : undefined);
  const pictured = frame && map && (frame.picture || frame.floors.some((f) => f.back || f.main)) ? frame : null;
  // (a map the game has no picture of: our own plain ground with the pins at their places to each other)
  // (only once the game has said it has none: not while its frame is still being read)
  // (our own drawing of the map, once registered: it shows the way where the game's picture does not, and draws the
  //  maps the game has none of; core/redraws.ts)
  const redrawn = show && map ? redrawFrame(map, undefined, props.area.id) : null;
  const drawable = redrawn ?? pictured ?? (show && map && frame === null && hasMapFrame()
    ? framePins(r.pins.filter((p) => p.pin.at && onMap(p.pin, map)).map((p) => p.pin.at!)) : null);
  // (a dungeon the game has no whole picture of, Spirit Temple's: its first floor, and no "All")
  // (a dungeon opens on a floor, as the game's map screen does: Link's own when he is in it, else 1F, else the top;
  //  All, a choice, draws every floor out side by side)
  const linkFloor = drawable && map && here && (here.map === map || here.map === `${map}_Alternative`)
    ? floorOf(drawable.floors, { at: here.at }) : -1;
  const first = drawable ? (linkFloor >= 0 ? linkFloor : Math.max(0, drawable.floors.findIndex((f) => f.name === "1F"))) : 0;
  const shownFloor = !drawable?.floors.length ? -1 : floorIndex === null ? first : floorIndex;
  const floor = drawable && shownFloor >= 0 ? drawable.floors[shownFloor] ?? null : null;
  // (the list follows the map: the pins of the era shown, and those found on no map, a Big Poe, a fairy)
  // (and on a floor, the pins on it, as the map shows them, with those on no map and those no floor claims, so
  //  nothing is lost from the list)
  const shownAt = floor && drawable ? drawable.floors.indexOf(floor) : -1;
  const filters = useFilters();
  const rf = filtered(r, filters);
  // (a kind out of the completion (an extra, or a pin to find) whose filter is off: gone from the header too, its
  //  tally and its "?" line, so the area reads as the app's)
  const extraOff = (type: string) => filters.hidden.has(type) && r.pins.every((p) => p.pin.type !== type || p.pin.uncounted || p.pin.info);
  const [showFilters, setShowFilters] = useState(false);
  // (the nearest not yet got from where Link stands, in this area on the era's map and his floor: straight lines)
  const near = drawable && map ? nearestOpen(rf, here, map, drawable.floors) : [];
  const everyPin = r.pins.map((p) => p.pin);   // (a floor by its neighbours, for a pin with only its height)
  const listed = drawable && map ? rf.pins.filter((p) => {
    if (!p.pin.maps?.length) return true;
    if (!onMap(p.pin, map)) return false;
    if (!floor) return true;
    const at = floorOf(drawable.floors, p.pin, everyPin);
    return at === shownAt || at < 0;
  }) : rf.pins;
  const pinList = showFilters ? <FiltersPanel onClose={() => setShowFilters(false)} />
    : <PinList pins={listed} onSelect={setSelected} />;
  return (
    <Column style={s.body}>
      <Column style={s.head}>
      {/* (the switches right after the back button, not at the far end: the D-pad's Right goes to the nearest control
           that way, which at the far end was a pin of the map below, not the floors) */}
      <Row gap="$space.4" wrap>
        <Button onPress={props.onBack} autoFocus>◀ All areas</Button>
        {drawable && bothEras(props.area) ? <EraSwitch era={era} onChange={setPicked} /> : null}
        <Button onPress={() => setShowFilters(!showFilters)}>{showFilters ? "● Filters" : "Filters"}</Button>
        {drawable && drawable.floors.length
          ? <FloorSwitch floors={drawable.floors} floor={shownFloor} all onChange={setFloor} /> : null}
      </Row>
      <Row justify="between">
        <Text style={s.title}>{r.name}</Text>
        <Text style={s.percent}>{props.loading ? "…" : `${r.percent}%`}</Text>
      </Row>
      <Progress value={r.done} max={Math.max(1, r.total)} />
      {props.loading ? <Text style={s.dim}>Reading this area from your game…</Text> : null}
      {props.failed ? <Text style={s.draft}>Couldn't read this area from your game (it's tried again next time the Map opens): {props.failed}</Text> : null}
      {r.draft ? <Text style={s.draft}>Draft pin list — not the app's yet</Text> : null}
      {unreadable({ ...r, pins: r.pins.filter((p) => !extraOff(p.pin.type)) }).map((line) => <Text key={line} style={s.dim}>{line}</Text>)}
      {/* (the tallies on one line, wrapping: the map gets the height) */}
      <Row gap="$space.4" wrap>
        {r.byType.filter((t) => !extraOff(t.type)).map((t) => (
          <Badge key={t.type} tone={!t.info && t.total > 0 && t.done === t.total ? "accent" : "plain"}>
            {`${CATEGORY[t.type] ?? t.label ?? t.type} ${t.info ? `${t.total}` : `${t.done} / ${t.total}`}`}
          </Badge>
        ))}
      </Row>
      {near.length ? (
        <Row gap="$space.2" wrap>
          <Text style={s.type}>Nearest not yet got:</Text>
          {near.map((n) => (
            <Button key={n.id} onPress={() => setSelected(n.id)}>
              {`${n.label} · ${n.way} ${Math.round(n.distance)}${n.locked ? " (not yet)" : ""}`}
            </Button>
          ))}
        </Row>
      ) : null}
      <Divider />
      </Column>
      {drawable && map ? (
        <Row style={s.split} align="stretch">
          <MapCanvas frame={drawable} floor={floor} r={rf} map={map} selected={selected} onSelect={setSelected}
            debug={props.debug} />
          <Column style={s.side}>
            <PinCard r={r} id={selected} />
            {pinList}
          </Column>
        </Row>
      ) : (
        // (no picture: the card above the list, so a pin chosen in the list still says what it is)
        <Column style={s.split}>
          <PinCard r={r} id={selected} />
          {pinList}
        </Column>
      )}
      {/* (Longshot's help line: the focused control's help, else the controls) */}
      <HelpLine placeholder="B or N: close · D-pad or either stick: walk the pins · A: choose" />
    </Column>
  );
}

const STATE_TEXT: Record<PinState, string> = { done: "Collected", open: "Not collected yet", unknown: "Can't be read yet" };
const PLACE_TEXT: Record<PinState, string> = { done: "Found", open: "Not found yet", unknown: "Can't be read yet" };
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
          {/* (a pin to find, not to collect: no state to tell, and never a "?": Mark's rule) */}
          {/* (Longshot's fact rows: a label and its value) */}
          {it.pin.info ? null : (
          <Fact label="State" value={`${MARK[it.state]} ${(it.pin.type === "place" ? PLACE_TEXT : STATE_TEXT)[it.state]}${it.state === "open" && it.line ? ` — ${LINE_TEXT[it.line]}` : ""}${it.state === "unknown" && it.pin.why ? ` — ${it.pin.why}` : ""}`} />
          )}
          {it.pin.reward ? <Fact label="Gives" value={it.pin.reward} /> : null}
          {it.pin.needs ? <Fact label="Needs" value={it.pin.needs} /> : null}
          {it.pin.detail?.startsWith("Sells: ") ? <Fact label="Sells" value={it.pin.detail.slice(7)} />
            : it.pin.detail ? <Text style={s.dim}>{it.pin.detail}</Text> : null}
          <Fact label="Kind" value={it.pin.typeLabel ?? it.pin.type} />
        </Column>
      ) : (
        <Text style={s.dim}>Move to a pin on the map to see what it is.</Text>
      )}
    </Card>
  );
}

function PinList(props: { pins: AreaResult["pins"]; onSelect: (id: string) => void }) {
  return (
      <PageBody page="pins" style={s.list}>
        {/* (exits listed too, after the rest: a field guide names every way out, Mark) */}
        {[...props.pins.filter(({ pin }) => !pin.mapLabel), ...props.pins.filter(({ pin }) => pin.mapLabel)].map(({ pin, state }) => (
          <Pressable key={pin.id} focusRow style={s.item} onFocus={() => props.onSelect(pin.id)}>
            {/* (the name on its line and what it holds on the next, each one line: a row grows by lines, never wraps
                 one over the next) */}
            <Row gap="$space.2">
              <Text style={s.line}>{pin.mapLabel ? "»" : pin.info ? (pin.covered ? "◦" : "•") : MARK[state]}</Text>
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
  const now = shownForList(props.spec, props.debug);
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
  // (Longshot's search field: type to find an area by its name; empty shows them all)
  const [query, setQuery] = useState("");
  const items = props.areas.map((a, i) => ({ label: a.name, i }));
  const found = query.trim() ? searchItems(query, items).map((x) => x.i) : items.map((x) => x.i);
  return (
    <Column style={s.body}>
      <Column style={s.head}>
        <Text style={s.title}>Areas</Text>
        <SearchField value={query} onChange={setQuery} label="Find an area" placeholder="Find an area"
          keyboardLabel="Keyboard" spaceLabel="Space" deleteLabel="Delete" />
      </Column>
      <PageBody page="areas" style={s.list}>
        <Grid columns={2} gap="$space.2">
          {found.map((i) => (
            <AreaRow key={props.areas[i].id} spec={props.areas[i]} debug={props.debug}
              focus={found.includes(props.focus) ? i === props.focus : i === found[0]}
              onPress={() => props.onPick(i)} />
          ))}
        </Grid>
      </PageBody>
      <HelpLine placeholder="B or N: close · A: open an area" />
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
  const current = at !== null && at >= 0 ? shown(props.areas[at], props.debug, true) : null;
  if (props.areas.length === 0) return <Text>Reading the areas…</Text>;
  return current !== null && at !== null ? (
    <AreaView key={props.areas[at].id} area={current.area} loading={current.loading} failed={current.failed}
      debug={props.debug}
      onBack={() => { setLast(at); setOpen(null); }} />
  ) : (
    <AreaList areas={props.areas} focus={last} debug={props.debug} onPick={(i) => { setLast(i); setOpen(i); }} />
  );
}
