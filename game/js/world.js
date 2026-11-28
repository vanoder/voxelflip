// The mutable tile grid: constant-time reads and writes, solidity and mining rules, placement, and
// the few spatial queries the rest of the game asks of the world. Generation lives in worldgen.js.
// The grid is deliberately dumb: no tile knows about any other tile, and nothing here caches. A
// generator, a screenshot scene and a player's pickaxe all write through these same few methods.
import { AIR, BEDROCK, BLOCKS, LAVA, SPIKE } from './config.js';

/** Build the plain rectangular grid a generated world is handed. */
export function createGrid(width, height) {
  return { cells: new Uint8Array(width * height), width, height };
}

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
  const decor = (x, y) => Boolean(block(x, y).decor);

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

  /**
   * Place a solid block in empty air. A decoration standing in the cell is brushed aside instead of
   * silently blocking the build, which is what a player expects when they build over a flower.
   */
  function place(x, y, id) {
    if (!inside(x, y) || !BLOCKS[id] || !BLOCKS[id].solid) return false;
    const current = get(x, y);
    if (current !== AIR && !BLOCKS[current].decor) return false;
    set(x, y, id);
    return true;
  }

  function clear(x, y) {
    if (inside(x, y) && get(x, y) !== BEDROCK) set(x, y, AIR);
  }

  /** Fill an inclusive rectangle with one tile. Used by cave carving and screenshot staging. */
  function fill(x0, y0, x1, y1, id) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) set(x, y, id);
    }
  }

  /** The first solid tile from the top of a column, used for landmarks and staging. */
  function topAt(x) {
    for (let y = 0; y < height; y += 1) if (solid(x, y)) return y;
    return height - 1;
  }

  /** The first solid tile at or below `fromY`, or -1 when the column is open to the floor. */
  function floorBelow(x, fromY) {
    for (let y = Math.max(0, fromY); y < height; y += 1) if (solid(x, y)) return y;
    return -1;
  }

  /** Count tiles with one id in the world; cheap enough for end-of-run tallies, not per frame. */
  function count(id) {
    let total = 0;
    for (let i = 0; i < cells.length; i += 1) if (cells[i] === id) total += 1;
    return total;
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
    decor,
    inside,
    mineable,
    mine,
    place,
    clear,
    fill,
    topAt,
    floorBelow,
    count,
  };
}
