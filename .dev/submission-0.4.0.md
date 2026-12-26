# Hero's Field Notes 0.4.0: PR #50 update fields (beta)

These fields aren't shipped in the package (.dev/). Mark said yes to preparing 0.4.0 at 9:27 CT on Dec 26. Nothing is
pushed, tagged or submitted until he gives the word, after Muse's full test set and census on the final commit.

- **id:** markt93/zelda-notes (replaces libra2393/zelda-notes)
- **name:** Hero's Field Notes
- **version:** 0.4.0, **prerelease = true**, as 0.3.1 was (the review's F1), unless Mark or the reviewer says
  otherwise. The browse-card caveat stands: a mod with only a pre-release may not show on the cards.
- **summary:** unchanged from 0.3.1 (142 bytes).
- **tags:** map, tracker, completion, 100-percent, guide, ui
- **licence:** MIT · **source:** https://github.com/Libra2393/zelda-notes · **author:** Mark Taylor
- **pinned commit:** the v0.4.0 tag's commit, once the checks are green.
- **requires:** Longshot 4.3 or later (game.flags.getFloat, game.flags.getArray).

## Description
As 0.3.1, with the Temple of Time added to the redrawn maps, and one more paragraph:

Beyond the app, it also maps the completion items the app leaves out: every silver rupee, the loose small keys, all
13 songs where they're taught, and every shop, minigame and Great Fairy fountain the game marks, with what each shop
sells. The Hall of Fallen Foes shows each trial's best time and medal.

## Changelog
### 0.4.0
- Needs Longshot 4.3 or later.
- Silver rupees (all 85, in the six dungeons that have them), the six loose small keys, and the 13 songs where
  they're taught, shown by default and tallied beside the area's completion.
- Shops and places: every shop, minigame, Great Fairy fountain and Gerudo cell the game marks, found once the game
  would show its icon, with what each shop sells.
- The Temple of Time is its own area, with our own drawing of its inside and the Prelude of Light pin.
- Hall of Fallen Foes in My Play Data: each trial's and boss rush's best time, with the app's own medal times.
- Each Big Poe tracked by its own spot.
- Exit arrows where the app draws them in Kakariko, Kokiri Forest, Castle Town, the Graveyard, Death Mountain
  Crater, Zora's Domain, Zora's Fountain, Zora River and Hyrule Castle. Dungeon exits sit on their own floor. Hidden
  exits that name a place are drawn.
- The area list fills in from a background read once a save is in, so it's ready when you open it.
- The UI is closer to Longshot's own: checkbox filters, badges for the tallies, fact rows on the pin card, and a
  search box on the area list.
- Each "?" line names the kind of pin it can't read. The medal count only counts medals that can be told.

### 0.3.1
- Renamed to Hero's Field Notes; Mirage Desert drawing; Exits / Great Fairies / Big Poes filters; Nearest not yet
  got; no repeated window title.

## Known issues
- Lake Hylia's 2 Scarecrow Spots can't be read by this Longshot ("?").
- Some exits outside Hyrule Field still sit a little inside the area; Death Mountain Trail's aren't placed from the
  app yet; Gerudo Fortress's arrows sit inside the fortress.
- Gerudo Fortress's four loose keys are matched to their flags by number: very likely right, not yet proven.
- The adult-era and full boss rushes' save keys aren't proven by a recorded run yet (the child era's is).
- The sticks don't yet walk the pins on a real controller; the D-pad does. A mod window gets no mouse during play
  (Longshot's design).
- Hearts lost and game overs aren't in My Play Data: Longshot can't read those counters yet (issue #4507).
