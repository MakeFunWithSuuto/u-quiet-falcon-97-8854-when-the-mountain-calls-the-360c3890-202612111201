# CAIRNLINE: When the Mountain Calls

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/MakeFunWithSuuto/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890-202612111201/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/MakeFunWithSuuto/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890-202612111201/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop browser ASCII roguelike built for [When the Mountain Calls: The ASCII Roguelike](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) on make.fun.

## Overview

- **Seeded 9-Region Mountain Pass**: Deterministically generates nine connected alpine regions (`Timberline Trailhead` through `Cairn Summit`) for a single `@` adventurer playing on keyboard turns (`WASD` / Arrows / `HJKL`, `1–4` tactics, `Space` wait).
- **One Quest per Seed + True Clue**: Each seed assigns one quest (`Recover the Sun-Dial Astrolabe`, `Break the Frost-Bell Curse`, or `Drive Out the Crag-Wyrm`) with rumor decoys and one verified True Clue cairn (`?`).
- **Tactical Choices in Ordinary Encounters**: Every ordinary mountain foe telegraphs its next turn; carried alpine gear interacts directly with ASCII terrain (`=` Black Ice, `~` Crevasse, `:` Loose Scree, `^` High Ledge, `#` Cliff) to offer distinct choices (`Crampon Shove`, `Shatter Scree`, `Storm Lantern Flare`, `Piton Snare`, `Copper Bell Lure`, `Thermal Brace`, or zero-cost `Direct Trail Strike`).
- **Gear-Gated Hazards & Changed Return Pass**: Six alpine tools gate environmental hazards and mutate the return journey once the Summit objective is completed—avalanches, black ice, whiteout fronts, snapped chasms, and returning bypassed foes reshape Regions 8 down to 1.
- **Permadeath & Run Outcome**: Death immediately ends the run and reports a complete tactical ledger.

## Local Run

```bash
node serve.ts
# Open http://localhost:8080 in desktop Chrome
```
