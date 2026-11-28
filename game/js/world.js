// The mutable tile grid: constant-time reads and writes, solidity and mining rules, placement, and
// the few spatial queries the rest of the game asks of the world. Generation lives in worldgen.js.
import { AIR, BEDROCK, BLOCKS, LAVA, SPIKE } from './config.js';

export function createWorld(data) {
  const { cells, width, height } = data;

  const index = (x, y) => y * width + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
  const get = (x, y) => (inside(x, y) ? cells[index(x, y)] : BEDROCK);
  const set = (x, y, id) => {
    if (inside(x, y)) cells[index(x, y)] = id;
  };
  const solid = (x, y) => BLOCKS[get(x, y)].solid;
  const block = (x, y) => BLOCKS[get(x, y)];

  /** Breakable means a player can mine the tile, even if it is a gem. */
  const mineable = (x, y) => {
    const id = get(x, y);
    if (id === AIR || id === BEDROCK) return false;
    const def = BLOCKS[id];
    return Number.isFinite(def.mine) && def.mine > 0 && id !== LAVA && id !== SPIKE;
  };

  /** Turns a tile to air and returns what was there, or AIR if it cannot be mined. */
  function mine(x, y) {
    if (!mineable(x, y)) return AIR;
    const id = get(x, y);
    set(x, y, AIR);
    return id;
  }

  function place(x, y, id) {
    if (!inside(x, y) || !BLOCKS[id] || !BLOCKS[id].solid) return false;
    if (get(x, y) !== AIR) return false;
    set(x, y, id);
    return true;
  }

  /** The first solid tile from the top of a column, used for landmarks and staging. */
  function topAt(x) {
    for (let y = 0; y < height; y += 1) if (solid(x, y)) return y;
    return height - 1;
  }

  return {
    data,
    cells,
    width,
    height,
    seed: data.seed,
    get,
    set,
    solid,
    block,
    inside,
    mineable,
    mine,
    place,
    topAt,
  };
}
