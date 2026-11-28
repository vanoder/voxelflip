// The miner. Physics owns the body; this module owns intent and the suit: energy, the jump buffer
// edge, the pickaxe swing, and the one move that is not ordinary platforming -- flipping which way
// the boots point.
import { ENERGY, PLAYER } from './config.js';
import { createBody, moveBody } from './physics.js';

export function createPlayer(spawn) {
  const body = createBody(spawn.x, spawn.y, PLAYER.width, PLAYER.height);
  body.energy = ENERGY.max;
  body.energyDelay = 0;
  body.flipCount = 0;
  body.mineSwing = 0;
  body.spawn = { x: spawn.x, y: spawn.y };
  return body;
}

/** Does any tile the body overlaps carry the climb flag? */
function onLadder(world, body) {
  const x0 = Math.floor(body.x + 0.06);
  const x1 = Math.floor(body.x + body.width - 0.06);
  const y0 = Math.floor(body.y + 0.06);
  const y1 = Math.floor(body.y + body.height - 0.06);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (world.block(x, y)?.climb) return true;
    }
  }
  return false;
}

/** Turn keys into a step and hand back the physics events. */
export function updatePlayer(world, player, dt, input) {
  if (input.jumpPressed) player.jumpBuffer = PLAYER.jumpBuffer;
  player.onLadder = onLadder(world, player);
  const events = moveBody(world, player, dt, {
    move: input.move,
    jumpHeld: input.jumpHeld,
    climb: player.onLadder,
  });

  if (player.energyDelay > 0) player.energyDelay = Math.max(0, player.energyDelay - dt);
  else player.energy = Math.min(ENERGY.max, player.energy + ENERGY.regen * dt);

  player.mineSwing = Math.max(0, player.mineSwing - dt * 3.4);
  return events;
}

/**
 * Reverse gravity and kick the body immediately, so the flip is felt on the same frame as it is
 * heard. Every transient is cleared: the old surface is no longer a surface.
 */
export function flipPlayer(player) {
  player.gravityDir *= -1;
  player.vy = 4.4 * player.gravityDir;
  player.onGround = false;
  player.coyote = 0;
  player.jumpBuffer = 0;
  player.jumpCut = false;
  player.airTime = 0;
  player.squash = 0.6;
  player.flipCount += 1;
}

export function energySpent(player, amount) {
  player.energy = Math.max(0, player.energy - amount);
  player.energyDelay = ENERGY.regenDelay;
}

export function addEnergy(player, amount) {
  player.energy = Math.min(ENERGY.max, player.energy + amount);
  player.energyDelay = 0.35;
}
