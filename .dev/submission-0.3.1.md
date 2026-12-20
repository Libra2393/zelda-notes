# Hero's Field Notes 0.3.1: PR #50 update fields (beta)

These fields aren't shipped in the package (.dev/). Muse uses them only after the packed live pass; Mark approved
this update at 11:04, 11:06 and 13:12 CT on Dec 20.

- **id:** markt93/zelda-notes (replaces libra2393/zelda-notes); the id is unchanged by the rename.
- **name:** Hero's Field Notes
- **version:** 0.3.1, **prerelease = true** (the review's F1).
  - Note: a mod with only a pre-release may not show on the browse cards, since the signed index's newest-live
    excludes pre-releases. Tell Mark plainly; don't work around it.
- **summary** (142 bytes, the F2 fix): Every area's map with chests, Skulltulas, rumors and exits tracked live from your
  save, plus faithful redraws of the maps the game never drew.
- **tags:** map, tracker, completion, 100-percent, guide, ui
- **licence:** MIT · **source:** https://github.com/Libra2393/zelda-notes · **author:** Mark Taylor
- **pinned commit:** the v0.3.1 tag's commit, once Muse's packed live pass is green. The branch gets rebased to the
  current main.

## Description
Hero's Field Notes brings a companion app's Map and My Play Data screens into Ocarina of Time on Longshot, read live
from your own save. Open it from the pause menu's System page (FIELD NOTES) or with the N key.

Every area has its own map, field and dungeon, using the game's own map pictures. On it are the chests, Gold
Skulltulas, Pieces of Heart, magic bean spots, Big Poes, fairies, Fairy Thoughts, Gossip Stones (with their rumors,
read from your game), hidden holes, Scarecrow spots, Business Scrubs and enemies. Each one shows what it holds, what
it needs, and whether you can get it now. Exits are named, with arrows pointing the way out. Where the game draws no
map, the mod has its own: the Lost Woods, Lake Hylia, Lon Lon Ranch and the Mirage Desert (Mark's drawings), and
Gerudo Training Ground and Inside Ganon's Castle.

The mod ships no game data. The list of what there is to get comes from Longshot's own Progress catalogue, where each
thing is comes from your game's files, and whether it's done comes from your save.

A companion piece, nicuvam's Hero's Chronicle, puts a live map on the game's own map screen. The two projects are
working towards linking up, and this mod already uses Hero's Chronicle's row ids, with nicuvam's permission. No link
between the two mods ships yet.

## Changelog
### 0.3.1
- Renamed to Hero's Field Notes, so no Nintendo trademark is in the name; the pause button now says FIELD NOTES.
  The mod id is unchanged, so installs keep updating.
- The Mirage Desert is now Mark's own drawing, with the Desert Colossus exit drawn in.
- Filters: Exits, Great Fairies and Big Poes can each be turned off.
- Nearest not yet got: the closest few things Link hasn't collected, on his map and floor, gettable ones first.
  Choosing one selects its pin.
- The window title no longer repeats the name.

### 0.3.0 (first beta)
- Every area's map with its pins tracked live from your save, redrawn maps where the game draws none, named exits,
  and My Play Data.

## Known issues
- "Nearest not yet got": gettable-first isn't yet proven live with locked pins, a floor-less spot may list every
  floor, and distances aren't labelled.
- Kakariko Village and Kokiri Forest exits in the inset views aren't placed yet. Lake Hylia shows "? 2 pins". The
  Hyrule Castle exit isn't quite centred.
- Hearts lost and game overs aren't in My Play Data: the game exposes no flag for them.
- Needs Longshot 4.2.0 or later.
