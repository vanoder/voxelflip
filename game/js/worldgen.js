import { AIR, BEDROCK, BIOME, COAL, DIRT, GEM, GLOW_ORE, GRASS, ICE, LAVA, LEAF, PORTAL, STONE, VOID_SPIKE, WOOD, WORLD } from './config.js';
import { createNoise } from './noise.js';

export function generateWorld(seed) {
  const noise = createNoise(seed);
  const w = WORLD.width;
  const h = WORLD.height;
  const cells = new Uint8Array(w * h);
  const idx = (x, y) => y * w + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const get = (x, y) => inb(x, y) ? cells[idx(x, y)] : BEDROCK;
  const set = (x, y, v) => { if (inb(x, y)) cells[idx(x, y)] = v; };

  const surface = new Int16Array(w);
  let g = WORLD.surface;
  for (let x = 0; x < w; x += 1) {
    const n = noise.fbm(x / 18, 3, 4, 2, 0.55);
    g = Math.round(WORLD.surface + n * 7);
    g = Math.max(WORLD.surface - 5, Math.min(WORLD.surface + 6, g));
    if (x > 0) g = Math.round((g + surface[x - 1]) / 2);
    surface[x] = g;
  }

  // base ground
  for (let x = 0; x < w; x += 1) {
    const s = surface[x];
    for (let y = 0; y < h; y += 1) {
      if (y < s) { set(x, y, AIR); continue; }
      const depth = y - s;
      if (depth === 0) set(x, y, GRASS);
      else if (depth < 4) set(x, y, DIRT);
      else set(x, y, STONE);
    }
    set(x, h - 1, BEDROCK);
  }

  // winding caves
  for (let y = 4; y < h - 3; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const n = noise.fbm(x / 26, y / 18, 5, 2.1, 0.5);
      const threshold = 0.58 + (y / h) * 0.06;
      if (n > threshold) {
        // carve with small radius
        for (let dy = -1; dy <= 1; dy += 1)
          for (let dx = -1; dx <= 1; dx += 1)
            if (noise.noise2((x + dx) / 7, (y + dy) / 7) > -0.2) set(x + dx, y + dy, AIR);
      }
    }
  }

  // horizontal winding tunnels
  for (let t = 0; t < 14; t += 1) {
    let x = Math.floor(noise.noise1(t * 97) * w);
    let y = Math.floor(surface[Math.max(0, Math.min(w - 1, x))] + 8 + noise.noise1(t * 31) * 40);
    y = Math.max(8, Math.min(h - 8, y));
    const len = 40 + Math.floor(noise.noise1(t * 13) * 60);
    const dir = noise.noise1(t * 7) > 0.5 ? 1 : -1;
    for (let i = 0; i < len; i += 1) {
      for (let r = 0; r < 2; r += 1)
        for (let c = 0; c < 2; c += 1) set(x + c, y + r, AIR);
      x += dir;
      if (noise.noise1(i * 0.37 + t) > 0.6) y += (noise.noise1(i * 0.13 + t) > 0.5 ? 1 : -1);
      x = Math.max(1, Math.min(w - 2, x));
      y = Math.max(surface[Math.max(0, Math.min(w - 1, x))] + 2, Math.min(h - 4, y));
    }
  }

  // ores
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (get(x, y) !== STONE) continue;
      const depthFrac = y / h;
      const n = noise.noise2(x / 12, y / 12);
      if (depthFrac > 0.55 && n > 0.72) {
        // glow gem pocket
        for (let dy = -1; dy <= 1; dy += 1)
          for (let dx = -1; dx <= 1; dx += 1)
            if (get(x + dx, y + dy) === STONE) set(x + dx, y + dy, Math.random() > 0.6 ? GEM : GLOW_ORE);
      } else if (depthFrac > 0.35 && n > 0.78) {
        set(x, y, COAL);
      } else if (depthFrac < 0.55 && depthFrac > 0.25 && noise.noise2(x / 9, y / 9) > 0.82) {
        set(x, y, ICE);
      }
    }
  }

  // lava pools at depth
  for (let p = 0; p < 9; p += 1) {
    const cx = 8 + Math.floor(noise.noise1(p * 41) * (w - 16));
    const cy = h - 4 - Math.floor(noise.noise1(p * 17) * 6);
    for (let dx = -4; dx <= 4; dx += 1)
      for (let dy = 0; dy < 2; dy += 1)
        set(cx + dx, cy + dy, LAVA);
  }

  // bedrock bottom
  for (let x = 0; x < w; x += 1) set(x, h - 1, BEDROCK);

  // trees on surface (forest biome)
  for (let x = 2; x < w - 2; x += 1) {
    if (surface[x] < 4) continue;
    if (noise.noise1(x * 0.7) > 0.62) {
      const ty = surface[x] - 1;
      const height = 3 + Math.floor(noise.noise1(x * 1.3) * 3);
      for (let i = 1; i <= height; i += 1) set(x, ty - i, WOOD);
      for (let ly = ty - height - 1; ly <= ty - height + 1; ly += 1)
        for (let lx = x - 2; lx <= x + 2; lx += 1)
          if (get(lx, ly) === AIR) set(lx, ly, LEAF);
    }
  }

  // inverted floating island hanging from ceiling
  const islandCx = Math.floor(w * 0.62);
  const islandW = 34;
  const islandTop = 2;
  for (let dx = -islandW / 2; dx <= islandW / 2; dx += 1) {
    const x = islandCx + Math.floor(dx);
    if (x < 0 || x >= w) continue;
    const hgt = Math.round(6 + noise.fbm(x / 10, 99, 3, 2, 0.5) * 4);
    for (let y = islandTop; y < islandTop + hgt; y += 1) {
      if (y >= h) break;
      set(x, y, (y === islandTop + hgt - 1) ? GRASS : (y > islandTop + hgt - 4 ? DIRT : STONE));
    }
  }
  // void spikes on island (pointing down)
  for (let i = 0; i < 12; i += 1) {
    const sx = islandCx - 14 + i * 3;
    if (sx < 0 || sx >= w) continue;
    const baseY = islandTop + 6 + Math.floor(noise.noise1(i * 11) * 3);
    for (let k = 0; k < 4; k += 1) set(sx, baseY + k, VOID_SPIKE);
  }

  // portal on island
  const portalX = islandCx;
  const portalY = islandTop + 2;
  set(portalX, portalY, PORTAL);
  set(portalX + 1, portalY, AIR);

  // surface snow patches in icy biome? handled by weather runtime; place some snow blocks deep? no.

  const biomeAt = (x, y) => {
    const s = surface[Math.max(0, Math.min(w - 1, x))];
    const depth = y - s;
    if (depth < 0) return BIOME.FOREST; // above surface / island
    if (y < 12) return BIOME.FOREST;
    if (depth < 18) return BIOME.FOREST;
    if (depth < 42) return BIOME.ICE;
    return BIOME.MAGMA;
  };

  const gems = [];
  for (let y = 0; y < h; y += 1)
    for (let x = 0; x < w; x += 1)
      if (cells[idx(x, y)] === GEM) gems.push([x, y]);

  return {
    width: w, height: h, cells, surface, biomeAt,
    portalPos: [portalX, portalY],
    islandCx, islandTop,
  };
}
