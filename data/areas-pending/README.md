# Areas waiting on a split

The app lists these as their own areas, but in this remake their ground is part of Hyrule Field's maps
(`HyruleField_Child`, `HyruleField_Adult`). Selecting by map alone would show Hyrule Field's pins under all three
names, counting each pin three times, so they are kept out of `data/areas/` (the Map loads only that folder).

What splits them: a way to tell which part of the field a placement is in, from the player's own game (an area
or region the placements or the game's location data carry), as a new kind of rule. Until then Hyrule Field's tab
holds every field pin, these two areas' included, and says so.
