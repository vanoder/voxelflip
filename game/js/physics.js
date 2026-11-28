// Axis-separated AABB physics against the tile grid. Nothing here knows what a block looks like:
// it asks world.solid(x, y) and reports what happened. The same code runs in both directions --
// gravityDir +1 lands the body on tile tops, -1 lands it on tile undersides -- and a jump is always
// away from whatever the boots are touching.
import { PLAYER } from './config.js';

const SKIN = 0.0001;

export function rectOverlap(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function pointInRect(px, py, rect) {
  return px >= rect.x && px < rect.x + rect.width && py >= rect.y && py < rect.y + rect.height;
}

/** Does the body's box (inset by a hair) cover any solid tile? */
export function overlapsSolid(world, body) {
  const x0 = Math.floor(body.x + SKIN);
  const x1 = Math.floor(body.x + body.width - SKIN);
  const y0 = Math.floor(body.y + SKIN);
  const y1 = Math.floor(body.y + body.height - SKIN);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) if (world.solid(x, y)) return true;
  }
  return false;
}

/** Every tile the body's inset box touches, for lava, spikes, fruit and scenery checks. */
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

/** A solid tile just past the body on the side gravity pulls toward. */
export function checkGround(world, body) {
  const dir = body.gravityDir;
  const probe = dir > 0 ? body.y + body.height + 0.07 : body.y - 0.07;
  const ty = Math.floor(probe);
  const x0 = Math.floor(body.x + 0.03);
  const x1 = Math.floor(body.x + body.width - 0.03);
  for (let x = x0; x <= x1; x += 1) if (world.solid(x, ty)) return true;
  return false;
}

/** Push the body out of the first solid tile it overlaps horizontally. */
function separateX(world, body) {
  const x0 = Math.floor(body.x);
  const x1 = Math.floor(body.x + body.width - SKIN);
  const y0 = Math.floor(body.y + 0.02);
  const y1 = Math.floor(body.y + body.height - 0.02);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!world.solid(x, y)) continue;
      if (body.vx > 0) body.x = x - body.width - SKIN;
      else if (body.vx < 0) body.x = x + 1 + SKIN;
      // No horizontal speed means a block appeared inside us; leave by the nearer edge.
      else body.x = body.x + body.width / 2 < x + 0.5 ? x - body.width - SKIN : x + 1 + SKIN;
      body.vx = 0;
      return true;
    }
  }
  return false;
}

/** Push the body out of the first solid tile it overlaps vertically. */
function separateY(world, body) {
  const x0 = Math.floor(body.x + 0.02);
  const x1 = Math.floor(body.x + body.width - 0.02);
  const y0 = Math.floor(body.y);
  const y1 = Math.floor(body.y + body.height - SKIN);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      if (!world.solid(x, y)) continue;
      if (body.vy > 0) body.y = y - body.height - SKIN;
      else if (body.vy < 0) body.y = y + 1 + SKIN;
      else body.y = body.y + body.height / 2 < y + 0.5 ? y - body.height - SKIN : y + 1 + SKIN;
      body.vy = 0;
      return;
    }
  }
}

/**
 * One simulation step for a body under its current gravity. `input` carries a horizontal intent
 * (-1, 0, 1) and whether jump is held; the jump edge itself is armed by player.js in jumpBuffer.
 * Returns the events the presentation layer may want to voice: jumped, landed, bumped.
 */
export function moveBody(world, body, dt, input) {
  const dir = body.gravityDir;
  const wasGrounded = body.onGround;
  let jumped = false;

  // --- horizontal: accelerate toward the target, else shed speed with friction ---------------
  const grip = body.onGround ? 1 : 0.7;
  if (input.move !== 0) {
    const target = input.move * PLAYER.speed;
    const delta = target - body.vx;
    body.vx += Math.sign(delta) * Math.min(Math.abs(delta), PLAYER.accel * grip * dt);
    body.facing = input.move > 0 ? 1 : -1;
  } else {
    const slowdown = Math.min(Math.abs(body.vx), PLAYER.friction * dt * grip);
    body.vx -= Math.sign(body.vx) * slowdown;
  }
  body.vx = Math.max(-PLAYER.speed, Math.min(PLAYER.speed, body.vx));

  // --- vertical: gravity never changes sign except when the player flips it ------------------
  // On a ladder most of the weight is held by the hands: gravity is cut to a quarter, the fall is
  // capped, and a held jump climbs away from the boots' surface. The same code works upside down,
  // because "up the ladder" is always opposite gravity, not always up the screen.
  const climbGravity = input.climb ? 0.24 : 1;
  body.vy += PLAYER.gravity * dir * dt * climbGravity;
  const fallCap = input.climb ? Math.min(PLAYER.maxFall, 4.4) : PLAYER.maxFall;
  body.vy = Math.max(-fallCap, Math.min(fallCap, body.vy));
  if (input.climb && input.jumpHeld && !input.climbTop) {
    body.vy = -dir * 5.6;
    body.onGround = false;
  }

  // Jump buffer (a press a hair early) meeting coyote time (a press a hair late). Both are in
  // real seconds and both are measured by gravityDir, so they behave the same on the ceiling.
  if (body.jumpBuffer > 0 && body.coyote > 0) {
    body.vy = -PLAYER.jump * dir;
    body.coyote = 0;
    body.jumpBuffer = 0;
    body.onGround = false;
    body.jumpCut = true;
    body.squash = -0.5;
    jumped = true;
  }

  // Variable height: releasing jump early cuts the arc once, in either gravity.
  if (body.jumpCut && input.jumpHeld === false) {
    if (body.vy * dir < -2) body.vy *= 0.42;
    body.jumpCut = false;
  }
  if (body.onGround) body.jumpCut = false;

  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.x = Math.max(0, Math.min(world.width - body.width, body.x));
  body.y = Math.max(0, Math.min(world.height - body.height, body.y));

  const bumped = separateX(world, body);

  // Step assist: a single turf tile should be walked over, not stopped against. "Over" is the
  // direction opposite gravity, which is upward on the floor and downward on the ceiling.
  if (bumped && body.onGround && input.move !== 0) {
    const keepX = body.x;
    const keepY = body.y;
    body.y -= body.gravityDir * 1.02;
    body.x += Math.sign(input.move) * 0.035;
    if (overlapsSolid(world, body)) {
      body.x = keepX;
      body.y = keepY;
    } else {
      body.onGround = false;
      body.vy = 0;
    }
  }

  separateY(world, body);

  body.onGround = checkGround(world, body);
  // Coyote only refills while genuinely grounded; a mid-air press waits in the buffer instead of
  // granting a second jump on landing.
  body.coyote = body.onGround ? PLAYER.coyote : Math.max(0, body.coyote - dt);
  body.jumpBuffer = Math.max(0, body.jumpBuffer - dt);

  const landed = body.onGround && !wasGrounded;
  if (landed) body.squash = Math.min(1, Math.abs(body.vy) / PLAYER.maxFall + 0.25);
  body.airTime = body.onGround ? 0 : body.airTime + dt;
  body.squash -= Math.sign(body.squash) * Math.min(Math.abs(body.squash), dt * 4.5);
  body.walkPhase += Math.abs(body.vx) * dt * (body.onGround ? 1.6 : 0.4);

  return { jumped, landed, bumped };
}
