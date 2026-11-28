// The rules of a run: one world, one miner, twelve gems, a gravity direction, an energy cell, a
// six-slot pack, and a portal that wakes when the last gem comes out of the ground. Rendering and
// input live elsewhere; this file only decides what is true.
//
// Two threads run through it. The vertical journey: dig down through tunnels and caverns, then flip
// and climb to the inverted island. The flip economy: each flip costs a third of the cell, and blue
// fruit found underground buys it back.
import {
  AIR,
  BLOCKS,
  CAVERN,
  DAY_LENGTH,
  DIRT,
  ENERGY,
  FRUIT,
  GEM_TOTAL,
  HOTBAR,
  LAVA,
  PLAYER,
  RARE,
  SCORE,
  SPIKE,
  STONE,
  TILE,
  VIEW,
  WORLD,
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
import { createWeather, resetWeather, updateWeather } from './weather.js';
import { craftBySlot, createCrafting, resetCrafting, toggleCrafting } from './crafting.js';
import { createMobs, updateMobs } from './mobs.js';
import { createExploration, resetExploration, revealAround } from './minimap.js';
import { createToasts, milestone, resetToasts, updateToasts } from './toasts.js';
import { createQuests, resetQuests } from './quests.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

const STARTING_PACK = { [DIRT]: 12, [STONE]: 8 };

/** Where the camera wants the player's chest to sit vertically, per gravity. */
const CAMERA_BIAS = { down: 0.52, up: 0.29 };
const CAMERA_LEAD = 1.35;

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
    aim: { tileX: -1, tileY: -1, id: AIR, inReach: false, canMine: false, canPlace: false },
    mining: { tileX: -1, tileY: -1, progress: 0 },
    portal: null,
    portalOpen: false,
    portalPulse: 0,
    message: { text: '', sub: '', life: 0 },
    score: 0,
    timeBonus: 0,
    reason: '',
    stats: { mined: 0, placed: 0, flips: 0, fruit: 0, deepGems: 0, crafted: 0, bites: 0, burns: 0 },
    sound: () => {},
    muted: false,
    flipLock: 0,
    flipFlash: 0,
    titleTime: 0,
    lastStep: 0,
    decorCooldown: 0,
    deepSeen: false,
    // Extension systems. Each owns its own state; game.js only carries the references.
    weather: createWeather(seed, WORLD.width),
    crafting: createCrafting(),
    mobs: null,
    exploration: createExploration(WORLD.width, WORLD.height),
    toasts: createToasts(),
    quests: createQuests(),
    // The lens pass (vignette + grain) is on by default; V flips it in main.js.
    fxOverlay: true,
    milestones: {},
    weatherSeen: false,
  };
  newWorld(game, seed);
  return game;
}

/** Rebuild the world and every per-run counter. The current screen is left to the caller. */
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
  game.portalOpen = false;
  game.portalPulse = 0;
  game.portal = { ...data.portal, width: 2.1, height: 3.1 };
  game.mining = { tileX: -1, tileY: -1, progress: 0 };
  game.score = 0;
  game.timeBonus = 0;
  game.reason = '';
  game.flipLock = 0;
  game.flipFlash = 0;
  game.    stats = { mined: 0, placed: 0, flips: 0, fruit: 0, deepGems: 0, crafted: 0, bites: 0, burns: 0 };
  game.message = { text: '', sub: '', life: 0 };
  game.aim = { tileX: -1, tileY: -1, id: AIR, inReach: false, canMine: false, canPlace: false };
  game.decorCooldown = 0;
  game.deepSeen = false;
  game.lastStep = 0;

  // Rebuild the extension state against the new grid. Weather keeps its object (its snow array is
  // the same width) and is simply reset; the rest are cheap to recreate.
  if (game.weather) resetWeather(game.weather, seed);
  else game.weather = createWeather(seed, WORLD.width);
  if (game.crafting) resetCrafting(game.crafting);
  else game.crafting = createCrafting();
  if (game.exploration) resetExploration(game.exploration);
  else game.exploration = createExploration(WORLD.width, WORLD.height);
  if (game.toasts) resetToasts(game.toasts);
  else game.toasts = createToasts();
  if (game.quests) resetQuests(game.quests);
  else game.quests = createQuests();
  game.mobs = createMobs(game);
  game.milestones = {};
  game.weatherSeen = false;
  snapCamera(game);
}

export function selectedBlock(game) {
  return HOTBAR[game.hotbarIndex];
}

export function packCount(game) {
  return game.inventory[HOTBAR[game.hotbarIndex]] ?? 0;
}

function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

function cameraTarget(game, leadX = 0) {
  const p = game.player;
  const bias = p.gravityDir === -1 ? CAMERA_BIAS.up : CAMERA_BIAS.down;
  return {
    x: clamp((p.x + p.width / 2) * TILE - VIEW.width / 2 + leadX, 0, game.world.width * TILE - VIEW.width),
    y: clamp((p.y + p.height / 2) * TILE - VIEW.height * bias, 0, game.world.height * TILE - VIEW.height),
  };
}

/** Jump the camera straight to the robot, used on a new world and on a staged scene. */
export function snapCamera(game) {
  const target = cameraTarget(game);
  game.camera.x = target.x;
  game.camera.y = target.y;
}

/**
 * Frame-rate independent damping. A plain `+= (target - x) * dt * k` changes feel with the frame
 * rate; `1 - e^(-k dt)` does not. The horizontal follow leads the body slightly in the direction it
 * is running, so a sprint shows more of what is ahead.
 */
function followCamera(game, dt) {
  const p = game.player;
  const lead = Math.max(-160, Math.min(160, p.vx * TILE * 0.33));
  const target = cameraTarget(game, lead);
  const kx = p.onGround ? 6.5 : 5;
  const ky = 7.5;
  game.camera.x += (target.x - game.camera.x) * (1 - Math.exp(-kx * dt));
  game.camera.y += (target.y - game.camera.y) * (1 - Math.exp(-ky * dt));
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

/** The sky keeps moving behind the title and the end screens. */
export function tickAmbient(game, dt) {
  game.titleTime += dt;
  game.dayTime = (game.dayTime + dt / DAY_LENGTH) % 1;
  game.portalPulse += dt;
  if (game.mode !== MODE_TITLE) return;
  // A slow drift across the spawn shelf, so the title's background is a real part of the world.
  const spanX = Math.max(0, game.world.width * TILE - VIEW.width);
  const spanY = Math.max(0, game.world.height * TILE - VIEW.height);
  const t = game.titleTime * 0.045;
  const baseX = game.player.x * TILE - VIEW.width / 2;
  const baseY = game.player.y * TILE - VIEW.height * 0.52;
  const targetX = clamp(baseX + Math.sin(t) * 220, 0, spanX);
  const targetY = clamp(baseY + Math.sin(t * 0.6) * 40, 0, spanY);
  game.camera.x += (targetX - game.camera.x) * Math.min(1, dt * 1.7);
  game.camera.y += (targetY - game.camera.y) * Math.min(1, dt * 1.7);
}

export function updateGame(game, dt, input) {
  // The sky turns over in every mode, including the title: the cover is a real world, so its weather
  // is real too.
  if (game.weather) updateWeather(game.weather, game, game.mode === MODE_PLAY ? dt : dt * 0.6);

  if (game.mode !== MODE_PLAY) {
    tickAmbient(game, dt);
    updateEffects(game.effects, dt * 0.5);
    updateToasts(game, dt);
    return;
  }

  // A run pauses while the bench is open. Numbers pick a recipe, C or Escape closes it, and the
  // world holds still so nothing can bite while the robot reads.
  if (game.crafting.open) {
    if (input.craftPressed) toggleCrafting(game);
    else if (input.pausePressed) game.crafting.open = false;
    else if (input.slot >= 0) craftBySlot(game, input.slot);
    updateToasts(game, dt);
    updateEffects(game.effects, dt * 0.35);
    return;
  }
  if (input.craftPressed) {
    toggleCrafting(game);
    return;
  }

  game.time += dt;
  game.dayTime = (game.dayTime + dt / DAY_LENGTH) % 1;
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

  followCamera(game, dt);

  updateAim(game, input.mouse);
  updateMining(game, dt, input.mineHeld);
  if (input.placePressed) tryPlace(game);
  checkTouchables(game);
  updateMobs(game, dt);
  checkDeepCavern(game);
  checkWeatherShift(game);
  checkGoal(game);
  updateEffects(game.effects, dt);
  updateToasts(game, dt);
  const body = game.player;
  revealAround(game, Math.floor(body.x + body.width / 2), Math.floor(body.y + body.height / 2));

  if (game.message.life > 0) game.message.life = Math.max(0, game.message.life - dt);
}

/** Physics events become dust, a shake and a sound. */
function reactToMotion(game, motion) {
  const p = game.player;
  if (motion.landed) {
    const strength = Math.min(1, Math.abs(p.vy) / 14 + 0.3);
    const footY = p.gravityDir > 0 ? p.y + p.height : p.y;
    spawnLandingDust(game.effects, p.x + p.width / 2, footY, p.gravityDir, strength);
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
  const tileX = Math.floor((mouse.x + game.camera.x) / TILE);
  const tileY = Math.floor((mouse.y + game.camera.y) / TILE);
  const p = game.player;
  const distance = Math.hypot(tileX + 0.5 - (p.x + p.width / 2), tileY + 0.5 - (p.y + p.height / 2));
  const inReach = distance <= PLAYER.reach;
  const id = game.world.get(tileX, tileY);
  const cell = { x: tileX + 0.06, y: tileY + 0.06, width: 0.88, height: 0.88 };
  const open = id === AIR || Boolean(BLOCKS[id]?.decor);
  game.aim = {
    tileX,
    tileY,
    id,
    inReach,
    distance,
    canMine: inReach && game.world.mineable(tileX, tileY),
    canPlace: inReach && open && packCount(game) > 0 && !rectOverlap(game.player, cell),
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
  // Hardness is seconds at full effort, so stone really does hold out longer than dirt.
  const hardness = Math.max(0.08, BLOCKS[aim.id]?.hardness ?? 0.4);
  game.mining.progress += dt / hardness;
  game.player.mineSwing = 1;
  if (game.mining.progress >= 1) {
    breakBlock(game, aim.tileX, aim.tileY);
    game.mining.progress = 0;
    game.mining.tileX = -1;
    game.mining.tileY = -1;
  }
}

function breakBlock(game, tx, ty) {
  if (!game.world.mineable(tx, ty)) return;
  const id = game.world.get(tx, ty);
  const def = BLOCKS[id];
  game.world.mine(tx, ty);
  game.stats.mined += 1;
  spawnBlockChips(game.effects, tx, ty, def.palette, id === RARE ? 16 : 9);

  if (def.gem) {
    game.gems += 1;
    if (id === RARE) game.rareGems += 1;
    if (game.worldData.gems.some((gem) => !gem.rare && gem.deep && gem.x === tx && gem.y === ty)) {
      game.stats.deepGems += 1;
    }
    const rare = id === RARE;
    if (game.gems === 1) milestone(game, 'firstGem', 'FIRST LIGHT', 'a glow gem mined — press F to flip gravity', 'gem');
    if (game.gems >= GEM_TOTAL) milestone(game, 'allGems', 'ALL TWELVE', 'every glow gem is out of the ground', 'gem');
    spawnGemGlitter(game.effects, tx + 0.5, ty + 0.5, rare);
    spawnFloater(game.effects, rare ? '+1 VOID GEM' : '+1 GLOW GEM', tx + 0.5, ty - 0.1, rare ? '#ffb9ff' : '#9bffff');
    game.sound(rare ? 'rare' : 'gem');
    game.shake = Math.max(game.shake, 0.18);
    if (game.gems >= GEM_TOTAL && !game.portalOpen) openPortal(game);
    else if (game.gems === 1) game.message = { text: 'FLIP UNLOCKED', sub: 'Press F — you will fall upward', life: 4.5 };
    return;
  }

  const drop = def.drop ?? id;
  if (HOTBAR.includes(drop)) {
    game.inventory[drop] = (game.inventory[drop] ?? 0) + 1;
    spawnFloater(game.effects, `+1 ${def.name}`, tx + 0.5, ty - 0.1, '#ffe9b0');
  }
  game.sound('break');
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
  spawnBlockChips(game.effects, aim.tileX, aim.tileY, BLOCKS[id].palette, 5);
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
  const p = game.player;
  energySpent(p, ENERGY.flipCost);
  flipPlayer(p);
  game.stats.flips += 1;
  game.shake = 0.7;
  game.flipLock = 0.28;
  game.flipFlash = 1;
  spawnFlipSparks(game.effects, p.x + p.width / 2, p.y + p.height / 2, p.gravityDir);
  game.sound('flip');
  const up = p.gravityDir === -1;
  game.message = {
    text: up ? 'FALLING UP' : 'FALLING DOWN',
    sub: up ? 'Land on the ceiling — jump (Space) to drop away' : 'Back to the floor',
    life: 2.2,
  };
  milestone(game, 'firstFlip', 'UPSIDE DOWN', 'the ceiling is a floor now', 'flip');
}

function checkTouchables(game) {
  for (const tile of bodyTiles(game.world, game.player, 0.1)) {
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

/** A toast whenever the sky turns over, so a change of weather is never a mystery. */
function checkWeatherShift(game) {
  const weather = game.weather;
  if (!weather) return;
  if (game.announcedWeather === weather.kind) return;
  game.announcedWeather = weather.kind;
  if (weather.kind === 'rain') {
    pushWeatherNote(game, 'RAIN', 'the caves are dry — the surface is not');
  } else if (weather.kind === 'snow') {
    pushWeatherNote(game, 'SNOWFALL', 'snow is settling on the turf');
  } else {
    pushWeatherNote(game, 'SKIES CLEAR', 'the world dries out');
  }
}

function pushWeatherNote(game, title, sub) {
  game.message = { text: title, sub, life: 3.4 };
  game.sound('weather');
}

/** One banner the first time the robot reaches the deep crystal band. */
function checkDeepCavern(game) {
  if (game.deepSeen) return;
  const top = game.world.height - CAVERN.topFromBottom;
  if (game.player.y + game.player.height / 2 < top) return;
  game.deepSeen = true;
  game.message = {
    text: 'CRYSTAL CAVERN',
    sub: 'The walls glitter down here — three glow gems are buried in the deep',
    life: 5,
  };
  game.sound('rare');
}

function checkGoal(game) {
  if (!game.portalOpen || !game.portal) return;
  const p = game.portal;
  const mouth = { x: p.x - p.width / 2, y: p.y, width: p.width, height: p.height };
  if (rectOverlap(game.player, mouth)) winRun(game);
}

function openPortal(game) {
  game.portalOpen = true;
  game.portalPulse = 0;
  const data = game.worldData;
  game.portal = { ...data.portal, width: 2.1, height: 3.1 };
  spawnPortalBurst(game.effects, data.portal.x, data.portal.y + 1.5);
  game.sound('portal');
  milestone(game, 'portal', 'PORTAL AWAKE', 'all twelve gems — get back to the surface', 'win');
  game.shake = 0.8;
  game.message = { text: 'PORTAL AWAKE', sub: 'All twelve gems found — return to the surface', life: 6 };
}

function winRun(game) {
  if (game.mode !== MODE_PLAY) return;
  game.mode = MODE_WON;
  milestone(game, 'won', 'PORTAL REACHED', 'the run is over — the island let you leave', 'win');
  game.timeBonus = Math.max(0, Math.round((SCORE.timeBase - game.time) * SCORE.timeRate));
  game.score = game.gems * SCORE.perGem + game.timeBonus;
  game.sound('win');
  const p = game.player;
  spawnParticles(game.effects, p.x + 0.5, p.y + 0.8, '#fff7c2', 50, { speed: 7, gravity: 0, life: 1.6 });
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
  spawnParticles(game.effects, p.x + p.width / 2, p.y + p.height / 2, reason === 'lava' ? '#ff8a32' : '#b9a4e8', 32, {
    speed: 6,
    gravity: reason === 'lava' ? -4 : 14,
    life: 1.2,
    size: 0.18,
  });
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
