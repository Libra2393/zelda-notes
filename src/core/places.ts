// The places the game marks on its maps with a facility anchor (MapIconFacilityAnchor): shops, minigames, Great Fairy
// fountains, the Gerudo cells. Each anchor's MapIconAnchorType says which kind of place it is, and its
// MapIconFacilityIsOpen names the game's own flag for when its icon shows (first talked to, first seen, freed). The
// game's own name for a kind isn't readable by a mod (its map screen's layout), so these are the mod's own words for
// each kind, as its other category names are; the kinds by the flags the anchors name, read in the player's game
// (Dec 21 probe). A type not here is "Place".

export const PLACE_KINDS: Readonly<Record<number, string>> = {
  1: "Happy Mask Shop", 3: "Gerudo Training Ground", 4: "Bombchu Shop", 5: "Dampé's Race", 6: "The Frogs",
  7: "Horseback Archery", 8: "Super Cucco Game", 9: "Horse Race", 11: "Great Fairy Fountain", 13: "Kokiri Shop",
  14: "Goron Shop", 15: "Zora Shop", 16: "Potion Shop", 17: "Potion Shop", 18: "Bazaar", 19: "Bazaar",
  20: "Shooting Gallery", 21: "Shooting Gallery", 22: "Bombchu Bowling Alley", 23: "Treasure Chest Game",
  24: "House of Skulltula", 26: "Grave-Digging Tour", 27: "Diving Game", 28: "Fishing Pond",
  29: "Granny's Potion Shop", 30: "Poe Collector", 31: "Skull Kid", 32: "Running Man", 33: "Forest Stage",
  34: "Magic Bean Seller", 35: "Carpenter's Cell", 36: "Carpenter's Cell", 37: "Carpenter's Cell",
};

/** The kinds that are shops: only these take a keeper's goods (a shooting gallery beside a shop sells nothing). */
export const SHOP_KINDS: readonly number[] = [1, 4, 13, 14, 15, 16, 17, 18, 19, 29, 30];

/** A shop kind's keeper, where its anchor's flag doesn't name one (a FirstTalk flag): the actor whose Shop component
 *  lists its goods. Its keeper stands inside, on an interior map an area doesn't read, so it's read by name (the
 *  keeper actors the Dec 21 probe found, with the names the game gives them). Granny's isn't known yet. */
export const SHOP_KEEPERS: Readonly<Record<number, string>> = {
  1: "Npc_Hylia_023_Shop_Child", 4: "Npc_Hylia_021_Shop_Child", 16: "Npc_Hylia_020_Shop_Child",
  17: "Npc_Hylia_020_Shop_Adult", 18: "Npc_Hylia_018_Shop_Child", 19: "Npc_Hylia_018_Shop_Adult",
  30: "Npc_Hylia_048_BottleShop",
};

/** A Shop component's goods, as the game lists them (GoodsList, each a path to the item's actor param): the item
 *  actors, in order (Work/Actor/Shop_Bottle_RedPotion.engine__actor__ActorParam.gyml -> Shop_Bottle_RedPotion). */
export function goodsOf(shop: unknown): string[] {
  const list = shop && typeof shop === "object" ? (shop as Record<string, unknown>).GoodsList : null;
  if (!Array.isArray(list)) return [];
  const out: string[] = [];
  for (const g of list) {
    const path = g && typeof g === "object" ? (g as Record<string, unknown>).Actor : null;
    const m = typeof path === "string" ? /([^/]+?)\.engine__actor__ActorParam\.gyml$/.exec(path) : null;
    if (m && !out.includes(m[1])) out.push(m[1]);
  }
  return out;
}
