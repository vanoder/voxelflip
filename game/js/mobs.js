// Cave fauna. Two species, both hazards rather than enemies: a bite does not end the run, it takes
// the energy the flip needs, which is a far more interesting thing to lose halfway up a shaft.
//
//   bat       — a small flapper that hangs in the dark of a cave, wakes when the robot comes close
//               and dives at it. Touching one drains energy and shoves the robot off its line.
//   magmacrab — a slow armoured thing that lives in the magma band. It cannot move, but every few
//               seconds it lobs a short arc of fire at anything in front of it.
//
// Spawns are chosen once, at world build time, from the tile grid itself: a bat needs a cave pocket
// with room to flutter, a crab needs a ledge above the magma. That keeps every seed's fauna inside
// its own geography, and keeps mobs out of the sky where there is nothing to guard.
import { ENERGY, MOBS, PLAYER, TILE, VIEW } from './config.js';
import { spawnFloater, spawnParticles } from './entities.js';
import { hash01 } from './noise.js';

const BAT_RADIUS = 0.34;
const CRAB_RADIUS = 0.55;
const FIRE_RADIUS = 0.22;

/** Is this cell comfortably open, with a wall somewhere above it? A cave, not a seam. */
function cavePocket(world, x, y) {
  if (world.solid(x, y) || world.solid(x, y - 1) || world.solid(x, y + 1)) return false;
  if (world.solid(x - 1, y) && world.solid(x + 1, y)) return false;
  return true;
}

function farEnough(list, x, y, spacing) {
  return list.every((mob) => Math.abs(mob.x - x) + Math.abs(mob.y - y) > spacing);
}

/** Everything the cave fauna needs to know about the level, built once per world. */
export function createMobs(game) {
  const world = game.world;
  const data = game.worldData;
  const spawnX = data.spawn.tileX;
  const bats = [];
  const crabs = [];
  const deepTop = data.magmaTop ?? world.height - 34;

  // Bats: walk the grid in a cheap stride and take pockets that are deep, dark and spread out.
  for (let x = 4; x < world.width - 4 && bats.length < MOBS.bats; x += 2) {
    const surf = data.surface[x];
    for (let y = surf + 7; y < world.height - 5; y += 2) {
      if (Math.abs(x - spawnX) < 8 && y < surf + 12) continue;
      if (!cavePocket(world, x, y)) continue;
      if (hash01(x, y, data.seed + 1201) < 0.55) continue;
      if (!farEnough(bats, x, y, 16)) continue;
      bats.push({
        kind: 'bat',
        x: x + 0.5,
        y: y + 0.5,
        hx: x + 0.5,
        hy: y + 0.5,
        phase: hash01(x, y, data.seed + 1211) * Math.PI * 2,
        speed: MOBS.batSpeed * (0.8 + hash01(x, y, data.seed + 1213) * 0.5),
        wing: 0,
        dir: hash01(x, y, data.seed + 1217) > 0.5 ? 1 : -1,
        agitated: 0,
        touch: 0,
      });
      break;
    }
  }

  // Crabs: only in the magma band, only on a ledge, and always with air to shoot through.
  for (let x = 6; x < world.width - 6 && crabs.length < MOBS.crabs; x += 2) {
    for (let y = deepTop + 3; y < world.height - 4; y += 1) {
      // A crab ledge is simpler than a bat pocket: solid underfoot, three clear cells above, and
      // at least one open side so it can see out of its hole.
      if (!world.solid(x, y + 1)) continue;
      if (world.solid(x, y) || world.solid(x, y - 1) || world.solid(x, y - 2)) continue;
      if (world.solid(x - 1, y) && world.solid(x + 1, y)) continue;
      if (hash01(x, y, data.seed + 1223) < 0.68) continue;
      if (!farEnough(crabs, x, y, 22)) continue;
      crabs.push({
        kind: 'crab',
        x: x + 0.5,
        y: y + 0.5,
        homeX: x + 0.5,
        homeY: y + 0.5,
        cooldown: 1.6 + hash01(x, y, data.seed + 1229) * 2.4,
        charge: 0,
        dir: 1,
      });
      break;
    }
  }

  return { bats, crabs, fire: [], flash: 0 };
}

export function resetMobs(game) {
  game.mobs = createMobs(game);
}

function distanceToPlayer(game, mob) {
  const p = game.player;
  const px = p.x + p.width / 2;
  const py = p.y + p.height / 2;
  return Math.hypot(mob.x - px, mob.y - py);
}

/** Energy is the price of a bite. No health bar, no death: just a flip you can no longer afford. */
function drain(game, amount, x, y, label) {
  const p = game.player;
  p.energy = Math.max(0, p.energy - amount);
  p.energyDelay = ENERGY.regenDelay;
  spawnFloater(game.effects, label, x, y, '#ff9d8a');
  spawnParticles(game.effects, x, y, '#ffb06a', 8, { speed: 2.6, gravity: 0, life: 0.5, size: 0.09 });
  game.shake = Math.max(game.shake, 0.22);
}

function touchingPlayer(game, x, y, radius) {
  const p = game.player;
  const cx = Math.max(p.x, Math.min(x, p.x + p.width));
  const cy = Math.max(p.y, Math.min(y, p.y + p.height));
  return Math.hypot(x - cx, y - cy) < radius + 0.14;
}

/**
 * One step for every creature. Bats circle their home pocket, lean toward the robot when it comes
 * within sight, and bounce off rock instead of passing through it. Crabs aim and then fire.
 */
export function updateMobs(game, dt) {
  const mobs = game.mobs;
  if (!mobs) return;
  const p = game.player;
  const world = game.world;
  const targetX = p.x + p.width / 2;
  const targetY = p.y + p.height / 2;

  for (const bat of mobs.bats) {
    const distance = distanceToPlayer(game, bat);
    bat.touch = Math.max(0, bat.touch - dt);
    bat.agitated = Math.max(0, bat.agitated - dt);
    if (distance < 9 && distance > 0.4) bat.agitated = Math.min(1.6, bat.agitated + dt * 1.4);

    const t = game.time * bat.speed;
    let vx;
    let vy;
    if (bat.agitated > 0) {
      // A dive: head for the robot, with a little corkscrew so it is dodgeable.
      const angle = Math.atan2(targetY - bat.y, targetX - bat.x) + Math.sin(t * 3.1 + bat.phase) * 0.5;
      vx = Math.cos(angle) * bat.speed * 1.9;
      vy = Math.sin(angle) * bat.speed * 1.55;
    } else {
      // A lazy figure-eight around the pocket it spawned in.
      vx = Math.cos(t * 0.9 + bat.phase) * bat.speed * 0.55;
      vy = Math.sin(t * 1.7 + bat.phase * 1.3) * bat.speed * 0.35;
      // The leash home is capped: a bat displaced far by a flip or a rebuild flies back at a sane
      // speed instead of snapping across the cave in a single frame.
      const pullX = Math.max(-2.2, Math.min(2.2, (bat.hx - bat.x) * 0.6));
      const pullY = Math.max(-2.2, Math.min(2.2, (bat.hy - bat.y) * 0.6));
      vx += pullX;
      vy += pullY;
    }

    const nx = bat.x + vx * dt;
    const ny = bat.y + vy * dt;
    // Rock is solid to a bat: a blocked axis is simply not taken, and the flapper turns around.
    bat.x = world.solid(Math.floor(nx), Math.floor(bat.y)) ? bat.x : nx;
    bat.y = world.solid(Math.floor(bat.x), Math.floor(ny)) ? bat.y : ny;
    bat.x = Math.max(1, Math.min(world.width - 1, bat.x));
    bat.y = Math.max(1, Math.min(world.height - 1, bat.y));
    if (vx !== 0) bat.dir = vx > 0 ? 1 : -1;
    bat.wing += dt * (6 + bat.agitated * 8);

    if (bat.touch <= 0 && touchingPlayer(game, bat.x, bat.y, BAT_RADIUS)) {
      bat.touch = MOBS.touchCooldown;
      bat.agitated = 0;
      drain(game, MOBS.batDrain, bat.x, bat.y - 0.3, '-ENERGY');
      p.vx = Math.sign(p.x + p.width / 2 - bat.x || 1) * MOBS.batKnockback;
      p.vy = -p.gravityDir * 3.2;
      p.onGround = false;
      game.sound('bite');
      game.stats.bites = (game.stats.bites ?? 0) + 1;
    }
  }

  for (const crab of mobs.crabs) {
    crab.charge = Math.max(0, crab.charge - dt);
    crab.cooldown -= dt;
    const distance = distanceToPlayer(game, crab);
    if (distance < 14) crab.dir = targetX < crab.x ? -1 : 1;
    if (crab.cooldown <= 0 && distance < 13 && Math.abs(targetY - crab.y) < 8) {
      crab.cooldown = MOBS.crabCooldown;
      crab.charge = 0.26;
      const angle = Math.atan2(targetY - crab.y, targetX - crab.x);
      // A short, flat arc: enough to cross a cave room, not enough to chase across the level.
      mobs.fire.push({
        x: crab.x + crab.dir * 0.4,
        y: crab.y - 0.2,
        vx: Math.cos(angle) * MOBS.fireSpeed,
        vy: Math.sin(angle) * MOBS.fireSpeed * 0.55 - 1.6,
        life: MOBS.fireLife,
        maxLife: MOBS.fireLife,
        spin: Math.random() * Math.PI,
      });
      game.sound('crab');
    }
    if (crab.charge > 0 && crab.charge < dt * 2) {
      spawnParticles(game.effects, crab.x + crab.dir * 0.5, crab.y - 0.2, '#ffb15a', 4, {
        speed: 2,
        gravity: -2,
        life: 0.3,
        size: 0.09,
      });
    }
  }

  // The fire itself: little gravity-driven arcs that die on rock and cost energy on contact.
  for (let i = mobs.fire.length - 1; i >= 0; i -= 1) {
    const shot = mobs.fire[i];
    shot.life -= dt;
    shot.vy += 7.5 * dt;
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;
    shot.spin += dt * 9;
    const hitRock = world.solid(Math.floor(shot.x), Math.floor(shot.y));
    const hitPlayer = touchingPlayer(game, shot.x, shot.y, FIRE_RADIUS);
    if (hitRock || shot.life <= 0) {
      if (hitRock) {
        spawnParticles(game.effects, shot.x, shot.y, '#ff8a32', 6, { speed: 2.4, gravity: 6, life: 0.35, size: 0.08 });
      }
      mobs.fire.splice(i, 1);
      continue;
    }
    if (hitPlayer) {
      drain(game, MOBS.fireDrain, shot.x, shot.y, 'BURNED');
      game.sound('bite');
      game.stats.burns = (game.stats.burns ?? 0) + 1;
      mobs.fire.splice(i, 1);
    }
  }
  mobs.flash = Math.max(0, mobs.flash - dt * 3);
}

// ------------------------------------------------------------------ painting
function bat(ctx, mob, clock, alpha) {
  const flap = Math.sin(mob.wing) * 0.9;
  ctx.save();
  ctx.translate(mob.x * TILE, mob.y * TILE);
  ctx.scale(mob.dir, 1);
  ctx.globalAlpha = alpha;
  const body = mob.agitated > 0 ? '#ffb0d8' : '#b9a8e0';
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 9, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -2);
  ctx.quadraticCurveTo(-7, -6 - flap * 4, -12, -1 + flap * 3);
  ctx.quadraticCurveTo(-7, 1, 0, 3);
  ctx.quadraticCurveTo(7, 1, 12, -1 + flap * 3);
  ctx.quadraticCurveTo(7, -6 - flap * 4, 0, -2);
  ctx.fill();

  ctx.fillStyle = '#2a1f3c';
  ctx.beginPath();
  ctx.ellipse(0, 0, 3.4, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff9de2';
  ctx.fillRect(-1.8, -1.4, 1.4, 1.4);
  ctx.fillRect(0.6, -1.4, 1.4, 1.4);
  ctx.fillStyle = '#fff0ff';
  ctx.fillRect(-1.5, -1.1, 0.8, 0.8);
  ctx.fillRect(0.9, -1.1, 0.8, 0.8);
  ctx.strokeStyle = 'rgba(185,168,224,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-2.4, -3.4);
  ctx.lineTo(-3.6, -6);
  ctx.moveTo(2.4, -3.4);
  ctx.lineTo(3.6, -6);
  ctx.stroke();
  ctx.restore();
}

function crab(ctx, mob, clock, alpha) {
  const breathe = 0.5 + 0.5 * Math.sin(clock * 2.2 + mob.homeX);
  ctx.save();
  ctx.translate(mob.x * TILE, mob.y * TILE);
  ctx.scale(mob.dir, 1);
  ctx.globalAlpha = alpha;

  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 16 + mob.charge * 22);
  glow.addColorStop(0, `rgba(255,140,60,${0.24 + mob.charge * 0.4})`);
  glow.addColorStop(1, 'rgba(255,90,30,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-34, -34, 68, 68);

  ctx.fillStyle = '#2a1b22';
  for (let i = -1; i <= 1; i += 1) {
    ctx.beginPath();
    ctx.ellipse(i * 5, 6, 2, 4, i * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = '#4a2430';
  ctx.beginPath();
  ctx.ellipse(0, 0, 11, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6d3140';
  ctx.beginPath();
  ctx.ellipse(-1, -1.5, 8.5, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cracks of fire in the shell; the brighter it is, the closer the next shot.
  ctx.strokeStyle = `rgba(255,${140 + breathe * 60},70,${0.45 + breathe * 0.35 + mob.charge * 0.3})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-5, -3);
  ctx.lineTo(-1, 1);
  ctx.lineTo(-3, 4);
  ctx.moveTo(2, -4);
  ctx.lineTo(4, 0);
  ctx.lineTo(7, 2);
  ctx.stroke();

  // Claws: one big front claw, opened wider on the charge.
  for (const side of [-1, 1]) {
    const open = side === mob.dir ? 1 + mob.charge * 2.2 : 0.6;
    ctx.strokeStyle = '#7d3a48';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(side * 6, 1);
    ctx.lineTo(side * 13, -2);
    ctx.stroke();
    ctx.strokeStyle = '#a4525f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(side * 13, -2);
    ctx.lineTo(side * (17 + open), -6 - open);
    ctx.moveTo(side * 13, -2);
    ctx.lineTo(side * (17 + open), 1 + open);
    ctx.stroke();
  }

  ctx.fillStyle = '#ffd06a';
  ctx.fillRect(-5.5, -4.5, 2.4, 2);
  ctx.fillRect(3.1, -4.5, 2.4, 2);
  ctx.fillStyle = 'rgba(255,120,50,0.9)';
  ctx.fillRect(-5, -4, 1.2, 1);
  ctx.fillRect(3.6, -4, 1.2, 1);
  ctx.restore();
}

/**
 * Painted after the cave darkness and after the lights, so a lit bat really is visible and an
 * unlit one is only a shape in the dark. Culling is on the camera box, not the whole world.
 */
export function drawMobs(ctx, game, clock) {
  const mobs = game.mobs;
  if (!mobs) return;
  const cam = game.camera;
  const left = cam.x / TILE - 2;
  const right = (cam.x + VIEW.width) / TILE + 2;
  const top = cam.y / TILE - 2;
  const bottom = (cam.y + VIEW.height) / TILE + 2;

  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const batMob of mobs.bats) {
    if (batMob.x < left || batMob.x > right || batMob.y < top || batMob.y > bottom) continue;
    bat(ctx, batMob, clock, 0.95);
  }
  for (const crabMob of mobs.crabs) {
    if (crabMob.x < left || crabMob.x > right || crabMob.y < top || crabMob.y > bottom) continue;
    crab(ctx, crabMob, clock, 0.96);
  }

  for (const shot of mobs.fire) {
    if (shot.x < left || shot.x > right || shot.y < top || shot.y > bottom) continue;
    const life = Math.max(0, shot.life / shot.maxLife);
    const sx = shot.x * TILE;
    const sy = shot.y * TILE;
    const radius = TILE * 0.85;
    const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, radius);
    glow.addColorStop(0, `rgba(255,236,180,${0.9 * life})`);
    glow.addColorStop(0.4, `rgba(255,140,50,${0.55 * life})`);
    glow.addColorStop(1, 'rgba(255,80,20,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - radius, sy - radius, radius * 2, radius * 2);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(shot.spin);
    ctx.fillStyle = `rgba(255,240,190,${0.95 * life})`;
    ctx.fillRect(-2.6, -2.6, 5.2, 5.2);
    ctx.restore();
  }
  ctx.restore();
}

/** How many creatures are close enough to matter, for the HUD's hazard line. */
export function nearbyMobs(game) {
  if (!game.mobs) return 0;
  let count = 0;
  for (const mob of game.mobs.bats) if (distanceToPlayer(game, mob) < 12) count += 1;
  for (const mob of game.mobs.crabs) if (distanceToPlayer(game, mob) < 12) count += 1;
  return count;
}
