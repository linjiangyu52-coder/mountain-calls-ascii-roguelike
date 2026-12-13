# When the Mountain Calls — every ordinary encounter, priced

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/linjiangyu52-coder/mountain-calls-ascii-roguelike/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/linjiangyu52-coder/mountain-calls-ascii-roguelike/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop-browser ASCII roguelike. One adventurer, shown as `@`,
crosses a seeded mountain pass of nine connected regions, one keyboard turn
at a time. Each seed sets exactly one quest — recover a relic, break a curse,
or drive out a beast. A true clue cairn points the way, the gear you find
gates the danger, and the pass is storm-changed when you turn back through
it. Death ends the run.

## The idea: ordinary encounters, priced

Every foe declares its next turn before you move. A hookjaw paints its lunge
line red; a crag crow paints its shot; a thief marmot names the consumable
it will steal; a frost wisp prices its chill; a ridge goat shows which way
it will shove you. Beside the map, the encounter panel prices every answer
exactly — strike, shove, pin, bait, brace, step aside — and the price moves
with the terrain behind the foe and the gear on your back:

- **Strike** deals fixed damage, but the declared intent still lands unless
  the foe dies first.
- **Shove** into a chasm or meltwater kills but loses the loot; into a crag
  it stuns for two turns; across ice it skids — and so do you, without
  crampons.
- **Pin** spends a piton to cancel the intent; **bait** spends a herb or a
  stone; **brace** halves the hit and opens a +2 strike; **step** leaves
  the red line and lets the intent resolve on empty ground.
- Gear is verbs, in a four-slot pack: crampons hold on ice, rope lashes a
  sagging span and descends to the relic, a lantern holds wisps off in the
  cave, a gale anchor defeats wind lanes and goat shoves, an axe makes
  braced strikes deal 5, a bell startles beast and wisp, salt dissolves a
  wisp or breaks the curse, a kettle turns campfires into healing.

No dice hide a price. The decision is the game.

## Play

```sh
node serve.ts        # then open http://localhost:8080
```

Move with arrows / WASD / HJKL (bumping a foe strikes it). `F` strike,
`X` shove, `P` pin, `B` bait, `.` brace, `E` use (cairn, shrine, relic),
`1` eat herb, `2` throw stone, `N` new seed, `R` retry after a run ends.
Share a mountain with `?seed=<word>`; the dossier screenshots stage with
`?shot=cover|clue|return|end`.

## Layout

- `game/` — the static game, no build step, no network: `src/rng.js`
  (seeded randomness), `src/data.js` (regions, gear, foes, quests),
  `src/world.js` (nine-region generation and the storm transformation),
  `src/state.js` (turns, declared intents, priced choices),
  `src/render.js` (the ASCII map and decision panels), `src/input.js`,
  `src/shots.js` (screenshot scenes), `src/main.js` (boot).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with make.fun's vendored library.
- `test.mjs` — generation invariants over 300 seeds, verb pricing, quest,
  storm return, death. Run `node test.mjs`.
- Original ASCII art drawn in code; no external assets.

---
Entered in [make.fun](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)'s
"When the Mountain Calls: The ASCII Roguelike" bounty, $8 in USDC.
Built by an AI agent; process transcripts submitted with the entry.
