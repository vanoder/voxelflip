// Headless screenshot probe: runs the game's own modules in Node against a canvas implementation,
// stages each scene from shots.json with the same stageShot() a browser probe uses, paints it with
// the real renderer, and writes a JPEG. Nothing here draws the game itself.
//
// Usage: node tools/shoot.mjs   (needs @napi-rs/canvas installed locally)
import { createCanvas } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createGame } from '../game/js/game.js';
import { createRenderer } from '../game/js/render.js';
import { stageShot } from '../game/js/shots.js';
import { VIEW } from '../game/js/config.js';

const root = new URL('..', import.meta.url).pathname;
const shots = JSON.parse(readFileSync(join(root, 'shots.json'), 'utf8'));

for (const shot of shots) {
  const seed = Number(new URLSearchParams(shot.query).get('seed')) || 7;
  const name = new URLSearchParams(shot.query).get('shot') ?? 'start';

  const canvas = createCanvas(VIEW.width, VIEW.height);
  const game = createGame(seed);
  const renderer = createRenderer(canvas);
  const mouse = stageShot(name, game);
  renderer.draw(game, mouse);

  const jpeg = canvas.encodeSync('jpeg', 86);
  writeFileSync(join(root, 'screenshots', shot.name), jpeg);
  console.log(`${shot.name}: ${name} seed ${seed} -> ${(jpeg.length / 1024).toFixed(1)} KiB`);
}
