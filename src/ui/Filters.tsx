// The map's Display Filters, as the app has them: Completion Progress (All, or Incomplete only), then its categories
// by group (Locations, Characters, Treasures), each shown or hidden. Kept as the mod's settings, so they last between
// runs and the settings page shows them too. Events, the app's last one, comes when Hero's Field Notes has it.

import { Icon, Image, Text, styles, useSetting } from "longshot/ui";
import { Button, Checkbox, Column, PageBody, Row } from "longshot/ui/kit";
import type { SettingId } from "longshot";
import type { AreaResult } from "../core/evaluate.ts";

/** A category: the kinds of pin in it, its setting, its name, and an icon (our own PNG, or one of the game's map icons). */
interface Category { kinds: string[]; setting: string; name: string; icon: string | null }

export const GROUPS: { name: string; categories: Category[] }[] = [
  { name: "Locations", categories: [
    { kinds: ["grotto"], setting: "showHoles", name: "Hidden Holes", icon: "images/icons/grotto.png" },
    { kinds: ["gossip"], setting: "showGossip", name: "Gossip Stones", icon: "images/icons/gossip.png" },
    { kinds: ["bean"], setting: "showSoil", name: "Fresh Soil", icon: "mapIcon:MapIconMagicBean_00" },
    { kinds: ["scarecrow"], setting: "showScarecrows", name: "Scarecrow Spots", icon: "images/icons/scarecrow.png" },
    { kinds: ["thought"], setting: "showThoughts", name: "Fairy Thoughts", icon: "images/icons/thought.png" },
    // (exits: the place names and arrows the mod draws; a name drawn into our own drawings stays, being the picture)
    { kinds: ["place"], setting: "showPlaces", name: "Shops & Places", icon: "images/icons/place.png" },
    { kinds: ["exit"], setting: "showExits", name: "Exits", icon: null },
  ] },
  { name: "Characters", categories: [
    { kinds: ["enemy"], setting: "showEnemies", name: "Enemies", icon: "images/icons/enemy.png" },
    { kinds: ["scrub"], setting: "showScrubs", name: "Business Scrubs", icon: "images/icons/scrub.png" },
    { kinds: ["song"], setting: "showSongs", name: "Songs", icon: "images/icons/song.png" },
    { kinds: ["fairy"], setting: "showFairies", name: "Great Fairies", icon: "mapIcon:MapIconGreatFairy_00" },
    { kinds: ["poe"], setting: "showPoes", name: "Big Poes", icon: "mapIcon:MapIconGhostShop_00" },
  ] },
  { name: "Treasures", categories: [
    { kinds: ["skulltula"], setting: "showSkulltulas", name: "Gold Skulltulas", icon: "mapIcon:MapIconCollectSkullSign_00" },
    { kinds: ["heart"], setting: "showHearts", name: "Pieces of Heart", icon: "mapIcon:MapIconCollectHeartPiece_00" },
    { kinds: ["chest"], setting: "showChests", name: "Treasure Chests", icon: "mapIcon:MapIconTreasure_00" },
    // (beyond the app's categories: on, as everything is, for the fullest picture; Mark, Dec 21)
    { kinds: ["silver"], setting: "showSilver", name: "Silver Rupees", icon: "images/icons/silver.png" },
    { kinds: ["key"], setting: "showKeys", name: "Loose Small Keys", icon: "images/icons/key.png" },
  ] },
];

const s = styles({
  head: { fontWeight: "bold" },
  group: { color: "$muted" },
  tile: { flexShrink: 0 },
  // (the panel scrolls in the side column's height, as the pin list does: every group reachable, by the pad too)
  panel: { flexGrow: 1, minSize: { height: 0 } },
  line: { flexShrink: 0 },
});

/** The filters as they are now: the kinds hidden, and whether done pins are hidden. */
export function useFilters(): { hidden: Set<string>; incompleteOnly: boolean } {
  const [completion] = useSetting("completion" as SettingId);
  const shown = GROUPS.flatMap((g) => g.categories).map((c) => {
    const [on] = useSetting(c.setting as SettingId);   // (the same hooks in the same order every render)
    return { c, on: on !== false };
  });
  return { hidden: new Set(shown.filter((x) => !x.on).flatMap((x) => x.c.kinds)), incompleteOnly: (completion as unknown) === 1 };
}

/** An area's result with only what the filters show: a hidden kind's pins out, done ones out when Incomplete only (a pin
 *  to find, with no done state, stays). The area's completion is the whole area's, as the app's. */
export function filtered(r: AreaResult, f: { hidden: Set<string>; incompleteOnly: boolean }): AreaResult {
  return { ...r, pins: r.pins.filter((p) => !f.hidden.has(p.pin.type) && !(f.incompleteOnly && !p.pin.info && p.state === "done")) };
}

function Toggle(props: { c: Category }) {
  const [on, set] = useSetting(props.c.setting as SettingId);
  const shown = on !== false;
  const icon = props.c.icon === null ? <Text style={{ size: { width: 28 } }}>»</Text>
    : props.c.icon.startsWith("mapIcon:")
    ? <Icon mapIcon={props.c.icon.slice(8)} style={{ size: { width: 28, height: 28 } }} />
    : <Image src={props.c.icon} style={{ size: { width: 28, height: 28 } }} />;
  // (Longshot's own checkbox row, the category's icon before it)
  return (
    <Row gap="$space.2" style={s.tile}>
      {icon}
      <Checkbox label={props.c.name} value={shown} onChange={(v) => set(v as never)} help={`Show ${props.c.name} on the map`} />
    </Row>
  );
}

/** The panel: Completion Progress, then the categories by group. */
export function FiltersPanel(props: { onClose: () => void }) {
  const [completion, setCompletion] = useSetting("completion" as SettingId);
  return (
    <PageBody page="filters" style={s.panel}>
      <Row justify="between" style={s.line}>
        <Text style={s.head}>Display Filters</Text>
        <Button onPress={props.onClose}>Close</Button>
      </Row>
      <Text style={[s.group, s.line]}>Completion Progress</Text>
      {/* (the focus on its first row as it opens: the pad starts in the list, and the wheel scrolls it at once) */}
      <Checkbox label="Incomplete only" value={(completion as unknown) === 1} style={s.line} autoFocus
        onChange={(v) => setCompletion((v ? 1 : 0) as never)} help="Hide what you've already collected" />
      {GROUPS.map((g) => (
        <Column key={g.name} gap="$space.1" style={s.line}>
          <Text style={s.group}>{g.name}</Text>
          {g.categories.map((c) => <Toggle key={c.setting} c={c} />)}
        </Column>
      ))}
    </PageBody>
  );
}
