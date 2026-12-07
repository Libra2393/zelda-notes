# My Play Data

`my-play-data.json`: the numbers the screen shows and the medals they earn.

```json
{
  "source": "where the list comes from",
  "draft": true,
  "stats": [
    { "id": "enemies", "label": "Enemies defeated", "section": "Battle", "rule": { "sum": "enemies" } }
  ],
  "medals": [ { "id": "m1", "label": "…", "stat": "enemies", "atLeast": 100 } ]
}
```

A rule is `{ "sum": family }` (the total of a family's counters), `{ "countSet": family }` (how many of a family are
set), `{ "flag": name }` (one counter) or `{ "exp": name }` (one of the game's BoolExp rules, 1 or 0). Labels and
sections are the mod's own wording.
