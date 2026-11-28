// The rules of a VOXELFLIP run: one world, one robot, twelve gems, a gravity direction, energy,
// a six-slot pack, a portal that wakes when the last gem is taken, lava and void spikes that end the
// run. Rendering and input live elsewhere; this module only decides what is true.
//
// Two threads run through the rules: the vertical journey (down through the caves, then up to the
// inverted island) and the flip economy (each flip costs a third of the charge; blue fruit buys it
// back). New in this pass: landings and jumps are surfaced as events so the world reacts, pushing
// through flowers rustles them, and finding the deep crystal cavern earns a one-time banner.
import {
  AIR,
  BLOCKS,
  CAVERN,
  DIRT,
  ENERGY,
  GEM_TOTAL,
  HOTBAR,
  LAVA,
  PLAYER,
  RARE,
  SCORE,
  SPIKE,
  STONE,
  TILE,
  FRUIT,
  VIEW,
} from './config.js';
import {
  createEffects,
  spawnBlockChips,
  spawnDecorRustle,
  spawnFloater,
  spawnFlipSparks,
  spawnGemGlitter,
  spawnLandingDust,
  spawnParticles,
  spawnPortalBurst,
  updateEffects,
} from './entities.js';
import { addEnergy, createPlayer, energySpent, flipPlayer, updatePlayer } from './player.js';
import { bodyTiles, rectOverlap } from './physics.js';
import { createWorld } from './world.js';
import { generateWorld } from './worldgen.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const STARTING_PACK = { [DIRT]: 12, [STONE]: 8 };

export function randomSeed() {
  return (Math.random() * 0xffffffff) >>> 0;
}

export function createGame(seed) {
  const game = {
    mode: MODE_TITLE,
    seed,
    world: null,
    worldData: null,
    player: null,
    effects: createEffects(),
    inventory: {},
    hotbarIndex: 0,
    gems: 0,
    rareGems: 0,
    time: 0,
    dayTime: 0.24,
    camera: { x: 0, y: 0 },
    shake: 0,
    shakeTime: 0,
    aim: { tileX: -1, tileY: -1, id: AIR, inReach: false, canMine: false, canPlace: false },
    mining: { tileX: -1, tileY: -1, progress: 0 },
    portalOpen: false,
    portalPulse: 0,
    message: { text: '', sub: '', life: 0 },
    score: 0,
    timeBonus: 0,
    reason: '',
    stats: { mined: 0, placed: 0, flips: 0, fruit: 0, deepGems: 0 },
    sound: () => {},
    flipLock: 0,
    flipFlash: 0,
    titleTime: 0,
    lastStep: 0,
    decorCooldown: 0,
    deepSeen: false,
  };
  newWorld(game, seed);
  return game;
}

/** Regenerate the world under a seed. Keeps the current screen; callers choose the mode. */
export function newWorld(game, seed) {
  const data = generateWorld(seed);
  game.seed = seed;
  game.worldData = data;
  game.world = createWorld(data);
  game.player = createPlayer(data.spawn);
  game.effects = createEffects();
  game.inventory = {};
  for (const id of HOTBAR) game.inventory[id] = STARTING_PACK[id] ?? 0;
  game.hotbarIndex = 0;
  game.gems = 0;
  game.rareGems = 0;
  game.time = 0;
  game.dayTime = 0.24;
  game.shake = 0;
  game.shakeTime = 0;
  game.portalOpen = false;
  game.portalPulse = 0;
  game.portal = { ...data.portal, width: 2.1, height: 3.1 };
  game.mining = { tileX: -1, tileY: -1, progress: 0 };
  game.score = 0;
  game.timeBonus = 0;
  game.reason = '';
  game.flipLock = 0;
  game.flipFlash = 0;
  game.stats = { mined: 0, placed: 0, flips: 0, fruit: 0, deepGems: 0 };
  game.message = { text: '', sub: '', life: 0 };
  game.aim = { tileX: -1, tileY: -1, id: AIR, inReach: false, canMine: false, canPlace: false };
  game.decorCooldown = 0;
  game.deepSeen = false;
  game.lastStep = 0;
  snapCamera(game);
}

function packCount(game) {
  return game.inventory[HOTBAR[game.hotbarIndex]] ?? 0;
}

export function selectedBlock(game) {
  return HOTBAR[game.hotbarIndex];
}

function cameraBias(player) {
  // On the ceiling, sit high in the frame: the ground below is the point of the view.
  return player.gravityDir === -1 ? 0.29 : 0.52;
}

export function snapCamera(game) {
  const p = game.player;
  const cx = (p.x + p.width / 2) * TILE;
  const cy = (p.y + p.height / 2) * TILE;
  game.camera.x = clamp(cx - VIEW.width / 2, 0, game.world.width * TILE - VIEW.width);
  game.camera.y = clamp(cy - VIEW.height * cameraBias(p), 0, game.world.height * TILE - VIEW.height);
}

export function startRun(game) {
  game.mode = MODE_PLAY;
  game.time = 0;
  game.dayTime = 0.27;
  game.message = { text: 'TAP THE GLOW', sub: 'Mine a gem, then press F to flip gravity', life: 5 };
  game.sound('click');
  snapCamera(game);
}

export function restartRun(game, seed = randomSeed()) {
  newWorld(game, seed);
  game.mode = MODE_PLAY;
  game.message = { text: 'NEW WORLD', sub: `seed ${seed} — left-click mines, right-click builds`, life: 4 };
  game.sound('click');
}

export function togglePause(game) {
  if (game.mode === MODE_PLAY) game.mode = MODE_PAUSED;
  else if (game.mode === MODE_PAUSED) game.mode = MODE_PLAY;
}

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

/** Let the sky drift even while the title screen or an end screen is up. */
export function tickAmbient(game, dt) {
  game.titleTime += dt;
  game.dayTime = (game.dayTime + dt / 150) % 1;
  game.portalPulse += dt;
  if (game.mode === MODE_TITLE) {
    const span = Math.max(0, game.world.width * TILE - VIEW.width);
    const t = game.titleTime * 0.045;
    const targetX = clamp((game.player.x * TILE - VIEW.width / 2) + Math.sin(t) * 220, 0, span);
    const targetY = clamp((game.player.y * TILE - VIEW.height * 0.52) + Math.sin(t * 0.6) * 40, 0, game.world.height * TILE - VIEW.height);
    game.camera.x += (targetX - game.camera.x) * Math.min(1, dt * 1.7);
    game.camera.y += (targetY - game.camera.y) * Math.min(1, dt * 1.7);
  }
}

export function updateGame(game, dt, input) {
  if (game.mode !== MODE_PLAY) {
    tickAmbient(game, dt);
    updateEffects(game.effects, dt * 0.5);
    return;
  }

  game.time += dt;
  game.dayTime = (game.dayTime + dt / 150) % 1;
  game.portalPulse += dt;
  game.flipLock = Math.max(0, game.flipLock - dt);
  game.flipFlash = Math.max(0, game.flipFlash - dt * 1.9);
  game.shake = Math.max(0, game.shake - dt * 1.7);
  game.decorCooldown = Math.max(0, game.decorCooldown - dt);

  if (input.restartPressed) {
    restartRun(game);
    return;
  }
  if (input.pausePressed) {
    game.mode = MODE_PAUSED;
    return;
  }

  if (input.flipPressed && game.flipLock <= 0) tryFlip(game);

  if (input.slot >= 0 && input.slot < HOTBAR.length) {
    game.hotbarIndex = input.slot;
    game.sound('click');
  } else if (input.wheel) {
    game.hotbarIndex = (game.hotbarIndex + input.wheel + HOTBAR.length) % HOTBAR.length;
    game.sound('click');
  }

  const motion = updatePlayer(game.world, game.player, dt, input);
  playFootsteps(game);
  reactToMotion(game, motion);

  // Camera follows the robot's chest with a soft lag, then clamps to the world.
  const p = game.player;
  const targetX = clamp((p.x + p.width / 2) * TILE - VIEW.width / 2, 0, game.world.width * TILE - VIEW.width);
  const targetY = clamp((p.y + p.height / 2) * TILE - VIEW.height * cameraBias(p), 0, game.world.height * TILE - VIEW.height);
  const follow = Math.min(1, dt * 7.5);
  game.camera.x += (targetX - game.camera.x) * follow;
  game.camera.y += (targetY - game.camera.y) * follow;

  updateAim(game, input.mouse);
  updateMining(game, dt, input.mineHeld);
  if (input.placePressed) tryPlace(game);
  checkTouchables(game);
  checkDeepCavern(game);
  checkGoal(game);
  updateEffects(game.effects, dt);

  if (game.message.life > 0) game.message.life = Math.max(0, game.message.life - dt);
}

/** Turn a physics event into dust, shake and a sound. */
function reactToMotion(game, motion) {
  const p = game.player;
  if (motion.landed) {
    const strength = Math.min(1, Math.abs(p.vy) / 14 + 0.3);
    spawnLandingDust(game.effects, p.x + p.width / 2, p.gravityDir > 0 ? p.y + p.height : p.y, p.gravityDir, strength);
    game.sound('land');
    if (strength > 0.7) game.shake = Math.max(game.shake, 0.16);
  }
  if (motion.jumped) game.sound('jump');
}

function playFootsteps(game) {
  const p = game.player;
  if (!p.onGround || Math.abs(p.vx) < 1.6) return;
  game.lastStep += Math.abs(p.vx) * 0.1;
  if (game.lastStep > 1) {
    game.lastStep = 0;
    game.sound('step');
  }
}

function updateAim(game, mouse) {
  const wx = (mouse.x + game.camera.x) / TILE;
  const wy = (mouse.y + game.camera.y) / TILE;
  const tileX = Math.floor(wx);
  const tileY = Math.floor(wy);
  const p = game.player;
  const distance = Math.hypot(tileX + 0.5 - (p.x + p.width / 2), tileY + 0.5 - (p.y + p.height / 2));
  const inReach = distance <= PLAYER.reach;
  const id = game.world.get(tileX, tileY);
  const tile = { x: tileX + 0.06, y: tileY + 0.06, width: 0.88, height: 0.88 };
  const emptyEnough = id === AIR || Boolean(BLOCKS[id]?.decor);
  const canPlace = inReach && emptyEnough && packCount(game) > 0 && !rectOverlap(game.player, tile);
  game.aim = {
    tileX,
    tileY,
    id,
    inReach,
    canMine: inReach && game.world.mineable(tileX, tileY),
    canPlace,
    distance,
  };
}

function updateMining(game, dt, held) {
  const { aim } = game;
  if (!held || !aim.inReach || !aim.canMine) {
    game.mining.progress = 0;
    game.mining.tileX = -1;
    game.mining.tileY = -1;
    return;
  }
  if (game.mining.tileX !== aim.tileX || game.mining.tileY !== aim.tileY) {
    game.mining.tileX = aim.tileX;
    game.mining.tileY = aim.tileY;
    game.mining.progress = 0;
  }
  const def = BLOCKS[aim.id];
  game.mining.progress += dt / Math.max(0.08, def.mine);
  game.player.mineSwing = 1;
  if (game.mining.progress >= 1) {
    breakBlock(game, aim.tileX, aim.tileY);
    game.mining.progress = 0;
    game.mining.tileX = -1;
    game.mining.tileY = -1;
  }
}

function breakBlock(game, tx, ty) {
  const id = game.world.get(tx, ty);
  const def = BLOCKS[id];
  if (!def || !game.world.mineable(tx, ty)) return;
  game.world.mine(tx, ty);
  game.stats.mined += 1;
  spawnBlockChips(game.effects, tx, ty, def.palette, id === RARE ? 16 : 9);

  if (def.gem) {
    game.gems += 1;
    if (id === RARE) game.rareGems += 1;
    const deep = game.worldData.gems.some((gem) => !gem.rare && gem.deep && gem.x === tx && gem.y === ty);
    if (deep) game.stats.deepGems += 1;
    spawnGemGlitter(game.effects, tx + 0.5, ty + 0.5, id === RARE);
    spawnFloater(game.effects, id === RARE ? '+1 VOID GEM' : '+1 GLOW GEM', tx + 0.5, ty - 0.1, id === RARE ? '#ffb9ff' : '#9bffff');
    game.sound(id === RARE ? 'rare' : 'gem');
    game.shake = Math.max(game.shake, 0.18);
    if (game.gems >= GEM_TOTAL && !game.portalOpen) openPortal(game);
    else if (game.gems === 1) game.message = { text: 'FLIP UNLOCKED', sub: 'Press F — you will fall upward', life: 4.5 };
  } else {
    const drop = def.drops ?? id;
    if (HOTBAR.includes(drop)) game.inventory[drop] = (game.inventory[drop] ?? 0) + 1;
    game.sound('break');
    if (HOTBAR.includes(drop)) spawnFloater(game.effects, `+1 ${def.name}`, tx + 0.5, ty - 0.1, '#ffe9b0');
  }
}

function tryPlace(game) {
  const { aim } = game;
  const id = selectedBlock(game);
  const count = game.inventory[id] ?? 0;
  if (!aim.inReach || !aim.canPlace || count <= 0) {
    if (aim.inReach && count <= 0) {
      game.sound('deny');
      spawnFloater(game.effects, 'EMPTY SLOT', aim.tileX + 0.5, aim.tileY, '#ff9d8a');
    }
    return;
  }
  if (!game.world.place(aim.tileX, aim.tileY, id)) return;
  game.inventory[id] = count - 1;
  game.stats.placed += 1;
  const def = BLOCKS[id];
  spawnBlockChips(game.effects, aim.tileX, aim.tileY, def.palette, 5);
  game.sound('place');
}

function tryFlip(game) {
  if (game.gems < 1) {
    game.message = { text: 'FLIP LOCKED', sub: 'Mine one glow gem first', life: 2.2 };
    game.sound('deny');
    return;
  }
  if (game.player.energy < ENERGY.flipCost) {
    game.message = { text: 'OUT OF ENERGY', sub: 'Eat a blue crystal fruit underground', life: 2.6 };
    game.sound('deny');
    return;
  }
  energySpent(game.player, ENERGY.flipCost);
  flipPlayer(game.player);
  game.stats.flips += 1;
  game.shake = 0.7;
  game.flipLock = 0.28;
  game.flipFlash = 1;
  spawnFlipSparks(game.effects, game.player.x + game.player.width / 2, game.player.y + game.player.height / 2, game.player.gravityDir);
  game.sound('flip');
  const up = game.player.gravityDir === -1;
  game.message = { text: up ? 'FALLING UP' : 'FALLING DOWN', sub: up ? 'Land on the ceiling — jump (Space) to drop away' : 'Back to the floor', life: 2.2 };
}

function checkTouchables(game) {
  const tiles = bodyTiles(game.world, game.player, 0.1);
  for (const tile of tiles) {
    if (tile.id === LAVA) {
      loseRun(game, 'lava');
      return;
    }
    if (tile.id === SPIKE) {
      loseRun(game, 'spike');
      return;
    }
    if (tile.id === FRUIT) {
      game.world.set(tile.x, tile.y, AIR);
      addEnergy(game.player, ENERGY.fruit);
      game.stats.fruit += 1;
      spawnParticles(game.effects, tile.x + 0.5, tile.y + 0.4, '#74e3ff', 14, { speed: 3.4, gravity: -2, life: 0.8 });
      spawnFloater(game.effects, '+ENERGY', tile.x + 0.5, tile.y - 0.2, '#8cecff');
      game.sound('fruit');
    }
    const def = BLOCKS[tile.id];
    if (def?.decor && game.decorCooldown <= 0) {
      spawnDecorRustle(game.effects, tile.x + 0.5, tile.y + 0.6, def.palette);
      game.decorCooldown = 0.35;
    }
  }
}

/** A single banner the first time the robot drops into the crystal cavern band. */
function checkDeepCavern(game) {
  if (game.deepSeen) return;
  const cavernTop = game.world.height - CAVERN.topFromBottom;
  if (game.player.y + game.player.height / 2 < cavernTop) return;
  game.deepSeen = true;
  game.message = {
    text: 'CRYSTAL CAVERN',
    sub: 'The walls glitter down here — three glow gems are buried in the deep',
    life: 5,
  };
  game.sound('rare');
}

function checkGoal(game) {
  if (!game.portalOpen) return;
  const p = game.portal;
  if (!p) return;
  const rect = { x: p.x - p.width / 2, y: p.y, width: p.width, height: p.height };
  if (rectOverlap(game.player, rect)) winRun(game);
}

function openPortal(game) {
  game.portalOpen = true;
  game.portalPulse = 0;
  const d = game.worldData;
  game.portal = { ...d.portal, width: 2.1, height: 3.1 };
  spawnPortalBurst(game.effects, d.portal.x, d.portal.y + 1.5);
  game.sound('portal');
  game.shake = 0.8;
  game.message = { text: 'PORTAL AWAKE', sub: 'All twelve gems found — return to the surface', life: 6 };
}

function winRun(game) {
  if (game.mode !== MODE_PLAY) return;
  game.mode = MODE_WON;
  game.timeBonus = Math.max(0, Math.round((SCORE.timeBase - game.time) * SCORE.timeRate));
  game.score = game.gems * SCORE.perGem + game.timeBonus;
  game.sound('win');
  spawnParticles(game.effects, game.player.x + 0.5, game.player.y + 0.8, '#fff7c2', 50, { speed: 7, gravity: 0, life: 1.6 });
}

function loseRun(game, reason) {
  if (game.mode !== MODE_PLAY) return;
  game.mode = MODE_LOST;
  game.reason = reason;
  game.timeBonus = 0;
  game.score = game.gems * SCORE.perGem;
  game.sound('lose');
  game.shake = 1;
  const p = game.player;
  spawnParticles(
    game.effects,
    p.x + p.width / 2,
    p.y + p.height / 2,
    reason === 'lava' ? '#ff8a32' : '#b9a4e8',
    32,
    { speed: 6, gravity: reason === 'lava' ? -4 : 14, life: 1.2, size: 0.18 },
  );
}

export const LOSS_TEXT = {
  lava: {
    title: 'MELTED DOWN',
    line: 'The lava pools at the bottom of the world caught you.',
    hint: 'Watch the glow before you dig straight down.',
  },
  spike: {
    title: 'VOID-PIERCED',
    line: 'A spike on the inverted island found your suit.',
    hint: 'Jump (Space) to drop away from the ceiling and clear the spikes.',
  },
};

export { packCount };
