// The little robot miner: its body, its energy, its jump buffer, and the one move that is not
// ordinary platforming, flipping which way its boots point. Physics stays in physics.js; this file
// is the thin layer that turns intent into a body state and reports what happened this step.
import { ENERGY, PLAYER } from './config.js';
import { createBody, moveBody } from './physics.js';

export function createPlayer(spawn) {
  const body = createBody(spawn.x, spawn.y, PLAYER.width, PLAYER.height);
  body.energy = ENERGY.max;
  body.energyDelay = 0;
  body.flipCount = 0;
  body.mineSwing = 0;
  body.spawn = { x: spawn.x, y: spawn.y };
  body.landedThisStep = false;
  return body;
}

/**
 * Arm the jump buffer on the key edge, then let physics do the work. The buffer survives 0.15 s
 * (see PLAYER.jumpBuffer), so pressing jump a hair before touching the ceiling still launches.
 * Returns the event object from moveBody for the caller to turn into dust or sound.
 */
export function updatePlayer(world, player, dt, input) {
  if (input.jumpPressed) player.jumpBuffer = PLAYER.jumpBuffer;
  const events = moveBody(world, player, dt, { move: input.move, jumpHeld: input.jumpHeld });
  player.landedThisStep = events.landed;

  if (player.energyDelay > 0) player.energyDelay = Math.max(0, player.energyDelay - dt);
  else player.energy = Math.min(ENERGY.max, player.energy + ENERGY.regen * dt);

  player.mineSwing = Math.max(0, player.mineSwing - dt * 3.4);
  return events;
}

/** Toggle the pull of the world and give the body an immediate shove in the new direction. */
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
