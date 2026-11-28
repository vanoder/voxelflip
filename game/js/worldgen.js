// The world generator: one island per seed, built in layers. Rolling turf over dirt and stone,
// winding tunnels wormed through the rock, open caverns, a deep crystal cavern near the floor,
// ore veins, lava pools, eight buried glow gems, and overhead an inverted island hanging from the
// sky with four void gems and a fringe of spikes.
//
// Every choice comes from the seed through noise.js. The only stream used is mulberry32, so the
// same number rebuilds the same island down to the last flower.
import {
  AIR,
  AMBER,
  BASALT,
  BEDROCK,
  BIOME,
  CAVERN,
  CEILING_GEMS,
  CRYSTAL,
  DIRT,
  FLOWER,
  FRUIT,
  GLOW,
  GRASS,
  GROUND_GEMS,
  ICE,
  LAVA,
  MAGMA,
  MAGMA_BAND,
  MOSS,
  PLAYER,
  RARE,
  SNOW,
  SPIKE,
  STONE,
  TALLGRASS,
  WORLD,
} from './config.js';
import { clamp, fbm1, fbm2, hash01, mulberry32, ridged2 } from './noise.js';

const W = WORLD.width;
const H = WORLD.height;
const SPAWN_X = Math.floor(W / 2);
const ISLAND_START = 26;
const ISLAND_END = 174;
const CAVERN_TOP = H - CAVERN.topFromBottom;
const CAVERN_FLOOR = H - CAVERN.floorFromBottom;

export function generateWorld(seed) {
  const rand = mulberry32(seed);
  const cells = new Uint8Array(W * H);
  const surface = new Int16Array(W);
  const islandDepth = new Int16Array(W);
  const cavernCeiling = new Int16Array(W).fill(-1);
  const cavernFloor = new Int16Array(W).fill(-1);
  // Which region a column belongs to. Ice is a side-by-side region (a cold belt the noise carves
  // through the island), magma is a depth, so the two can meet in the same column.
  const biomes = new Uint8Array(W);
  const cold = new Uint8Array(W);
  const magmaTop = H - MAGMA_BAND;

  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const get = (x, y) => (inside(x, y) ? cells[y * W + x] : BEDROCK);
  const set = (x, y, id) => {
    if (inside(x, y)) cells[y * W + x] = id;
  };
  const solidish = (id) => id !== AIR && id !== LAVA && id !== SPIKE && id !== FRUIT && id !== FLOWER && id !== TALLGRASS;

  // ------------------------------------------------------------------ skyline
  for (let x = 0; x < W; x += 1) {
    const broad = (fbm1(x * 0.021 + 3.5, seed, 4) - 0.5) * 19;
    const fine = (fbm1(x * 0.083 + 41.2, seed + 7, 3) - 0.5) * 5;
    surface[x] = clamp(Math.round(WORLD.surface + broad + fine), 26, 47);
  }
  // Flatten a shelf around the spawn so the first ten seconds are not a climb.
  const shelfY = surface[SPAWN_X];
  for (let x = 0; x < W; x += 1) {
    const d = Math.abs(x - SPAWN_X);
    if (d >= 9) continue;
    const t = (d / 9) ** 2;
    surface[x] = Math.round(shelfY * (1 - t) + surface[x] * t);
  }

  // ------------------------------------------------------------------ biomes
  // A cold belt runs through the island at an angle, so walking west or east crosses from forest
  // turf into frost and back. The magma deep layer needs no noise: it is simply everything below
  // MAGMA_BAND tiles from the floor.
  for (let x = 0; x < W; x += 1) {
    const belt = fbm1(x * 0.017 + 63.4, seed + 911, 3);
    const wobble = Math.sin(x * 0.031 + seed * 0.0007) * 0.06;
    cold[x] = belt + wobble > 0.545 ? 1 : 0;
    biomes[x] = cold[x] ? BIOME.ice : BIOME.forest;
  }

  // ------------------------------------------------------------------ ground body
  for (let x = 0; x < W; x += 1) {
    const top = surface[x];
    const dirtDepth = 4 + (hash01(x, 1, seed) > 0.72 ? 1 : 0);
    const frozen = cold[x] === 1;
    for (let y = top; y < H; y += 1) {
      const depth = y - top;
      if (y >= magmaTop) {
        // Magma deep: scorched basalt with rivers of glowing rock threaded through it.
        const vein = fbm2(x * 0.14, y * 0.2, seed + 421, 3);
        set(x, y, vein > 0.62 ? MAGMA : hash01(x, y, seed + 3) > 0.6 ? BASALT : STONE);
      } else if (depth === 0) set(x, y, frozen ? SNOW : GRASS);
      else if (depth < dirtDepth) set(x, y, frozen ? ICE : DIRT);
      else if (depth > 22 && hash01(x, y, seed + 3) > 0.88) set(x, y, BASALT);
      else set(x, y, STONE);
    }
    set(x, H - 1, BEDROCK);
    set(x, H - 2, BEDROCK);
  }

  // A frozen crust where the cold belt reaches the sky, and frost creeping down cave walls.
  for (let x = 0; x < W; x += 1) {
    if (!cold[x]) continue;
    const top = surface[x];
    if (get(x, top) === GRASS) set(x, top, SNOW);
    for (let y = top + 1; y < Math.min(magmaTop, top + 26); y += 1) {
      if (get(x, y) === DIRT && hash01(x, y, seed + 927) > 0.45) set(x, y, ICE);
      else if (get(x, y) === STONE && hash01(x, y, seed + 931) > 0.86) set(x, y, ICE);
    }
  }

  // ------------------------------------------------------------------ caves
  // Two noise fields give the caves their shape: `pockets` carves open bubbles, `drift` widens
  // where the two agree. This is the texture; the tunnels below give it direction.
  for (let x = 0; x < W; x += 1) {
    for (let y = surface[x] + 4; y < H - 3; y += 1) {
      const pocket = fbm2(x * 0.083, y * 0.11, seed + 77, 4);
      const drift = fbm2(x * 0.041 + 19, y * 0.067 + 8, seed + 131, 3);
      if (pocket > 0.645 || (drift > 0.58 && pocket > 0.48)) set(x, y, AIR);
    }
  }

  // Frost on the cave walls: only tiles that actually face the open air are frosted, so the ice
  // reads as rime on rock rather than a second kind of stone.
  for (let x = 2; x < W - 2; x += 1) {
    if (!cold[x]) continue;
    for (let y = surface[x] + 4; y < Math.min(H - 4, magmaTop); y += 1) {
      const id = get(x, y);
      if (id !== STONE && id !== DIRT) continue;
      const exposed = get(x + 1, y) === AIR || get(x - 1, y) === AIR || get(x, y + 1) === AIR || get(x, y - 1) === AIR;
      if (!exposed) continue;
      if (hash01(x, y, seed + 941) > 0.58) set(x, y, ICE);
    }
  }

  /** Stamp a rough disc of air, keeping the world's crust and floor intact. */
  function carveDisc(cx, cy, radius) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (dx * dx + dy * dy > radius * radius + radius * 0.4) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (x < 2 || x >= W - 2 || y < surface[x] + 3 || y >= H - 3) continue;
        if (get(x, y) === BEDROCK) continue;
        set(x, y, AIR);
      }
    }
  }

  // Winding tunnels: a worm walks the stone for a fixed number of steps, its heading nudged by a
  // seeded stream and its width pulsing with noise, so a tunnel narrows, opens into a room and
  // narrows again. Six worms, each starting under the turf, give the underground a path to follow
  // instead of isolated blobs.
  const tunnelCount = 6;
  const tunnels = [];
  for (let i = 0; i < tunnelCount; i += 1) {
    let wx = 14 + rand() * (W - 28);
    let wy = surface[Math.floor(wx)] + 6 + rand() * 26;
    let heading = (rand() < 0.5 ? Math.PI : 0) + (rand() - 0.5) * 0.6;
    const steps = 90 + Math.floor(rand() * 80);
    const path = [];
    for (let step = 0; step < steps; step += 1) {
      heading += (rand() - 0.5) * 0.62;
      // Pull the heading back toward horizontal; a tunnel that dives straight down is a shaft.
      heading += (Math.cos(heading) > 0 ? 0 : Math.PI) * 0.03;
      wx += Math.cos(heading) * 0.85;
      wy += Math.sin(heading) * 0.5 + 0.06;
      if (wx < 6) { wx = 6; heading = Math.PI - heading; }
      if (wx > W - 7) { wx = W - 7; heading = Math.PI - heading; }
      const floorY = surface[Math.floor(clamp(wx, 0, W - 1))] + 5;
      if (wy < floorY) { wy = floorY; heading = Math.abs(heading); }
      if (wy > H - 6) { wy = H - 6; heading = -Math.abs(heading); }
      const pulse = fbm2(step * 0.06, i * 3.7, seed + 907, 2);
      const radius = pulse > 0.62 ? 2 : 1;
      carveDisc(Math.round(wx), Math.round(wy), radius);
      if (step % 7 === 0) path.push({ x: Math.round(wx), y: Math.round(wy) });
    }
    tunnels.push(path);
  }

  // Open rooms: a handful of wide bubbles so the tunnels connect rather than dead-ending.
  for (let room = 0; room < 7; room += 1) {
    const cx = 12 + Math.floor(rand() * (W - 24));
    const top = surface[cx];
    const cy = top + 12 + Math.floor(rand() * Math.max(8, H - top - 26));
    const rx = 3 + Math.floor(rand() * 4);
    const ry = 2 + Math.floor(rand() * 3);
    for (let dx = -rx; dx <= rx; dx += 1) {
      for (let dy = -ry; dy <= ry; dy += 1) {
        if ((dx / rx) ** 2 + (dy / ry) ** 2 > 0.78 + rand() * 0.2) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (x < 2 || x >= W - 2 || y < surface[x] + 3 || y >= H - 4 || get(x, y) === BEDROCK) continue;
        set(x, y, AIR);
      }
    }
  }

  // Magma seams: the deep caves are lit by their own rock. Only exposed faces are converted, so a
  // pocket of glowing stone shows where a tunnel cut into the magma band.
  for (let x = 2; x < W - 2; x += 1) {
    for (let y = magmaTop; y < H - 3; y += 1) {
      if (get(x, y) !== STONE) continue;
      const exposed = get(x + 1, y) === AIR || get(x - 1, y) === AIR || get(x, y + 1) === AIR || get(x, y - 1) === AIR;
      if (!exposed) continue;
      if (hash01(x, y, seed + 953) > 0.64) set(x, y, MAGMA);
      else if (hash01(x, y, seed + 959) > 0.5) set(x, y, BASALT);
    }
  }

  // ------------------------------------------------------------------ deep crystal cavern
  // A torn-out corridor near the floor. Its ceiling and floor wander along the world with ridged
  // noise for a jagged lip, and its walls are relined with far denser ore than any vein above.
  for (let x = 6; x < W - 6; x += 1) {
    const mass = fbm2(x * 0.031 + 7.2, 3.7, seed + 601, 4);
    if (mass < 0.4) continue;
    const center = CAVERN_TOP + (CAVERN_FLOOR - CAVERN_TOP) * 0.5 + (fbm1(x * 0.024 + 51, seed + 613, 3) - 0.5) * (CAVERN_FLOOR - CAVERN_TOP) * 0.7;
    const jag = (ridged2(x * 0.12, 5.5, seed + 617, 3) - 0.45) * 8;
    const half = 1.8 + mass * 5.4 + jag;
    const top = clamp(Math.round(center - half), CAVERN_TOP, CAVERN_FLOOR - 2);
    const bottom = clamp(Math.round(center + half), top + 2, CAVERN_FLOOR);
    for (let y = top; y <= bottom; y += 1) if (solidish(get(x, y))) set(x, y, AIR);
    cavernCeiling[x] = top;
    cavernFloor[x] = bottom;
  }

  // Glitter on the cavern's exposed wall tiles.
  for (let x = 6; x < W - 6; x += 1) {
    if (cavernCeiling[x] < 0) continue;
    for (let y = cavernCeiling[x] - 1; y <= cavernFloor[x] + 1; y += 1) {
      const id = get(x, y);
      if (id === AIR || id === BEDROCK) continue;
      const exposed =
        get(x + 1, y) === AIR || get(x - 1, y) === AIR || get(x, y + 1) === AIR || get(x, y - 1) === AIR;
      if (!exposed) continue;
      const glitter = hash01(x, y, seed + 631);
      if (glitter > 0.76) set(x, y, hash01(x, y, seed + 641) > 0.42 ? CRYSTAL : AMBER);
      else if (glitter > 0.68) set(x, y, rand() < 0.5 ? CRYSTAL : BASALT);
    }
  }

  // Rosettes of crystal growing off the cavern floor and ceiling.
  for (let cluster = 0; cluster < 16; cluster += 1) {
    const cx = 10 + Math.floor(rand() * (W - 20));
    if (cavernCeiling[cx] < 0) continue;
    const fromCeiling = rand() < 0.5;
    const edgeY = fromCeiling ? cavernCeiling[cx] + 1 : cavernFloor[cx] - 1;
    const spread = 1 + Math.floor(rand() * 3);
    for (let dx = -spread; dx <= spread; dx += 1) {
      const x = clamp(cx + dx, 1, W - 2);
      if (get(x, edgeY) !== AIR) continue;
      const length = 1 + Math.floor(hash01(x, edgeY, seed + 653) * 3);
      for (let k = 1; k <= length; k += 1) {
        const y = fromCeiling ? edgeY + k : edgeY - k;
        if (get(x, y) === AIR) set(x, y, hash01(x, y, seed + 659) > 0.35 ? CRYSTAL : AMBER);
      }
    }
  }

  // ------------------------------------------------------------------ ore veins
  const veinKinds = [CRYSTAL, AMBER];
  for (let vein = 0; vein < 34; vein += 1) {
    const kind = veinKinds[vein % 2];
    let x = 4 + Math.floor(rand() * (W - 8));
    let y = surface[x] + 6 + Math.floor(rand() * Math.max(4, H - surface[x] - 12));
    const length = 3 + Math.floor(rand() * 5);
    for (let step = 0; step < length; step += 1) {
      const host = get(x, y);
      if (host === STONE || host === BASALT) set(x, y, kind);
      x = clamp(x + (rand() < 0.5 ? -1 : 1), 2, W - 3);
      y = clamp(y + (rand() < 0.5 ? -1 : 1), surface[x] + 2, H - 5);
    }
  }

  // ------------------------------------------------------------------ lava
  const lavaPools = [];
  for (let pool = 0; pool < 5; pool += 1) {
    const cx = 16 + Math.floor(((pool + 0.5) / 5) * (W - 32) + (rand() - 0.5) * 12);
    const half = 4 + Math.floor(rand() * 3);
    const top = H - 6 - Math.floor(rand() * 2);
    lavaPools.push({ x: cx, y: top, half });
    for (let dx = -half - 2; dx <= half + 2; dx += 1) {
      const x = cx + dx;
      if (x < 1 || x >= W - 1) continue;
      for (let y = top - 4; y < H - 2; y += 1) set(x, y, AIR);
      if (Math.abs(dx) > half) {
        for (let y = top - 1; y < H - 2; y += 1) set(x, y, BASALT);
      } else {
        for (let y = top; y < H - 2; y += 1) set(x, y, LAVA);
      }
    }
    for (let dx = -half - 2; dx <= half + 2; dx += 1) set(cx + dx, H - 2, BEDROCK);
  }

  const poolNear = (x, y) =>
    lavaPools.some((pool) => Math.abs(pool.x - x) < pool.half + 5 && Math.abs(pool.y - y) < 9);

  // ------------------------------------------------------------------ glow gems
  const gems = [];
  for (let i = 0; i < GROUND_GEMS; i += 1) {
    let x = clamp(Math.floor(10 + ((i + 0.5) / GROUND_GEMS) * (W - 20) + (rand() - 0.5) * 9), 4, W - 5);
    const deep = i >= GROUND_GEMS - 3 && cavernCeiling[x] >= 0;
    let y = deep
      ? clamp(cavernFloor[x] + 2 + Math.floor(rand() * 3), CAVERN_TOP, CAVERN_FLOOR + 3)
      : surface[x] + 9 + Math.floor(rand() * Math.max(6, H - surface[x] - 20));
    if (!deep && poolNear(x, y)) y = Math.max(surface[x] + 8, y - 12);

    // Walk sideways and down until the gem lands in something solid; a cave should not swallow it.
    for (let tries = 0; tries < 24; tries += 1) {
      const tx = clamp(x + ((tries % 5) - 2), 2, W - 3);
      const ty = deep
        ? clamp(y + Math.floor(tries / 5) * 2, CAVERN_TOP, H - 6)
        : clamp(y + Math.floor(tries / 5) * 2, surface[tx] + 6, H - 6);
      const id = get(tx, ty);
      if (id === STONE || id === DIRT || id === CRYSTAL || id === ICE || id === SNOW || id === BASALT || id === MAGMA) {
        x = tx;
        y = ty;
        break;
      }
    }
    set(x, y, GLOW);

    // A small pocket, glassy at the sides: the gem is visibly embedded, not random dirt.
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        if (dx === 0 && dy === 0) continue;
        if (get(x + dx, y + dy) !== STONE) continue;
        if (Math.abs(dx) + Math.abs(dy) === 1 && rand() < 0.42) set(x + dx, y + dy, rand() < 0.5 ? CRYSTAL : AMBER);
        else set(x + dx, y + dy, AIR);
      }
    }
    gems.push({ x, y, rare: false, deep });
  }

  // ------------------------------------------------------------------ inverted island
  for (let x = ISLAND_START; x <= ISLAND_END; x += 1) {
    const inset = clamp((x - ISLAND_START) / 16, 0, 1) * clamp((ISLAND_END - x) / 16, 0, 1);
    const mirrored = (48 - surface[x]) * 0.5;
    const roughness = (fbm1(x * 0.09 + 91, seed + 43, 4) - 0.5) * 8;
    const depth = Math.max(0, Math.round((5 + mirrored + roughness) * inset));
    islandDepth[x] = depth < 2 ? 0 : depth;
    for (let y = 0; y < islandDepth[x]; y += 1) {
      let id = STONE;
      if (y === 0) id = BEDROCK;
      else if (y === islandDepth[x] - 1) id = hash01(x, 9, seed) < 0.55 ? DIRT : MOSS;
      else if (hash01(x, y + 21, seed) > 0.9) id = BASALT;
      else if (hash01(x, y + 37, seed) > 0.94) id = rand() < 0.5 ? CRYSTAL : AMBER;
      set(x, y, id);
    }
    // Hanging teeth make the underside read as a mountain seen in a mirror.
    if (islandDepth[x] > 7 && hash01(x, 71, seed) > 0.68) {
      const teeth = 1 + Math.floor(hash01(x, 72, seed) * 3);
      for (let y = islandDepth[x]; y < islandDepth[x] + teeth; y += 1) {
        set(x, y, y === islandDepth[x] ? DIRT : STONE);
      }
    }
  }

  for (let i = 0; i < CEILING_GEMS; i += 1) {
    let x = Math.floor(ISLAND_START + 20 + ((i + 0.5) / CEILING_GEMS) * (ISLAND_END - ISLAND_START - 40) + (rand() - 0.5) * 12);
    x = clamp(x, ISLAND_START + 8, ISLAND_END - 8);
    if (islandDepth[x] < 7) {
      for (let scan = 0; scan < 20; scan += 1) {
        const probe = clamp(x + scan, 0, W - 1);
        if (islandDepth[probe] >= 9) {
          x = probe;
          break;
        }
      }
    }
    const y = Math.max(4, islandDepth[x] - 3);
    set(x, y, RARE);
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 2; dy += 1) {
        if (dx === 0 && dy === 0) continue;
        if (get(x + dx, y + dy) !== RARE) set(x + dx, y + dy, AIR);
      }
    }
    if (get(x, y - 2) === AIR) set(x, y - 2, STONE);
    gems.push({ x, y, rare: true });
  }

  // ------------------------------------------------------------------ island spikes
  const spikes = [];
  for (let x = ISLAND_START + 6; x < ISLAND_END - 6; x += 1) {
    const d = islandDepth[x];
    if (d < 3) continue;
    if (Math.abs(x - SPAWN_X) < 13) continue;
    if (gems.some((gem) => gem.rare && Math.abs(gem.x - x) < 6)) continue;
    if (hash01(x, 5, seed) > 0.79) {
      set(x, d, SPIKE);
      spikes.push({ x, y: d });
      if (hash01(x, 6, seed) > 0.82) set(x + 1, d, SPIKE);
    }
  }

  // ------------------------------------------------------------------ fruit
  const fruit = [];
  let attempts = 0;
  while (fruit.length < 10 && attempts < 2000) {
    attempts += 1;
    const x = 6 + Math.floor(rand() * (W - 12));
    const minY = surface[x] + 7;
    if (minY >= H - 5) continue;
    const y = minY + Math.floor(rand() * (H - 5 - minY));
    if (get(x, y) !== AIR) continue;
    const floor = get(x, y + 1);
    if (floor !== STONE && floor !== DIRT && floor !== MOSS && floor !== BASALT) continue;
    if (get(x, y - 1) === LAVA) continue;
    set(x, y, FRUIT);
    fruit.push({ x, y });
  }

  // ------------------------------------------------------------------ turf decoration
  // Last, so flowers only ever stand on a clean, open turf tile. Pure scenery: no collision and
  // nothing to mine.
  const decorations = [];
  for (let x = 2; x < W - 2; x += 1) {
    const top = surface[x];
    if (get(x, top) !== GRASS || get(x, top - 1) !== AIR) continue;
    if (Math.abs(x - SPAWN_X) < 3) continue;
    const roll = hash01(x, top, seed + 811);
    if (roll > 0.24) continue;
    const id = roll < 0.07 ? FLOWER : TALLGRASS;
    set(x, top - 1, id);
    decorations.push({ x, y: top - 1, id });
  }

  // ------------------------------------------------------------------ spawn and portal
  const spawn = {
    x: SPAWN_X + (1 - PLAYER.width) / 2,
    y: surface[SPAWN_X] - PLAYER.height,
    tileX: SPAWN_X,
    tileY: surface[SPAWN_X],
  };

  const portalTileX = clamp(SPAWN_X + 7, 4, W - 5);
  let portalGround = surface[portalTileX];
  for (let dx = -2; dx <= 2; dx += 1) portalGround = Math.max(portalGround, surface[portalTileX + dx]);
  for (let dx = -1; dx <= 2; dx += 1) {
    for (let dy = 1; dy <= 3; dy += 1) {
      if (get(portalTileX + dx, portalGround - dy) !== BEDROCK) set(portalTileX + dx, portalGround - dy, AIR);
    }
  }
  const portal = {
    x: portalTileX + 0.5,
    y: portalGround - 3,
    width: 2,
    height: 3,
    tileX: portalTileX,
    tileY: portalGround,
  };

  return {
    seed,
    cells,
    width: W,
    height: H,
    surface: Array.from(surface),
    islandDepth: Array.from(islandDepth),
    spawn,
    portal,
    gems,
    spikes,
    fruit,
    decorations,
    lavaPools,
    tunnels,
    biomes: Array.from(biomes),
    cold: Array.from(cold),
    magmaTop,
    crystalCavern: {
      top: CAVERN_TOP,
      bottom: CAVERN_FLOOR,
      ceiling: Array.from(cavernCeiling),
      floor: Array.from(cavernFloor),
    },
  };
}
