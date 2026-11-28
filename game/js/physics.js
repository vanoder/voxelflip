// Axis-separated AABB physics in tile space. The same body works in both directions: gravityDir +1
// pulls it down and lands it on tile tops, gravityDir -1 pulls it up, lands it on tile undersides,
// and "jump" always means away from the surface the body is standing on.
//
// Only the tile grid is consulted; nothing here knows what the blocks look like. moveBody is a
// pure-ish simulation step: give it a body and a frame of input, get back the events (jump, landing,
// wall bump) that the presentation layer may want to turn into sound, dust or a screen shake.
import { PLAYER } from './config.js';

const EPS = 0.0001;

export function rectOverlap(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function pointInRect(px, py, rect) {
  return px >= rect.x && px < rect.x + rect.width && py >= rect.y && py < rect.y + rect.height;
}

export function overlapsSolid(world, body) {
  const x0 = Math.floor(body.x + EPS);
  const x1 = Math.floor(body.x + body.width - EPS);
  const y0 = Math.floor(body.y + EPS);
  const y1 = Math.floor(body.y + body.height - EPS);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (world.solid(x, y)) return true;
    }
  }
  return false;
}

/** Tiles the body's inset rectangle touches, used for lava, spikes, fruit and reach checks. */
export function bodyTiles(world, body, inset = 0.08) {
  const tiles = [];
  const x0 = Math.floor(body.x + inset);
  const x1 = Math.floor(body.x + body.width - inset);
  const y0 = Math.floor(body.y + inset);
  const y1 = Math.floor(body.y + body.height - inset);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) tiles.push({ x, y, id: world.get(x, y) });
  }
  return tiles;
}

export function createBody(x, y, width, height) {
  return {
    x,
    y,
    width,
    height,
    vx: 0,
    vy: 0,
    gravityDir: 1,
    onGround: false,
    coyote: 0,
    jumpBuffer: 0,
    jumpCut: false,
    walkPhase: 0,
    facing: 1,
    airTime: 0,
    squash: 0,
  };
}

/** True when a solid tile sits just past the body on the side gravity pulls toward. */
export function checkGround(world, body) {
  const dir = body.gravityDir;
  const probe = dir > 0 ? body.y + body.height + 0.07 : body.y - 0.07;
  const ty = Math.floor(probe);
  const x0 = Math.floor(body.x + 0.03);
  const x1 = Math.floor(body.x + body.width - 0.03);
  for (let x = x0; x <= x1; x += 1) if (world.solid(x, ty)) return true;
  return false;
}

function resolveX(world, body) {
  const x0 = Math.floor(body.x);
  const x1 = Math.floor(body.x + body.width - EPS);
  const y0 = Math.floor(body.y + 0.02);
  const y1 = Math.floor(body.y + body.height - 0.02);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!world.solid(x, y)) continue;
      if (body.vx > 0) body.x = x - body.width - EPS;
      else if (body.vx < 0) body.x = x + 1 + EPS;
      // Standing still and overlapping (a block grew into the body): leave by the shorter side.
      else body.x = body.x + body.width / 2 < x + 0.5 ? x - body.width - EPS : x + 1 + EPS;
      body.vx = 0;
      return true;
    }
  }
  return false;
}

function resolveY(world, body) {
  const x0 = Math.floor(body.x + 0.02);
  const x1 = Math.floor(body.x + body.width - 0.02);
  const y0 = Math.floor(body.y);
  const y1 = Math.floor(body.y + body.height - EPS);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!world.solid(x, y)) continue;
      if (body.vy > 0) body.y = y - body.height - EPS;
      else if (body.vy < 0) body.y = y + 1 + EPS;
      // Zero vertical speed means the world moved into the body, not the other way round: push
      // the body out the short way so a block placed against it never traps it.
      else body.y = body.y + body.height / 2 < y + 0.5 ? y - body.height - EPS : y + 1 + EPS;
      body.vy = 0;
      return;
    }
  }
}

/**
 * Advance a body by dt seconds under its current gravity direction. `input` supplies a horizontal
 * target (-1, 0, 1), whether jump is held, and an optional edge-triggered jump. Returns events:
 * `jumped` when the forgiveness windows lined up, `landed` with the impact speed on touchdown, and
 * `bumped` when a wall stopped horizontal movement.
 */
export function moveBody(world, body, dt, input) {
  const dir = body.gravityDir;
  const wasGrounded = body.onGround;
  let bumped = false;
  let jumped = false;

  // Horizontal: accelerate toward the target, or shed speed with friction when the stick is idle.
  const accel = PLAYER.accel * (body.onGround ? 1 : 0.7);
  if (input.move !== 0) {
    const targetVX = input.move * PLAYER.speed;
    body.vx += Math.sign(targetVX - body.vx) * Math.min(Math.abs(targetVX - body.vx), accel * dt);
    body.facing = input.move > 0 ? 1 : -1;
  } else {
    const drop = Math.min(Math.abs(body.vx), PLAYER.friction * dt * (body.onGround ? 1 : 0.35));
    body.vx -= Math.sign(body.vx) * drop;
  }
  body.vx = Math.max(-PLAYER.speed, Math.min(PLAYER.speed, body.vx));

  // Vertical: gravity always pulls along gravityDir, including on the ceiling.
  body.vy += PLAYER.gravity * dir * dt;
  body.vy = Math.max(-PLAYER.maxFall, Math.min(PLAYER.maxFall, body.vy));

  // Jump buffer + coyote time. The buffer is armed by player.js on the key edge and survives up to
  // 0.15 s, so a press just before touchdown still fires. Coyote keeps the ground test alive for
  // 0.1 s after walking off a ledge. Both are measured in real seconds, so they feel identical
  // whether the robot is standing on the floor or hanging under the island.
  if (body.jumpBuffer > 0 && body.coyote > 0) {
    body.vy = -PLAYER.jump * dir;
    body.coyote = 0;
    body.jumpBuffer = 0;
    body.onGround = false;
    body.jumpCut = true;
    body.squash = -0.5;
    jumped = true;
  }

  // Variable jump height, in both gravities: letting go while still rising toward the sky (or the
  // floor) cuts the arc once, so a tap is a small hop and a hold is a full jump.
  if (body.jumpCut && input.jumpHeld === false) {
    if (body.vy * dir < -2) body.vy *= 0.42;
    body.jumpCut = false;
  }
  if (body.onGround) body.jumpCut = false;

  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.x = Math.max(0, Math.min(world.width - body.width, body.x));
  body.y = Math.max(0, Math.min(world.height - body.height, body.y));

  bumped = resolveX(world, body);
  // A miner should walk over a single turf step instead of stopping dead against it. "Over" is
  // away from gravity, so the lift is downward when the robot is walking on the ceiling.
  if (bumped && body.onGround && input.move !== 0) {
    const savedY = body.y;
    const savedX = body.x;
    body.y -= body.gravityDir * 1.02;
    body.x += Math.sign(input.move) * 0.035;
    if (overlapsSolid(world, body)) {
      body.y = savedY;
      body.x = savedX;
    } else {
      body.onGround = false;
      body.vy = 0;
    }
  }
  resolveY(world, body);

  body.onGround = checkGround(world, body);
  // Coyote is refreshed only while truly grounded, and never refilled by the jump itself: a press
  // made in mid-air waits in the buffer for the landing rather than teleporting a second jump.
  body.coyote = body.onGround ? PLAYER.coyote : Math.max(0, body.coyote - dt);
  body.jumpBuffer = Math.max(0, body.jumpBuffer - dt);

  const landed = body.onGround && !wasGrounded;
  if (landed) body.squash = Math.min(1, Math.abs(body.vy) / PLAYER.maxFall + 0.25);
  body.airTime = body.onGround ? 0 : body.airTime + dt;
  body.squash -= Math.sign(body.squash) * Math.min(Math.abs(body.squash), dt * 4.5);

  body.walkPhase += Math.abs(body.vx) * dt * (body.onGround ? 1.6 : 0.4);
  return { jumped, landed, bumped };
}
