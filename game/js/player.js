import { PLAYER } from './config.js';
import { updateBody } from './physics.js';

export function createPlayer(world) {
  const body = { x: 0, y: 0, vx: 0, vy: 0, onGround: false, facing: 1, gravitySign: 1 };
  function spawn(x, gravitySign = 1) {
    body.gravitySign = gravitySign;
    body.x = x + 0.5 - PLAYER.width / 2;
    body.y = gravitySign > 0 ? world.topAt(x) - PLAYER.height - 0.01 : 4;
    body.vx = 0; body.vy = 0; body.onGround = false; body.facing = 1;
  }
  function update(dt, move, jump, gravitySign) {
    body.gravitySign = gravitySign;
    return updateBody(body, world, dt, move, jump, gravitySign);
  }
  function reaches(cx, cy) {
    const mx = body.x + PLAYER.width / 2;
    const my = body.y + PLAYER.height / 2;
    return Math.hypot(cx + 0.5 - mx, cy + 0.5 - my) <= PLAYER.reach;
  }
  function overlaps(cx, cy) {
    return cx + 1 > body.x && cx < body.x + PLAYER.width && cy + 1 > body.y && cy < body.y + PLAYER.height;
  }
  return { body, spawn, update, reaches, overlaps };
}
