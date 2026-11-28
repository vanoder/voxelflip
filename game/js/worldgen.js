// Procedural generation of the one VOXELFLIP world: a rolling ground of turf, dirt and stone over
// lava; winding cave pockets; crystal and amber veins; eight glow gems buried below; and above,
// an inverted island growing down from the sky, its underside a mirror of the hills, seeded with
// four rare void gems and ringed with spikes.
//
// Two layers are new in this pass. Turf now carries decoration (glow blooms and thistles) that is
// walked straight through, so the surface reads as a place rather than a strip of green tiles. And
// deep below the ordinary caves a hidden crystal cavern winds through the stone, its walls lined
// with dense crystal and amber and three of the eight glow gems pulled down into it. Every
// placement is driven by the seed and by noise, never by Math.random, so a seed replays exactly.
import {
  AIR,
  AMBER,
  BASALT,
  BEDROCK,
  CAVERN,
  CEILING_GEMS,
  CRYSTAL,
  DIRT,
  FLOWER,
  FRUIT,
  GLOW,
  GRASS,
  GROUND_GEMS,
  LAVA,
  MOSS,
  PLAYER,
  RARE,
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

export function generateWorld(seed) {
  const random = mulberry32(seed);
  const cells = new Uint8Array(W * H);
  const surface = new Int16Array(W);
  const islandDepth = new Int16Array(W);

  const index = (x, y) => y * W + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
  const get = (x, y) => (inside(x, y) ? cells[index(x, y)] : BEDROCK);
  const set = (x, y, id) => {
    if (inside(x, y)) cells[index(x, y)] = id;
  };

  // --- skyline: two octaves of value noise plus a flat shelf at the spawn -----------------
  for (let x = 0; x < W; x += 1) {
    const broad = (fbm1(x * 0.021 + 3.5, seed, 4) - 0.5) * 19;
    const fine = (fbm1(x * 0.083 + 41.2, seed + 7, 3) - 0.5) * 5;
    surface[x] = clamp(Math.round(WORLD.surface + broad + fine), 26, 47);
  }
  const shelf = surface[SPAWN_X];
  for (let x = 0; x < W; x += 1) {
    const d = Math.abs(x - SPAWN_X);
    if (d < 9) {
      const t = d / 9;
      surface[x] = Math.round(shelf * (1 - t * t) + surface[x] * t * t);
    }
  }

  // --- ground body ------------------------------------------------------------------------
  for (let x = 0; x < W; x += 1) {
    const h = surface[x];
    for (let y = h; y < H; y += 1) {
      const depth = y - h;
      if (depth === 0) set(x, y, GRASS);
      else if (depth < 4 + (hash01(x, 1, seed) > 0.72 ? 1 : 0)) set(x, y, DIRT);
      else if (depth > 22 && hash01(x, y, seed + 3) > 0.88) set(x, y, BASALT);
      else set(x, y, STONE);
    }
    set(x, H - 1, BEDROCK);
    set(x, H - 2, BEDROCK);
  }

  // --- cave pockets and tunnels ----------------------------------------------------------
  for (let x = 0; x < W; x += 1) {
    for (let y = surface[x] + 4; y < H - 3; y += 1) {
      const pocket = fbm2(x * 0.083, y * 0.11, seed + 77, 4);
      const tunnel = fbm2(x * 0.041 + 19, y * 0.067 + 8, seed + 131, 3);
      if (pocket > 0.645 || (tunnel > 0.58 && pocket > 0.48)) set(x, y, AIR);
    }
  }

  // A few open caverns so the underground has rooms, not only noise.
  for (let room = 0; room < 7; room += 1) {
    const cx = 12 + Math.floor(random() * (W - 24));
    const cy = surface[cx] + 12 + Math.floor(random() * Math.max(8, H - surface[cx] - 26));
    const rx = 3 + Math.floor(random() * 4);
    const ry = 2 + Math.floor(random() * 3);
    for (let dx = -rx; dx <= rx; dx += 1) {
      for (let dy = -ry; dy <= ry; dy += 1) {
        const nx = (dx / rx) ** 2 + (dy / ry) ** 2;
        if (nx <= 0.78 + random() * 0.2 && cy + dy > surface[cx] + 3 && cy + dy < H - 4) {
          set(cx + dx, cy + dy, AIR);
        }
      }
    }
  }

  // --- the hidden crystal cavern ----------------------------------------------------------
  // A winding tunnel near the bottom of the world, below every ordinary cave. Its ceiling and
  // floor are cut with ridged noise so it feels torn out of the stone, and its walls are then
  // relined with far denser crystal and amber than the vein pass above will ever produce.
  const cavernTop = H - CAVERN.topFromBottom;
  const cavernBottom = H - CAVERN.floorFromBottom;
  const cavernSpan = Math.max(6, cavernBottom - cavernTop);
  const cavernCeiling = new Int16Array(W).fill(-1);
  const cavernFloor = new Int16Array(W).fill(-1);
  for (let x = 6; x < W - 6; x += 1) {
    const mass = fbm2(x * 0.031 + 7.2, 3.7, seed + 601, 4);
    if (mass < 0.4) continue;
    const center = cavernTop + cavernSpan * 0.5 + (fbm1(x * 0.024 + 51, seed + 613, 3) - 0.5) * cavernSpan * 0.7;
    const jag = (ridged2(x * 0.12, 5.5, seed + 617, 3) - 0.45) * 8;
    const half = 1.8 + mass * 5.4 + jag;
    const top = clamp(Math.round(center - half), cavernTop, cavernBottom - 2);
    const bottom = clamp(Math.round(center + half), top + 2, cavernBottom);
    for (let y = top; y <= bottom; y += 1) if (get(x, y) !== BEDROCK) set(x, y, AIR);
    cavernCeiling[x] = top;
    cavernFloor[x] = bottom;
  }

  // Dense crystal lining: every solid tile touching the cavern becomes ore or stays dark stone.
  // The hash has high thresholds so the walls glitter in patches without turning into a solid bar.
  for (let x = 6; x < W - 6; x += 1) {
    if (cavernCeiling[x] < 0) continue;
    for (let y = cavernCeiling[x] - 1; y <= cavernFloor[x] + 1; y += 1) {
      if (get(x, y) === AIR || get(x, y) === BEDROCK) continue;
      const near = get(x + 1, y) === AIR || get(x - 1, y) === AIR || get(x, y + 1) === AIR || get(x, y - 1) === AIR;
      if (!near) continue;
      const glitter = hash01(x, y, seed + 631);
      if (glitter > 0.76) set(x, y, hash01(x, y, seed + 641) > 0.42 ? CRYSTAL : AMBER);
      else if (glitter > 0.68) set(x, y, random() < 0.5 ? CRYSTAL : BASALT);
    }
  }

  // Deep clusters: fat rosettes of crystal growing out of the cavern floor and ceiling, so the
  // reward for finding the layer is obvious even in a single frame.
  for (let cluster = 0; cluster < 16; cluster += 1) {
    const cx = 10 + Math.floor(random() * (W - 20));
    if (cavernCeiling[cx] < 0) continue;
    const fromCeiling = random() < 0.5;
    const cy = fromCeiling ? cavernCeiling[cx] + 1 : cavernFloor[cx] - 1;
    const spread = 1 + Math.floor(random() * 3);
    for (let dx = -spread; dx <= spread; dx += 1) {
      const x = clamp(cx + dx, 1, W - 2);
      if (get(x, cy) !== AIR) continue;
      const drop = 1 + Math.floor(hash01(x, cy, seed + 653) * 3);
      for (let k = 1; k <= drop; k += 1) {
        const y = fromCeiling ? cy + k : cy - k;
        if (get(x, y) === AIR) set(x, y, hash01(x, y, seed + 659) > 0.35 ? CRYSTAL : AMBER);
      }
    }
  }

  // --- crystal and amber veins in the stone ----------------------------------------------
  const veinColors = [CRYSTAL, AMBER];
  for (let vein = 0; vein < 34; vein += 1) {
    const id = veinColors[vein % 2];
    let x = 4 + Math.floor(random() * (W - 8));
    let y = surface[x] + 6 + Math.floor(random() * Math.max(4, H - surface[x] - 12));
    const length = 3 + Math.floor(random() * 5);
    for (let step = 0; step < length; step += 1) {
      if (get(x, y) === STONE) set(x, y, id);
      x += random() < 0.5 ? -1 : 1;
      y += random() < 0.5 ? -1 : 1;
      x = clamp(x, 2, W - 3);
      y = clamp(y, surface[x] + 2, H - 5);
    }
  }

  // --- lava pools on the floor of the world ----------------------------------------------
  const lavaPools = [];
  for (let pool = 0; pool < 5; pool += 1) {
    const cx = 16 + Math.floor(((pool + 0.5) / 5) * (W - 32) + (random() - 0.5) * 12);
    const half = 4 + Math.floor(random() * 3);
    const top = H - 6 - Math.floor(random() * 2);
    lavaPools.push({ x: cx, y: top, half });
    for (let dx = -half - 2; dx <= half + 2; dx += 1) {
      const x = cx + dx;
      if (x < 1 || x >= W - 1) continue;
      const lip = Math.abs(dx) > half;
      for (let y = top - 4; y < H - 2; y += 1) set(x, y, AIR);
      if (lip) {
        for (let y = top - 1; y < H - 2; y += 1) set(x, y, BASALT);
      } else {
        for (let y = top; y < H - 2; y += 1) set(x, y, LAVA);
      }
    }
    for (let dx = -half - 2; dx <= half + 2; dx += 1) set(cx + dx, H - 2, BEDROCK);
  }

  // --- eight glow gems, three of them pulled down into the crystal cavern -----------------
  const gems = [];
  for (let i = 0; i < GROUND_GEMS; i += 1) {
    let x = Math.floor(10 + ((i + 0.5) / GROUND_GEMS) * (W - 20) + (random() - 0.5) * 9);
    x = clamp(x, 4, W - 5);
    const deep = i >= GROUND_GEMS - 3 && cavernCeiling[x] >= 0;
    let y;
    if (deep) {
      // Sit on a solid patch beside the cavern: high enough to be reachable from its floor.
      y = clamp(cavernFloor[x] + 2 + Math.floor(random() * 3), cavernTop, cavernBottom + 3);
    } else {
      y = surface[x] + 9 + Math.floor(random() * Math.max(6, H - surface[x] - 20));
      if (nearLava(lavaPools, x, y)) y = Math.max(surface[x] + 8, y - 12);
    }
    // Search downward for stone if a cave happened to be here.
    let found = false;
    for (let tries = 0; tries < 24 && !found; tries += 1) {
      const tx = clamp(x + ((tries % 5) - 2), 2, W - 3);
      const ty = deep
        ? clamp(y + Math.floor(tries / 5) * 2, cavernTop, H - 6)
        : clamp(y + Math.floor(tries / 5) * 2, surface[tx] + 6, H - 6);
      if (get(tx, ty) === STONE || get(tx, ty) === DIRT || get(tx, ty) === CRYSTAL) {
        x = tx;
        y = ty;
        found = true;
      }
    }
    set(x, y, GLOW);
    // A pocket, with crystal around the gem: an ore vein you can see and reach.
    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        if (dx === 0 && dy === 0) continue;
        if (get(x + dx, y + dy) === STONE) {
          if (Math.abs(dx) + Math.abs(dy) === 1 && random() < 0.42) set(x + dx, y + dy, random() < 0.5 ? CRYSTAL : AMBER);
          else set(x + dx, y + dy, AIR);
        }
      }
    }
    gems.push({ x, y, rare: false, deep });
  }

  // --- the inverted island on the ceiling ------------------------------------------------
  for (let x = ISLAND_START; x <= ISLAND_END; x += 1) {
    const edge = clamp((x - ISLAND_START) / 16, 0, 1) * clamp((ISLAND_END - x) / 16, 0, 1);
    const mirrored = (48 - surface[x]) * 0.5;
    const roughness = (fbm1(x * 0.09 + 91, seed + 43, 4) - 0.5) * 8;
    let depth = Math.round((5 + mirrored + roughness) * edge);
    if (depth < 2) depth = 0;
    islandDepth[x] = depth;
    for (let y = 0; y < depth; y += 1) {
      let id = STONE;
      if (y === 0) id = BEDROCK;
      else if (y === depth - 1) id = hash01(x, 9, seed) < 0.55 ? DIRT : MOSS;
      else if (hash01(x, y + 21, seed) > 0.9) id = BASALT;
      else if (hash01(x, y + 37, seed) > 0.94) id = random() < 0.5 ? CRYSTAL : AMBER;
      set(x, y, id);
    }
    // Jagged hanging teeth below the underside make the mirror more mountain-like.
    if (depth > 7 && hash01(x, 71, seed) > 0.68) {
      for (let y = depth; y < depth + 1 + Math.floor(hash01(x, 72, seed) * 3); y += 1) {
        set(x, y, y === depth ? DIRT : STONE);
      }
    }
  }

  // --- four rare void gems in niches under the island -------------------------------------
  for (let i = 0; i < CEILING_GEMS; i += 1) {
    let x = Math.floor(ISLAND_START + 20 + ((i + 0.5) / CEILING_GEMS) * (ISLAND_END - ISLAND_START - 40) + (random() - 0.5) * 12);
    x = clamp(x, ISLAND_START + 8, ISLAND_END - 8);
    if (islandDepth[x] < 7) {
      for (let scan = 0; scan < 20; scan += 1) {
        if (islandDepth[clamp(x + scan, 0, W - 1)] >= 9) {
          x = clamp(x + scan, 0, W - 1);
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
    // Keep a lip of stone above the niche so the gem is clearly embedded.
    if (get(x, y - 2) === AIR) set(x, y - 2, STONE);
    gems.push({ x, y, rare: true });
  }

  // --- void spikes along the island underside --------------------------------------------
  const spikes = [];
  for (let x = ISLAND_START + 6; x < ISLAND_END - 6; x += 1) {
    const d = islandDepth[x];
    if (d < 3) continue;
    const nearSpawn = Math.abs(x - SPAWN_X) < 13;
    const nearGem = gems.some((gem) => gem.rare && Math.abs(gem.x - x) < 6);
    if (nearSpawn || nearGem) continue;
    if (hash01(x, 5, seed) > 0.79) {
      set(x, d, SPIKE);
      spikes.push({ x, y: d });
      if (hash01(x, 6, seed) > 0.82) set(x + 1, d, SPIKE);
    }
  }

  // --- blue crystal fruit growing on cave floors -----------------------------------------
  const fruit = [];
  let attempts = 0;
  while (fruit.length < 10 && attempts < 2000) {
    attempts += 1;
    const x = 6 + Math.floor(random() * (W - 12));
    const minY = surface[x] + 7;
    if (minY >= H - 5) continue;
    const y = minY + Math.floor(random() * (H - 5 - minY));
    if (get(x, y) !== AIR) continue;
    const floor = get(x, y + 1);
    if (floor !== STONE && floor !== DIRT && floor !== MOSS && floor !== BASALT) continue;
    if (get(x, y - 1) === LAVA) continue;
    set(x, y, FRUIT);
    fruit.push({ x, y });
  }

  // --- decorations on the turf ------------------------------------------------------------
  // Placed last, after every carve and every gem, so they only ever grow on a clean, open turf
  // tile. They are non-solid scenery: no collision, no mining, no effect on the run.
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

  // --- spawn shelf and the dormant portal -------------------------------------------------
  const spawnTileX = SPAWN_X;
  const spawn = {
    x: spawnTileX + (1 - PLAYER.width) / 2,
    y: surface[spawnTileX] - PLAYER.height,
    tileX: spawnTileX,
    tileY: surface[spawnTileX],
  };
  let portalTileX = clamp(SPAWN_X + 7, 4, W - 5);
  let portalGround = surface[portalTileX];
  for (let dx = -2; dx <= 2; dx += 1) portalGround = Math.max(portalGround, surface[portalTileX + dx]);
  // Clear any stray tile above the portal shelf.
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
    crystalCavern: { top: cavernTop, bottom: cavernBottom, ceiling: Array.from(cavernCeiling), floor: Array.from(cavernFloor) },
  };
}

function nearLava(pools, x, y) {
  return pools.some((pool) => Math.abs(pool.x - x) < pool.half + 5 && Math.abs(pool.y - y) < 9);
}
