# Contributing to Hero's Field Notes

Thanks for helping. Many hands get features done quickly; these rules keep the project safe and the work easy to
review.

## Two rules, not negotiable

1. **No Nintendo data in the repo. Ever.** No extracted text, no name or id tables, no pictures, no positions, nothing
   copied out of the game's files. The mod reads everything it shows from the player's own game at run time (Longshot's
   `content.read`, `longshot/progress`, the save's flags). A change that needs a shipped table of game data is one we
   can't take: find the run-time route, or open an issue saying what's missing. Flag *names* are fine (identifiers, as
   Longshot's own flag list ships them); their values never are.
2. **Your own dump only.** Test with game data from your own legally dumped copy. Don't attach game files, other
   people's saves or extracted content to issues or pull requests. Screenshots and photos of the mod running are fine,
   and welcome.

## How work flows

- **Pick from the roadmap or the issues.** [docs/ROADMAP.md](docs/ROADMAP.md) lists what's being built and what's
  open. Say in the issue that you're taking it, so two people don't build the same thing.
- **One change per pull request**, kept small, with a message that says what changed and why.
- **Tests:** `Longshot mod test .` and `Longshot mod check .` pass. New logic in `src/core/` gets a test over a made-up
  reader (see `test/main.test.ts`); tests hold no game data either.
- **Say how you tested it in the game.** "It compiles" is not a test for a mod that runs in a game: name the area,
  the save (in-progress or 100%), and what you saw. A photo of the screen is the best evidence.
- **Verification reports** (a pin in the wrong place, a wrong state, a missing thing): the area, the era (Child Link
  or Adult Link), what the mod shows and what the game shows, with screenshots of both. A mismatch is a finding, not a
  failure.
- **Keep within the frame budget.** A mod's script gets a few milliseconds a frame. Read the game a little at a time
  (the area reads pause every 100 placements; placement flags are kept and spread), and never in a loop every frame.
- **Unsure whether an approach fits rule 1?** Ask in an issue first. That's a welcome question.

## Style

- Plain words in the UI and in comments: say what a thing is and why, for a reader who wasn't there.
- The wording players see follows the app where it can, and the owner's choices where it's ours ("Child Link",
  "Adult Link").
- TypeScript as the rest of the code: small pure functions in `src/core/`, the game's APIs behind a reader interface so
  the core is testable.

## Longshot itself

Some features Hero's Field Notes uses are being added to Longshot (the game's map data, its textures, the live map's
screen state). That work goes to Longshot's own repository under its rules (its `CONTRIBUTING.md` and `AGENTS.md`),
not here.

## Getting around while you check pins: the warp tool

**Field Notes Warp (dev)** is a separate developer's mod that lives in a sibling folder, `zelda-notes-warp` (next to
this repo, not inside it: a mod's folder is the whole mod, and the warp must not become part of Hero's Field Notes). Zelda
Notes never moves Link; the warp does (it asks for `state.write`, so it is `multiplayer = "host"`), so it stays out of
the release. Run it beside Hero's Field Notes.

- **Warp to a pin:** in Field Notes' Map select a pin, close the window, press **Warp** (F8, or Minus + D-pad Up).
  Link is taken to that pin's map (through the game's own map change) and set down on the pin. Hero's Field Notes only
  announces the selected pin (its `selected` event, no permission); it writes nothing.
- **A route:** put stops in the warp's `route.json` (`[{ "label", "map", "at": [x, y, z] }]`, see
  `route.example.json`), then **Next** / **Back** (F9 / F7, or Minus + D-pad Right / Left). The file is read again at
  each press. Positions come from your own game (Field Notes' dev log), so `route.json` is git-ignored: never commit
  it.
- Every warp is logged (`warp: ...`, then where Link ended up), so a check driven from the log can confirm the arrival.
