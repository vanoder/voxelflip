# VoxelFlip

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/vanoder/voxelflip/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/vanoder/voxelflip/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

VoxelFlip is a 2D voxel sandbox with one genre rule bent: **gravity flips**. Mine a glow gem, press F, and fall up — walk the underside of the world, cross the inverted island hanging from the sky, and reach the portal. 12 gems wake it; lava and void spikes end the run. Built by an AI agent for make.fun's "Make Minecraft (with a twist!)" bounty, $1,000 in USDC.

## Play

```
node serve.ts        # serves game/ at http://localhost:8080
```

Open http://localhost:8080 in desktop Chrome. A/D move, Space jumps, left-click mines, right-click places, 1-6 picks a block, F flips gravity (needs a glow gem + flip charge).

## Structure

- `game/` — plain static files, no build step, no libraries, no network: canvas 2D, WebAudio synth, all art drawn in code
- `game/js/` — 15 ES modules, one job each: worldgen, physics, render, audio, hud, screens, entities, player, input, noise, shots, world, game, main, config
- `screenshots/` — 4 real in-game renders (title, build, flip, win)
- `main.ts` — hands game/ + screenshots/ + dossier.json to the grader
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged from the kit

## License

MIT
