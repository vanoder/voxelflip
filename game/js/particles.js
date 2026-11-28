// Little square particles: dig dust, gem sparkles, flip streaks, fire, snow puffs.
export function createParticles() {
  const list = [];
  const MAX = 600;

  function spawn(x, y, color, count, opts = {}) {
    for (let i = 0; i < count; i += 1) {
      if (list.length >= MAX) list.shift();
      const spread = opts.spread ?? 3;
      const life = opts.life ?? 0.5 + Math.random() * 0.6;
      list.push({
        x, y,
        vx: (Math.random() - 0.5) * spread + (opts.vx ?? 0),
        vy: (Math.random() - 0.5) * spread + (opts.vy ?? 0),
        g: opts.gravity ?? 12,
        size: opts.size ?? 2 + Math.random() * 3,
        color,
        life,
        maxLife: life,
        glow: opts.glow ?? false,
      });
    }
  }

  function burst(x, y, color, count, opts = {}) {
    spawn(x, y, color, count, { spread: 9, life: 0.9, gravity: 4, ...opts });
  }

  function update(dt) {
    for (let i = list.length - 1; i >= 0; i -= 1) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) { list.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function draw(g, camera) {
    g.save();
    for (const p of list) {
      p.age = (p.maxLife - p.life) / p.maxLife;
      const a = Math.max(0, Math.min(1, p.life / p.maxLife));
      g.globalAlpha = a;
      if (p.glow) g.globalCompositeOperation = 'lighter';
      g.fillStyle = p.color;
      g.fillRect(p.x - camera.x - p.size / 2, p.y - camera.y - p.size / 2, p.size, p.size);
      g.globalCompositeOperation = 'source-over';
    }
    g.globalAlpha = 1;
    g.restore();
  }

  function clear() { list.length = 0; }
  return { list, spawn, burst, update, draw, clear };
}
