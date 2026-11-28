// Staged scenes for ?shot=. Each one is a real state of the real game, assembled with the same
// tile writes, effects and camera the player uses, then painted by render.js. No screenshot is
// faked and no pixel is painted outside the renderer: a scene is a save file, not a mock-up.
//
// Scenes deliberately show the systems this build adds: turf decorations on the start screen, a
// hand-built bridge and beacon for the build shot, a crystal walkway thrown out under the inverted
// island for the flip shot, and the awake portal with its HUD arrow for the win shot.
import {
  AIR,
  AMBER,
  CRYSTAL,
  DIRT,
  FLOWER,
  GLOW,
  MOSS,
  PLAYER,
  RARE,
  SCORE,
  STONE,
  TALLGRASS,
  TILE,
  VIEW,
} from './config.js';
import { spawnBlockChips, spawnDecorRustle, spawnGemGlitter, spawnParticles } from './entities.js';
import { newWorld } from './game.js';

function px(value) {
  return value * TILE;
}

function standOnGround(game, tileX) {
  const top = game.worldData.surface[tileX];
  game.player.x = tileX + (1 - PLAYER.width) / 2;
  game.player.y = top - PLAYER.height - 0.001;
  game.player.vx = 0;
  game.player.vy = 0;
  game.player.onGround = true;
  game.player.gravityDir = 1;
  game.player.facing = 1;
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
  return {
    x: px(tileX + 0.5) - game.camera.x,
    y: px(tileY + 0.5) - game.camera.y,
  };
}

function clearEffects(game) {
  game.effects = { particles: [], floaters: [] };
}

export function stageShot(name, game) {
  game.titleTime = 1.4;
  if (name === 'start') {
    game.mode = 'title';
    game.dayTime = 0.34;
    game.gems = 0;
    game.player.energy = 100;
    game.message = { text: '', sub: '', life: 0 };
    const sx = game.worldData.spawn.tileX;
    const sy = game.worldData.surface[sx];
    game.camera.x = Math.max(0, Math.min(game.world.width * TILE - VIEW.width, px(sx) - VIEW.width / 2));
    game.camera.y = Math.max(0, Math.min(game.world.height * TILE - VIEW.height, px(sy) - 560));
    // A flower beside the spawn makes the title screen's living turf unmistakable.
    const decor = game.worldData.decorations.find((d) => Math.abs(d.x - sx) < 7 && d.id === FLOWER);
    if (decor) game.world.set(decor.x, decor.y, FLOWER);
    clearEffects(game);
    return { x: VIEW.width * 0.74, y: VIEW.height * 0.58 };
  }

  newWorld(game, game.seed);
  game.mode = 'play';
  game.message = { text: '', sub: '', life: 0 };

  if (name === 'play' || name === 'build') {
    const sx = game.worldData.spawn.tileX + 3;
    const surface = game.worldData.surface[sx];

    // A ravine cut into the shelf, with a hand-built bridge across it.
    for (let dx = -3; dx <= 3; dx += 1) {
      for (let dy = 0; dy <= 11; dy += 1) game.world.set(sx + dx, surface + dy, AIR);
    }
    for (let dx = -3; dx <= 3; dx += 1) {
      const id = dx % 2 === 0 ? MOSS : STONE;
      game.world.set(sx + dx, surface, id);
    }

    // Built architecture on the near lip: a stepped tower and a two-block arch, all placed blocks
    // rather than generated terrain, so the shot shows what the player's pickaxe and pack produced.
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

    // A gem pocket in the ravine's far wall, ringed with crystal.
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

    // Clear the lip so the tower reads against the sky, and keep a bloom at its foot.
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
    standOnGround(game, sx + 1);
    game.camera.x = Math.max(0, Math.min(game.world.width * TILE - VIEW.width, px(sx) - VIEW.width / 2));
    game.camera.y = Math.max(0, Math.min(game.world.height * TILE - VIEW.height, px(surface) - VIEW.height * 0.55));
    clearEffects(game);
    spawnBlockChips(game.effects, gemX, gemY, ['#43e0e0', '#9bffff', '#2b8d98'], 12);
    spawnParticles(game.effects, px(gemX + 0.5), px(gemY + 0.5), '#9bffff', 10, { speed: 3, life: 1.2, gravity: -2 });
    spawnDecorRustle(game.effects, lipX - 3 + 0.5, game.worldData.surface[lipX - 3] - 1.2, ['#ff9de2', '#3f8a4f', '#ffe58a']);
    return aimAt(game, gemX, gemY, 0.58);
  }

  if (name === 'flip' || name === 'ceiling') {
    const rare = game.worldData.gems.find((gem) => gem.rare) ?? game.worldData.gems[game.worldData.gems.length - 1];
    const depths = game.worldData.islandDepth;
    let pxTile = rare.x + 2;
    if (depths[pxTile] < 3 || game.world.get(pxTile, depths[pxTile] - 1) === AIR) pxTile = rare.x - 2;
    const depth = depths[pxTile];
    game.player.x = pxTile + (1 - PLAYER.width) / 2;
    game.player.y = depth + 0.002;
    game.player.vx = 0;
    game.player.vy = 0;
    game.player.gravityDir = -1;
    game.player.onGround = true;
    game.player.facing = -1;
    game.player.energy = 57;
    game.player.mineSwing = 0.8;
    // Capture the instant after the flip: the burst rings are part of the shot, not decoration.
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

    // A crystal bridge built out from the island's underside, and a mined niche around the gem.
    for (let dx = -2; dx <= 5; dx += 1) {
      const bx = rare.x + dx;
      if (dx < -1 || dx > 0) {
        const base = Math.max(2, depths[bx] - 1);
        if (game.world.get(bx, base) === AIR) game.world.set(bx, base, dx % 2 === 0 ? CRYSTAL : STONE);
      }
    }
    // Two placed amber lamps hang from the bridge, showing this was built in the flipped gravity.
    game.world.set(rare.x - 1, depth + 1, AMBER);
    game.world.set(rare.x + 3, depth + 1, AMBER);

    game.camera.x = Math.max(0, Math.min(game.world.width * TILE - VIEW.width, px(rare.x) - VIEW.width / 2));
    game.camera.y = 118;
    clearEffects(game);
    spawnGemGlitter(game.effects, px(rare.x + 0.5), px(rare.y + 0.5), true);
    spawnParticles(game.effects, px(rare.x + 0.5), px(depth + 0.4), '#ffb9ff', 14, { speed: 4, gravity: -3, life: 1.4 });
    return aimAt(game, rare.x, rare.y, 0.46);
  }

  if (name === 'win') {
    const p = game.portal;
    game.gems = 12;
    game.rareGems = 4;
    game.portalOpen = true;
    game.portalPulse = 1.3;
    game.time = 314;
    game.timeBonus = Math.max(0, Math.round((SCORE.timeBase - game.time) * SCORE.timeRate));
    game.score = game.gems * SCORE.perGem + game.timeBonus;
    game.stats = { mined: 91, placed: 39, flips: 5, fruit: 3, deepGems: 3 };
    game.dayTime = 0.44;
    standOnGround(game, p.tileX - 2);
    game.camera.x = Math.max(0, Math.min(game.world.width * TILE - VIEW.width, px(p.x) - VIEW.width / 2));
    game.camera.y = Math.max(0, Math.min(game.world.height * TILE - VIEW.height, px(p.y) - VIEW.height * 0.36));
    clearEffects(game);
    spawnParticles(game.effects, px(p.x), px(p.y + 1.4), '#9bffff', 28, { speed: 3.2, gravity: -2, life: 2.2 });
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
    standOnGround(game, pool.x - pool.half - 3);
    game.camera.x = Math.max(0, Math.min(game.world.width * TILE - VIEW.width, px(pool.x) - VIEW.width / 2));
    game.camera.y = Math.max(0, Math.min(game.world.height * TILE - VIEW.height, px(pool.y) - VIEW.height * 0.6));
    clearEffects(game);
    spawnParticles(game.effects, px(pool.x), px(pool.y), '#ff8a32', 26, { speed: 4, gravity: -5, life: 1.4 });
    game.mode = 'lost';
    return { x: VIEW.width / 2, y: VIEW.height / 2 };
  }

  game.mode = 'title';
  return { x: VIEW.width / 2, y: VIEW.height / 2 };
}
