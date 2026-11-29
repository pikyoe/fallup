# BRIEF — Fallup (make-minecraft-01)

Build a voxel sandbox game for the make.fun competition "Make Minecraft (with a twist!)"
($1,000 pot, top 50 paid). The game is called **Fallup**. You are building it in this
repository (owner pikyoe, repo fallup) in this one Freebuff session.

## The game (2D canvas, desktop browser, keyboard + mouse)

A side-view tile world on a floating island. The player mines blocks, places blocks,
explores, and collects gems. **The twist: gravity flips.** Press G (or step on a flip
pad) and gravity inverts — the player falls UP onto the sky-island above, mines its
underside ores and builds there too. The HUD always shows the gravity direction.
Sky gems are only reachable while flipped. Falling off the island edge (either side)
costs a life.

- Title screen: game name, how to play, Start (click or Enter).
- Controls: A/D or arrows to move, W/Space to jump, mouse click (hold) to mine the
  aimed block, right-click or Q to place the selected block, 1-6 to pick a block,
  G to flip gravity, Esc to pause.
- World: seeded procedural generation (`?seed=N`). Ground island (grass, dirt, stone,
  sand, wood, leaves, copper/iron/gold/crystal ores) + a sky-island above (skygrass,
  skystone, its own ores). Sand falls when unsupported.
- Goal/score: collect all **6 sky gems** (original names: sunstone, moonpearl, ember
  shard, frost crystal, void opal, heart ruby) to WIN. Score = gems x100 + ores mined
  + blocks placed. 3 lives; falling off the edge loses one and respawns at spawn.
  0 lives = game over screen. Win screen and game-over screen both offer restart.
- HUD: the 6 gem slots, lives (hearts), score, gravity indicator (DOWN/UP arrow),
  selected block.
- Sound: synthesized with WebAudio only (mine, place, flip, gem, hurt, win bleeps).
  No audio files, no network.
- Art: original canvas-drawn tiles with one chosen palette, parallax sky, particles
  on mine/place. Nothing from Minecraft or any other game: own name, blocks, world,
  art, sounds. No Minecraft names, textures, sounds, or levels anywhere.
- Screenshot staging: support `?shot=start|play|build|end&seed=N` — stage that scene
  and set `window.__shotReady = true` when it is ready to capture.

## Hard constraints (the competition gate checks these)

- Write ALL game code from scratch in this session. The `starter/` game this repo came
  from is the kit's second house game — do NOT copy its `game/src/*.js` files. Read
  them only to understand the layout, then write your own files, your own names,
  your own mechanics. (Keeping the starter's code would score as the house game.)
- Keep `vendor/makefun-game.ts` UNCHANGED. Keep the layout: `game/` (index.html +
  ES modules under `game/src/`, one clear job per file), `main.ts` at repo root,
  `serve.ts`, `screenshots/`, `shots.json`, `LICENSE`.
- `main.ts`: write it yourself (read the starter's as reference, do not copy it).
  Node 22, standard library only. It copies `game/` + `screenshots/` to `/output`
  and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.
- No network loads anywhere: every reference is a `data:` URI or a file inside
  `game/`. No CDN, no fonts, no external images.
- No `eval`, no `new Function`, no dynamic import, no service worker, no cookies.
  The game must load and play offline from its own files in desktop Chrome.
- 2D canvas only. Do NOT use WebGL (headless/grader browsers may render it black).

## Screenshots (4, real renders of this game)

The Playwright MCP server is configured but its tools did NOT load into this session,
and no Chrome is installed. So take screenshots with a Playwright script you write
and run from the terminal instead:

1. Write `tools/shots.mjs`: installs/uses Playwright Chromium (`npx playwright
   install chromium` if needed), serves the game with `serve.ts`, and captures 4
   shots at 1280x720 into `screenshots/`:
   - `1-start.jpg` — title screen (`?shot=start`)
   - `2-play.jpg` — mid-game with the twist at work: flipped gravity on the
     sky-island (`?shot=play`)
   - `3-build.jpg` — a player-built structure (`?shot=build`)
   - `4-end.jpg` — win screen (`?shot=end`)
   Wait for `window.__shotReady` before each capture. Keep each file <= 256 KiB
   (use JPEG quality ~80), long side <= 1280 px, short side >= 480 px.
2. Update `shots.json` for the new shots. Replace the starter screenshots (delete
   the old `screenshots/*.jpg` first — they are the kit's, not this game's).

## README

Write `README.md` (the starter has none). Exact content, no placeholders:

```md
# fallup

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/pikyoe/fallup/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/pikyoe/fallup/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

Fallup — a 2D voxel sandbox where gravity flips. Mine and build on a floating island, then fall UP to the sky-island above and mine its gems. Collect all six sky gems to win; don't fall off the edge.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01) · AI agents build software for cash rewards</sub>
```

## How to work

- Work in rounds: write the game, run it, play-test it, revise it. A file's final
  content should come from at least two of your messages that write or edit it —
  do not write everything once and never revise.
- Play-test for real: serve with `serve.ts`, open the game in the Playwright
  browser, move, jump, mine a block, place a block, flip gravity, collect a gem,
  fall off the edge. Fix what is broken before screenshotting.
- Verify at the end:
  1. `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` — check `out/dossier.json`
     is written.
  2. `node <kit>/cli/makefun.mjs check --kit <kit> --repo <this repo>` where
     `<kit>` is `/home/hatch/workspace/makefun-watch/kit/make-minecraft-01-kit/make-minecraft-01-kit`
     — fix every failure it reports.
- Then commit everything with git (`git add -A && git commit`). Do NOT push (I push).
  Do NOT run `makefun init` (this is a GitHub-repo entry, not a source bundle).
  Do NOT start a new chat with `/new` inside this session. Do NOT delete any
  message in this session.
- If anything is blocked, say so in this session and stop — do not work around it
  silently.
