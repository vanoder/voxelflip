// Cosmetic effects: block chips, landing dust, flip sparks, gem glitter, portal light, and the
// little floating labels that tell you what you just picked up. Positions are in tile space so the
// camera carries them with the world. The rules never read this module, which is why it can afford
// detail; a hard cap keeps a long dig from growing the array without bound.
import { hash01 } from './noise.js';

const PARTICLE_CAP = 460;

export function createEffects() {
  return { particles: [], floaters: [] };
}

function trim(effects) {
  const excess = effects.particles.length - PARTICLE_CAP;
  if (excess > 0) effects.particles.splice(0, excess);
}

function emit(effects, particle) {
  effects.particles.push(particle);
  trim(effects);
}

/** The main brush: a cone of squares with per-particle size, spin and gravity. */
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
    emit(effects, {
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

/**
 * Chips off a broken block: one square per palette entry plus a bright highlight, so the puff
 * carries the colour of whatever was hit. Stone throws grey, amber throws orange, gems throw light.
 */
export function spawnBlockChips(effects, tx, ty, palette, count = 8) {
  const colours = palette ?? ['#8a8a8a', '#b0b0b0', '#5a5a5a', '#e0e0e0'];
  for (let i = 0; i < count; i += 1) {
    const base = colours[i % colours.length];
    emit(effects, {
      x: tx + 0.2 + Math.random() * 0.6,
      y: ty + 0.2 + Math.random() * 0.6,
      vx: (Math.random() - 0.5) * 6,
      vy: -2 - Math.random() * 5,
      gravity: 22,
      life: 0.35 + Math.random() * 0.45,
      maxLife: 0.8,
      size: 0.08 + Math.random() * 0.16,
      color: i % 4 === 3 ? '#ffffff' : base,
      spin: (Math.random() - 0.5) * 14,
      rotation: Math.random() * Math.PI,
    });
  }
}

/** Dust under the boots, thrown away from whichever surface was just hit. */
export function spawnLandingDust(effects, x, y, dir, power = 1) {
  for (let i = 0; i < 9; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    emit(effects, {
      x: x + (Math.random() - 0.5) * 0.5,
      y,
      vx: side * (1.2 + Math.random() * 2.6) * power,
      vy: -dir * (0.4 + Math.random() * 1.4),
      gravity: 6 * dir,
      life: 0.22 + Math.random() * 0.3,
      maxLife: 0.52,
      size: 0.05 + Math.random() * 0.09,
      color: i % 3 === 0 ? '#d6e8ec' : '#8fa3a8',
      spin: 0,
      rotation: 0,
    });
  }
}

/** Petals and leaves shaken loose when the robot pushes through scenery. */
export function spawnDecorRustle(effects, x, y, palette) {
  for (let i = 0; i < 6; i += 1) {
    emit(effects, {
      x: x + (Math.random() - 0.5) * 0.8,
      y: y + 0.1 + Math.random() * 0.5,
      vx: (Math.random() - 0.5) * 1.6,
      vy: -0.4 - Math.random() * 0.9,
      gravity: 1.6,
      life: 0.5 + Math.random() * 0.4,
      maxLife: 0.9,
      size: 0.035 + Math.random() * 0.05,
      color: palette[i % palette.length],
      spin: (Math.random() - 0.5) * 3,
      rotation: Math.random() * Math.PI,
    });
  }
}

/** A ring of sparks at the instant gravity turns over, biased toward the new pull. */
export function spawnFlipSparks(effects, x, y, dir) {
  for (let i = 0; i < 26; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 2 + Math.random() * 6;
    emit(effects, {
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

/** Glitter in a rising ring; void gems are pink and slower, glow gems cyan and quick. */
export function spawnGemGlitter(effects, x, y, rare) {
  const colours = rare
    ? ['#ffb9ff', '#e264f0', '#ffffff', '#8a4bff']
    : ['#9bffff', '#43e0e0', '#d8ffff', '#2b8d98'];
  for (let i = 0; i < 18; i += 1) {
    const angle = (i / 18) * Math.PI * 2;
    const speed = 1.5 + Math.random() * 3.5;
    emit(effects, {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1,
      gravity: -1.5,
      life: 0.6 + Math.random() * 0.7,
      maxLife: 1.2,
      size: 0.07 + Math.random() * 0.12,
      color: colours[i % colours.length],
      spin: 0,
      rotation: 0,
    });
  }
}

/** The portal waking: a column of light thrown upward and a slow outer ring. */
export function spawnPortalBurst(effects, x, y) {
  spawnParticles(effects, x, y, '#9bffff', 44, { speed: 8, gravity: -4, life: 1.4 });
  for (let i = 0; i < 18; i += 1) {
    const angle = (i / 18) * Math.PI * 2;
    emit(effects, {
      x,
      y: y - 1.2,
      vx: Math.cos(angle) * 5.2,
      vy: Math.sin(angle) * 2.4 - 1.8,
      gravity: -1,
      life: 1.1 + Math.random() * 0.8,
      maxLife: 1.9,
      size: 0.06 + Math.random() * 0.1,
      color: i % 3 === 0 ? '#ffffff' : '#7ef3ff',
      spin: 0,
      rotation: 0,
    });
  }
}

export function spawnFloater(effects, text, x, y, color = '#ffffff') {
  effects.floaters.push({ text, x, y, life: 1.15, maxLife: 1.15, color });
}

export function updateEffects(effects, dt) {
  const particles = effects.particles;
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.max(0, 1 - 1.2 * dt);
    p.rotation += p.spin * dt;
  }
  const floaters = effects.floaters;
  for (let i = floaters.length - 1; i >= 0; i -= 1) {
    const f = floaters[i];
    f.life -= dt;
    if (f.life <= 0) floaters.splice(i, 1);
    else f.y -= 0.8 * dt;
  }
}

/** A steady drift direction for title-screen motes; deterministic and purely decorative. */
export function ambientMote(x, y, seed) {
  const angle = hash01(x, y, seed) * Math.PI * 2;
  const speed = 0.3 + hash01(y, x, seed) * 0.7;
  return { dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed };
}
