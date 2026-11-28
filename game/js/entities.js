import { AIR, STONE, WORLD } from './config.js';
import { createNoise } from './noise.js';

export function createEntities(world, seed) {
  const noise = createNoise(seed + 99);
  const bats = [];
  const crabs = [];
  const projectiles = [];

  function spawn() {
    bats.length = 0; crabs.length = 0; projectiles.length = 0;
    // bats in mid caves
    for (let i = 0; i < 16; i += 1) {
      const x = 10 + Math.floor(noise.noise1(i * 13) * (world.width - 20));
      const y = 18 + Math.floor(noise.noise1(i * 7) * 30);
      if (world.get(x, y) === AIR) bats.push({ x, y, vx: 0, vy: 0, t: Math.random() * 6, alive: true });
    }
    // magmacrab deep
    const cx = Math.floor(world.width / 2);
    const cy = world.height - 8;
    if (world.get(cx, cy) === AIR) crabs.push({ x: cx, y: cy, vx: 0, vy: 0, cd: 0, alive: true });
  }

  function update(dt, player, game) {
    const b = player.body;
    // bats
    for (const bat of bats) {
      if (!bat.alive) continue;
      bat.t += dt;
      const dx = b.x - bat.x;
      const dy = b.y - bat.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 18) {
        bat.vx += (dx / d) * 12 * dt;
        bat.vy += (dy / d) * 12 * dt;
      } else {
        bat.vx += Math.sin(bat.t * 2) * 0.5;
        bat.vy += Math.cos(bat.t * 1.7) * 0.5;
      }
      bat.vx *= 0.96; bat.vy *= 0.96;
      bat.x += bat.vx * dt;
      bat.y += bat.vy * dt;
      // wall bounce
      if (world.solid(Math.floor(bat.x), Math.floor(bat.y))) { bat.vx *= -0.5; bat.vy *= -0.5; }
      // damage player on contact
      if (Math.hypot(bat.x - (b.x + 0.36), bat.y - (b.y + 0.8)) < 0.9) {
        game.drainEnergy(6 * dt);
        game.spawnParticles(bat.x, bat.y, '#aaffaa', 1);
      }
    }
    // crabs
    for (const crab of crabs) {
      if (!crab.alive) continue;
      crab.cd -= dt;
      const dx = b.x - crab.x;
      if (Math.abs(dx) < 14) {
        crab.vx = Math.sign(dx) * 1.8;
      } else crab.vx *= 0.9;
      crab.x += crab.vx * dt;
      // gravity
      if (!world.solid(Math.floor(crab.x), Math.floor(crab.y + 1))) crab.y += 4 * dt;
      if (crab.cd <= 0 && Math.abs(dx) < 12) {
        crab.cd = 2.2;
        const dir = Math.sign(dx) || 1;
        projectiles.push({ x: crab.x + 0.5, y: crab.y + 0.2, vx: dir * 6, vy: -2, life: 1.6 });
      }
    }
    // projectiles
    for (let i = projectiles.length - 1; i >= 0; i -= 1) {
      const p = projectiles[i];
      p.life -= dt;
      p.vy += 12 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.life <= 0 || world.solid(Math.floor(p.x), Math.floor(p.y))) { projectiles.splice(i, 1); continue; }
      if (Math.hypot(p.x - (b.x + 0.36), p.y - (b.y + 0.8)) < 0.7) {
        game.drainEnergy(18);
        game.spawnParticles(p.x, p.y, '#ff6a2a', 8);
        projectiles.splice(i, 1);
      }
    }
  }

  spawn();
  return { bats, crabs, projectiles, update, respawn: spawn };
}
