// The live tile grid. Generation builds a flat Uint8Array; this module wraps it with the handful of
// questions the rest of the game asks: is this solid, can it be mined, put one back, clear a room.
// Nothing is cached and no tile knows about its neighbours, so a cave carve, a staged screenshot and
// a player's pickaxe all go through exactly the same writes.
import { AIR, BEDROCK, BLOCKS } from './config.js';

/** A blank grid, used by tests and by any caller that wants a canvas before generation. */
export function createGrid(width, height) {
  return { cells: new Uint8Array(width * height), width, height };
}

export function createWorld(data) {
  const { cells, width, height } = data;

  const inside = (x, y) => x >= 0 && y >= 0 && x < width && y < height;
  const get = (x, y) => (inside(x, y) ? cells[y * width + x] : BEDROCK);
  const set = (x, y, id) => {
    if (inside(x, y)) cells[y * width + x] = id;
  };

  const block = (x, y) => BLOCKS[get(x, y)];
  const solid = (x, y) => BLOCKS[get(x, y)].solid;
  const decor = (x, y) => BLOCKS[get(x, y)].decor;

  /** Breakable: visible, finite hardness, and not a hazard. Gems count as breakable. */
  function mineable(x, y) {
    const def = BLOCKS[get(x, y)];
    if (!def || def.id === AIR || def.id === BEDROCK) return false;
    return !def.hazard && Number.isFinite(def.hardness);
  }

  /** Explode one tile to air and report what stood there (AIR when it will not give). */
  function mine(x, y) {
    if (!mineable(x, y)) return AIR;
    const id = get(x, y);
    set(x, y, AIR);
    return id;
  }

  /**
   * Put a block down in open space. Scenery in the way is trampled rather than blocking the build,
   * which is what a player expects when they drop a block on a flower. Fixtures (torches, ladders,
   * lanterns) are not solid but still occupy a cell, so they share the same open-cell test.
   */
  function place(x, y, id) {
    const def = BLOCKS[id];
    if (!inside(x, y) || !def || (!def.solid && !def.fixture)) return false;
    const current = get(x, y);
    if (current !== AIR && !BLOCKS[current].decor) return false;
    set(x, y, id);
    return true;
  }

  function clear(x, y) {
    if (inside(x, y) && get(x, y) !== BEDROCK) set(x, y, AIR);
  }

  /** Fill an inclusive rectangle, used by caves, the portal shelf and staged scenes. */
  function fill(x0, y0, x1, y1, id) {
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y += 1) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x += 1) set(x, y, id);
    }
  }

  /** First solid tile from the top of a column. */
  function topAt(x) {
    for (let y = 0; y < height; y += 1) if (solid(x, y)) return y;
    return height - 1;
  }

  /** First solid tile at or below fromY, or -1 if the column is open all the way down. */
  function floorBelow(x, fromY) {
    for (let y = Math.max(0, fromY); y < height; y += 1) if (solid(x, y)) return y;
    return -1;
  }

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
    block,
    solid,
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
