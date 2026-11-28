import { PLAYER } from './config.js';

export function blocked(world, x, y, w, h) {
  const x0 = Math.floor(x);
  const x1 = Math.floor(x + w - 1e-4);
  const y0 = Math.floor(y);
  const y1 = Math.floor(y + h - 1e-4);
  for (let cy = y0; cy <= y1; cy += 1)
    for (let cx = x0; cx <= x1; cx += 1)
      if (world.solid(cx, cy)) return true;
  return false;
}

export function updateBody(body, world, dt, move, jump, gravitySign) {
  const gSign = gravitySign >= 0 ? 1 : -1;
  body.vx = move * PLAYER.speed;
  if (move !== 0) body.facing = move;

  // virtual vertical coordinate so gravity always points "down"
  let yv = gSign > 0 ? body.y : -(body.y + PLAYER.height);
  let vyv = gSign > 0 ? body.vy : -body.vy;

  const wasOnGround = body.onGround;
  if (jump && wasOnGround) vyv = -PLAYER.jump;
  // variable jump height
  if (!jump && vyv < 0) vyv *= 0.82;

  vyv = Math.min(Math.max(vyv + PLAYER.gravity * dt, -40), 40);

  // horizontal
  const nx = body.x + body.vx * dt;
  if (!blocked(world, nx, body.y, PLAYER.width, PLAYER.height)) body.x = nx;
  else body.vx = 0;

  // vertical in virtual coords
  const nyv = yv + vyv * dt;
  let ny = gSign > 0 ? nyv : -(nyv + PLAYER.height);
  body.onGround = false;
  if (!blocked(world, body.x, ny, PLAYER.width, PLAYER.height)) {
    yv = nyv;
  } else {
    if (vyv > 0) {
      // falling in virtual (toward ground)
      yv = Math.floor(nyv + PLAYER.height) - PLAYER.height - 0.001;
      body.onGround = true;
    } else {
      yv = Math.ceil(nyv);
    }
    vyv = 0;
  }
  body.y = gSign > 0 ? yv : -(yv + PLAYER.height);
  body.vy = gSign > 0 ? vyv : -vyv;

  // unstick
  if (blocked(world, body.x, body.y, PLAYER.width, PLAYER.height)) {
    body.y += gSign > 0 ? -1 : 1;
  }
  body.x = Math.max(0, Math.min(world.width - PLAYER.width, body.x));
  body.y = Math.max(0, Math.min(world.height - PLAYER.height, body.y));

  const fx = Math.floor(body.x + PLAYER.width / 2);
  const fy = Math.floor(body.y + (gSign > 0 ? PLAYER.height - 0.2 : 0.2));
  const below = world.get(fx, fy);
  const hitLava = below === 10; // LAVA
  const hitSpike = below === 13; // VOID_SPIKE
  return { hitLava, hitSpike };
}
