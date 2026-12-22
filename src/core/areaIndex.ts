// Every area spec the mod ships, as JSON modules: one import a file of data/areas/. A new area is a new file there and
// a line here (the dev run warns when the folder has a file this index lacks). JSON modules, not longshot/files, so the
// same list loads in the game's test mode, whose runner has no folder of the mod's to list or read.

import bottomOfTheWell from "../../data/areas/bottom-of-the-well.json" with { type: "json" };
import deathMountainCrater from "../../data/areas/death-mountain-crater.json" with { type: "json" };
import deathMountainTrail from "../../data/areas/death-mountain-trail.json" with { type: "json" };
import desertColossus from "../../data/areas/desert-colossus.json" with { type: "json" };
import dodongosCavern from "../../data/areas/dodongos-cavern.json" with { type: "json" };
import fireTemple from "../../data/areas/fire-temple.json" with { type: "json" };
import forestTemple from "../../data/areas/forest-temple.json" with { type: "json" };
import ganonsCastle from "../../data/areas/ganons-castle.json" with { type: "json" };
import gerudoFortress from "../../data/areas/gerudo-fortress.json" with { type: "json" };
import gerudoTrainingGround from "../../data/areas/gerudo-training-ground.json" with { type: "json" };
import gerudoValley from "../../data/areas/gerudo-valley.json" with { type: "json" };
import goronCity from "../../data/areas/goron-city.json" with { type: "json" };
import graveyard from "../../data/areas/graveyard.json" with { type: "json" };
import greatDekuTree from "../../data/areas/great-deku-tree.json" with { type: "json" };
import hauntedWasteland from "../../data/areas/haunted-wasteland.json" with { type: "json" };
import hyruleCastle from "../../data/areas/hyrule-castle.json" with { type: "json" };
import hyruleCastleTown from "../../data/areas/hyrule-castle-town.json" with { type: "json" };
import templeOfTime from "../../data/areas/temple-of-time.json" with { type: "json" };
import hyruleField from "../../data/areas/hyrule-field.json" with { type: "json" };
import iceCavern from "../../data/areas/ice-cavern.json" with { type: "json" };
import kakarikoVillage from "../../data/areas/kakariko-village.json" with { type: "json" };
import kokiriForest from "../../data/areas/kokiri-forest.json" with { type: "json" };
import lakeHylia from "../../data/areas/lake-hylia.json" with { type: "json" };
import lonLonRanch from "../../data/areas/lon-lon-ranch.json" with { type: "json" };
import lordJabuJabusBelly from "../../data/areas/lord-jabu-jabus-belly.json" with { type: "json" };
import lostWoods from "../../data/areas/lost-woods.json" with { type: "json" };
import sacredGrove from "../../data/areas/sacred-grove.json" with { type: "json" };
import shadowTemple from "../../data/areas/shadow-temple.json" with { type: "json" };
import spiritTemple from "../../data/areas/spirit-temple.json" with { type: "json" };
import waterTemple from "../../data/areas/water-temple.json" with { type: "json" };
import zoraDomain from "../../data/areas/zora-domain.json" with { type: "json" };
import zoraFountain from "../../data/areas/zora-fountain.json" with { type: "json" };
import zoraRiver from "../../data/areas/zora-river.json" with { type: "json" };

/** Each area file by its path, as data/areas/ holds them. */
export const AREA_FILES: Record<string, unknown> = {
  "data/areas/bottom-of-the-well.json": bottomOfTheWell,
  "data/areas/death-mountain-crater.json": deathMountainCrater,
  "data/areas/death-mountain-trail.json": deathMountainTrail,
  "data/areas/desert-colossus.json": desertColossus,
  "data/areas/dodongos-cavern.json": dodongosCavern,
  "data/areas/fire-temple.json": fireTemple,
  "data/areas/forest-temple.json": forestTemple,
  "data/areas/ganons-castle.json": ganonsCastle,
  "data/areas/gerudo-fortress.json": gerudoFortress,
  "data/areas/gerudo-training-ground.json": gerudoTrainingGround,
  "data/areas/gerudo-valley.json": gerudoValley,
  "data/areas/goron-city.json": goronCity,
  "data/areas/graveyard.json": graveyard,
  "data/areas/great-deku-tree.json": greatDekuTree,
  "data/areas/haunted-wasteland.json": hauntedWasteland,
  "data/areas/hyrule-castle.json": hyruleCastle,
  "data/areas/hyrule-castle-town.json": hyruleCastleTown,
  "data/areas/temple-of-time.json": templeOfTime,
  "data/areas/hyrule-field.json": hyruleField,
  "data/areas/ice-cavern.json": iceCavern,
  "data/areas/kakariko-village.json": kakarikoVillage,
  "data/areas/kokiri-forest.json": kokiriForest,
  "data/areas/lake-hylia.json": lakeHylia,
  "data/areas/lon-lon-ranch.json": lonLonRanch,
  "data/areas/lord-jabu-jabus-belly.json": lordJabuJabusBelly,
  "data/areas/lost-woods.json": lostWoods,
  "data/areas/sacred-grove.json": sacredGrove,
  "data/areas/shadow-temple.json": shadowTemple,
  "data/areas/spirit-temple.json": spiritTemple,
  "data/areas/water-temple.json": waterTemple,
  "data/areas/zora-domain.json": zoraDomain,
  "data/areas/zora-fountain.json": zoraFountain,
  "data/areas/zora-river.json": zoraRiver,
};
