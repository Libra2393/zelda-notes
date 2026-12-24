// The area spec: what the Map screen shows for one area and what completes each pin. Data, not code: the specs in
// data/areas/ are written from the phone app's own Required lists (app-observations), never guessed from flag families.

/** One condition a pin needs. A pin is done when every one of its requirements is met. */
export type Requirement =
  | { flag: string }                                   // a stored switch is 1 (or a counter is above 0)
  | { counterAtLeast: { flag: string; value: number } } // a stored counter has reached value
  | { exp: string }                                    // one of the game's BoolExp rules is true
  | { enumAtLeast: { flag: string; value: string } }    // an Enum flag (a quest's step) is at value or past it
  | { placement: string }                              // a map placement is done (chest, heart piece), by its id
  | { flagOrPlacement: { flag: string; id: string } }  // a flag by name, or where the save has no such flag, the
                                                       // placement's own key (a chest the game keeps that way)
  | { line: number }                                   // a line of Longshot's Progress catalogue is done, by its index
  | { bigPoe: number }                                 // the Big Poe of this Hyrule Field spot (1 to 10) was sold
  | { anyOf: Requirement[] }                           // one of these is met
  | { orElse: [Requirement, Requirement] };            // the first when it can be told, else the second

export interface Pin {
  id: string;
  /** The app's pin type (chest, skulltula, heartPiece, gossipStone, …): the Map screen groups and draws by it. */
  type: string;
  label: string;
  requires: Requirement[];
  /** Why the pin can't be read, when its rule knows (shown instead of a generic note). */
  why?: string;
  /** Where it is in the world, and the game's map it is on (KokiriForest_Child): where the Map draws it. */
  at?: [number, number, number];
  map?: string;
  /** Every map it was found on (the same placement in both eras' maps: one pin, found in each). */
  maps?: string[];
  /** The placements it is (a catalogue line's; a Gold Skulltula has two): a dungeon floor's pins by them. */
  placements?: string[];
  /** A pin to find, not to collect (a Gossip Stone): never counted in the area's completion. */
  info?: boolean;
  /** Done or not like any pin, but kept out of the area's completion (an enemy). */
  uncounted?: boolean;
  /** Hidden until the player opens it (a grotto under a rock or a storm cover): marked so on the map. */
  covered?: boolean;
  /** A place's name drawn on the map (an exit), not a pin: its arrow's turn in degrees, clockwise from north. */
  mapLabel?: { turn: number };
  /** Its dungeon room (its placement's DefaultDungeonRoomIndex): its floor when no floor lists its placements. */
  room?: number;
  /** From the Progress catalogue, in the player's language: what it gives, what it takes, how to get it, and its
   *  kind's name. */
  reward?: string;
  needs?: string;
  detail?: string;
  typeLabel?: string;
  /** Its id shared with nicuvam's Hero's Chronicle (`silver.shadow_temple.silver_rupee_3`), where the two mods have
   *  agreed one: for the link between them, never shown. */
  shareId?: string;
}

/** A spec as the mod ships it: rules for finding an area's pins in the player's own game (a RuleSpec), or pins already
 *  resolved (an AreaSpec, what the Map screen draws). The shipped specs hold no game data: no texts, no id tables. */
export type ShippedSpec = RuleSpec | AreaSpec;

/** How one group of pins is found and named at run time, from the player's own game (longshot/content's read). */
export interface PinGroup {
  /** The app's pin type, as Pin.type. */
  type: string;
  /** Which placements of the area's maps are these pins: by actor (its Gyaml) or a family of them (actors), by the
   *  start of the actor's name, by a parameter key; every one given must match. Name the actors: the game then hands
   *  over only theirs (read.placements' actor filter). actorPrefix alone reads every placement of the maps, thousands
   *  in a dungeon: kept for a look in a dev run, not for a shipped spec. */
  select: { actor?: string; actors?: string[]; actorPrefix?: string; param?: string;
    /** Only placements with no Name: the thing itself, not the copy an event places for its scene (a Gerudo thief's
     *  key: one on the floor, and a SmallKeyForEvent_NN the thief drops). */
    unnamed?: true;
    /** Only the placement of this Name: a spot the game names for its own scene (Dm_MelodyGet_Fire_ShiekPosition, where
     *  Sheik teaches the Bolero). */
    name?: string;
    /** Only placements whose parameter has this value (the Ice Cavern's chest whose GetEventName is the Serenade's). */
    paramIs?: { key: string; value: string } };
  /** What a pin is called, in the player's language: the actor its parameter names (a chest's drop), the actor
   *  itself, or a message of the game's labelled by the placement's Name (a Gossip Stone's rumor). Left to the type and
   *  a number when the game names nothing. */
  label?: { dropOf: string } | { actor: true } | { message: string } | { messageOfActor: ActorMessage }
    | { messageOfName: string } | { text: string } | { placeOfParam: string } | { placeKind: string };
  /** Words added to the label in brackets, the mod's own: for each true parameter of the placement (Nocturnal:
   *  "night"), and the era when the area has both (its map's _Child or _Adult). */
  notes?: { params?: Record<string, string>; era?: boolean };
  /** What completes one: its placement flag; a flag named by the placement's id (`IsTreasureBoxOpen.` + the id in
   *  decimal, as Longshot's flag names document a chest's; `why` is shown while this Longshot can't read it); a flag named
   *  after the actor (Gerudo Fortress's keys: `_01` -> `SmallKey01`, the numbers matched by suffix, not yet proven on a
   *  save with only some taken); one flag for the whole group, for a group of one (a dungeon's loose key, by its room);
   *  or nothing readable yet (the pin shows as "?", saying why). */
  done: { placement: true } | { flagOfId: string; why?: string } | { flagOfActor: { from: string; to: string } }
    | { flagOfName: string } | { flag: string } | { flagOfParam: string }
    | { unreadable: string };
  /** What a pin's card lists as sold, from the placement's parameters naming item actors (a Business Scrub's
   *  ShopItemActorName0..2), each named by the game. */
  sells?: string[];
  /** Drawn as a place's name on the map, not as a pin (an exit's label, the game's MapIconEntranceAnchor): never in the
   *  list, never counted; `turn` names the parameter holding its arrow's turn in degrees. `ownOnly`: only anchors
   *  naming their place themselves (the app draws no other exit there: Gerudo Training Ground's south stairs). */
  mapLabel?: { turn?: string; ownOnly?: true;
    /** Where an exit truly leads, where its anchor's Location says otherwise: by that Location (Zora River's dive names
     *  Kokiri Forest, and comes out in the Lost Woods: Mark). */
    leadsTo?: Record<string, string>;
    /** Places a hidden exit here is not drawn to, by its Location: Hyrule Field's anchor at the Gerudo Valley river,
     *  inside Lake Hylia's zone, where the river only flows in (Mark). */
    hiddenNotTo?: string[] };
  /** Pins with a done state that the app keeps out of an area's completion (an enemy: "Complete" once its kind is
   *  defeated, yet not part of the area's %). Tallied by kind, never in the area's total. */
  uncounted?: true;
  /** One pin per place: placements at the same spot (within a step) are one pin, each era's layer placing the thing
   *  again with nothing else to tell them apart (a grotto's entrance). */
  onePerPlace?: true;
  /** Actors that cover a pin's spot until the player opens it (a grotto's rock or storm cover, at the entrance's spot):
   *  such a pin's card says it is hidden. */
  coveredBy?: string[];
  /** One pin per placement Name (a Gossip Stone's rumor label): the game places one stone in each era's layer. */
  onePerName?: true;
  /** Pins to find, not to collect (a Gossip Stone): shown on the map and in the list, never counted in an area's
   *  completion, since the save keeps nothing that says a stone was heard. */
  info?: true;
  /** One pin per actor, not per placement: a thing the game places more than once (in each era, or again as a
   *  reference) that is one thing to the player (a Fairy Thought). */
  onePerActor?: true;
  /** What the pins are called as a kind (the list's second line, the tallies), the mod's own words. */
  typeLabel?: string;
  /** Kept beside Longshot's Progress catalogue: pins of a kind the catalogue has no lines for (a Fairy Thought). Where
   *  the catalogue is read, the area's other groups only place its lines; these groups still make pins of their own. */
  besideCatalogue?: true;
  /** Hero's Chronicle's ids for these pins, by map: the n-th is the n-th placement of the group on that map, by id,
   *  smallest first (its rule, with nicuvam's permission). Names only, his; where each one is still comes from the
   *  player's game. */
  shareIds?: Record<string, string[]>;
  /** One thing, named after an item actor by the game (a song: Item_Melody_SariaSong, "Saria's Song"): one pin, at the
   *  first placement its select finds (the teacher), or on no map when none is placed (Sheik's songs: an event), in
   *  the list all the same. */
  one?: { item: string };
  /** What the nearest of these actors (a shop's keeper) sells, within `near` on the same map: its Shop component's goods,
   *  each named by the game, on the pin's card; with `onlyKinds` (the parameter holding its place kind), only for the
   *  kinds that are shops. */
  sellsFrom?: { actors: string[]; near: number; onlyKinds?: string };
}

/** A message of the game's named after the placement's actor: the actor's name with `from` turned into `to`, then
 *  `_00`, `_01`... for its lines (HrlField_Note_24 -> Note_24_00, Note_24_01 in EventFlowMsg/HrlField_Note_00). The
 *  pin's label is the first line's start (a sentence, cut short), its detail the whole text. A `flagOfActor` done is the same turn: HrlField_Note_24 ->
 *  HaveReadHrlField_Note24. */
export interface ActorMessage { file: string; from: string; to: string }

export interface RuleSpec {
  id: string;
  /** Where the area comes in the Map's list (the app's order); areas without one come after, by name. */
  order?: number;
  /** A fallback name; the game's own place name (read.mapName) is shown when it has one. */
  name: string;
  /** The game's maps the area is made of, as state().map names them (KokiriForest_Child, KokiriForest_Adult). */
  maps: string[];
  /** Only the pins in one of the game's zones of these maps, or only those in none of the zones named: for areas that
   *  share a map (Hyrule Field, Lake Hylia and Lon Lon Ranch are one field). The zones are the game's own
   *  LocationArea placements (their Location names them), read with the pins. */
  zone?: { in: string } | { notIn: string[] };
  source: string;
  draft?: boolean;
  groups: PinGroup[];
  /** The area in Longshot's Progress catalogue (its place keys: `KokiriForest`, `LostWood`): where this Longshot has
   *  the catalogue, the area's pins are its lines, and the groups only find where they are on the map. */
  catalogue?: { places: string[] };
}

export function isRuleSpec(s: ShippedSpec): s is RuleSpec {
  return "groups" in s;
}

export interface AreaSpec {
  id: string;
  order?: number;
  /** The game's maps the area is made of: the Map opens on the area Link is in. */
  maps?: string[];
  name: string;
  /** Where the pin list comes from (an app-observations reference); a draft spec says so on screen. */
  source: string;
  draft?: boolean;
  pins: Pin[];
}
