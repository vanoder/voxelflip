// Headless boot probe: build the real game and renderer on a Node canvas, then drive the real
// simulation for a while through every mode and both menus, drawing frames as it goes. Any thrown
// error or console.error fails the run. This is the closest thing to a browser smoke test that the
// repo can do without Chrome installed.
import { createCanvas } from '@napi-rs/canvas';
import { VIEW } from '../game/js/config.js';
import { createGame, startRun, updateGame, MODE_PAUSED, MODE_PLAY, togglePause } from '../game/js/game.js';
import { createRenderer } from '../game/js/render.js';
import { stageShot } from '../game/js/shots.js';
import { toggleCrafting, craftRecipe, RECIPES } from '../game/js/crafting.js';
import { updateWeather, weatherTint } from '../game/js/weather.js';

const errors = [];
const originalError = console.error;
console.error = (...args) => {
  errors.push(args.join(' '));
  originalError(...args);
};

function input(overrides = {}) {
  return {
    left: false,
    right: false,
    move: 0,
    jumpHeld: false,
    jumpPressed: false,
    flipPressed: false,
    craftPressed: false,
    restartPressed: false,
    pausePressed: false,
    newWorldPressed: false,
    mutePressed: false,
    slot: -1,
    wheel: 0,
    mineHeld: false,
    placePressed: false,
    mouse: { x: VIEW.width / 2, y: VIEW.height / 2 },
    ...overrides,
  };
}

const canvas = createCanvas(VIEW.width, VIEW.height);
const renderer = createRenderer(canvas);
const game = createGame(7);
const mouse = { x: VIEW.width / 2, y: VIEW.height / 2 };

// Title screen renders before the run, and weather ticks behind it.
for (let i = 0; i < 90; i += 1) {
  updateGame(game, 1 / 60, input());
  if (i % 30 === 0) renderer.draw(game, mouse);
}

startRun(game);
let frames = 0;
for (let i = 0; i < 1500; i += 1) {
  const phase = i % 240;
  const step = input({
    move: phase < 90 ? 1 : phase < 150 ? -1 : 0,
    jumpHeld: phase % 70 < 10,
    jumpPressed: phase % 70 === 0,
    mineHeld: phase > 160 && phase < 200,
    placePressed: phase === 205,
    flipPressed: phase === 120,
    craftPressed: phase === 230,
    mouse: { x: VIEW.width / 2 + Math.sin(i * 0.01) * 240, y: VIEW.height / 2 + Math.cos(i * 0.02) * 160 },
  });
  updateGame(game, 1 / 60, step);
  if (game.crafting.open) {
    craftRecipe(game, RECIPES[0]);
    toggleCrafting(game);
  }
  frames += 1;
  if (i % 20 === 0) renderer.draw(game, mouse);
}

// Depth lighting: force the run underground and render so the cave darkness and torch light paths
// are exercised, not just the surface.
game.player.y = game.world.height - 20;
game.player.x = game.world.width / 2;
for (let i = 0; i < 120; i += 1) {
  updateGame(game, 1 / 60, input({ flipPressed: i === 5 }));
  if (i % 20 === 0) renderer.draw(game, mouse);
}

// Record the survey before the staged scenes reset the world, then check the bench, a pause, and
// every staged screenshot scene.
const mapRevealed = game.exploration.revealed;
toggleCrafting(game);
renderer.draw(game, mouse);
toggleCrafting(game);
togglePause(game);
renderer.draw(game, mouse);
togglePause(game);

for (const name of ['start', 'build', 'flip', 'win', 'lose']) {
  const staged = stageShot(name, game);
  renderer.draw(game, staged);
}

// Push the weather clock through two full turns and confirm the tint stays finite.
for (let i = 0; i < 190 * 60; i += 1) updateWeather(game.weather, game, 1 / 60);
const tint = weatherTint(game.weather);
if (![tint.r, tint.g, tint.b, tint.alpha].every(Number.isFinite)) errors.push('weather tint is not finite');

if (game.mode !== MODE_PLAY && game.mode !== MODE_PAUSED) {
  // Staged scenes leave the mode on their own screen; that is expected, not an error.
}

if (mapRevealed === 0) errors.push('minimap revealed nothing');
if (!game.mobs || game.mobs.bats.length === 0) errors.push('no bats spawned');
if (!game.weather) errors.push('weather missing');

if (errors.length) {
  originalError(`BOOTCHECK FAIL: ${errors.length} error(s)`);
  for (const message of errors) originalError(`- ${message}`);
  process.exit(1);
}
console.log(
  `bootcheck ok: ${frames} simulated frames, ${game.mobs.bats.length} bats, ${game.mobs.crabs.length} crabs, ` +
    `map ${((mapRevealed / (game.exploration.width * game.exploration.height)) * 100).toFixed(1)}% revealed, ` +
    `weather ${game.weather.kind}`,
);
