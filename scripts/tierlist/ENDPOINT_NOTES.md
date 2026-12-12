# lostark.bible stats endpoint notes

Status: working. `fetch.py` caches all 12 raid groups; `build.py` produces `data/tierlist/tierlist.xlsx`.

## Request

`GET https://lostark.bible/_app/remote/1ranzqj/raidStatsSearch?payload=<base64url(JSON)>`

The `1ranzqj` segment is a build hash and may change on redeploy.

Payload is a devalue-style array. Object values index into the array:

```
[["__skrao",1],
 {"boss":2,"difficulty":3,"dpsType":4,"filterBy":5,"includeBus":-1,"includeWeird":-1,
  "isSupport":6,"maxCombatPower":7,"maxGearScore":-1,"minCombatPower":8,"minGearScore":-1,"patch":9},
 "<boss name>", "<difficulty>", "ndps", "combat_power", false, <max CP>, <min CP>, "nov26"]
```

- `filterBy` is `"combat_power"` for CP bands (not `"combatPower"`, which returns 400). For ilvl, use `"ilvl"` with `maxGearScore` / `minGearScore`.

## Boss names (one per gate)

| Raid | Gate 1 | Gate 2 |
|---|---|---|
| Belgardin | `Belgardin, Arbiter of Death` | `Phaetus An Kragma` |
| Serca | `Witch of Agony, Serca` | `Corvus Tul Rak` |
| Horizon Cathedral | `Archbishop Arcenos` | `Arcenos, Vanguard of Fanaticism` |

Difficulties: `Hard` / `Nightmare` for Belgardin and Serca; `Level 2` / `Level 3` for Horizon Cathedral.

## Response

`{"type":"result","data":"<devalue-flattened array>"}`. Index 0 is `{"_":<index of result>, "q":...}`. The result is an object with `timestamp` and `stats`, and `stats` is a list of per-spec objects: `class`, `spec`, `q1`, `median`, `q3`, `max`, `count`, `lowerWhisker`, `upperWhisker`, `topEncounters`. `topEncounters` holds only the top 25 logs, so the metrics use quartiles and whiskers.

## Popularity

Popularity uses log share only, taken from the per-spec log counts in the raid groups. Account share (`https://lostark.bible/stats/generic`, 1740+) was removed. `data/tierlist/raw/popularity_1740_nov26.json` is no longer read by the build.

## Known limits

- Specs with fewer than 30 logs in a group get weight 0 for that group. Several specs have sparse data, so their scores are less reliable.
- Formulas in the workbook have not been recalculated in Excel. The `Check (Python)` columns hold the expected values for comparison.
- Access policy: robots.txt has contradictory rules for `User-agent: *`. Fetching was approved at a polite rate, with responses cached.
