# Emberfall Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/riskiozora12/makefun-best-turn-based-tactics-game-01-run-20261214/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/riskiozora12/makefun-best-turn-based-tactics-game-01-run-20261214/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

A complete, original turn-based tactics game that runs offline in a desktop
browser from plain static files. Five heroes — an oath knight, a thorn archer,
an ember mage, a dawn cleric and a fen scout — face the Ashen Host across
three hand-built skirmish maps on a 14×10 grid. Every decision is readable
before you commit: blue tiles show movement (with its cost), red tiles show
attack range, the turn-order strip runs across the top, and hovering a foe
opens a damage forecast with hit %, damage, crit chance and the counter-attack
you would eat in return.

Built for the make.fun bounty
[Make the best turn-based tactics game](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
New to make.fun? Start here: https://make.fun/?ref=wt28nn7m

## How to play

- **Goal:** defeat the whole Ashen Host — or, in Skirmish III, slay the Ash
  Warden himself — before your company falls. Victory awards 1–3 stars, a
  score, full battle statistics and an MVP.
- **Your turn:** each hero may move once and act once (attack, ability, or
  Wait). Click a hero, then a blue tile to move or a red foe to strike.
  `Tab` cycles heroes, `Space` ends the turn.
- **Terrain matters:** pinewood (+20 evade) and ruins (+15 evade) are cover,
  high crags give +15 hit and +2 damage, rivers and stone walls block
  movement (walls also block sight), and fords are the slow way across.
- **Abilities:** Shield Wall (shield + brace), Volley and Ember Nova (3×3
  area damage, Nova also sets foes Burning), Dawn Mend (heal + cleanse) and
  Viper Fang (poison strike, then step back) — each on its own cooldown.
- **Status effects:** Burning and Poison tick each phase, shields absorb
  damage, braced units are harder to hit. Misses tell you why ("the pines
  swallowed the blow").
- **Enemy AI:** foes pathfind over terrain costs, take cover and high ground,
  focus wounded and squishy heroes, respect counters, and ranged foes keep
  their distance.
- **Keys:** `Tab` next hero · `WASD`/arrows cursor · `Enter` confirm ·
  `Space` end turn · `2` ability · `V` wait · `U` undo move · `R` restart ·
  `H` help · `M` mute · `Esc` cancel. Mouse does everything too.
- **Deterministic:** battles run on a seeded RNG (`?seed=N`), and
  `?shot=cover|combat|forecast|victory` stages the exact tableaux used for
  the screenshots in this repo.

All art is procedural canvas drawing and all sound is synthesised WebAudio —
there are no image, audio or font assets and the game makes no network
requests.

## Layout

- `game/index.html` — the page (canvas + styles).
- `game/src/data.js` — hero/foe classes, terrain rules, the three maps.
- `game/src/engine.js` — seeded RNG, movement (Dijkstra), line of sight,
  combat forecast/resolution, status ticks, enemy AI planning.
- `game/src/render.js` — terrain, unit sprites, range overlays, turn-order
  strip, forecast card, battle log, title/help/end screens.
- `game/src/main.js` — input, turn flow, abilities, effects, screenshot staging.
- `game/src/audio.js` — procedural WebAudio cues and ambience.
- `main.ts` — hand-in program (Node 22): copies `game/` + `screenshots/` to
  the output directory and writes `dossier.json` via `vendor/makefun-game.ts`.
- `screenshots/` — four real browser renders of the game (1280×800 JPEG).

## Run it

Play: serve `game/` statically and open it in a desktop browser, e.g.
`python3 -m http.server -d game 8080`, then visit `http://localhost:8080`.

Hand in / verify the dossier:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Run handover

This entry was built and tested locally before submission: `node main.ts`
with only `MAKEFUN_OUTPUT_DIR` set exits 0 and writes a dossier under the
1.5 MiB cap (run twice against a non-empty output directory to prove it only
empties the contents); the game was play-tested headlessly in Chromium
(clicking heroes, moving, attacking, ending turns through full enemy phases,
and reaching both victory and defeat) with zero console errors; and the four
screenshots are unedited 1280×800 renders captured from the game's own
`?shot=` staging, each under 256 KiB.
