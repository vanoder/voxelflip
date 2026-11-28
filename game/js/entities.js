// Short-lived effects: block chips, flip sparks, gem glitter, and the little rising labels that
// announce a pickup. Positions are in tile space so the camera moves them with the world.
import { hash01 } from './noise.js';

export function createEffects() {
  return { particles: [], floaters: [] };
}

export function spawnParticles(effects, x, y, color, count, options = {}) {
  const {
    speed = 4.5,
    spread = Math.PI * 2,
    direction = -Math.PI / 2,
    gravity = 18,
    life = 0.6,
    size = 0.16,
    glide = 0,
  } = options;
  for (let i = 0; i < count; i += 1) {
    const angle = direction + (Math.random() - 0.5) * spread;
    const power = speed * (0.35 + Math.random() * 0.9);
    effects.particles.push({
      x,
      y,
      vx: Math.cos(angle) * power + glide,
      vy: Math.sin(angle) * power,
      gravity,
      life: life * (0.6 + Math.random() * 0.7),
      maxLife: life,
      size: size * (0.55 + Math.random() * 0.8),
      color,
      spin: (Math.random() - 0.5) * 8,
      rotation: Math.random() * Math.PI,
    });
  }
}

export function spawnBlockChips(effects, tx, ty, palette, count = 8) {
  for (let i = 0; i < count; i += 1) {
    const color = palette[Math.floor(Math.random() * palette.length)];
    effects.particles.push({
      x: tx + 0.2 + Math.random() * 0.6,
      y: ty + 0.2 + Math.random() * 0.6,
      vx: (Math.random() - 0.5) * 6,
      vy: -2 - Math.random() * 5,
      gravity: 22,
      life: 0.35 + Math.random() * 0.45,
      maxLife: 0.8,
      size: 0.08 + Math.random() * 0.16,
      color,
      spin: (Math.random() - 0.5) * 14,
      rotation: Math.random() * Math.PI,
    });
  }
}

export function spawnFlipSparks(effects, x, y, dir) {
  for (let i = 0; i < 26; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2 + Math.random() * 6;
    effects.particles.push({
      x: x + (Math.random() - 0.5) * 0.8,
      y: y + (Math.random() - 0.5) * 0.8,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed + dir * -3,
      gravity: 0,
      life: 0.4 + Math.random() * 0.5,
      maxLife: 0.9,
      size: 0.05 + Math.random() * 0.14,
      color: i % 3 === 0 ? '#fff7c2' : i % 3 === 1 ? '#7ffbff' : '#ff9de2',
      spin: 0,
      rotation: 0,
    });
  }
}

export function spawnGemGlitter(effects, x, y, rare) {
  const colors = rare ? ['#ffb9ff', '#e264f0', '#ffffff', '#8a4bff'] : ['#9bffff', '#43e0e0', '#d8ffff', '#2b8d98'];
  for (let i = 0; i < 18; i += 1) {
    const angle = (i / 18) * Math.PI * 2;
    const speed = 1.5 + Math.random() * 3.5;
    effects.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1,
      gravity: -1.5,
      life: 0.6 + Math.random() * 0.7,
      maxLife: 1.2,
      size: 0.07 + Math.random() * 0.12,
      color: colors[i % colors.length],
      spin: 0,
      rotation: 0,
    });
  }
}

export function spawnFloater(effects, text, x, y, color = '#ffffff') {
  effects.floaters.push({ text, x, y, life: 1.15, maxLife: 1.15, color });
}

export function updateEffects(effects, dt) {
  for (let i = effects.particles.length - 1; i >= 0; i -= 1) {
    const p = effects.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      effects.particles.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 1.2 * dt;
    p.rotation += p.spin * dt;
  }
  for (let i = effects.floaters.length - 1; i >= 0; i -= 1) {
    const f = effects.floaters[i];
    f.life -= dt;
    if (f.life <= 0) effects.floaters.splice(i, 1);
    else f.y -= 0.8 * dt;
  }
}

/** A slow drift of dust used behind the title screen; deterministic, cosmetic only. */
export function ambientMote(x, y, seed) {
  const a = hash01(x, y, seed) * Math.PI * 2;
  const speed = 0.3 + hash01(y, x, seed) * 0.7;
  return { dx: Math.cos(a) * speed, dy: Math.sin(a) * speed };
}
