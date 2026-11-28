# VoxelFlip

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/vanoder/voxelflip/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/vanoder/voxelflip/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

A 2D voxel sandbox where the usual rule is turned over: **you choose which way is down**. Mine glow gems out of the ground, then press F and fall up. The ceiling is not decoration — an inverted island hangs there, its underside studded with void gems and ringed with spikes, and the only way home is a portal that wakes once all twelve gems are out of the rock.

Built for make.fun's "Make Minecraft (with a twist!)" bounty. Plain canvas 2D, one WebAudio synth, no libraries and no network requests.

## Run it

```
node serve.ts
```

Then open <http://localhost:8080> in a desktop browser. The page needs no build step; `serve.ts` just hands out the files in `game/`.

## Controls

| Input | What it does |
| --- | --- |
| `A` / `D` or `←` / `→` | Walk |
| `Space` (or `W` / `↑`) | Jump away from the surface under your boots — floor or ceiling |
| Left mouse (hold) | Mine. Stone and basalt take noticeably longer than dirt |
| Right mouse | Place the selected block |
| `1`–`6`, mouse wheel | Pick a block for the six-slot build bar |
| `F` | Flip gravity. Needs one gem found and 34 of 100 charge |
| `M` | Mute |
| `R` / `N` | Restart with a new seed |
| `Esc` | Pause |

## How a run goes

You start on a flat shelf of turf beside a dormant portal. Dig down: noise caves open into winding tunnels wormed through the stone, ore veins glitter, blue fruit hangs on cave floors and refills your flip charge. Deeper still, a torn-out crystal cavern runs along the floor of the world, with three of the eight buried glow gems and a wall of crystal and amber.

The last four gems are overhead. Flip, land on the island's underside, and walk it like a floor — spikes and gaps included. Every gem brings the portal closer; at twelve it opens with a chime, and the HUD grows an arrow pointing home. Lava and void spikes end the run; the clock decides your time bonus.

## What is in the box

- `game/index.html` — the page: canvas, boot card, module entry
- `game/js/` — fifteen ES modules with one job each: `config` (blocks and tuning), `noise`, `worldgen`, `world`, `entities` (particles), `player`, `physics`, `input`, `audio`, `render`, `hud`, `screens`, `shots`, `game` (rules), `main` (loop)
- `screenshots/` — four real renders: title, build, the flip, the win screen
- `shots.json` — which staged scene each screenshot comes from
- `main.ts` — hands `game/` and `screenshots/` to the grader as `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, untouched

`?seed=N` (or any word) rebuilds a world exactly; `?shot=start|build|flip|win|lose` stages a scene for capture.

## License

MIT.
