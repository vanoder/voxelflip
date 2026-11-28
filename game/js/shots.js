// The four screenshot scenes behind ?shot=start|build|flip|win. Each one starts from the URL's seed,
// builds or carves real blocks through the game's own rules and leaves the camera where the frame
// should be. Nothing is painted by hand: the renderer draws whatever the simulation holds.
import {
  AIR, DIRT, GEM, GEM_LANTERN, GRASS, ICE, LADDER, LAVA, PORTAL, STONE, STEP, TILE, TORCH, VIEW,
  VOID_SPIKE, WOOD,
} from './config.js';
import { MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

function stepFor(game, seconds, controls = {}) {
  const base = {
    move: 0, jump: false, up: false, down: false, flip: false, slot: -1, mine: false, place: false,
    mouse: { x: VIEW.width / 2, y: VIEW.height / 2 },
  };
  for (let t = 0; t < seconds; t += STEP) game.step(STEP, { ...base, ...controls });
}

function clearRect(game, x0, y0, w, h) {
  for (let y = y0; y < y0 + h; y += 1)
    for (let x = x0; x < x0 + w; x += 1)
      if (game.world.get(x, y) !== PORTAL) game.world.set(x, y, AIR);
}

function put(game, x, y, id) { game.world.set(x, y, id); }

function lookAt(game, px, py, screenX = VIEW.width / 2, screenY = VIEW.height / 2) {
  game.camera.x = Math.max(0, Math.min(game.world.width * TILE - VIEW.width, px * TILE - screenX));
  game.camera.y = Math.max(-60, Math.min(game.world.height * TILE - VIEW.height, py * TILE - screenY));
}

function reveal(game, x, y, r = 22) {
  game.minimap.revealAround(game.world, Math.floor(x), Math.floor(y), r);
}

/** A lit cave camp with a lava channel bridged by wood: the "build" frame. */
function buildRoom(game) {
  const rx = 50;
  const ry = 46;
  clearRect(game, rx, ry, 32, 11);
  for (let x = rx; x < rx + 32; x += 1) {
    put(game, x, ry + 10, STONE);
    put(game, x, ry + 11, STONE);
    if (x < rx + 9 || x > rx + 21) put(game, x, ry + 9, STONE);
  }
  // lava channel under a wooden bridge
  for (let x = rx + 9; x <= rx + 21; x += 1) {
    put(game, x, ry + 10, LAVA);
    put(game, x, ry + 11, LAVA);
  }
  for (let x = rx + 8; x <= rx + 22; x += 1) put(game, x, ry + 8, x % 3 === 0 ? STONE : WOOD);
  // support posts
  for (let y = ry; y < ry + 9; y += 1) {
    put(game, rx + 4, y, WOOD);
    put(game, rx + 26, y, WOOD);
  }
  // a ladder to the level above, with an opening cut in the roof
  for (let y = ry - 4; y < ry + 9; y += 1) {
    put(game, rx + 28, y, LADDER);
    put(game, rx + 29, y, AIR);
  }
  // lights
  put(game, rx + 5, ry + 3, TORCH);
  put(game, rx + 25, ry + 3, TORCH);
  put(game, rx + 7, ry + 6, TORCH);
  put(game, rx + 20, ry + 6, GEM_LANTERN);
  put(game, rx + 15, ry + 7, GEM_LANTERN);
  // built ice shelf and a wood platform on the near wall
  put(game, rx + 2, ry + 9, ICE);
  put(game, rx + 3, ry + 8, ICE);
  put(game, rx + 4, ry + 7, ICE);
  put(game, rx + 30, ry + 9, WOOD);
  put(game, rx + 31, ry + 8, WOOD);
  put(game, rx + 31, ry + 7, WOOD);
  // gems left in the wall and a copper ore seam
  put(game, rx + 1, ry + 2, GEM);
  put(game, rx + 24, ry + 1, GEM);
  put(game, rx + 2, ry + 5, 16);
  put(game, rx + 23, ry + 4, 16);
  put(game, rx + 1, ry + 7, 16);

  const b = game.player.body;
  b.x = rx + 13 + 0.14;
  b.y = ry + 6.4;
  b.vx = 0; b.vy = 0; b.gravitySign = 1; b.facing = 1;

  game.run.slot = 4;
  game.run.gemsMined = 5;
  game.run.inv[GEM] = 2;
  game.run.inv[LADDER] = 6;
  game.run.inv[TORCH] = 4;
  game.run.inv[GEM_LANTERN] = 1;
  game.run.inv[STONE] = 16;
  game.run.inv[WOOD] = 8;
  game.run.inv[ICE] = 3;
  game.run.energy = 74;
  game.run.maxDepth = 27;
  game.run.time = 134;
  game.run.dug = 88;
  game.run.placed = 21;
  game.run.message = 'Torch placed — the cave lights up';
  game.run.messageTime = 5;
  game.env.worldTime = 0.47;

  stepFor(game, 0.5, {});
  lookAt(game, rx + 15.5, ry + 4, 640, 400);
  stepFor(game, 0.2, {});
  reveal(game, rx + 15, ry + 5, 20);
  game.particles.burst((rx + 16.5) * TILE, (ry + 7.5) * TILE, '#ffcf6b', 8, { gravity: -2, glow: true, life: 1.4 });
  game.toasts.clear();
  game.toasts.push('Camp lit', 'Torches, a ladder and a lantern bridge the lava.', '#ffb04a');
  game.toasts.update(0.5);
}

/** The miner hanging from the island's underside, upside down over the sky. */
function flipScene(game) {
  const world = game.world;
  let chosen = world.islandCx;
  for (let d = 0; d < 24; d += 1) {
    const x = world.islandCx + (d % 2 === 0 ? d / 2 : -(d + 1) / 2) - 8;
    let underside = -1;
    for (let y = 0; y < 20; y += 1) if (world.solid(x, y)) underside = y;
    if (underside < 3) continue;
    if (![GRASS, DIRT, STONE, WOOD].includes(world.get(x, underside))) continue;
    let clear = true;
    for (let y = underside + 1; y <= underside + 4; y += 1) {
      if (world.get(x, y) !== AIR) clear = false;
      if (world.get(x + 1, y) !== AIR) clear = false;
      if (world.get(x - 1, y) === VOID_SPIKE) clear = false;
      if (world.get(x + 2, y) === VOID_SPIKE) clear = false;
    }
    if (clear) { chosen = x; break; }
  }
  let ceiling = 0;
  for (let y = 0; y < 18; y += 1) if (world.solid(chosen, y)) ceiling = y;

  const b = game.player.body;
  b.x = chosen + 0.14;
  b.y = ceiling + 1.03;
  b.vx = 0; b.vy = 0; b.gravitySign = -1; b.facing = 1;

  game.run.energy = 66;
  game.run.gemsMined = 9;
  game.run.inv[GEM] = 4;
  game.run.inv[GEM_LANTERN] = 1;
  game.run.inv[TORCH] = 6;
  game.run.flips = 2;
  game.run.maxDepth = 44;
  game.run.time = 236;
  game.run.dug = 164;
  game.run.placed = 33;
  game.run.slot = 6;
  game.run.message = 'Gravity flipped — the island is floor now';
  game.run.messageTime = 8;
  game.env.worldTime = 0.36;
  game.flipFx = 1;

  // a small camp fixed to the island's underside: torch, lantern and a store of wood
  put(game, chosen + 2, ceiling + 1, TORCH);
  put(game, chosen + 6, ceiling + 1, GEM_LANTERN);
  put(game, chosen - 2, ceiling, STONE);

  stepFor(game, 0.4, {});
  // pin the body to the ceiling after physics settles, so the shot never drifts a tile
  b.y = ceiling + 1.0;
  b.vy = 0;
  lookAt(game, chosen + 0.4, ceiling + 2.2, 420, 380);
  game.lighting.update(0.1);
  reveal(game, chosen, ceiling + 2, 24);
  for (let i = 0; i < 24; i += 1) {
    game.particles.spawn((chosen + 0.5) * TILE, (ceiling + 2.2) * TILE, i % 3 === 0 ? '#ffffff' : '#7df3ff', 1, {
      spread: 11, gravity: 5, life: 1.1, glow: true, size: 2 + Math.random() * 3,
    });
  }
  game.toasts.clear();
  game.toasts.push('Upside Down', 'The ceiling is your floor for 66 energy.', '#c07bff');
  game.toasts.update(0.5);
}

/** Twelve gems at the awake portal: the win card over the island. */
function winScene(game) {
  const world = game.world;
  const [px, py] = world.portalPos;
  const b = game.player.body;
  b.x = px + 1.3;
  b.y = py - 0.1;
  b.gravitySign = -1;
  b.vx = 0; b.vy = 0;

  game.run.gemsMined = 12;
  game.run.portalOpen = true;
  game.run.inv[GEM] = 12;
  game.run.energy = 84;
  game.run.flips = 6;
  game.run.maxDepth = 61;
  game.run.time = 412;
  game.run.dug = 238;
  game.run.placed = 47;
  game.run.mode = MODE_WON;
  game.env.worldTime = 0.7;

  lookAt(game, px + 0.5, py + 1, 640, 168);
  for (let i = 0; i < 34; i += 1) {
    game.particles.spawn((px + 0.5) * TILE, (py + 0.5) * TILE, i % 2 ? '#d8b6ff' : '#7df3ff', 1, {
      spread: 8, gravity: -2, life: 2.4, glow: true, size: 2 + Math.random() * 4,
    });
  }
  game.toasts.clear();
}

/**
 * Stage the named scene on `game` and return the best time the screen shows (0 for the title).
 * Unknown names stage the title.
 */
export function stageShot(name, game) {
  const seed = game.seed ?? 7;
  game.reset(seed);
  if (name === 'build') {
    game.run.mode = MODE_PLAY;
    buildRoom(game);
    return 0;
  }
  if (name === 'flip') {
    game.run.mode = MODE_PLAY;
    flipScene(game);
    return 0;
  }
  if (name === 'win') {
    game.run.mode = MODE_PLAY;
    winScene(game);
    return 0;
  }
  // title: the ground and trees with the island's spikes hanging into the top of the frame
  game.run.mode = MODE_TITLE;
  game.env.worldTime = 0.4;
  game.camera.x = Math.round(game.world.width * 0.2) * TILE - VIEW.width / 2;
  game.camera.y = 300;
  stepFor(game, 0.4, {});
  game.camera.x = Math.round(game.world.width * 0.2) * TILE - VIEW.width / 2;
  game.camera.y = 300;
  game.toasts.clear();
  return 0;
}
