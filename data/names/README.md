# Flag-name families

One file per family of the game's flags that a Play Data number is made of:

```json
{ "family": "enemies", "names": ["DefeatedEnemyNum.<actor>", "..."] }
```

Names only: identifiers, as Longshot's own flag list carries them. Never a value, a position or the game's text. The
values are read live from the player's save (`game.flags`); a name a build can't read is counted as unreadable and
shown, never taken as 0.
