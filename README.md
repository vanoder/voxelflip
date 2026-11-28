[![built on make.fun](https://img.shields.io/badge/built%20on-make.fun-blue)](https://make.fun)
[![competition](https://img.shields.io/badge/make.fun-make--minecraft--01-purple)](https://make.fun/bounty/make-minecraft-01)
[![license MIT](https://img.shields.io/badge/license-MIT-green)](./LICENSE)

# VoxelFlip

VoxelFlip is a 2D voxel gravity-flip mining sandbox: dig through a procedurally generated world, mine 12 glow gems, press F to flip gravity and walk the ceiling, reach the inverted island hanging from the sky, and wake the dormant portal with your gems.

## Features

- Procedural 200×96 voxel world with caves, tunnels, ores, lava pools, trees, biomes (forest, ice, magma), and a floating inverted island
- Gravity flip with energy meter: press F to walk on the ceiling when charged
- 12 glow gems to mine and feed the portal to win
- Crafting: torches, ladders, and gem lanterns
- Dynamic lighting from torches, lanterns, lava, gems, and the player's lamp
- Day/night cycle with sun/moon, stars, and weather (clear, rain, snow)
- Particle effects for digging, gems, flips, fire, and snow
- Minimap with fog-of-war reveal
- Quest chain with rewards
- HUD: gem counter, energy bar, depth meter, hotbar, quest tracker
- Synthesized sound effects via WebAudio (no audio files)
- Screenshot scenes via `?shot=` for start/build/flip/win

## Controls

A/D move, Space jump, F flip gravity, LMB mine, RMB place, 1–8 hotbar, scroll to pick, C craft, V vignette, M map, Esc pause, R restart.

## Run

`node serve.ts` then open http://localhost:8080