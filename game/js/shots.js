// Staged scenes for ?shot=. Every scene is a real state of the real game assembled with the same
// tile writes, effects and camera the player uses, then painted by render.js -- a save file, not a
// mock-up. Nothing here paints pixels.
import {
  AIR,
  AMBER,
  CRYSTAL,
  DIRT,
  FLOWER,
  GLOW,
  LADDER,
  LANTERN,
  MOSS,
  PLAYER,
  SCORE,
  STONE,
  TALLGRASS,
  TILE,
  TORCH,
  VIEW,
} from './config.js';
import { spawnBlockChips, spawnDecorRustle, spawnGemGlitter, spawnParticles } from './entities.js';
import { newWorld } from './game.js';
import { revealAround } from './minimap.js';
import { QUESTS } from './quests.js';
import { pushToast } from './toasts.js';

const px = (value) => value * TILE;

function clearEffects(game) {
  game.effects = { particles: [], floaters: [] };
}

/** Put the sky into one kind at full strength, with an optional snow blanket on the near columns. */
function stageWeather(game, kind, cover = 0, radius = 60) {
  const weather = game.weather;
  weather.kind = kind;
  weather.previous = kind;
  weather.blend = 0;
  weather.timer = 26;
  weather.wind = 0.8;
  weather.flash = 0;
  const center = Math.floor(game.world.width / 2);
  for (let x = 0; x < weather.snowCover.length; x += 1) {
    if (cover <= 0 || Math.abs(x - center) > radius) {
      weather.snowCover[x] = 0;
      continue;
    }
    weather.snowCover[x] = cover * (0.55 + ((x * 37) % 23) / 40);
  }
}

/** Put the quest tracker on a believable rung: the listed quests are ticked, the next one is live. */
function stageQuests(game, done) {
  game.quests.done = done.slice();
  game.quests.index = done.length;
  game.quests.cleared = done.length >= QUESTS.length;
  game.quests.pulse = 0;
  game.quests.banner = 0;
}

/** A toast aged past its slide-in, so a still frame shows a settled card. */
function stageToast(game, title, sub, kind) {
  pushToast(game, title, sub, kind);
  const last = game.toasts[game.toasts.length - 1];
  if (last) last.age = 1.4;
}

/** Lift the fog around a point so the survey map in a screenshot is not almost empty. */
function stageExplore(game, tileX, tileY, radius = 18) {
  revealAround(game, tileX, tileY, radius);
  revealAround(game, tileX - 12, tileY, radius);
  revealAround(game, tileX + 12, tileY, radius);
}

function placeFeet(game, tileX, tileY) {
  game.player.x = tileX + (1 - PLAYER.width) / 2;
  game.player.y = tileY - PLAYER.height - 0.001;
  game.player.vx = 0;
  game.player.vy = 0;
  game.player.onGround = true;
  game.player.gravityDir = 1;
  game.player.facing = 1;
}

function placeHead(game, tileX, tileY) {
  game.player.x = tileX + (1 - PLAYER.width) / 2;
  game.player.y = tileY + 0.002;
  game.player.vx = 0;
  game.player.vy = 0;
  game.player.onGround = true;
  game.player.gravityDir = -1;
  game.player.facing = -1;
}

function frameCamera(game, focusX, focusY, bias = 0.55) {
  game.camera.x = Math.max(0, Math.min(game.world.width * TILE - VIEW.width, px(focusX) - VIEW.width / 2));
  game.camera.y = Math.max(0, Math.min(game.world.height * TILE - VIEW.height, px(focusY) - VIEW.height * bias));
}

function aimAt(game, tileX, tileY, progress = 0) {
  game.aim = {
    tileX,
    tileY,
    id: game.world.get(tileX, tileY),
    inReach: true,
    canMine: game.world.mineable(tileX, tileY),
    canPlace: false,
    distance: 0,
  };
  game.mining = { tileX, tileY, progress };
  return { x: px(tileX + 0.5) - game.camera.x, y: px(tileY + 0.5) - game.camera.y };
}

/** Cut a ravine and bridge it, plant a stepped crystal tower, and ring a gem in the far wall. */
function buildScene(game, sx, surface) {
  for (let dx = -3; dx <= 3; dx += 1) {
    for (let dy = 0; dy <= 11; dy += 1) game.world.set(sx + dx, surface + dy, AIR);
  }
  for (let dx = -3; dx <= 3; dx += 1) game.world.set(sx + dx, surface, dx % 2 === 0 ? MOSS : STONE);

  const lipX = sx - 5;
  const lipY = game.worldData.surface[lipX];
  for (let step = 0; step < 4; step += 1) {
    for (let w = 0; w <= step; w += 1) {
      game.world.set(lipX - w, lipY - 1 - (3 - step), step % 2 ? AMBER : CRYSTAL);
    }
  }
  game.world.set(lipX + 1, lipY - 1, DIRT);
  game.world.set(lipX + 1, lipY - 2, MOSS);
  game.world.set(lipX + 2, lipY - 1, CRYSTAL);
  game.world.set(lipX + 2, lipY - 2, CRYSTAL);
  game.world.set(lipX + 3, lipY - 1, STONE);

  const gemX = sx + 5;
  const gemY = surface + 4;
  game.world.set(gemX, gemY, GLOW);
  for (let dx = -1; dx <= 1; dx += 1) {
    for (let dy = -1; dy <= 1; dy += 1) {
      if (dx === 0 && dy === 0) continue;
      if (game.world.get(gemX + dx, gemY + dy) === STONE) game.world.set(gemX + dx, gemY + dy, CRYSTAL);
    }
  }
  game.world.set(gemX, gemY - 1, AIR);
  game.world.set(gemX + 1, gemY, AIR);

  // Clear the lip so the tower reads against the sky, then replant one bloom and one thistle.
  for (let dx = -7; dx <= 4; dx += 1) {
    const x = sx + dx;
    const top = game.worldData.surface[x];
    for (let dy = 1; dy <= 6; dy += 1) {
      const id = game.world.get(x, top - dy);
      if (id === FLOWER || id === TALLGRASS) game.world.set(x, top - dy, AIR);
    }
  }
  game.world.set(lipX - 3, game.worldData.surface[lipX - 3] - 1, FLOWER);
  game.world.set(lipX - 4, game.worldData.surface[lipX - 4] - 1, TALLGRASS);

  return { gemX, gemY, lipX };
}

export function stageShot(name, game) {
  game.titleTime = 1.4;

  if (name === 'start') {
    game.mode = 'title';
    // Mid-morning: the cover should show a lit island, not a night scene behind a dark overlay.
    game.dayTime = 0.46;
    game.gems = 0;
    game.player.energy = 100;
    game.message = { text: '', sub: '', life: 0 };
    const sx = game.worldData.spawn.tileX;
    const sy = game.worldData.surface[sx];
    stageWeather(game, 'snow', 0.5, 70);
    frameCamera(game, sx, sy, 0.52);
    clearEffects(game);
    return { x: VIEW.width * 0.74, y: VIEW.height * 0.58 };
  }

  newWorld(game, game.seed);
  game.mode = 'play';
  game.message = { text: '', sub: '', life: 0 };

  if (name === 'play' || name === 'build') {
    const sx = game.worldData.spawn.tileX + 3;
    const surface = game.worldData.surface[sx];
    const { gemX, gemY, lipX } = buildScene(game, sx, surface);

    game.gems = 4;
    game.rareGems = 0;
    game.stats = { mined: 31, placed: 18, flips: 1, fruit: 0, deepGems: 0 };
    game.player.energy = 76;
    game.player.mineSwing = 0.65;
    game.inventory[DIRT] = 9;
    game.inventory[STONE] = 14;
    game.inventory[MOSS] = 4;
    game.inventory[CRYSTAL] = 5;
    game.inventory[AMBER] = 2;
    game.hotbarIndex = 1;
    game.time = 134;
    game.dayTime = 0.37;
    placeFeet(game, sx + 1, surface);
    frameCamera(game, sx, surface, 0.55);

    // Light the ravine: two torches on the lip, a lantern at the bottom, a ladder up the far wall.
    game.world.set(lipX + 4, surface - 1, TORCH);
    game.world.set(sx + 4, surface - 1, TORCH);
    game.world.set(sx + 6, surface + 9, LANTERN);
    for (let dy = 1; dy <= 4; dy += 1) game.world.set(sx - 4, surface + dy, LADDER);
    game.inventory[TORCH] = 3;
    game.inventory[LADDER] = 4;
    game.inventory[LANTERN] = 1;
    game.stats.crafted = 2;
    stageQuests(game, ['gems']);
    stageWeather(game, 'rain', 0, 0);
    stageExplore(game, sx, surface, 16);
    stageToast(game, 'FIRST TORCH', '3 torches — place one in a cave', 'torch');
    clearEffects(game);
    spawnBlockChips(game.effects, gemX, gemY, ['#43e0e0', '#9bffff', '#2b8d98'], 12);
    spawnParticles(game.effects, gemX + 0.5, gemY + 0.5, '#9bffff', 10, { speed: 3, life: 1.2, gravity: -2 });
    spawnDecorRustle(game.effects, lipX - 3 + 0.5, game.worldData.surface[lipX - 3] - 1.2, ['#ff9de2', '#3f8a4f', '#ffe58a']);
    return aimAt(game, gemX, gemY, 0.58);
  }

  if (name === 'flip' || name === 'ceiling') {
    const gems = game.worldData.gems;
    const rare = gems.find((gem) => gem.rare) ?? gems[gems.length - 1];
    const depths = game.worldData.islandDepth;
    let tileX = rare.x + 2;
    if (depths[tileX] < 3 || game.world.get(tileX, depths[tileX] - 1) === AIR) tileX = rare.x - 2;
    const depth = depths[tileX];

    placeHead(game, tileX, depth);
    game.player.energy = 57;
    game.player.mineSwing = 0.8;
    // The instant after the flip: the burst rings belong in the frame, not on the cutting floor.
    game.flipFlash = 0.42;
    game.shake = 0.35;
    game.gems = 9;
    game.rareGems = 2;
    game.stats = { mined: 58, placed: 27, flips: 3, fruit: 2, deepGems: 1 };
    game.inventory[DIRT] = 6;
    game.inventory[STONE] = 5;
    game.inventory[CRYSTAL] = 7;
    game.inventory[AMBER] = 2;
    game.inventory[MOSS] = 3;
    game.hotbarIndex = 4;
    game.time = 247;
    game.dayTime = 0.41;

    // A crystal walkway laid out under the island, with two amber lamps hanging from it.
    for (let dx = -2; dx <= 5; dx += 1) {
      const bx = rare.x + dx;
      if (dx < -1 || dx > 0) {
        const base = Math.max(2, depths[bx] - 1);
        if (game.world.get(bx, base) === AIR) game.world.set(bx, base, dx % 2 === 0 ? CRYSTAL : STONE);
      }
    }
    game.world.set(rare.x - 1, depth + 1, AMBER);
    game.world.set(rare.x + 3, depth + 1, AMBER);

    // A gem lantern hanging from the crystal walkway makes the underside of the island readable,
    // and one bat flutters at the edge of the light.
    game.world.set(rare.x + 3, depth + 2, LANTERN);
    game.inventory[LANTERN] = 1;
    game.inventory[TORCH] = 2;
    game.mobs.bats.push({
      kind: 'bat',
      x: rare.x + 5.4,
      y: depth + 3.4,
      hx: rare.x + 5.4,
      hy: depth + 3.4,
      phase: 1.2,
      speed: 1.6,
      wing: 0.9,
      dir: -1,
      agitated: 0.8,
      touch: 0,
    });

    stageQuests(game, ['gems']);
    stageWeather(game, 'snow', 0.8, 80);
    stageExplore(game, rare.x, depth + 2, 16);
    stageToast(game, 'UPSIDE DOWN', 'the ceiling is a floor now', 'flip');
    frameCamera(game, rare.x, depth + 2, 0.7);
    clearEffects(game);
    spawnGemGlitter(game.effects, rare.x + 0.5, rare.y + 0.5, true);
    spawnParticles(game.effects, rare.x + 0.5, depth + 0.4, '#ffb9ff', 14, { speed: 4, gravity: -3, life: 1.4 });
    return aimAt(game, rare.x, rare.y, 0.46);
  }

  if (name === 'win') {
    const portal = game.portal;
    game.gems = 12;
    game.rareGems = 4;
    game.portalOpen = true;
    game.portalPulse = 1.3;
    game.time = 314;
    game.timeBonus = Math.max(0, Math.round((SCORE.timeBase - game.time) * SCORE.timeRate));
    game.score = game.gems * SCORE.perGem + game.timeBonus;
    game.stats = { mined: 91, placed: 39, flips: 5, fruit: 3, deepGems: 3 };
    game.dayTime = 0.44;
    placeFeet(game, portal.tileX - 2, game.worldData.surface[portal.tileX - 2]);
    game.world.set(portal.tileX - 4, game.worldData.surface[portal.tileX - 4] - 1, TORCH);
    game.world.set(portal.tileX + 4, game.worldData.surface[portal.tileX + 4] - 1, LANTERN);
    stageQuests(game, ['gems', 'torch', 'deep']);
    stageWeather(game, 'clear', 0, 0);
    stageExplore(game, portal.tileX, portal.y + 2, 20);
    stageToast(game, 'ALL TWELVE', 'every glow gem is out of the ground', 'gem');
    stageToast(game, 'PORTAL REACHED', 'the run is over — the island let you leave', 'win');
    frameCamera(game, portal.x, portal.y, 0.36);
    clearEffects(game);
    spawnParticles(game.effects, portal.x, portal.y + 1.4, '#9bffff', 28, { speed: 3.2, gravity: -2, life: 2.2 });
    game.mode = 'won';
    return { x: VIEW.width / 2, y: VIEW.height / 2 };
  }

  if (name === 'lose') {
    game.gems = 7;
    game.rareGems = 1;
    game.reason = 'lava';
    game.time = 188;
    game.score = 700;
    game.stats = { mined: 46, placed: 9, flips: 2, fruit: 1, deepGems: 0 };
    game.dayTime = 0.2;
    const pool = game.worldData.lavaPools[2];
    placeFeet(game, pool.x - pool.half - 3, game.worldData.surface[pool.x - pool.half - 3]);
    frameCamera(game, pool.x, pool.y, 0.6);
    clearEffects(game);
    spawnParticles(game.effects, pool.x, pool.y, '#ff8a32', 26, { speed: 4, gravity: -5, life: 1.4 });
    game.mode = 'lost';
    return { x: VIEW.width / 2, y: VIEW.height / 2 };
  }

  game.mode = 'title';
  return { x: VIEW.width / 2, y: VIEW.height / 2 };
}
