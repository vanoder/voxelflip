// Radial warm light from torches and lanterns, smooth falloff and flicker. The darkness lives on an
// off-screen canvas so cutting the light holes never erases the painted scene; it is composited over
// the frame, then a soft additive bloom is laid on top of each source.
import { GEM, GEM_LANTERN, GLOW_ORE, LAVA, PORTAL, TILE, TORCH, VIEW } from './config.js';

export function createLighting() {
  const state = { time: 0, lights: [], darkness: 0.5 };
  const mask = document.createElement('canvas');
  mask.width = VIEW.width;
  mask.height = VIEW.height;
  const mg = mask.getContext('2d');

  function addLight(x, y, radius, color, strength) {
    state.lights.push({ x, y, radius, color, strength });
  }

  /** Collect the static lights in view: glowing block kinds plus the player's own lamp. */
  function collect(world, camera, view, player) {
    state.lights.length = 0;
    if (!world) return;
    const x0 = Math.max(0, Math.floor(camera.x / TILE) - 1);
    const x1 = Math.min(world.width - 1, Math.ceil((camera.x + view.width) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(camera.y / TILE) - 1);
    const y1 = Math.min(world.height - 1, Math.ceil((camera.y + view.height) / TILE) + 1);
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const id = world.get(x, y);
        const wx = (x + 0.5) * TILE;
        const wy = (y + 0.5) * TILE;
        if (id === TORCH) addLight(wx, wy, 230, '255,172,92', 1);
        else if (id === GEM_LANTERN) addLight(wx, wy, 260, '128,244,255', 1);
        else if (id === GEM) addLight(wx, wy, 85, '96,240,255', 0.6);
        else if (id === GLOW_ORE) addLight(wx, wy, 52, '80,200,220', 0.35);
        else if (id === LAVA) addLight(wx, wy, 120, '255,118,52', 0.75);
        else if (id === PORTAL) addLight(wx, wy, 280, '196,132,255', 1);
      }
    }
    const b = player.body;
    addLight((b.x + 0.36) * TILE, (b.y + 0.8) * TILE, 175, '255,238,196', 0.8);
  }

  function flickerStrength(light, i) {
    const t = state.time * 9 + i * 1.7;
    return light.strength * (0.9 + Math.sin(t) * 0.06 + Math.sin(t * 2.3) * 0.04);
  }

  /** How dark the player's own column is, from the surface downward. */
  function ambientAt(world, x, y) {
    const surf = world.surface[Math.max(0, Math.min(world.width - 1, x))] ?? 24;
    const depth = y - surf;
    if (depth <= 2) return 0.06;
    return Math.min(0.8, 0.06 + (depth - 2) * 0.016);
  }

  function update(dt) { state.time += dt; }

  /** Composite the darkness mask and the light bloom over the already-painted frame. */
  function draw(g, world, camera, player, view) {
    if (!world) return;
    const b = player.body;
    const cx = Math.floor(b.x + 0.36);
    const cy = Math.floor(b.y + 0.8);
    state.darkness = ambientAt(world, cx, cy);

    const surf = world.surface[Math.max(0, Math.min(world.width - 1, cx))] ?? 24;
    const skyY = surf * TILE - camera.y;

    mg.setTransform(1, 0, 0, 1, 0, 0);
    mg.clearRect(0, 0, view.width, view.height);
    mg.globalCompositeOperation = 'source-over';
    const grad = mg.createLinearGradient(0, skyY - 30, 0, skyY + 430);
    grad.addColorStop(0, 'rgba(4,7,14,0)');
    grad.addColorStop(0.12, `rgba(4,7,14,${(state.darkness * 0.35).toFixed(3)})`);
    grad.addColorStop(0.7, `rgba(3,5,12,${state.darkness.toFixed(3)})`);
    grad.addColorStop(1, `rgba(2,4,10,${Math.min(0.9, state.darkness + 0.08).toFixed(3)})`);
    mg.fillStyle = grad;
    mg.fillRect(0, 0, view.width, view.height);

    // a cool underground tint below the surface line
    mg.fillStyle = 'rgba(10,22,40,0.16)';
    mg.fillRect(0, Math.max(0, skyY + 40), view.width, view.height);

    mg.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < state.lights.length; i += 1) {
      const light = state.lights[i];
      const sx = light.x - camera.x;
      const sy = light.y - camera.y;
      const r = light.radius * flickerStrength(light, i);
      if (sx < -r || sy < -r || sx > view.width + r || sy > view.height + r) continue;
      const grd = mg.createRadialGradient(sx, sy, 0, sx, sy, r);
      grd.addColorStop(0, 'rgba(0,0,0,1)');
      grd.addColorStop(0.35, 'rgba(0,0,0,0.92)');
      grd.addColorStop(0.62, 'rgba(0,0,0,0.55)');
      grd.addColorStop(0.85, 'rgba(0,0,0,0.16)');
      grd.addColorStop(1, 'rgba(0,0,0,0)');
      mg.fillStyle = grd;
      mg.beginPath();
      mg.arc(sx, sy, r, 0, Math.PI * 2);
      mg.fill();
    }
    mg.globalCompositeOperation = 'source-over';
    g.drawImage(mask, 0, 0);

    // warm additive bloom over the sources
    g.save();
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < state.lights.length; i += 1) {
      const light = state.lights[i];
      const sx = light.x - camera.x;
      const sy = light.y - camera.y;
      const r = light.radius * 0.55 * flickerStrength(light, i);
      if (sx < -r || sy < -r || sx > view.width + r || sy > view.height + r) continue;
      const grd = g.createRadialGradient(sx, sy, 0, sx, sy, r);
      grd.addColorStop(0, `rgba(${light.color},0.2)`);
      grd.addColorStop(0.45, `rgba(${light.color},0.07)`);
      grd.addColorStop(1, `rgba(${light.color},0)`);
      g.fillStyle = grd;
      g.beginPath();
      g.arc(sx, sy, r, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }

  return { state, addLight, collect, update, draw, ambientAt, flickerStrength };
}
