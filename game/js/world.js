import { AIR, BEDROCK, BLOCKS, GEM, LAVA, PORTAL, WORLD } from './config.js';
import { generateWorld } from './worldgen.js';

export function createWorld(seed) {
  const data = generateWorld(seed);
  const w = data.width;
  const h = data.height;
  const cells = data.cells;
  const idx = (x, y) => y * w + x;
  const inb = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const explored = new Uint8Array(w * h);

  const get = (x, y) => inb(x, y) ? cells[idx(x, y)] : BEDROCK;
  const set = (x, y, v) => { if (inb(x, y)) cells[idx(x, y)] = v; };
  const solid = (x, y) => BLOCKS[get(x, y)].solid;

  function dig(x, y) {
    const id = get(x, y);
    if (id === AIR || id === BEDROCK || id === LAVA || !inb(x, y)) return AIR;
    // portal cannot be mined
    if (id === PORTAL) return AIR;
    set(x, y, AIR);
    return id;
  }
  function place(x, y, id) {
    if (!inb(x, y) || get(x, y) !== AIR) return false;
    set(x, y, id);
    return true;
  }
  function topAt(x) {
    for (let y = 0; y < h; y += 1) if (solid(x, y)) return y;
    return h - 1;
  }
  function generate() {
    const d = generateWorld(seed);
    // regenerate into same arrays? create new instead by returning new world; reset handles new world in game
  }

  return {
    seed, width: w, height: h, cells, surface: data.surface, biomeAt: data.biomeAt,
    portalPos: data.portalPos, islandCx: data.islandCx, islandTop: data.islandTop,
    explored,
    get, set, solid, dig, place, topAt, data,
    markExplored(x, y) { if (inb(x, y)) explored[idx(x, y)] = 1; },
    isExplored(x, y) { return inb(x, y) ? explored[idx(x, y)] : 0; },
  };
}
